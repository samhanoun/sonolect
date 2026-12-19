//! Offline text-to-speech using each operating system's built-in synthesizer
//! (SAPI on Windows, `say` on macOS, `espeak-ng`/`espeak` on Linux).
//! Never touches the network and never depends on `online::cloud_enabled()`.

use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::Read,
    path::PathBuf,
    process::{Command, Stdio},
    sync::atomic::{AtomicU64, Ordering},
    time::{Duration, Instant},
};
use tauri::Manager;

static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalVoice {
    pub id: String,
    pub name: String,
    pub language: String,
}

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

#[cfg(any(target_os = "windows", test))]
fn rate_to_sapi(rate: f64) -> i32 {
    ((rate - 1.0) * 5.0).round().clamp(-10.0, 10.0) as i32
}

#[cfg(any(target_os = "macos", target_os = "linux", test))]
fn rate_to_wpm(rate: f64) -> u32 {
    (rate * 175.0).round().clamp(80.0, 450.0) as u32
}

#[cfg(any(target_os = "windows", test))]
fn parse_windows_voices(raw: &str) -> Result<Vec<LocalVoice>, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }
    let value: serde_json::Value =
        serde_json::from_str(trimmed).map_err(|_| "Could not read installed system voices.")?;
    let items = match value {
        serde_json::Value::Array(items) => items,
        obj @ serde_json::Value::Object(_) => vec![obj],
        _ => return Ok(Vec::new()),
    };
    Ok(items
        .into_iter()
        .filter_map(|item| {
            let id = item.get("id")?.as_str()?.trim();
            if id.is_empty() {
                return None;
            }
            let name = item
                .get("name")
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|v| !v.is_empty())
                .unwrap_or(id);
            let language = item
                .get("language")
                .and_then(|v| v.as_str())
                .map(str::trim)
                .unwrap_or("");
            Some(LocalVoice {
                id: id.to_owned(),
                name: name.to_owned(),
                language: language.to_owned(),
            })
        })
        .collect())
}

#[cfg(any(target_os = "macos", test))]
fn parse_macos_voices(raw: &str) -> Vec<LocalVoice> {
    raw.lines()
        .filter_map(|line| {
            let main = line.split('#').next()?.trim();
            if main.is_empty() {
                return None;
            }
            let mut parts = main.rsplitn(2, char::is_whitespace);
            let language = parts.next()?.trim();
            let name = parts.next()?.trim();
            if name.is_empty() || language.is_empty() {
                return None;
            }
            Some(LocalVoice {
                id: name.to_owned(),
                name: name.to_owned(),
                language: language.replace('_', "-"),
            })
        })
        .collect()
}

#[cfg(any(target_os = "linux", test))]
fn parse_espeak_voices(raw: &str) -> Vec<LocalVoice> {
    raw.lines()
        .skip(1)
        .filter_map(|line| {
            let cols: Vec<&str> = line.split_whitespace().collect();
            if cols.len() < 4 {
                return None;
            }
            let language = cols[1].trim();
            let name = cols[3].trim();
            if language.is_empty() || name.is_empty() {
                return None;
            }
            Some(LocalVoice {
                id: language.to_owned(),
                name: name.replace(['_', '-'], " "),
                language: language.to_owned(),
            })
        })
        .collect()
}

fn run_with_timeout(
    mut command: Command,
    timeout: Duration,
    label: &str,
) -> Result<(Vec<u8>, Vec<u8>), String> {
    command.stdin(Stdio::null());
    command.stdout(Stdio::piped());
    command.stderr(Stdio::piped());
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(windows_sys::Win32::System::Threading::CREATE_NO_WINDOW);
    }
    let mut child = command
        .spawn()
        .map_err(|e| format!("Local speech failed to start ({label}): {e}"))?;
    let stdout_handle = child.stdout.take();
    let stderr_handle = child.stderr.take();
    let stdout_thread = std::thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(out) = stdout_handle {
            let _ = out.take(1024 * 1024).read_to_end(&mut buf);
        }
        buf
    });
    let stderr_thread = std::thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(err) = stderr_handle {
            let _ = err.take(16 * 1024).read_to_end(&mut buf);
        }
        buf
    });
    let deadline = Instant::now() + timeout;
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if Instant::now() >= deadline => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(format!("Local speech timed out ({label})."));
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(30)),
            Err(e) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(format!("Local speech failed ({label}): {e}"));
            }
        }
    };
    let stdout = stdout_thread.join().unwrap_or_default();
    let stderr = stderr_thread.join().unwrap_or_default();
    if !status.success() {
        let detail = String::from_utf8_lossy(&stderr).trim().to_owned();
        if detail.is_empty() {
            return Err(format!("Local speech failed ({label})."));
        }
        let short: String = detail.chars().take(180).collect();
        return Err(format!("Local speech failed ({label}): {short}"));
    }
    Ok((stdout, stderr))
}

#[cfg(target_os = "windows")]
fn list_voices_platform() -> Result<Vec<LocalVoice>, String> {
    let script = concat!(
        "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); ",
        "Add-Type -AssemblyName System.Speech; ",
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; ",
        "$v = @($s.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object { ",
        "@{ id = $_.VoiceInfo.Name; name = $_.VoiceInfo.Name; language = $_.VoiceInfo.Culture.Name } }); ",
        "$s.Dispose(); ",
        "ConvertTo-Json -InputObject $v -Compress"
    );
    let mut command = Command::new("powershell.exe");
    command.args([
        "-NoProfile",
        "-NonInteractive",
        "-WindowStyle",
        "Hidden",
        "-Command",
        script,
    ]);
    let (stdout, _) = run_with_timeout(command, Duration::from_secs(15), "System.Speech")?;
    parse_windows_voices(&String::from_utf8_lossy(&stdout))
}

#[cfg(target_os = "macos")]
fn list_voices_platform() -> Result<Vec<LocalVoice>, String> {
    let mut command = Command::new("/usr/bin/say");
    command.args(["-v", "?"]);
    let (stdout, _) = run_with_timeout(command, Duration::from_secs(15), "say")?;
    Ok(parse_macos_voices(&String::from_utf8_lossy(&stdout)))
}

#[cfg(target_os = "linux")]
fn espeak_binary() -> Option<&'static str> {
    ["espeak-ng", "espeak"].into_iter().find(|&candidate| {
        Command::new(candidate)
            .arg("--version")
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .is_ok_and(|s| s.success())
    })
}

#[cfg(target_os = "linux")]
fn list_voices_platform() -> Result<Vec<LocalVoice>, String> {
    let Some(binary) = espeak_binary() else {
        return Err("Local system speech on Linux requires espeak-ng.".to_owned());
    };
    let mut command = Command::new(binary);
    command.arg("--voices");
    let (stdout, _) = run_with_timeout(command, Duration::from_secs(15), binary)?;
    Ok(parse_espeak_voices(&String::from_utf8_lossy(&stdout)))
}

#[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
fn list_voices_platform() -> Result<Vec<LocalVoice>, String> {
    Ok(Vec::new())
}

#[cfg(target_os = "windows")]
fn synthesize_platform(
    in_path: &std::path::Path,
    out_path: &std::path::Path,
    voice: &str,
    rate: f64,
) -> Result<(), String> {
    let script = concat!(
        "Add-Type -AssemblyName System.Speech; ",
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; ",
        "$s.Rate = [int]$env:SONOLECT_TTS_RATE; ",
        "if ($env:SONOLECT_TTS_VOICE) { $s.SelectVoice($env:SONOLECT_TTS_VOICE) }; ",
        "$text = [System.IO.File]::ReadAllText($env:SONOLECT_TTS_IN, [System.Text.UTF8Encoding]::new($false)); ",
        "$s.SetOutputToWaveFile($env:SONOLECT_TTS_OUT); ",
        "$s.Speak($text); ",
        "$s.Dispose()"
    );
    let mut command = Command::new("powershell.exe");
    command
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-Command",
            script,
        ])
        .env("SONOLECT_TTS_IN", in_path)
        .env("SONOLECT_TTS_OUT", out_path)
        .env("SONOLECT_TTS_VOICE", voice)
        .env("SONOLECT_TTS_RATE", rate_to_sapi(rate).to_string());
    run_with_timeout(command, Duration::from_secs(60), "System.Speech")?;
    Ok(())
}

#[cfg(target_os = "macos")]
fn synthesize_platform(
    in_path: &std::path::Path,
    out_path: &std::path::Path,
    voice: &str,
    rate: f64,
) -> Result<(), String> {
    let mut command = Command::new("/usr/bin/say");
    if !voice.is_empty() {
        command.arg("-v").arg(voice);
    }
    command
        .arg("-r")
        .arg(rate_to_wpm(rate).to_string())
        .arg("-f")
        .arg(in_path)
        .arg("-o")
        .arg(out_path)
        .arg("--file-format=WAVE")
        .arg("--data-format=LEI16@22050");
    run_with_timeout(command, Duration::from_secs(60), "say")?;
    Ok(())
}

#[cfg(target_os = "linux")]
fn synthesize_platform(
    in_path: &std::path::Path,
    out_path: &std::path::Path,
    voice: &str,
    rate: f64,
) -> Result<(), String> {
    let Some(binary) = espeak_binary() else {
        return Err("Local system speech on Linux requires espeak-ng.".to_owned());
    };
    let mut command = Command::new(binary);
    if !voice.is_empty() {
        command.arg("-v").arg(voice);
    }
    command
        .arg("-s")
        .arg(rate_to_wpm(rate).to_string())
        .arg("-f")
        .arg(in_path)
        .arg("-w")
        .arg(out_path);
    run_with_timeout(command, Duration::from_secs(60), binary)?;
    Ok(())
}

#[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
fn synthesize_platform(
    _in_path: &std::path::Path,
    _out_path: &std::path::Path,
    _voice: &str,
    _rate: f64,
) -> Result<(), String> {
    Err("Local system speech is unavailable on this platform.".to_owned())
}

#[tauri::command(async)]
pub fn local_tts_voices() -> Result<Vec<LocalVoice>, String> {
    list_voices_platform()
}

#[tauri::command(async)]
pub fn local_tts_synthesize(
    app: tauri::AppHandle,
    text: String,
    voice: String,
    rate: f64,
) -> Result<tauri::ipc::Response, String> {
    let voice = voice.trim();
    let trimmed = validate_request(&text, voice, rate)?;
    let directory = app
        .path()
        .app_cache_dir()
        .map_err(|e| e.to_string())?
        .join("tts");
    super::local_history::create_private_dir(&directory).map_err(|e| e.to_string())?;
    let counter = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let stem = format!("local-speech-{}-{counter}", std::process::id());
    let in_path = directory.join(format!("{stem}.txt"));
    let out_path = directory.join(format!("{stem}.wav"));

    struct TempCleanup(PathBuf, PathBuf);
    impl Drop for TempCleanup {
        fn drop(&mut self) {
            let _ = fs::remove_file(&self.0);
            let _ = fs::remove_file(&self.1);
        }
    }
    let _cleanup = TempCleanup(in_path.clone(), out_path.clone());

    {
        use std::io::Write;
        let mut input =
            super::local_history::create_private_file(&in_path).map_err(|e| e.to_string())?;
        input
            .write_all(trimmed.as_bytes())
            .map_err(|e| e.to_string())?;
    }

    synthesize_platform(&in_path, &out_path, voice, rate)?;
    let audio = fs::read(&out_path).map_err(|e| format!("Failed to read TTS output: {e}"))?;
    if audio.is_empty() {
        return Err("Local speech produced empty audio.".to_owned());
    }
    Ok(tauri::ipc::Response::new(audio))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_speaking_rate_for_each_synthesizer() {
        assert_eq!(rate_to_sapi(0.5), -3);
        assert_eq!(rate_to_sapi(1.0), 0);
        assert_eq!(rate_to_sapi(1.5), 3);
        assert_eq!(rate_to_sapi(2.0), 5);
        assert_eq!(rate_to_wpm(1.0), 175);
        assert_eq!(rate_to_wpm(1.5), 263);
        assert_eq!(rate_to_wpm(0.5), 88);
    }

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

    #[test]
    fn parses_windows_voice_json_array_and_single_object() {
        let single =
            parse_windows_voices(r#"{"id":"Microsoft Hortense Desktop","name":"Microsoft Hortense Desktop","language":"fr-FR"}"#)
                .unwrap();
        assert_eq!(single.len(), 1);
        assert_eq!(single[0].language, "fr-FR");

        let array = parse_windows_voices(
            r#"[{"id":"Zira","name":"Microsoft Zira","language":"en-US"},{"id":"","name":"Skip","language":"en-US"}]"#,
        )
        .unwrap();
        assert_eq!(array.len(), 1);
        assert_eq!(array[0].id, "Zira");
    }

    #[test]
    fn parses_macos_and_espeak_voices() {
        let mac = parse_macos_voices(
            "Thomas              fr_FR    # Bonjour, je m'appelle Thomas.\nSamantha            en_US    # Hello!",
        );
        assert_eq!(
            mac,
            vec![
                LocalVoice {
                    id: "Thomas".into(),
                    name: "Thomas".into(),
                    language: "fr-FR".into(),
                },
                LocalVoice {
                    id: "Samantha".into(),
                    name: "Samantha".into(),
                    language: "en-US".into(),
                }
            ]
        );
        let linux = parse_espeak_voices(
            "Pty Language Age/Gender VoiceName          File                 Other Languages\n 5  fr-fr           --/M      French_(France)    roa/fr               \n 5  en-us           --/M      English_(America)  gmw/en-US",
        );
        assert_eq!(linux.len(), 2);
        assert_eq!(linux[0].id, "fr-fr");
        assert_eq!(linux[0].name, "French (France)");
    }
}
