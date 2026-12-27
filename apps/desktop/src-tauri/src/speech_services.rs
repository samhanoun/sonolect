//! Speech models that Sonolect does not run itself: online services with the
//! user's own key, and a server of the user's own.
//!
//! When one of them does not answer, the recording goes on with the local
//! model. Whatever leaves this computer is blocked while "Local only" is on;
//! a server on this computer may always be asked.
use super::{
    local_engine, online,
    streaming::{wav_bytes, Transcriber, SAMPLE_RATE},
    text_engine::{at, client, on_this_computer, server_address},
    WhisperResult, WhisperSegment,
};
use reqwest::{
    blocking::{RequestBuilder, Response},
    header::CONTENT_TYPE,
    Url,
};
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    io::Read,
    process,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex, PoisonError,
    },
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

const NO_ADDRESS: &str = "Enter the address of your speech server in Models & voices first.";
const NO_MODEL: &str = "Choose a speech model in Models & voices first.";
const ONLY_LOCAL: &str =
    "Local only is on. This speech server runs on another computer, so nothing was sent.";
const NO_CONNECTION: &str = "The provider connection failed or timed out.";
const BAD_ANSWER: &str = "Invalid transcription response.";
const NO_CREDITS: u16 = 402;

/// More than the text of any piece.
const LONGEST_ANSWER: u64 = 4 * 1024 * 1024;
/// Some services refuse a shorter recording, and a model hears nothing in it.
const SHORTEST_PIECE: usize = 17_600;
/// A server that failed so soon may work the next moment.
const TRY_AGAIN_WITHIN: Duration = Duration::from_secs(2);
/// How long to wait for a first sign of a service.
const GREETING_TIME: Duration = Duration::from_secs(5);
/// How long one second of a sample may take, a model being loaded for it.
const TEST_TIME: Duration = Duration::from_secs(60);

/// As many words as the services advise, and as much as Whisper reads.
const MOST_WORDS: usize = 50;
const WORDS_CHARACTERS: usize = 800;

/// What the page sets once for every recording.
struct Options {
    /// Of the user's own server.
    address: String,
    /// The user's dictionary: names to expect.
    words: Vec<String>,
}

static OPTIONS: Mutex<Options> = Mutex::new(Options {
    address: String::new(),
    words: Vec::new(),
});

/// Tells where the user's own server is, and the words of the dictionary.
#[tauri::command]
pub fn set_speech_service_options(address: String, words: Vec<String>) {
    *OPTIONS.lock().unwrap_or_else(PoisonError::into_inner) = Options { address, words };
}

/// Whether this is a service for speech alone, with a key of its own.
pub(crate) fn is_speech_only(provider: &str) -> bool {
    matches!(provider, "openai" | "groq" | "deepgram" | "server")
}

/// How a service takes a recording.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Form {
    /// JSON, with the sound in base64.
    OpenRouter,
    /// A form with a file, as OpenAI has it and many servers do.
    OpenAi,
    /// The sound alone. Everything else stands in the address.
    Deepgram,
}

/// Why a service gave no text.
#[derive(Clone, Debug, PartialEq)]
enum Failure {
    /// Nobody answers, or not in time.
    Silent(String),
    /// The server is in trouble. The next moment it may work again.
    Broken(String),
    /// The key or the account is refused, and will be the next time.
    Key(String),
    /// This request is refused, for its model, say.
    Refused(String),
}

impl Failure {
    fn said(self) -> String {
        match self {
            Self::Silent(said) | Self::Broken(said) | Self::Key(said) | Self::Refused(said) => said,
        }
    }
}

/// Whether the local model took over from a service in a recording.
#[derive(Clone, Default)]
pub(crate) struct TookOver(Arc<AtomicBool>);

impl TookOver {
    pub(crate) fn happened(&self) -> bool {
        self.0.load(Ordering::SeqCst)
    }
    fn set(&self) {
        self.0.store(true, Ordering::SeqCst);
    }
}

/// Makes the local transcriber once it is needed. It is told whether all that
/// the service wrote down until then is English: only then may the local model
/// go on in English, as somebody can wish who dictates in another language.
pub(crate) type LocalModel = Box<dyn FnOnce(bool) -> Result<Transcriber, String> + Send>;

/// What goes to another computer waits for the user's word.
fn guard(provider: &str, here: bool, cloud: bool) -> Result<(), String> {
    if here || cloud {
        Ok(())
    } else if provider == "server" {
        Err(ONLY_LOCAL.into())
    } else {
        online::guard_cloud(false)
    }
}

/// The address of the user's own server. Some copy it with the whole path.
fn server_base(typed: &str) -> Result<Url, String> {
    let typed = typed.trim().trim_end_matches('/');
    if typed.is_empty() {
        return Err(NO_ADDRESS.into());
    }
    server_address(typed.strip_suffix("/audio/transcriptions").unwrap_or(typed))
}

/// How the key of the user's own server is stored: with the server it is for.
/// Another address may belong to somebody else, who must not get it.
pub(crate) fn tied_key(address: &str, key: &str) -> Result<String, String> {
    let server = server_base(address)?.origin().ascii_serialization();
    Ok(format!("{server} {key}"))
}

fn key_for(stored: &str, server: &Url) -> Option<String> {
    let (origin, key) = stored.split_once(' ')?;
    (origin == server.origin().ascii_serialization()).then(|| key.to_owned())
}

/// Few people lock the server they run for themselves, so there may be none.
fn server_key(server: &Url) -> Option<String> {
    key_for(&online::read_key("server").ok()?, server)
}

/// Whether a key is stored for the server at this address.
pub(crate) fn has_key(address: &str) -> bool {
    server_base(address).is_ok_and(|server| server_key(&server).is_some())
}

fn endpoint(provider: &str, address: &str) -> Result<Url, String> {
    let fixed = match provider {
        "openai" => "https://api.openai.com/v1/audio/transcriptions",
        "groq" => "https://api.groq.com/openai/v1/audio/transcriptions",
        "deepgram" => "https://api.deepgram.com/v1/listen",
        "server" => {
            let base = server_base(address)?;
            return Url::parse(&at(&base, "/v1/audio/transcriptions"))
                .map_err(|_| NO_ADDRESS.into());
        }
        other => online::speech_endpoint(other, "stt")?,
    };
    Url::parse(fixed).map_err(|_| "Unknown model provider.".into())
}

/// "fr-CA" is asked for as "fr".
fn short(language: &str) -> &str {
    language.split('-').next().unwrap_or(language)
}

/// A language as Sonolect writes it: some answer "french", others "fr-FR".
fn language_code(said: &str) -> Option<String> {
    let said = said.trim().to_lowercase();
    let said = short(&said);
    if said.is_empty() || !local_engine::knows_language(said) {
        return None;
    }
    whisper_rs::get_lang_id(said)
        .and_then(whisper_rs::get_lang_str)
        .map(str::to_owned)
}

/// The words that fit into a request. The ones that matter most come last.
fn fitting(words: &[String]) -> Vec<String> {
    let mut left = WORDS_CHARACTERS;
    let mut fitting: Vec<String> = words
        .iter()
        .rev()
        .map(|word| word.replace(char::is_control, " ").trim().to_owned())
        // OpenAI refuses a whole request for one of these signs.
        .filter(|word| !word.is_empty() && !word.contains(['<', '>']))
        .filter(|word| {
            let fits = word.len() + 2 <= left;
            if fits {
                left -= word.len() + 2;
            }
            fits
        })
        .take(MOST_WORDS)
        .collect();
    fitting.reverse();
    fitting
}

/// One service, as chosen for a recording.
pub(crate) struct Service {
    provider: String,
    form: Form,
    endpoint: Url,
    here: bool,
    model: String,
    key: Option<String>,
    /// The language of the recording, if it is known.
    language: Option<String>,
    /// The languages the user speaks, if it is not.
    among: Vec<String>,
    words: Vec<String>,
    /// Asks when each sentence was said. Not every model can tell.
    timed: bool,
}

impl Service {
    /// The chosen service, checked before anything is recorded for it.
    pub(crate) fn choose(
        provider: &str,
        model: &str,
        language: Option<String>,
        among: Vec<String>,
    ) -> Result<Self, String> {
        let (address, words) = {
            let options = OPTIONS.lock().unwrap_or_else(PoisonError::into_inner);
            (options.address.clone(), options.words.clone())
        };
        let mut service = Self::new(provider, &address, model)?;
        guard(provider, service.here, online::cloud_enabled())?;
        service.key = if provider == "server" {
            server_key(&service.endpoint)
        } else {
            Some(online::read_key(provider)?)
        };
        service.language = language;
        service.among = among;
        service.words = fitting(&words);
        Ok(service)
    }

    fn new(provider: &str, address: &str, model: &str) -> Result<Self, String> {
        let endpoint = endpoint(provider, address)?;
        let model = model.trim();
        if model.is_empty()
            || model.len() > 200
            || model.contains("..")
            || !model.chars().all(|c| c.is_ascii_graphic() || c == ' ')
        {
            return Err(NO_MODEL.into());
        }
        let form = match provider {
            "openrouter" => Form::OpenRouter,
            "deepgram" => Form::Deepgram,
            _ => Form::OpenAi,
        };
        Ok(Self {
            provider: provider.into(),
            form,
            here: on_this_computer(&endpoint),
            endpoint,
            timed: provider == "server" || model.contains("whisper"),
            model: model.into(),
            key: None,
            language: None,
            among: vec![],
            words: vec![],
        })
    }

    /// Without a local model to go on with, a slow answer is better than none.
    /// The user's own server may have to load its model first.
    fn patience(&self, samples: usize, local: bool) -> Duration {
        let length = Duration::from_secs_f64(samples as f64 / SAMPLE_RATE as f64);
        match (local, self.provider.as_str()) {
            (false, _) => online::request_timeout(samples * 2),
            (true, "server") => Duration::from_secs(30) + 2 * length,
            (true, _) => Duration::from_secs(10) + length,
        }
    }

    /// Opens the connection while the user speaks, so that the first piece
    /// finds it ready. Nothing of the user goes along. `silent` runs when
    /// nobody answers.
    pub(crate) fn greet(&self, silent: impl FnOnce() + Send + 'static) -> Arc<AtomicBool> {
        let unreachable = Arc::new(AtomicBool::new(false));
        let (endpoint, here) = (self.endpoint.clone(), self.here);
        let found = Arc::clone(&unreachable);
        thread::spawn(move || {
            let answered = client(here)
                .is_ok_and(|client| client.head(endpoint).timeout(GREETING_TIME).send().is_ok());
            if !answered {
                found.store(true, Ordering::SeqCst);
                silent();
            }
        });
        unreachable
    }

    /// Transcribes a WAV of any length, without a local model to help.
    pub(crate) fn transcribe_wav(&mut self, wav: &[u8]) -> Result<WhisperResult, String> {
        self.ask(wav, online::request_timeout(wav.len()))
            .map_err(Failure::said)
    }

    fn ask(&mut self, wav: &[u8], patience: Duration) -> Result<WhisperResult, Failure> {
        let started = Instant::now();
        match self.ask_once(wav, patience) {
            Err(Failure::Broken(_)) if started.elapsed() < TRY_AGAIN_WITHIN => {
                self.ask_once(wav, patience)
            }
            // A server whose model knows no timings refuses to be asked.
            Err(Failure::Refused(_)) if self.timed && self.provider == "server" => {
                self.timed = false;
                self.ask_once(wav, patience)
            }
            answer => answer,
        }
    }

    fn ask_once(&self, wav: &[u8], patience: Duration) -> Result<WhisperResult, Failure> {
        let request = self.request(wav).map_err(Failure::Refused)?;
        guard(&self.provider, self.here, online::cloud_enabled()).map_err(Failure::Refused)?;
        let response = request.timeout(patience).send().map_err(|error| {
            if error.is_connect() || error.is_timeout() {
                Failure::Silent(NO_CONNECTION.into())
            } else {
                Failure::Broken(NO_CONNECTION.into())
            }
        })?;
        let answer = self.read(response)?;
        self.heard(&answer)
            .ok_or_else(|| Failure::Broken("The provider returned no transcript field.".into()))
    }

    fn read(&self, response: Response) -> Result<Value, Failure> {
        let code = response.status().as_u16();
        let mut body = vec![];
        // Read to its end, or the connection cannot be used again.
        response
            .take(LONGEST_ANSWER)
            .read_to_end(&mut body)
            .map_err(|_| Failure::Broken("The provider response was interrupted.".into()))?;
        if (200..300).contains(&code) {
            serde_json::from_slice(&body).map_err(|_| Failure::Broken(BAD_ANSWER.into()))
        } else {
            Err(failure(code, &body, self.key.as_deref()))
        }
    }

    fn request(&self, wav: &[u8]) -> Result<RequestBuilder, String> {
        let client = client(self.here)?;
        let language = self.language.as_deref().map(short);
        // A list of one is as good as an answer.
        let language = language.or(match self.among.as_slice() {
            [only] => Some(short(only)),
            _ => None,
        });
        match self.form {
            Form::OpenRouter => {
                let mut body = online::transcription_body(&self.model, wav, language);
                if !self.words.is_empty() {
                    body["prompt"] = json!(self.words.join(", "));
                }
                Ok(self
                    .signed(client.post(self.endpoint.clone()))
                    .header(CONTENT_TYPE, "application/json")
                    .body(body.to_string()))
            }
            Form::OpenAi => {
                let (kind, body) = multipart(&self.fields(language), wav);
                Ok(self
                    .signed(client.post(self.endpoint.clone()))
                    .header(CONTENT_TYPE, kind)
                    .body(body))
            }
            Form::Deepgram => {
                let request = client
                    .post(self.with_wishes(language))
                    .header(CONTENT_TYPE, "audio/wav")
                    .body(wav.to_vec());
                Ok(match &self.key {
                    Some(key) => request.header("authorization", format!("Token {key}")),
                    None => request,
                })
            }
        }
    }

    fn signed(&self, request: RequestBuilder) -> RequestBuilder {
        match &self.key {
            Some(key) => request.bearer_auth(key),
            None => request,
        }
    }

    /// What goes with the file. OpenAI's newest model takes words and
    /// languages as lists; the others read the words as a text that came
    /// before.
    fn fields(&self, language: Option<&str>) -> Vec<(&'static str, String)> {
        let mut fields = vec![("model", self.model.clone())];
        if self.model.starts_with("gpt-transcribe") {
            fields.extend(self.words.iter().map(|word| ("keywords[]", word.clone())));
            match language {
                Some(language) => fields.push(("languages[]", language.into())),
                None => fields.extend(
                    self.among
                        .iter()
                        .map(|language| ("languages[]", short(language).to_owned())),
                ),
            }
        } else {
            if let Some(language) = language {
                fields.push(("language", language.into()));
            }
            // The one that tells speakers apart takes no text before.
            if !self.words.is_empty() && !self.model.ends_with("-diarize") {
                fields.push(("prompt", self.words.join(", ") + "."));
            }
        }
        let answer = if self.timed { "verbose_json" } else { "json" };
        fields.push(("response_format", answer.into()));
        fields
    }

    /// Deepgram's address, with everything it has to know.
    fn with_wishes(&self, language: Option<&str>) -> Url {
        let mut url = self.endpoint.clone();
        {
            let mut wishes = url.query_pairs_mut();
            wishes
                .append_pair("model", &self.model)
                .append_pair("smart_format", "true")
                .append_pair("punctuate", "true")
                .append_pair("utterances", "true")
                // The user's voice is not there to train its models.
                .append_pair("mip_opt_out", "true");
            match (language, self.among.as_slice()) {
                (Some(language), _) => {
                    wishes.append_pair("language", language);
                }
                (None, []) => {
                    wishes.append_pair("detect_language", "true");
                }
                (None, among) => {
                    for language in among {
                        wishes.append_pair("detect_language", short(language));
                    }
                }
            }
            if self.model.starts_with("nova-3") {
                for word in &self.words {
                    wishes.append_pair("keyterm", word);
                }
            }
        }
        url
    }

    /// The words of an answer. None: there is no text in it.
    fn heard(&self, answer: &Value) -> Option<WhisperResult> {
        let (text, sentences, words_of, language) = if self.form == Form::Deepgram {
            let channel = answer.pointer("/results/channels/0")?;
            (
                channel.pointer("/alternatives/0/transcript")?.as_str()?,
                answer.pointer("/results/utterances"),
                "transcript",
                channel.get("detected_language"),
            )
        } else {
            (
                answer.get("text")?.as_str()?,
                answer.get("segments"),
                "text",
                answer
                    .get("language")
                    .or_else(|| answer.pointer("/languages/0/code")),
            )
        };
        let milliseconds = |sentence: &Value, at: &str| {
            Some((sentence.get(at)?.as_f64()?.max(0.0) * 1000.0).round() as u64)
        };
        let segments = sentences
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .filter_map(|sentence| {
                let text = sentence.get(words_of)?.as_str()?.trim();
                (!text.is_empty()).then_some(())?;
                Some(WhisperSegment {
                    start_ms: milliseconds(sentence, "start")?,
                    end_ms: milliseconds(sentence, "end")?,
                    text: text.to_owned(),
                    ..Default::default()
                })
            })
            .collect();
        Some(WhisperResult {
            text: text.trim().to_owned(),
            segments,
            language: language
                .and_then(Value::as_str)
                .and_then(language_code)
                .or_else(|| self.language.clone()),
            ..Default::default()
        })
    }
}

/// What an answer other than a yes means. What the service says goes along,
/// but never the key, which some of them repeat.
fn failure(code: u16, body: &[u8], key: Option<&str>) -> Failure {
    let answer: Value = serde_json::from_slice(body).unwrap_or_default();
    let out_of_credits =
        answer.pointer("/error/code").and_then(Value::as_str) == Some("insufficient_quota");
    let code = if out_of_credits { NO_CREDITS } else { code };
    let reason = online::reason_of(code);
    if matches!(code, 401 | 403) {
        return Failure::Key(reason.into());
    }
    // Looked for in the whole text: shortened, it could end within the key.
    let said = match online::error_detail(body) {
        Some(detail) if !key.is_some_and(|key| detail.contains(key)) => {
            format!("{reason} ({})", online::shortened(&detail))
        }
        _ => reason.into(),
    };
    match code {
        NO_CREDITS => Failure::Key(said),
        408 | 429 => Failure::Silent(said),
        500..=599 => Failure::Broken(said),
        _ => Failure::Refused(said),
    }
}

/// A form with a file in it, and its content type.
fn multipart(fields: &[(&str, String)], wav: &[u8]) -> (String, Vec<u8>) {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let edge = format!("part-{now:032x}-{:08x}", process::id());
    let mut body = Vec::with_capacity(wav.len() + 2048);
    for (name, value) in fields {
        body.extend_from_slice(
            format!(
                "--{edge}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n"
            )
            .as_bytes(),
        );
    }
    body.extend_from_slice(
        format!(
            "--{edge}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"audio.wav\"\r\nContent-Type: audio/wav\r\n\r\n"
        )
        .as_bytes(),
    );
    body.extend_from_slice(wav);
    body.extend_from_slice(format!("\r\n--{edge}--\r\n").as_bytes());
    (format!("multipart/form-data; boundary={edge}"), body)
}

/// A piece as a WAV that is long enough for every service.
fn piece_as_wav(samples: &[i16]) -> Vec<u8> {
    if samples.len() >= SHORTEST_PIECE {
        return wav_bytes(samples);
    }
    let mut padded = samples.to_vec();
    padded.resize(SHORTEST_PIECE, 0);
    wav_bytes(&padded)
}

/// Transcribes each piece of a recording with `service`. Once it does not
/// answer, `local` does this piece and all that follow: whoever speaks does
/// not wait again and again. A refused key is said, not covered up.
/// `unreachable` is what the greeting found out.
pub(crate) fn transcriber(
    mut service: Service,
    local: Option<LocalModel>,
    unreachable: Arc<AtomicBool>,
    took_over: TookOver,
) -> Transcriber {
    let has_local = local.is_some();
    with_local(
        move |samples| {
            if has_local && unreachable.load(Ordering::SeqCst) {
                return Err(Failure::Silent(NO_CONNECTION.into()));
            }
            let patience = service.patience(samples.len(), has_local);
            service.ask(&piece_as_wav(samples), patience)
        },
        local,
        took_over,
    )
}

fn with_local(
    mut ask: impl FnMut(&[i16]) -> Result<WhisperResult, Failure> + Send + 'static,
    mut waiting: Option<LocalModel>,
    took_over: TookOver,
) -> Transcriber {
    let mut local: Option<Transcriber> = None;
    let mut refused: Option<String> = None;
    let mut all_english = true;
    Box::new(move |samples| {
        if let Some(refused) = &refused {
            return Err(refused.clone());
        }
        if local.is_none() {
            match ask(samples) {
                Ok(result) => {
                    all_english &= !result.has_text() || result.reads_english();
                    return Ok(result);
                }
                Err(Failure::Key(said)) => {
                    refused = Some(said.clone());
                    return Err(said);
                }
                Err(Failure::Refused(said)) => return Err(said),
                Err(Failure::Silent(said) | Failure::Broken(said)) => {
                    local = waiting.take().and_then(|make| make(all_english).ok());
                    if local.is_none() {
                        return Err(said);
                    }
                }
            }
        }
        let result = local.as_mut().ok_or(NO_CONNECTION)?(samples)?;
        took_over.set();
        Ok(result)
    })
}

/// One second of a machine's voice. The test sends nothing of the user.
fn sample() -> Vec<u8> {
    const CLIP: &[u8] = include_bytes!("../fixtures/speaker-clip.wav");
    const HEADER: usize = 44;
    let second: Vec<i16> = CLIP[HEADER..][..2 * SAMPLE_RATE as usize]
        .as_chunks::<2>()
        .0
        .iter()
        .map(|sample| i16::from_le_bytes(*sample))
        .collect();
    wav_bytes(&second)
}

/// Sends the sample, and tells how long the answer took in milliseconds.
#[tauri::command]
pub async fn test_speech_service(provider: String, model: String) -> Result<u64, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut service = Service::choose(&provider, &model, Some("en".into()), vec![])?;
        service.words.clear();
        try_out(&mut service)
    })
    .await
    .map_err(|_| "Online transcription was interrupted.".to_string())?
}

fn try_out(service: &mut Service) -> Result<u64, String> {
    let started = Instant::now();
    service.ask(&sample(), TEST_TIME).map_err(Failure::said)?;
    Ok(started.elapsed().as_millis() as u64)
}

/// What is known about the user's own server.
#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerStatus {
    running: bool,
    /// The address asked, as it was understood.
    address: String,
    /// It runs on this computer.
    here: bool,
    /// Others in the same network could listen to what is sent there.
    unencrypted: bool,
    /// The names of its models. Some servers do not tell.
    models: Vec<String>,
}

/// Asks the user's own server for its models.
#[tauri::command]
pub async fn speech_server_status(address: String) -> Result<ServerStatus, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let key = server_key(&server_base(&address)?);
        server_status(&address, online::cloud_enabled(), key)
    })
    .await
    .map_err(|error| error.to_string())?
}

fn server_status(address: &str, cloud: bool, key: Option<String>) -> Result<ServerStatus, String> {
    let base = server_base(address)?;
    let here = on_this_computer(&base);
    guard("server", here, cloud)?;
    let mut request = client(here)?
        .get(at(&base, "/v1/models"))
        .timeout(GREETING_TIME);
    if let Some(key) = key {
        request = request.bearer_auth(key);
    }
    let answer = request.send();
    let running = answer.is_ok();
    let listed: Value = answer
        .ok()
        .and_then(|answer| serde_json::from_reader(answer.take(LONGEST_ANSWER)).ok())
        .unwrap_or_default();
    let models = listed
        .get("data")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|model| model.get("id")?.as_str().map(str::to_owned))
        .collect();
    Ok(ServerStatus {
        running,
        unencrypted: base.scheme() == "http" && !here,
        address: base.as_str().trim_end_matches('/').to_owned(),
        here,
        models,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::{BufRead, BufReader, Write},
        net::{TcpListener, TcpStream},
        sync::atomic::AtomicUsize,
    };

    const KEY: &str = "test-key-1234";

    #[derive(Debug)]
    struct Asked {
        head: String,
        body: Vec<u8>,
    }

    impl Asked {
        fn text(&self) -> String {
            String::from_utf8_lossy(&self.body).into_owned()
        }
        fn first_line(&self) -> &str {
            self.head.lines().next().unwrap_or_default()
        }
        /// The value of a field of a form.
        fn fields(&self, name: &str) -> Vec<String> {
            self.text()
                .split(&format!("name=\"{name}\"\r\n\r\n"))
                .skip(1)
                .filter_map(|rest| rest.split("\r\n--").next().map(str::to_owned))
                .collect()
        }
    }

    /// A service on this computer. It gives its answers in turn, the last one
    /// again and again. Status 0 closes the connection instead, 1 never
    /// answers.
    struct Fake {
        address: String,
        asked: Arc<Mutex<Vec<Asked>>>,
        connections: Arc<AtomicUsize>,
    }

    impl Fake {
        fn start(answers: &[(u16, &str)]) -> Self {
            let listener = TcpListener::bind("127.0.0.1:0").unwrap();
            let fake = Self {
                address: format!("http://{}", listener.local_addr().unwrap()),
                asked: Arc::default(),
                connections: Arc::default(),
            };
            let answers: Vec<(u16, String)> = answers
                .iter()
                .map(|(code, body)| (*code, (*body).to_owned()))
                .collect();
            let (asked, connections) = (Arc::clone(&fake.asked), Arc::clone(&fake.connections));
            thread::spawn(move || {
                for stream in listener.incoming().flatten() {
                    connections.fetch_add(1, Ordering::SeqCst);
                    let (answers, asked) = (answers.clone(), Arc::clone(&asked));
                    thread::spawn(move || serve(stream, &answers, &asked));
                }
            });
            fake
        }

        fn service(&self, provider: &str, model: &str) -> Service {
            let mut service = Service::new(provider, &self.address, model).unwrap();
            if provider != "server" {
                let path = service.endpoint.path().to_owned();
                service.endpoint = Url::parse(&format!("{}{path}", self.address)).unwrap();
                service.here = true;
            }
            service.key = Some(KEY.into());
            service
        }

        fn count(&self) -> usize {
            self.asked.lock().unwrap().len()
        }

        fn last(&self) -> Asked {
            self.asked.lock().unwrap().pop().unwrap()
        }
    }

    fn serve(stream: TcpStream, answers: &[(u16, String)], asked: &Mutex<Vec<Asked>>) {
        let mut out = stream.try_clone().unwrap();
        let mut from = BufReader::new(stream);
        loop {
            let mut head = String::new();
            while !head.ends_with("\r\n\r\n") {
                if from.read_line(&mut head).unwrap_or(0) == 0 {
                    return;
                }
            }
            if head.starts_with("HEAD ") {
                let _ = out.write_all(b"HTTP/1.1 405 No\r\nContent-Length: 0\r\n\r\n");
                continue;
            }
            let length = head
                .lines()
                .find_map(|line| {
                    line.to_lowercase()
                        .strip_prefix("content-length: ")?
                        .parse()
                        .ok()
                })
                .unwrap_or(0);
            let mut body = vec![0; length];
            from.read_exact(&mut body).unwrap();
            let turn = {
                let mut asked = asked.lock().unwrap();
                asked.push(Asked { head, body });
                asked.len() - 1
            };
            let (code, answer) = &answers[turn.min(answers.len() - 1)];
            match code {
                0 => return,
                1 => thread::sleep(Duration::from_secs(30)),
                code => {
                    let _ = write!(
                        out,
                        "HTTP/1.1 {code} Answer\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{answer}",
                        answer.len()
                    );
                }
            }
        }
    }

    const SOON: Duration = Duration::from_secs(5);
    const HELLO: &str = r#"{"text":" Hello Ada."}"#;

    fn ask(service: &mut Service) -> Result<WhisperResult, Failure> {
        service.ask(&piece_as_wav(&[100; 16_000]), SOON)
    }

    fn with_wishes(mut service: Service) -> Service {
        service.words = fitting(&["Ada Lovelace".into(), "Grace\nHopper".into(), "<b>".into()]);
        service.among = vec!["fr-FR".into(), "en".into()];
        service
    }

    #[test]
    fn openai_takes_words_and_languages_as_lists() {
        let fake = Fake::start(&[(
            200,
            r#"{"text":" Bonjour Ada.","languages":[{"code":"fr"}]}"#,
        )]);
        let mut service = with_wishes(fake.service("openai", "gpt-transcribe"));
        let result = ask(&mut service).unwrap();
        assert_eq!(result.text, "Bonjour Ada.");
        assert_eq!(result.language.as_deref(), Some("fr"));
        let asked = fake.last();
        assert_eq!(asked.first_line(), "POST /v1/audio/transcriptions HTTP/1.1");
        assert!(asked.head.contains(&format!("authorization: Bearer {KEY}")));
        assert!(asked
            .head
            .contains("content-type: multipart/form-data; boundary="));
        assert_eq!(asked.fields("model"), ["gpt-transcribe"]);
        assert_eq!(asked.fields("keywords[]"), ["Ada Lovelace", "Grace Hopper"]);
        assert_eq!(asked.fields("languages[]"), ["fr", "en"]);
        assert_eq!(asked.fields("response_format"), ["json"]);
        assert!(asked.fields("language").is_empty() && asked.fields("prompt").is_empty());
        // The sound arrives as it was, padded to what every service takes.
        let wav = piece_as_wav(&[100; 16_000]);
        assert_eq!(wav.len(), 44 + 2 * SHORTEST_PIECE);
        assert!(asked.body.windows(wav.len()).any(|part| part == wav));
    }

    #[test]
    fn whisper_models_tell_when_each_sentence_was_said() {
        let fake = Fake::start(&[(
            200,
            r#"{"text":" Hallo. Ada.","language":"German","segments":[
                {"start":0.0,"end":1.25,"text":" Hallo."},{"start":1.5,"end":2,"text":" Ada."},
                {"start":2,"end":3,"text":" "}]}"#,
        )]);
        let mut service = with_wishes(fake.service("groq", "whisper-large-v3-turbo"));
        service.language = Some("de-DE".into());
        let result = ask(&mut service).unwrap();
        assert_eq!(result.text, "Hallo. Ada.");
        assert_eq!(result.language.as_deref(), Some("de"));
        assert_eq!(result.segments.len(), 2);
        assert_eq!(result.segments[1].start_ms, 1500);
        assert_eq!(result.segments[1].end_ms, 2000);
        assert_eq!(result.segments[1].text, "Ada.");
        let asked = fake.last();
        assert_eq!(
            asked.first_line(),
            "POST /openai/v1/audio/transcriptions HTTP/1.1"
        );
        assert_eq!(asked.fields("language"), ["de"]);
        assert_eq!(asked.fields("prompt"), ["Ada Lovelace, Grace Hopper."]);
        assert_eq!(asked.fields("response_format"), ["verbose_json"]);
    }

    #[test]
    fn openrouter_takes_json() {
        let fake = Fake::start(&[(200, HELLO)]);
        let mut service = with_wishes(fake.service("openrouter", "vendor/stt"));
        assert_eq!(ask(&mut service).unwrap().text, "Hello Ada.");
        let asked = fake.last();
        assert_eq!(
            asked.first_line(),
            "POST /api/v1/audio/transcriptions HTTP/1.1"
        );
        let body: Value = serde_json::from_slice(&asked.body).unwrap();
        assert_eq!(body["model"], "vendor/stt");
        assert_eq!(body["input_audio"]["format"], "wav");
        assert_eq!(body["prompt"], "Ada Lovelace, Grace Hopper");
        // One language of several would be a guess.
        assert!(body.get("language").is_none());
    }

    #[test]
    fn deepgram_takes_the_sound_alone() {
        let fake = Fake::start(&[(
            200,
            r#"{"results":{"channels":[{"detected_language":"en-US",
                "alternatives":[{"transcript":"Hello Ada. Hi."}]}],
                "utterances":[{"start":0.1,"end":1.0,"transcript":"Hello Ada."},
                {"start":1.2,"end":1.5,"transcript":"Hi."}]}}"#,
        )]);
        let mut service = with_wishes(fake.service("deepgram", "nova-3"));
        let result = ask(&mut service).unwrap();
        assert_eq!(result.text, "Hello Ada. Hi.");
        assert_eq!(result.language.as_deref(), Some("en"));
        assert_eq!(result.segments[1].start_ms, 1200);
        let asked = fake.last();
        assert_eq!(
            asked.first_line(),
            "POST /v1/listen?model=nova-3&smart_format=true&punctuate=true&utterances=true&mip_opt_out=true&detect_language=fr&detect_language=en&keyterm=Ada+Lovelace&keyterm=Grace+Hopper HTTP/1.1"
        );
        assert!(asked.head.contains(&format!("authorization: Token {KEY}")));
        assert!(asked.head.contains("content-type: audio/wav"));
        assert_eq!(asked.body, piece_as_wav(&[100; 16_000]));

        // An older model knows no such words, and a known language is said.
        let mut service = with_wishes(fake.service("deepgram", "nova-2"));
        service.language = Some("pt-BR".into());
        ask(&mut service).unwrap();
        let line = fake.last().first_line().to_owned();
        assert!(line.contains("&language=pt ") && !line.contains("keyterm"));
        assert!(!line.contains("detect_language"));
    }

    #[test]
    fn an_own_server_needs_no_key_and_may_know_no_timings() {
        let fake = Fake::start(&[
            (400, r#"{"detail":"verbose_json is not supported"}"#),
            (200, HELLO),
        ]);
        let mut service = Service::new(
            "server",
            &format!("{}/speech/v1/", fake.address),
            "vendor/small model",
        )
        .unwrap();
        assert_eq!(ask(&mut service).unwrap().text, "Hello Ada.");
        let asked = fake.last();
        assert_eq!(
            asked.first_line(),
            "POST /speech/v1/audio/transcriptions HTTP/1.1"
        );
        assert!(!asked.head.to_lowercase().contains("authorization"));
        assert_eq!(asked.fields("response_format"), ["json"]);
        // It is asked the right way from then on.
        ask(&mut service).unwrap();
        assert_eq!(fake.count(), 2);
    }

    #[test]
    fn the_address_may_be_typed_in_several_ways() {
        let to = |typed: &str| endpoint("server", typed).map(|url| url.to_string());
        for typed in [
            "localhost:8000",
            "http://localhost:8000/v1",
            "http://127.0.0.1:8000/v1/audio/transcriptions/",
        ] {
            assert_eq!(
                to(typed).unwrap(),
                "http://127.0.0.1:8000/v1/audio/transcriptions"
            );
        }
        assert_eq!(
            to("speech.example.com").unwrap(),
            "https://speech.example.com/v1/audio/transcriptions"
        );
        assert!(to("http://10.0.0.5:8000").is_ok());
        assert!(to("http://speech.example.com")
            .unwrap_err()
            .contains("https"));
        assert_eq!(to("  ").unwrap_err(), NO_ADDRESS);
        assert!(endpoint("opencode", "").is_err());
        assert!(endpoint("somebody", "").is_err());
    }

    #[test]
    fn local_only_stops_everything_that_leaves_this_computer() {
        for provider in ["openai", "groq", "deepgram", "openrouter"] {
            assert!(guard(provider, false, false).is_err());
            assert!(guard(provider, false, true).is_ok());
        }
        assert_eq!(guard("server", false, false).unwrap_err(), ONLY_LOCAL);
        assert!(guard("server", true, false).is_ok());
        // Another computer in the same network counts too. Nothing is sent:
        // the answer comes at once.
        let started = Instant::now();
        let mut service = Service::new("server", "http://10.255.255.1:8000", "any").unwrap();
        assert!(!service.here);
        assert_eq!(
            ask(&mut service).unwrap_err(),
            Failure::Refused(ONLY_LOCAL.into())
        );
        assert_eq!(
            server_status("http://10.255.255.1:8000", false, None).unwrap_err(),
            ONLY_LOCAL
        );
        assert!(started.elapsed() < Duration::from_millis(500));
        let mut service = Service::new("openai", "", "gpt-transcribe").unwrap();
        service.key = Some(KEY.into());
        assert!(matches!(ask(&mut service), Err(Failure::Refused(_))));
    }

    #[test]
    fn each_failure_is_told_apart_and_none_repeats_the_key() {
        let echo = format!(r#"{{"error":{{"message":"Incorrect API key: {KEY}"}}}}"#);
        assert_eq!(
            failure(401, echo.as_bytes(), Some(KEY)),
            Failure::Key(online::reason_of(401).into())
        );
        for code in [400, 402, 404, 408, 429, 500, 503] {
            assert!(!failure(code, echo.as_bytes(), Some(KEY))
                .said()
                .contains(KEY));
        }
        // A long text is shortened, and the end could be a part of the key.
        let long = format!(r#"{{"error":{{"message":"{} {KEY}"}}}}"#, "x".repeat(170));
        let said = failure(400, long.as_bytes(), Some(KEY)).said();
        assert_eq!(said, online::reason_of(400));
        let kind = |code: u16, body: &str| failure(code, body.as_bytes(), None);
        assert!(matches!(kind(403, "{}"), Failure::Key(_)));
        assert!(matches!(kind(402, "{}"), Failure::Key(_)));
        assert!(matches!(
            kind(429, r#"{"error":{"code":"insufficient_quota","message":"No credit"}}"#),
            Failure::Key(said) if said.contains("needs credits") && said.contains("No credit")
        ));
        assert!(matches!(kind(429, "{}"), Failure::Silent(_)));
        assert!(matches!(kind(408, "{}"), Failure::Silent(_)));
        assert!(matches!(kind(503, "<html>"), Failure::Broken(_)));
        assert!(matches!(
            kind(400, r#"{"err_code":"Bad Request","err_msg":"No such model"}"#),
            Failure::Refused(said) if said.contains("No such model")
        ));
        assert!(matches!(kind(307, ""), Failure::Refused(_)));
    }

    #[test]
    fn a_server_in_trouble_is_asked_twice_and_a_silent_one_once() {
        let fake = Fake::start(&[(502, "{}"), (200, HELLO)]);
        assert!(ask(&mut fake.service("openai", "gpt-transcribe")).is_ok());
        assert_eq!(fake.count(), 2);

        let fake = Fake::start(&[(0, ""), (200, HELLO)]);
        assert!(ask(&mut fake.service("groq", "whisper-large-v3")).is_ok());

        let fake = Fake::start(&[(200, "not what was asked for")]);
        assert_eq!(
            ask(&mut fake.service("deepgram", "nova-3")).unwrap_err(),
            Failure::Broken(BAD_ANSWER.into())
        );
        let fake = Fake::start(&[(200, r#"{"words":[]}"#)]);
        assert!(matches!(
            ask(&mut fake.service("server", "any")),
            Err(Failure::Broken(_))
        ));

        // One that takes the recording and never answers.
        let fake = Fake::start(&[(1, "")]);
        let mut service = fake.service("openai", "gpt-transcribe");
        let started = Instant::now();
        assert!(matches!(
            service.ask(&piece_as_wav(&[1; 100]), Duration::from_millis(300)),
            Err(Failure::Silent(_))
        ));
        assert!(started.elapsed() < Duration::from_secs(2));
        assert_eq!(fake.count(), 1);

        // Nobody is there at all.
        let nobody = {
            let gone = TcpListener::bind("127.0.0.1:0").unwrap();
            gone.local_addr().unwrap().to_string()
        };
        let mut service = Service::new("server", &nobody, "any").unwrap();
        assert!(matches!(ask(&mut service), Err(Failure::Silent(_))));
        let status = server_status(&nobody, false, None).unwrap();
        assert!(!status.running && status.here && status.models.is_empty());
    }

    fn local(asked: &Arc<AtomicUsize>) -> Option<LocalModel> {
        let asked = Arc::clone(asked);
        Some(Box::new(move |_| {
            Ok(Box::new(move |_: &[i16]| {
                asked.fetch_add(1, Ordering::SeqCst);
                Ok(WhisperResult {
                    text: "written here".into(),
                    segments: vec![],
                    language: None,
                    ..Default::default()
                })
            }))
        }))
    }

    #[test]
    fn the_local_model_takes_over_for_the_rest_of_the_recording() {
        let fake = Fake::start(&[(200, HELLO), (500, "{}"), (500, "{}"), (200, HELLO)]);
        let (here, took_over) = (Arc::default(), TookOver::default());
        let mut transcribe = transcriber(
            fake.service("openai", "gpt-transcribe"),
            local(&here),
            Arc::default(),
            took_over.clone(),
        );
        assert_eq!(transcribe(&[1; 16_000]).unwrap().text, "Hello Ada.");
        assert!(!took_over.happened());
        for _ in 0..3 {
            assert_eq!(transcribe(&[1; 16_000]).unwrap().text, "written here");
        }
        assert!(took_over.happened());
        // The piece that failed was tried twice, and the rest never sent.
        assert_eq!(fake.count(), 3);
        assert_eq!(here.load(Ordering::SeqCst), 3);
    }

    #[test]
    fn the_local_model_translates_only_what_is_all_in_english() {
        // What the service wrote before it broke off, and whether the local
        // model may go on in English.
        for (before, may) in [
            (&[][..], true),
            (&[r#"{"text":""}"#], true),
            (&[r#"{"text":"Hello Ada.","language":"english"}"#], true),
            (&[r#"{"text":"Bonjour Ada.","language":"french"}"#], false),
            // It did not say what it heard.
            (&[r#"{"text":"Bonjour Ada."}"#], false),
        ] {
            let mut answers: Vec<_> = before.iter().map(|answer| (200, *answer)).collect();
            answers.extend([(500, "{}"), (500, "{}")]);
            let fake = Fake::start(&answers);
            let (told, tell) = std::sync::mpsc::channel();
            let local: LocalModel = Box::new(move |all_english| {
                told.send(all_english).unwrap();
                Ok(Box::new(|_: &[i16]| Ok(WhisperResult::default())))
            });
            let mut transcribe = transcriber(
                fake.service("groq", "whisper-large-v3"),
                Some(local),
                Arc::default(),
                TookOver::default(),
            );
            for _ in 0..=before.len() {
                transcribe(&[1; 16_000]).unwrap();
            }
            assert_eq!(tell.try_recv(), Ok(may), "{before:?}");
        }
    }

    #[test]
    fn without_a_local_model_the_failure_is_said_and_the_next_piece_tried() {
        let fake = Fake::start(&[(429, "{}"), (200, HELLO)]);
        let took_over = TookOver::default();
        let mut transcribe = transcriber(
            fake.service("groq", "whisper-large-v3"),
            None,
            Arc::new(AtomicBool::new(true)),
            took_over.clone(),
        );
        assert!(transcribe(&[1; 16_000])
            .unwrap_err()
            .contains("rate-limiting"));
        assert_eq!(transcribe(&[1; 16_000]).unwrap().text, "Hello Ada.");
        assert!(!took_over.happened());
    }

    #[test]
    fn a_refused_key_is_said_and_never_covered_up() {
        let fake = Fake::start(&[(401, r#"{"err_code":"INVALID_AUTH"}"#)]);
        let (here, took_over) = (Arc::default(), TookOver::default());
        let mut transcribe = transcriber(
            fake.service("deepgram", "nova-3"),
            local(&here),
            Arc::default(),
            took_over.clone(),
        );
        for _ in 0..3 {
            assert_eq!(
                transcribe(&[1; 16_000]).unwrap_err(),
                online::reason_of(401)
            );
        }
        // It would be refused again: one question is enough.
        assert_eq!(fake.count(), 1);
        assert_eq!(here.load(Ordering::SeqCst), 0);
        assert!(!took_over.happened());
    }

    #[test]
    fn the_connection_is_opened_beforehand_and_used_again() {
        let fake = Fake::start(&[(200, HELLO)]);
        let service = fake.service("openai", "gpt-transcribe");
        let unreachable = service.greet(|| panic!("it answers"));
        thread::sleep(Duration::from_millis(300));
        assert!(!unreachable.load(Ordering::SeqCst));
        let mut transcribe = transcriber(service, None, unreachable, TookOver::default());
        for _ in 0..3 {
            transcribe(&[1; 16_000]).unwrap();
        }
        assert_eq!(fake.count(), 3);
        assert_eq!(fake.connections.load(Ordering::SeqCst), 1);
    }

    #[test]
    fn somebody_offline_does_not_wait_for_the_service() {
        let nobody = {
            let gone = TcpListener::bind("127.0.0.1:0").unwrap();
            gone.local_addr().unwrap().to_string()
        };
        let service = Service::new("server", &nobody, "any").unwrap();
        let (told, tell) = std::sync::mpsc::channel();
        let unreachable = service.greet(move || told.send(()).unwrap());
        // The local model is loaded while the user still speaks.
        tell.recv_timeout(SOON).unwrap();
        let here = Arc::default();
        let took_over = TookOver::default();
        let mut transcribe = transcriber(service, local(&here), unreachable, took_over.clone());
        let started = Instant::now();
        assert_eq!(transcribe(&[1; 16_000]).unwrap().text, "written here");
        assert!(started.elapsed() < Duration::from_millis(100));
        assert!(took_over.happened());
    }

    #[test]
    fn nobody_waits_long_while_a_local_model_can_help() {
        let of = |provider: &str, local: bool| {
            Service::new(provider, "localhost:8000", "any")
                .unwrap()
                .patience(5 * SAMPLE_RATE as usize, local)
        };
        assert_eq!(of("openai", true), Duration::from_secs(15));
        assert_eq!(of("server", true), Duration::from_secs(40));
        assert!(of("openai", false) >= Duration::from_secs(90));
    }

    #[test]
    fn the_test_sends_one_second_and_nothing_of_the_user() {
        assert_eq!(sample().len(), 44 + 32_000);
        let fake = Fake::start(&[(200, r#"{"text":""}"#), (401, "{}")]);
        let mut service = fake.service("server", "any");
        assert!(try_out(&mut service).unwrap() < 5000);
        assert!(fake.last().fields("prompt").is_empty());
        let mut service = fake.service("server", "any");
        let fake = Fake::start(&[(401, "{}")]);
        service.endpoint = fake.service("server", "any").endpoint;
        assert_eq!(try_out(&mut service).unwrap_err(), online::reason_of(401));
    }

    #[test]
    fn the_key_of_a_server_goes_to_no_other() {
        let stored = tied_key("http://10.0.0.5:8000/v1", KEY).unwrap();
        let key_at = |address: &str| key_for(&stored, &server_base(address).unwrap());
        for same in [
            "http://10.0.0.5:8000",
            "10.0.0.5:8000/",
            "http://10.0.0.5:8000/v1/audio/transcriptions",
        ] {
            assert_eq!(key_at(same).as_deref(), Some(KEY), "{same}");
        }
        for other in [
            "http://10.0.0.6:8000",
            "http://10.0.0.5:8001",
            "https://10.0.0.5:8000",
            "https://speech.example.com",
        ] {
            assert_eq!(key_at(other), None, "{other}");
        }
        assert_eq!(tied_key(" ", KEY).unwrap_err(), NO_ADDRESS);
        assert!(!has_key(""));
    }

    #[test]
    fn a_server_tells_its_models_or_that_it_has_none_to_tell() {
        let fake = Fake::start(&[(
            200,
            r#"{"data":[{"id":"whisper-small"},{"id":"vendor/large"},{}]}"#,
        )]);
        let status = server_status(&fake.address, false, Some(KEY.into())).unwrap();
        assert_eq!(status.models, ["whisper-small", "vendor/large"]);
        assert!(status.running && status.here && !status.unencrypted);
        assert_eq!(status.address, fake.address);
        assert!(fake.last().head.contains(KEY));

        let fake = Fake::start(&[(404, "not found")]);
        let status = server_status(&fake.address, false, None).unwrap();
        assert!(status.running && status.models.is_empty());
    }

    #[test]
    fn words_and_languages_fit_every_service() {
        let many: Vec<String> = (0..200).map(|n| format!("Name {n}")).collect();
        let fit = fitting(&many);
        assert_eq!(fit.len(), MOST_WORDS);
        assert_eq!(fit.last(), many.last());
        let long = vec!["x".repeat(700), "y".repeat(200), "Ada".into()];
        assert_eq!(fitting(&long), ["y".repeat(200), "Ada".into()]);
        for (said, code) in [
            ("French", Some("fr")),
            ("en-US", Some("en")),
            ("zh", Some("zh")),
            ("nonsense", None),
            ("", None),
        ] {
            assert_eq!(language_code(said).as_deref(), code, "{said}");
        }
        for model in ["", "  ", "a\nb", "../x"] {
            assert_eq!(
                Service::new("openai", "", model).err().as_deref(),
                Some(NO_MODEL)
            );
        }
    }
}
