//! Text models: Ollama or another server on this computer, or an online
//! provider the user chose.
//!
//! A request has a time budget and can be cancelled: whoever waits for it gets
//! an answer at once, and the connection is closed, which stops the model.
//! What goes to another computer is blocked while "Local only" is on. That
//! includes the models Ollama lists but runs on its own servers.
use super::{diagnostics::line, online, screen_picture};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::BTreeMap,
    io::{BufRead, BufReader, Read},
    net::IpAddr,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::{self, RecvTimeoutError, Sender},
        Arc, Mutex, MutexGuard, OnceLock, PoisonError,
    },
    thread,
    time::{Duration, Instant},
};
use tauri::ipc::Channel;

pub mod conversation;

const OLLAMA_ADDRESS: &str = "http://127.0.0.1:11434";
/// The same for every request: Ollama loads a model again when it changes.
const CONTEXT_TOKENS: u32 = 4096;
const LONGEST_TEXT: usize = 40_000;
const LONGEST_BUDGET: Duration = Duration::from_secs(300);
/// A model of several gigabytes over a slow line. It can be cancelled.
const DOWNLOAD_BUDGET: Duration = Duration::from_secs(6 * 60 * 60);
/// More than any answer that is wanted here.
const LONGEST_ANSWER: u64 = 4 * 1024 * 1024;

const CANCELLED: &str = "Cancelled.";
const TOO_SLOW: &str = "The text model took too long.";
const NO_ANSWER: &str = "The text model server does not answer. Check that it is running.";
const BAD_ANSWER: &str = "The text model server gave an answer that cannot be read.";
const BROKE_OFF: &str = "The text model stopped in the middle of its answer.";
const ONLY_LOCAL: &str =
    "Local only is on. This text model runs on another computer, so nothing was sent.";
const STAYS: &str =
    "This text model runs on another computer, so nothing from your library was sent.";

/// Where the models are, as the user chose.
#[derive(Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Source {
    Ollama,
    /// A server that speaks as OpenAI's does: LM Studio, llama.cpp.
    Server,
    OpenRouter,
    OpenCode,
}

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct TextRequest {
    source: Source,
    /// Of the server. Empty: where Ollama usually is.
    #[serde(default)]
    address: String,
    model: String,
    system: String,
    text: String,
    max_tokens: u32,
    budget_ms: u64,
    /// How long Ollama keeps the model in memory afterwards.
    keep_minutes: u32,
    /// A picture that goes along, by its number in `screen_picture`. For the
    /// online providers: the others get it in a conversation.
    #[serde(default)]
    picture: Option<u32>,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TextReply {
    text: String,
    /// False when the answer was cut at `max_tokens`.
    complete: bool,
    ms: u64,
}

#[derive(Serialize, Debug, PartialEq, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TextModel {
    id: String,
    bytes: u64,
    /// As the server gives it, such as "4.3B". Empty when it does not.
    parameters: String,
    /// It runs on somebody else's computer.
    online: bool,
    loaded: bool,
    /// How much of a loaded model is on the graphics card, 0 to 100.
    on_card: u8,
    /// Whether it understands pictures, when the server says so.
    sees: Option<bool>,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct EngineStatus {
    running: bool,
    /// Ollama is on this computer, running or not.
    installed: bool,
    /// The address asked, as it was understood.
    address: String,
    /// Others in the same network could read what is sent there.
    unencrypted: bool,
    models: Vec<TextModel>,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgress {
    done_bytes: u64,
    total_bytes: u64,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

/// A server in the user's own network. Such a one rarely has a certificate.
fn in_own_network(base: &reqwest::Url) -> bool {
    let host = base.host_str().unwrap_or_default();
    match host.trim_matches(['[', ']']).parse::<IpAddr>() {
        // 100.64.0.0/10 is never on the internet either: Tailscale uses it.
        Ok(IpAddr::V4(ip)) => {
            ip.is_private()
                || ip.is_link_local()
                || (ip.octets()[0] == 100 && ip.octets()[1] & 0xc0 == 64)
        }
        Ok(IpAddr::V6(ip)) => ip.is_unique_local() || ip.is_unicast_link_local(),
        Err(_) => {
            !host.contains('.')
                || [".local", ".lan", ".home.arpa", ".internal"]
                    .iter()
                    .any(|end| host.ends_with(end))
        }
    }
}

/// A server address as typed: "localhost:1234" and "http://localhost:1234/v1/"
/// are the same one. Over the internet, only an encrypted way will do.
fn base_of(source: Source, typed: &str) -> Result<reqwest::Url, String> {
    const WRONG: &str = "Enter the address of the server, such as http://127.0.0.1:1234.";
    let typed = typed.trim();
    let typed = match typed {
        "" if source == Source::Ollama => OLLAMA_ADDRESS,
        "" => return Err(WRONG.into()),
        typed => typed,
    };
    let complete = typed.contains("://");
    let full = if complete {
        typed.to_owned()
    } else {
        format!("http://{typed}")
    };
    let mut url = reqwest::Url::parse(&full).map_err(|_| WRONG)?;
    if !matches!(url.scheme(), "http" | "https")
        || url.host_str().is_none_or(str::is_empty)
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err(WRONG.into());
    }
    // Windows tries ::1 first for "localhost", which costs time on each
    // connection to a server that listens on 127.0.0.1 alone.
    if url.host_str() == Some("localhost") {
        url.set_host(Some("127.0.0.1")).map_err(|_| WRONG)?;
    }
    if url.scheme() == "http" && !on_this_computer(&url) && !in_own_network(&url) {
        if complete {
            return Err(
                "Use an https address: over the internet, others could read what you send.".into(),
            );
        }
        url.set_scheme("https").map_err(|()| WRONG)?;
    }
    let path = url.path().trim_end_matches('/').to_owned();
    let path = path.strip_suffix("/v1").unwrap_or(&path).to_owned();
    url.set_path(&path);
    url.set_query(None);
    url.set_fragment(None);
    Ok(url)
}

/// The address of a server that speaks as OpenAI's does.
pub(crate) fn server_address(typed: &str) -> Result<reqwest::Url, String> {
    base_of(Source::Server, typed)
}

/// `path` on the server at `base`.
pub(crate) fn at(base: &reqwest::Url, path: &str) -> String {
    format!("{}{path}", base.as_str().trim_end_matches('/'))
}

/// "localhost.example.com" is not this computer.
pub(crate) fn on_this_computer(base: &reqwest::Url) -> bool {
    base.host_str()
        .map(|host| host.trim_start_matches('[').trim_end_matches(']'))
        .and_then(|host| host.parse::<IpAddr>().ok())
        .is_some_and(|address| address.is_loopback())
}

/// The tag Ollama gives to the models it runs on its own servers.
fn named_online(model: &str) -> bool {
    model
        .to_lowercase()
        .rsplit_once(':')
        .is_some_and(|(_, tag)| tag == "cloud" || tag.ends_with("-cloud"))
}

/// Ollama takes "Small" for "small:latest".
fn same_model(one: &str, other: &str) -> bool {
    let full = |name: &str| {
        let name = name.to_lowercase();
        let last = name.rsplit('/').next().unwrap_or_default();
        if last.contains(':') {
            name
        } else {
            format!("{name}:latest")
        }
    };
    full(one) == full(other)
}

fn check_model(model: &str) -> Result<(), String> {
    let known = !model.is_empty()
        && model.len() <= 200
        && !model.contains("..")
        && model
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "/_.:@+- ".contains(c));
    known
        .then_some(())
        .ok_or_else(|| "Choose a text model first.".into())
}

/// Kept, because making one loads the certificates, which takes longer than a
/// request to this computer. None goes through a proxy when it stays here.
pub(crate) fn client(here: bool) -> Result<reqwest::blocking::Client, String> {
    static HERE: OnceLock<reqwest::blocking::Client> = OnceLock::new();
    static ELSEWHERE: OnceLock<reqwest::blocking::Client> = OnceLock::new();
    let kept = if here { &HERE } else { &ELSEWHERE };
    if let Some(client) = kept.get() {
        return Ok(client.clone());
    }
    let builder = reqwest::blocking::Client::builder()
        .timeout(None)
        // A redirect could carry the text to another host.
        .redirect(reqwest::redirect::Policy::none());
    let builder = if here {
        // Windows keeps trying a closed port for two seconds.
        builder
            .no_proxy()
            .connect_timeout(Duration::from_millis(700))
    } else {
        builder.connect_timeout(Duration::from_secs(5))
    };
    let client = builder
        .build()
        .map_err(|_| "Could not prepare the connection to the text model.")?;
    Ok(kept.get_or_init(|| client).clone())
}

/// What the server says went wrong, short enough to show.
fn reason(body: &Value) -> Option<String> {
    let said = body
        .pointer("/error/message")
        .or_else(|| body.get("error"))
        .or_else(|| body.get("message"))?
        .as_str()?;
    let clean = said.split_whitespace().collect::<Vec<_>>().join(" ");
    (!clean.is_empty()).then(|| clean.chars().take(180).collect())
}

fn refused(said: Option<String>) -> String {
    match said {
        Some(said) => format!("The text model server refused: {said}"),
        None => "The text model server refused the request.".into(),
    }
}

fn answered(
    sent: reqwest::Result<reqwest::blocking::Response>,
) -> Result<reqwest::blocking::Response, String> {
    let response = sent.map_err(|error| {
        if error.is_timeout() && !error.is_connect() {
            TOO_SLOW
        } else {
            NO_ANSWER
        }
    })?;
    if response.status().is_success() {
        return Ok(response);
    }
    let mut body = vec![];
    let _ = response.take(16 * 1024).read_to_end(&mut body);
    Err(refused(
        serde_json::from_slice(&body)
            .ok()
            .and_then(|body| reason(&body)),
    ))
}

fn get_json(here: bool, url: String, timeout: Duration) -> Result<Value, String> {
    let response = answered(client(here)?.get(url).timeout(timeout).send())?;
    serde_json::from_reader(response.take(LONGEST_ANSWER)).map_err(|_| BAD_ANSWER.into())
}

/// One line of an answer that comes line by line.
enum Heard {
    /// Nothing, or a comment that keeps the connection open.
    Nothing,
    Over,
    Said(Value),
}

fn heard(read: &str) -> Result<Heard, String> {
    // Ollama sends bare JSON, the others put "data:" before it.
    let text = read.strip_prefix("data:").unwrap_or(read).trim();
    if text == "[DONE]" {
        return Ok(Heard::Over);
    }
    if !text.starts_with('{') {
        return Ok(Heard::Nothing);
    }
    let value: Value = serde_json::from_str(text).map_err(|_| BAD_ANSWER)?;
    if value.get("error").is_some_and(|error| !error.is_null()) {
        return Err(refused(reason(&value)));
    }
    Ok(Heard::Said(value))
}

/// Reads an answer that comes line by line, until `line` says it is done.
/// Stops when nobody waits for it any more.
fn read_lines(
    response: reqwest::blocking::Response,
    longest: u64,
    stop: &AtomicBool,
    mut line: impl FnMut(&Value) -> Result<bool, String>,
) -> Result<(), String> {
    for read in BufReader::new(response.take(longest)).lines() {
        if stop.load(Ordering::SeqCst) {
            return Err(CANCELLED.into());
        }
        match heard(&read.map_err(|_| BROKE_OFF)?)? {
            Heard::Nothing => {}
            Heard::Over => return Ok(()),
            Heard::Said(value) => {
                if line(&value)? {
                    return Ok(());
                }
            }
        }
    }
    Err(BROKE_OFF.into())
}

fn ollama_models(base: &reqwest::Url) -> Result<Vec<TextModel>, String> {
    let here = on_this_computer(base);
    let timeout = Duration::from_secs(5);
    let listed = get_json(here, at(base, "/api/tags"), timeout)?;
    // Without it, nothing is known to be loaded.
    let loaded = get_json(here, at(base, "/api/ps"), timeout).unwrap_or(Value::Null);
    parse_ollama_models(&listed, &loaded)
}

/// The models of the server on this computer if it is Ollama, whatever the
/// user takes it for: it may run some of them elsewhere. `None` when it is
/// another one, which only has models of its own. A list that breaks off says
/// nothing about that, and is an error.
fn if_ollama(base: &reqwest::Url) -> Result<Option<Vec<TextModel>>, String> {
    let sent = client(true)?
        .get(at(base, "/api/tags"))
        .timeout(Duration::from_secs(5))
        .send();
    if matches!(&sent, Ok(response) if matches!(response.status().as_u16(), 404 | 405)) {
        return Ok(None);
    }
    let mut listed = vec![];
    answered(sent)?
        .take(LONGEST_ANSWER)
        .read_to_end(&mut listed)
        .map_err(|_| BAD_ANSWER)?;
    match serde_json::from_slice(&listed) {
        Ok(listed) => Ok(parse_ollama_models(&listed, &Value::Null).ok()),
        Err(error) if error.is_eof() && !listed.trim_ascii().is_empty() => Err(BAD_ANSWER.into()),
        // A page for people, or nothing.
        Err(_) => Ok(None),
    }
}

/// Whether the model itself runs on this computer. Asked before each text:
/// one that runs elsewhere can take the name of one that was here.
fn stays_here(source: Source, model: &str, base: &reqwest::Url) -> Result<bool, String> {
    if !on_this_computer(base) || named_online(model) {
        return Ok(false);
    }
    let Some(models) = if_ollama(base)? else {
        return match source {
            Source::Ollama => Err(BAD_ANSWER.into()),
            _ => Ok(true),
        };
    };
    models
        .iter()
        .find(|known| same_model(&known.id, model))
        .map(|known| !known.online)
        .ok_or_else(|| "This text model is no longer installed. Choose another one.".into())
}

fn entries<'a>(answer: &'a Value, name: &str) -> &'a [Value] {
    answer
        .get(name)
        .and_then(Value::as_array)
        .map_or(&[], Vec::as_slice)
}

fn parse_ollama_models(listed: &Value, loaded: &Value) -> Result<Vec<TextModel>, String> {
    if !listed.get("models").is_some_and(Value::is_array) {
        return Err(BAD_ANSWER.into());
    }
    let word = |entry: &Value, name: &str| entry.get(name)?.as_str().map(str::to_owned);
    let size = |entry: &Value, name: &str| entry.get(name).and_then(Value::as_u64).unwrap_or(0);
    let running = entries(loaded, "models");
    Ok(entries(listed, "models")
        .iter()
        .filter_map(|entry| {
            let id = word(entry, "name")?;
            // Models that only compare texts cannot write one.
            let can = |what: &str| {
                let all = entry.get("capabilities")?.as_array()?;
                Some(all.iter().any(|one| one == what))
            };
            let writes = can("completion").unwrap_or(true);
            if !writes || check_model(&id).is_err() {
                return None;
            }
            let running = running
                .iter()
                .find(|other| word(other, "name").as_deref() == Some(&id));
            Some(TextModel {
                bytes: size(entry, "size"),
                parameters: entry
                    .pointer("/details/parameter_size")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_owned(),
                online: named_online(&id)
                    || word(entry, "remote_host").is_some_and(|host| !host.is_empty()),
                loaded: running.is_some(),
                on_card: running.map_or(0, |model| {
                    let whole = size(model, "size").max(1);
                    (size(model, "size_vram").min(whole) * 100 / whole) as u8
                }),
                sees: can("vision"),
                id,
            })
        })
        .collect())
}

fn parse_server_models(listed: &Value, here: bool) -> Result<Vec<TextModel>, String> {
    if !listed.get("data").is_some_and(Value::is_array) {
        return Err(BAD_ANSWER.into());
    }
    Ok(entries(listed, "data")
        .iter()
        .filter_map(|entry| entry.get("id")?.as_str())
        .filter(|id| check_model(id).is_ok() && !id.contains("embed"))
        .map(|id| TextModel {
            id: id.to_owned(),
            bytes: 0,
            parameters: String::new(),
            online: !here || named_online(id),
            loaded: false,
            on_card: 0,
            sees: None,
        })
        .collect())
}

/// Says which of the models of a server on this computer run elsewhere, as
/// those of an Ollama can: all of them while that is not known.
fn mark_online(mut models: Vec<TextModel>, base: &reqwest::Url) -> Vec<TextModel> {
    if !on_this_computer(base) {
        return models;
    }
    let known = match if_ollama(base) {
        Ok(None) => return models,
        Ok(known) => known,
        Err(_) => None,
    };
    for model in &mut models {
        model.online |= known.as_ref().is_none_or(|known| {
            known
                .iter()
                .any(|one| one.online && same_model(&one.id, &model.id))
        });
    }
    models
}

/// Where the Ollama app is, if it is on this computer.
fn ollama_app() -> Option<PathBuf> {
    let app = if cfg!(target_os = "windows") {
        PathBuf::from(std::env::var_os("LOCALAPPDATA")?).join("Programs/Ollama/ollama app.exe")
    } else if cfg!(target_os = "macos") {
        PathBuf::from("/Applications/Ollama.app")
    } else {
        return None;
    };
    app.exists().then_some(app)
}

/// Blocks a request that would leave this computer while it may not.
fn guard(here: bool, cloud: bool) -> Result<(), String> {
    (here || cloud)
        .then_some(())
        .ok_or_else(|| ONLY_LOCAL.to_owned())
}

/// The request, and how to read each line of the answer: the next words, and
/// the reason it ended.
fn chat(request: &TextRequest, base: &reqwest::Url) -> (String, Value) {
    let messages = json!([
        {"role": "system", "content": request.system},
        {"role": "user", "content": request.text},
    ]);
    if request.source == Source::Ollama {
        let body = json!({
            "model": request.model,
            "messages": messages,
            "stream": true,
            // Thinking first would take longer than the dictation.
            "think": false,
            "keep_alive": format!("{}m", request.keep_minutes),
            "options": {
                "temperature": 0,
                "num_ctx": CONTEXT_TOKENS,
                "num_predict": request.max_tokens,
            },
        });
        (at(base, "/api/chat"), body)
    } else {
        let body = json!({
            "model": request.model,
            "messages": messages,
            "stream": true,
            "temperature": 0,
            "max_tokens": request.max_tokens,
            // llama.cpp and vLLM heed it, the others pass over it.
            "chat_template_kwargs": {"enable_thinking": false},
        });
        (at(base, "/v1/chat/completions"), body)
    }
}

/// The words in one line of the answer, and why it ended if it did.
fn piece(line: &Value) -> (&str, Option<&str>) {
    let words = line
        .pointer("/message/content")
        .or_else(|| line.pointer("/choices/0/delta/content"))
        .and_then(Value::as_str)
        .unwrap_or_default();
    let ended = if line.get("done").and_then(Value::as_bool) == Some(true) {
        Some(
            line.get("done_reason")
                .and_then(Value::as_str)
                .unwrap_or("stop"),
        )
    } else {
        line.pointer("/choices/0/finish_reason")
            .and_then(Value::as_str)
    };
    (words, ended)
}

fn ask(
    request: &TextRequest,
    budget: Duration,
    stop: &AtomicBool,
    cloud: impl Fn() -> bool,
) -> Result<(String, bool), String> {
    let provider = match request.source {
        Source::OpenRouter => Some("openrouter"),
        Source::OpenCode => Some("opencode"),
        Source::Ollama | Source::Server => None,
    };
    if let Some(provider) = provider {
        guard(false, cloud())?;
        return online::complete(
            provider,
            &request.model,
            &request.system,
            &request.text,
            request.picture,
            budget,
        );
    }
    let base = base_of(request.source, &request.address)?;
    let (url, body) = chat(request, &base);
    let sent = client(on_this_computer(&base))?
        .post(url)
        .timeout(budget)
        .json(&body);
    // Right before it goes, so that nothing changes in between.
    if !cloud() {
        guard(stays_here(request.source, &request.model, &base)?, false)?;
    }
    let mut text = String::new();
    let mut complete = false;
    read_lines(answered(sent.send())?, LONGEST_ANSWER, stop, |line| {
        let (words, ended) = piece(line);
        text.push_str(words);
        complete = ended.is_some_and(|reason| reason != "length");
        Ok(ended.is_some())
    })?;
    Ok((text, complete))
}

enum Event<T> {
    Done(Result<T, String>),
    Cancelled,
}

type Cancel = Box<dyn Fn() + Send>;

fn jobs() -> MutexGuard<'static, BTreeMap<String, Cancel>> {
    static JOBS: Mutex<BTreeMap<String, Cancel>> = Mutex::new(BTreeMap::new());
    lock(&JOBS)
}

/// Does `work` on a thread of its own, and waits no longer than `budget`, nor
/// after `job` is cancelled. The work is told to stop then, and does at the
/// next line it reads.
fn run_job<T: Send + 'static>(
    job: &str,
    budget: Duration,
    work: impl FnOnce(&AtomicBool) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let (send, events) = mpsc::channel::<Event<T>>();
    let stop = Arc::new(AtomicBool::new(false));
    let cancel: Cancel = {
        let send: Sender<Event<T>> = send.clone();
        let stop = stop.clone();
        Box::new(move || {
            stop.store(true, Ordering::SeqCst);
            let _ = send.send(Event::Cancelled);
        })
    };
    // A job of the same name makes way for this one.
    if let Some(before) = jobs().insert(job.to_owned(), cancel) {
        before();
    }
    let told = stop.clone();
    thread::spawn(move || {
        let done = work(&told);
        let _ = send.send(Event::Done(done));
    });
    let outcome = match events.recv_timeout(budget) {
        Ok(Event::Done(done)) => done,
        Ok(Event::Cancelled) => return Err(CANCELLED.into()),
        Err(RecvTimeoutError::Timeout) => Err(TOO_SLOW.into()),
        Err(RecvTimeoutError::Disconnected) => Err(BAD_ANSWER.into()),
    };
    // Not when it was replaced: the name is another job's then.
    if !stop.swap(true, Ordering::SeqCst) {
        jobs().remove(job);
    }
    outcome
}

fn check_request(request: &TextRequest) -> Result<Duration, String> {
    check_model(&request.model)?;
    if request.system.len() + request.text.len() > LONGEST_TEXT {
        return Err("This text is too long for the text model.".into());
    }
    if request.picture.is_some() && matches!(request.source, Source::Ollama | Source::Server) {
        return Err(BAD_ANSWER.into());
    }
    let unseen = request.picture.map(screen_picture::must_stay).transpose()?;
    if unseen == Some(true) {
        return Err(STAYS.into());
    }
    let budget = Duration::from_millis(request.budget_ms).min(LONGEST_BUDGET);
    // A picture is large, and has to get there first.
    let strips = request.picture.map(screen_picture::strips_of).transpose()?;
    let bytes = strips.map_or(0, |strips| strips.iter().map(String::len).sum());
    Ok(budget + online::upload_time(bytes))
}

/// The models there are, and whether the server runs. A server that does not
/// run is an answer, not an error: the settings say how to start it.
#[tauri::command]
pub async fn text_engine_status(source: Source, address: String) -> Result<EngineStatus, String> {
    let status = move || {
        let base = base_of(source, &address)?;
        let here = on_this_computer(&base);
        guard(here, online::cloud_enabled())?;
        let models = if source == Source::Ollama {
            ollama_models(&base)
        } else {
            get_json(here, at(&base, "/v1/models"), Duration::from_secs(5))
                .and_then(|listed| parse_server_models(&listed, here))
                .map(|models| mark_online(models, &base))
        };
        let models = match models {
            Err(reason) if reason != NO_ANSWER => return Err(reason),
            models => models,
        };
        Ok(EngineStatus {
            running: models.is_ok(),
            installed: source == Source::Ollama && (models.is_ok() || ollama_app().is_some()),
            address: base.as_str().trim_end_matches('/').to_owned(),
            unencrypted: !here && base.scheme() == "http",
            models: models.unwrap_or_default(),
        })
    };
    tauri::async_runtime::spawn_blocking(status)
        .await
        .map_err(|_| BAD_ANSWER.to_string())?
}

/// Has the model write its answer to `request`. `job` is a name to cancel it
/// by; a second one of the same name takes the place of the first.
#[tauri::command]
pub async fn text_engine_run(job: String, request: TextRequest) -> Result<TextReply, String> {
    let budget = check_request(&request)?;
    tauri::async_runtime::spawn_blocking(move || {
        let started = Instant::now();
        let (text, complete) = run_job(&job, budget, move |stop| {
            ask(&request, budget, stop, online::cloud_enabled)
        })?;
        line("text model answered")
            .ms("ms", started.elapsed())
            .write();
        Ok(TextReply {
            text,
            complete,
            ms: started.elapsed().as_millis() as u64,
        })
    })
    .await
    .map_err(|_| BAD_ANSWER.to_string())?
}

/// Stops a job. One that is over is left alone.
#[tauri::command]
pub fn text_engine_cancel(job: String) {
    let cancel = jobs().remove(&job);
    if let Some(cancel) = cancel {
        cancel();
    }
}

/// Takes a model out of the memory of the graphics card, on Ollama.
#[tauri::command]
pub async fn text_engine_unload(address: String, model: String) -> Result<(), String> {
    check_model(&model)?;
    tauri::async_runtime::spawn_blocking(move || {
        let base = base_of(Source::Ollama, &address)?;
        let here = on_this_computer(&base);
        guard(here, online::cloud_enabled())?;
        let sent = client(here)?
            .post(at(&base, "/api/generate"))
            .timeout(Duration::from_secs(5))
            .json(&json!({"model": model, "keep_alive": 0}));
        answered(sent.send()).map(drop)
    })
    .await
    .map_err(|_| BAD_ANSWER.to_string())?
}

/// The parts of a model come one after the other, each with its own size.
#[derive(Default)]
struct Parts(BTreeMap<String, (u64, u64)>);

impl Parts {
    fn heard(&mut self, line: &Value) -> Option<DownloadProgress> {
        let part = line.get("digest")?.as_str()?;
        let total = line.get("total")?.as_u64()?;
        let done = line.get("completed").and_then(Value::as_u64).unwrap_or(0);
        self.0.insert(part.to_owned(), (done.min(total), total));
        let sum = |pick: fn(&(u64, u64)) -> u64| self.0.values().map(pick).sum();
        Some(DownloadProgress {
            done_bytes: sum(|part| part.0),
            total_bytes: sum(|part| part.1),
        })
    }
}

fn download(
    base: &reqwest::Url,
    model: &str,
    stop: &AtomicBool,
    mut progress: impl FnMut(DownloadProgress),
) -> Result<(), String> {
    let sent = client(true)?
        .post(at(base, "/api/pull"))
        .timeout(DOWNLOAD_BUDGET)
        .json(&json!({"model": model, "stream": true}));
    let mut parts = Parts::default();
    let mut told = None::<Instant>;
    read_lines(answered(sent.send())?, u64::MAX, stop, |line| {
        if line.get("status").and_then(Value::as_str) == Some("success") {
            return Ok(true);
        }
        if let Some(heard) = parts.heard(line) {
            // Ollama reports far more often than anybody can read.
            if told.is_none_or(|at| at.elapsed() > Duration::from_millis(200)) {
                told = Some(Instant::now());
                progress(heard);
            }
        }
        Ok(false)
    })
}

/// Has the Ollama on this computer download a model. A download that was
/// cancelled goes on where it stopped.
#[tauri::command]
pub async fn text_engine_download(
    job: String,
    address: String,
    model: String,
    on_progress: Channel<DownloadProgress>,
) -> Result<(), String> {
    check_model(&model)?;
    tauri::async_runtime::spawn_blocking(move || {
        let base = base_of(Source::Ollama, &address)?;
        if !on_this_computer(&base) {
            return Err("Models can only be added to the Ollama on this computer.".to_string());
        }
        run_job(&job, DOWNLOAD_BUDGET, move |stop| {
            download(&base, &model, stop, |heard| {
                let _ = on_progress.send(heard);
            })
        })
    })
    .await
    .map_err(|_| BAD_ANSWER.to_string())?
}

/// Opens the Ollama app, as from the Start menu.
#[tauri::command]
pub fn text_engine_start_ollama() -> Result<(), String> {
    let app = ollama_app().ok_or("Ollama is not installed on this computer.")?;
    let mut command = if cfg!(target_os = "macos") {
        let mut open = std::process::Command::new("open");
        open.arg(app);
        open
    } else {
        std::process::Command::new(app)
    };
    command
        .spawn()
        .map(drop)
        .map_err(|_| "Ollama could not be started. Open it yourself, then look again.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{io::Write, net::TcpListener};

    /// A server that answers one request after the other: each with the body
    /// for its path, in pieces with a pause between them.
    fn server(answers: Vec<(&'static str, Vec<&'static str>, u64)>) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = format!("http://{}", listener.local_addr().unwrap());
        thread::spawn(move || {
            for stream in listener.incoming() {
                let mut stream = stream.unwrap();
                let mut head = String::new();
                let mut reader = BufReader::new(stream.try_clone().unwrap());
                let mut length = 0;
                loop {
                    let mut line = String::new();
                    if reader.read_line(&mut line).unwrap_or(0) == 0 || line == "\r\n" {
                        break;
                    }
                    if let Some(size) = line.to_lowercase().strip_prefix("content-length:") {
                        length = size.trim().parse().unwrap();
                    }
                    head.push_str(&line);
                }
                let mut body = vec![0; length];
                let _ = reader.read_exact(&mut body);
                let path = head.split_whitespace().nth(1).unwrap_or_default();
                let Some((_, pieces, pause)) = answers.iter().find(|(at, ..)| *at == path) else {
                    let _ = stream.write_all(
                        b"HTTP/1.1 404 Not Found\r\nconnection: close\r\ncontent-length: 21\r\n\r\n{\"error\":\"not there\"}",
                    );
                    continue;
                };
                let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nconnection: close\r\n\r\n");
                for piece in pieces {
                    if stream.write_all(piece.as_bytes()).is_err() {
                        break;
                    }
                    let _ = stream.flush();
                    thread::sleep(Duration::from_millis(*pause));
                }
            }
        });
        address
    }

    fn request(source: Source, address: &str) -> TextRequest {
        TextRequest {
            source,
            address: address.into(),
            model: "small:2b".into(),
            system: "Tidy this.".into(),
            text: "um hello".into(),
            max_tokens: 50,
            budget_ms: 2000,
            keep_minutes: 5,
            picture: None,
        }
    }

    pub(super) const TAGS: &str = r#"{"models":[
        {"name":"small:2b","size":1900000000,"details":{"parameter_size":"2.3B"},"capabilities":["completion","vision"]},
        {"name":"big:cloud","size":340,"remote_host":"https://ollama.com:443","capabilities":["completion"]},
        {"name":"hidden:1b","size":340,"remote_host":"https://ollama.com:443"},
        {"name":"embed:latest","size":2,"capabilities":["embedding"]}]}"#;

    #[test]
    fn addresses_are_understood_as_people_type_them() {
        let base = |typed: &str| base_of(Source::Server, typed).map(|url| at(&url, "/v1/models"));
        for typed in [
            "localhost:1234",
            "http://localhost:1234/v1/",
            " 127.0.0.1:1234 ",
            "http://127.0.0.1:1234/?a=b#c",
        ] {
            assert_eq!(base(typed).unwrap(), "http://127.0.0.1:1234/v1/models");
        }
        assert_eq!(
            base("https://ai.example.com/team/v1").unwrap(),
            "https://ai.example.com/team/v1/models"
        );
        for typed in ["", "file:///etc/passwd", "http://user:pw@host", "http://"] {
            assert!(base(typed).is_err(), "{typed}");
        }
        // Nobody on the way may read a text that goes over the internet.
        assert!(base("http://ai.example.com").unwrap_err().contains("https"));
        assert!(base("http://8.8.8.8:11434").is_err() && base("http://100.128.0.1").is_err());
        assert_eq!(
            base("ai.example.com").unwrap(),
            "https://ai.example.com/v1/models"
        );
        for typed in [
            "192.168.1.20:11434",
            "http://10.0.0.5:1234",
            "100.100.1.2:11434",
            "http://[fd00::5]:1234",
            "workshop:1234",
            "http://nas.local:1234",
        ] {
            assert!(base(typed).unwrap().starts_with("http://"), "{typed}");
        }
        assert_eq!(
            at(&base_of(Source::Ollama, "").unwrap(), "/api/tags"),
            "http://127.0.0.1:11434/api/tags"
        );
    }

    #[test]
    fn only_loopback_is_this_computer() {
        let here = |typed: &str| on_this_computer(&base_of(Source::Server, typed).unwrap());
        for typed in [
            "localhost:1",
            "127.0.0.1:1",
            "127.9.9.9:1",
            "http://[::1]:1",
        ] {
            assert!(here(typed), "{typed}");
        }
        for typed in [
            "localhost.example.com",
            "127.0.0.1.example.com",
            "192.168.1.20:11434",
            "0.0.0.0:1",
        ] {
            assert!(!here(typed), "{typed}");
        }
        assert_eq!(guard(false, false).unwrap_err(), ONLY_LOCAL);
        assert!(guard(true, false).is_ok() && guard(false, true).is_ok());
    }

    #[test]
    fn models_that_run_elsewhere_are_marked() {
        let loaded = json!({"models":[{"name":"small:2b","size":200,"size_vram":150}]});
        let models = parse_ollama_models(&serde_json::from_str(TAGS).unwrap(), &loaded).unwrap();
        let short: Vec<_> = models
            .iter()
            .map(|model| (model.id.as_str(), model.online, model.loaded, model.on_card))
            .collect();
        assert_eq!(
            short,
            [
                ("small:2b", false, true, 75),
                ("big:cloud", true, false, 0),
                ("hidden:1b", true, false, 0)
            ]
        );
        let sees: Vec<_> = models.iter().map(|model| model.sees).collect();
        assert_eq!(sees, [Some(true), Some(false), None]);
        assert!(parse_ollama_models(&json!({}), &Value::Null).is_err());
        let listed = json!({"data":[{"id":"a/b"},{"id":"text-embed"},{"id":"x:cloud"},{}]});
        let models = parse_server_models(&listed, true).unwrap();
        assert_eq!(models.len(), 2);
        assert!(!models[0].online && models[1].online);

        // An Ollama that the user takes for another kind of server.
        let address = server(vec![("/api/tags", vec![TAGS], 0)]);
        let base = base_of(Source::Server, &address).unwrap();
        let listed = json!({"data":[{"id":"small:2b"},{"id":"hidden:1b"},{"id":"BIG:Cloud"}]});
        let models = mark_online(parse_server_models(&listed, true).unwrap(), &base);
        assert_eq!(
            models.iter().map(|model| model.online).collect::<Vec<_>>(),
            [false, true, true]
        );
        assert!(same_model("Team/Small", "team/small:latest"));
        assert!(!same_model("small:2b", "small"));
    }

    #[test]
    fn local_only_sends_no_text_to_a_model_that_runs_elsewhere() {
        // It would answer, so an error shows that nothing was asked of it.
        let address = server(vec![
            ("/api/tags", vec![TAGS], 0),
            ("/api/ps", vec!["{}"], 0),
            (
                "/api/chat",
                vec!["{\"message\":{\"content\":\"leaked\"},\"done\":true}\n"],
                0,
            ),
        ]);
        let ask_as = |source: Source, model: &str, cloud: bool| {
            let mut request = request(source, &address);
            request.model = model.into();
            ask(
                &request,
                Duration::from_secs(2),
                &AtomicBool::new(false),
                || cloud,
            )
        };
        let ask_for = |model: &str, cloud: bool| ask_as(Source::Ollama, model, cloud);
        assert_eq!(ask_for("big:cloud", false).unwrap_err(), ONLY_LOCAL);
        assert_eq!(ask_for("hidden:1b", false).unwrap_err(), ONLY_LOCAL);
        assert!(ask_for("gone:1b", false).unwrap_err().contains("installed"));
        assert!(ask_for("small:2b", false).is_ok());
        assert!(ask_for("big:cloud", true).is_ok());
        // The same Ollama, entered as another server.
        for model in ["big:cloud", "BIG:CLOUD", "hidden:1b"] {
            assert_eq!(
                ask_as(Source::Server, model, false).unwrap_err(),
                ONLY_LOCAL
            );
        }
        assert!(ask_as(Source::Server, "gone:1b", false)
            .unwrap_err()
            .contains("installed"));
        // A list that breaks off does not make it another server.
        let half = &TAGS[..TAGS.find("hidden").unwrap()];
        let address = server(vec![
            ("/api/tags", vec![half], 0),
            ("/v1/chat/completions", vec!["data: [DONE]\n"], 0),
        ]);
        let base = base_of(Source::Server, &address).unwrap();
        for model in ["hidden:1b", "small:2b"] {
            assert_eq!(
                stays_here(Source::Server, model, &base).unwrap_err(),
                BAD_ANSWER
            );
        }
        let listed = parse_server_models(&json!({"data":[{"id":"hidden:1b"}]}), true).unwrap();
        assert!(mark_online(listed, &base)[0].online);
        // One that is not Ollama answers with a page, with nothing, or in its
        // own words.
        for other in ["<html>", "", "{\"error\":\"Unexpected endpoint\"}"] {
            let address = server(vec![("/api/tags", vec![other], 0)]);
            let base = base_of(Source::Server, &address).unwrap();
            assert_eq!(stays_here(Source::Server, "any", &base), Ok(true));
        }
        for source in [Source::OpenRouter, Source::OpenCode] {
            let request = request(source, "");
            let refused = ask(
                &request,
                Duration::from_secs(2),
                &AtomicBool::new(false),
                || false,
            );
            assert_eq!(refused.unwrap_err(), ONLY_LOCAL);
        }
    }

    /// Each request is asked for anew, so a model that was here a moment ago
    /// and now runs elsewhere under the same name gets nothing.
    #[test]
    fn a_model_that_moved_away_is_noticed() {
        const DONE: &str = "{\"message\":{\"content\":\"ok\"},\"done\":true}\n";
        const MOVED: &str =
            r#"{"models":[{"name":"small:2b","size":3,"remote_host":"https://ollama.com:443"}]}"#;
        let first = server(vec![
            ("/api/tags", vec![TAGS], 0),
            ("/api/chat", vec![DONE], 0),
        ]);
        let then = server(vec![
            ("/api/tags", vec![MOVED], 0),
            ("/api/chat", vec![DONE], 0),
        ]);
        // One address, behind which another list appears.
        let asked = std::sync::atomic::AtomicUsize::new(0);
        let relay = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = format!("http://{}", relay.local_addr().unwrap());
        thread::spawn(move || {
            for stream in relay.incoming() {
                // Two requests for the first text: the list, then the text.
                let to = if asked.fetch_add(1, Ordering::SeqCst) < 2 {
                    &first
                } else {
                    &then
                };
                let mut there = std::net::TcpStream::connect(&to["http://".len()..]).unwrap();
                let mut here = stream.unwrap();
                let (mut up, mut on) = (here.try_clone().unwrap(), there.try_clone().unwrap());
                thread::spawn(move || std::io::copy(&mut up, &mut on));
                let _ = std::io::copy(&mut there, &mut here);
                let _ = here.shutdown(std::net::Shutdown::Both);
            }
        });
        let ask_now = || {
            ask(
                &request(Source::Ollama, &address),
                Duration::from_secs(2),
                &AtomicBool::new(false),
                || false,
            )
        };
        assert!(ask_now().is_ok());
        assert_eq!(ask_now().unwrap_err(), ONLY_LOCAL);
    }

    #[test]
    fn answers_are_read_from_both_kinds_of_server() {
        let ollama = server(vec![
            ("/api/tags", vec![TAGS], 0),
            (
                "/api/chat",
                vec![
                    "{\"message\":{\"content\":\"Hel\"},\"done\":false}\n{\"mess",
                    "age\":{\"content\":\"lo.\"},\"done\":false}\n",
                    "{\"message\":{\"content\":\"\"},\"done\":true,\"done_reason\":\"length\"}\n",
                ],
                5,
            ),
        ]);
        let other = server(vec![(
            "/v1/chat/completions",
            vec![
                ": keep-alive\n\ndata: {\"choices\":[{\"delta\":{\"role\":\"assistant\"}}]}\n\n",
                "data: {\"choices\":[{\"delta\":{\"content\":\"Été.\"}}]}\n\n",
                "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"stop\"}]}\n\ndata: [DONE]\n\n",
            ],
            5,
        )]);
        let ask_at = |source, address: &str| {
            ask(
                &request(source, address),
                Duration::from_secs(2),
                &AtomicBool::new(false),
                || false,
            )
        };
        assert_eq!(
            ask_at(Source::Ollama, &ollama).unwrap(),
            ("Hello.".into(), false)
        );
        assert_eq!(
            ask_at(Source::Server, &other).unwrap(),
            ("Été.".into(), true)
        );
    }

    #[test]
    fn what_goes_wrong_is_said() {
        let ask_with = |answer: &'static str| {
            let address = server(vec![("/v1/chat/completions", vec![answer], 0)]);
            ask(
                &request(Source::Server, &address),
                Duration::from_secs(2),
                &AtomicBool::new(false),
                || false,
            )
            .unwrap_err()
        };
        assert_eq!(ask_with("{oops}\n"), BAD_ANSWER);
        assert_eq!(
            ask_with("data: {\"error\":{\"message\":\"out of\\nmemory\"}}\n"),
            "The text model server refused: out of memory"
        );
        assert!(ask_with("data: {\"choices\":[]}\n").contains("in the middle"));
        let gone = ask(
            &request(Source::Server, &server(vec![])),
            Duration::from_secs(2),
            &AtomicBool::new(false),
            || false,
        );
        assert_eq!(
            gone.unwrap_err(),
            "The text model server refused: not there"
        );
        // Nobody listens on a port that was just given back.
        let closed = TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap();
        let started = Instant::now();
        let nobody = ask(
            &request(Source::Server, &closed.to_string()),
            Duration::from_secs(5),
            &AtomicBool::new(false),
            || false,
        );
        assert_eq!(nobody.unwrap_err(), NO_ANSWER);
        assert!(started.elapsed() < Duration::from_secs(2));
    }

    #[test]
    fn a_job_ends_when_its_time_is_up_or_it_is_cancelled() {
        let slow = |stop: &AtomicBool| {
            while !stop.load(Ordering::SeqCst) {
                thread::sleep(Duration::from_millis(5));
            }
            Ok(())
        };
        let started = Instant::now();
        assert_eq!(
            run_job("slow", Duration::from_millis(60), slow).unwrap_err(),
            TOO_SLOW
        );
        assert!(!jobs().contains_key("slow"));

        let cancelling = thread::spawn(|| {
            while !jobs().contains_key("cancelled") {
                thread::sleep(Duration::from_millis(2));
            }
            text_engine_cancel("cancelled".into());
        });
        assert_eq!(
            run_job("cancelled", Duration::from_secs(20), slow).unwrap_err(),
            CANCELLED
        );
        cancelling.join().unwrap();

        // A second one of the same name takes over, and can be cancelled too.
        let first = thread::spawn(move || run_job("twice", Duration::from_secs(20), slow));
        while !jobs().contains_key("twice") {
            thread::sleep(Duration::from_millis(2));
        }
        let second = run_job("twice", Duration::from_secs(20), |_| {
            thread::sleep(Duration::from_millis(60));
            Ok(jobs().contains_key("twice"))
        });
        assert_eq!(first.join().unwrap().unwrap_err(), CANCELLED);
        assert!(second.unwrap(), "the first one took the second one's name");
        assert!(started.elapsed() < Duration::from_secs(10));
    }

    #[test]
    fn a_download_adds_up_its_parts() {
        let address = server(vec![(
            "/api/pull",
            vec![
                "{\"status\":\"pulling manifest\"}\n",
                "{\"status\":\"pulling a\",\"digest\":\"a\",\"total\":100,\"completed\":40}\n",
                "{\"status\":\"pulling a\",\"digest\":\"a\",\"total\":100,\"completed\":100}\n",
                "{\"status\":\"pulling b\",\"digest\":\"b\",\"total\":50}\n",
                "{\"status\":\"success\"}\n",
            ],
            230,
        )]);
        let mut heard = vec![];
        download(
            &base_of(Source::Ollama, &address).unwrap(),
            "small:2b",
            &AtomicBool::new(false),
            |progress| heard.push((progress.done_bytes, progress.total_bytes)),
        )
        .unwrap();
        assert_eq!(heard, [(40, 100), (100, 100), (100, 150)]);
    }

    #[test]
    fn requests_that_make_no_sense_are_refused() {
        let mut long = request(Source::Ollama, "");
        long.text = "a".repeat(LONGEST_TEXT);
        assert!(check_request(&long).is_err());
        let mut seen = request(Source::Ollama, "");
        seen.picture = Some(1);
        assert!(check_request(&seen).is_err(), "only in a conversation");
        seen.source = Source::OpenRouter;
        seen.picture = Some(u32::MAX);
        assert!(check_request(&seen)
            .unwrap_err()
            .contains("no longer there"));
        let (_alone, picture) = screen_picture::kept_alone(900, 900, false);
        seen.picture = Some(picture);
        assert!(check_request(&seen).unwrap() > Duration::from_millis(seen.budget_ms));
        drop(_alone);
        let (_alone, unseen) = screen_picture::kept_alone(90, 90, true);
        seen.picture = Some(unseen);
        assert_eq!(check_request(&seen).unwrap_err(), STAYS);
        let mut nameless = request(Source::Ollama, "");
        nameless.model = String::new();
        assert!(check_request(&nameless).is_err());
        assert!(check_model("hf.co/bartowski/Some-Model_3B-GGUF:Q4_K_M").is_ok());
        assert!(check_model("a/../b").is_err() && check_model("a\nb").is_err());
    }
}
