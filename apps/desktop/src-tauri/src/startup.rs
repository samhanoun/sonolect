//! How Sonolect starts: one copy at a time, with the window or hidden in the
//! tray, and with Windows if the user wants that.
//!
//! A second start finds the first copy through a named mutex and hands its
//! words to a window of the first one that never shows. This happens before
//! Tauri is there: the second start is over in milliseconds, takes the focus
//! from nobody and can tell a script how it went. Its exit codes are those of
//! `command_line::Answer`.

use crate::command_line::{self, Asked, Wish};
use serde::Serialize;
use std::ffi::OsStr;
use tauri::plugin::TauriPlugin;
use tauri::{AppHandle, RunEvent, Wry};

/// Set to 1, this copy runs beside another one, for a test of a new version.
const ALLOW_SECOND_COPY: &str = "SONOLECT_ALLOW_SECOND_COPY";
const NOT_RUNNING: &str = "Sonolect is not running.";

/// This start is over: what it says and its exit code.
#[derive(Debug, PartialEq, Eq)]
pub struct Leave {
    pub code: i32,
    pub message: Option<String>,
}

fn leave(code: i32, message: &str) -> Leave {
    Leave {
        code,
        message: Some(message.to_owned()),
    }
}

/// How the copy that runs is to start.
#[derive(Debug, PartialEq, Eq)]
pub struct Start {
    wish: Option<Wish>,
    hidden: bool,
    /// Runs beside another copy, and leaves what they share alone.
    beside: bool,
}

/// The app was opened again, or started for the first time by a word: what
/// to show.
fn start_for(asked: Asked, beside: bool) -> Result<Start, Leave> {
    if asked
        .wish
        .as_ref()
        .is_some_and(|wish| !wish.starts_the_app())
    {
        return Err(leave(3, NOT_RUNNING));
    }
    Ok(Start {
        // A script that starts a dictation does not want a window, and the
        // notes have a small one of their own.
        hidden: match &asked.wish {
            Some(wish) => *wish != Wish::SHOW,
            None => asked.hidden,
        },
        wish: asked.wish.filter(|wish| *wish != Wish::SHOW),
        beside,
    })
}

/// What the copy that runs already is told by this start.
fn message_for(asked: &Asked) -> Option<Wish> {
    // Started with Windows although it runs: nothing to show.
    let show = (!asked.hidden).then_some(Wish::SHOW);
    asked.wish.clone().or(show)
}

fn second_copy_allowed(setting: Option<&OsStr>) -> bool {
    setting.is_some_and(|value| value == "1")
}

/// Whether this copy may share what Windows has only once with another one.
#[cfg(target_os = "windows")]
pub fn runs_beside() -> bool {
    second_copy_allowed(std::env::var_os(ALLOW_SECOND_COPY).as_deref())
}

/// To be called before Tauri starts, with the arguments after the program's
/// name. `Err` when this start is over already.
pub fn begin(args: &[String]) -> Result<Start, Leave> {
    let asked = command_line::parse(args).map_err(|usage| leave(2, &usage))?;
    let beside = second_copy_allowed(std::env::var_os(ALLOW_SECOND_COPY).as_deref());
    if !beside {
        one_copy::claim(message_for(&asked))?;
    }
    start_for(asked, beside)
}

/// The lifecycle of the copy that runs, registered with
/// `.plugin(startup::init(start))` after `bubble::init()`, which installs the
/// tray. The main window is declared hidden and is shown here.
pub fn init(start: Start) -> TauriPlugin<Wry> {
    let Start {
        wish,
        hidden,
        beside,
    } = start;
    tauri::plugin::Builder::new("sonolect-startup")
        .setup(move |app, _api| {
            one_copy::serve(app);
            if !beside {
                with_windows::repair();
                crate::media::after_crash(app);
                crate::streaming::cancelled::after_crash(app);
                crate::streaming::calls::after_crash(app);
                crate::local_history::trash::look_after(app);
            }
            if let Some(wish) = &wish {
                command_line::obey(app, wish);
            }
            Ok(())
        })
        .on_event(move |app, event| match event {
            RunEvent::Ready if shows_window(hidden, crate::tray::is_available()) => {
                let _ = crate::bubble::show_main(app);
            }
            RunEvent::Exit => {
                // First of all: the next copy reads what this one writes.
                crate::local_history::notes::before_exit(app);
                crate::notes_window::before_exit(app);
                one_copy::release();
                crate::media::before_exit();
                crate::streaming::cancelled::before_exit(app);
                crate::streaming::calls::before_exit(app);
            }
            _ => {}
        })
        .build()
}

/// Without a tray, a hidden Sonolect could not be reached.
fn shows_window(hidden: bool, tray_available: bool) -> bool {
    !hidden || !tray_available
}

#[derive(Debug, Serialize)]
pub struct StartsWithWindows {
    supported: bool,
    on: bool,
    /// To be started again with a word, for the examples in the settings.
    program: Option<String>,
}

fn status() -> StartsWithWindows {
    StartsWithWindows {
        supported: cfg!(target_os = "windows"),
        on: with_windows::is_on(),
        program: std::env::current_exe()
            .ok()
            .map(|path| path.to_string_lossy().into_owned()),
    }
}

/// Whether Sonolect starts with Windows, as Windows has it: it can also be
/// switched off in the Task Manager.
#[tauri::command(async)]
pub fn starts_with_windows() -> StartsWithWindows {
    status()
}

#[tauri::command(async)]
pub fn start_with_windows(on: bool) -> Result<StartsWithWindows, String> {
    with_windows::set(on)?;
    Ok(status())
}

#[cfg(target_os = "windows")]
mod one_copy {
    use super::command_line::{self, Answer, Wish, LONGEST_WISH};
    use super::{leave, AppHandle, Leave};
    use std::ptr::{null, null_mut};
    use std::sync::{Mutex, OnceLock};
    use std::time::{Duration, Instant};
    use windows_sys::core::w;
    use windows_sys::Win32::Foundation::{
        CloseHandle, GetLastError, SetLastError, ERROR_ACCESS_DENIED, ERROR_ALREADY_EXISTS, HWND,
        LPARAM, LRESULT, WPARAM,
    };
    use windows_sys::Win32::System::DataExchange::COPYDATASTRUCT;
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::System::Threading::CreateMutexW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        AllowSetForegroundWindow, ChangeWindowMessageFilterEx, CreateWindowExW, DefWindowProcW,
        DispatchMessageW, FindWindowExW, GetMessageW, GetWindowThreadProcessId, PostMessageW,
        PostQuitMessage, RegisterClassW, RegisterWindowMessageW, SendMessageTimeoutW, HWND_MESSAGE,
        MSG, MSGFLT_ALLOW, SMTO_ABORTIFHUNG, WM_CLOSE, WM_COPYDATA, WM_DESTROY, WNDCLASSW,
    };

    /// "Local": one copy for each signed-in session of this computer.
    const MUTEX: *const u16 = w!("Local\\com.sonolect.local.copy");
    const CLASS: *const u16 = w!("com.sonolect.local.words");
    /// Marks the messages of a second start.
    const FROM_SONOLECT: usize = 0x534F_4E4F;
    /// How long a start waits for a copy that is just starting, or ending.
    const PATIENCE: Duration = Duration::from_secs(4);
    /// Longer than the page of that copy has for its answer.
    const ANSWER_MS: u32 = 4000;

    static APP: OnceLock<AppHandle> = OnceLock::new();
    /// The mutex and the window of this copy, as numbers: a handle is a
    /// pointer, which may not be shared between threads.
    static HELD: Mutex<Option<usize>> = Mutex::new(None);
    static WINDOW: Mutex<Option<usize>> = Mutex::new(None);

    enum Sent {
        Answered(Answer),
        /// No window yet, or no app behind it: worth another try.
        NotYet,
        /// It may still do it, so it is not asked twice.
        NoAnswer,
        /// Windows lets no word through: the other copy has more rights.
        Refused,
    }

    /// The one thing a program with fewer rights than this copy may ask for:
    /// to see its window. A page in the sandbox of a browser is such a
    /// program, and it must not start the microphone. 0 when there is none.
    fn show_message() -> u32 {
        // SAFETY: the name is a constant that ends with a zero.
        unsafe { RegisterWindowMessageW(w!("com.sonolect.local.show")) }
    }

    pub fn claim(wish: Option<Wish>) -> Result<(), Leave> {
        let until = Instant::now() + PATIENCE;
        loop {
            if hold(MUTEX) {
                std::thread::spawn(|| listen(CLASS, receive));
                return Ok(());
            }
            let Some(wish) = &wish else {
                return Err(ended(Answer::Done, &Wish::SHOW));
            };
            let silent = || ended(Answer::Silent, wish);
            match send(CLASS, wish) {
                Sent::Answered(answer) => return Err(ended(answer, wish)),
                Sent::NoAnswer => return Err(silent()),
                Sent::Refused => {
                    let why = "Sonolect runs with more rights than this command.";
                    return Err(leave(3, why));
                }
                Sent::NotYet if Instant::now() >= until => return Err(silent()),
                Sent::NotYet => std::thread::sleep(Duration::from_millis(50)),
            }
        }
    }

    fn ended(answer: Answer, wish: &Wish) -> Leave {
        Leave {
            code: answer as i32,
            message: answer.message(wish).map(str::to_owned),
        }
    }

    pub fn serve(app: &AppHandle) {
        let _ = APP.set(app.clone());
    }

    /// This copy ends: the next start is the first one again, also when that
    /// is a restart of this one.
    pub fn release() {
        let window = WINDOW.lock().ok().and_then(|mut window| window.take());
        let held = HELD.lock().ok().and_then(|mut held| held.take());
        // SAFETY: both were made by this copy and are given back once.
        unsafe {
            if let Some(window) = window {
                PostMessageW(window as HWND, WM_CLOSE, 0, 0);
            }
            if let Some(held) = held {
                CloseHandle(held as _);
            }
        }
    }

    /// Makes the mutex that says "Sonolect runs". Windows takes it away with
    /// the process, however that ends. False when another copy has it.
    fn hold(name: *const u16) -> bool {
        // SAFETY: `name` is a constant that ends with a zero.
        let (handle, error) = unsafe { (CreateMutexW(null(), 0, name), GetLastError()) };
        if handle.is_null() {
            // A copy that runs as administrator does not even let us open it.
            return false;
        }
        if error == ERROR_ALREADY_EXISTS {
            // SAFETY: opened just now.
            unsafe { CloseHandle(handle) };
            return false;
        }
        if let Ok(mut held) = HELD.lock() {
            *held = Some(handle as usize);
        }
        true
    }

    /// A wish from a second start: what became of it, if there is an app yet.
    fn receive(text: &str) -> Option<Answer> {
        command_line::answer(APP.get()?, &Wish::read(text)?)
    }

    type Receiver = fn(&str) -> Option<Answer>;
    static RECEIVER: OnceLock<Receiver> = OnceLock::new();

    /// What this copy says to a second start: 0 for "not yet", as Windows does
    /// for a message nobody knows, else one more than the exit code.
    fn result_of(answer: Option<Answer>) -> LRESULT {
        answer.map_or(0, |answer| answer as LRESULT + 1)
    }

    /// Waits for words in a window that is only there for messages, until it
    /// is closed.
    fn listen(class: *const u16, receiver: Receiver) {
        let _ = RECEIVER.set(receiver);
        // SAFETY: the class and the window belong to this thread, which also
        // runs their messages; every pointer lives as long as its call.
        unsafe {
            let instance = GetModuleHandleW(null());
            let window_class = WNDCLASSW {
                lpfnWndProc: Some(window_proc),
                hInstance: instance,
                lpszClassName: class,
                ..std::mem::zeroed()
            };
            RegisterClassW(&window_class);
            let window = CreateWindowExW(
                0,
                class,
                null(),
                0,
                0,
                0,
                0,
                0,
                HWND_MESSAGE,
                null_mut(),
                instance,
                null(),
            );
            if window.is_null() {
                return;
            }
            // Words stay blocked from programs with fewer rights.
            ChangeWindowMessageFilterEx(window, show_message(), MSGFLT_ALLOW, null_mut());
            if let Ok(mut shared) = WINDOW.lock() {
                *shared = Some(window as usize);
            }
            let mut message: MSG = std::mem::zeroed();
            while GetMessageW(&mut message, null_mut(), 0, 0) > 0 {
                DispatchMessageW(&message);
            }
        }
    }

    unsafe extern "system" fn window_proc(
        window: HWND,
        message: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        match message {
            WM_COPYDATA => result_of(heard(lparam as *const COPYDATASTRUCT)),
            WM_DESTROY => {
                PostQuitMessage(0);
                0
            }
            _ if message != 0 && message == show_message() => {
                let show = Wish::SHOW.text();
                result_of(RECEIVER.get().and_then(|hear| hear(&show)))
            }
            _ => DefWindowProcW(window, message, wparam, lparam),
        }
    }

    /// # Safety
    /// `data` is what Windows passes with WM_COPYDATA.
    unsafe fn heard(data: *const COPYDATASTRUCT) -> Option<Answer> {
        let data = data.as_ref()?;
        if data.dwData != FROM_SONOLECT
            || data.lpData.is_null()
            || !(1..=LONGEST_WISH).contains(&(data.cbData as usize))
        {
            return None;
        }
        let bytes = std::slice::from_raw_parts(data.lpData.cast::<u8>(), data.cbData as usize);
        RECEIVER.get()?(std::str::from_utf8(bytes).ok()?)
    }

    fn send(class: *const u16, wish: &Wish) -> Sent {
        let text = wish.text();
        let data = COPYDATASTRUCT {
            dwData: FROM_SONOLECT,
            cbData: text.len() as u32,
            lpData: text.as_ptr().cast_mut().cast(),
        };
        // SAFETY: Windows copies `data` before the call returns; the window
        // belongs to the other copy and is only named here.
        unsafe {
            let window = FindWindowExW(HWND_MESSAGE, null_mut(), class, null());
            if window.is_null() {
                return Sent::NotYet;
            }
            if wish.shows_the_window() {
                // The user started this copy, so it may let the other one
                // come to the front.
                let mut process = 0;
                GetWindowThreadProcessId(window, &mut process);
                AllowSetForegroundWindow(process);
            }
            let words = std::ptr::from_ref(&data) as LPARAM;
            match ask(window, WM_COPYDATA, words) {
                Sent::Refused if *wish == Wish::SHOW => ask(window, show_message(), 0),
                sent => sent,
            }
        }
    }

    /// # Safety
    /// `lparam` is what `message` needs, and lives as long as this call.
    unsafe fn ask(window: HWND, message: u32, lparam: LPARAM) -> Sent {
        let mut answer = 0;
        // Only this call may say that it was refused.
        SetLastError(0);
        let flags = SMTO_ABORTIFHUNG;
        let sent = SendMessageTimeoutW(window, message, 0, lparam, flags, ANSWER_MS, &mut answer);
        match (sent, answer) {
            (0, _) if GetLastError() == ERROR_ACCESS_DENIED => Sent::Refused,
            (0, _) => Sent::NoAnswer,
            (_, 0) => Sent::NotYet,
            (_, code) => Answer::from_code(code as i32 - 1).map_or(Sent::NoAnswer, Sent::Answered),
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        /// Under names of its own: a Sonolect that runs is not touched.
        #[test]
        fn a_word_reaches_the_window_of_the_first_copy() {
            static HEARD: Mutex<Vec<String>> = Mutex::new(Vec::new());
            fn note(text: &str) -> Option<Answer> {
                let mut heard = HEARD.lock().unwrap();
                heard.push(text.to_owned());
                // Not ready at the first try.
                (heard.len() > 1).then_some(match text {
                    "language:xx" => Answer::NotKnown,
                    _ => Answer::Done,
                })
            }
            let wish = |text: &str| Wish::read(text).unwrap();
            let done = |sent| matches!(sent, Sent::Answered(Answer::Done));
            let class = w!("com.sonolect.test.words");
            let name = w!("Local\\com.sonolect.test.copy");
            assert!(matches!(send(class, &wish("stop")), Sent::NotYet));

            assert!(hold(name));
            let listener = std::thread::spawn(|| listen(w!("com.sonolect.test.words"), note));
            while WINDOW.lock().unwrap().is_none() {
                std::thread::sleep(Duration::from_millis(5));
            }
            let last = wish("paste-last");
            assert!(matches!(send(class, &last), Sent::NotYet));
            assert!(done(send(class, &last)));
            assert_eq!(*HEARD.lock().unwrap(), ["paste-last", "paste-last"]);
            // The exit code is what the first copy says.
            let answer = send(class, &wish("language:xx"));
            assert!(matches!(answer, Sent::Answered(Answer::NotKnown)));

            // What a program with fewer rights can send says "show", only that.
            let window = WINDOW.lock().unwrap().unwrap() as HWND;
            // SAFETY: the message needs nothing.
            let asked = unsafe { ask(window, show_message(), 0) };
            assert!(done(asked));
            assert_eq!(HEARD.lock().unwrap().last().unwrap(), "show");

            // Taken as long as the first copy runs, and free after it.
            let first = HELD.lock().unwrap().take();
            assert!(!hold(name));
            *HELD.lock().unwrap() = first;
            release();
            listener.join().unwrap();
            assert!(matches!(send(class, &wish("stop")), Sent::NotYet));
            assert!(hold(name));
            release();
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod one_copy {
    use super::{leave, AppHandle, Leave, Wish};

    /// Only Windows keeps to one copy and hands words to it.
    pub fn claim(wish: Option<Wish>) -> Result<(), Leave> {
        match wish {
            None => Ok(()),
            Some(wish) if wish == Wish::SHOW => Ok(()),
            Some(_) => Err(leave(
                3,
                "Only Sonolect for Windows can be controlled this way.",
            )),
        }
    }

    pub fn serve(_app: &AppHandle) {}

    pub fn release() {}
}

/// The entry in the list of programs that Windows starts for this user. It is
/// named after the product: the uninstaller removes the entry of that name.
#[cfg(target_os = "windows")]
mod with_windows {
    use crate::command_line::HIDDEN;
    use std::path::Path;
    use std::ptr::null_mut;
    use windows_sys::core::w;
    use windows_sys::Win32::Foundation::{ERROR_FILE_NOT_FOUND, ERROR_SUCCESS};
    use windows_sys::Win32::System::Registry::{
        RegDeleteKeyValueW, RegGetValueW, RegSetKeyValueW, HKEY_CURRENT_USER, REG_SZ,
        RRF_RT_REG_BINARY, RRF_RT_REG_SZ,
    };

    const NAME: *const u16 = w!("Sonolect");
    const RUN: *const u16 = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
    /// Where the Task Manager and the Settings note what they switched off.
    const APPROVED: *const u16 =
        w!("Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run");
    const NOT_CHANGED: &str = "Windows did not let Sonolect change what starts with it.";

    /// The program and its option, as Windows runs it.
    fn entry_for(program: &str) -> String {
        format!("\"{program}\" {HIDDEN}")
    }

    fn program_of(entry: &str) -> &str {
        match entry.strip_prefix('"') {
            Some(rest) => rest.split('"').next().unwrap_or(rest),
            None => entry.split(" --").next().unwrap_or(entry).trim(),
        }
    }

    /// An odd first byte means switched off. No note: never touched.
    fn approved(note: Option<&[u8]>) -> bool {
        note.and_then(|bytes| bytes.first())
            .is_none_or(|state| state % 2 == 0)
    }

    /// The bytes of a value of ours, or None when it is not there.
    fn read(key: *const u16, kind: u32) -> Option<Vec<u8>> {
        let mut bytes = vec![0_u8; 4096];
        let mut length = bytes.len() as u32;
        // SAFETY: the names are constants that end with a zero, and Windows
        // writes at most `length` bytes.
        let status = unsafe {
            RegGetValueW(
                HKEY_CURRENT_USER,
                key,
                NAME,
                kind,
                null_mut(),
                bytes.as_mut_ptr().cast(),
                &mut length,
            )
        };
        (status == ERROR_SUCCESS).then(|| {
            bytes.truncate(length as usize);
            bytes
        })
    }

    fn entry() -> Option<String> {
        let units: Vec<u16> = read(RUN, RRF_RT_REG_SZ)?
            .as_chunks()
            .0
            .iter()
            .map(|pair| u16::from_le_bytes(*pair))
            .take_while(|unit| *unit != 0)
            .collect();
        Some(String::from_utf16_lossy(&units))
    }

    fn write_entry() -> Result<(), String> {
        let program = std::env::current_exe().map_err(|_| NOT_CHANGED.to_owned())?;
        let text: Vec<u16> = entry_for(&program.to_string_lossy())
            .encode_utf16()
            .chain([0])
            .collect();
        // SAFETY: `text` ends with a zero and lives until the call returns.
        let status = unsafe {
            RegSetKeyValueW(
                HKEY_CURRENT_USER,
                RUN,
                NAME,
                REG_SZ,
                text.as_ptr().cast(),
                std::mem::size_of_val(text.as_slice()) as u32,
            )
        };
        (status == ERROR_SUCCESS)
            .then_some(())
            .ok_or_else(|| NOT_CHANGED.to_owned())
    }

    fn delete(key: *const u16) -> Result<(), String> {
        // SAFETY: the names are constants that end with a zero.
        let status = unsafe { RegDeleteKeyValueW(HKEY_CURRENT_USER, key, NAME) };
        matches!(status, ERROR_SUCCESS | ERROR_FILE_NOT_FOUND)
            .then_some(())
            .ok_or_else(|| NOT_CHANGED.to_owned())
    }

    pub fn is_on() -> bool {
        entry().is_some() && approved(read(APPROVED, RRF_RT_REG_BINARY).as_deref())
    }

    pub fn set(on: bool) -> Result<(), String> {
        if !on {
            return delete(RUN);
        }
        // Switched off in the Task Manager before, and wanted again now.
        delete(APPROVED)?;
        write_entry()
    }

    /// Sonolect was installed to another folder: the entry follows. One that
    /// leads to a program that is there belongs to another copy.
    pub fn repair() {
        if entry().is_some_and(|entry| !Path::new(program_of(&entry)).exists()) {
            let _ = write_entry();
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn the_entry_starts_hidden_and_names_its_program() {
            let program = "C:\\Users\\Ada Lovelace\\Sonolect\\sonolect_desktop.exe";
            let entry = entry_for(program);
            assert_eq!(entry, format!("\"{program}\" --hidden"));
            assert_eq!(program_of(&entry), program);
            assert_eq!(
                program_of("C:\\Sonolect\\s.exe --hidden"),
                "C:\\Sonolect\\s.exe"
            );
            assert_eq!(program_of("C:\\Sonolect\\s.exe"), "C:\\Sonolect\\s.exe");
        }

        #[test]
        fn honours_what_the_task_manager_switched_off() {
            assert!(approved(None));
            assert!(approved(Some(&[])));
            assert!(approved(Some(&[2, 0, 0, 0])));
            assert!(approved(Some(&[6, 0, 0, 0])));
            assert!(!approved(Some(&[3, 0, 0, 0, 9])));
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod with_windows {
    pub fn is_on() -> bool {
        false
    }

    pub fn set(_on: bool) -> Result<(), String> {
        Err("Starting with the computer only works on Windows so far.".to_owned())
    }

    pub fn repair() {}
}

#[cfg(test)]
mod tests {
    use super::*;

    fn asked(wish: Option<&str>, hidden: bool) -> Asked {
        let wish = wish.map(|text| Wish::read(text).unwrap());
        Asked { wish, hidden }
    }

    #[test]
    fn shows_its_window_unless_it_starts_hidden() {
        assert!(!start_for(asked(None, false), false).unwrap().hidden);
        assert!(start_for(asked(None, true), false).unwrap().hidden);
        let show = start_for(asked(Some("show"), true), false).unwrap();
        assert!(!show.hidden);
        assert_eq!(show.wish, None);
        // The page still has to open the small window for notes.
        let notes = start_for(asked(Some("notes"), false), false).unwrap();
        assert!(notes.hidden);
        assert_eq!(notes.wish, Wish::read("notes"));
    }

    #[test]
    fn a_word_starts_it_hidden_and_is_kept_for_later() {
        let start = start_for(asked(Some("toggle"), false), false).unwrap();
        assert!(start.hidden);
        assert_eq!(start.wish, Wish::read("toggle"));
    }

    #[test]
    fn there_is_nothing_to_stop_when_it_does_not_run() {
        for word in ["stop", "cancel", "copy-last", "language:fr"] {
            assert_eq!(
                start_for(asked(Some(word), false), false),
                Err(leave(3, NOT_RUNNING))
            );
        }
    }

    #[test]
    fn opening_it_again_shows_the_first_copy() {
        assert_eq!(message_for(&asked(None, false)), Some(Wish::SHOW));
        assert_eq!(message_for(&asked(None, true)), None);
        assert_eq!(message_for(&asked(Some("stop"), true)), Wish::read("stop"));
    }

    #[test]
    fn is_never_out_of_reach() {
        assert!(shows_window(false, true));
        assert!(shows_window(true, false));
        assert!(!shows_window(true, true));
    }

    #[test]
    fn a_second_copy_needs_a_clear_yes() {
        assert!(second_copy_allowed(Some(OsStr::new("1"))));
        assert!(!second_copy_allowed(Some(OsStr::new("0"))));
        assert!(!second_copy_allowed(None));
    }
}
