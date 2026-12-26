//! The first commands for the voices of the system, kept while the page still
//! calls them. The reader has its own: see `reader_voices`. Never touches the
//! network and never depends on `online::cloud_enabled()`.
use super::system_voice::{self, SystemVoice, Voice};
use tauri::Manager;

fn validate_request(text: &str, voice: &str, rate: f64) -> Result<String, String> {
    let trimmed = text.trim();
    if trimmed.is_empty() || trimmed.chars().count() > 12_000 {
        return Err("Enter between 1 and 12,000 characters to synthesize.".to_owned());
    }
    if voice.len() > 200 || voice.chars().any(|ch| ch.is_control()) {
        return Err("Enter between 1 and 12,000 characters and a valid voice.".to_owned());
    }
    if !rate.is_finite() || !(0.5..=2.0).contains(&rate) {
        return Err("Choose a speaking rate between 0.5x and 2x.".to_owned());
    }
    Ok(trimmed.to_owned())
}

#[tauri::command(async)]
pub fn local_tts_voices() -> Result<Vec<SystemVoice>, String> {
    system_voice::installed()
}

#[tauri::command(async)]
pub fn local_tts_synthesize(
    app: tauri::AppHandle,
    text: String,
    voice: String,
    rate: f64,
) -> Result<tauri::ipc::Response, String> {
    let voice = voice.trim();
    let text = validate_request(&text, voice, rate)?;
    let folder = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    let sound = Voice::open(voice)?.speak(&text, rate, &folder.join("tts"))?;
    let file = system_voice::wav(sound.rate, &sound.samples);
    Ok(tauri::ipc::Response::new(file))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_text_voice_and_rate() {
        assert!(validate_request("", "", 1.0).is_err());
        assert!(validate_request("hello", "bad\nvoice", 1.0).is_err());
        assert!(validate_request("hello", "", 0.2).is_err());
        assert!(validate_request("hello", "", f64::NAN).is_err());
        assert_eq!(
            validate_request(" hello ", "Hortense", 1.0).unwrap(),
            "hello"
        );
    }
}
