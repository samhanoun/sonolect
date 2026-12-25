//! Paste dictated text into whichever app has focus.
//!
//! On Windows this is done in-process: the text goes on the clipboard (kept out
//! of clipboard history and the cloud clipboard), Ctrl+V is injected with
//! `SendInput`, and the user's previous clipboard text is put back once the
//! target app has had time to read it. Starting PowerShell for every paste, as
//! the old implementation did, added roughly half a second to a second of
//! latency per dictation and left every dictation in clipboard history.
use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InsertionResult {
    pub ok: bool,
    /// `native-insert`: pasted. `clipboard-only`: the text is on the clipboard
    /// but the paste keystroke failed, so the user can press Ctrl+V.
    /// `clipboard-fallback`: nothing was done; the web layer should copy it.
    pub method: String,
    pub status: String,
}

/// What a platform implementation managed to do.
#[derive(Debug, PartialEq)]
enum Outcome {
    Pasted,
    // Only the Windows paste path can tell a clipboard write from a keystroke.
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    ClipboardOnly(String),
    Failed(String),
}

fn result_for(outcome: Outcome) -> InsertionResult {
    match outcome {
        Outcome::Pasted => InsertionResult {
            ok: true,
            method: "native-insert".to_owned(),
            status: "Inserted polished dictation into the active app.".to_owned(),
        },
        Outcome::ClipboardOnly(error) => InsertionResult {
            ok: false,
            method: "clipboard-only".to_owned(),
            status: format!("Copied to the clipboard, but pasting failed ({error}). Press Ctrl+V."),
        },
        Outcome::Failed(error) => InsertionResult {
            ok: false,
            method: "clipboard-fallback".to_owned(),
            status: format!("Native insertion unavailable: {error}"),
        },
    }
}

/// Pastes `text` as it is, then presses Enter when `press_enter` says so.
/// Runs off the main thread so a slow target app can never freeze the UI.
#[tauri::command]
pub async fn insert_text_into_active_app(
    text: String,
    press_enter: Option<bool>,
) -> InsertionResult {
    let press_enter = press_enter.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || insert_blocking(&text, press_enter))
        .await
        .unwrap_or_else(|_| result_for(Outcome::Failed("insertion was interrupted".to_owned())))
}

/// The clipboard text a paste on Windows is to give back, until it is given
/// back or a later paste takes the restore over.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
#[derive(Debug)]
struct Restore {
    /// Counts the pastes, so a restore knows when a later one took over.
    turn: u64,
    /// What the paste put on the clipboard.
    dictated: String,
    /// What the clipboard held before, when that was text.
    original: Option<String>,
}

/// The clipboard text to give back after a paste: what the clipboard holds
/// now (`current`), unless it is still the text of the paste just before,
/// whose restore has not run yet. Then the user copied nothing since, and
/// what they had before that paste is the one to give back.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn original_text(pending: Option<&Restore>, current: Option<String>) -> Option<String> {
    match pending {
        Some(last) if current.as_deref() == Some(last.dictated.as_str()) => last.original.clone(),
        _ => current,
    }
}

/// Windows virtual-key codes. Here, not in the Windows module, so that the
/// choice of keys is tested on every system.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
mod vk {
    pub const ENTER: u16 = 0x0D;
    pub const CONTROL: u16 = 0x11;
    pub const V: u16 = 0x56;
    pub const LEFT_WINDOWS: u16 = 0x5B;
    pub const RIGHT_WINDOWS: u16 = 0x5C;
    pub const LEFT_SHIFT: u16 = 0xA0;
    pub const RIGHT_SHIFT: u16 = 0xA1;
    pub const LEFT_CONTROL: u16 = 0xA2;
    pub const RIGHT_CONTROL: u16 = 0xA3;
    pub const LEFT_ALT: u16 = 0xA4;
    pub const RIGHT_ALT: u16 = 0xA5;
    /// Assigned to nothing: a press that only tells apps a key was pressed.
    pub const UNASSIGNED: u16 = 0xE8;
}

/// The keys that turn Ctrl+V into another shortcut while they are held.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
const IN_THE_WAY: [u16; 6] = [
    vk::LEFT_SHIFT,
    vk::RIGHT_SHIFT,
    vk::LEFT_ALT,
    vk::RIGHT_ALT,
    vk::LEFT_WINDOWS,
    vk::RIGHT_WINDOWS,
];

/// How often, and how many times, to look whether those keys are up: 200 ms
/// in all.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
const RELEASE_POLL: std::time::Duration = std::time::Duration::from_millis(10);
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
const RELEASE_POLLS: usize = 20;

/// Gives the user a moment to let go of the shortcut that ended the
/// dictation: a short phrase is transcribed before they do.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn wait_for_release(mut held: impl FnMut() -> bool, mut pause: impl FnMut()) {
    for _ in 0..RELEASE_POLLS {
        if !held() {
            return;
        }
        pause();
    }
}

/// The keys to press (`true`) and to let go of (`false`), in one go, for a
/// Ctrl+V while the user holds some keys: a push-to-talk shortcut held for the
/// next phrase, say. Shift and Alt are lifted and put back. Left up, the rest
/// of the held shortcut would be typed into the app, over and over.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn paste_keys(held: impl Fn(u16) -> bool) -> Result<Vec<(u16, bool)>, String> {
    if held(vk::LEFT_WINDOWS) || held(vk::RIGHT_WINDOWS) || held(vk::RIGHT_ALT) {
        // Lifting a Windows key could open the Start menu. On many keyboards
        // the right Alt is AltGr, which comes with a Ctrl of its own.
        return Err("Alt or the Windows key is held down".to_owned());
    }
    let control = held(vk::LEFT_CONTROL) || held(vk::RIGHT_CONTROL);
    let lifted: Vec<u16> = [vk::LEFT_SHIFT, vk::RIGHT_SHIFT, vk::LEFT_ALT]
        .into_iter()
        .filter(|key| held(*key))
        .collect();
    let mut keys = Vec::new();
    // Before Alt goes up: Alt alone would open the app's menu.
    if !control {
        keys.push((vk::CONTROL, true));
    }
    keys.extend(lifted.iter().map(|key| (*key, false)));
    keys.extend([(vk::V, true), (vk::V, false)]);
    keys.extend(lifted.iter().map(|key| (*key, true)));
    if lifted.contains(&vk::LEFT_ALT) {
        // The same, for when the user lets go of it.
        keys.extend([(vk::UNASSIGNED, true), (vk::UNASSIGNED, false)]);
    }
    if !control {
        keys.push((vk::CONTROL, false));
    }
    Ok(keys)
}

/// The same for an Enter: with Shift held it would be a new line in a chat,
/// with Ctrl or Alt something else again.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn enter_keys(held: impl Fn(u16) -> bool) -> Result<Vec<(u16, bool)>, String> {
    if held(vk::LEFT_WINDOWS) || held(vk::RIGHT_WINDOWS) || held(vk::RIGHT_ALT) {
        return Err("Alt or the Windows key is held down".to_owned());
    }
    let lifted: Vec<u16> = [
        vk::LEFT_SHIFT,
        vk::RIGHT_SHIFT,
        vk::LEFT_CONTROL,
        vk::RIGHT_CONTROL,
        vk::LEFT_ALT,
    ]
    .into_iter()
    .filter(|key| held(*key))
    .collect();
    let apart = [(vk::UNASSIGNED, true), (vk::UNASSIGNED, false)];
    let alt = lifted.contains(&vk::LEFT_ALT);
    let mut keys = Vec::new();
    // Alt that goes up with nothing pressed since would open the app's menu.
    if alt {
        keys.extend(apart);
    }
    keys.extend(lifted.iter().map(|key| (*key, false)));
    keys.extend([(vk::ENTER, true), (vk::ENTER, false)]);
    keys.extend(lifted.iter().map(|key| (*key, true)));
    if alt {
        keys.extend(apart);
    }
    Ok(keys)
}

/// What an app gets to take a paste in before the Enter that sends it.
#[cfg_attr(target_os = "macos", allow(dead_code))]
const ENTER_AFTER: std::time::Duration = std::time::Duration::from_millis(120);

/// The window classes of terminals on Windows.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
const TERMINALS: [&str; 10] = [
    "CASCADIA_HOSTING_WINDOW_CLASS",
    "ConsoleWindowClass",
    "PseudoConsoleWindow",
    "VirtualConsoleClass",
    "mintty",
    "PuTTY",
    "KiTTY",
    "Window Class", // Alacritty
    "org.wezfurlong.wezterm",
    "TMobaXtermForm",
];

#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn is_terminal(class: &str) -> bool {
    TERMINALS
        .iter()
        .any(|terminal| terminal.eq_ignore_ascii_case(class))
}

/// The text for the app in front. A terminal can take a line break at the end
/// as the order to run what stands before it, which nobody asked for: that is
/// what "press enter" is for.
#[cfg_attr(
    not(any(target_os = "linux", target_os = "macos", target_os = "windows")),
    allow(dead_code)
)]
fn text_for(text: &str, terminal: bool) -> &str {
    if terminal {
        text.trim_end_matches(['\r', '\n'])
    } else {
        text
    }
}

/// Only a line break was said, and it may be a terminal in front.
#[cfg_attr(
    not(any(target_os = "linux", target_os = "macos", target_os = "windows")),
    allow(dead_code)
)]
fn nothing_left() -> Outcome {
    Outcome::Failed("a line break could run a command here".to_owned())
}

fn insert_blocking(text: &str, press_enter: bool) -> InsertionResult {
    // Spaces and line breaks around the text are the caller's to choose,
    // except before a terminal.
    if text.is_empty() && !press_enter {
        return InsertionResult {
            ok: false,
            method: "clipboard-fallback".to_owned(),
            status: "Nothing to insert yet.".to_owned(),
        };
    }
    result_for(platform::insert(text, press_enter))
}

#[cfg(target_os = "windows")]
mod platform {
    use super::{Outcome, Restore};
    use arboard::{Clipboard, SetExtWindows};
    use std::sync::{Mutex, MutexGuard, PoisonError};
    use std::time::Duration;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, MapVirtualKeyW, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT,
        KEYEVENTF_KEYUP, MAPVK_VK_TO_VSC,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetClassNameW, GetForegroundWindow};

    /// Slow Electron and Office apps read the clipboard a little after the
    /// keystroke arrives; restoring sooner could paste the old clipboard.
    const RESTORE_AFTER: Duration = Duration::from_millis(750);

    struct Pastes {
        turn: u64,
        pending: Option<Restore>,
    }

    /// One paste at a time, and the restore the last one still owes.
    static PASTES: Mutex<Pastes> = Mutex::new(Pastes {
        turn: 0,
        pending: None,
    });

    fn lock_pastes() -> MutexGuard<'static, Pastes> {
        PASTES.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn is_down(key: u16) -> bool {
        // SAFETY: takes a key code and only reads the state of the keyboard.
        (unsafe { GetAsyncKeyState(key.into()) }) < 0
    }

    fn keyboard_input((key, down): (u16, bool)) -> INPUT {
        // SAFETY: takes a key code and returns its scan code, or 0.
        let scan = unsafe { MapVirtualKeyW(key.into(), MAPVK_VK_TO_VSC) };
        INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    // A virtual key does not depend on the layout: this is
                    // also Ctrl+V on AZERTY and Cyrillic keyboards.
                    wVk: key,
                    wScan: scan as u16,
                    dwFlags: if down { 0 } else { KEYEVENTF_KEYUP },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        }
    }

    fn send(keys: Vec<(u16, bool)>) -> Result<(), String> {
        let inputs: Vec<INPUT> = keys.into_iter().map(keyboard_input).collect();
        // One call, so that nothing the user types comes in between.
        // SAFETY: the pointer and the length are those of a live slice, and
        // the size is that of its elements.
        let sent = unsafe {
            SendInput(
                inputs.len() as u32,
                inputs.as_ptr(),
                std::mem::size_of::<INPUT>() as i32,
            )
        };
        if sent as usize == inputs.len() {
            Ok(())
        } else {
            Err("the app in front does not accept keys from Sonolect".to_owned())
        }
    }

    fn wait_for_release() {
        super::wait_for_release(
            || super::IN_THE_WAY.into_iter().any(is_down),
            || std::thread::sleep(super::RELEASE_POLL),
        );
    }

    /// The window in front, to know it again.
    fn in_front() -> isize {
        // SAFETY: takes nothing and returns a handle, which is only compared.
        (unsafe { GetForegroundWindow() }) as isize
    }

    /// A window whose class cannot be read counts as one.
    fn may_be_terminal() -> bool {
        let mut class = [0u16; 128];
        let size = class.len() as i32;
        // SAFETY: the pointer and the length are those of a live array, and a
        // window that is gone makes the call return 0.
        let length = unsafe { GetClassNameW(GetForegroundWindow(), class.as_mut_ptr(), size) };
        match usize::try_from(length) {
            Ok(length @ 1..) => {
                let class = &class[..length.min(class.len())];
                super::is_terminal(&String::from_utf16_lossy(class))
            }
            _ => true,
        }
    }

    pub(super) fn insert(text: &str, press_enter: bool) -> Outcome {
        // Held keys first: the app in front from here on gets all of it.
        wait_for_release();
        let window = in_front();
        let text = super::text_for(text, may_be_terminal());
        if text.is_empty() && !press_enter {
            return super::nothing_left();
        }
        if !text.is_empty() {
            let outcome = paste(text);
            if !press_enter || outcome != Outcome::Pasted {
                return outcome;
            }
            std::thread::sleep(super::ENTER_AFTER);
        }
        wait_for_release();
        let enter = if in_front() == window {
            super::enter_keys(is_down).and_then(send)
        } else {
            // An Enter in another window could confirm anything.
            Err("another window came to the front".to_owned())
        };
        match enter {
            Err(error) if text.is_empty() => Outcome::Failed(error),
            // The text is in: only its Enter is left to the user.
            _ => Outcome::Pasted,
        }
    }

    fn paste(text: &str) -> Outcome {
        // Before the clipboard is touched: a copy made meanwhile is the
        // user's, and must neither be lost nor pasted.
        wait_for_release();
        let mut pastes = lock_pastes();
        let mut clipboard = match Clipboard::new() {
            Ok(clipboard) => clipboard,
            Err(error) => return Outcome::Failed(format!("clipboard unavailable: {error}")),
        };
        // Two dictations in quick succession give back what the user had
        // before the first, not the first dictation.
        let original = super::original_text(pastes.pending.as_ref(), clipboard.get_text().ok());
        if let Err(error) = clipboard
            .set()
            .exclude_from_history()
            .exclude_from_cloud()
            .text(text.to_owned())
        {
            return Outcome::Failed(format!("could not write the clipboard: {error}"));
        }
        drop(clipboard);
        // The clipboard holds this paste now: a restore the last paste still
        // owes is this one's to do.
        pastes.turn += 1;
        let turn = pastes.turn;
        pastes.pending = None;
        if let Err(error) = super::paste_keys(is_down).and_then(send) {
            // Leave the dictation on the clipboard so the user can paste it.
            return Outcome::ClipboardOnly(error);
        }
        let restore = original.is_some();
        pastes.pending = Some(Restore {
            turn,
            dictated: text.to_owned(),
            original,
        });
        drop(pastes);
        if restore {
            std::thread::spawn(move || {
                std::thread::sleep(RESTORE_AFTER);
                let mut pastes = lock_pastes();
                // A later paste took the restore over.
                if pastes.pending.as_ref().map(|pending| pending.turn) != Some(turn) {
                    return;
                }
                let Some(Restore {
                    dictated,
                    original: Some(original),
                    ..
                }) = pastes.pending.take()
                else {
                    return;
                };
                if let Ok(mut clipboard) = Clipboard::new() {
                    // Only restore if nobody copied something else meanwhile.
                    if clipboard.get_text().ok().as_deref() == Some(dictated.as_str()) {
                        let _ = clipboard.set_text(original);
                    }
                }
            });
        }
        Outcome::Pasted
    }
}

#[cfg(target_os = "macos")]
mod platform {
    use super::Outcome;
    use std::io::Read;
    use std::process::{Command, Stdio};
    use std::time::{Duration, Instant};

    const INSERT_TIMEOUT: Duration = Duration::from_secs(10);

    pub(super) fn insert(text: &str, press_enter: bool) -> Outcome {
        // What is in front is not known here: it may be a terminal.
        let text = super::text_for(text, true);
        if text.is_empty() && !press_enter {
            return super::nothing_left();
        }
        let mut command = Command::new("osascript");
        let mut line = |script: &str| {
            command.arg("-e").arg(script);
        };
        if !text.is_empty() {
            line("set the clipboard to (system attribute \"SONOLECT_INSERT_TEXT\")");
            line("tell application \"System Events\" to keystroke \"v\" using command down");
        }
        if press_enter {
            line("delay 0.12");
            line("tell application \"System Events\" to key code 36");
        }
        command
            .env("SONOLECT_INSERT_TEXT", text)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::piped());
        let mut child = match command.spawn() {
            Ok(child) => child,
            Err(error) => {
                return Outcome::Failed(format!(
                    "failed to run the macOS insertion command: {error}"
                ))
            }
        };
        let deadline = Instant::now() + INSERT_TIMEOUT;
        let status = loop {
            match child.try_wait() {
                Ok(Some(status)) => break status,
                Ok(None) if Instant::now() >= deadline => {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Outcome::Failed("macOS insertion timed out".to_owned());
                }
                Ok(None) => std::thread::sleep(Duration::from_millis(25)),
                Err(error) => {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Outcome::Failed(format!(
                        "failed while waiting for macOS insertion: {error}"
                    ));
                }
            }
        };
        if status.success() {
            Outcome::Pasted
        } else {
            let mut buf = Vec::new();
            if let Some(stderr) = child.stderr.take() {
                let _ = stderr.take(4096).read_to_end(&mut buf);
            }
            Outcome::Failed(String::from_utf8_lossy(&buf).trim().to_owned())
        }
    }
}

#[cfg(target_os = "linux")]
mod platform {
    use super::Outcome;
    use std::io::Read;
    use std::process::{Command, Stdio};
    use std::time::{Duration, Instant};

    const INSERT_TIMEOUT: Duration = Duration::from_secs(10);

    fn command_exists(program: &str) -> bool {
        Command::new(program)
            .arg("--version")
            .output()
            .map(|output| {
                output.status.success() || !output.stderr.is_empty() || !output.stdout.is_empty()
            })
            .unwrap_or(false)
    }

    // wl-copy, xclip and xsel stay in the background to serve the clipboard
    // until something else is copied, and keep the output they were given.
    // Theirs goes nowhere, so the paste does not wait for them to end.
    pub(super) const WAYLAND: &str =
        "printf %s \"$SONOLECT_INSERT_TEXT\" | wl-copy >/dev/null 2>&1 && wtype -M ctrl v -m ctrl";
    pub(super) const XCLIP: &str = "printf %s \"$SONOLECT_INSERT_TEXT\" | xclip -selection clipboard >/dev/null 2>&1 && xdotool key --clearmodifiers ctrl+v";
    pub(super) const XSEL: &str = "printf %s \"$SONOLECT_INSERT_TEXT\" | xsel --clipboard --input >/dev/null 2>&1 && xdotool key --clearmodifiers ctrl+v";

    /// Whether the session has this kind of display.
    fn session(variable: &str) -> bool {
        std::env::var_os(variable).is_some_and(|value| !value.is_empty())
    }

    const WAYLAND_ENTER: &str = "wtype -k Return";
    const X11_ENTER: &str = "xdotool key --clearmodifiers Return";

    pub(super) fn insert(text: &str, press_enter: bool) -> Outcome {
        // What is in front is not known here: it may be a terminal.
        let text = super::text_for(text, true);
        if text.is_empty() && !press_enter {
            return super::nothing_left();
        }
        let wayland = session("WAYLAND_DISPLAY");
        let x11 = session("DISPLAY");
        let (script, enter) = if wayland && command_exists("wl-copy") && command_exists("wtype") {
            (WAYLAND, WAYLAND_ENTER)
        } else if x11 && command_exists("xclip") && command_exists("xdotool") {
            (XCLIP, X11_ENTER)
        } else if x11 && command_exists("xsel") && command_exists("xdotool") {
            (XSEL, X11_ENTER)
        } else {
            return Outcome::Failed(
                "Install wl-copy+wtype or xclip/xsel+xdotool for direct Linux insertion".to_owned(),
            );
        };
        if !text.is_empty() {
            let outcome = run(paste(script, text));
            if !press_enter || outcome != Outcome::Pasted {
                return outcome;
            }
            std::thread::sleep(super::ENTER_AFTER);
        }
        match run(paste(enter, "")) {
            Outcome::Failed(error) if text.is_empty() => Outcome::Failed(error),
            // The text is in: only its Enter is left to the user.
            _ => Outcome::Pasted,
        }
    }

    /// The text travels in an environment variable, never in the script.
    pub(super) fn paste(script: &str, text: &str) -> Command {
        let mut command = Command::new("sh");
        command
            .arg("-c")
            .arg(script)
            .env("SONOLECT_INSERT_TEXT", text);
        command
    }

    pub(super) fn run(mut command: Command) -> Outcome {
        let mut child = match command
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
        {
            Ok(child) => child,
            Err(error) => {
                return Outcome::Failed(format!(
                    "failed to run the Linux insertion command: {error}"
                ))
            }
        };
        let deadline = Instant::now() + INSERT_TIMEOUT;
        let status = loop {
            match child.try_wait() {
                Ok(Some(status)) => break status,
                Ok(None) if Instant::now() >= deadline => {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Outcome::Failed("the Linux insertion command timed out".to_owned());
                }
                Ok(None) => std::thread::sleep(Duration::from_millis(25)),
                Err(error) => {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Outcome::Failed(format!(
                        "failed while waiting for the Linux insertion command: {error}"
                    ));
                }
            }
        };
        if status.success() {
            Outcome::Pasted
        } else {
            let mut buf = Vec::new();
            if let Some(stderr) = child.stderr.take() {
                let _ = stderr.take(4096).read_to_end(&mut buf);
            }
            let error = String::from_utf8_lossy(&buf).trim().to_owned();
            Outcome::Failed(if error.is_empty() {
                "the clipboard could not be written".to_owned()
            } else {
                error
            })
        }
    }
}

#[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
mod platform {
    use super::Outcome;

    pub(super) fn insert(_text: &str, _press_enter: bool) -> Outcome {
        Outcome::Failed("direct insertion is unsupported on this operating system".to_owned())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reports_empty_native_insertion_as_clipboard_fallback() {
        let result = insert_blocking("", false);

        assert!(!result.ok);
        assert_eq!(result.method, "clipboard-fallback");
        assert_eq!(result.status, "Nothing to insert yet.");
    }

    #[test]
    fn a_paste_waits_a_moment_for_the_shortcut_to_be_let_go() {
        // Nothing held: the paste goes out at once.
        wait_for_release(|| false, || panic!("no need to wait"));
        // Let go after a moment: it goes out then.
        let (mut looks, mut pauses) = (0, 0);
        wait_for_release(
            || {
                looks += 1;
                looks <= 4
            },
            || pauses += 1,
        );
        assert_eq!((looks, pauses), (5, 4));
        // Never let go: it stops waiting.
        pauses = 0;
        wait_for_release(|| true, || pauses += 1);
        assert_eq!(pauses, RELEASE_POLLS);
    }

    #[test]
    fn a_paste_is_ctrl_v_whatever_is_held_and_puts_the_keys_back() {
        let keys = |held: &[u16]| paste_keys(|key| held.contains(&key));
        let (press, lift) = (true, false);
        assert_eq!(
            keys(&[]).unwrap(),
            [
                (vk::CONTROL, press),
                (vk::V, press),
                (vk::V, lift),
                (vk::CONTROL, lift),
            ]
        );
        // Ctrl+Shift+something: the user's own Ctrl is used and left alone.
        assert_eq!(
            keys(&[vk::LEFT_CONTROL, vk::RIGHT_SHIFT]).unwrap(),
            [
                (vk::RIGHT_SHIFT, lift),
                (vk::V, press),
                (vk::V, lift),
                (vk::RIGHT_SHIFT, press),
            ]
        );
        // Alt is never up without another key pressed since it went down.
        assert_eq!(
            keys(&[vk::LEFT_ALT]).unwrap(),
            [
                (vk::CONTROL, press),
                (vk::LEFT_ALT, lift),
                (vk::V, press),
                (vk::V, lift),
                (vk::LEFT_ALT, press),
                (vk::UNASSIGNED, press),
                (vk::UNASSIGNED, lift),
                (vk::CONTROL, lift),
            ]
        );
        for key in [vk::LEFT_WINDOWS, vk::RIGHT_WINDOWS, vk::RIGHT_ALT] {
            assert!(keys(&[key]).is_err());
        }
    }

    #[test]
    fn a_line_break_at_the_end_runs_nothing_in_a_terminal() {
        assert!(is_terminal("CASCADIA_HOSTING_WINDOW_CLASS"));
        assert!(is_terminal("consolewindowclass"));
        assert!(!is_terminal("Chrome_WidgetWin_1"));
        assert!(!is_terminal(""));
        assert_eq!(text_for("git status\r\n\n", true), "git status");
        assert_eq!(text_for("one\ntwo\n", true), "one\ntwo");
        assert_eq!(text_for("\n", true), "");
        assert_eq!(text_for("Hello,\n", false), "Hello,\n");
    }

    #[test]
    fn an_enter_is_a_plain_enter_whatever_is_held() {
        let keys = |held: &[u16]| enter_keys(|key| held.contains(&key));
        let (press, lift) = (true, false);
        assert_eq!(keys(&[]).unwrap(), [(vk::ENTER, press), (vk::ENTER, lift)]);
        assert_eq!(
            keys(&[vk::LEFT_CONTROL, vk::LEFT_SHIFT]).unwrap(),
            [
                (vk::LEFT_SHIFT, lift),
                (vk::LEFT_CONTROL, lift),
                (vk::ENTER, press),
                (vk::ENTER, lift),
                (vk::LEFT_SHIFT, press),
                (vk::LEFT_CONTROL, press),
            ]
        );
        // Alt is never up without another key pressed since it went down.
        assert_eq!(
            keys(&[vk::LEFT_ALT]).unwrap(),
            [
                (vk::UNASSIGNED, press),
                (vk::UNASSIGNED, lift),
                (vk::LEFT_ALT, lift),
                (vk::ENTER, press),
                (vk::ENTER, lift),
                (vk::LEFT_ALT, press),
                (vk::UNASSIGNED, press),
                (vk::UNASSIGNED, lift),
            ]
        );
        for key in [vk::LEFT_WINDOWS, vk::RIGHT_WINDOWS, vk::RIGHT_ALT] {
            assert!(keys(&[key]).is_err());
        }
    }

    #[test]
    fn a_failed_keystroke_keeps_the_text_on_the_clipboard() {
        let result = result_for(Outcome::ClipboardOnly("blocked".to_owned()));
        assert!(!result.ok);
        assert_eq!(result.method, "clipboard-only");
        assert!(result.status.contains("Ctrl+V"));

        let pasted = result_for(Outcome::Pasted);
        assert!(pasted.ok);
        assert_eq!(pasted.method, "native-insert");

        let failed = result_for(Outcome::Failed("no clipboard".to_owned()));
        assert!(!failed.ok);
        assert_eq!(failed.method, "clipboard-fallback");
    }

    #[test]
    fn quick_dictations_give_back_what_the_user_had_before_the_first() {
        let restore = |dictated: &str, original: Option<&str>| Restore {
            turn: 1,
            dictated: dictated.into(),
            original: original.map(str::to_owned),
        };
        let first = restore("first dictation", Some("copied by the user"));
        // The first restore has not run: the clipboard still holds it.
        assert_eq!(
            original_text(Some(&first), Some("first dictation".into())).as_deref(),
            Some("copied by the user")
        );
        // It held no text (an image, say): there is none to give back.
        assert_eq!(
            original_text(
                Some(&restore("first dictation", None)),
                Some("first dictation".into())
            ),
            None
        );
        // The user copied something since, or nothing is owed.
        assert_eq!(
            original_text(Some(&first), Some("copied since".into())).as_deref(),
            Some("copied since")
        );
        assert_eq!(original_text(Some(&first), None), None);
        assert_eq!(
            original_text(None, Some("copied".into())).as_deref(),
            Some("copied")
        );
    }

    /// A folder of stand-ins for the Linux clipboard and keyboard tools. The
    /// clipboard one stays in the background with its output, as xclip does.
    #[cfg(target_os = "linux")]
    fn stand_ins(clipboard: &str) -> tempfile::TempDir {
        use std::os::unix::fs::PermissionsExt;
        let folder = tempfile::tempdir().unwrap();
        for (name, script) in [
            ("xclip", clipboard),
            ("xdotool", "echo \"$@\" > \"$STAND_INS/keys\""),
        ] {
            let path = folder.path().join(name);
            std::fs::write(&path, format!("#!/bin/sh\n{script}\n")).unwrap();
            std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).unwrap();
        }
        folder
    }

    #[cfg(target_os = "linux")]
    fn paste_with(folder: &std::path::Path, text: &str) -> Outcome {
        let path = std::env::var_os("PATH").unwrap_or_default();
        let mut paths = vec![folder.to_path_buf()];
        paths.extend(std::env::split_paths(&path));
        let mut command = platform::paste(platform::XCLIP, text);
        command
            .env("PATH", std::env::join_paths(paths).unwrap())
            .env("STAND_INS", folder);
        platform::run(command)
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn a_linux_paste_does_not_wait_for_the_clipboard_to_be_taken() {
        let folder = stand_ins("cat > \"$STAND_INS/clipboard\"\nsleep 15 &");
        let started = std::time::Instant::now();
        assert_eq!(paste_with(folder.path(), "hello there"), Outcome::Pasted);
        assert!(
            started.elapsed() < std::time::Duration::from_secs(5),
            "{:?}",
            started.elapsed()
        );
        let read = |name: &str| std::fs::read_to_string(folder.path().join(name)).unwrap();
        assert_eq!(read("clipboard"), "hello there");
        assert_eq!(read("keys"), "key --clearmodifiers ctrl+v\n");
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn a_linux_clipboard_that_cannot_be_written_is_reported() {
        let folder = stand_ins("echo \"Error: Can't open display\" >&2\nexit 1");
        assert_eq!(
            paste_with(folder.path(), "hello"),
            Outcome::Failed("the clipboard could not be written".to_owned())
        );
        assert!(!folder.path().join("keys").exists());
    }
}
