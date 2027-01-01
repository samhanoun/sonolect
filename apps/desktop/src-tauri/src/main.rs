// A release build on Windows is a windowed app: no console window opens
// beside it, and none can end it when closed. The command-line modes in
// `main` attach to the console they were started from instead.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
#[cfg(target_os = "macos")]
use std::process::Command;
mod ai_tools;
#[cfg(target_os = "windows")]
mod app_icon;
mod assistant_window;
mod audio_feed;
mod audio_file;
mod bubble;
mod bubble_place;
mod calendar;
mod call_watch;
mod card_programs;
#[cfg(any(unix, test))]
mod clipboard_unix;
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
mod links;
mod local_engine;
mod local_history;
mod local_tts;
mod look;
mod media;
// Its owner takes out the one function that has no caller any more. Then this
// line says so and goes too.
#[expect(dead_code, reason = "download_verified has no caller any more")]
mod model_download;
mod model_file;
mod model_now;
mod natural_voice;
mod notes_folder;
mod notes_window;
mod online;
mod own_program;
mod page_watch;
mod parakeet;
mod reader_books;
mod reader_voices;
mod resample;
mod screen_picture;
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

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WhisperResult {
    text: String,
    segments: Vec<WhisperSegment>,
    #[serde(skip_serializing_if = "Option::is_none")]
    language: Option<String>,
    /// All of its languages, the main one first, when it has more than one.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    languages: Vec<String>,
    /// The speech was in another language, and this is what it means in
    /// English.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    in_english: bool,
    /// The saved recording this transcript belongs to, so the editor can play
    /// its audio. Set by `local_history` once the recording is on disk.
    #[serde(skip_serializing_if = "Option::is_none")]
    capture_id: Option<String>,
}

impl WhisperResult {
    fn has_text(&self) -> bool {
        !self.text.trim().is_empty() || !self.segments.is_empty()
    }

    /// Its text is English: what was said, or what it means.
    fn reads_english(&self) -> bool {
        self.in_english || self.language.as_deref() == Some("en")
    }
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

/// Whether macOS lets Sonolect press the keys that paste in another app.
#[cfg(target_os = "macos")]
mod accessibility {
    use std::ffi::c_void;
    use std::ptr::null;

    #[link(name = "ApplicationServices", kind = "framework")]
    extern "C" {
        static kAXTrustedCheckOptionPrompt: *const c_void;
        fn AXIsProcessTrustedWithOptions(options: *const c_void) -> u8;
    }
    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        static kCFBooleanTrue: *const c_void;
        fn CFDictionaryCreate(
            allocator: *const c_void,
            keys: *const *const c_void,
            values: *const *const c_void,
            count: isize,
            key_callbacks: *const c_void,
            value_callbacks: *const c_void,
        ) -> *const c_void;
        fn CFRelease(object: *const c_void);
    }

    /// Asks nothing of the user.
    pub fn allowed() -> bool {
        // SAFETY: without options, the function only answers.
        unsafe { AXIsProcessTrustedWithOptions(null()) != 0 }
    }

    /// macOS puts Sonolect on its list and asks the user. Until it has done
    /// so, there is nothing in the list to switch on.
    pub fn ask() {
        // SAFETY: the key and the value are constants of the system, which a
        // dictionary without callbacks neither keeps nor frees. It is ours.
        unsafe {
            let (key, value) = (kAXTrustedCheckOptionPrompt, kCFBooleanTrue);
            let options = CFDictionaryCreate(null(), &key, &value, 1, null(), null());
            if !options.is_null() {
                AXIsProcessTrustedWithOptions(options);
                CFRelease(options);
            }
        }
    }
}

#[cfg(target_os = "macos")]
fn check_accessibility() -> PermissionResult {
    let status = if accessibility::allowed() {
        "granted"
    } else {
        "not-determined"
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
        accessibility::ask();
        Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")
            .output()
            .map_err(|error| format!("Failed to open Accessibility settings: {error}"))?;
    }
    // Linux and Windows: no-op — no special settings page needed.
    Ok(())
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
    if let Some(mode) = args
        .get(1)
        .filter(|mode| command_line::LISTS.contains(&mode.as_str()))
    {
        attach_console();
        std::process::exit(command_line::print(mode));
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
    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder.on_web_content_process_terminate(page_watch::process_ended);
    #[cfg(target_os = "windows")]
    let builder = builder.plugin(app_icon::init());
    builder
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(diagnostics::init())
        .plugin(keychain::init())
        .plugin(look::init())
        .plugin(links::init())
        .plugin(bubble::init())
        // After the bubble, which installs the tray.
        .plugin(startup::init(start))
        // After the start, which lets go of the one copy that may run.
        .plugin(page_watch::init())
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
            diagnostics::diagnostics_steps,
            diagnostics::diagnostics_notice,
            diagnostics::diagnostics_open_folder,
            media::media_quiet,
            media::media_restore,
            page_watch::page_was_lost,
            page_watch::page_asks,
            command_line::command_answer,
            command_line::command_waiting,
            startup::starts_with_windows,
            startup::start_with_windows,
            updates::update_failed,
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
            screen_picture::screen_picture_take,
            screen_picture::screen_picture_small,
            screen_picture::screen_picture_forget,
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
            model_now::speech_model_now,
            streaming::set_dictation_options,
            streaming::open_microphone_settings,
            graphics_card::graphics_cards,
            graphics_card::choose_graphics_card,
            graphics_card::retry_graphics_cards,
            local_tts::local_tts_voices,
            local_tts::local_tts_synthesize,
            speakers::speaker_model_status,
            speakers::download_speaker_model,
            speakers::stop_speaker_model_download,
            speakers::discard_speaker_model_download,
            speakers::detect_speakers,
            speakers::cancel_speaker_detection,
            local_history::list_local_captures,
            local_history::last_dictation,
            local_history::delete_local_capture,
            local_history::retry_local_capture,
            local_history::purge_local_captures,
            local_history::purge_local_sounds,
            local_history::save_text_again,
            local_history::summary::save_summary,
            local_history::tags::change_tags,
            local_history::tags::rename_tag,
            local_history::trash::list_trash,
            local_history::trash::restore_from_trash,
            local_history::trash::delete_from_trash,
            local_history::trash::empty_trash,
            local_history::usage::usage_counts,
            local_history::usage::usage_begin,
            local_history::usage::count_dictation,
            local_history::usage::usage_forget,
            ai_tools::ai_tools_state,
            ai_tools::set_ai_tools,
            ai_tools::forget_ai_tools,
            ai_tools::assistant_library,
            notes_folder::notes_folder_pick,
            notes_folder::notes_folder_close,
            notes_folder::notes_folder_read,
            own_program::own_program_state,
            own_program::own_program_choose,
            own_program::own_program_accept,
            own_program::own_program_each,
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
            local_history::notes::list_notes,
            local_history::notes::save_note,
            local_history::notes::delete_note,
            local_history::notes::note_versions,
            notes_window::notes_window_show,
            notes_window::notes_window_toggle,
            notes_window::notes_window_hide,
            notes_window::notes_window_in_front,
            notes_window::notes_window_pin,
            notes_window::notes_window_forget,
            links::open_link,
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
            streaming::capture_secret,
            streaming::spoken_start::spoken_start_hear,
            streaming::spoken_start::spoken_start_check,
            streaming::attempt::stop_attempt,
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
            system_audio::check_system_audio_available,
            system_audio::start_system_audio_capture,
            system_audio::stop_system_audio_capture
        ])
        .run(tauri::generate_context!())
        .expect("error while running Sonolect desktop app");
}
