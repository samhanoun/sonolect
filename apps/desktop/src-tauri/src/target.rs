//! Which window a dictation goes into, and how that app takes text.
//!
//! The first half decides: what kind of app a window is, which keys paste
//! there, and what may not be sent to it. It is plain data in and out, so it is
//! tested on every system. The second half asks Windows about its windows.
//! macOS and Linux do not tell which window is in front, so nothing is
//! remembered there and a paste goes to the app in front, as it always did.
#![cfg_attr(not(target_os = "windows"), allow(dead_code))]
use serde::{Deserialize, Serialize};
use std::borrow::Cow;
use std::time::Duration;

/// How a text gets into an app.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Method {
    CtrlV,
    CtrlShiftV,
    ShiftInsert,
    /// Character by character, without the clipboard.
    Type,
    /// Only on the clipboard: the user pastes it.
    Copy,
}

/// The Enter that follows a paste.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Enter {
    Enter,
    CtrlEnter,
}

/// What the user chose for one app.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rule {
    /// The file name of the program, such as `slack.exe`.
    pub exe: String,
    /// `None`: what suits the app.
    #[serde(default)]
    pub method: Option<Method>,
    /// Pressed after every paste into this app.
    #[serde(default)]
    pub enter: Option<Enter>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Kind {
    App,
    /// A line break can run what stands before it.
    Terminal,
    /// A code editor. The terminal inside it looks the same from outside.
    Editor,
    /// Another computer behind a window. Its clipboard follows ours.
    Remote,
    /// The desktop or the taskbar: nothing there takes text.
    Shell,
}

/// An app as the settings and the bubble show it.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct App {
    pub exe: String,
    pub name: String,
    pub kind: Kind,
    /// The title of its window, which tells one website from another. Used at
    /// once for the style of the text, never saved or shown.
    pub title: String,
}

/// The window a dictation was started for.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Remembered {
    pub id: u32,
    /// The window itself, only to tell it from another.
    pub window: i64,
    pub app: Option<App>,
}

/// What an app is, and what it does with a paste.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Traits {
    pub kind: Kind,
    method: Method,
    /// It runs no pasted line by itself: it hands the text over as one paste
    /// (bracketed paste) or asks the user first.
    guarded: bool,
}

/// Terminals by the class of their window.
const TERMINAL_CLASSES: [(&str, Method, bool); 13] = [
    ("CASCADIA_HOSTING_WINDOW_CLASS", Method::CtrlShiftV, true),
    ("mintty", Method::ShiftInsert, true),
    ("ConsoleWindowClass", Method::ShiftInsert, false),
    ("PseudoConsoleWindow", Method::ShiftInsert, false),
    // ConEmu and Cmder: Ctrl+V pastes only the first line there.
    ("VirtualConsoleClass", Method::ShiftInsert, false),
    ("PuTTY", Method::ShiftInsert, false),
    ("KiTTY", Method::ShiftInsert, false),
    ("PuTTYNG", Method::ShiftInsert, false),
    ("TMobaXtermForm", Method::ShiftInsert, false),
    ("TMobaXterm", Method::ShiftInsert, false),
    // The name of the window class of every winit app, Alacritty among them.
    ("Window Class", Method::CtrlShiftV, false),
    ("Alacritty", Method::CtrlShiftV, false),
    ("org.wezfurlong.wezterm", Method::CtrlShiftV, false),
];

/// Terminals by program, for those whose window looks like any other. A name
/// is the start of the file name without `.exe`.
const TERMINAL_PROGRAMS: [(&str, Method, bool); 36] = [
    ("windowsterminal", Method::CtrlShiftV, true),
    ("mintty", Method::ShiftInsert, true),
    ("alacritty", Method::CtrlShiftV, false),
    ("wezterm-gui", Method::CtrlShiftV, false),
    ("hyper", Method::CtrlShiftV, false),
    ("tabby", Method::CtrlShiftV, false),
    ("termius", Method::CtrlShiftV, false),
    ("wave", Method::CtrlShiftV, false),
    ("waveterm", Method::CtrlShiftV, false),
    ("warp", Method::CtrlShiftV, false),
    ("rio", Method::CtrlShiftV, false),
    ("ghostty", Method::CtrlShiftV, false),
    ("contour", Method::CtrlShiftV, false),
    ("fluentterminal.app", Method::CtrlShiftV, false),
    ("electerm", Method::CtrlShiftV, false),
    ("putty", Method::ShiftInsert, false),
    ("kitty", Method::ShiftInsert, false),
    ("mobaxterm", Method::ShiftInsert, false),
    ("securecrt", Method::ShiftInsert, false),
    ("xshell", Method::ShiftInsert, false),
    ("ttermpro", Method::ShiftInsert, false),
    ("conemu", Method::ShiftInsert, false),
    ("conemu64", Method::ShiftInsert, false),
    ("conemuc", Method::ShiftInsert, false),
    ("conemuc64", Method::ShiftInsert, false),
    ("conhost", Method::ShiftInsert, false),
    ("openconsole", Method::ShiftInsert, false),
    ("cmd", Method::ShiftInsert, false),
    ("powershell", Method::ShiftInsert, false),
    ("pwsh", Method::ShiftInsert, false),
    ("wsl", Method::ShiftInsert, false),
    ("bash", Method::ShiftInsert, false),
    ("ubuntu", Method::ShiftInsert, false),
    ("debian", Method::ShiftInsert, false),
    ("ssh", Method::ShiftInsert, false),
    ("telnet", Method::ShiftInsert, false),
];

/// Parts of a program name that only a terminal has. No list of terminals is
/// ever complete.
const TERMINAL_WORDS: [&str; 5] = ["terminal", "putty", "telnet", "-ssh", "ssh-"];

/// Editors made from VS Code. Shift+Insert pastes there even where a Vim
/// extension took Ctrl+V.
const VSCODE_FAMILY: [&str; 11] = [
    "code",
    "code - insiders",
    "vscodium",
    "codium",
    "cursor",
    "windsurf",
    "devin",
    "trae",
    "kiro",
    "positron",
    "antigravity",
];

/// Other editors with a terminal inside.
const EDITORS: [&str; 19] = [
    "idea64",
    "pycharm64",
    "webstorm64",
    "phpstorm64",
    "rider64",
    "clion64",
    "goland64",
    "rubymine64",
    "rustrover64",
    "datagrip64",
    "dataspell64",
    "aqua64",
    "studio64",
    "fleet",
    "zed",
    "devenv",
    "rstudio",
    "eclipse",
    "spyder",
];

/// Windows onto another computer.
const REMOTES: [&str; 16] = [
    "mstsc",
    "msrdc",
    "msrdcw",
    "vmconnect",
    "vmware",
    "vmware-view",
    "vmplayer",
    "virtualboxvm",
    "wfica32",
    "cdviewer",
    "anydesk",
    "teamviewer",
    "rustdesk",
    "parsecd",
    "vncviewer",
    "tvnviewer",
];

const DESKTOP_CLASSES: [&str; 2] = ["Progman", "WorkerW"];

/// The taskbar and what comes up from it: in front for a moment, but never
/// what the user is writing in.
const PASSING_CLASSES: [&str; 8] = [
    "Shell_TrayWnd",
    "Shell_SecondaryTrayWnd",
    "NotifyIconOverflowWindow",
    "TopLevelWindowForOverflowXamlIsland",
    "XamlExplorerHostIslandWindow",
    "MultitaskingViewFrame",
    "ForegroundStaging",
    "TaskSwitcherWnd",
];

fn is_one_of(class: &str, classes: &[&str]) -> bool {
    classes
        .iter()
        .any(|known| known.eq_ignore_ascii_case(class))
}

/// Whether the window is only passing, such as the taskbar.
pub fn is_passing(class: &str) -> bool {
    is_one_of(class, &PASSING_CLASSES)
}

/// The desktop, the taskbar and what comes up from it.
fn is_shell(class: &str) -> bool {
    is_one_of(class, &DESKTOP_CLASSES) || is_passing(class)
}

/// What the app behind a window is. A program that stays unknown counts as a
/// terminal: that is the careful guess.
pub fn traits(class: Option<&str>, exe: Option<&str>) -> Traits {
    let terminal = |method, guarded| Traits {
        kind: Kind::Terminal,
        method,
        guarded,
    };
    let plain = |kind, method, guarded| Traits {
        kind,
        method,
        guarded,
    };
    if let Some(class) = class {
        if is_shell(class) {
            return plain(Kind::Shell, Method::Copy, true);
        }
        let known = TERMINAL_CLASSES
            .iter()
            .find(|(name, ..)| name.eq_ignore_ascii_case(class));
        // The class of every winit app says little: the program decides, when
        // it is known.
        if let Some((name, method, guarded)) = known {
            if *name != "Window Class" || exe.is_none() {
                return terminal(*method, *guarded);
            }
        }
    }
    let Some(exe) = exe else {
        // Shift+Insert pastes in most terminals and in ordinary text fields.
        return terminal(Method::ShiftInsert, false);
    };
    let exe = exe.to_lowercase();
    let program = exe.strip_suffix(".exe").unwrap_or(&exe);
    if let Some((_, method, guarded)) = TERMINAL_PROGRAMS.iter().find(|(name, ..)| *name == program)
    {
        return terminal(*method, *guarded);
    }
    if VSCODE_FAMILY.contains(&program) {
        return plain(Kind::Editor, Method::ShiftInsert, true);
    }
    if EDITORS.contains(&program) {
        return plain(Kind::Editor, Method::ShiftInsert, false);
    }
    if REMOTES.contains(&program) {
        return plain(Kind::Remote, Method::CtrlV, true);
    }
    if TERMINAL_WORDS.iter().any(|word| program.contains(word)) {
        return terminal(Method::ShiftInsert, false);
    }
    plain(Kind::App, Method::CtrlV, true)
}

pub fn rule_for<'a>(rules: &'a [Rule], exe: Option<&str>) -> Option<&'a Rule> {
    let exe = exe?;
    rules.iter().find(|rule| {
        let wanted = rule.exe.trim();
        wanted.eq_ignore_ascii_case(exe)
            || (wanted.len() + 4 == exe.len()
                && exe.to_lowercase() == format!("{}.exe", wanted.to_lowercase()))
    })
}

/// How one dictation goes into one app.
#[derive(Debug, PartialEq)]
pub struct Plan<'a> {
    pub method: Method,
    /// What pastes there too, for when the keys of `method` are a shortcut of
    /// the whole system. `None` when no other way is as safe for this text.
    pub instead: Option<Method>,
    pub text: Cow<'a, str>,
    /// Line breaks became spaces, so that they run nothing.
    pub joined: bool,
    pub enter: Option<Enter>,
    /// The rule asks for an Enter that a terminal does not get by itself.
    pub enter_held_back: bool,
    /// What the app needs between the text on the clipboard and the keys.
    pub settle: Duration,
    /// How long the app may take to read the text.
    pub patience: Duration,
    /// The most that goes in with one paste, as Windows counts characters.
    at_once: usize,
}

/// Windows Terminal asks about more than 5 KiB, and older terminals lose what
/// is much longer than a line of theirs.
const TERMINAL_AT_ONCE: usize = 4000;

impl Plan<'_> {
    /// The text as it goes in, one paste after the other. Together they are
    /// the whole text.
    pub fn parts(&self) -> Vec<&str> {
        parts(&self.text, self.at_once)
    }
}

/// Cuts `text` before a space or a line break, never after one: at the end of
/// a paste, a terminal drops the space and takes the break as an Enter.
fn parts(text: &str, most: usize) -> Vec<&str> {
    let mut parts = Vec::new();
    let mut rest = text;
    loop {
        let mut size = 0;
        let mut full = None;
        let mut gap = None;
        let mut before = ' ';
        for (at, letter) in rest.char_indices() {
            // A line break is two characters on the clipboard.
            size += if letter == '\n' {
                2
            } else {
                letter.len_utf16()
            };
            if size > most && at > 0 {
                full = Some(at);
                break;
            }
            if letter.is_whitespace() && !before.is_whitespace() {
                gap = Some(at);
            }
            before = letter;
        }
        // The letter that no longer fits can be the gap itself.
        let Some(full) = full else {
            parts.push(rest);
            return parts;
        };
        let next = rest[full..].chars().next().unwrap_or(' ');
        let cut = if next.is_whitespace() && !before.is_whitespace() {
            full
        } else {
            // Without any gap, a character is where it has to be.
            gap.unwrap_or(full)
        };
        let (part, after) = rest.split_at(cut);
        parts.push(part);
        rest = after;
    }
}

fn is_break(letter: char) -> bool {
    matches!(letter, '\n' | '\r')
}

/// Line breaks, and the spaces around them, as one space each. Those at the
/// end go away. So do control characters: a terminal obeys them.
fn on_one_line(text: &str) -> String {
    let mut line = String::with_capacity(text.len());
    let mut broken = false;
    for letter in text.trim_end_matches(is_break).chars() {
        if is_break(letter) {
            line.truncate(line.trim_end_matches([' ', '\t']).len());
            broken = true;
        } else if broken && matches!(letter, ' ' | '\t') {
            // Belongs to the line break.
        } else if letter == '\t' {
            line.push(' ');
        } else if !letter.is_control() {
            if broken && !line.is_empty() {
                line.push(' ');
            }
            broken = false;
            line.push(letter);
        }
    }
    line
}

/// Chooses how `text` goes into an app. `spoken` is the Enter the user said.
pub fn plan<'a>(traits: Traits, rule: Option<&Rule>, text: &'a str, spoken: bool) -> Plan<'a> {
    let chosen = rule.and_then(|rule| rule.method);
    let automatic = rule.and_then(|rule| rule.enter);
    let terminal = traits.kind == Kind::Terminal;
    let enter = if spoken {
        // The key the user chose for the app is also what sends there.
        automatic.or(Some(Enter::Enter))
    } else {
        automatic.filter(|_| !terminal)
    };
    let lines = text.contains(is_break);
    let mut method = chosen.unwrap_or(traits.method);
    if traits.kind == Kind::Editor && traits.guarded && chosen.is_none() && lines {
        // The terminal in VS Code checks several lines only on Ctrl+V.
        method = Method::CtrlV;
    }
    let enter = enter.filter(|_| method != Method::Copy);
    let may_run = match traits.kind {
        // A typed line break is an Enter. An Enter after several lines would
        // answer the question whether to paste them.
        Kind::Terminal => !traits.guarded || method == Method::Type || enter.is_some(),
        // The user who chose a way for this editor has seen what it does.
        Kind::Editor => (!traits.guarded && chosen.is_none()) || enter.is_some(),
        _ => false,
    };
    let joined = may_run && text.trim_matches(is_break).contains(is_break);
    let text = if may_run && (lines || terminal) {
        Cow::Owned(on_one_line(text))
    } else if terminal || traits.kind == Kind::Editor {
        // One line with a break at its end is not asked about: the terminal
        // in VS Code runs it.
        Cow::Borrowed(text.trim_end_matches(is_break))
    } else {
        Cow::Borrowed(text)
    };
    let remote = traits.kind == Kind::Remote;
    let instead = match method {
        // Its terminal would run several lines without a question.
        _ if traits.kind == Kind::Editor && text.contains(is_break) => None,
        Method::CtrlV | Method::CtrlShiftV => Some(Method::ShiftInsert),
        Method::ShiftInsert | Method::Type | Method::Copy => None,
    };
    Plan {
        method,
        instead,
        joined,
        enter,
        enter_held_back: automatic.is_some() && terminal && !spoken,
        // The other computer must hear of the new clipboard before the keys.
        settle: Duration::from_millis(if remote { 300 } else { 0 }),
        patience: Duration::from_millis(if remote { 5000 } else { 2000 }),
        // Typed, it goes in small groups anyway. And where line breaks stay,
        // the terminal may ask about each paste: the next part would come while
        // its question is open. That is one paste, and one question.
        at_once: if terminal && method != Method::Type && !text.contains(is_break) {
            TERMINAL_AT_ONCE
        } else {
            usize::MAX
        },
        text,
    }
}

/// What bringing a window back takes. Windows does it for real; the tests use
/// a table of windows.
trait Desktop {
    fn exists(&self) -> bool;
    fn is_in_front(&self) -> bool;
    fn bring_to_front(&mut self);
    fn pause(&mut self, time: Duration);
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Lost {
    /// Closed since.
    Gone,
    /// Windows kept another one in front.
    Refused,
    /// The user went to another one, and is not to be taken back.
    Left,
}

const LOOK: Duration = Duration::from_millis(10);
/// 300 ms in all, in two attempts.
const LOOKS: usize = 15;
/// What a window gets to put the focus back into its text field.
const FOCUS: Duration = Duration::from_millis(90);

fn bring_back(desktop: &mut impl Desktop, may_fetch: bool) -> Result<(), Lost> {
    if !desktop.exists() {
        return Err(Lost::Gone);
    }
    if desktop.is_in_front() {
        return Ok(());
    }
    if !may_fetch {
        return Err(Lost::Left);
    }
    for _attempt in 0..2 {
        desktop.bring_to_front();
        for _ in 0..LOOKS {
            if desktop.is_in_front() {
                desktop.pause(FOCUS);
                // Another one can come up, or this one close, at the last
                // moment.
                return match (desktop.is_in_front(), desktop.exists()) {
                    (true, _) => Ok(()),
                    (false, true) => Err(Lost::Refused),
                    (false, false) => Err(Lost::Gone),
                };
            }
            desktop.pause(LOOK);
        }
    }
    Err(if desktop.exists() {
        Lost::Refused
    } else {
        Lost::Gone
    })
}

/// Remembers the window the user is in, for the dictation that starts now.
/// `None` when there is none, or the system does not tell.
#[tauri::command]
pub async fn dictation_target_remember() -> Option<Remembered> {
    tauri::async_runtime::spawn_blocking(system::remember)
        .await
        .ok()
        .flatten()
}

/// The app the user was in before Sonolect, for a rule of its own.
#[tauri::command]
pub async fn dictation_last_app() -> Option<App> {
    tauri::async_runtime::spawn_blocking(system::last_app)
        .await
        .ok()
        .flatten()
}

pub use system::*;

#[cfg(not(target_os = "windows"))]
mod system {
    use super::{App, Remembered};

    pub fn watch() {}

    pub fn front() -> Option<isize> {
        None
    }

    pub fn give_back(_window: isize) {}

    pub fn screen_in_front() -> Option<(f64, f64)> {
        None
    }

    pub fn last_other() -> Option<isize> {
        None
    }

    pub fn others() -> u32 {
        0
    }

    pub(super) fn remember() -> Option<Remembered> {
        None
    }

    pub(super) fn last_app() -> Option<App> {
        None
    }
}

#[cfg(target_os = "windows")]
mod system {
    use super::{
        bring_back, is_passing, is_shell, traits, App, Desktop, Kind, Lost, Remembered, Traits,
    };
    use std::collections::VecDeque;
    use std::ffi::c_void;
    use std::path::Path;
    use std::ptr::{null, null_mut};
    use std::sync::atomic::{AtomicPtr, AtomicU32, Ordering};
    use std::sync::{Mutex, PoisonError};
    use std::time::Duration;
    use windows_sys::core::BOOL;
    use windows_sys::Win32::Foundation::{
        CloseHandle, GetLastError, ERROR_ACCESS_DENIED, FILETIME, HANDLE, HWND, LPARAM,
    };
    use windows_sys::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONULL,
    };
    use windows_sys::Win32::Security::{
        GetSidSubAuthority, GetSidSubAuthorityCount, GetTokenInformation, TokenIntegrityLevel,
        TOKEN_MANDATORY_LABEL, TOKEN_QUERY,
    };
    use windows_sys::Win32::Storage::FileSystem::{
        GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW,
    };
    use windows_sys::Win32::System::Threading::{
        GetCurrentProcess, GetCurrentProcessId, GetProcessTimes, OpenProcess, OpenProcessToken,
        QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows_sys::Win32::UI::Accessibility::{SetWinEventHook, HWINEVENTHOOK};
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{SendInput, INPUT, INPUT_MOUSE};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        EnumChildWindows, FindWindowExW, GetClassNameW, GetForegroundWindow, GetWindowTextW,
        GetWindowThreadProcessId, IsIconic, IsWindow, SetForegroundWindow, ShowWindowAsync,
        EVENT_SYSTEM_FOREGROUND, SW_RESTORE, WINEVENT_OUTOFCONTEXT, WINEVENT_SKIPOWNPROCESS,
    };

    /// The last window in front that belongs to another app.
    static LAST_OTHER: AtomicPtr<c_void> = AtomicPtr::new(null_mut());
    /// Goes up each time another app comes to the front, also the same again.
    static OTHERS: AtomicU32 = AtomicU32::new(0);

    /// A window handle can be given to a new window after the first one is
    /// closed: the process and its start time tell the two apart.
    #[derive(Debug, Clone, Copy, PartialEq)]
    struct Target {
        id: u32,
        window: isize,
        process: u32,
        started: u64,
    }

    /// Dictations wait their turn, each with a window of its own.
    const TARGETS: usize = 16;
    static REMEMBERED: Mutex<(u32, VecDeque<Target>)> = Mutex::new((0, VecDeque::new()));

    /// Closes the handle when it goes out of scope.
    struct Handle(HANDLE);

    impl Drop for Handle {
        fn drop(&mut self) {
            // SAFETY: the handle was opened by this module and is closed once.
            unsafe { CloseHandle(self.0) };
        }
    }

    fn open(process: u32) -> Option<Handle> {
        // SAFETY: takes a process id and returns null when it cannot be opened.
        let handle = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, process) };
        (!handle.is_null()).then_some(Handle(handle))
    }

    /// The process a window belongs to, or 0.
    pub fn process_of(window: isize) -> u32 {
        let mut process = 0;
        // SAFETY: accepts any window handle and only writes into `process`.
        unsafe { GetWindowThreadProcessId(window as HWND, &mut process) };
        process
    }

    pub fn is_own(window: isize) -> bool {
        // SAFETY: takes nothing and returns a number.
        process_of(window) == unsafe { GetCurrentProcessId() }
    }

    pub fn in_front() -> isize {
        // SAFETY: takes nothing and returns a handle, which is only compared.
        (unsafe { GetForegroundWindow() }) as isize
    }

    fn started(process: u32) -> Option<u64> {
        let handle = open(process)?;
        let mut times = [FILETIME {
            dwLowDateTime: 0,
            dwHighDateTime: 0,
        }; 4];
        let [created, exited, kernel, user] = &mut times;
        // SAFETY: the handle is open and the four pointers are to live values.
        let read = unsafe { GetProcessTimes(handle.0, created, exited, kernel, user) };
        (read != 0)
            .then(|| (u64::from(times[0].dwHighDateTime) << 32) | u64::from(times[0].dwLowDateTime))
    }

    fn class_of(window: isize) -> Option<String> {
        let mut class = [0u16; 128];
        let size = class.len() as i32;
        // SAFETY: the pointer and the length are those of a live array, and a
        // window that is gone makes the call return 0.
        let length = unsafe { GetClassNameW(window as HWND, class.as_mut_ptr(), size) };
        let length = usize::try_from(length).ok().filter(|length| *length > 0)?;
        Some(String::from_utf16_lossy(&class[..length.min(class.len())]))
    }

    fn wide(text: &str) -> Vec<u16> {
        text.encode_utf16().chain([0]).collect()
    }

    fn path_of(process: u32) -> Option<String> {
        let handle = open(process)?;
        let mut path = [0u16; 1024];
        let mut length = path.len() as u32;
        // SAFETY: the handle is open, and the pointer and the length are those
        // of a live array.
        let read =
            unsafe { QueryFullProcessImageNameW(handle.0, 0, path.as_mut_ptr(), &mut length) };
        (read != 0).then(|| String::from_utf16_lossy(&path[..length as usize]))
    }

    /// The process that runs an app. A Store app sits in a frame that belongs
    /// to Windows: the app is the window inside.
    fn app_process(window: isize, class: Option<&str>) -> u32 {
        if class == Some("ApplicationFrameWindow") {
            let inner = wide("Windows.UI.Core.CoreWindow");
            // SAFETY: the class name is a live, null-terminated string.
            let child =
                unsafe { FindWindowExW(window as HWND, null_mut(), inner.as_ptr(), null()) };
            let process = process_of(child as isize);
            if process != 0 {
                return process;
            }
        }
        process_of(window)
    }

    /// What to call the app of a process: its own name, or that of its file.
    pub fn name_of(process: u32) -> Option<String> {
        let path = path_of(process)?;
        described(&path).or_else(|| {
            let file = std::path::Path::new(&path).file_stem()?;
            Some(file.to_str()?.chars().take(60).collect())
        })
    }

    /// The name an app gives itself, such as "Google Chrome".
    fn described(path: &str) -> Option<String> {
        let path = wide(path);
        // SAFETY: the path is a live, null-terminated string.
        let size = unsafe { GetFileVersionInfoSizeW(path.as_ptr(), null_mut()) };
        if size == 0 {
            return None;
        }
        // Numbers of 32 bits, for the block to be aligned as Windows wants.
        let mut block = vec![0u32; (size as usize).div_ceil(4)];
        // SAFETY: the block has the size Windows asked for.
        if unsafe { GetFileVersionInfoW(path.as_ptr(), 0, size, block.as_mut_ptr().cast()) } == 0 {
            return None;
        }
        let value = |name: &str| {
            let name = wide(name);
            let mut start: *mut c_void = null_mut();
            let mut length = 0;
            // SAFETY: the block was filled above; the result points into it.
            let found = unsafe {
                VerQueryValueW(
                    block.as_ptr().cast(),
                    name.as_ptr(),
                    &mut start,
                    &mut length,
                )
            };
            (found != 0 && !start.is_null() && length > 0)
                .then_some((start.cast::<u16>(), length as usize))
        };
        let (language, length) = value("\\VarFileInfo\\Translation")?;
        if length < 4 {
            return None;
        }
        // SAFETY: the value has at least four bytes, checked above.
        let (language, page) =
            unsafe { (language.read_unaligned(), language.add(1).read_unaligned()) };
        let (text, length) = value(&format!(
            "\\StringFileInfo\\{language:04x}{page:04x}\\FileDescription"
        ))?;
        // SAFETY: the value is a string of `length` units inside the block.
        let text = String::from_utf16_lossy(unsafe { std::slice::from_raw_parts(text, length) });
        let text = text.trim_end_matches('\0').trim();
        (!text.is_empty()).then(|| text.chars().take(60).collect())
    }

    unsafe extern "system" fn note_process(window: HWND, processes: LPARAM) -> BOOL {
        // SAFETY: `Window::of` passes its own list, and nothing else uses it
        // meanwhile.
        let processes = unsafe { &mut *(processes as *mut Vec<u32>) };
        let process = process_of(window as isize);
        if !processes.contains(&process) {
            processes.push(process);
        }
        1
    }

    /// A window, and what is known of the app behind it.
    #[derive(Debug, Clone)]
    pub struct Window {
        pub handle: isize,
        /// The processes behind it, the app's own first. Any of them may be
        /// the one that reads the clipboard: the page in a web view has its
        /// own, say.
        pub processes: Vec<u32>,
        class: Option<String>,
        path: Option<String>,
    }

    impl Window {
        pub fn of(handle: isize) -> Self {
            let class = class_of(handle);
            let app = app_process(handle, class.as_deref());
            let mut processes = vec![app, process_of(handle)];
            // SAFETY: the callback gets the list back, which outlives the call.
            unsafe {
                EnumChildWindows(
                    handle as HWND,
                    Some(note_process),
                    &raw mut processes as LPARAM,
                )
            };
            processes.dedup();
            Self {
                handle,
                processes,
                path: path_of(app),
                class,
            }
        }

        pub fn exe(&self) -> Option<&str> {
            Path::new(self.path.as_deref()?).file_name()?.to_str()
        }

        pub fn traits(&self) -> Traits {
            traits(self.class.as_deref(), self.exe())
        }

        pub fn app(&self) -> Option<App> {
            let exe = self.exe()?;
            let stem = Path::new(exe).file_stem()?.to_str()?;
            Some(App {
                exe: exe.to_owned(),
                name: described(self.path.as_deref()?).unwrap_or_else(|| stem.to_owned()),
                kind: self.traits().kind,
                title: self.title(),
            })
        }

        fn title(&self) -> String {
            let mut title = [0u16; 256];
            // SAFETY: Windows writes no more than fits, and answers for a
            // window that hangs without asking it.
            let length = unsafe {
                GetWindowTextW(self.handle as HWND, title.as_mut_ptr(), title.len() as i32)
            };
            String::from_utf16_lossy(&title[..length.max(0) as usize])
        }

        fn is_passing(&self) -> bool {
            self.class.as_deref().is_some_and(is_passing)
        }

        /// Whether the app has more rights than Sonolect. Windows then drops
        /// the keys Sonolect sends, and does not say so.
        pub fn is_elevated(&self) -> bool {
            // SAFETY: a constant that stands for this process.
            let own = integrity(unsafe { GetCurrentProcess() });
            let Some(process) = open(self.processes[0]) else {
                // SAFETY: only reads the error of the call just made.
                return unsafe { GetLastError() } == ERROR_ACCESS_DENIED;
            };
            match (integrity(process.0), own) {
                (Ok(theirs), Ok(own)) => theirs > own,
                (Err(error), _) => error == ERROR_ACCESS_DENIED,
                _ => false,
            }
        }
    }

    /// How much a process may do: a number that grows with its rights.
    fn integrity(process: HANDLE) -> Result<u32, u32> {
        // SAFETY: only reads the error of the call just made.
        let last_error = || unsafe { GetLastError() };
        let mut token = null_mut();
        // SAFETY: the process handle is open and `token` is a live value.
        if unsafe { OpenProcessToken(process, TOKEN_QUERY, &mut token) } == 0 {
            return Err(last_error());
        }
        let token = Handle(token);
        // Aligned for the pointer the label starts with; a level is far
        // shorter than this.
        let mut label = [0u64; 16];
        let mut length = 0;
        // SAFETY: the pointer and the size are those of a live array. The
        // label, and the level it points to, are inside it afterwards.
        unsafe {
            if GetTokenInformation(
                token.0,
                TokenIntegrityLevel,
                label.as_mut_ptr().cast(),
                std::mem::size_of_val(&label) as u32,
                &mut length,
            ) == 0
            {
                return Err(last_error());
            }
            let level = (*label.as_ptr().cast::<TOKEN_MANDATORY_LABEL>()).Label.Sid;
            let last = u32::from(*GetSidSubAuthorityCount(level)).saturating_sub(1);
            Ok(*GetSidSubAuthority(level, last))
        }
    }

    unsafe extern "system" fn on_foreground(
        _hook: HWINEVENTHOOK,
        _event: u32,
        window: HWND,
        _object: i32,
        _child: i32,
        _thread: u32,
        _time: u32,
    ) {
        // WINEVENT_SKIPOWNPROCESS: our own windows never reach this callback.
        note_other(window);
    }

    /// The taskbar comes to the front when the tray icon is clicked: the app
    /// before it is still the one the user is writing in.
    fn note_other(window: HWND) {
        let passing = || class_of(window as isize).is_some_and(|class| is_passing(&class));
        if !window.is_null() && !passing() {
            LAST_OTHER.store(window, Ordering::Relaxed);
            OTHERS.fetch_add(1, Ordering::Relaxed);
        }
    }

    /// Starts to follow which other app is in front. Called on the main
    /// thread, whose event loop hands over the messages of the hook.
    pub fn watch() {
        let current = in_front();
        if current != 0 && !is_own(current) {
            note_other(current as HWND);
        }
        // SAFETY: the hook procedure is a static function and the hook lives
        // for the whole process.
        unsafe {
            SetWinEventHook(
                EVENT_SYSTEM_FOREGROUND,
                EVENT_SYSTEM_FOREGROUND,
                null_mut(),
                Some(on_foreground),
                0,
                0,
                WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
            );
        }
    }

    /// The window in front, before a menu of the bubble takes the focus.
    pub fn front() -> Option<isize> {
        Some(in_front()).filter(|window| *window != 0)
    }

    /// The middle of the screen with the window in front. None for the
    /// desktop, the taskbar and a window that is on no screen.
    pub fn screen_in_front() -> Option<(f64, f64)> {
        let window = front()?;
        if class_of(window).is_none_or(|class| is_shell(&class)) {
            return None;
        }
        let mut info = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        // SAFETY: accepts any window, and answers null for one that is on no
        // screen. Asking about null fails. `info` is a live value that says
        // how large it is.
        let found = unsafe {
            let screen = MonitorFromWindow(window as HWND, MONITOR_DEFAULTTONULL);
            GetMonitorInfoW(screen, &mut info)
        };
        let area = info.rcMonitor;
        let middle = |from: i32, to: i32| (f64::from(from) + f64::from(to)) / 2.0;
        (found != 0).then(|| (middle(area.left, area.right), middle(area.top, area.bottom)))
    }

    /// The window the user was in gets the focus back. Another app that
    /// was opened meanwhile keeps it.
    pub fn give_back(window: isize) {
        let front = in_front();
        if front == 0 || is_own(front) {
            // SAFETY: accepts any value and only asks for the focus.
            unsafe { SetForegroundWindow(window as HWND) };
        }
    }

    /// How often another app came to the front. The same number later: none
    /// did since.
    pub fn others() -> u32 {
        OTHERS.load(Ordering::Relaxed)
    }

    /// The window of another app that was in front last.
    pub fn last_other() -> Option<isize> {
        let window = LAST_OTHER.load(Ordering::Relaxed);
        // SAFETY: accepts any value and says whether it is a window.
        (!window.is_null() && unsafe { IsWindow(window) } != 0).then_some(window as isize)
    }

    /// Whether the text cannot be meant for the window in front: Sonolect
    /// itself, the taskbar, or none at all.
    fn is_between(window: isize) -> bool {
        window == 0 || is_own(window) || class_of(window).is_some_and(|class| is_passing(&class))
    }

    /// The window the user is in, or was in before Sonolect or the taskbar.
    fn users_window() -> Option<isize> {
        let front = in_front();
        if is_between(front) {
            last_other()
        } else {
            Some(front)
        }
    }

    pub(super) fn remember() -> Option<Remembered> {
        let window = users_window()?;
        Some(Remembered {
            id: remember_window(window),
            window: window as i64,
            app: Window::of(window).app(),
        })
    }

    /// Keeps a window for a later paste, and gives it a number.
    pub fn remember_window(window: isize) -> u32 {
        let process = process_of(window);
        let mut remembered = REMEMBERED.lock().unwrap_or_else(PoisonError::into_inner);
        let (last, targets) = &mut *remembered;
        *last = last.wrapping_add(1);
        let id = *last;
        if targets.len() == TARGETS {
            targets.pop_front();
        }
        targets.push_back(Target {
            id,
            window,
            process,
            // Unknown for some elevated apps: the process id has to do.
            started: started(process).unwrap_or(0),
        });
        id
    }

    /// The window remembered as `id` if it is still there, or else the one the
    /// user is in, which is remembered then. It stays where it is.
    pub fn seen(id: Option<u32>) -> Option<Remembered> {
        let Some(id) = id else {
            return remember();
        };
        let remembered = REMEMBERED.lock().unwrap_or_else(PoisonError::into_inner);
        let target = remembered.1.iter().find(|target| target.id == id).copied();
        drop(remembered);
        let target = target.filter(Target::exists)?;
        Some(Remembered {
            id,
            window: target.window as i64,
            app: Window::of(target.window).app(),
        })
    }

    pub(super) fn last_app() -> Option<App> {
        let window = Window::of(users_window()?);
        window.app().filter(|app| app.kind != Kind::Shell)
    }

    impl Desktop for Target {
        fn exists(&self) -> bool {
            // SAFETY: accepts any value and says whether it is a window.
            (unsafe { IsWindow(self.window as HWND) }) != 0
                && process_of(self.window) == self.process
                && started(self.process).unwrap_or(0) == self.started
        }

        fn is_in_front(&self) -> bool {
            in_front() == self.window
        }

        fn bring_to_front(&mut self) {
            // Windows lets the program that sent the last input change the
            // window in front. This input is a mouse that does not move.
            // SAFETY: an input of zeros is a valid one, and the size is right.
            unsafe {
                let mut still: INPUT = std::mem::zeroed();
                still.r#type = INPUT_MOUSE;
                SendInput(1, &still, std::mem::size_of::<INPUT>() as i32);
                if IsIconic(self.window as HWND) != 0 {
                    // Does not wait for an app that hangs.
                    ShowWindowAsync(self.window as HWND, SW_RESTORE);
                }
                SetForegroundWindow(self.window as HWND);
            }
        }

        fn pause(&mut self, time: Duration) {
            std::thread::sleep(time);
        }
    }

    fn return_to(window: isize) -> Result<Window, Lost> {
        let process = process_of(window);
        let mut target = Target {
            id: 0,
            window,
            process,
            started: started(process).unwrap_or(0),
        };
        bring_back(&mut target, true)?;
        Ok(Window::of(window))
    }

    /// The window a text goes into, in front and ready for keys: the one
    /// remembered as `id`, or else the one the user is in. With `may_fetch`,
    /// the remembered one is brought back when the user has left it.
    pub fn find(id: Option<u32>, may_fetch: bool) -> Result<Window, Lost> {
        if let Some(id) = id {
            let remembered = REMEMBERED.lock().unwrap_or_else(PoisonError::into_inner);
            let target = remembered.1.iter().find(|target| target.id == id).copied();
            drop(remembered);
            let mut target = target.ok_or(Lost::Gone)?;
            bring_back(&mut target, may_fetch)?;
            return Ok(Window::of(target.window));
        }
        let front = in_front();
        if !is_between(front) {
            return Ok(Window::of(front));
        }
        return_to(last_other().ok_or(Lost::Gone)?)
    }

    impl Window {
        /// Whether keys sent now arrive in this window.
        pub fn is_in_front(&self) -> bool {
            in_front() == self.handle && !self.is_passing()
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn this_process_is_known_and_no_more_powerful_than_itself() {
            // SAFETY: takes nothing and returns a number.
            let own = unsafe { GetCurrentProcessId() };
            assert!(path_of(own).unwrap().to_lowercase().ends_with(".exe"));
            assert!(started(own).unwrap() > 0);
            let window = Window {
                handle: 0,
                processes: vec![own],
                class: None,
                path: path_of(own),
            };
            assert!(!window.is_elevated());
            assert_eq!(path_of(0), None);
        }

        #[test]
        fn a_program_tells_its_name() {
            let system = std::env::var("SystemRoot").unwrap();
            let name = described(&format!("{system}\\explorer.exe")).unwrap();
            assert!(!name.is_empty() && !name.contains('\0'), "{name}");
            assert_eq!(described("Z:\\no such file.exe"), None);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rule(exe: &str, method: Option<Method>, enter: Option<Enter>) -> Rule {
        Rule {
            exe: exe.to_owned(),
            method,
            enter,
        }
    }

    fn of(class: &str, exe: &str) -> Traits {
        traits(Some(class), Some(exe))
    }

    #[test]
    fn terminals_are_known_by_window_by_program_and_by_name() {
        let cases = [
            ("CASCADIA_HOSTING_WINDOW_CLASS", "WindowsTerminal.exe"),
            ("ConsoleWindowClass", "cmd.exe"),
            ("mintty", "mintty.exe"),
            ("Window Class", "alacritty.exe"),
            ("Chrome_WidgetWin_1", "Tabby.exe"),
            ("HwndWrapper", "MyCompany Terminal.exe"),
            ("SomeClass", "acme-ssh.exe"),
            ("PuTTY", "renamed.exe"),
        ];
        for (class, exe) in cases {
            assert_eq!(of(class, exe).kind, Kind::Terminal, "{class} {exe}");
        }
        // The window class of winit says little: a game may have it too.
        assert_eq!(of("Window Class", "game.exe").kind, Kind::App);
        // Not knowing the program is a reason to be careful.
        for class in [None, Some("Something"), Some("Window Class")] {
            assert_eq!(traits(class, None).kind, Kind::Terminal);
        }
    }

    #[test]
    fn other_apps_are_what_they_are() {
        let web = "Chrome_WidgetWin_1";
        assert_eq!(of(web, "slack.exe").kind, Kind::App);
        assert_eq!(of(web, "Code.exe").kind, Kind::Editor);
        assert_eq!(of(web, "Code - Insiders.exe").kind, Kind::Editor);
        assert_eq!(of("SunAwtFrame", "idea64.exe").kind, Kind::Editor);
        assert_eq!(of("TscShellContainerClass", "mstsc.exe").kind, Kind::Remote);
        assert_eq!(of("Progman", "explorer.exe").kind, Kind::Shell);
        assert_eq!(of("Shell_TrayWnd", "explorer.exe").kind, Kind::Shell);
        // A folder window has text fields, such as the name of a file.
        assert_eq!(of("CabinetWClass", "explorer.exe").kind, Kind::App);
    }

    #[test]
    fn an_ordinary_app_gets_the_text_as_it_is() {
        let notes = of("Notes", "notes.exe");
        let plan = plan(notes, None, "one\n\n  two\n", false);
        assert_eq!(plan.method, Method::CtrlV);
        assert_eq!(plan.instead, Some(Method::ShiftInsert));
        assert_eq!(plan.text, "one\n\n  two\n");
        assert_eq!((plan.joined, plan.enter), (false, None));
    }

    #[test]
    fn a_line_break_runs_nothing_in_a_terminal() {
        let console = of("ConsoleWindowClass", "cmd.exe");
        let several = plan(console, None, "git add .\ngit status\n", false);
        assert_eq!(several.method, Method::ShiftInsert);
        assert_eq!(several.text, "git add . git status");
        assert!(several.joined);
        // Only the last break went away: nothing worth telling.
        let one = plan(console, None, "git status\r\n", false);
        assert_eq!((one.text.as_ref(), one.joined), ("git status", false));
        assert_eq!(plan(console, None, "\n", false).text, "");

        // This one shows several lines as one paste, or asks first.
        let guarded = of("CASCADIA_HOSTING_WINDOW_CLASS", "WindowsTerminal.exe");
        let several = plan(guarded, None, "one\ntwo\n", false);
        assert_eq!(several.text, "one\ntwo");
        assert!(!several.joined);
        // An Enter would answer its question, and typing is no paste.
        assert_eq!(plan(guarded, None, "one\ntwo", true).text, "one two");
        // What is only copied for a terminal is pasted there by hand.
        let copied = rule("cmd.exe", Some(Method::Copy), None);
        let copied = plan(console, Some(&copied), "one\ntwo\n", true);
        assert_eq!((copied.text.as_ref(), copied.joined), ("one two", true));
        assert_eq!(copied.enter, None);
        let typed = rule("windowsterminal.exe", Some(Method::Type), None);
        assert_eq!(
            plan(guarded, Some(&typed), "one\ntwo", false).text,
            "one two"
        );
    }

    #[test]
    fn a_long_text_goes_into_a_terminal_in_parts() {
        let windows = of("CASCADIA_HOSTING_WINDOW_CLASS", "WindowsTerminal.exe");
        let short = "word ".repeat(700);
        assert_eq!(plan(windows, None, &short, false).parts(), [short.as_str()]);

        let long = "Fix this, and then that. ".repeat(600);
        let long = plan(windows, None, &long, false);
        let parts = long.parts();
        assert!(parts.len() > 2);
        assert_eq!(parts.concat(), long.text);
        for part in &parts {
            let size = part.encode_utf16().count();
            assert!(size <= TERMINAL_AT_ONCE, "{size}");
        }
        // Another app takes any length, and so does a terminal that is typed
        // into, which goes in small groups.
        let letter = "word ".repeat(3000);
        let notes = of("Notes", "notes.exe");
        assert_eq!(plan(notes, None, &letter, false).parts().len(), 1);
        let typed = rule("windowsterminal.exe", Some(Method::Type), None);
        assert_eq!(plan(windows, Some(&typed), &letter, false).parts().len(), 1);
    }

    #[test]
    fn a_terminal_that_asks_about_lines_is_asked_once() {
        let lines = "Fix this, and then that.\n".repeat(600);
        let windows = of("CASCADIA_HOSTING_WINDOW_CLASS", "WindowsTerminal.exe");
        let asks = plan(windows, None, &lines, false);
        assert_eq!(asks.parts(), [lines.trim_end()]);
        // Where they would run, they are one line, which nothing asks about.
        for (terminal, enter) in [
            (of("ConsoleWindowClass", "cmd.exe"), false),
            (windows, true),
        ] {
            let joined = plan(terminal, None, &lines, enter);
            assert!(joined.joined);
            assert!(joined.parts().len() > 2);
        }
    }

    #[test]
    fn parts_end_before_a_space_or_where_they_have_to() {
        assert_eq!(parts("", 5), [""]);
        assert_eq!(parts("one two three", 7), ["one two", " three"]);
        assert_eq!(parts("one two three", 8), ["one two", " three"]);
        assert_eq!(parts("one two three", 6), ["one", " two", " three"]);
        assert_eq!(parts("ab \ncd", 5), ["ab", " \ncd"]);
        assert_eq!(parts("123456789", 4), ["1234", "5678", "9"]);
        // No character is cut in two, however little room there is.
        assert_eq!(parts("\u{1F600}\u{1F600}", 1), ["\u{1F600}", "\u{1F600}"]);
    }

    #[test]
    fn an_editor_may_have_its_terminal_in_front() {
        let code = of("Chrome_WidgetWin_1", "Cursor.exe");
        assert_eq!(plan(code, None, "one", false).method, Method::ShiftInsert);
        // Several lines: only this way does it check them.
        let several = plan(code, None, "one\ntwo", false);
        assert_eq!((several.method, several.joined), (Method::CtrlV, false));
        let terminal = of("CASCADIA_HOSTING_WINDOW_CLASS", "WindowsTerminal.exe");
        let there = plan(terminal, None, "one", false);
        assert_eq!(
            (there.method, there.instead),
            (Method::CtrlShiftV, Some(Method::ShiftInsert))
        );
        // Nothing else may take its place here, also where the user chose it.
        assert_eq!(several.instead, None);
        for method in [Method::CtrlV, Method::CtrlShiftV] {
            let chosen = rule("Cursor.exe", Some(method), None);
            let instead = |text| plan(code, Some(&chosen), text, false).instead;
            assert_eq!(instead("one\ntwo"), None);
            assert_eq!(instead("one"), Some(Method::ShiftInsert));
        }
        // One line with a break at its end would run without a question.
        let one = plan(code, None, "git status\n", false);
        assert_eq!((one.text.as_ref(), one.joined), ("git status", false));
        let jetbrains = of("SunAwtFrame", "pycharm64.exe");
        assert!(plan(jetbrains, None, "one\ntwo", false).joined);
        let chosen = rule("pycharm64.exe", Some(Method::CtrlV), None);
        assert!(!plan(jetbrains, Some(&chosen), "one\ntwo", false).joined);
    }

    #[test]
    fn an_enter_of_its_own_never_goes_to_a_terminal() {
        let chat = of("Chrome_WidgetWin_1", "slack.exe");
        let sends = rule("slack.exe", None, Some(Enter::CtrlEnter));
        assert_eq!(
            plan(chat, Some(&sends), "hello", false).enter,
            Some(Enter::CtrlEnter)
        );
        // Said aloud, it is the same key.
        assert_eq!(
            plan(chat, Some(&sends), "hello", true).enter,
            Some(Enter::CtrlEnter)
        );
        assert_eq!(plan(chat, None, "hello", true).enter, Some(Enter::Enter));

        let console = of("ConsoleWindowClass", "cmd.exe");
        let runs = rule("cmd.exe", None, Some(Enter::Enter));
        let held = plan(console, Some(&runs), "dir", false);
        assert_eq!((held.enter, held.enter_held_back), (None, true));
        // The user said it: it is an order.
        assert_eq!(plan(console, None, "dir", true).enter, Some(Enter::Enter));
        // A text that is only copied is not sent either.
        let copy = rule("slack.exe", Some(Method::Copy), Some(Enter::Enter));
        assert_eq!(plan(chat, Some(&copy), "hello", true).enter, None);
    }

    #[test]
    fn another_computer_gets_more_time() {
        let remote = plan(of("TscShellContainerClass", "mstsc.exe"), None, "a", false);
        let local = plan(of("Notes", "notes.exe"), None, "a", false);
        assert!(remote.settle > local.settle && remote.patience > local.patience);
    }

    #[test]
    fn lines_become_one_without_losing_words() {
        assert_eq!(on_one_line("one  \r\n\r\n\t two\n"), "one two");
        assert_eq!(on_one_line("\n\none"), "one");
        assert_eq!(on_one_line("a\tb\u{1b}[31m\u{7}"), "a b[31m");
        assert_eq!(on_one_line("\u{4f60}\n\u{597d}"), "\u{4f60} \u{597d}");
        assert_eq!(on_one_line(" kept "), " kept ");
        assert_eq!(on_one_line("\r\n"), "");
    }

    #[test]
    fn a_rule_is_found_by_the_name_of_the_program() {
        let rules = [
            rule("Slack.exe", Some(Method::CtrlV), None),
            rule(" notes ", None, None),
        ];
        let found = |exe| rule_for(&rules, exe).map(|rule| rule.exe.as_str());
        assert_eq!(found(Some("slack.exe")), Some("Slack.exe"));
        assert_eq!(found(Some("NOTES.EXE")), Some(" notes "));
        assert_eq!(found(Some("notes2.exe")), None);
        assert_eq!(found(None), None);
        assert!(rule_for(&[rule("", None, None)], Some("slack.exe")).is_none());
    }

    /// Windows that come to the front when asked `needs` times, unless they
    /// close before.
    struct Windows {
        front: bool,
        open: bool,
        needs: usize,
        asked: usize,
        waited: Duration,
        closes_after: Option<Duration>,
    }

    impl Default for Windows {
        fn default() -> Self {
            Self {
                front: false,
                open: true,
                needs: 1,
                asked: 0,
                waited: Duration::ZERO,
                closes_after: None,
            }
        }
    }

    impl Desktop for Windows {
        fn exists(&self) -> bool {
            self.open
        }
        fn is_in_front(&self) -> bool {
            self.open && self.front
        }
        fn bring_to_front(&mut self) {
            self.asked += 1;
            self.front = self.asked >= self.needs;
        }
        fn pause(&mut self, time: Duration) {
            self.waited += time;
            if self.closes_after.is_some_and(|after| self.waited >= after) {
                self.open = false;
            }
        }
    }

    #[test]
    fn the_window_of_the_dictation_comes_back_or_is_told_lost() {
        let mut there = Windows {
            front: true,
            ..Windows::default()
        };
        for may_fetch in [true, false] {
            assert_eq!(bring_back(&mut there, may_fetch), Ok(()));
            assert_eq!((there.asked, there.waited), (0, Duration::ZERO));
        }

        let mut left = Windows::default();
        assert_eq!(bring_back(&mut left, false), Err(Lost::Left));
        assert_eq!((left.asked, left.waited), (0, Duration::ZERO));

        for needs in [1, 2] {
            let mut behind = Windows {
                needs,
                ..Windows::default()
            };
            assert_eq!(bring_back(&mut behind, true), Ok(()));
            assert_eq!(behind.asked, needs);
            assert!(behind.waited >= FOCUS);
        }

        let mut refused = Windows {
            needs: 9,
            ..Windows::default()
        };
        assert_eq!(bring_back(&mut refused, true), Err(Lost::Refused));
        assert!(refused.waited < Duration::from_millis(500));

        let mut closed = Windows {
            open: false,
            ..Windows::default()
        };
        assert_eq!(bring_back(&mut closed, false), Err(Lost::Gone));
        assert_eq!(closed.asked, 0);

        let mut closing = Windows {
            closes_after: Some(FOCUS),
            ..Windows::default()
        };
        assert_eq!(bring_back(&mut closing, true), Err(Lost::Gone));
    }
}
