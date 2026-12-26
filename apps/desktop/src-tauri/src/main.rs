// A release build on Windows is a windowed app: no console window opens
// beside it, and none can end it when closed. The command-line modes in
// `main` attach to the console they were started from instead.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::sync::atomic::{AtomicU64, Ordering};
use tauri::Manager;
mod ai_tools;
mod assistant_window;
mod audio_feed;
mod audio_file;
mod bubble;
mod bubble_place;
mod calendar;
mod call_watch;
#[cfg(target_os = "windows")]
mod clipboard_win;
mod command_line;
mod compact_audio;
mod cursor_text;
mod diagnostics;
mod fbank;
mod file_import;
mod graphics_card;
mod input_hook;
mod insertion;
mod ipc_audio;
mod joining;
mod keychain;
mod local_engine;
mod local_history;
mod local_tts;
mod look;
mod media;
mod model_download;
mod model_file;
mod natural_voice;
mod online;
mod own_program;
mod parakeet;
mod reader_books;
mod reader_voices;
mod resample;
mod selection;
mod speakers;
mod speech;
mod speech_services;
mod speech_supervisor;
mod speech_worker;
mod spoken_text;
mod startup;
mod streaming;
mod sync;
mod system_audio;
#[cfg(target_os = "windows")]
mod system_loopback;
mod system_voice;
mod target;
mod text_engine;
mod tray;
mod updates;

static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

#[derive(Debug)]
struct WhisperPayload {
    audio_bytes: Vec<u8>,
    #[allow(dead_code)] // always WAV today; kept for providers that accept other containers
    mime_type: String,
    duration_ms: u64,
    language: Option<String>,
    model_path: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WhisperSegment {
    start_ms: u64,
    end_ms: u64,
    text: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    speaker: Option<String>,
    /// Fields a synced note's segment carries that this version does not
    /// know: kept as they are, so no device drops another's data.
    #[serde(flatten)]
    extra: serde_json::Map<String, serde_json::Value>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WhisperResult {
    text: String,
    segments: Vec<WhisperSegment>,
    #[serde(skip_serializing_if = "Option::is_none")]
    language: Option<String>,
    /// The saved recording this transcript belongs to, so the editor can play
    /// its audio. Set by `local_history` once the recording is on disk.
    #[serde(skip_serializing_if = "Option::is_none")]
    capture_id: Option<String>,
}

/// The recording is the raw IPC body; settings come in `x-sonolect-*` headers.
#[tauri::command]
async fn transcribe_audio(
    app: tauri::AppHandle,
    request: tauri::ipc::Request<'_>,
) -> Result<WhisperResult, String> {
    let payload = ipc_audio::whisper_payload(&request)?;
    tauri::async_runtime::spawn_blocking(move || local_history::process(&app, payload, None))
        .await
        .map_err(|e| e.to_string())?
}

// ── Permission types and commands ─────────────────────────────────────

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
struct PermissionResult {
    status: String,
    platform: String,
}

#[cfg(target_os = "macos")]
fn check_accessibility() -> PermissionResult {
    // On macOS, try a benign AppleScript "System Events" call to detect
    // whether accessibility access has been granted.  The command
    // `tell application "System Events" to get name of first process`
    // requires Accessibility privileges.
    let output = Command::new("osascript")
        .arg("-e")
        .arg("tell application \"System Events\" to get name of first process")
        .output();
    let status = match output {
        Ok(ref o) if o.status.success() => "granted",
        _ => "not-determined",
    };
    PermissionResult {
        status: status.to_owned(),
        platform: "macos".to_owned(),
    }
}

#[cfg(target_os = "linux")]
fn check_accessibility() -> PermissionResult {
    PermissionResult {
        status: "granted".to_owned(),
        platform: "linux".to_owned(),
    }
}

#[cfg(target_os = "windows")]
fn check_accessibility() -> PermissionResult {
    PermissionResult {
        status: "granted".to_owned(),
        platform: "windows".to_owned(),
    }
}

#[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
fn check_accessibility() -> PermissionResult {
    PermissionResult {
        status: "unsupported".to_owned(),
        platform: "unknown".to_owned(),
    }
}

#[tauri::command(async)]
fn check_accessibility_permission() -> PermissionResult {
    check_accessibility()
}

#[tauri::command(async)]
fn open_accessibility_settings() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")
            .output()
            .map_err(|error| format!("Failed to open Accessibility settings: {error}"))?;
    }
    // Linux and Windows: no-op — no special settings page needed.
    Ok(())
}

// ── Edge TTS command ─────────────────────────────────────────────────

/// Edge voices are a Microsoft online service, so this honours Local only like
/// every other online request, and returns the MP3 as a raw binary response.
/// It runs off the main thread: the voice service can take seconds.
#[tauri::command(async)]
fn edge_tts_synthesize(
    app: tauri::AppHandle,
    text: String,
    voice: String,
    rate: f64,
) -> Result<tauri::ipc::Response, String> {
    if !online::cloud_enabled() {
        return Err(
            "Local only is enabled. Edge voices are an online service; choose cloud processing first."
                .to_owned(),
        );
    }
    let trimmed = text.trim();
    if trimmed.is_empty() || trimmed.chars().count() > 12000 {
        return Err("Enter between 1 and 12,000 characters to synthesize.".to_owned());
    }
    if voice.is_empty()
        || voice.len() > 80
        || !voice
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-')
    {
        return Err("Choose a valid Edge voice name.".to_owned());
    }
    if !rate.is_finite() || !(0.25..=4.0).contains(&rate) {
        return Err("Choose a speaking rate between 0.25x and 4x.".to_owned());
    }
    // The app's cache folder belongs to this user (0700 on Unix). Both the
    // input text and output audio live in private files so private notes never
    // appear on the OS process command line (/proc/<pid>/cmdline or ps).
    let directory = app
        .path()
        .app_cache_dir()
        .map_err(|e| e.to_string())?
        .join("tts");
    local_history::create_private_dir(&directory).map_err(|e| e.to_string())?;
    let counter = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let stem = format!("speech-{}-{counter}", std::process::id());
    let in_path = directory.join(format!("{stem}.txt"));
    let out_path = directory.join(format!("{stem}.mp3"));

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
        let mut input = local_history::create_private_file(&in_path).map_err(|e| e.to_string())?;
        input
            .write_all(trimmed.as_bytes())
            .map_err(|e| e.to_string())?;
    }

    let rate_str = if (rate - 1.0).abs() < 0.01 {
        "+0%".to_owned()
    } else if rate > 1.0 {
        format!("+{}%", ((rate - 1.0) * 100.0).round() as i32)
    } else {
        format!("-{}%", ((1.0 - rate) * 100.0).round() as i32)
    };
    let mut command = Command::new("edge-tts");
    command
        .arg(format!("--voice={voice}"))
        .arg(format!("--rate={rate_str}"))
        .arg("--file")
        .arg(&in_path)
        .arg("--write-media")
        .arg(&out_path)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::piped());
    // The app has no console on Windows: without this, edge-tts would open
    // a console window of its own each time.
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(windows_sys::Win32::System::Threading::CREATE_NO_WINDOW);
    }
    let mut child = command
        .spawn()
        .map_err(|e| format!("Failed to run edge-tts: {e}. Install with: pip install edge-tts"))?;
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(60);
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if std::time::Instant::now() >= deadline => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("edge-tts timed out after 60 seconds.".to_owned());
            }
            Ok(None) => std::thread::sleep(std::time::Duration::from_millis(50)),
            Err(error) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(format!("Failed while waiting for edge-tts: {error}"));
            }
        }
    };
    if !status.success() {
        let mut stderr_bytes = Vec::new();
        if let Some(stderr) = child.stderr.take() {
            use std::io::Read;
            let _ = stderr.take(4096).read_to_end(&mut stderr_bytes);
        }
        let stderr = String::from_utf8_lossy(&stderr_bytes).trim().to_owned();
        return Err(format!("edge-tts failed: {stderr}"));
    }
    let audio = fs::read(&out_path).map_err(|e| format!("Failed to read TTS output: {e}"))?;
    Ok(tauri::ipc::Response::new(audio))
}

/// The command-line modes: diagnostics that print their answer and exit
/// instead of opening the app.
const COMMAND_LINE_MODES: [&str; 3] = [
    "--list-provider-models",
    "--transcribe-file",
    "--detect-speakers",
];

/// Lets a command-line mode print to the terminal it was started from. A
/// release build on Windows has no console of its own (see the top of this
/// file); output sent to a file or a pipe goes there as before.
#[cfg(target_os = "windows")]
fn attach_console() {
    use windows_sys::Win32::System::Console::{AttachConsole, ATTACH_PARENT_PROCESS};
    // This fails when there is no such console, or when this process has
    // one already (a debug build): the output then goes where it would.
    // SAFETY: AttachConsole takes a process ID and touches no memory of ours.
    unsafe {
        AttachConsole(ATTACH_PARENT_PROCESS);
    }
}

#[cfg(not(target_os = "windows"))]
fn attach_console() {}

/// Overlays of games and recorders put themselves between an app and the
/// graphics driver, and crash some that only compute. None of them is needed
/// here. Set before anything loads Vulkan; a value of the user stays.
#[cfg(windows)]
fn keep_overlays_out() {
    const LAYERS: &str = "VK_LOADER_LAYERS_DISABLE";
    if std::env::var_os(LAYERS).is_none() {
        std::env::set_var(LAYERS, "~implicit~");
    }
}

#[cfg(not(windows))]
fn keep_overlays_out() {}

fn main() {
    keep_overlays_out();
    // A local diagnostic path exercises the exact production engine without UI automation.
    let args: Vec<String> = std::env::args().collect();
    // The process of the speech engine: it does nothing else.
    if args.get(1).map(String::as_str) == Some(speech_worker::ARGUMENT) {
        speech_worker::serve(args.get(2).map(String::as_str) == Some(speech_worker::WITH_CARDS));
        return;
    }
    // Before anything is written: an AI tool reads this output line by line.
    if args.get(1).map(String::as_str) == Some("--mcp") {
        if let Err(error) = ai_tools::serve() {
            eprintln!("{error}");
            std::process::exit(1);
        }
        return;
    }
    if args
        .get(1)
        .is_some_and(|mode| COMMAND_LINE_MODES.contains(&mode.as_str()))
    {
        attach_console();
    }
    if args.get(1).map(String::as_str) == Some("--list-provider-models") {
        match online::discover_models(args.get(2).map(String::as_str).unwrap_or("openrouter")) {
            Ok(models) => println!(
                "{}",
                serde_json::to_string(&models).expect("serialize public models")
            ),
            Err(error) => {
                eprintln!("{error}");
                std::process::exit(1);
            }
        }
        return;
    }
    if args.get(1).map(String::as_str) == Some("--transcribe-file") {
        // The dictionary, for a comparison with and without it.
        if let Ok(words) = std::env::var("SONOLECT_EXPECTED_WORDS") {
            local_engine::set_expected_words(words.split(',').map(str::to_owned).collect());
        }
        let result = (|| -> Result<WhisperResult, String> {
            let audio_path = args
                .get(2)
                .ok_or("Usage: --transcribe-file audio.wav model.bin [language]")?;
            let model_path = args.get(3).ok_or("Provide the path of a speech model")?;
            let audio_bytes = fs::read(audio_path).map_err(|e| e.to_string())?;
            local_engine::transcribe_with_model(
                PathBuf::from(model_path),
                WhisperPayload {
                    duration_ms: audio_bytes.len().saturating_sub(44) as u64 * 1000 / 32000,
                    audio_bytes,
                    mime_type: "audio/wav".into(),
                    model_path: Some(model_path.clone()),
                    language: args.get(4).cloned(),
                },
            )
        })();
        match result {
            Ok(output) => println!(
                "{}",
                serde_json::to_string(&output).expect("serialize transcript")
            ),
            Err(error) => {
                eprintln!("{error}");
                std::process::exit(1);
            }
        }
        return;
    }
    if args.get(1).map(String::as_str) == Some("--detect-speakers") {
        match speakers::cli(&args[2..]) {
            Ok(json) => println!("{json}"),
            Err(error) => {
                eprintln!("{error}");
                std::process::exit(1);
            }
        }
        return;
    }
    let start = match startup::begin(args.get(1..).unwrap_or_default()) {
        Ok(start) => start,
        Err(leave) => {
            if let Some(message) = leave.message {
                attach_console();
                eprintln!("{message}");
            }
            std::process::exit(leave.code);
        }
    };
    tauri::Builder::default()
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(diagnostics::init())
        .plugin(keychain::init())
        .plugin(look::init())
        .plugin(bubble::init())
        // After the bubble, which installs the tray.
        .plugin(startup::init(start))
        .plugin(graphics_card::init())
        .plugin(reader_voices::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        // The last one: it hands over to the installer when Sonolect ends.
        .plugin(updates::init())
        .on_window_event(file_import::on_window_event)
        .invoke_handler(tauri::generate_handler![
            file_import::audio_files_pick,
            file_import::audio_files_forget,
            file_import::audio_file_transcribe,
            file_import::audio_file_cancel,
            bubble::bubble_show,
            bubble::bubble_hide,
            bubble::bubble_drag,
            bubble::bubble_drop,
            bubble::bubble_menu,
            bubble::bubble_place,
            bubble::bubble_put,
            bubble::bubble_open_main,
            bubble::bubble_hide_from_sharing,
            tray::tray_update,
            look::window_theme,
            diagnostics::diagnostics_report,
            diagnostics::diagnostics_clear,
            diagnostics::diagnostics_note,
            media::media_quiet,
            media::media_restore,
            startup::starts_with_windows,
            startup::start_with_windows,
            updates::update_look,
            updates::update_restart,
            transcribe_audio,
            online::save_provider_key,
            online::provider_key_status,
            online::delete_provider_key,
            online::provider_models,
            online::set_online_enabled,
            online::provider_transcribe,
            online::provider_speak,
            online::provider_rewrite,
            speech_services::set_speech_service_options,
            speech_services::test_speech_service,
            speech_services::speech_server_status,
            text_engine::text_engine_status,
            text_engine::text_engine_run,
            text_engine::text_engine_cancel,
            text_engine::conversation::text_engine_chat,
            assistant_window::assistant_show,
            assistant_window::assistant_hide,
            assistant_window::assistant_in_front,
            assistant_window::assistant_forget,
            text_engine::text_engine_unload,
            text_engine::text_engine_download,
            text_engine::text_engine_start_ollama,
            local_engine::local_model_status,
            local_engine::list_local_models,
            local_engine::download_local_model,
            local_engine::stop_model_download,
            local_engine::discard_model_download,
            local_engine::remove_local_model,
            local_engine::choose_local_model,
            local_engine::warm_local_model,
            local_engine::set_expected_words,
            local_engine::free_local_model,
            streaming::set_dictation_options,
            streaming::open_microphone_settings,
            graphics_card::graphics_cards,
            graphics_card::choose_graphics_card,
            graphics_card::retry_graphics_cards,
            local_tts::local_tts_voices,
            local_tts::local_tts_synthesize,
            speakers::speaker_model_status,
            speakers::download_speaker_model,
            speakers::detect_speakers,
            speakers::cancel_speaker_detection,
            local_history::list_local_captures,
            local_history::last_dictation,
            local_history::delete_local_capture,
            local_history::retry_local_capture,
            local_history::purge_local_captures,
            ai_tools::ai_tools_state,
            ai_tools::set_ai_tools,
            ai_tools::forget_ai_tools,
            ai_tools::assistant_library,
            own_program::own_program_state,
            own_program::own_program_choose,
            own_program::own_program_forget,
            own_program::own_program_run,
            local_history::read_local_capture_audio,
            local_history::update_local_capture,
            local_history::compress_local_captures,
            local_history::save_dictation_result,
            local_history::add_local_transcripts,
            local_history::update_capture_details,
            local_history::restore_previous_text,
            local_history::delete_local_captures,
            local_history::list_notes,
            local_history::save_note,
            local_history::delete_note,
            local_history::list_sync_notes,
            local_history::read_sync_note,
            local_history::upsert_synced_capture,
            local_history::apply_remote_delete,
            reader_books::reader_save_book,
            reader_books::reader_list_books,
            reader_books::reader_open_book,
            reader_books::reader_save_position,
            reader_books::reader_rename_book,
            reader_books::reader_set_language,
            reader_books::reader_delete_book,
            reader_books::reader_purge_books,
            reader_voices::reader_voices,
            reader_voices::reader_download_voice,
            reader_voices::reader_cancel_voice_download,
            reader_voices::reader_remove_voices,
            reader_voices::reader_speak,
            reader_voices::reader_cancel_speech,
            reader_voices::reader_export,
            reader_voices::reader_cancel_export,
            sync::sync_config,
            sync::sync_key_status,
            sync::sync_key_create,
            sync::sync_key_import,
            sync::sync_key_load,
            sync::sync_key_forget,
            sync::sync_state_load,
            sync::sync_state_save,
            sync::sync_state_clear,
            sync::sync_pending_deletes,
            sync::sync_pending_deletes_done,
            sync::sync_request,
            streaming::capture_begin,
            streaming::capture_append,
            streaming::capture_left_behind,
            streaming::capture_finish,
            streaming::capture_cancel,
            streaming::cancelled::capture_cancel_over,
            streaming::cancelled::capture_cancel_undo,
            streaming::calls::call_begin,
            streaming::calls::call_append,
            streaming::calls::call_notes,
            streaming::calls::call_event,
            streaming::calls::call_may_last,
            streaming::calls::call_in_progress,
            streaming::calls::call_finish,
            streaming::calls::call_cancel,
            call_watch::watch_for_calls,
            calendar::calendar_state,
            calendar::calendar_choose,
            calendar::calendar_set_address,
            calendar::calendar_forget,
            calendar::calendar_read,
            insertion::insert_text_into_active_app,
            insertion::copy_text,
            insertion::clipboard_text,
            cursor_text::cursor_text,
            cursor_text::field_text,
            selection::read_selection,
            target::dictation_target_remember,
            target::dictation_last_app,
            input_hook::shortcut_hook_set,
            check_accessibility_permission,
            open_accessibility_settings,
            edge_tts_synthesize,
            system_audio::check_system_audio_available,
            system_audio::start_system_audio_capture,
            system_audio::stop_system_audio_capture
        ])
        .run(tauri::generate_context!())
        .expect("error while running Sonolect desktop app");
}
