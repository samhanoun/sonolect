//! An answer of the assistant: a conversation instead of one task, told to
//! the page while it is written, with tools the model may ask for.
//!
//! The same models, the same job names and the same "Local only" as the rest
//! of the text engine. This part waits without a thread of its own, so that a
//! cancelled job closes its connection at once: the server then stops, also
//! while it still reads, and a dictation has the computer for itself.
//!
//! Tools are only passed on. What the model asks for is checked, and done or
//! not, by the page.
use super::*;
use crate::screen_picture;
use std::{collections::HashMap, future::Future};

/// A model that writes on a processor alone takes its time, and the user sees
/// what it does.
const LONGEST_CONVERSATION: Duration = Duration::from_secs(600);
/// Whatever a server makes of `max_tokens`, an answer ends here.
const LONGEST_SAID: usize = 24_000;
/// More than one answer may ask for.
const MOST_CALLS: usize = 8;
const LONGEST_LINE: usize = 1024 * 1024;

#[derive(Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
enum Role {
    System,
    User,
    Assistant,
    /// What a tool gave.
    Tool,
}

/// A tool the model asks for.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Call {
    id: String,
    name: String,
    /// JSON, as the model wrote it.
    arguments: String,
}

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
struct Message {
    role: Role,
    content: String,
    /// What the assistant asked for in this message.
    #[serde(default)]
    calls: Vec<Call>,
    /// The call that a result belongs to, and its tool.
    #[serde(default)]
    call_id: String,
    #[serde(default)]
    tool: String,
    /// A picture it is about, by its number in `screen_picture`.
    #[serde(default)]
    picture: Option<u32>,
}

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ChatRequest {
    source: Source,
    #[serde(default)]
    address: String,
    model: String,
    messages: Vec<Message>,
    /// As both kinds of servers take them: `{"type": "function", ...}`.
    #[serde(default)]
    tools: Vec<Value>,
    max_tokens: u32,
    budget_ms: u64,
    keep_minutes: u32,
    /// What is said here must not leave this computer, whatever the user
    /// allows elsewhere.
    #[serde(default)]
    stays: bool,
}

/// What the model does, before and between its words.
#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Doing {
    Loading,
    Reading,
    Thinking,
    Writing,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum ChatEvent {
    Doing(Doing),
    /// The next words.
    Text(String),
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ChatReply {
    /// All of it once more: events may arrive after this.
    text: String,
    /// False when the answer was cut because it got too long.
    complete: bool,
    calls: Vec<Call>,
    /// The model takes no tools: it answered without them.
    without_tools: bool,
}

/// As `client` for the rest of the engine, for requests that can be dropped.
fn dropping_client(here: bool) -> Result<reqwest::Client, String> {
    static HERE: OnceLock<reqwest::Client> = OnceLock::new();
    static ELSEWHERE: OnceLock<reqwest::Client> = OnceLock::new();
    let kept = if here { &HERE } else { &ELSEWHERE };
    if let Some(client) = kept.get() {
        return Ok(client.clone());
    }
    let builder = reqwest::Client::builder().redirect(reqwest::redirect::Policy::none());
    let builder = if here {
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

/// The arguments as Ollama wants them back: not as text.
fn as_object(arguments: &str) -> Value {
    serde_json::from_str(arguments)
        .ok()
        .filter(Value::is_object)
        .unwrap_or_else(|| json!({}))
}

/// The pieces of each picture that the messages are about.
type Pictures = HashMap<u32, Arc<[String]>>;

fn pictures_of(
    request: &ChatRequest,
    pieces: fn(u32) -> Result<Arc<[String]>, String>,
) -> Result<Pictures, String> {
    request
        .messages
        .iter()
        .filter_map(|message| message.picture)
        .map(|id| Ok((id, pieces(id)?)))
        .collect()
}

fn message_body(source: Source, message: &Message, pictures: &Pictures) -> Value {
    let role = match message.role {
        Role::System => "system",
        Role::User => "user",
        Role::Assistant => "assistant",
        Role::Tool => "tool",
    };
    let mut body = json!({ "role": role, "content": message.content });
    if message.role == Role::Tool {
        if source == Source::Ollama {
            body["tool_name"] = json!(message.tool);
        } else {
            body["tool_call_id"] = json!(message.call_id);
        }
    }
    if let Some(strips) = message.picture.and_then(|id| pictures.get(&id)) {
        if source == Source::Ollama {
            body["images"] = json!(**strips);
        } else {
            body["content"] = online::with_pictures(strips, &message.content);
        }
    }
    if !message.calls.is_empty() {
        let calls = message.calls.iter().map(|call| {
            if source == Source::Ollama {
                json!({ "function": { "name": call.name, "arguments": as_object(&call.arguments) } })
            } else {
                json!({ "id": call.id, "type": "function",
                    "function": { "name": call.name, "arguments": call.arguments } })
            }
        });
        body["tool_calls"] = calls.collect();
    }
    body
}

fn chat_body(request: &ChatRequest, pictures: &Pictures, tools: bool) -> Value {
    let messages: Vec<Value> = request
        .messages
        .iter()
        .map(|message| message_body(request.source, message, pictures))
        .collect();
    let mut body = if request.source == Source::Ollama {
        json!({
            "model": request.model,
            "messages": messages,
            "stream": true,
            "think": false,
            "keep_alive": format!("{}m", request.keep_minutes),
            "options": {
                "temperature": 0.3,
                "num_ctx": CONTEXT_TOKENS,
                "num_predict": request.max_tokens,
            },
        })
    } else {
        json!({
            "model": request.model,
            "messages": messages,
            "stream": true,
            "temperature": 0.3,
            "max_tokens": request.max_tokens,
            "chat_template_kwargs": {"enable_thinking": false},
        })
    };
    if tools {
        body["tools"] = json!(request.tools);
    }
    body
}

/// One answer as it comes in.
#[derive(Default)]
struct Answer {
    text: String,
    calls: Vec<Call>,
    /// Why it ended, once it has.
    ended: Option<String>,
}

impl Answer {
    /// Takes one line of it. Returns what is new: words, or that it thinks.
    fn hear(&mut self, line: &Value) -> Option<ChatEvent> {
        let (words, ended) = piece(line);
        self.text.push_str(words);
        if let Some(reason) = ended {
            self.ended = Some(reason.to_owned());
        }
        self.whole_calls(line);
        self.calls_in_pieces(line);
        if !words.is_empty() {
            return Some(ChatEvent::Text(words.to_owned()));
        }
        ["/message/thinking", "/choices/0/delta/reasoning_content"]
            .iter()
            .filter_map(|at| line.pointer(at)?.as_str())
            .any(|thought| !thought.is_empty())
            .then_some(ChatEvent::Doing(Doing::Thinking))
    }

    /// Ollama gives each call in one piece, its arguments as an object.
    fn whole_calls(&mut self, line: &Value) {
        let calls = line
            .pointer("/message/tool_calls")
            .and_then(Value::as_array);
        for call in calls.into_iter().flatten() {
            let function = &call["function"];
            if self.calls.len() == MOST_CALLS {
                return;
            }
            self.calls.push(Call {
                id: call["id"].as_str().unwrap_or_default().to_owned(),
                name: function["name"].as_str().unwrap_or_default().to_owned(),
                arguments: match &function["arguments"] {
                    Value::String(text) => text.clone(),
                    Value::Null => "{}".to_owned(),
                    arguments => arguments.to_string(),
                },
            });
        }
    }

    /// The others give the id and the name first, then the arguments bit by
    /// bit. `index` says which call a bit belongs to.
    fn calls_in_pieces(&mut self, line: &Value) {
        let pieces = line
            .pointer("/choices/0/delta/tool_calls")
            .and_then(Value::as_array);
        for piece in pieces.into_iter().flatten() {
            let index = piece["index"].as_u64().unwrap_or(0) as usize;
            if index >= MOST_CALLS || index > self.calls.len() {
                continue;
            }
            if index == self.calls.len() {
                self.calls.push(Call {
                    id: String::new(),
                    name: String::new(),
                    arguments: String::new(),
                });
            }
            let call = &mut self.calls[index];
            let word = |at: &Value| at.as_str().unwrap_or_default().to_owned();
            if call.id.is_empty() {
                call.id = word(&piece["id"]);
            }
            call.name.push_str(&word(&piece["function"]["name"]));
            call.arguments
                .push_str(&word(&piece["function"]["arguments"]));
        }
    }

    fn is_too_long(&self) -> bool {
        let asked: usize = self
            .calls
            .iter()
            .map(|call| call.name.len() + call.arguments.len())
            .sum();
        self.text.len() + asked > LONGEST_SAID
    }

    fn reply(mut self, without_tools: bool) -> ChatReply {
        for (index, call) in self.calls.iter_mut().enumerate() {
            if call.id.is_empty() {
                call.id = format!("call_{index}");
            }
        }
        // A call that was cut is no call.
        let complete = self.ended.is_some_and(|reason| reason != "length");
        ChatReply {
            text: self.text,
            complete,
            calls: if complete { self.calls } else { vec![] },
            without_tools,
        }
    }
}

/// Puts the lines together again that the network cut anywhere.
#[derive(Default)]
struct Lines(Vec<u8>);

impl Lines {
    fn add(&mut self, bytes: &[u8]) -> Result<Vec<String>, String> {
        self.0.extend_from_slice(bytes);
        let Some(last) = self.0.iter().rposition(|byte| *byte == b'\n') else {
            // No honest line is that long.
            return if self.0.len() > LONGEST_LINE {
                Err(BAD_ANSWER.into())
            } else {
                Ok(vec![])
            };
        };
        let rest = self.0.split_off(last + 1);
        let whole = std::mem::replace(&mut self.0, rest);
        Ok(String::from_utf8_lossy(&whole)
            .lines()
            .map(str::to_owned)
            .collect())
    }

    fn rest(self) -> String {
        String::from_utf8_lossy(&self.0).into_owned()
    }
}

/// One conversation with the server, and the time it has.
struct Talk<'a, Tell> {
    request: &'a ChatRequest,
    base: reqwest::Url,
    client: reqwest::Client,
    until: Instant,
    cloud: fn() -> bool,
    tell: Tell,
}

impl<Tell: Fn(ChatEvent)> Talk<'_, Tell> {
    fn left(&self) -> Duration {
        self.until.saturating_duration_since(Instant::now())
    }

    /// Whether the words may go to this model now.
    async fn may_go(&self) -> Result<(), String> {
        let pictures = self.request.messages.iter().filter_map(|one| one.picture);
        // Whatever the page says of a picture that nobody has seen.
        let unseen = pictures
            .map(screen_picture::must_stay)
            .collect::<Result<Vec<_>, _>>()?
            .contains(&true);
        let stays = self.request.stays || unseen;
        if !stays && (self.cloud)() {
            return Ok(());
        }
        let (source, model) = (self.request.source, self.request.model.clone());
        let base = self.base.clone();
        let here = tauri::async_runtime::spawn_blocking(move || stays_here(source, &model, &base))
            .await
            .map_err(|_| BAD_ANSWER)??;
        let reason = if (self.cloud)() { STAYS } else { ONLY_LOCAL };
        here.then_some(()).ok_or_else(|| reason.to_owned())
    }

    async fn send(&self, path: &str, body: &Value) -> Result<reqwest::Response, String> {
        self.client
            .post(at(&self.base, path))
            .timeout(self.left())
            .json(body)
            .send()
            .await
            .map_err(|error| Self::failure(&error, NO_ANSWER))
    }

    fn failure(error: &reqwest::Error, otherwise: &str) -> String {
        if error.is_timeout() && !error.is_connect() {
            TOO_SLOW.into()
        } else {
            otherwise.into()
        }
    }

    /// Hands over an answer piece by piece, and stops when it gets longer than
    /// `limit`: whatever the server is, it does not fill the memory. Says
    /// whether that was all of it.
    async fn read_up_to(
        limit: usize,
        response: &mut reqwest::Response,
        mut take: impl FnMut(&[u8]),
    ) -> Result<bool, reqwest::Error> {
        let mut length = 0;
        while let Some(bytes) = response.chunk().await? {
            length += bytes.len();
            if length > limit {
                return Ok(false);
            }
            take(&bytes);
        }
        Ok(true)
    }

    async fn accepted(mut response: reqwest::Response) -> Result<reqwest::Response, String> {
        if response.status().is_success() {
            return Ok(response);
        }
        let mut body = vec![];
        let _ = Self::read_up_to(16 * 1024, &mut response, |bytes| {
            body.extend_from_slice(bytes);
        })
        .await;
        Err(refused(
            serde_json::from_slice(&body)
                .ok()
                .and_then(|body| reason(&body)),
        ))
    }

    /// Whether Ollama still has to bring the model into memory. When it does
    /// not say, nothing is claimed.
    async fn is_cold(&self) -> bool {
        let sent = self
            .client
            .get(at(&self.base, "/api/ps"))
            .timeout(self.left().min(Duration::from_secs(3)))
            .send()
            .await;
        let Ok(mut response) = sent else { return false };
        let mut body = vec![];
        let read = Self::read_up_to(LONGEST_ANSWER as usize, &mut response, |bytes| {
            body.extend_from_slice(bytes);
        });
        if !read.await.unwrap_or(false) {
            return false;
        }
        let Ok(loaded) = serde_json::from_slice::<Value>(&body) else {
            return false;
        };
        loaded["models"].is_array()
            && !entries(&loaded, "models").iter().any(|model| {
                model["name"]
                    .as_str()
                    .is_some_and(|name| same_model(name, &self.request.model))
            })
    }

    /// Without a message, Ollama only loads the model.
    async fn load(&self) -> Result<(), String> {
        let body = json!({
            "model": self.request.model,
            "messages": [],
            "stream": false,
            "keep_alive": format!("{}m", self.request.keep_minutes),
            "options": { "num_ctx": CONTEXT_TOKENS },
        });
        let mut response = Self::accepted(self.send("/api/chat", &body).await?).await?;
        // Nothing in it is needed, only its end.
        Self::read_up_to(LONGEST_ANSWER as usize, &mut response, |_| {})
            .await
            .map_err(|error| Self::failure(&error, NO_ANSWER))?
            .then_some(())
            .ok_or_else(|| BAD_ANSWER.to_owned())
    }

    async fn answer(&self) -> Result<ChatReply, String> {
        let ollama = self.request.source == Source::Ollama;
        if ollama && self.is_cold().await {
            self.may_go().await?;
            (self.tell)(ChatEvent::Doing(Doing::Loading));
            self.load().await?;
        }
        (self.tell)(ChatEvent::Doing(Doing::Reading));
        let path = if ollama {
            "/api/chat"
        } else {
            "/v1/chat/completions"
        };
        let strips = pictures_of(self.request, screen_picture::strips_of)?;
        let whole = pictures_of(self.request, screen_picture::whole_of)?;
        // Many models take no tools, and some no more than one picture. Each
        // server says so in its own way, so what is refused is tried without.
        let tools = !self.request.tools.is_empty();
        let mut tries = vec![];
        for pictures in [&strips, &whole] {
            if tries.is_empty() || whole != strips {
                tries.extend(tools.then_some((pictures, true)));
                tries.push((pictures, false));
            }
        }
        let last = tries.len() - 1;
        for (at, (pictures, with_tools)) in tries.into_iter().enumerate() {
            self.may_go().await?;
            let body = chat_body(self.request, pictures, with_tools);
            let response = self.send(path, &body).await?;
            // A refused key, a used-up quota or a busy server is not about what
            // was sent.
            let for_good = matches!(
                response.status().as_u16(),
                401 | 402 | 403 | 429 | 502 | 503 | 504
            );
            if response.status().is_success() || for_good || at == last {
                let answer = self.listen(Self::accepted(response).await?).await?;
                return Ok(answer.reply(tools && !with_tools));
            }
        }
        Err(BAD_ANSWER.into())
    }

    async fn listen(&self, mut response: reqwest::Response) -> Result<Answer, String> {
        let mut answer = Answer::default();
        let mut lines = Lines::default();
        let mut doing = Doing::Reading;
        loop {
            let bytes = response
                .chunk()
                .await
                .map_err(|error| Self::failure(&error, BROKE_OFF))?;
            let over = bytes.is_none();
            let whole = match bytes {
                Some(bytes) => lines.add(&bytes)?,
                None => vec![std::mem::take(&mut lines).rest()],
            };
            for line in whole {
                match heard(&line)? {
                    Heard::Nothing => continue,
                    Heard::Over => {
                        answer.ended.get_or_insert_with(|| "stop".into());
                    }
                    Heard::Said(value) => {
                        let now = match answer.hear(&value) {
                            Some(ChatEvent::Text(words)) => {
                                if doing != Doing::Writing {
                                    (self.tell)(ChatEvent::Doing(Doing::Writing));
                                }
                                (self.tell)(ChatEvent::Text(words));
                                Doing::Writing
                            }
                            // Once it writes, it does not go back to thinking.
                            Some(ChatEvent::Doing(now)) if doing == Doing::Reading => {
                                (self.tell)(ChatEvent::Doing(now));
                                now
                            }
                            _ => doing,
                        };
                        doing = now;
                    }
                }
                if answer.ended.is_some() {
                    return Ok(answer);
                }
                if answer.is_too_long() {
                    answer.ended = Some("length".into());
                    return Ok(answer);
                }
            }
            if over {
                return Err(BROKE_OFF.into());
            }
        }
    }
}

async fn converse(
    request: &ChatRequest,
    budget: Duration,
    cloud: fn() -> bool,
    tell: impl Fn(ChatEvent),
) -> Result<ChatReply, String> {
    let base = base_of(request.source, &request.address)?;
    let client = dropping_client(on_this_computer(&base))?;
    let until = Instant::now() + budget;
    Talk {
        request,
        base,
        client,
        until,
        cloud,
        tell,
    }
    .answer()
    .await
}

/// Waits for `work`, unless `job` is cancelled: then the work is dropped where
/// it is, with its connection.
async fn unless_cancelled<T: Send + 'static>(
    job: &str,
    work: impl Future<Output = Result<T, String>> + Send + 'static,
) -> Result<T, String> {
    let over = Arc::new(AtomicBool::new(false));
    let task = tauri::async_runtime::spawn(work);
    let cancel: Cancel = {
        let over = over.clone();
        let abort = task.inner().abort_handle();
        Box::new(move || {
            over.store(true, Ordering::SeqCst);
            abort.abort();
        })
    };
    if let Some(before) = jobs().insert(job.to_owned(), cancel) {
        before();
    }
    let done = task.await;
    // Not when it was cancelled or replaced: the name is another job's then.
    if over.swap(true, Ordering::SeqCst) {
        return Err(CANCELLED.into());
    }
    jobs().remove(job);
    done.unwrap_or_else(|_| Err(BAD_ANSWER.into()))
}

fn check(request: &ChatRequest) -> Result<Duration, String> {
    check_model(&request.model)?;
    // The online providers are asked in one piece, with `text_engine_run`.
    if !matches!(request.source, Source::Ollama | Source::Server) {
        return Err(BAD_ANSWER.into());
    }
    let said = request.messages.iter().map(|message| message.content.len());
    if said.sum::<usize>() > LONGEST_TEXT {
        return Err("This text is too long for the text model.".into());
    }
    // There is no room for more of them.
    let pictures = request.messages.iter().filter_map(|one| one.picture);
    if pictures.count() > 1 {
        return Err(BAD_ANSWER.into());
    }
    Ok(Duration::from_millis(request.budget_ms).min(LONGEST_CONVERSATION))
}

/// Has the model answer, and tells what it does and writes. `job` is a name
/// to cancel it by with `text_engine_cancel`.
#[tauri::command]
pub async fn text_engine_chat(
    job: String,
    request: ChatRequest,
    on_event: Channel<ChatEvent>,
) -> Result<ChatReply, String> {
    let budget = check(&request)?;
    let started = Instant::now();
    let reply = unless_cancelled(&job, async move {
        converse(&request, budget, online::cloud_enabled, |event| {
            let _ = on_event.send(event);
        })
        .await
    })
    .await?;
    line("assistant answered")
        .ms("ms", started.elapsed())
        .write();
    Ok(reply)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::text_engine::tests::TAGS;
    use std::{
        io::Write,
        net::{TcpListener, TcpStream},
    };
    use tauri::async_runtime::block_on;

    const LOADED: &str = r#"{"models":[{"name":"small:2b"}]}"#;

    /// How a fake server answers one request.
    #[derive(Clone)]
    struct Says {
        path: &'static str,
        status: &'static str,
        pieces: Vec<&'static str>,
        pause: u64,
        /// Says the last piece again and again.
        forever: bool,
    }

    fn says(path: &'static str, pieces: Vec<&'static str>) -> Says {
        Says {
            path,
            status: "200 OK",
            pieces,
            pause: 0,
            forever: false,
        }
    }

    #[derive(Default)]
    struct Seen {
        asked: Vec<(String, Value)>,
        /// Answers that nobody listened to until the end.
        dropped: usize,
    }

    /// A server that takes the answers for a path one after the other, and
    /// the last one from then on. It notes what it was asked.
    struct Fake {
        address: String,
        seen: Arc<Mutex<Seen>>,
    }

    impl Fake {
        fn new(answers: Vec<Says>) -> Self {
            let listener = TcpListener::bind("127.0.0.1:0").unwrap();
            let address = format!("http://{}", listener.local_addr().unwrap());
            let seen = Arc::new(Mutex::new(Seen::default()));
            let answers = Arc::new(Mutex::new(answers));
            let noted = seen.clone();
            thread::spawn(move || {
                for stream in listener.incoming().flatten() {
                    let (seen, answers) = (noted.clone(), answers.clone());
                    thread::spawn(move || serve(stream, &answers, &seen));
                }
            });
            Self { address, seen }
        }

        fn asked(&self, path: &str) -> Vec<Value> {
            let seen = lock(&self.seen);
            let of_path = seen.asked.iter().filter(|(at, _)| at == path);
            of_path.map(|(_, body)| body.clone()).collect()
        }

        fn dropped_soon(&self) -> bool {
            for _ in 0..100 {
                if lock(&self.seen).dropped > 0 {
                    return true;
                }
                thread::sleep(Duration::from_millis(20));
            }
            false
        }
    }

    fn serve(mut stream: TcpStream, answers: &Mutex<Vec<Says>>, seen: &Mutex<Seen>) {
        let mut reader = BufReader::new(stream.try_clone().unwrap());
        let (mut path, mut length) = (String::new(), 0);
        loop {
            let mut line = String::new();
            if reader.read_line(&mut line).unwrap_or(0) == 0 || line == "\r\n" {
                break;
            }
            if path.is_empty() {
                path = line.split_whitespace().nth(1).unwrap_or("/").to_owned();
            }
            if let Some(size) = line.to_lowercase().strip_prefix("content-length:") {
                length = size.trim().parse().unwrap();
            }
        }
        let mut body = vec![0; length];
        let _ = reader.read_exact(&mut body);
        let body = serde_json::from_slice(&body).unwrap_or(Value::Null);
        lock(seen).asked.push((path.clone(), body));
        let answer = {
            let mut answers = lock(answers);
            let of_path: Vec<usize> = (0..answers.len())
                .filter(|index| answers[*index].path == path)
                .collect();
            match of_path[..] {
                [] => None,
                [only] => Some(answers[only].clone()),
                [first, ..] => Some(answers.remove(first)),
            }
        };
        let Some(answer) = answer else {
            let _ = stream.write_all(
                b"HTTP/1.1 404 Not Found\r\nconnection: close\r\ncontent-length: 21\r\n\r\n{\"error\":\"not there\"}",
            );
            return;
        };
        let head = format!("HTTP/1.1 {}\r\nconnection: close\r\n\r\n", answer.status);
        let _ = stream.write_all(head.as_bytes());
        let mut pieces = answer.pieces.clone();
        let last = pieces.last().copied().unwrap_or_default();
        let mut index = 0;
        while index < pieces.len() {
            if stream.write_all(pieces[index].as_bytes()).is_err() {
                lock(seen).dropped += 1;
                return;
            }
            let _ = stream.flush();
            thread::sleep(Duration::from_millis(answer.pause));
            index += 1;
            if answer.forever && index == pieces.len() {
                pieces.push(last);
            }
        }
    }

    fn message(role: Role, content: &str) -> Message {
        Message {
            role,
            content: content.into(),
            calls: vec![],
            call_id: String::new(),
            tool: String::new(),
            picture: None,
        }
    }

    fn request(source: Source, address: &str) -> ChatRequest {
        ChatRequest {
            source,
            address: address.into(),
            model: "small:2b".into(),
            messages: vec![
                message(Role::System, "Answer briefly."),
                message(Role::User, "How far is the moon?"),
            ],
            tools: vec![],
            max_tokens: 50,
            budget_ms: 3000,
            keep_minutes: 5,
            stays: false,
        }
    }

    fn with_tools(mut request: ChatRequest) -> ChatRequest {
        request.tools = vec![json!({"type": "function", "function": {"name": "search"}})];
        request
    }

    /// The answer, and everything that was told on the way.
    fn talk(
        request: &ChatRequest,
        cloud: fn() -> bool,
    ) -> (Result<ChatReply, String>, Vec<ChatEvent>) {
        let told = Mutex::new(vec![]);
        let budget = Duration::from_millis(request.budget_ms);
        let reply = block_on(converse(request, budget, cloud, |event| {
            lock(&told).push(event);
        }));
        (reply, told.into_inner().unwrap())
    }

    const NEVER: fn() -> bool = || false;
    const ALWAYS: fn() -> bool = || true;

    fn text(words: &str) -> ChatEvent {
        ChatEvent::Text(words.into())
    }

    #[test]
    fn an_answer_is_told_while_it_is_written() {
        // Cut in the middle of a line, and of a letter that takes two bytes.
        let fake = Fake::new(vec![
            says("/api/tags", vec![TAGS]),
            says("/api/ps", vec![LOADED]),
            Says {
                pause: 20,
                ..says(
                    "/api/chat",
                    vec![
                        "{\"message\":{\"content\":\"About \"},\"done\":false}\n{\"mess",
                        "age\":{\"content\":\"384,000 km\"},\"done\":false}\n",
                        "{\"message\":{\"content\":\"\"},\"done\":true,\"done_reason\":\"stop\"}\n",
                    ],
                )
            },
        ]);
        let (reply, told) = talk(&request(Source::Ollama, &fake.address), NEVER);
        let reply = reply.unwrap();
        assert_eq!(reply.text, "About 384,000 km");
        assert!(reply.complete && reply.calls.is_empty() && !reply.without_tools);
        assert_eq!(
            told,
            [
                ChatEvent::Doing(Doing::Reading),
                ChatEvent::Doing(Doing::Writing),
                text("About "),
                text("384,000 km"),
            ]
        );
        let sent = &fake.asked("/api/chat")[0];
        assert_eq!(sent["options"]["num_ctx"], CONTEXT_TOKENS);
        assert_eq!(sent["options"]["num_predict"], 50);
        assert_eq!(sent["messages"][1]["content"], "How far is the moon?");
        assert_eq!(sent.get("tools"), None);
    }

    #[test]
    fn a_line_cut_inside_a_letter_is_whole_again() {
        let mut lines = Lines::default();
        let bytes = "{\"é\"}\nrest".as_bytes();
        assert_eq!(lines.add(&bytes[..3]), Ok(vec![]));
        assert_eq!(lines.add(&bytes[3..]), Ok(vec!["{\"é\"}".to_owned()]));
        assert_eq!(lines.rest(), "rest");
        let mut lines = Lines::default();
        assert!(lines.add(&vec![b'x'; LONGEST_LINE + 1]).is_err());
    }

    /// Whatever listens at that address, it does not fill the memory.
    #[test]
    fn an_answer_without_an_end_is_not_read_to_the_end() {
        let filling: &'static str = Box::leak(" ".repeat(256 * 1024).into_boxed_str());
        let endless = |path| Says {
            forever: true,
            ..says(path, vec![filling])
        };
        let answers = says(
            "/api/chat",
            vec!["{\"message\":{\"content\":\"Yes.\"},\"done\":true}\n"],
        );
        // What is in memory is not known then: nothing is claimed.
        let fake = Fake::new(vec![
            says("/api/tags", vec![TAGS]),
            endless("/api/ps"),
            answers.clone(),
        ]);
        let (reply, told) = talk(&request(Source::Ollama, &fake.address), NEVER);
        assert_eq!(reply.unwrap().text, "Yes.");
        assert_eq!(told[0], ChatEvent::Doing(Doing::Reading));
        assert!(fake.dropped_soon());

        let fake = Fake::new(vec![
            says("/api/tags", vec![TAGS]),
            says("/api/ps", vec!["{\"models\":[]}"]),
            endless("/api/chat"),
            answers,
        ]);
        let (reply, _) = talk(&request(Source::Ollama, &fake.address), NEVER);
        assert_eq!(reply.unwrap_err(), BAD_ANSWER);
        assert!(fake.dropped_soon());
    }

    #[test]
    fn says_that_it_loads_a_model_that_is_not_in_memory() {
        let fake = Fake::new(vec![
            says("/api/tags", vec![TAGS]),
            says("/api/ps", vec!["{\"models\":[]}"]),
            says(
                "/api/chat",
                vec!["{\"done\":true,\"done_reason\":\"load\"}"],
            ),
            says(
                "/api/chat",
                vec!["{\"message\":{\"content\":\"Yes.\"},\"done\":true}\n"],
            ),
        ]);
        let (reply, told) = talk(&request(Source::Ollama, &fake.address), NEVER);
        assert_eq!(reply.unwrap().text, "Yes.");
        assert_eq!(
            told[..2],
            [
                ChatEvent::Doing(Doing::Loading),
                ChatEvent::Doing(Doing::Reading)
            ]
        );
        let sent = fake.asked("/api/chat");
        assert_eq!(sent[0]["messages"], json!([]), "nothing is said to load it");
        // Otherwise Ollama loads it a second time.
        assert_eq!(sent[0]["options"]["num_ctx"], sent[1]["options"]["num_ctx"]);
    }

    #[test]
    fn a_model_that_thinks_is_not_silent() {
        let fake = Fake::new(vec![says(
            "/v1/chat/completions",
            vec![
                "data: {\"choices\":[{\"delta\":{\"reasoning_content\":\"Hm\"}}]}\n\n",
                ": keep-alive\n\n",
                "data: {\"choices\":[{\"delta\":{\"content\":\"Far.\"}}]}\n\n",
                "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"stop\"}]}\n\ndata: [DONE]\n\n",
            ],
        )]);
        let (reply, told) = talk(&request(Source::Server, &fake.address), NEVER);
        assert_eq!(reply.unwrap().text, "Far.");
        assert_eq!(told[1], ChatEvent::Doing(Doing::Thinking));
        assert!(!told.contains(&text("Hm")));
    }

    #[test]
    fn both_kinds_of_servers_can_ask_for_tools() {
        let ollama = Fake::new(vec![
            says("/api/ps", vec![LOADED]),
            says(
                "/api/chat",
                vec![
                    "{\"message\":{\"content\":\"\",\"tool_calls\":[{\"function\":{\"name\":\"search\",\"arguments\":{\"query\":\"moon\"}}}]},\"done\":false}\n",
                    "{\"message\":{\"content\":\"\"},\"done\":true,\"done_reason\":\"stop\"}\n",
                ],
            ),
        ]);
        let server = Fake::new(vec![says(
            "/v1/chat/completions",
            vec![
                "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"a1\",\"function\":{\"name\":\"search\",\"arguments\":\"\"}}]}}]}\n",
                "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"function\":{\"arguments\":\"{\\\"query\\\":\"}}]}}]}\n",
                "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"function\":{\"arguments\":\"\\\"moon\\\"}\"}}]}}]}\n",
                // Too many, and out of order: nobody asks like that.
                "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":7,\"id\":\"z\",\"function\":{\"name\":\"x\"}}]}}]}\n",
                "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"tool_calls\"}]}\n",
            ],
        )]);
        for (source, fake, id) in [
            (Source::Ollama, &ollama, "call_0"),
            (Source::Server, &server, "a1"),
        ] {
            let (reply, _) = talk(&with_tools(request(source, &fake.address)), ALWAYS);
            let reply = reply.unwrap();
            assert!(reply.complete);
            assert_eq!(
                reply.calls,
                [Call {
                    id: id.into(),
                    name: "search".into(),
                    arguments: "{\"query\":\"moon\"}".into(),
                }]
            );
        }
        assert_eq!(
            ollama.asked("/api/chat")[0]["tools"][0]["function"]["name"],
            "search"
        );
    }

    #[test]
    fn results_go_back_as_each_server_wants_them() {
        let call = Call {
            id: "a1".into(),
            name: "search".into(),
            arguments: "{\"query\":\"moon\"}".into(),
        };
        let asked = Message {
            calls: vec![call],
            ..message(Role::Assistant, "")
        };
        let result = Message {
            call_id: "a1".into(),
            tool: "search".into(),
            ..message(Role::Tool, "nothing found")
        };
        let none = Pictures::new();
        assert_eq!(
            message_body(Source::Ollama, &asked, &none)["tool_calls"][0]["function"]["arguments"]
                ["query"],
            "moon"
        );
        assert_eq!(
            message_body(Source::Ollama, &result, &none)["tool_name"],
            "search"
        );
        let there = message_body(Source::Server, &asked, &none);
        assert_eq!(
            there["tool_calls"][0]["function"]["arguments"],
            "{\"query\":\"moon\"}"
        );
        assert_eq!(there["tool_calls"][0]["id"], "a1");
        assert_eq!(
            message_body(Source::Server, &result, &none)["tool_call_id"],
            "a1"
        );
        // Rubbish that the model wrote does not come back as rubbish.
        assert_eq!(as_object("[1"), json!({}));
        assert_eq!(as_object("[1]"), json!({}));
    }

    /// The last message is about a picture.
    fn about(picture: u32, mut request: ChatRequest) -> ChatRequest {
        request.messages.last_mut().unwrap().picture = Some(picture);
        request
    }

    #[test]
    fn a_picture_goes_with_its_question_as_each_server_wants_it() {
        let strips: Arc<[String]> = vec!["AAAA".to_owned(), "BBBB".to_owned()].into();
        let pictures = Pictures::from([(7, strips)]);
        let sent = |source| {
            let request = about(7, request(source, "127.0.0.1:1"));
            chat_body(&request, &pictures, false)["messages"].clone()
        };
        let here = sent(Source::Ollama);
        assert_eq!(here[1]["images"], json!(["AAAA", "BBBB"]));
        assert_eq!(here[1]["content"], "How far is the moon?");
        assert!(here[0].get("images").is_none());
        let there = sent(Source::Server);
        let parts = there[1]["content"].as_array().unwrap();
        assert_eq!(parts.len(), 3);
        assert_eq!(parts[0]["image_url"]["url"], "data:image/png;base64,AAAA");
        assert_eq!(parts[2]["text"], "How far is the moon?");
        assert_eq!(there[0]["content"], "Answer briefly.");
    }

    #[test]
    fn a_picture_that_is_gone_or_one_too_many_sends_nothing() {
        let fake = Fake::new(vec![says("/v1/chat/completions", vec!["{}"])]);
        // No picture has this number.
        let gone = about(u32::MAX, request(Source::Server, &fake.address));
        let (outcome, _) = talk(&gone, ALWAYS);
        assert!(outcome.unwrap_err().contains("no longer there"));
        assert!(fake.asked("/v1/chat/completions").is_empty());

        let mut two = about(1, request(Source::Ollama, &fake.address));
        assert!(check(&two).is_ok());
        two.messages[0].picture = Some(2);
        assert!(check(&two).is_err());
    }

    #[test]
    fn a_server_that_takes_one_picture_gets_it_in_one_piece() {
        let refuses = || Says {
            status: "500 Internal Server Error",
            ..says(
                "/api/chat",
                vec!["{\"error\":\"this model only supports one image\"}"],
            )
        };
        let (_alone, picture) = screen_picture::kept_alone(1500, 900, false);
        let fake = Fake::new(vec![
            says("/api/ps", vec![LOADED]),
            refuses(),
            refuses(),
            says(
                "/api/chat",
                vec!["{\"message\":{\"content\":\"Far.\"},\"done\":true}\n"],
            ),
        ]);
        let asks = with_tools(about(picture, request(Source::Ollama, &fake.address)));
        let (reply, _) = talk(&asks, ALWAYS);
        let reply = reply.unwrap();
        assert!(!reply.without_tools && reply.text == "Far.");
        let sent: Vec<_> = fake
            .asked("/api/chat")
            .iter()
            .map(|body| {
                let pictures = body["messages"][1]["images"].as_array().unwrap().len();
                (pictures, body.get("tools").is_some())
            })
            .collect();
        assert_eq!(sent, [(3, true), (3, false), (1, true)]);

        // The key or the quota: the same with any picture.
        let fake = Fake::new(vec![
            says("/api/ps", vec![LOADED]),
            Says {
                status: "429 Too Many Requests",
                ..says("/api/chat", vec!["{\"error\":\"slow down\"}"])
            },
        ]);
        let asks = with_tools(about(picture, request(Source::Ollama, &fake.address)));
        assert!(talk(&asks, ALWAYS).0.is_err());
        assert_eq!(fake.asked("/api/chat").len(), 1);

        // What is refused each time is a refusal.
        let fake = Fake::new(vec![says("/api/ps", vec![LOADED]), refuses()]);
        let (reply, _) = talk(
            &about(picture, request(Source::Ollama, &fake.address)),
            ALWAYS,
        );
        assert!(reply.unwrap_err().contains("only supports one image"));
        assert_eq!(fake.asked("/api/chat").len(), 2);
    }

    #[test]
    fn a_model_without_tools_answers_without_them() {
        let fake = Fake::new(vec![
            says("/api/ps", vec![LOADED]),
            Says {
                status: "400 Bad Request",
                ..says(
                    "/api/chat",
                    vec!["{\"error\":\"small:2b does not support tools\"}"],
                )
            },
            says(
                "/api/chat",
                vec!["{\"message\":{\"content\":\"Far.\"},\"done\":true}\n"],
            ),
        ]);
        let (reply, _) = talk(&with_tools(request(Source::Ollama, &fake.address)), ALWAYS);
        let reply = reply.unwrap();
        assert!(reply.without_tools && reply.text == "Far.");
        let sent = fake.asked("/api/chat");
        assert!(sent[0].get("tools").is_some() && sent[1].get("tools").is_none());

        // Without tools, a refusal is a refusal, and said as the server does.
        let fake = Fake::new(vec![
            says("/api/ps", vec![LOADED]),
            Says {
                status: "500 Internal Server Error",
                ..says("/api/chat", vec!["{\"error\":\"out of memory\"}"])
            },
        ]);
        let (reply, _) = talk(&request(Source::Ollama, &fake.address), ALWAYS);
        assert_eq!(
            reply.unwrap_err(),
            "The text model server refused: out of memory"
        );
        assert_eq!(fake.asked("/api/chat").len(), 1);
    }

    #[test]
    fn an_answer_that_breaks_off_or_is_rubbish_says_so() {
        let answered = |pieces: Vec<&'static str>| {
            let fake = Fake::new(vec![says("/v1/chat/completions", pieces)]);
            talk(&request(Source::Server, &fake.address), ALWAYS)
        };
        let begun = "data: {\"choices\":[{\"delta\":{\"content\":\"About\"}}]}\n";
        let (reply, told) = answered(vec![begun]);
        assert_eq!(reply.unwrap_err(), BROKE_OFF);
        // What was written until then was told.
        assert!(told.contains(&text("About")));
        assert_eq!(
            answered(vec![begun, "data: {nonsense\n"]).0.unwrap_err(),
            BAD_ANSWER
        );
        assert_eq!(
            answered(vec!["<html>hello</html>\n"]).0.unwrap_err(),
            BROKE_OFF
        );
        assert_eq!(answered(vec![]).0.unwrap_err(), BROKE_OFF);
        assert_eq!(
            answered(vec![
                begun,
                "data: {\"error\":{\"message\":\"it  crashed\"}}\n"
            ])
            .0
            .unwrap_err(),
            "The text model server refused: it crashed"
        );
        // Words of no known kind are passed over.
        let odd = "data: {\"choices\":[{\"delta\":{\"content\":7,\"tool_calls\":[3,{}]}}]}\n";
        let (reply, _) = answered(vec![
            odd,
            "data: {\"choices\":[{\"finish_reason\":\"stop\"}]}\n",
        ]);
        assert_eq!(reply.unwrap().text, "");
    }

    #[test]
    fn an_answer_that_never_ends_is_cut() {
        const MUCH: &str = "data: {\"choices\":[{\"delta\":{\"content\":\"blah blah blah blah blah blah blah blah blah blah blah blah blah blah blah blah blah blah blah blah \"}}]}\n";
        let fake = Fake::new(vec![Says {
            forever: true,
            ..says("/v1/chat/completions", vec![MUCH])
        }]);
        let (reply, _) = talk(&request(Source::Server, &fake.address), ALWAYS);
        let reply = reply.unwrap();
        assert!(!reply.complete);
        assert!((LONGEST_SAID..LONGEST_SAID + 200).contains(&reply.text.len()));
        assert!(fake.dropped_soon(), "the server is not left writing");

        // One that says next to nothing, but never stops, runs out of time.
        let fake = Fake::new(vec![Says {
            forever: true,
            pause: 30,
            ..says("/v1/chat/completions", vec![": wait\n"])
        }]);
        let mut slow = request(Source::Server, &fake.address);
        slow.budget_ms = 300;
        let started = Instant::now();
        assert_eq!(talk(&slow, ALWAYS).0.unwrap_err(), TOO_SLOW);
        assert!(started.elapsed() < Duration::from_secs(2));
    }

    #[test]
    fn a_cut_answer_asks_for_nothing() {
        let fake = Fake::new(vec![
            says("/api/ps", vec![LOADED]),
            says(
                "/api/chat",
                vec![
                    "{\"message\":{\"content\":\"\",\"tool_calls\":[{\"function\":{\"name\":\"search\",\"arguments\":{}}}]},\"done\":false}\n",
                    "{\"done\":true,\"done_reason\":\"length\"}\n",
                ],
            ),
        ]);
        let (reply, _) = talk(&with_tools(request(Source::Ollama, &fake.address)), ALWAYS);
        let reply = reply.unwrap();
        assert!(!reply.complete && reply.calls.is_empty());
    }

    #[test]
    fn a_cancelled_answer_closes_its_connection_at_once() {
        let fake = Fake::new(vec![Says {
            pause: 30,
            forever: true,
            ..says("/v1/chat/completions", vec![": still reading\n"])
        }]);
        let request = request(Source::Server, &fake.address);
        let started = Instant::now();
        let stopper = thread::spawn(|| {
            thread::sleep(Duration::from_millis(200));
            text_engine_cancel("assistant-test".into());
        });
        let done = block_on(unless_cancelled("assistant-test", async move {
            converse(&request, Duration::from_secs(20), ALWAYS, |_| {}).await
        }));
        assert_eq!(done.unwrap_err(), CANCELLED);
        assert!(started.elapsed() < Duration::from_secs(3));
        assert!(fake.dropped_soon(), "the server hears that nobody waits");
        stopper.join().unwrap();
        assert!(!jobs().contains_key("assistant-test"));
    }

    #[test]
    fn a_new_question_takes_the_place_of_the_one_before() {
        let first = thread::spawn(|| {
            block_on(unless_cancelled("assistant-twice", async {
                let wait = tauri::async_runtime::spawn_blocking(|| {
                    thread::sleep(Duration::from_millis(400));
                });
                let _ = wait.await;
                Ok("first")
            }))
        });
        thread::sleep(Duration::from_millis(100));
        let second = block_on(unless_cancelled("assistant-twice", async { Ok("second") }));
        assert_eq!(second, Ok("second"));
        assert_eq!(first.join().unwrap(), Err(CANCELLED.to_owned()));
    }

    #[test]
    fn local_only_holds_here_too() {
        let leak = says(
            "/api/chat",
            vec!["{\"message\":{\"content\":\"leaked\"},\"done\":true}\n"],
        );
        let fake = Fake::new(vec![
            says("/api/tags", vec![TAGS]),
            says("/api/ps", vec![LOADED]),
            leak,
        ]);
        let ask_as = |model: &str, stays: bool, cloud: fn() -> bool| {
            let mut request = request(Source::Ollama, &fake.address);
            request.model = model.into();
            request.stays = stays;
            talk(&request, cloud).0.map(|reply| reply.text)
        };
        for model in ["big:cloud", "hidden:1b"] {
            assert_eq!(ask_as(model, false, NEVER).unwrap_err(), ONLY_LOCAL);
            // The library stays here, also when online models are allowed.
            assert_eq!(ask_as(model, true, ALWAYS).unwrap_err(), STAYS);
        }
        assert!(fake.asked("/api/chat").is_empty(), "not even to load it");
        assert_eq!(ask_as("small:2b", true, NEVER).unwrap(), "leaked");
        assert_eq!(ask_as("big:cloud", false, ALWAYS).unwrap(), "leaked");

        let mut elsewhere = request(Source::Server, "http://192.0.2.1:1234");
        elsewhere.address = "https://ai.example.com".into();
        elsewhere.stays = true;
        assert_eq!(talk(&elsewhere, ALWAYS).0.unwrap_err(), STAYS);
        assert_eq!(talk(&elsewhere, NEVER).0.unwrap_err(), ONLY_LOCAL);

        // A picture that nobody has seen stays too, whatever the page says.
        elsewhere.stays = false;
        let (_alone, picture) = screen_picture::kept_alone(90, 90, true);
        let asks = about(picture, elsewhere);
        assert_eq!(talk(&asks, ALWAYS).0.unwrap_err(), STAYS);
    }

    #[test]
    fn a_request_has_its_limits() {
        let mut long = request(Source::Ollama, "");
        long.budget_ms = u64::MAX;
        assert_eq!(check(&long), Ok(LONGEST_CONVERSATION));
        long.messages
            .push(message(Role::User, &"x".repeat(LONGEST_TEXT)));
        assert!(check(&long).is_err());
        assert!(check(&request(Source::OpenRouter, "")).is_err());
        let mut nameless = request(Source::Ollama, "");
        nameless.model = "../x".into();
        assert!(check(&nameless).is_err());
    }

    #[test]
    fn speaks_with_the_page_as_the_page_expects() {
        let told = |event: ChatEvent| serde_json::to_value(event).unwrap();
        assert_eq!(
            told(ChatEvent::Doing(Doing::Loading)),
            json!({"doing": "loading"})
        );
        assert_eq!(told(text("a")), json!({"text": "a"}));
        let request: ChatRequest = serde_json::from_value(json!({
            "source": "ollama", "address": "", "model": "small:2b", "maxTokens": 5,
            "budgetMs": 10, "keepMinutes": 1, "tools": [], "stays": true,
            "messages": [
                {"role": "user", "content": "a"},
                {"role": "assistant", "content": "", "calls": [{"id": "1", "name": "n", "arguments": "{}"}]},
                {"role": "tool", "content": "b", "callId": "1", "tool": "n"},
            ],
        }))
        .unwrap();
        assert!(request.stays && request.messages[2].call_id == "1");
    }
}
