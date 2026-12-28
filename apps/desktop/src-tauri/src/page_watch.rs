//! Shortcuts, microphone and pasting run in the page of the main window, also
//! while that window is hidden. A page that crashes or hangs would leave
//! Sonolect in the tray, deaf until the next start. This notices it, keeps
//! what was recorded, and loads the page again.
//!
//! A crash is told by the web view. For a page that hangs there is a question
//! once a minute, which any page that still runs answers at once. Only the
//! time in which this thread itself ran as it should counts as waiting: after
//! sleep or a stop in a debugger, the question starts anew.

use crate::diagnostics::line;
use serde::Serialize;
use std::collections::{HashMap, VecDeque};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
use std::sync::{Mutex, MutexGuard, OnceLock, PoisonError};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::plugin::TauriPlugin;
use tauri::{AppHandle, Manager, RunEvent, Wry};

const MAIN_LABEL: &str = "main";
/// Between two questions to a page that is well.
const EVERY: Duration = Duration::from_secs(60);
/// While an answer is missing: how often it is looked for, and for how long.
const LOOK: Duration = Duration::from_secs(5);
const PATIENCE: Duration = Duration::from_secs(60);
/// Later than this, the computer slept or had no time for anybody.
const LATE: Duration = Duration::from_secs(2);
/// A page that crashes again and again is left alone after these. The first
/// time it is loaded at once.
const WAITS: [Duration; 3] = [
    Duration::ZERO,
    Duration::from_secs(3),
    Duration::from_secs(15),
];
const WITHIN: Duration = Duration::from_secs(10 * 60);
/// Tells the next copy when this one started it, and what ended with it:
/// "seconds:" and a digit for each part of `Lost`.
const STARTED_AGAIN: &str = "SONOLECT_STARTED_AGAIN";
const LONGEST_EXIT: Duration = Duration::from_secs(10);

/// What the watching thread hears about. Other systems tell less.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
enum News {
    /// The question left for the page, which had been waiting for the main
    /// thread until then.
    Asked(u64),
    Answered(u64),
    /// The web view thinks that the page hangs.
    Slow,
    Crashed(String),
    /// The process behind all windows.
    AllGone,
    /// The user opens the window.
    Opened,
}

static NEWS: OnceLock<Sender<News>> = OnceLock::new();
/// A question to the user stops the page until it is answered.
static ASKS: AtomicBool = AtomicBool::new(false);
/// Sonolect is about to start again, `true` for without its window.
static START_AGAIN: Mutex<Option<bool>> = Mutex::new(None);
/// The same, and it stays true when the new copy has been started.
static STARTS_AGAIN: AtomicBool = AtomicBool::new(false);
static LOST: Mutex<Option<Lost>> = Mutex::new(None);

/// What the page tells the user once it is back.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
pub struct Lost {
    /// Something was being recorded or written down. It is in the library.
    recording: bool,
    /// A call was being recorded. What was said until then is in the library.
    call: bool,
    /// Files were being transcribed, and nobody goes on with them.
    files: bool,
}

impl Lost {
    fn and(self, other: Self) -> Self {
        Self {
            recording: self.recording || other.recording,
            call: self.call || other.call,
            files: self.files || other.files,
        }
    }
}

fn lost() -> MutexGuard<'static, Option<Lost>> {
    LOST.lock().unwrap_or_else(PoisonError::into_inner)
}

fn start_again_as() -> MutexGuard<'static, Option<bool>> {
    START_AGAIN.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Whether a new copy takes over when this one ends. Nothing else may start or
/// replace Sonolect then.
pub fn starts_again() -> bool {
    STARTS_AGAIN.load(Ordering::SeqCst)
}

fn tell(news: News) {
    if let Some(sender) = NEWS.get() {
        let _ = sender.send(news);
    }
}

/// Whether the page still answers.
struct Life {
    question: Option<Question>,
    number: u64,
    next: Instant,
}

struct Question {
    number: u64,
    asked: bool,
    waited: Duration,
}

#[derive(Debug, PartialEq, Eq)]
enum Step {
    Nothing,
    Ask(u64),
    Hangs,
}

impl Life {
    fn new(now: Instant) -> Self {
        Self {
            question: None,
            number: 0,
            next: now + EVERY,
        }
    }

    /// `next` has come. `asks`: the page waits for the user.
    fn step(&mut self, now: Instant, asks: bool) -> Step {
        let late = now.duration_since(self.next) > LATE;
        let Some(question) = &mut self.question else {
            return self.ask(now);
        };
        self.next = now + LOOK;
        if late || asks {
            question.waited = Duration::ZERO;
        } else if question.asked {
            question.waited += LOOK;
        }
        if question.waited < PATIENCE {
            return Step::Nothing;
        }
        self.rest(now);
        Step::Hangs
    }

    fn ask(&mut self, now: Instant) -> Step {
        self.number += 1;
        self.question = Some(Question {
            number: self.number,
            asked: false,
            waited: Duration::ZERO,
        });
        self.next = now + LOOK;
        Step::Ask(self.number)
    }

    /// Sooner than planned: there is a reason to doubt it.
    fn doubt(&mut self, now: Instant) {
        if self.question.is_none() {
            self.next = now;
        }
    }

    fn asked(&mut self, number: u64) {
        if let Some(question) = &mut self.question {
            question.asked |= question.number == number;
        }
    }

    fn answered(&mut self, number: u64, now: Instant) {
        if self
            .question
            .as_ref()
            .is_some_and(|one| one.number == number)
        {
            self.rest(now);
        }
    }

    fn rest(&mut self, now: Instant) {
        self.question = None;
        self.next = now + EVERY;
    }
}

/// When a page was loaded again, so that it does not go on for ever.
#[derive(Default)]
struct Reloads(VecDeque<Instant>);

impl Reloads {
    /// How long to wait before it is loaded again. None: it was tried enough.
    fn next(&mut self, now: Instant) -> Option<Duration> {
        self.0.retain(|before| now.duration_since(*before) < WITHIN);
        let wait = WAITS.get(self.0.len()).copied()?;
        self.0.push_back(now);
        Some(wait)
    }
}

/// What the copy before this one left about its end, if that was just now.
fn read_started_again(value: Option<&str>, now: u64) -> Option<Lost> {
    let (at, ended) = value?.split_once(':')?;
    let at: u64 = at.parse().ok()?;
    let has = |part| ended.as_bytes().get(part) == Some(&b'1');
    (at <= now && now - at < WITHIN.as_secs()).then(|| Lost {
        recording: has(0),
        call: has(1),
        files: has(2),
    })
}

/// The other way round.
fn write_started_again(lost: Lost, now: u64) -> String {
    let digit = u8::from;
    format!(
        "{now}:{}{}{}",
        digit(lost.recording),
        digit(lost.call),
        digit(lost.files)
    )
}

fn unix_seconds() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |since| since.as_secs())
}

fn started_again() -> Option<Lost> {
    read_started_again(std::env::var(STARTED_AGAIN).ok().as_deref(), unix_seconds())
}

/// The page asks when it is loaded: what became of the one before it. Said
/// once.
#[tauri::command]
pub fn page_was_lost(window: tauri::WebviewWindow) -> Option<Lost> {
    (window.label() == MAIN_LABEL)
        .then(|| lost().take())
        .flatten()
}

/// The page is about to ask the user something, and does nothing else until
/// there is an answer.
#[tauri::command]
pub fn page_asks(window: tauri::WebviewWindow, open: bool) {
    if window.label() == MAIN_LABEL {
        ASKS.store(open, Ordering::SeqCst);
    }
}

/// The user opens the window: one that was given up gets another chance.
pub fn opened() {
    tell(News::Opened);
}

/// What the old page had begun and can no longer end.
fn clean_up_after(app: &AppHandle) {
    let recording = crate::streaming::leave_behind(app);
    crate::command_line::page_gone();
    crate::media::media_restore();
    ASKS.store(false, Ordering::SeqCst);
    // Escape cancels a dictation, and would be taken from every other app
    // from now on. So would a mouse button or Caps Lock, which another
    // listener takes. The new page takes the shortcuts it needs.
    use tauri_plugin_global_shortcut::GlobalShortcutExt;
    let _ = app.global_shortcut().unregister_all();
    crate::input_hook::let_go(app);
    // It would say for ever that it listens. The new page shows it again.
    let _ = crate::bubble::bubble_hide(app.clone());
    note(Lost {
        recording,
        // The one that is read goes on, but those that waited were a list of
        // the page.
        files: crate::file_import::is_busy(),
        ..Lost::default()
    });
}

/// Keeps what the next page has to tell, with what is waiting to be told.
fn note(more: Lost) {
    let mut lost = lost();
    *lost = Some(lost.unwrap_or_default().and(more));
}

/// The page stays away until the user opens the window. A call would go on
/// with nobody to see it, or to end it: it ends here, with its text.
fn give_up(app: &AppHandle) {
    line("page given up").write();
    note(Lost {
        call: crate::streaming::calls::end_without_page(app),
        ..Lost::default()
    });
    crate::tray::page_is_dead(app);
}

/// Loads a page again, unless that was tried enough.
fn bring_back(app: &AppHandle, label: &str, reloads: &mut Reloads) -> bool {
    let Some(wait) = reloads.next(Instant::now()) else {
        if label == MAIN_LABEL {
            give_up(app);
        } else {
            line("small window given up").write();
        }
        return false;
    };
    std::thread::sleep(wait);
    reload(app, label);
    true
}

fn reload(app: &AppHandle, label: &str) {
    if let Some(window) = app.get_webview_window(label) {
        if let Err(error) = window.reload() {
            line("page not loaded").error(&error.to_string()).write();
        }
    }
}

fn watch(app: &AppHandle, news: &Receiver<News>) {
    let mut life = Life::new(Instant::now());
    let mut reloads: HashMap<String, Reloads> = HashMap::new();
    let mut given_up = false;
    let mut all_gone = false;
    loop {
        let wait = life.next.saturating_duration_since(Instant::now());
        // Without a process, there is nobody to ask.
        let heard = if given_up || all_gone || !hang::IS_WATCHED {
            news.recv().map_err(|_| RecvTimeoutError::Disconnected)
        } else {
            news.recv_timeout(wait)
        };
        let now = Instant::now();
        match heard {
            Err(RecvTimeoutError::Disconnected) => return,
            Err(RecvTimeoutError::Timeout) => match life.step(now, ASKS.load(Ordering::SeqCst)) {
                Step::Nothing => {}
                Step::Ask(number) => hang::ask(app, number),
                Step::Hangs => {
                    line("page hangs").write();
                    hang::end(app);
                }
            },
            Ok(News::Asked(number)) => life.asked(number),
            Ok(News::Answered(number)) => life.answered(number, now),
            Ok(News::Slow) => life.doubt(now),
            Ok(News::Crashed(label)) => {
                if all_gone {
                    continue;
                }
                line("page crashed")
                    .word("main", if label == MAIN_LABEL { "yes" } else { "no" })
                    .write();
                if label == MAIN_LABEL {
                    clean_up_after(app);
                }
                let back = bring_back(app, &label, reloads.entry(label.clone()).or_default());
                if label == MAIN_LABEL {
                    given_up = !back;
                    life.rest(Instant::now());
                }
            }
            Ok(News::AllGone) => {
                // Every window says so.
                if std::mem::replace(&mut all_gone, true) {
                    continue;
                }
                line("web view ended").write();
                clean_up_after(app);
                if started_again().is_some() {
                    give_up(app);
                } else {
                    start_again(app);
                }
            }
            Ok(News::Opened) => {
                if all_gone {
                    start_again(app);
                } else if given_up {
                    given_up = false;
                    reloads.clear();
                    life.rest(now);
                    reload(app, MAIN_LABEL);
                }
            }
        }
    }
}

/// No window can be used any more: a new copy takes over, as after a crash.
fn start_again(app: &AppHandle) {
    let shown = app
        .get_webview_window(MAIN_LABEL)
        .is_some_and(|main| main.is_visible().unwrap_or(false));
    if start_again_as().replace(!shown).is_some() {
        return;
    }
    STARTS_AGAIN.store(true, Ordering::SeqCst);
    // It went on without the page, and ends with this copy. No window is left
    // to ask first, so the next one says it.
    note(Lost {
        call: crate::streaming::calls::is_on(),
        ..Lost::default()
    });
    // Should the end of the windows wait for a process that is gone.
    let going = app.clone();
    let _ = std::thread::Builder::new()
        .name("page-watch-exit".into())
        .spawn(move || {
            std::thread::sleep(LONGEST_EXIT);
            crate::local_history::notes::before_exit(&going);
            start_copy();
            std::process::exit(0);
        });
    app.exit(0);
}

fn start_copy() {
    let Some(hidden) = start_again_as().take() else {
        return;
    };
    let ended = lost().unwrap_or_default();
    let started = std::env::current_exe().and_then(|program| {
        std::process::Command::new(program)
            .args(hidden.then_some(crate::command_line::HIDDEN))
            .env(STARTED_AGAIN, write_started_again(ended, unix_seconds()))
            .spawn()
    });
    if let Err(error) = started {
        line("copy not started").error(&error.to_string()).write();
    }
}

/// Registered with `.plugin(page_watch::init())`, after `startup`, which lets
/// go of the one copy that may run.
pub fn init() -> TauriPlugin<Wry> {
    tauri::plugin::Builder::new("sonolect-page-watch")
        .setup(|app, _api| {
            *lost() = started_again();
            let (sender, receiver) = channel();
            let _ = NEWS.set(sender);
            let app = app.clone();
            std::thread::Builder::new()
                .name("page-watch".into())
                .spawn(move || watch(&app, &receiver))?;
            Ok(())
        })
        .on_webview_ready(|webview| {
            #[cfg(target_os = "windows")]
            {
                let label = webview.label().to_owned();
                let _ = webview.with_webview(move |page| {
                    // SAFETY: this closure runs on the thread of the window.
                    if let Err(error) = unsafe { web_view::follow(&page.controller(), label) } {
                        line("page not watched").error(&error.to_string()).write();
                    }
                });
            }
            #[cfg(not(target_os = "windows"))]
            let _ = webview;
        })
        .on_event(|_app, event| {
            if let RunEvent::Exit = event {
                start_copy();
            }
        })
        .build()
}

/// macOS tells it to the whole app. For `Builder::on_web_content_process_terminate`.
#[cfg(target_os = "macos")]
pub fn process_ended(webview: &tauri::Webview<Wry>) {
    tell(News::Crashed(webview.label().to_owned()));
}

/// Where only a crash is noticed.
#[cfg(not(target_os = "windows"))]
mod hang {
    use super::AppHandle;
    pub const IS_WATCHED: bool = false;
    pub fn ask(_app: &AppHandle, _number: u64) {}
    pub fn end(_app: &AppHandle) {}
}

#[cfg(target_os = "windows")]
mod hang {
    use super::{line, tell, web_view, AppHandle, Manager, News, MAIN_LABEL};

    /// A page that is stopped in the developer tools looks like one that
    /// hangs. Only a build for developers has them.
    pub const IS_WATCHED: bool = !cfg!(debug_assertions);

    pub fn ask(app: &AppHandle, number: u64) {
        let Some(main) = app.get_webview_window(MAIN_LABEL) else {
            return;
        };
        let _ = main.with_webview(move |page| {
            // SAFETY: this closure runs on the thread of the window.
            let asked =
                unsafe { web_view::ask(&page.controller(), move || tell(News::Answered(number))) };
            if asked.is_ok() {
                tell(News::Asked(number));
            }
        });
    }

    /// Ends the process of the page: to load it again does not help while it
    /// hangs. The web view then says that it crashed.
    pub fn end(app: &AppHandle) {
        let Some(main) = app.get_webview_window(MAIN_LABEL) else {
            return;
        };
        let otherwise = |ended: bool| {
            if !ended {
                line("page not ended").write();
                tell(News::Crashed(MAIN_LABEL.to_owned()));
            }
        };
        // Both copies share the processes of the web view, and the page of
        // the other one may be well.
        if crate::startup::runs_beside() {
            return otherwise(false);
        }
        let _ = main.with_webview(move |page| {
            // SAFETY: this closure runs on the thread of the window.
            unsafe { web_view::end_page(&page.environment(), is_main_page, otherwise) };
        });
    }

    /// The small windows have `window=` in their address, whichever file they
    /// open.
    pub fn is_main_page(address: &str) -> bool {
        address.starts_with("http") && !address.contains("window=")
    }
}

/// The parts of WebView2 that Tauri does not pass on.
#[cfg(target_os = "windows")]
mod web_view {
    use super::{tell, News};
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    use webview2_com::{
        take_pwstr, ExecuteScriptCompletedHandler, GetProcessExtendedInfosCompletedHandler,
        ProcessFailedEventHandler,
    };
    use windows::core::{w, Interface, Result, PWSTR};
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Threading::{OpenProcess, TerminateProcess, PROCESS_TERMINATE};
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_SHUTTINGDOWN};

    fn news_of(kind: COREWEBVIEW2_PROCESS_FAILED_KIND, label: &str) -> Option<News> {
        match kind {
            COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED => Some(News::AllGone),
            COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED => {
                Some(News::Crashed(label.to_owned()))
            }
            COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE => {
                (label == super::MAIN_LABEL).then_some(News::Slow)
            }
            // The web view starts the others again by itself.
            _ => None,
        }
    }

    /// # Safety
    /// On the thread of the window.
    pub unsafe fn follow(controller: &ICoreWebView2Controller, label: String) -> Result<()> {
        let handler = ProcessFailedEventHandler::create(Box::new(move |_, failed| {
            let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND_UNKNOWN_PROCESS_EXITED;
            if let Some(failed) = failed {
                failed.ProcessFailedKind(&mut kind)?;
            }
            // Windows ends everything when the user signs out.
            if GetSystemMetrics(SM_SHUTTINGDOWN) == 0 {
                if let Some(news) = news_of(kind, &label) {
                    tell(news);
                }
            }
            Ok(())
        }));
        let mut token = 0;
        controller
            .CoreWebView2()?
            .add_ProcessFailed(&handler, &mut token)
    }

    /// Calls `answered` once the page has come to it.
    ///
    /// # Safety
    /// On the thread of the window.
    pub unsafe fn ask(
        controller: &ICoreWebView2Controller,
        answered: impl FnOnce() + 'static,
    ) -> Result<()> {
        let handler = ExecuteScriptCompletedHandler::create(Box::new(move |done, _| {
            // A page that is gone fails at once: that is told in another way.
            if done.is_ok() {
                answered();
            }
            Ok(())
        }));
        controller.CoreWebView2()?.ExecuteScript(w!("1"), &handler)
    }

    /// Ends the process that shows a page whose address is `wanted`, and says
    /// whether there was one.
    ///
    /// # Safety
    /// On the thread of the window.
    pub unsafe fn end_page(
        environment: &ICoreWebView2Environment,
        wanted: fn(&str) -> bool,
        ended: impl Fn(bool) + Clone + 'static,
    ) {
        let later = ended.clone();
        let handler =
            GetProcessExtendedInfosCompletedHandler::create(Box::new(move |_, processes| {
                let found = processes.and_then(|all| process_of(&all, wanted).ok().flatten());
                later(found.is_some_and(|id| terminate(id)));
                Ok(())
            }));
        let asked = environment
            .cast::<ICoreWebView2Environment13>()
            .and_then(|environment| environment.GetProcessExtendedInfos(&handler));
        if asked.is_err() {
            ended(false);
        }
    }

    unsafe fn process_of(
        all: &ICoreWebView2ProcessExtendedInfoCollection,
        wanted: fn(&str) -> bool,
    ) -> Result<Option<u32>> {
        let mut count = 0;
        all.Count(&mut count)?;
        for index in 0..count {
            let one = all.GetValueAtIndex(index)?;
            let process = one.ProcessInfo()?;
            let mut kind = COREWEBVIEW2_PROCESS_KIND_BROWSER;
            process.Kind(&mut kind)?;
            if kind != COREWEBVIEW2_PROCESS_KIND_RENDERER {
                continue;
            }
            let frames = one.AssociatedFrameInfos()?.GetIterator()?;
            let mut more = windows::core::BOOL::default();
            frames.HasCurrent(&mut more)?;
            while more.as_bool() {
                let mut address = PWSTR::null();
                frames.GetCurrent()?.Source(&mut address)?;
                if wanted(&take_pwstr(address)) {
                    let mut id = 0;
                    process.ProcessId(&mut id)?;
                    return Ok(u32::try_from(id).ok());
                }
                frames.MoveNext(&mut more)?;
            }
        }
        Ok(None)
    }

    unsafe fn terminate(id: u32) -> bool {
        let process = OpenProcess(PROCESS_TERMINATE, 0, id);
        if process.is_null() {
            return false;
        }
        let done = TerminateProcess(process, 1) != 0;
        CloseHandle(process);
        done
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn seconds(seconds: u64) -> Duration {
        Duration::from_secs(seconds)
    }

    /// Steps when the time has come, `late` after it.
    fn step(life: &mut Life, late: Duration, asks: bool) -> Step {
        life.step(life.next + late, asks)
    }

    fn a_question(life: &mut Life) -> u64 {
        match step(life, Duration::ZERO, false) {
            Step::Ask(number) => {
                life.asked(number);
                number
            }
            other => panic!("{other:?}"),
        }
    }

    #[test]
    fn a_page_that_answers_is_asked_once_a_minute() {
        let start = Instant::now();
        let mut life = Life::new(start);
        for minute in 1..=3 {
            assert_eq!(life.next, start + EVERY * minute);
            let number = a_question(&mut life);
            life.answered(number, life.next - LOOK);
        }
        assert!(life.question.is_none());
    }

    #[test]
    fn a_page_that_hangs_is_noticed_after_a_minute() {
        let mut life = Life::new(Instant::now());
        let number = a_question(&mut life);
        // An answer to another question is none to this one.
        life.answered(number + 1, life.next);
        let mut steps = 1;
        while step(&mut life, Duration::ZERO, false) == Step::Nothing {
            steps += 1;
        }
        assert_eq!(LOOK * steps, PATIENCE);
        assert!(life.question.is_none(), "it is not said twice");
    }

    #[test]
    fn sleep_and_a_debugger_are_no_reason_to_worry() {
        let mut life = Life::new(Instant::now());
        // The computer sleeps in the middle of the night, and again before
        // the page has had its time.
        assert_eq!(step(&mut life, seconds(8 * 3600), false), Step::Ask(1));
        life.asked(1);
        for _ in 0..20 {
            for _ in 0..11 {
                assert_eq!(step(&mut life, Duration::ZERO, false), Step::Nothing);
            }
            assert_eq!(step(&mut life, seconds(600), false), Step::Nothing);
        }
    }

    #[test]
    fn a_page_that_waits_for_the_user_does_not_hang() {
        let mut life = Life::new(Instant::now());
        a_question(&mut life);
        for _ in 0..100 {
            assert_eq!(step(&mut life, Duration::ZERO, true), Step::Nothing);
        }
        // From the answer on, it has its minute again.
        for _ in 0..11 {
            assert_eq!(step(&mut life, Duration::ZERO, false), Step::Nothing);
        }
        assert_eq!(step(&mut life, Duration::ZERO, false), Step::Hangs);
    }

    #[test]
    fn a_question_that_did_not_leave_blames_nobody() {
        let mut life = Life::new(Instant::now());
        assert_eq!(step(&mut life, Duration::ZERO, false), Step::Ask(1));
        for _ in 0..100 {
            assert_eq!(step(&mut life, Duration::ZERO, false), Step::Nothing);
        }
        life.asked(1);
        for _ in 0..11 {
            assert_eq!(step(&mut life, Duration::ZERO, false), Step::Nothing);
        }
        assert_eq!(step(&mut life, Duration::ZERO, false), Step::Hangs);
    }

    #[test]
    fn a_doubt_asks_at_once_but_never_twice() {
        let start = Instant::now();
        let mut life = Life::new(start);
        life.doubt(start + seconds(7));
        assert_eq!(life.next, start + seconds(7));
        a_question(&mut life);
        let next = life.next;
        life.doubt(start + seconds(8));
        assert_eq!(life.next, next);
    }

    #[test]
    fn a_page_is_not_loaded_for_ever() {
        let start = Instant::now();
        let mut reloads = Reloads::default();
        assert_eq!(reloads.next(start), Some(Duration::ZERO), "at once");
        assert_eq!(reloads.next(start + seconds(1)), Some(WAITS[1]));
        assert_eq!(reloads.next(start + seconds(9)), Some(WAITS[2]));
        assert_eq!(reloads.next(start + seconds(40)), None);
        assert_eq!(reloads.next(start + seconds(500)), None);
        // A crash now and then has nothing to do with the ones before.
        assert_eq!(reloads.next(start + WITHIN * 2), Some(Duration::ZERO));
    }

    #[test]
    fn a_copy_knows_that_it_was_started_again() {
        let recording = |value| read_started_again(value, 1000).map(|lost| lost.recording);
        assert_eq!(recording(None), None);
        assert_eq!(recording(Some("990:1")), Some(true));
        assert_eq!(recording(Some("990:0")), Some(false));
        assert_eq!(recording(Some("390:1")), None, "long ago");
        assert_eq!(recording(Some("1200:1")), None, "the clock was changed");
        assert_eq!(recording(Some("soon")), None);
    }

    #[test]
    fn a_copy_knows_what_ended_with_the_one_before() {
        let nothing = Lost::default();
        let call = Lost {
            call: true,
            ..nothing
        };
        let files = Lost {
            files: true,
            ..nothing
        };
        let recording = Lost {
            recording: true,
            ..nothing
        };
        for lost in [nothing, call, files, recording, call.and(files)] {
            let told = write_started_again(lost, 990);
            assert_eq!(read_started_again(Some(&told), 1000), Some(lost), "{told}");
        }
        // What waits to be told is not forgotten for what comes after it.
        let all = recording.and(nothing).and(call.and(files));
        assert_eq!(write_started_again(all, 7), "7:111");
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn only_the_main_page_is_ended() {
        assert!(hang::is_main_page("http://tauri.localhost/index.html"));
        assert!(hang::is_main_page("http://tauri.localhost/"));
        for other in [
            "http://tauri.localhost/index.html?window=recorder",
            "http://tauri.localhost/index.html?window=assistant",
            &format!("http://tauri.localhost/{}", crate::notes_window::PAGE),
            "about:blank",
            "",
        ] {
            assert!(!hang::is_main_page(other), "{other}");
        }
    }

    /// Windows' web view in a window that nobody can see, with a folder of its
    /// own: `cargo test --features vulkan real_page -- --ignored --nocapture`.
    #[cfg(target_os = "windows")]
    #[test]
    #[ignore = "starts the web view of Windows"]
    fn real_page() {
        use webview2_com::Microsoft::Web::WebView2::Win32::*;
        use webview2_com::{
            CreateCoreWebView2ControllerCompletedHandler,
            CreateCoreWebView2EnvironmentCompletedHandler,
        };
        use windows::core::{w, PCWSTR};
        use windows::Win32::Foundation::HWND;
        use windows::Win32::System::Com::{CoInitializeEx, COINIT_APARTMENTTHREADED};
        use windows::Win32::UI::WindowsAndMessaging::{
            CreateWindowExW, DispatchMessageW, PeekMessageW, HWND_MESSAGE, MSG, PM_REMOVE,
            WINDOW_EX_STYLE, WINDOW_STYLE,
        };

        fn pump(longest: Duration, mut done: impl FnMut() -> bool) -> bool {
            let until = Instant::now() + longest;
            while Instant::now() < until {
                let mut message = MSG::default();
                // SAFETY: only writes into `message`, of this thread.
                while unsafe { PeekMessageW(&mut message, None, 0, 0, PM_REMOVE) }.as_bool() {
                    unsafe { DispatchMessageW(&message) };
                }
                if done() {
                    return true;
                }
                std::thread::sleep(Duration::from_millis(10));
            }
            false
        }

        let folder = std::env::temp_dir().join(format!("sonolect-page-{}", std::process::id()));
        let folder_name = windows::core::HSTRING::from(folder.as_path());
        let (sender, news) = channel();
        assert!(NEWS.set(sender).is_ok());
        // SAFETY: everything stays on this thread, which pumps its messages.
        unsafe {
            CoInitializeEx(None, COINIT_APARTMENTTHREADED).unwrap();
            let window: HWND = CreateWindowExW(
                WINDOW_EX_STYLE::default(),
                w!("STATIC"),
                PCWSTR::null(),
                WINDOW_STYLE::default(),
                0,
                0,
                100,
                100,
                Some(HWND_MESSAGE),
                None,
                None,
                None,
            )
            .unwrap();
            let (made, environments) = channel();
            CreateCoreWebView2EnvironmentWithOptions(
                PCWSTR::null(),
                &folder_name,
                None,
                &CreateCoreWebView2EnvironmentCompletedHandler::create(Box::new(
                    move |_, environment| {
                        let _ = made.send(environment);
                        Ok(())
                    },
                )),
            )
            .unwrap();
            let mut environment = None;
            pump(seconds(30), || {
                environment = environments.try_recv().ok().flatten();
                environment.is_some()
            });
            let environment: ICoreWebView2Environment = environment.expect("no web view");
            let (made, controllers) = channel();
            environment
                .CreateCoreWebView2Controller(
                    window,
                    &CreateCoreWebView2ControllerCompletedHandler::create(Box::new(
                        move |_, controller| {
                            let _ = made.send(controller);
                            Ok(())
                        },
                    )),
                )
                .unwrap();
            let mut controller = None;
            pump(seconds(30), || {
                controller = controllers.try_recv().ok().flatten();
                controller.is_some()
            });
            let controller: ICoreWebView2Controller = controller.expect("no controller");
            // As in the tray.
            controller.SetIsVisible(false).unwrap();
            let page = controller.CoreWebView2().unwrap();
            web_view::follow(&controller, MAIN_LABEL.to_owned()).unwrap();
            page.NavigateToString(w!("<p>A page</p>")).unwrap();

            let answers = || {
                web_view::ask(&controller, || tell(News::Answered(1))).unwrap();
                pump(seconds(6), || {
                    matches!(news.try_recv(), Ok(News::Answered(1)))
                })
            };
            assert!(answers(), "a hidden page answers");
            page.ExecuteScript(w!("for (;;) {}"), None).unwrap();
            assert!(!answers(), "one that hangs does not");
            web_view::end_page(&environment, |_| true, |ended| assert!(ended));
            assert!(
                pump(
                    seconds(10),
                    || matches!(news.try_recv(), Ok(News::Crashed(label)) if label == MAIN_LABEL)
                ),
                "its end is told"
            );
            page.Reload().unwrap();
            assert!(answers(), "and it is there again");
            controller.Close().unwrap();
        }
        pump(seconds(3), || std::fs::remove_dir_all(&folder).is_ok());
    }
}
