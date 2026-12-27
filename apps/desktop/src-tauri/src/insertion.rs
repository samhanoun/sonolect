//! Paste dictated text into the app the user is writing in.
//!
//! On Windows this is done in-process: the text is offered on the clipboard
//! (kept out of clipboard history and the cloud clipboard), the keys that
//! paste in this app are injected with `SendInput`, and the user's own
//! clipboard comes back once the app has read the text. What stands in the way
//! (a window with administrator rights, no text field, another window in
//! front) is told, and the text stays on the clipboard then.
use crate::diagnostics::line;
use crate::target::{App, Enter, Kind, Method, Plan, Rule};
use serde::{Deserialize, Serialize};
use std::time::{Duration, Instant};

/// Why a text is only on the clipboard, or nowhere.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub enum Reason {
    /// The user wants it there.
    CopyOnly,
    /// The window has administrator rights, Sonolect does not.
    Elevated,
    /// The desktop is in front.
    NoField,
    /// The keys went out, and nothing read the text.
    NotTaken,
    /// The window the dictation was for is closed.
    TargetGone,
    /// That window could not be brought back to the front.
    TargetRefused,
    /// Another window came to the front at the last moment.
    Switched,
    KeysRefused,
    /// Only a line break was said, and it could run a command here.
    LineBreak,
    /// Something else was copied before the app read the text.
    Replaced,
    /// The user has not allowed macOS to let Sonolect press keys.
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    NotAllowed,
}

impl Reason {
    fn sentence(self) -> &'static str {
        match self {
            Self::CopyOnly => "pasting is switched off",
            Self::Elevated => "the window has administrator rights",
            Self::NoField => "no text field is in front",
            Self::NotTaken => "the app in front did not take the text",
            Self::TargetGone => "the window you dictated into is closed",
            Self::TargetRefused => "the window you dictated into stayed in the background",
            Self::Switched => "another window came to the front",
            Self::KeysRefused => "the app in front does not accept keys from Sonolect",
            Self::LineBreak => "a line break could run a command here",
            Self::Replaced => "something else was copied meanwhile",
            Self::NotAllowed => "macOS does not let Sonolect press keys yet",
        }
    }
}

/// What became of a cursor that belongs somewhere inside the text.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub enum CursorOutcome {
    Moved,
    /// It stays after the text: here it cannot be moved for sure.
    AtTheEnd,
}

/// What became of the Enter after the text.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub enum EnterOutcome {
    Pressed,
    /// The rule for the app asks for it, but this is a terminal.
    HeldBack,
    /// It could not be pressed: that is left to the user.
    Missed,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InsertionResult {
    pub ok: bool,
    /// `native-insert`: pasted. `clipboard-only`: the text is on the clipboard,
    /// so the user can press Ctrl+V. `clipboard-fallback`: nothing was done;
    /// the web layer should copy it.
    pub method: String,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<Reason>,
    /// The app the text went into, or did not.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub app: Option<App>,
    /// Line breaks became spaces, so that they run nothing in a terminal.
    pub lines_joined: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub enter: Option<EnterOutcome>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cursor: Option<CursorOutcome>,
}

/// How the user wants a dictation to go into apps.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase", default)]
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub struct PasteOptions {
    /// The window to paste into, as `dictation_target_remember` named it.
    /// Without one, the window in front.
    target: Option<u32>,
    /// Only if the user is still in that window. For a text over a selection:
    /// it can take a while, and nobody waits for it in another app.
    only_in_front: bool,
    auto_paste: bool,
    /// Whether the dictation stays on the clipboard after the paste.
    keep_on_clipboard: bool,
    /// How many characters before the end of the text the cursor belongs.
    cursor_back: usize,
    rules: Vec<Rule>,
}

impl Default for PasteOptions {
    fn default() -> Self {
        Self {
            target: None,
            only_in_front: false,
            auto_paste: true,
            keep_on_clipboard: false,
            cursor_back: 0,
            rules: Vec::new(),
        }
    }
}

/// What a platform implementation managed to do.
#[derive(Debug, PartialEq)]
enum Outcome {
    Pasted,
    ClipboardOnly,
    Failed(String),
}

/// The outcome, and what else there is to tell about it.
#[derive(Debug, PartialEq)]
struct Report {
    outcome: Outcome,
    reason: Option<Reason>,
    app: Option<App>,
    lines_joined: bool,
    enter: Option<EnterOutcome>,
    cursor: Option<CursorOutcome>,
}

impl From<Outcome> for Report {
    fn from(outcome: Outcome) -> Self {
        Self {
            outcome,
            reason: None,
            app: None,
            lines_joined: false,
            enter: None,
            cursor: None,
        }
    }
}

impl Report {
    /// The text is on the clipboard, and `reason` says why it stops there.
    fn on_the_clipboard(reason: Reason) -> Self {
        Self {
            reason: Some(reason),
            ..Outcome::ClipboardOnly.into()
        }
    }

    /// Nothing was done, and there is nothing to copy.
    fn nothing(reason: Reason) -> Self {
        Self {
            reason: Some(reason),
            ..Outcome::Failed(reason.sentence().to_owned()).into()
        }
    }
}

fn result_for(report: Report) -> InsertionResult {
    let why = report.reason.map_or("unknown error", Reason::sentence);
    let (ok, method, status) = match report.outcome {
        Outcome::Pasted => (
            true,
            "native-insert",
            "Inserted polished dictation into the active app.".to_owned(),
        ),
        Outcome::ClipboardOnly if report.reason == Some(Reason::CopyOnly) => (
            false,
            "clipboard-only",
            "Copied to the clipboard. Press Ctrl+V to paste it.".to_owned(),
        ),
        Outcome::ClipboardOnly => (
            false,
            "clipboard-only",
            format!("Copied to the clipboard, but pasting failed ({why}). Press Ctrl+V."),
        ),
        Outcome::Failed(error) => (
            false,
            "clipboard-fallback",
            format!("Native insertion unavailable: {error}"),
        ),
    };
    InsertionResult {
        ok,
        method: method.to_owned(),
        status,
        reason: report.reason,
        app: report.app,
        lines_joined: report.lines_joined,
        enter: report.enter,
        cursor: report.cursor,
    }
}

/// Pastes `text`, then presses Enter when `press_enter`, or the user's rule for
/// the app, says so. Runs off the main thread so a slow target app can never
/// freeze the UI.
#[tauri::command]
pub async fn insert_text_into_active_app(
    text: String,
    press_enter: Option<bool>,
    options: Option<PasteOptions>,
) -> InsertionResult {
    let press_enter = press_enter.unwrap_or(false);
    let options = options.unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || {
        let started = Instant::now();
        let result = insert_blocking(&text, press_enter, &options);
        note(&result, started.elapsed());
        result
    })
    .await
    .unwrap_or_else(|_| result_for(Outcome::Failed("insertion was interrupted".to_owned()).into()))
}

/// How it went, without the text or the app.
fn note(result: &InsertionResult, took: Duration) {
    let what = if result.ok { "pasted" } else { "not pasted" };
    let done = line(what).ms("ms", took);
    match result.reason {
        Some(reason) => done.word("why", reason.sentence()),
        None => done,
    }
    .write();
}

/// Copies `text`. On Windows it stays out of clipboard history.
#[tauri::command]
pub async fn copy_text(text: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || platform::copy(&text))
        .await
        .unwrap_or_else(|_| Err("The text could not be copied.".to_owned()))
}

/// The text the user has copied, for a snippet that asks for it. Nothing for
/// what is no text, for a longer one, and for what the app that copied it wants
/// to keep out of other hands, as password managers do.
#[tauri::command]
pub async fn clipboard_text() -> Option<String> {
    #[cfg(target_os = "windows")]
    let text = tauri::async_runtime::spawn_blocking(|| {
        let _turn = one_at_a_time();
        crate::clipboard_win::text()
    })
    .await
    .unwrap_or_default();
    #[cfg(not(target_os = "windows"))]
    let text = None;
    text
}

/// Before Sonolect ends: gives back a clipboard that is still owed.
pub fn before_exit() {
    #[cfg(target_os = "windows")]
    crate::clipboard_win::before_exit();
    #[cfg(any(target_os = "macos", target_os = "linux"))]
    platform::before_exit();
}

/// Windows virtual-key codes. Here, not in the Windows module, so that the
/// choice of keys is tested on every system.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
mod vk {
    pub const ENTER: u16 = 0x0D;
    pub const SHIFT: u16 = 0x10;
    pub const CONTROL: u16 = 0x11;
    pub const LEFT: u16 = 0x25;
    pub const INSERT: u16 = 0x2D;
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

/// The keys that turn a paste into another shortcut while they are held.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
const IN_THE_WAY: [u16; 8] = [
    vk::LEFT_SHIFT,
    vk::RIGHT_SHIFT,
    vk::LEFT_CONTROL,
    vk::RIGHT_CONTROL,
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

/// One thing for the keyboard queue: pressed (`true`) or let go of.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Stroke {
    Key(u16, bool),
    /// A UTF-16 unit, whatever the keyboard layout.
    Unit(u16, bool),
}

#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn tap(key: u16) -> [Stroke; 2] {
    [Stroke::Key(key, true), Stroke::Key(key, false)]
}

/// Surrounds `strokes` with what lets them arrive as they are while the user
/// holds some keys: the shortcut held for the next phrase, say. `wanted` are
/// the Ctrl and Shift the strokes need. Other held keys are lifted
/// and put back. Left up, the rest of the held shortcut would be typed into
/// the app, over and over.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn around(wanted: &[u16], strokes: &[Stroke], held: impl Fn(u16) -> bool) -> Vec<Stroke> {
    // On many keyboards the right Alt is AltGr, which comes with a left Ctrl
    // that goes up with it: that Ctrl cannot be counted on.
    let of_altgr = |key: u16| key == vk::LEFT_CONTROL && held(vk::RIGHT_ALT);
    let sides = [
        (vk::CONTROL, [vk::LEFT_CONTROL, vk::RIGHT_CONTROL]),
        (vk::SHIFT, [vk::LEFT_SHIFT, vk::RIGHT_SHIFT]),
    ];
    let (mut pressed, mut lifted) = (Vec::new(), Vec::new());
    for (key, sides) in sides {
        let mut down = sides.into_iter().filter(|side| held(*side));
        if !wanted.contains(&key) {
            lifted.extend(down);
        } else if down.all(of_altgr) {
            // Otherwise the user's own is used, and left alone.
            pressed.push(key);
        }
    }
    lifted.extend(
        [
            vk::LEFT_ALT,
            vk::RIGHT_ALT,
            vk::LEFT_WINDOWS,
            vk::RIGHT_WINDOWS,
        ]
        .into_iter()
        .filter(|key| held(*key)),
    );
    // Alt or Windows that goes up with nothing pressed since would open the
    // menu of the app or the Start menu, and Ctrl or Alt with Shift can change
    // the keyboard layout. A key without a meaning in between prevents it.
    let apart = |keys: &mut Vec<Stroke>| {
        if !lifted.is_empty() {
            keys.extend(tap(vk::UNASSIGNED));
        }
    };
    let mut keys = Vec::new();
    apart(&mut keys);
    keys.extend(lifted.iter().map(|key| Stroke::Key(*key, false)));
    keys.extend(pressed.iter().map(|key| Stroke::Key(*key, true)));
    keys.extend(strokes);
    keys.extend(pressed.iter().rev().map(|key| Stroke::Key(*key, false)));
    keys.extend(lifted.iter().map(|key| Stroke::Key(*key, true)));
    apart(&mut keys);
    keys
}

#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn paste_keys(method: Method, held: impl Fn(u16) -> bool) -> Vec<Stroke> {
    match method {
        Method::CtrlShiftV => around(&[vk::CONTROL, vk::SHIFT], &tap(vk::V), held),
        Method::ShiftInsert => around(&[vk::SHIFT], &tap(vk::INSERT), held),
        Method::CtrlV | Method::Type | Method::Copy => around(&[vk::CONTROL], &tap(vk::V), held),
    }
}

/// The way to paste whose keys reach the app. Keys that a program reserved as a
/// shortcut for the whole system never do, and the shortcut can be Sonolect's
/// own: Ctrl+Shift+V would start the next recording in place of a paste into a
/// terminal. `None` when nothing else may paste this text there.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn free_method(
    method: Method,
    instead: Option<Method>,
    is_reserved: impl Fn(Method) -> bool,
) -> Option<Method> {
    std::iter::once(method)
        .chain(instead)
        .find(|way| !is_reserved(*way))
}

/// Ctrl+Insert copies wherever Ctrl+C does. In a terminal it does not stop the
/// program that runs, and an app with nothing selected does not beep at it.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn copy_keys(held: impl Fn(u16) -> bool) -> Vec<Stroke> {
    around(&[vk::CONTROL], &tap(vk::INSERT), held)
}

/// A plain Enter, or Ctrl+Enter, whatever is held: with Shift it would be a
/// new line in a chat.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn enter_keys(enter: Enter, held: impl Fn(u16) -> bool) -> Vec<Stroke> {
    match enter {
        Enter::Enter => around(&[], &tap(vk::ENTER), held),
        Enter::CtrlEnter => around(&[vk::CONTROL], &tap(vk::ENTER), held),
    }
}

/// Further back than this, the cursor stays at the end: a slow app would still
/// be moving it while the user types.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
const FURTHEST_BACK: usize = 200;

/// Whether the Left key takes the cursor exactly `back` characters into the
/// text. Not in a terminal, or in another computer that may still be pasting.
/// An editor can indent the lines it is given, so not over a line break there.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn cursor_can_go(kind: Kind, plan: &Plan<'_>, text: &str, back: usize) -> bool {
    let over: String = text.chars().rev().take(back).collect();
    back <= FURTHEST_BACK
        && plan.enter.is_none()
        && plan.text == text
        && match kind {
            Kind::App => true,
            Kind::Editor => !over.contains(['\n', '\r']),
            Kind::Terminal | Kind::Remote | Kind::Shell => false,
        }
}

#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn back_keys(back: usize, held: impl Fn(u16) -> bool) -> Vec<Stroke> {
    around(&[], &tap(vk::LEFT).repeat(back), held)
}

/// How many characters are typed in one go, between two looks at the window.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
const TYPED_AT_ONCE: usize = 50;

/// The strokes that type `text`, in groups. A line break is Shift+Enter: in a
/// chat a plain Enter would send the half of it.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn typing(text: &str) -> Vec<Vec<Stroke>> {
    let letters: Vec<char> = text.replace("\r\n", "\n").chars().collect();
    letters
        .chunks(TYPED_AT_ONCE)
        .map(|letters| {
            let mut strokes = Vec::new();
            for letter in letters {
                if matches!(letter, '\n' | '\r') {
                    strokes.push(Stroke::Key(vk::SHIFT, true));
                    strokes.extend(tap(vk::ENTER));
                    strokes.push(Stroke::Key(vk::SHIFT, false));
                } else {
                    // Both halves of an emoji go down before they go up.
                    let units = letter.encode_utf16(&mut [0; 2]).to_vec();
                    strokes.extend(units.iter().map(|unit| Stroke::Unit(*unit, true)));
                    strokes.extend(units.iter().map(|unit| Stroke::Unit(*unit, false)));
                }
            }
            strokes
        })
        .collect()
}

/// What an app gets to take a paste in before the Enter that sends it.
#[cfg_attr(target_os = "macos", allow(dead_code))]
const ENTER_AFTER: std::time::Duration = std::time::Duration::from_millis(120);

/// The text for an app that may be a terminal. It can take a line break at the
/// end as the order to run what stands before it, which nobody asked for: that
/// is what "press enter" is for.
#[cfg_attr(not(any(target_os = "linux", target_os = "macos")), allow(dead_code))]
fn without_last_break(text: &str) -> &str {
    text.trim_end_matches(['\r', '\n'])
}

/// Puts the parts of a text in one after the other. `put` says whether it is
/// unsure that the app has read its part, and so does the answer for all of
/// them. When one fails, it and those after it come back as one text.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn in_parts<E>(
    parts: &[&str],
    mut put: impl FnMut(&str) -> Result<bool, E>,
    mut pause: impl FnMut(bool),
) -> Result<bool, (String, E)> {
    let mut unsure = false;
    for (index, part) in parts.iter().enumerate() {
        if index > 0 {
            pause(unsure);
        }
        unsure |= put(part).map_err(|error| (parts[index..].concat(), error))?;
    }
    Ok(unsure)
}

fn insert_blocking(text: &str, press_enter: bool, options: &PasteOptions) -> InsertionResult {
    // Spaces and line breaks around the text are the caller's to choose,
    // except before a terminal.
    if text.is_empty() && !press_enter {
        return InsertionResult {
            status: "Nothing to insert yet.".to_owned(),
            ..result_for(Outcome::Failed(String::new()).into())
        };
    }
    if !options.auto_paste {
        return result_for(only_copy(text, Reason::CopyOnly));
    }
    result_for(platform::insert(text, press_enter, options))
}

/// Leaves the text on the clipboard for the user to paste.
fn only_copy(text: &str, reason: Reason) -> Report {
    if text.is_empty() {
        return Report::nothing(reason);
    }
    match platform::copy(text) {
        Ok(()) => Report::on_the_clipboard(reason),
        Err(error) => Report {
            reason: Some(reason),
            ..Outcome::Failed(error).into()
        },
    }
}

#[cfg(target_os = "windows")]
pub use platform::{one_at_a_time, press_copy};

#[cfg(target_os = "windows")]
mod platform {
    use super::{
        only_copy, CursorOutcome, EnterOutcome, Outcome, PasteOptions, Reason, Report, Stroke,
    };
    use crate::clipboard_win::{self, Taken};
    use crate::target::{self, Enter, Kind, Lost, Method, Plan, Window};
    use std::sync::{Mutex, MutexGuard, PoisonError};
    use std::time::Duration;
    use windows_sys::Win32::Foundation::{GetLastError, ERROR_HOTKEY_ALREADY_REGISTERED};
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, MapVirtualKeyW, RegisterHotKey, SendInput, UnregisterHotKey, INPUT,
        INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP,
        KEYEVENTF_UNICODE, MAPVK_VK_TO_VSC, MOD_CONTROL, MOD_NOREPEAT, MOD_SHIFT,
    };

    /// What an app gets between two groups of typed characters.
    const BETWEEN_GROUPS: Duration = Duration::from_millis(8);
    /// The Enter waits this much longer when it is not known whether the app
    /// has read the text.
    const UNSURE: Duration = Duration::from_millis(180);
    /// What a terminal gets to put one part of a long text in, before the
    /// clipboard holds the next.
    const BETWEEN_PARTS: Duration = Duration::from_millis(120);

    /// Pastes and copies of a selection wait for each other.
    pub fn one_at_a_time() -> MutexGuard<'static, ()> {
        static TURN: Mutex<()> = Mutex::new(());
        TURN.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn is_down(key: u16) -> bool {
        // SAFETY: takes a key code and only reads the state of the keyboard.
        (unsafe { GetAsyncKeyState(key.into()) }) < 0
    }

    /// Keys that share their scan code with another one, on the number pad or
    /// on the left. Without the mark, Insert would be the 0 of the number pad.
    fn is_extended(key: u16) -> bool {
        use super::vk;
        [
            vk::INSERT,
            vk::LEFT,
            vk::RIGHT_CONTROL,
            vk::RIGHT_ALT,
            vk::LEFT_WINDOWS,
            vk::RIGHT_WINDOWS,
        ]
        .contains(&key)
    }

    fn keyboard_input(stroke: Stroke) -> INPUT {
        let (key, scan, kind, down) = match stroke {
            // A virtual key does not depend on the layout: this is also Ctrl+V
            // on AZERTY and Cyrillic keyboards.
            Stroke::Key(key, down) => {
                // SAFETY: takes a key code and returns its scan code, or 0.
                let scan = unsafe { MapVirtualKeyW(key.into(), MAPVK_VK_TO_VSC) } as u16;
                let extended = if is_extended(key) {
                    KEYEVENTF_EXTENDEDKEY
                } else {
                    0
                };
                (key, scan, extended, down)
            }
            Stroke::Unit(unit, down) => (0, unit, KEYEVENTF_UNICODE, down),
        };
        INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: key,
                    wScan: scan,
                    dwFlags: if down { kind } else { kind | KEYEVENTF_KEYUP },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        }
    }

    fn send(strokes: Vec<Stroke>) -> Result<(), Reason> {
        let inputs: Vec<INPUT> = strokes.into_iter().map(keyboard_input).collect();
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
            Err(Reason::KeysRefused)
        }
    }

    /// Whether a program, this one or another, has these keys as a shortcut for
    /// the whole system. Windows only tells by refusing to give them twice.
    pub(super) fn is_shortcut(modifiers: u32, key: u16) -> bool {
        /// Any number that this thread uses for nothing else.
        const ASKING: i32 = 0x534E;
        // SAFETY: without a window the shortcut belongs to this thread, and it
        // is given back at once.
        unsafe {
            if RegisterHotKey(
                std::ptr::null_mut(),
                ASKING,
                modifiers | MOD_NOREPEAT,
                key.into(),
            ) == 0
            {
                return GetLastError() == ERROR_HOTKEY_ALREADY_REGISTERED;
            }
            UnregisterHotKey(std::ptr::null_mut(), ASKING);
        }
        false
    }

    fn is_reserved(method: Method) -> bool {
        use super::vk;
        match method {
            Method::CtrlV => is_shortcut(MOD_CONTROL, vk::V),
            Method::CtrlShiftV => is_shortcut(MOD_CONTROL | MOD_SHIFT, vk::V),
            Method::ShiftInsert => is_shortcut(MOD_SHIFT, vk::INSERT),
            Method::Type | Method::Copy => false,
        }
    }

    fn wait_for_release() {
        super::wait_for_release(
            || super::IN_THE_WAY.into_iter().any(is_down),
            || std::thread::sleep(super::RELEASE_POLL),
        );
    }

    /// Asks the app in front to copy its selection.
    pub fn press_copy(window: &Window) -> Result<(), String> {
        wait_for_release();
        if !window.is_in_front() {
            return Err("Another window came to the front.".to_owned());
        }
        send(super::copy_keys(is_down)).map_err(|_| "The selection could not be read.".to_owned())
    }

    pub(super) fn copy(text: &str) -> Result<(), String> {
        clipboard_win::copy(text)
    }

    pub(super) fn insert(text: &str, press_enter: bool, options: &PasteOptions) -> Report {
        let _turn = one_at_a_time();
        // Held keys first: Alt and Tab may still be changing the window.
        wait_for_release();
        let window = match target::find(options.target, !options.only_in_front) {
            Ok(window) => window,
            Err(Lost::Gone) => return only_copy(text, Reason::TargetGone),
            Err(Lost::Refused) => return only_copy(text, Reason::TargetRefused),
            Err(Lost::Left) => return only_copy(text, Reason::Switched),
        };
        let report = insert_into(&window, text, press_enter, options);
        // Asked afterwards: the name comes from the file of the program.
        Report {
            app: window.app(),
            ..report
        }
    }

    fn insert_into(
        window: &Window,
        text: &str,
        press_enter: bool,
        options: &PasteOptions,
    ) -> Report {
        let traits = window.traits();
        if traits.kind == Kind::Shell {
            return only_copy(text, Reason::NoField);
        }
        let rule = target::rule_for(&options.rules, window.exe());
        let plan = target::plan(traits, rule, text, press_enter);
        // Pasted by hand, it must not run anything either.
        let copied = |reason| Report {
            lines_joined: plan.joined,
            ..only_copy(&plan.text, reason)
        };
        if window.is_elevated() {
            return copied(Reason::Elevated);
        }
        if plan.text.is_empty() && !press_enter {
            return Report::nothing(Reason::LineBreak);
        }
        let taken = if plan.text.is_empty() {
            Ok(Taken::ByTarget)
        } else {
            match plan.method {
                Method::Copy => return copied(Reason::CopyOnly),
                Method::Type => type_text(window, &plan),
                _ => paste(window, &plan, options.keep_on_clipboard),
            }
        };
        let taken = match taken {
            Ok(taken) => taken,
            Err(report) => {
                return Report {
                    lines_joined: plan.joined,
                    ..report
                }
            }
        };
        let enter = match plan.enter {
            Some(enter) => {
                if !plan.text.is_empty() {
                    std::thread::sleep(super::ENTER_AFTER);
                }
                if taken == Taken::BySomeone {
                    std::thread::sleep(UNSURE);
                }
                match press(window, enter) {
                    Err(reason) if plan.text.is_empty() => return Report::nothing(reason),
                    Err(_) => Some(EnterOutcome::Missed),
                    Ok(()) => Some(EnterOutcome::Pressed),
                }
            }
            None => plan.enter_held_back.then_some(EnterOutcome::HeldBack),
        };
        let back = options.cursor_back;
        let cursor = (back > 0 && !text.is_empty()).then(|| {
            if super::cursor_can_go(traits.kind, &plan, text, back)
                && move_back(window, back, taken).is_ok()
            {
                CursorOutcome::Moved
            } else {
                CursorOutcome::AtTheEnd
            }
        });
        Report {
            lines_joined: plan.joined,
            enter,
            cursor,
            ..Outcome::Pasted.into()
        }
    }

    fn move_back(window: &Window, back: usize, taken: Taken) -> Result<(), Reason> {
        // The app has read the text, and still has to put it in.
        std::thread::sleep(super::ENTER_AFTER);
        if taken == Taken::BySomeone {
            std::thread::sleep(UNSURE);
        }
        wait_for_release();
        if !window.is_in_front() {
            return Err(Reason::Switched);
        }
        send(super::back_keys(back, is_down))
    }

    fn press(window: &Window, enter: Enter) -> Result<(), Reason> {
        wait_for_release();
        if !window.is_in_front() {
            // An Enter in another window could confirm anything.
            return Err(Reason::Switched);
        }
        send(super::enter_keys(enter, is_down))
    }

    fn paste(window: &Window, plan: &Plan, keep: bool) -> Result<Taken, Report> {
        let parts = plan.parts();
        let several = parts.len() > 1;
        let done = super::in_parts(
            &parts,
            |part| paste_part(window, plan, part).map(|taken| taken == Taken::BySomeone),
            |unsure| {
                std::thread::sleep(BETWEEN_PARTS);
                if unsure {
                    std::thread::sleep(UNSURE);
                }
            },
        );
        let unsure = match done {
            Ok(unsure) => unsure,
            // What is in stays there: the user pastes only the rest.
            Err((rest, report)) if several => {
                return Err(only_copy(&rest, report.reason.unwrap_or(Reason::NotTaken)))
            }
            Err((_, report)) => return Err(report),
        };
        if !keep {
            clipboard_win::give_back();
        } else if several {
            std::thread::sleep(UNSURE);
            // Whoever wants it once more wants all of it. Without this, the
            // last part stays, and the text is in the app in any case.
            let _ = clipboard_win::copy(&plan.text);
        } else {
            clipboard_win::leave();
        }
        Ok(if unsure {
            Taken::BySomeone
        } else {
            Taken::ByTarget
        })
    }

    fn paste_part(window: &Window, plan: &Plan, text: &str) -> Result<Taken, Report> {
        clipboard_win::offer(text, window.processes.clone())
            .map_err(|error| Report::from(Outcome::Failed(error)))?;
        std::thread::sleep(plan.settle);
        let pressed = match super::free_method(plan.method, plan.instead, is_reserved) {
            None => Err(Reason::NotTaken),
            Some(_) if !window.is_in_front() => Err(Reason::Switched),
            Some(method) => {
                let keys = super::paste_keys(method, is_down);
                clipboard_win::keys_go_out();
                send(keys)
            }
        };
        let taken = pressed.map(|()| clipboard_win::wait_taken(plan.patience));
        let reason = match taken {
            Ok(taken @ (Taken::ByTarget | Taken::BySomeone)) => return Ok(taken),
            Ok(Taken::Replaced) => return Err(only_copy(text, Reason::Replaced)),
            Ok(Taken::No) => Reason::NotTaken,
            Err(reason) => reason,
        };
        // Leave the dictation on the clipboard so the user can paste it.
        clipboard_win::leave();
        Err(Report::on_the_clipboard(reason))
    }

    /// Types the text, and stops as soon as it would go into another window.
    fn type_text(window: &Window, plan: &Plan) -> Result<Taken, Report> {
        for strokes in super::typing(&plan.text) {
            let typed = if window.is_in_front() {
                send(super::around(&[], &strokes, is_down))
            } else {
                Err(Reason::Switched)
            };
            typed.map_err(|reason| only_copy(&plan.text, reason))?;
            std::thread::sleep(BETWEEN_GROUPS);
        }
        Ok(Taken::ByTarget)
    }
}

#[cfg(target_os = "macos")]
mod platform {
    use super::{EnterOutcome, Outcome, PasteOptions, Reason, Report};
    use crate::clipboard_unix::{Lent, MacClipboard};
    use std::io::Read;
    use std::process::{Command, Stdio};
    use std::time::{Duration, Instant};

    const INSERT_TIMEOUT: Duration = Duration::from_secs(10);

    const COPY: &str = "set the clipboard to (system attribute \"SONOLECT_INSERT_TEXT\")";

    static LENT: Lent = Lent::new();

    pub(super) fn before_exit() {
        LENT.give_back_now(&MacClipboard);
    }

    pub(super) fn copy(text: &str) -> Result<(), String> {
        LENT.forget();
        let mut command = Command::new("osascript");
        command.arg("-e").arg(COPY);
        match run(command, text) {
            Outcome::Failed(error) => Err(error),
            _ => Ok(()),
        }
    }

    pub(super) fn insert(text: &str, press_enter: bool, options: &PasteOptions) -> Report {
        // What is in front is not known here: it may be a terminal.
        let text = super::without_last_break(text);
        if text.is_empty() && !press_enter {
            return Report::nothing(Reason::LineBreak);
        }
        let copied = (!text.is_empty() && !options.keep_on_clipboard)
            .then(|| LENT.look(&MacClipboard))
            .flatten();
        let mut command = Command::new("osascript");
        let mut line = |script: &str| {
            command.arg("-e").arg(script);
        };
        if !text.is_empty() {
            line(COPY);
            line("tell application \"System Events\" to keystroke \"v\" using command down");
        }
        if press_enter {
            line("delay 0.12");
            line("tell application \"System Events\" to key code 36");
        }
        let outcome = run(command, text);
        match (&outcome, copied) {
            (Outcome::Pasted, Some(copied)) => LENT.give_back_soon(MacClipboard, copied, text),
            // The text is copied before the first key is refused.
            (Outcome::Failed(_), _) if !text.is_empty() && !crate::accessibility::allowed() => {
                return Report::on_the_clipboard(Reason::NotAllowed);
            }
            _ => {}
        }
        Report {
            enter: press_enter.then_some(EnterOutcome::Pressed),
            ..outcome.into()
        }
    }

    /// The text travels in an environment variable, never in the script.
    fn run(mut command: Command, text: &str) -> Outcome {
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
    use super::{EnterOutcome, Outcome, PasteOptions, Reason, Report};
    use crate::clipboard_unix::{Lent, LinuxClipboard};
    use std::io::Read;
    use std::process::{Command, Stdio};
    use std::time::{Duration, Instant};

    const INSERT_TIMEOUT: Duration = Duration::from_secs(10);

    static LENT: Lent = Lent::new();

    fn clipboard(wayland: bool) -> LinuxClipboard {
        LinuxClipboard {
            wayland,
            ..Default::default()
        }
    }

    pub(super) fn before_exit() {
        LENT.give_back_now(&clipboard(pastes_on_wayland()));
    }

    fn pastes_on_wayland() -> bool {
        session("WAYLAND_DISPLAY") && command_exists("wl-copy") && command_exists("wtype")
    }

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
    const WAYLAND_COPY: &str = "printf %s \"$SONOLECT_INSERT_TEXT\" | wl-copy >/dev/null 2>&1";
    const XCLIP_COPY: &str =
        "printf %s \"$SONOLECT_INSERT_TEXT\" | xclip -selection clipboard >/dev/null 2>&1";
    const XSEL_COPY: &str =
        "printf %s \"$SONOLECT_INSERT_TEXT\" | xsel --clipboard --input >/dev/null 2>&1";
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

    pub(super) fn copy(text: &str) -> Result<(), String> {
        LENT.forget();
        let script = if session("WAYLAND_DISPLAY") && command_exists("wl-copy") {
            WAYLAND_COPY
        } else if session("DISPLAY") && command_exists("xclip") {
            XCLIP_COPY
        } else if session("DISPLAY") && command_exists("xsel") {
            XSEL_COPY
        } else {
            return Err("Install wl-copy, xclip or xsel to copy a dictation.".to_owned());
        };
        match run(paste(script, text)) {
            Outcome::Failed(error) => Err(error),
            _ => Ok(()),
        }
    }

    pub(super) fn insert(text: &str, press_enter: bool, options: &PasteOptions) -> Report {
        // What is in front is not known here: it may be a terminal.
        let text = super::without_last_break(text);
        if text.is_empty() && !press_enter {
            return Report::nothing(Reason::LineBreak);
        }
        let x11 = session("DISPLAY");
        let (script, enter) = if pastes_on_wayland() {
            (WAYLAND, WAYLAND_ENTER)
        } else if x11 && command_exists("xclip") && command_exists("xdotool") {
            (XCLIP, X11_ENTER)
        } else if x11 && command_exists("xsel") && command_exists("xdotool") {
            (XSEL, X11_ENTER)
        } else {
            return Outcome::Failed(
                "Install wl-copy+wtype or xclip/xsel+xdotool for direct Linux insertion".to_owned(),
            )
            .into();
        };
        if !text.is_empty() {
            let clipboard = clipboard(script == WAYLAND);
            // `xsel` cannot say what is copied: there, the dictation stays.
            let copied = (!options.keep_on_clipboard && script != XSEL)
                .then(|| LENT.look(&clipboard))
                .flatten();
            let outcome = run(paste(script, text));
            if let (Outcome::Pasted, Some(copied)) = (&outcome, copied) {
                LENT.give_back_soon(clipboard, copied, text);
            }
            if !press_enter || outcome != Outcome::Pasted {
                return outcome.into();
            }
            std::thread::sleep(super::ENTER_AFTER);
        }
        let enter = match run(paste(enter, "")) {
            Outcome::Failed(error) if text.is_empty() => return Outcome::Failed(error).into(),
            // The text is in: only its Enter is left to the user.
            Outcome::Failed(_) => EnterOutcome::Missed,
            _ => EnterOutcome::Pressed,
        };
        Report {
            enter: Some(enter),
            ..Outcome::Pasted.into()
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
    use super::{Outcome, PasteOptions, Report};

    pub(super) fn copy(_text: &str) -> Result<(), String> {
        Err("copying is unsupported on this operating system".to_owned())
    }

    pub(super) fn insert(_text: &str, _press_enter: bool, _options: &PasteOptions) -> Report {
        Outcome::Failed("direct insertion is unsupported on this operating system".to_owned())
            .into()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PRESS: bool = true;
    const LIFT: bool = false;

    #[test]
    fn parts_follow_each_other_until_one_is_not_taken() {
        let texts = ["one", " two", " three"];
        let mut done = Vec::new();
        let mut pauses = Vec::new();
        let all = in_parts::<()>(
            &texts,
            |part| {
                done.push(part.to_owned());
                Ok(part == " two")
            },
            |unsure| pauses.push(unsure),
        );
        assert_eq!((all, done.concat()), (Ok(true), texts.concat()));
        // A pause between two of them only, longer after one that is unsure.
        assert_eq!(pauses, [false, true]);

        let stopped = in_parts(
            &texts,
            |part| {
                if part == "one" {
                    Ok(false)
                } else {
                    Err("left")
                }
            },
            |_| (),
        );
        assert_eq!(stopped, Err((" two three".to_owned(), "left")));
        assert_eq!(
            in_parts::<()>(&["one"], |_| Ok(false), |_| panic!()),
            Ok(false)
        );
    }

    /// `(key, pressed)` pairs, as they read best in a test.
    fn keys(strokes: Vec<Stroke>) -> Vec<(u16, bool)> {
        strokes
            .into_iter()
            .map(|stroke| match stroke {
                Stroke::Key(key, down) => (key, down),
                Stroke::Unit(..) => panic!("a typed character"),
            })
            .collect()
    }

    #[test]
    fn reports_empty_native_insertion_as_clipboard_fallback() {
        let result = insert_blocking("", false, &PasteOptions::default());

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
    fn each_way_to_paste_has_its_keys() {
        let sent = |method| keys(paste_keys(method, |_| false));
        assert_eq!(
            sent(Method::CtrlV),
            [
                (vk::CONTROL, PRESS),
                (vk::V, PRESS),
                (vk::V, LIFT),
                (vk::CONTROL, LIFT),
            ]
        );
        assert_eq!(
            sent(Method::CtrlShiftV),
            [
                (vk::CONTROL, PRESS),
                (vk::SHIFT, PRESS),
                (vk::V, PRESS),
                (vk::V, LIFT),
                (vk::SHIFT, LIFT),
                (vk::CONTROL, LIFT),
            ]
        );
        assert_eq!(
            sent(Method::ShiftInsert),
            [
                (vk::SHIFT, PRESS),
                (vk::INSERT, PRESS),
                (vk::INSERT, LIFT),
                (vk::SHIFT, LIFT),
            ]
        );
    }

    #[test]
    fn keys_that_are_a_shortcut_of_the_system_paste_nothing() {
        let (first, other) = (Method::CtrlShiftV, Method::ShiftInsert);
        let free = |instead, reserved: &[Method]| {
            free_method(first, instead, |one| reserved.contains(&one))
        };
        assert_eq!(free(Some(other), &[]), Some(first));
        // Someone who holds Ctrl+Shift+V to talk dictates into a terminal.
        assert_eq!(free(Some(other), &[first]), Some(other));
        // Better no keys at all than ones that start something else.
        assert_eq!(free(Some(other), &[first, other]), None);
        assert_eq!(free(None, &[first]), None);
    }

    /// Not with the others: the tests of the clipboard take the whole process
    /// to a desktop of its own, and Windows gives no shortcuts there.
    #[cfg(target_os = "windows")]
    #[test]
    #[ignore = "needs the desktop of a user, and to run alone"]
    fn windows_tells_which_keys_are_a_shortcut() {
        use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
            RegisterHotKey, UnregisterHotKey, MOD_ALT, MOD_CONTROL, MOD_SHIFT, VK_F23,
        };
        // Keys that no keyboard has.
        let odd = MOD_CONTROL | MOD_ALT | MOD_SHIFT;
        assert!(!platform::is_shortcut(odd, VK_F23));
        // SAFETY: without a window the shortcut belongs to this thread.
        let reserved = unsafe { RegisterHotKey(std::ptr::null_mut(), 1, odd, VK_F23.into()) };
        assert_ne!(reserved, 0);
        let asked = std::thread::spawn(move || platform::is_shortcut(odd, VK_F23))
            .join()
            .unwrap();
        // SAFETY: gives back what this thread reserved above.
        unsafe { UnregisterHotKey(std::ptr::null_mut(), 1) };
        assert!(asked);
        assert!(!platform::is_shortcut(odd, VK_F23));
    }

    #[test]
    fn held_keys_do_not_change_a_paste_and_are_put_back() {
        let sent = |method, held: &[u16]| keys(paste_keys(method, |key| held.contains(&key)));
        // Ctrl+Shift+something: the user's own Ctrl is used and left alone.
        assert_eq!(
            sent(Method::CtrlV, &[vk::LEFT_CONTROL, vk::RIGHT_SHIFT]),
            [
                (vk::UNASSIGNED, PRESS),
                (vk::UNASSIGNED, LIFT),
                (vk::RIGHT_SHIFT, LIFT),
                (vk::V, PRESS),
                (vk::V, LIFT),
                (vk::RIGHT_SHIFT, PRESS),
                (vk::UNASSIGNED, PRESS),
                (vk::UNASSIGNED, LIFT),
            ]
        );
        assert_eq!(
            sent(Method::CtrlShiftV, &[vk::LEFT_CONTROL, vk::RIGHT_SHIFT]),
            [(vk::V, PRESS), (vk::V, LIFT)]
        );
        // Alt is never up without another key pressed since it went down.
        assert_eq!(
            sent(Method::ShiftInsert, &[vk::LEFT_CONTROL, vk::LEFT_ALT]),
            [
                (vk::UNASSIGNED, PRESS),
                (vk::UNASSIGNED, LIFT),
                (vk::LEFT_CONTROL, LIFT),
                (vk::LEFT_ALT, LIFT),
                (vk::SHIFT, PRESS),
                (vk::INSERT, PRESS),
                (vk::INSERT, LIFT),
                (vk::SHIFT, LIFT),
                (vk::LEFT_CONTROL, PRESS),
                (vk::LEFT_ALT, PRESS),
                (vk::UNASSIGNED, PRESS),
                (vk::UNASSIGNED, LIFT),
            ]
        );
        // Ctrl+Win held for the next phrase: no Start menu, no Win+V.
        assert_eq!(
            sent(Method::CtrlV, &[vk::LEFT_CONTROL, vk::LEFT_WINDOWS]),
            [
                (vk::UNASSIGNED, PRESS),
                (vk::UNASSIGNED, LIFT),
                (vk::LEFT_WINDOWS, LIFT),
                (vk::V, PRESS),
                (vk::V, LIFT),
                (vk::LEFT_WINDOWS, PRESS),
                (vk::UNASSIGNED, PRESS),
                (vk::UNASSIGNED, LIFT),
            ]
        );
        // AltGr takes its Ctrl along when it goes up, so one is pressed.
        assert_eq!(
            sent(Method::CtrlV, &[vk::LEFT_CONTROL, vk::RIGHT_ALT])[2..7],
            [
                (vk::RIGHT_ALT, LIFT),
                (vk::CONTROL, PRESS),
                (vk::V, PRESS),
                (vk::V, LIFT),
                (vk::CONTROL, LIFT),
            ]
        );
    }

    #[test]
    fn an_enter_is_the_one_asked_for_whatever_is_held() {
        let sent = |enter, held: &[u16]| keys(enter_keys(enter, |key| held.contains(&key)));
        let enter = [(vk::ENTER, PRESS), (vk::ENTER, LIFT)];
        assert_eq!(sent(Enter::Enter, &[]), enter);
        assert_eq!(sent(Enter::CtrlEnter, &[vk::RIGHT_CONTROL]), enter);
        assert_eq!(
            sent(Enter::CtrlEnter, &[]),
            [
                (vk::CONTROL, PRESS),
                (vk::ENTER, PRESS),
                (vk::ENTER, LIFT),
                (vk::CONTROL, LIFT),
            ]
        );
        assert_eq!(
            sent(Enter::Enter, &[vk::LEFT_CONTROL, vk::LEFT_SHIFT])[2..8],
            [
                (vk::LEFT_CONTROL, LIFT),
                (vk::LEFT_SHIFT, LIFT),
                (vk::ENTER, PRESS),
                (vk::ENTER, LIFT),
                (vk::LEFT_CONTROL, PRESS),
                (vk::LEFT_SHIFT, PRESS),
            ]
        );
    }

    #[test]
    fn the_cursor_goes_back_only_where_each_step_is_one_character() {
        use crate::target::{plan, traits};
        let goes = |exe: &str, text: &str, enter, back| {
            let traits = traits(None, Some(exe));
            cursor_can_go(traits.kind, &plan(traits, None, text, enter), text, back)
        };
        assert!(goes("notepad.exe", "Dear ,\nthank you", false, 11));
        assert!(goes("code.exe", "call()", false, 1));
        // The lines may have been indented.
        assert!(!goes("code.exe", "if () {\n}", false, 5));
        assert!(goes("code.exe", "}\ncall()", false, 1));
        for other in ["windowsterminal.exe", "mstsc.exe"] {
            assert!(!goes(other, "call()", false, 1), "{other}");
        }
        let long = "a".repeat(FURTHEST_BACK + 2);
        assert!(goes("notepad.exe", &long, false, FURTHEST_BACK));
        assert!(!goes("notepad.exe", &long, false, FURTHEST_BACK + 1));
        // The message was sent.
        assert!(!goes("notepad.exe", "call()", true, 1));
    }

    #[test]
    fn the_cursor_goes_back_without_selecting_anything() {
        assert_eq!(
            keys(back_keys(2, |_| false)),
            [
                (vk::LEFT, PRESS),
                (vk::LEFT, LIFT),
                (vk::LEFT, PRESS),
                (vk::LEFT, LIFT),
            ]
        );
        // With Shift held it would select, with Ctrl it would go by words.
        let held = [vk::LEFT_CONTROL, vk::LEFT_SHIFT];
        assert_eq!(
            keys(back_keys(1, |key| held.contains(&key)))[2..6],
            [
                (vk::LEFT_CONTROL, LIFT),
                (vk::LEFT_SHIFT, LIFT),
                (vk::LEFT, PRESS),
                (vk::LEFT, LIFT),
            ]
        );
    }

    #[test]
    fn a_selection_is_copied_without_ctrl_c() {
        assert_eq!(
            keys(copy_keys(|_| false)),
            [
                (vk::CONTROL, PRESS),
                (vk::INSERT, PRESS),
                (vk::INSERT, LIFT),
                (vk::CONTROL, LIFT),
            ]
        );
    }

    #[test]
    fn typing_keeps_every_letter_whole_and_sends_nothing() {
        let groups = typing("\u{e9}\r\n\u{1F600}");
        assert_eq!(groups.len(), 1);
        assert_eq!(
            groups[0],
            [
                Stroke::Unit(0xE9, PRESS),
                Stroke::Unit(0xE9, LIFT),
                Stroke::Key(vk::SHIFT, PRESS),
                Stroke::Key(vk::ENTER, PRESS),
                Stroke::Key(vk::ENTER, LIFT),
                Stroke::Key(vk::SHIFT, LIFT),
                Stroke::Unit(0xD83D, PRESS),
                Stroke::Unit(0xDE00, PRESS),
                Stroke::Unit(0xD83D, LIFT),
                Stroke::Unit(0xDE00, LIFT),
            ]
        );
        let long = typing(&"\u{1F600}".repeat(TYPED_AT_ONCE * 2 + 1));
        assert_eq!(long.len(), 3);
        assert!(long.iter().all(|group| group.len() % 4 == 0));
        assert!(typing("").is_empty());
    }

    #[test]
    fn a_failed_keystroke_keeps_the_text_on_the_clipboard() {
        let result = result_for(Report::on_the_clipboard(Reason::Elevated));
        assert!(!result.ok);
        assert_eq!(result.method, "clipboard-only");
        assert!(result.status.contains("Ctrl+V"));
        assert!(result.status.contains("administrator"));

        let asked_for = result_for(Report::on_the_clipboard(Reason::CopyOnly));
        assert!(!asked_for.status.contains("failed"));

        let pasted = result_for(Outcome::Pasted.into());
        assert!(pasted.ok);
        assert_eq!(pasted.method, "native-insert");

        let failed = result_for(Outcome::Failed("no clipboard".to_owned()).into());
        assert!(!failed.ok);
        assert_eq!(failed.method, "clipboard-fallback");
    }

    #[test]
    fn what_the_web_layer_sends_and_gets_keeps_its_shape() {
        let options: PasteOptions = serde_json::from_value(serde_json::json!({
            "target": 3,
            "onlyInFront": true,
            "cursorBack": 7,
            "rules": [
                { "exe": "slack.exe", "method": "ctrl-shift-v", "enter": "ctrl-enter" },
                { "exe": "notes.exe" },
            ],
        }))
        .unwrap();
        assert!(options.auto_paste && !options.keep_on_clipboard);
        assert_eq!((options.target, options.only_in_front), (Some(3), true));
        assert_eq!(options.cursor_back, 7);
        assert_eq!(options.rules[0].method, Some(Method::CtrlShiftV));
        assert_eq!(options.rules[0].enter, Some(Enter::CtrlEnter));
        assert_eq!(options.rules[1].method, None);
        let result = result_for(Report {
            enter: Some(EnterOutcome::HeldBack),
            lines_joined: true,
            cursor: Some(CursorOutcome::AtTheEnd),
            ..Report::on_the_clipboard(Reason::NotTaken)
        });
        assert_eq!(
            serde_json::to_value(&result).unwrap(),
            serde_json::json!({
                "ok": false,
                "method": "clipboard-only",
                "status": "Copied to the clipboard, but pasting failed (the app in front did not take the text). Press Ctrl+V.",
                "reason": "not-taken",
                "linesJoined": true,
                "enter": "held-back",
                "cursor": "at-the-end",
            })
        );
    }

    #[test]
    fn a_last_line_break_is_left_out_where_the_app_is_not_known() {
        assert_eq!(without_last_break("git status\r\n\n"), "git status");
        assert_eq!(without_last_break("one\ntwo\n"), "one\ntwo");
        assert_eq!(without_last_break("\n"), "");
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
