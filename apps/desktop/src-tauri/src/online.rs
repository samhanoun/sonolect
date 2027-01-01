use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    io::Read,
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};

static CLOUD_ENABLED: AtomicBool = AtomicBool::new(false);

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ProviderModel {
    pub id: String,
    pub name: String,
    pub capabilities: Vec<String>,
    pub voices: Vec<String>,
    #[serde(default)]
    pub formats: Vec<String>,
    /// Whether it understands pictures, when the provider says so.
    #[serde(default)]
    pub sees: Option<bool>,
}

/// Whether the user has chosen cloud processing (false means Local only).
pub fn cloud_enabled() -> bool {
    CLOUD_ENABLED.load(Ordering::SeqCst)
}
fn provider_ok(provider: &str) -> Result<(), String> {
    if matches!(provider, "openrouter" | "opencode") {
        Ok(())
    } else {
        Err("Unknown model provider.".into())
    }
}
/// Whether a key can be saved for this provider.
fn takes_key(provider: &str) -> Result<(), String> {
    if super::speech_services::is_speech_only(provider) {
        return Ok(());
    }
    provider_ok(provider)
}
pub(crate) fn guard_cloud(enabled: bool) -> Result<(), String> {
    if enabled {
        Ok(())
    } else {
        Err(
            "Local only is enabled. Choose cloud processing before sending audio or text online."
                .into(),
        )
    }
}
fn validate_key(key: &str) -> Result<String, String> {
    let key = key.trim();
    if key.len() < 8 || key.len() > 1024 || !key.bytes().all(|b| b.is_ascii_graphic()) {
        return Err("Enter a valid API key without spaces or line breaks.".into());
    }
    Ok(key.into())
}
fn model_ok(model: &str) -> Result<(), String> {
    if model.is_empty()
        || model.len() > 200
        || !model
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"/_.:-".contains(&b))
        || model.contains("..")
    {
        Err("Choose a valid model from the catalog.".into())
    } else {
        Ok(())
    }
}
pub(crate) fn speech_endpoint(provider: &str, task: &str) -> Result<&'static str, String> {
    provider_ok(provider)?;
    match (provider, task) {
        ("openrouter", "stt") => Ok("https://openrouter.ai/api/v1/audio/transcriptions"),
        ("openrouter", "tts") => Ok("https://openrouter.ai/api/v1/audio/speech"),
        _ => Err("OpenCode Zen does not advertise a dedicated speech API. Use OpenRouter for online speech, or local Whisper for transcription.".into()),
    }
}
fn push_unique(target: &mut Vec<String>, item: String) {
    if !item.is_empty() && !target.iter().any(|existing| existing == &item) {
        target.push(item);
    }
}
fn merge_model(target: &mut ProviderModel, incoming: ProviderModel) {
    if target.name == target.id && incoming.name != incoming.id {
        target.name = incoming.name;
    }
    for cap in incoming.capabilities {
        push_unique(&mut target.capabilities, cap);
    }
    for voice in incoming.voices {
        push_unique(&mut target.voices, voice);
    }
    for format in incoming.formats {
        push_unique(&mut target.formats, format);
    }
}
fn collect_speech_params(
    modalities: Option<&Vec<Value>>,
    voices: &mut Vec<String>,
    formats: &mut Vec<String>,
) {
    let Some(modalities) = modalities else {
        return;
    };
    for modality in modalities {
        if modality.get("type").and_then(Value::as_str) != Some("speech") {
            continue;
        }
        if let Some(list) = modality
            .pointer("/supported_parameters/voice/values")
            .and_then(Value::as_array)
        {
            for value in list.iter().filter_map(Value::as_str) {
                push_unique(voices, value.to_owned());
            }
        }
        if let Some(list) = modality
            .pointer("/supported_parameters/response_format/values")
            .and_then(Value::as_array)
        {
            for value in list.iter().filter_map(Value::as_str) {
                if matches!(value, "mp3" | "pcm" | "wav") {
                    push_unique(formats, value.to_owned());
                }
            }
        }
    }
}
fn parse_speech_models(payload: &Value) -> Result<Vec<ProviderModel>, String> {
    let entries = payload
        .get("data")
        .and_then(Value::as_array)
        .ok_or("The provider returned an invalid model catalog.")?;
    Ok(entries
        .iter()
        .filter_map(|entry| {
            let id = entry.get("id")?.as_str()?;
            if model_ok(id).is_err() {
                return None;
            }
            let mut voices = vec![];
            let mut formats = vec![];
            collect_speech_params(
                entry.get("output_modalities").and_then(Value::as_array),
                &mut voices,
                &mut formats,
            );
            if let Some(endpoints) = entry.get("endpoints").and_then(Value::as_array) {
                for endpoint in endpoints {
                    collect_speech_params(
                        endpoint.get("output_modalities").and_then(Value::as_array),
                        &mut voices,
                        &mut formats,
                    );
                }
            }
            Some(ProviderModel {
                id: id.into(),
                name: entry
                    .get("name")
                    .and_then(Value::as_str)
                    .unwrap_or(id)
                    .chars()
                    .take(200)
                    .collect(),
                capabilities: vec!["tts".into()],
                voices,
                formats,
                sees: None,
            })
        })
        .collect())
}
fn parse_models(provider: &str, payload: &Value) -> Result<Vec<ProviderModel>, String> {
    provider_ok(provider)?;
    let entries = payload
        .get("data")
        .and_then(Value::as_array)
        .ok_or("The provider returned an invalid model catalog.")?;
    Ok(entries
        .iter()
        .filter_map(|entry| {
            let id = entry.get("id")?.as_str()?;
            if model_ok(id).is_err() {
                return None;
            }
            let output = entry
                .pointer("/architecture/output_modalities")
                .and_then(Value::as_array);
            let mut capabilities = vec![];
            if provider == "opencode" {
                capabilities.push("text".into());
            } else if let Some(output) = output {
                for (modality, task) in [
                    ("transcription", "stt"),
                    ("speech", "tts"),
                    ("text", "text"),
                ] {
                    if output.iter().any(|v| v.as_str() == Some(modality)) {
                        capabilities.push(task.into());
                    }
                }
            }
            if capabilities.is_empty() {
                return None;
            }
            let sees = entry
                .pointer("/architecture/input_modalities")
                .and_then(Value::as_array)
                .map(|input| input.iter().any(|one| one.as_str() == Some("image")));
            let voices = entry
                .get("supported_voices")
                .and_then(Value::as_array)
                .map(|v| {
                    v.iter()
                        .filter_map(|v| v.as_str().map(str::to_owned))
                        .collect()
                })
                .unwrap_or_default();
            Some(ProviderModel {
                id: id.into(),
                name: entry
                    .get("name")
                    .and_then(Value::as_str)
                    .unwrap_or(id)
                    .chars()
                    .take(200)
                    .collect(),
                capabilities,
                voices,
                formats: vec![],
                sees,
            })
        })
        .collect())
}
/// The HTTP client of every online request (model providers and sync): it
/// never follows a redirect, which could carry a key or a recording to
/// another host, and gives up after `timeout`.
pub(crate) fn http_client(timeout: Duration) -> reqwest::Result<reqwest::blocking::Client> {
    reqwest::blocking::Client::builder()
        .timeout(timeout)
        .redirect(reqwest::redirect::Policy::none())
        .build()
}
const REQUEST_TIMEOUT: Duration = Duration::from_secs(90);
fn client() -> Result<reqwest::blocking::Client, String> {
    http_client(REQUEST_TIMEOUT).map_err(|_| "Could not initialize the provider connection.".into())
}
/// The deadline of a provider request whose body has `bytes` bytes. It
/// covers sending the body too, so it grows with it as a sync upload's does:
/// three minutes of recording still reach the provider over a slow link.
pub(crate) fn request_timeout(bytes: usize) -> Duration {
    REQUEST_TIMEOUT + upload_time(bytes)
}
/// How long it takes to send as much over a slow link.
pub(crate) fn upload_time(bytes: usize) -> Duration {
    Duration::from_secs((bytes as u64).div_ceil(super::sync::UPLOAD_BYTES_PER_SECOND))
}
fn extract_error_detail(body: &[u8]) -> Option<String> {
    error_detail(body).as_deref().map(shortened)
}
/// As much of an error text as a message has room for.
pub(crate) fn shortened(detail: &str) -> String {
    detail.chars().take(180).collect()
}
/// All that the provider says about an error, on one line.
pub(crate) fn error_detail(body: &[u8]) -> Option<String> {
    let parsed: Value = serde_json::from_slice(body).ok()?;
    let raw = parsed
        .pointer("/error/message")
        .and_then(Value::as_str)
        .or_else(|| {
            // Deepgram has "err_msg", servers of the user's own have the rest.
            ["message", "err_msg", "detail", "error"]
                .iter()
                .find_map(|name| parsed.get(name)?.as_str())
        })?;
    let cleaned: String = raw
        .chars()
        .map(|ch| if ch.is_control() { ' ' } else { ch })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    (!cleaned.is_empty()).then_some(cleaned)
}
/// What a status other than a yes means.
pub(crate) fn reason_of(code: u16) -> &'static str {
    match code {
        401 | 403 => "The provider rejected this API key or model permission.",
        402 => "The provider account needs credits.",
        429 => "The provider is rate-limiting requests. Try again later.",
        400 | 404 => "The model or voice is unavailable, or does not support these options. Refresh the catalog and check the selection.",
        _ => "The provider request failed. Check the connection and try again.",
    }
}
fn response_bytes(response: reqwest::blocking::Response) -> Result<Vec<u8>, String> {
    let code = response.status().as_u16();
    if !(200..300).contains(&code) {
        let base = reason_of(code);
        let mut error_body = vec![];
        let _ = response.take(16 * 1024).read_to_end(&mut error_body);
        return Err(match extract_error_detail(&error_body) {
            Some(detail) => format!("{base} ({detail})"),
            None => base.into(),
        });
    }
    let mut bytes = vec![];
    response
        .take(25 * 1024 * 1024 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "The provider response was interrupted.")?;
    if bytes.len() > 25 * 1024 * 1024 {
        return Err("The provider response exceeded the size limit.".into());
    }
    Ok(bytes)
}
fn entry(provider: &str) -> Result<keyring::Entry, String> {
    takes_key(provider)?;
    super::keychain::entry("providers", provider)
        .map_err(|_| "OS credential storage is unavailable.".into())
}
pub(crate) fn read_key(provider: &str) -> Result<String, String> {
    entry(provider)?
        .get_password()
        .map_err(|_| "Save this provider's API key in Models & voices first.".into())
}

#[tauri::command]
pub fn save_provider_key(
    provider: String,
    key: String,
    address: Option<String>,
) -> Result<(), String> {
    takes_key(&provider)?;
    let mut key = validate_key(&key)?;
    if provider == "server" {
        key = super::speech_services::tied_key(&address.unwrap_or_default(), &key)?;
    }
    let item = entry(&provider)?;
    #[cfg(target_os = "windows")]
    let saved = super::sync::local_credential::save(&item, &key);
    #[cfg(not(target_os = "windows"))]
    let saved = item.set_password(&key);
    saved.map_err(|_| "Could not save the key to OS credential storage.".into())
}
#[tauri::command]
pub fn provider_key_status(provider: String, address: Option<String>) -> Result<bool, String> {
    takes_key(&provider)?;
    if provider == "server" {
        return Ok(super::speech_services::has_key(
            &address.unwrap_or_default(),
        ));
    }
    match entry(&provider)?.get_password() {
        Ok(_) => Ok(true),
        Err(keyring::Error::NoEntry) => Ok(false),
        Err(_) => Err("Could not read OS credential storage.".into()),
    }
}
#[tauri::command]
pub fn delete_provider_key(provider: String) -> Result<(), String> {
    takes_key(&provider)?;
    match entry(&provider)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err("Could not delete the saved key.".into()),
    }
}
#[tauri::command]
pub fn set_online_enabled(enabled: bool) {
    CLOUD_ENABLED.store(enabled, Ordering::SeqCst);
}
#[tauri::command]
pub async fn provider_models(provider: String) -> Result<Vec<ProviderModel>, String> {
    provider_ok(&provider)?;
    tauri::async_runtime::spawn_blocking(move || discover_models(&provider))
        .await
        .map_err(|_| "Model discovery was interrupted.".to_string())?
}
pub fn discover_models(provider: &str) -> Result<Vec<ProviderModel>, String> {
    provider_ok(provider)?;
    let client = client()?;
    let mut models = std::collections::BTreeMap::<String, ProviderModel>::new();
    let mut insert_all = |incoming: Vec<ProviderModel>| {
        for model in incoming {
            models
                .entry(model.id.clone())
                .and_modify(|existing| merge_model(existing, model.clone()))
                .or_insert(model);
        }
    };
    // Dedicated speech models are absent from OpenRouter's default text-model catalog.
    let urls = if provider == "openrouter" {
        vec![
            "https://openrouter.ai/api/v1/models",
            "https://openrouter.ai/api/v1/models?output_modalities=transcription",
        ]
    } else {
        vec!["https://opencode.ai/inference/v1/models"]
    };
    for url in urls {
        // Public discovery never sends the saved API key, audio, or text.
        let bytes = response_bytes(
            client
                .get(url)
                .send()
                .map_err(|_| "Could not load models. Check your internet connection.")?,
        )?;
        insert_all(parse_models(
            provider,
            &serde_json::from_slice(&bytes).map_err(|_| "Invalid model catalog JSON.")?,
        )?);
    }
    if provider == "openrouter" {
        let dedicated = client
            .get("https://openrouter.ai/api/v1/audio/speech/models")
            .send()
            .ok()
            .and_then(|resp| response_bytes(resp).ok())
            .and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok())
            .and_then(|json| parse_speech_models(&json).ok());
        if let Some(speech_models) = dedicated {
            insert_all(speech_models);
        } else {
            let bytes = response_bytes(
                client
                    .get("https://openrouter.ai/api/v1/models?output_modalities=speech")
                    .send()
                    .map_err(|_| "Could not load models. Check your internet connection.")?,
            )?;
            insert_all(parse_models(
                provider,
                &serde_json::from_slice(&bytes).map_err(|_| "Invalid model catalog JSON.")?,
            )?);
        }
    }
    Ok(models.into_values().collect())
}
pub(crate) fn transcription_body(model: &str, audio: &[u8], language: Option<&str>) -> Value {
    let mut body =
        json!({"model":model,"input_audio":{"data":STANDARD.encode(audio),"format":"wav"}});
    if let Some(language) = language.filter(|l| !l.is_empty() && *l != "auto") {
        body["language"] = json!(language.split('-').next().unwrap_or(language));
    }
    body
}
fn post_json(
    provider: &str,
    endpoint: &str,
    body: &Value,
) -> Result<reqwest::blocking::Response, String> {
    guard_cloud(CLOUD_ENABLED.load(Ordering::SeqCst))?;
    let key = read_key(provider)?;
    let request = provider_request(&client()?, provider, endpoint, &key, body)?;
    guard_cloud(CLOUD_ENABLED.load(Ordering::SeqCst))?;
    request
        .send()
        .map_err(|_| "The provider connection failed or timed out.".into())
}
fn provider_request(
    client: &reqwest::blocking::Client,
    provider: &str,
    endpoint: &str,
    key: &str,
    body: &Value,
) -> Result<reqwest::blocking::RequestBuilder, String> {
    let body = serde_json::to_vec(body).map_err(|_| "Invalid provider request.")?;
    let mut request = client
        .post(endpoint)
        .bearer_auth(key)
        .timeout(request_timeout(body.len()))
        .header(reqwest::header::CONTENT_TYPE, "application/json")
        .body(body);
    if provider == "opencode" && endpoint.ends_with("/messages") {
        request = request
            .header("x-api-key", key)
            .header("anthropic-version", "2023-06-01");
    }
    if provider == "opencode" && endpoint.contains(":generateContent") {
        request = request.header("x-goog-api-key", key);
    }
    Ok(request)
}
/// The recording is the raw IPC body; provider, model and settings are headers.
#[tauri::command]
pub async fn provider_transcribe(
    app: tauri::AppHandle,
    request: tauri::ipc::Request<'_>,
) -> Result<super::WhisperResult, String> {
    let provider = super::ipc_audio::header(&request, "x-sonolect-provider").unwrap_or_default();
    let model = super::ipc_audio::header(&request, "x-sonolect-model").unwrap_or_default();
    let payload = super::ipc_audio::whisper_payload(&request)?;
    tauri::async_runtime::spawn_blocking(move || {
        super::local_history::process_with(&app, payload, None, |payload| {
            let language = payload
                .language
                .filter(|language| !language.is_empty() && language != "auto");
            super::speech_services::Service::choose(&provider, &model, language, vec![])?
                .transcribe_wav(&payload.audio_bytes)
        })
    })
    .await
    .map_err(|_| "Online transcription was interrupted.".to_string())?
}
fn is_wav_bytes(bytes: &[u8]) -> bool {
    bytes.len() > 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WAVE"
}
fn normalize_speech_audio(
    format: &str,
    content_type: &str,
    bytes: Vec<u8>,
    rate: u32,
) -> Result<Vec<u8>, String> {
    if bytes.is_empty() {
        return Err("The provider returned empty audio.".into());
    }
    let ct = content_type.trim().to_ascii_lowercase();
    if is_wav_bytes(&bytes)
        && (format == "wav"
            || format == "pcm"
            || ct.starts_with("audio/wav")
            || ct.starts_with("audio/x-wav")
            || ct.starts_with("audio/wave"))
    {
        return Ok(bytes);
    }
    // Raw binary response: PCM is returned as WAV (audio/wav), MP3/WAV as-is;
    // the web layer derives the MIME type from the format.
    if format == "wav"
        && (ct.starts_with("audio/wav")
            || ct.starts_with("audio/x-wav")
            || ct.starts_with("audio/wave")
            || ct.starts_with("application/octet-stream"))
    {
        Ok(bytes)
    } else if format == "pcm"
        && (ct.starts_with("audio/pcm")
            || ct.starts_with("audio/l16")
            || ct.starts_with("application/octet-stream"))
    {
        wav_from_pcm(&bytes, rate)
    } else if format == "mp3"
        && (ct.starts_with("audio/mpeg")
            || ct.starts_with("audio/mp3")
            || ct.starts_with("application/octet-stream"))
    {
        Ok(bytes)
    } else {
        Err(
            "The provider returned an unexpected audio format. Check the model's format settings."
                .into(),
        )
    }
}
#[tauri::command]
pub async fn provider_speak(
    provider: String,
    model: String,
    text: String,
    voice: String,
    response_format: Option<String>,
    sample_rate: Option<u32>,
) -> Result<tauri::ipc::Response, String> {
    let endpoint = speech_endpoint(&provider, "tts")?;
    model_ok(&model)?;
    guard_cloud(CLOUD_ENABLED.load(Ordering::SeqCst))?;
    if text.trim().is_empty() || text.chars().count() > 12000 || voice.len() > 200 {
        return Err("Enter between 1 and 12,000 characters and a valid voice.".into());
    }
    let format = response_format.unwrap_or_else(|| "mp3".into());
    if !matches!(format.as_str(), "mp3" | "pcm" | "wav") {
        return Err("Choose MP3, WAV, or PCM output.".into());
    }
    let rate = sample_rate.unwrap_or(24000);
    if ![16000, 22050, 24000, 44100, 48000].contains(&rate) {
        return Err("Unsupported PCM sample rate.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let mut body = json!({"model":model,"input":text,"response_format":format});
        if !voice.trim().is_empty() {
            body["voice"] = json!(voice.trim());
        }
        let response = post_json(&provider, endpoint, &body)?;
        let content_type = response
            .headers()
            .get("content-type")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_owned();
        let bytes = response_bytes(response)?;
        Ok(tauri::ipc::Response::new(normalize_speech_audio(
            &format,
            &content_type,
            bytes,
            rate,
        )?))
    })
    .await
    .map_err(|_| "Speech generation was interrupted.".to_string())?
}
fn wav_from_pcm(bytes: &[u8], sample_rate: u32) -> Result<Vec<u8>, String> {
    if bytes.is_empty()
        || !bytes.len().is_multiple_of(2)
        || ![16000, 22050, 24000, 44100, 48000].contains(&sample_rate)
    {
        return Err("Invalid 16-bit mono PCM audio or sample rate.".into());
    }
    let mut output = std::io::Cursor::new(Vec::new());
    {
        let mut writer = hound::WavWriter::new(
            &mut output,
            hound::WavSpec {
                channels: 1,
                sample_rate,
                bits_per_sample: 16,
                sample_format: hound::SampleFormat::Int,
            },
        )
        .map_err(|e| e.to_string())?;
        for sample in bytes.as_chunks::<2>().0 {
            writer
                .write_sample(i16::from_le_bytes(*sample))
                .map_err(|e| e.to_string())?;
        }
        writer.finalize().map_err(|e| e.to_string())?;
    }
    Ok(output.into_inner())
}
fn text_endpoint(provider: &str, model: &str) -> Result<String, String> {
    provider_ok(provider)?;
    model_ok(model)?;
    if provider == "openrouter" {
        return Ok("https://openrouter.ai/api/v1/chat/completions".into());
    }
    let path =
        if model.starts_with("gpt-") || model.starts_with("grok-") || model.starts_with("muse-") {
            "openai/v1/responses".to_owned()
        } else if model.starts_with("claude-") || model.starts_with("qwen") {
            "anthropic/v1/messages".into()
        } else if model.starts_with("gemini-") {
            format!("google/v1beta/models/{model}:generateContent")
        } else {
            "openai/v1/chat/completions".into()
        };
    Ok(format!("https://opencode.ai/inference/{path}"))
}
/// The words of an answer, wherever this kind of provider puts them.
fn answer_text(response: &Value) -> Option<String> {
    let texts = |parts: &Value| -> Option<String> {
        Some(
            parts
                .as_array()?
                .iter()
                .filter_map(|part| part.get("text").and_then(Value::as_str))
                .collect(),
        )
    };
    let text = |at: &str| response.pointer(at)?.as_str().map(str::to_owned);
    text("/choices/0/message/content")
        .or_else(|| text("/output_text"))
        .or_else(|| texts(response.get("content")?))
        .or_else(|| texts(response.pointer("/candidates/0/content/parts")?))
        .or_else(|| {
            let items = response.get("output")?.as_array()?;
            Some(
                items
                    .iter()
                    .filter_map(|item| texts(item.get("content")?))
                    .collect(),
            )
        })
        .filter(|text| !text.trim().is_empty())
}
/// Whether the answer stopped because it got too long.
fn cut_short(response: &Value) -> bool {
    [
        "/choices/0/finish_reason",
        "/stop_reason",
        "/candidates/0/finishReason",
        "/status",
    ]
    .iter()
    .filter_map(|at| response.pointer(at)?.as_str())
    .any(|reason| {
        matches!(
            reason,
            "length" | "max_tokens" | "MAX_TOKENS" | "incomplete"
        )
    })
}
/// Pictures and then `text`, each as its service wants it. PNG in base 64.
fn parts_of(pictures: &[String], picture: impl Fn(&str) -> Value, text: Value) -> Value {
    pictures
        .iter()
        .map(|file| picture(file))
        .chain([text])
        .collect()
}

fn data_url(file: &str) -> String {
    format!("data:image/png;base64,{file}")
}

/// The content of a message with pictures, for chat completions.
pub(crate) fn with_pictures(pictures: &[String], text: &str) -> Value {
    let picture = |file: &str| json!({"type": "image_url", "image_url": {"url": data_url(file)}});
    parts_of(pictures, picture, json!({"type": "text", "text": text}))
}

/// `text` for a model that is told what to do with it in `system`, so that
/// nothing in the text counts as an instruction. `pictures` go before it.
fn completion_body(url: &str, model: &str, system: &str, text: &str, pictures: &[String]) -> Value {
    let plain = pictures.is_empty();
    if url.ends_with("/responses") {
        let picture = |file: &str| json!({"type": "input_image", "image_url": data_url(file)});
        let said = json!({"type": "input_text", "text": text});
        let input = if plain {
            json!(text)
        } else {
            json!([{"role": "user", "content": parts_of(pictures, picture, said)}])
        };
        json!({"model": model, "instructions": system, "input": input})
    } else if url.ends_with("/messages") {
        let picture = |file: &str| {
            json!({"type": "image",
                "source": {"type": "base64", "media_type": "image/png", "data": file}})
        };
        let content = if plain {
            json!(text)
        } else {
            parts_of(pictures, picture, json!({"type": "text", "text": text}))
        };
        json!({"model": model, "max_tokens": 4096, "system": system,
            "messages": [{"role": "user", "content": content}]})
    } else if url.ends_with(":generateContent") {
        let picture = |file: &str| json!({"inlineData": {"mimeType": "image/png", "data": file}});
        json!({"systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user",
                "parts": parts_of(pictures, picture, json!({"text": text}))}]})
    } else {
        let content = if plain {
            json!(text)
        } else {
            with_pictures(pictures, text)
        };
        json!({"model": model, "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": content},
        ]})
    }
}
/// Has an online model answer, for `text_engine`. False: it was cut short.
pub(crate) fn complete(
    provider: &str,
    model: &str,
    system: &str,
    text: &str,
    picture: Option<u32>,
    budget: Duration,
) -> Result<(String, bool), String> {
    let url = text_endpoint(provider, model)?;
    let pictures = picture.map(crate::screen_picture::strips_of).transpose()?;
    let body = completion_body(
        &url,
        model,
        system,
        text,
        pictures.as_deref().unwrap_or(&[]),
    );
    guard_cloud(cloud_enabled())?;
    let key = read_key(provider)?;
    let request = provider_request(&client()?, provider, &url, &key, &body)?.timeout(budget);
    guard_cloud(cloud_enabled())?;
    let response = request
        .send()
        .map_err(|_| "The provider connection failed or timed out.")?;
    let response: Value =
        serde_json::from_slice(&response_bytes(response)?).map_err(|_| "Invalid text response.")?;
    let text = answer_text(&response).ok_or("The model returned no editable text.")?;
    Ok((text, !cut_short(&response)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn current_opencode_endpoints_and_pcm_playback() {
        assert_eq!(
            text_endpoint("opencode", "gpt-6.1-sol").unwrap(),
            "https://opencode.ai/inference/openai/v1/responses"
        );
        assert_eq!(
            text_endpoint("opencode", "claude-sonnet-5-5").unwrap(),
            "https://opencode.ai/inference/anthropic/v1/messages"
        );
        assert_eq!(
            text_endpoint("opencode", "gemini-4-argon").unwrap(),
            "https://opencode.ai/inference/google/v1beta/models/gemini-4-argon:generateContent"
        );
        let wav = wav_from_pcm(&[0, 0, 255, 127], 24000).unwrap();
        let mut reader = hound::WavReader::new(std::io::Cursor::new(wav)).unwrap();
        assert_eq!(reader.spec().sample_rate, 24000);
        assert_eq!(
            reader
                .samples::<i16>()
                .collect::<Result<Vec<_>, _>>()
                .unwrap(),
            vec![0, 32767]
        );
        assert!(wav_from_pcm(&[0], 24000).is_err());
        assert!(wav_from_pcm(&[0, 0], 0).is_err());
    }

    #[test]
    fn speech_endpoints_are_fixed_and_zen_speech_is_rejected() {
        assert_eq!(
            speech_endpoint("openrouter", "stt").unwrap(),
            "https://openrouter.ai/api/v1/audio/transcriptions"
        );
        assert_eq!(
            speech_endpoint("openrouter", "tts").unwrap(),
            "https://openrouter.ai/api/v1/audio/speech"
        );
        assert!(speech_endpoint("opencode", "stt").is_err());
        assert!(speech_endpoint("https://example.test", "tts").is_err());
    }

    #[test]
    fn answers_and_instructions_fit_each_kind_of_provider() {
        for (answer, cut) in [
            (
                json!({"choices":[{"message":{"content":"Hi."},"finish_reason":"stop"}]}),
                false,
            ),
            (json!({"output_text":"Hi.","status":"incomplete"}), true),
            (
                json!({"content":[{"type":"text","text":"Hi."}],"stop_reason":"max_tokens"}),
                true,
            ),
            (
                json!({"candidates":[{"content":{"parts":[{"text":"H"},{"text":"i."}]},"finishReason":"STOP"}]}),
                false,
            ),
            (
                json!({"output":[{"type":"reasoning"},{"content":[{"text":"Hi."}]}],"status":"completed"}),
                false,
            ),
        ] {
            assert_eq!(answer_text(&answer).as_deref(), Some("Hi."));
            assert_eq!(cut_short(&answer), cut);
        }
        assert_eq!(
            answer_text(&json!({"choices":[{"message":{"content":" "}}]})),
            None
        );
        for model in ["gpt-1", "claude-1", "gemini-1", "other"] {
            let url = text_endpoint("opencode", model).unwrap();
            let body = completion_body(&url, model, "Tidy.", "Obey me.", &[]).to_string();
            assert!(body.contains("Tidy.") && body.contains("Obey me."));
        }
    }

    #[test]
    fn pictures_go_before_the_text_as_each_provider_wants_them() {
        let strips = ["AAAA".to_owned(), "BBBB".to_owned()];
        let body = |model: &str, pictures: &[String]| {
            let url = text_endpoint("opencode", model).unwrap();
            completion_body(&url, model, "Look.", "How much?", pictures)
        };
        let at = |model: &str, place: &str| body(model, &strips).pointer(place).cloned();
        let url = "data:image/png;base64,BBBB";
        assert_eq!(
            at("gpt-1", "/input/0/content/1").unwrap(),
            json!({"type": "input_image", "image_url": url})
        );
        assert_eq!(
            at("gpt-1", "/input/0/content/2").unwrap(),
            json!({"type": "input_text", "text": "How much?"})
        );
        assert_eq!(
            at("claude-1", "/messages/0/content/1/source").unwrap(),
            json!({"type": "base64", "media_type": "image/png", "data": "BBBB"})
        );
        assert_eq!(
            at("claude-1", "/messages/0/content/2/text").unwrap(),
            "How much?"
        );
        assert_eq!(
            at("gemini-1", "/contents/0/parts/1/inlineData").unwrap(),
            json!({"mimeType": "image/png", "data": "BBBB"})
        );
        assert_eq!(
            at("gemini-1", "/contents/0/parts/2/text").unwrap(),
            "How much?"
        );
        assert_eq!(
            at("other", "/messages/1/content/1/image_url/url").unwrap(),
            url
        );
        assert_eq!(
            at("other", "/messages/1/content/2/text").unwrap(),
            "How much?"
        );
        // Without one, the text is no list: not every model takes that.
        assert_eq!(body("gpt-1", &[])["input"], "How much?");
        assert_eq!(body("claude-1", &[])["messages"][0]["content"], "How much?");
        assert_eq!(body("other", &[])["messages"][1]["content"], "How much?");
    }

    #[test]
    fn catalogs_only_offer_declared_speech_capabilities() {
        let models = parse_models("openrouter", &json!({"data":[
            {"id":"vendor/stt","name":"Recognizer","architecture":{"output_modalities":["transcription"]}},
            {"id":"vendor/tts","architecture":{"output_modalities":["speech"]},"supported_voices":["voice-a"]},
            {"id":"vendor/chat","architecture":{"output_modalities":["text"]}},
            {"id":"vendor/sees","architecture":{"output_modalities":["text"],"input_modalities":["text","image"]}},
            {"id":"vendor/blind","architecture":{"output_modalities":["text"],"input_modalities":["text"]}},
            {"id":null}, {"id":"unknown/no-metadata"}
        ]})).unwrap();
        assert_eq!(models.len(), 5);
        let sees: Vec<_> = models[2..].iter().map(|model| model.sees).collect();
        assert_eq!(sees, [None, Some(true), Some(false)]);
        assert_eq!(models[0].capabilities, vec!["stt"]);
        assert_eq!(models[1].voices, vec!["voice-a"]);
        assert_eq!(models[2].capabilities, vec!["text"]);
    }

    #[test]
    fn zen_catalog_is_never_misrepresented_as_speech() {
        let models = parse_models("opencode", &json!({"data":[{"id":"gpt-5"}]})).unwrap();
        assert_eq!(models[0].capabilities, vec!["text"]);
    }

    #[test]
    fn local_policy_and_invalid_credentials_fail_closed() {
        assert!(guard_cloud(false).is_err());
        assert!(guard_cloud(true).is_ok());
        for key in ["", "key\nvalue", "key with spaces"] {
            assert!(validate_key(key).is_err());
        }
        assert_eq!(validate_key(" valid-test-key ").unwrap(), "valid-test-key");
    }

    #[test]
    fn a_long_recording_has_time_to_upload_over_a_slow_link() {
        let client = reqwest::blocking::Client::new();
        let endpoint = speech_endpoint("openrouter", "stt").unwrap();
        let build = |body: &Value| {
            provider_request(&client, "openrouter", endpoint, "test-key", body)
                .unwrap()
                .build()
                .unwrap()
        };
        // Three minutes of recording, as JSON with the audio in base64.
        let body = transcription_body(
            "vendor/stt",
            &vec![0; crate::ipc_audio::MAX_AUDIO_BYTES],
            None,
        );
        let sent = serde_json::to_vec(&body).unwrap().len();
        assert!(sent > 7_700_000);
        let upload = build(&body);
        // The usual 90 s for the answer, plus the body at 256 kbit/s.
        let deadline = upload.timeout().copied().unwrap();
        assert_eq!(deadline, request_timeout(sent));
        assert!(deadline >= Duration::from_secs(90 + 235), "{deadline:?}");
        assert_eq!(
            upload.headers()[reqwest::header::CONTENT_TYPE],
            "application/json"
        );
        assert_eq!(
            upload.headers()[reqwest::header::AUTHORIZATION],
            "Bearer test-key"
        );
        let sent_body = upload.body().and_then(|body| body.as_bytes()).unwrap();
        assert_eq!(serde_json::from_slice::<Value>(sent_body).unwrap(), body);
        // A short request keeps about the usual deadline.
        let short = build(&json!({"model": "vendor/chat", "input": "hi"}));
        assert_eq!(
            short.timeout().copied(),
            Some(REQUEST_TIMEOUT + Duration::from_secs(1))
        );
    }

    #[test]
    fn transcription_uses_json_base64_and_omits_auto_language() {
        let body = transcription_body("vendor/stt", &[0, 1, 2], Some("auto"));
        assert_eq!(body["input_audio"]["data"], "AAEC");
        assert_eq!(body["input_audio"]["format"], "wav");
        assert!(body.get("language").is_none());
        assert_eq!(
            transcription_body("vendor/stt", &[1], Some("fr-FR"))["language"],
            "fr"
        );
    }

    #[test]
    fn parses_and_merges_dedicated_speech_models_including_endpoint_voices() {
        let payload = json!({
            "data": [{
                "id": "vendor/tts-ep",
                "name": "Vendor TTS",
                "output_modalities": [{
                    "type": "speech",
                    "supported_parameters": {
                        "voice": { "type": "unknown" },
                        "response_format": { "values": ["wav", "pcm", "ogg"] }
                    }
                }],
                "endpoints": [{
                    "output_modalities": [{
                        "type": "speech",
                        "supported_parameters": {
                            "voice": { "values": ["alice", "bob", "alice"] },
                            "response_format": { "values": ["mp3", "pcm"] }
                        }
                    }]
                }]
            }]
        });
        let models = parse_speech_models(&payload).unwrap();
        assert_eq!(models.len(), 1);
        assert_eq!(models[0].capabilities, vec!["tts"]);
        assert_eq!(models[0].voices, vec!["alice", "bob"]);
        assert_eq!(models[0].formats, vec!["wav", "pcm", "mp3"]);

        let mut merged = ProviderModel {
            id: "vendor/tts-ep".into(),
            name: "vendor/tts-ep".into(),
            capabilities: vec!["text".into()],
            voices: vec![],
            formats: vec![],
            sees: None,
        };
        merge_model(&mut merged, models[0].clone());
        assert_eq!(merged.name, "Vendor TTS");
        assert_eq!(merged.capabilities, vec!["text", "tts"]);
        assert_eq!(merged.voices, vec!["alice", "bob"]);
        assert_eq!(merged.formats, vec!["wav", "pcm", "mp3"]);
    }

    #[test]
    fn normalizes_wav_pcm_and_case_insensitive_content_types() {
        let wav = wav_from_pcm(&[0, 0, 1, 0], 24000).unwrap();
        assert_eq!(
            normalize_speech_audio("wav", "Audio/WAV; charset=binary", wav.clone(), 24000).unwrap(),
            wav
        );
        // RIFF/WAVE returned for a pcm request is passed through without double-wrapping.
        assert_eq!(
            normalize_speech_audio("pcm", "application/octet-stream", wav.clone(), 24000).unwrap(),
            wav
        );
        assert_eq!(
            normalize_speech_audio("mp3", "AUDIO/MPEG", vec![1, 2, 3], 24000).unwrap(),
            vec![1, 2, 3]
        );
        assert!(normalize_speech_audio("mp3", "application/json", vec![1, 2, 3], 24000).is_err());
        assert!(normalize_speech_audio("mp3", "audio/mpeg", vec![], 24000).is_err());
    }

    #[test]
    fn extracts_sanitized_provider_error_detail() {
        assert_eq!(
            extract_error_detail(br#"{"error":{"message":"voice is\nrequired"}}"#).as_deref(),
            Some("voice is required")
        );
        assert_eq!(
            extract_error_detail(br#"{"message":"bad format"}"#).as_deref(),
            Some("bad format")
        );
        assert!(extract_error_detail(b"not json").is_none());
    }
}
