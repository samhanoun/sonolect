//! The Windows clipboard during a paste.
//!
//! A dictation is offered, not written: the clipboard says that there is a
//! text, and Windows asks for it when an app wants it (delayed rendering). That
//! question tells which app read the text and when, so the user's own clipboard
//! (text, images, files, all of it) comes back only after that, and a paste
//! nothing took is known as one.
//!
//! One hidden window owns the clipboard for as long as Sonolect runs. Its
//! thread does everything here in turn, so two dictations close together never
//! save each other.
use std::cell::Cell;
use std::collections::VecDeque;
use std::ptr::{null, null_mut};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, OnceLock, PoisonError};
use std::time::{Duration, Instant};
use windows_sys::Win32::Foundation::{
    GetLastError, GlobalFree, SetLastError, HANDLE, HWND, LPARAM, LRESULT, WPARAM,
};
use windows_sys::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, EnumClipboardFormats, GetClipboardData,
    GetClipboardFormatNameW, GetClipboardOwner, GetClipboardSequenceNumber, GetOpenClipboardWindow,
    IsClipboardFormatAvailable, OpenClipboard, RegisterClipboardFormatW, SetClipboardData,
};
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::System::Memory::{
    GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE,
};
use windows_sys::Win32::System::Ole::{
    CF_DIB, CF_DIBV5, CF_HDROP, CF_LOCALE, CF_OEMTEXT, CF_TEXT, CF_UNICODETEXT,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, IsHungAppWindow, KillTimer,
    PeekMessageW, PostMessageW, RegisterClassExW, SetTimer, HWND_MESSAGE, MSG, PM_NOREMOVE,
    PM_QS_SENDMESSAGE, WM_APP, WM_DESTROYCLIPBOARD, WM_RENDERFORMAT, WM_TIMER, WNDCLASSEXW,
};

/// The marks that keep a text out of clipboard history (Win+V), the cloud
/// clipboard and the clipboard managers that respect them. The value 0 means
/// "no" for the first two; the others count by being there.
const MARKS: [&str; 4] = [
    "CanIncludeInClipboardHistory",
    "CanUploadToCloudClipboard",
    "ExcludeClipboardContentFromMonitorProcessing",
    "Clipboard Viewer Ignore",
];

/// Formats that only mean something while the app that copied them owns the
/// clipboard: put back by another, they would lead nowhere.
const TIED_TO_THE_OWNER: [&str; 14] = [
    "DataObject",
    "Ole Private Data",
    "OleClipboardPersistOnFlush",
    "Embed Source",
    "Embedded Object",
    "Link Source",
    "Link Source Descriptor",
    "Object Descriptor",
    "ObjectLink",
    "OwnerLink",
    "Native",
    "FileContents",
    "FileGroupDescriptor",
    "FileGroupDescriptorW",
];

/// More than this is not kept: a paste must not wait for a film in memory.
const MOST_BYTES: usize = 64 * 1024 * 1024;
/// How long the app that copied may take to hand over its formats. The common
/// ones come first.
const SAVE_WITHIN: Duration = Duration::from_millis(800);
/// How long another program may keep the clipboard open.
const OPEN_WITHIN: Duration = Duration::from_millis(1000);
/// How long a caller waits for the clipboard thread.
const ANSWER_WITHIN: Duration = Duration::from_millis(4000);

/// What the user's clipboard waits for after the text was read: some apps
/// read it twice.
const AFTER_READ: Duration = Duration::from_millis(300);
/// It never comes back sooner than this after the keys.
const AFTER_KEYS: Duration = Duration::from_millis(500);
/// The same when it is not known whether the app has read the text.
const AFTER_KEYS_UNSURE: Duration = Duration::from_millis(1000);
/// How long to try when other programs keep the clipboard open.
const RETRY_FOR: Duration = Duration::from_secs(5);
const TICK_MS: u32 = 50;

const WM_JOB: u32 = WM_APP + 1;
const TIMER: usize = 1;
const TEXT: u32 = CF_UNICODETEXT as u32;

const BUSY: &str = "Another program keeps the clipboard busy.";

/// What the clipboard held.
#[derive(Debug, Default, Clone, PartialEq)]
pub struct Saved {
    formats: Vec<(u32, Vec<u8>)>,
    /// It held nothing, as opposed to nothing that can be kept.
    was_empty: bool,
    /// The app that copied it keeps it out of the clipboard history.
    private: bool,
}

/// Who read the offered text.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Taken {
    ByTarget,
    /// By a program that does not say who it is, or by a clipboard manager.
    /// Windows asks for a text only once, so there is no more to learn.
    BySomeone,
    No,
    /// Something else was copied before anything read the text.
    Replaced,
}

struct State {
    /// The text on offer, with the zero at its end.
    text: Vec<u16>,
    /// What the user had, while the dictation stands in its place.
    owed: Option<Saved>,
    targets: Vec<u32>,
    keys_at: Option<Instant>,
    taken: Taken,
    read_at: Option<Instant>,
    /// When to give back what is owed.
    due: Option<Instant>,
    /// What Sonolect has put back was private. Its own marks hide that.
    private: bool,
}

static STATE: Mutex<State> = Mutex::new(State {
    text: Vec::new(),
    owed: None,
    targets: Vec::new(),
    keys_at: None,
    taken: Taken::No,
    read_at: None,
    due: None,
    private: false,
});
static CHANGED: Condvar = Condvar::new();

type Job = Box<dyn FnOnce(HWND) + Send>;
static JOBS: Mutex<VecDeque<Job>> = Mutex::new(VecDeque::new());

thread_local! {
    /// Set while the clipboard thread empties the clipboard itself.
    static EMPTYING: Cell<bool> = const { Cell::new(false) };
}

fn lock<T>(mutex: &'static Mutex<T>) -> MutexGuard<'static, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain([0]).collect()
}

/// A text as Windows wants it on the clipboard. Without the `\r`, older text
/// fields show the lines as one.
fn clipboard_text(text: &str) -> Vec<u16> {
    wide(&text.replace("\r\n", "\n").replace('\n', "\r\n"))
}

/// Which formats to keep, in the order to ask for them. The first ones are
/// what people copy; an app may be slow with the rest.
fn to_keep(formats: &[u32], name: impl Fn(u32) -> Option<String>) -> Vec<u32> {
    let has = |format: u16| formats.contains(&u32::from(format));
    // Windows makes the two picture formats from each other. The one the app
    // copied is listed first.
    let picture = formats
        .iter()
        .find(|format| **format == u32::from(CF_DIB) || **format == u32::from(CF_DIBV5));
    let mut kept: Vec<(u8, u32)> = formats
        .iter()
        .filter_map(|format| {
            let rank = match u16::try_from(*format).unwrap_or(0) {
                CF_UNICODETEXT => 0,
                CF_HDROP => 1,
                CF_DIB | CF_DIBV5 if picture == Some(format) => 3,
                CF_DIB | CF_DIBV5 => return None,
                // Made by Windows from the text above.
                CF_TEXT | CF_OEMTEXT | CF_LOCALE if has(CF_UNICODETEXT) => return None,
                CF_TEXT | CF_OEMTEXT | CF_LOCALE => 0,
                0xC000.. => {
                    let name = name(*format)?;
                    let is = |known: &str| known.eq_ignore_ascii_case(&name);
                    if MARKS.iter().any(|mark| is(mark))
                        || TIED_TO_THE_OWNER.iter().any(|tied| is(tied))
                    {
                        return None;
                    }
                    match name.as_str() {
                        "HTML Format" | "Rich Text Format" => 2,
                        "PNG" => 3,
                        _ => 4,
                    }
                }
                // Tables, pictures and sounds in older formats.
                4..=6 | 11 | 12 => 4,
                // Drawings by handle, and what only its owner understands.
                _ => return None,
            };
            Some((rank, *format))
        })
        .collect();
    kept.sort_by_key(|(rank, _)| *rank);
    kept.into_iter().map(|(_, format)| format).collect()
}

/// When the user's clipboard comes back.
fn due_at(keys_at: Instant, taken: Taken, read_at: Option<Instant>) -> Instant {
    match (taken, read_at) {
        (Taken::ByTarget, Some(read_at)) => (keys_at + AFTER_KEYS).max(read_at + AFTER_READ),
        _ => keys_at + AFTER_KEYS_UNSURE,
    }
}

/// Who read the text, from the process that has the clipboard open.
fn reader(keys_sent: bool, process: u32, targets: &[u32]) -> Taken {
    if keys_sent && process != 0 && targets.contains(&process) {
        Taken::ByTarget
    } else {
        Taken::BySomeone
    }
}

/// The open clipboard, closed again at the end of the scope.
struct Open;

impl Open {
    fn once(window: HWND) -> Option<Self> {
        // SAFETY: the window belongs to this thread.
        (unsafe { OpenClipboard(window) } != 0).then_some(Self)
    }

    fn wait(window: HWND) -> Result<Self, String> {
        let until = Instant::now() + OPEN_WITHIN;
        loop {
            if let Some(open) = Self::once(window) {
                return Ok(open);
            }
            if Instant::now() >= until {
                return Err(BUSY.to_owned());
            }
            answer_readers();
            std::thread::sleep(Duration::from_millis(10));
        }
    }
}

impl Drop for Open {
    fn drop(&mut self) {
        // SAFETY: opened by this thread, and closed once.
        unsafe { CloseClipboard() };
    }
}

/// The program that has the clipboard open may be waiting for a text of ours.
/// Looking for messages answers it, and takes none from the queue.
fn answer_readers() {
    // SAFETY: a message is plain data, and the pointer is to a live one.
    unsafe {
        let mut message: MSG = std::mem::zeroed();
        PeekMessageW(
            &mut message,
            null_mut(),
            0,
            0,
            PM_NOREMOVE | PM_QS_SENDMESSAGE,
        );
    }
}

/// Copies one format out of the open clipboard.
fn read_format(format: u32, most: usize) -> Option<Vec<u8>> {
    // SAFETY: the clipboard is open. The memory stays that of the clipboard,
    // is locked while it is read, and is read only within its size.
    unsafe {
        let memory = GetClipboardData(format);
        if memory.is_null() {
            return None;
        }
        let size = GlobalSize(memory);
        if size == 0 || size > most {
            return None;
        }
        let start = GlobalLock(memory);
        if start.is_null() {
            return None;
        }
        let bytes = std::slice::from_raw_parts(start.cast::<u8>(), size).to_vec();
        GlobalUnlock(memory);
        Some(bytes)
    }
}

/// Puts one format on the clipboard, which this thread has open or is asked
/// to fill in.
fn write_format(format: u32, bytes: &[u8]) -> bool {
    // SAFETY: the memory is ours until SetClipboardData takes it, which it
    // does only when it succeeds; it is written within its size.
    unsafe {
        let memory = GlobalAlloc(GMEM_MOVEABLE, bytes.len().max(1));
        if memory.is_null() {
            return false;
        }
        let start = GlobalLock(memory);
        if !start.is_null() {
            std::ptr::copy_nonoverlapping(bytes.as_ptr(), start.cast::<u8>(), bytes.len());
            GlobalUnlock(memory);
            if !SetClipboardData(format, memory as HANDLE).is_null() {
                return true;
            }
        }
        GlobalFree(memory);
        false
    }
}

fn text_bytes(text: &[u16]) -> Vec<u8> {
    text.iter().flat_map(|unit| unit.to_ne_bytes()).collect()
}

fn name_of(format: u32) -> Option<String> {
    let mut name = [0u16; 256];
    // SAFETY: the pointer and the length are those of a live array.
    let length = unsafe { GetClipboardFormatNameW(format, name.as_mut_ptr(), name.len() as i32) };
    let length = usize::try_from(length).ok().filter(|length| *length > 0)?;
    Some(String::from_utf16_lossy(&name[..length]))
}

/// Whether a mark says that the text is a secret: 0 stands for "no" where a
/// mark is a question, and the others count by being there.
fn is_private_mark(name: &str, value: Option<&[u8]>) -> bool {
    let is = |known: &str| known.eq_ignore_ascii_case(name);
    if is(MARKS[0]) || is(MARKS[1]) {
        value.is_some_and(|value| value.iter().take(4).all(|byte| *byte == 0))
    } else {
        is(MARKS[2]) || is(MARKS[3])
    }
}

/// Whether the app that copied what is on the open clipboard, a password
/// manager say, wants to keep it out of other hands.
fn is_private() -> bool {
    MARKS.iter().any(|mark| {
        let name = wide(mark);
        // SAFETY: the name is a live, null-terminated string.
        let format = unsafe { RegisterClipboardFormatW(name.as_ptr()) };
        // SAFETY: takes a number and only looks.
        format != 0
            && unsafe { IsClipboardFormatAvailable(format) } != 0
            && is_private_mark(mark, read_format(format, 64).as_deref())
    })
}

/// Everything on the open clipboard that can be put back later.
fn save() -> Saved {
    let mut formats = Vec::new();
    // SAFETY: the clipboard is open; each call takes the format before.
    unsafe {
        let mut format = EnumClipboardFormats(0);
        while format != 0 {
            formats.push(format);
            format = EnumClipboardFormats(format);
        }
        // An app that hangs would not hand anything over.
        let owner = GetClipboardOwner();
        if !owner.is_null() && IsHungAppWindow(owner) != 0 {
            return Saved::default();
        }
    }
    let until = Instant::now() + SAVE_WITHIN;
    let mut room = MOST_BYTES;
    let mut saved = Saved {
        formats: Vec::new(),
        was_empty: formats.is_empty(),
        private: is_private(),
    };
    for format in to_keep(&formats, name_of) {
        if Instant::now() >= until {
            break;
        }
        if let Some(bytes) = read_format(format, room) {
            room -= bytes.len();
            saved.formats.push((format, bytes));
        }
    }
    saved
}

fn empty() -> bool {
    EMPTYING.set(true);
    // SAFETY: this thread has the clipboard open.
    let emptied = unsafe { EmptyClipboard() } != 0;
    EMPTYING.set(false);
    emptied
}

fn write_marks() {
    for mark in MARKS {
        let mark = wide(mark);
        // SAFETY: the name is a live, null-terminated string.
        let format = unsafe { RegisterClipboardFormatW(mark.as_ptr()) };
        if format != 0 {
            write_format(format, &0u32.to_ne_bytes());
        }
    }
}

/// Replaces what is on the open clipboard. What comes back does not enter the
/// clipboard history a second time, nor a password a first time.
fn write_all(formats: &[(u32, Vec<u8>)]) -> bool {
    if !empty() {
        return false;
    }
    if formats.is_empty() {
        return true;
    }
    let written = formats
        .iter()
        .filter(|(format, bytes)| write_format(*format, bytes))
        .count();
    write_marks();
    written > 0
}

/// Offers the text on the open clipboard, without handing it over yet.
fn write_offer() -> bool {
    if !empty() {
        return false;
    }
    // SAFETY: the clipboard is open and ours. For an offer the answer is null
    // whether it worked or not: only the error tells.
    let offered = unsafe {
        SetLastError(0);
        SetClipboardData(TEXT, null_mut());
        GetLastError() == 0
    };
    write_marks();
    offered
}

/// Whether the dictation still stands on the clipboard.
fn is_ours(window: HWND) -> bool {
    // SAFETY: takes nothing and returns a handle, which is only compared.
    (unsafe { GetClipboardOwner() }) == window
}

fn offer_now(
    window: HWND,
    text: Vec<u16>,
    targets: Vec<u32>,
    late: &AtomicBool,
) -> Result<(), String> {
    let _open = Open::wait(window)?;
    // After a dictation just before, the clipboard holds that one: what the
    // user had before it is the one to give back.
    let owed = lock(&STATE).owed.take().filter(|_| is_ours(window));
    let saved = owed.unwrap_or_else(save);
    stop_timer(window);
    *lock(&STATE) = State {
        text,
        owed: None,
        targets,
        keys_at: None,
        taken: Taken::No,
        read_at: None,
        due: None,
        private: false,
    };
    let offered = write_offer();
    // Late: an app was slow to hand over its copy, and nobody waits any more.
    if !offered || late.load(Ordering::SeqCst) {
        put_back(&saved);
        return Err("The clipboard could not be written.".to_owned());
    }
    lock(&STATE).owed = Some(saved);
    Ok(())
}

/// Gives the user's clipboard back, on the open clipboard. When nothing of it
/// could be kept, what is there stays.
fn put_back(saved: &Saved) {
    if saved.was_empty || !saved.formats.is_empty() {
        write_all(&saved.formats);
        lock(&STATE).private = saved.private;
    }
}

/// Answers an app that wants the text.
fn render(format: u32) {
    if format != TEXT {
        return;
    }
    let text = text_bytes(&lock(&STATE).text);
    write_format(TEXT, &text);
    // SAFETY: takes nothing and returns a handle, or null.
    let window = unsafe { GetOpenClipboardWindow() };
    let process = crate::target::process_of(window as isize);
    let mut state = lock(&STATE);
    if state.taken == Taken::No {
        state.taken = reader(state.keys_at.is_some(), process, &state.targets);
        state.read_at = Some(Instant::now());
        CHANGED.notify_all();
    }
}

/// Something else was copied: nothing is owed any more.
fn forget() {
    let mut state = lock(&STATE);
    state.owed = None;
    state.due = None;
    if state.taken == Taken::No {
        state.taken = Taken::Replaced;
    }
    CHANGED.notify_all();
}

fn stop_timer(window: HWND) {
    // SAFETY: the window belongs to this thread; no timer is no harm.
    unsafe { KillTimer(window, TIMER) };
}

fn give_back_when_due(window: HWND) {
    let (due, owed) = {
        let state = lock(&STATE);
        (state.due, state.owed.is_some())
    };
    let Some(due) = due.filter(|_| owed) else {
        return stop_timer(window);
    };
    let now = Instant::now();
    if now < due {
        return;
    }
    // Tried again at the next tick, without keeping a reader waiting.
    let Some(_open) = Open::once(window) else {
        if now > due + RETRY_FOR {
            stop_timer(window);
        }
        return;
    };
    stop_timer(window);
    let saved = lock(&STATE).owed.take();
    if let Some(saved) = saved.filter(|_| is_ours(window)) {
        put_back(&saved);
    }
}

/// Leaves the dictation on the clipboard for good.
fn hand_over(window: HWND) {
    stop_timer(window);
    let Ok(_open) = Open::wait(window) else {
        return;
    };
    let text = {
        let mut state = lock(&STATE);
        state.owed = None;
        state.due = None;
        state.private = false;
        text_bytes(&state.text)
    };
    if is_ours(window) {
        write_all(&[(TEXT, text)]);
    }
}

/// Lets go of the queue before the job runs.
fn next_job() -> Option<Job> {
    lock(&JOBS).pop_front()
}

unsafe extern "system" fn on_message(
    window: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match message {
        WM_JOB => {
            // All of them: one whose message was lost must not hold up the rest.
            while let Some(job) = next_job() {
                job(window);
            }
        }
        WM_RENDERFORMAT => render(wparam as u32),
        WM_DESTROYCLIPBOARD if !EMPTYING.get() => forget(),
        WM_TIMER => give_back_when_due(window),
        // SAFETY: the arguments are those this procedure was called with.
        _ => return unsafe { DefWindowProcW(window, message, wparam, lparam) },
    }
    0
}

/// The hidden window, made at the first use, with a thread of its own.
static WINDOW: OnceLock<Result<isize, String>> = OnceLock::new();

fn owner() -> Result<isize, String> {
    WINDOW
        .get_or_init(|| {
            let (ready, window) = channel();
            std::thread::Builder::new()
                .name("clipboard".to_owned())
                .spawn(move || run(&ready))
                .map_err(|error| format!("The clipboard could not be used ({error})."))?;
            window
                .recv()
                .unwrap_or_else(|_| Err("The clipboard could not be used.".to_owned()))
        })
        .clone()
}

fn run(ready: &Sender<Result<isize, String>>) {
    #[cfg(test)]
    if !tests::join_private_desktop() {
        let _ = ready.send(Err("no private clipboard for the tests".to_owned()));
        return;
    }
    let class = wide("SonolectClipboard");
    // SAFETY: the class and its name live until the window is made, the
    // procedure is a static function, and the loop hands each message on.
    unsafe {
        let instance = GetModuleHandleW(null());
        let mut description: WNDCLASSEXW = std::mem::zeroed();
        description.cbSize = std::mem::size_of::<WNDCLASSEXW>() as u32;
        description.lpfnWndProc = Some(on_message);
        description.hInstance = instance;
        description.lpszClassName = class.as_ptr();
        RegisterClassExW(&description);
        let window = CreateWindowExW(
            0,
            class.as_ptr(),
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
            let error = GetLastError();
            let _ = ready.send(Err(format!("The clipboard could not be used ({error}).")));
            return;
        }
        let _ = ready.send(Ok(window as isize));
        let mut message: MSG = std::mem::zeroed();
        while GetMessageW(&mut message, null_mut(), 0, 0) > 0 {
            DispatchMessageW(&message);
        }
    }
}

/// Has the clipboard thread do something, and waits for the answer. The flag
/// the job gets says when nobody waits any more.
fn ask<T: Send + 'static>(
    job: impl FnOnce(HWND, &AtomicBool) -> T + Send + 'static,
) -> Result<T, String> {
    let window = owner()?;
    let (answer, answered) = channel();
    let late = Arc::new(AtomicBool::new(false));
    let is_late = Arc::clone(&late);
    lock(&JOBS).push_back(Box::new(move |window| {
        let _ = answer.send(job(window, &is_late));
    }));
    // SAFETY: the window lives as long as the process.
    if unsafe { PostMessageW(window as HWND, WM_JOB, 0, 0) } == 0 {
        return Err(BUSY.to_owned());
    }
    answered.recv_timeout(ANSWER_WITHIN).map_err(|_| {
        late.store(true, Ordering::SeqCst);
        BUSY.to_owned()
    })
}

/// Puts `text` on offer for the app that runs as `targets`.
pub fn offer(text: &str, targets: Vec<u32>) -> Result<(), String> {
    let text = clipboard_text(text);
    ask(move |window, late| offer_now(window, text, targets, late))?
}

/// The keys go out now: who reads the text from here on is the app.
pub fn keys_go_out() {
    lock(&STATE).keys_at = Some(Instant::now());
}

/// Waits until the text was read, `patience` at most.
pub fn wait_taken(patience: Duration) -> Taken {
    let state = lock(&STATE);
    let (state, _) = CHANGED
        .wait_timeout_while(state, patience, |state| state.taken == Taken::No)
        .unwrap_or_else(PoisonError::into_inner);
    state.taken
}

/// Gives the user's clipboard back once the app is done with the text.
pub fn give_back() {
    let asked = ask(|window, _| {
        {
            let mut state = lock(&STATE);
            let keys_at = state.keys_at.unwrap_or_else(Instant::now);
            state.due = Some(due_at(keys_at, state.taken, state.read_at));
        }
        // SAFETY: the window belongs to this thread.
        unsafe { SetTimer(window, TIMER, TICK_MS, None) };
    });
    // Without an answer the text stays, which is what happens anyway.
    let _ = asked;
}

/// Leaves the offered text on the clipboard.
pub fn leave() {
    let _ = ask(|window, _| hand_over(window));
}

/// Puts `text` on the clipboard, to stay there.
pub fn copy(text: &str) -> Result<(), String> {
    let text = text_bytes(&clipboard_text(text));
    ask(move |window, _| {
        let _open = Open::wait(window)?;
        stop_timer(window);
        {
            let mut state = lock(&STATE);
            state.owed = None;
            state.private = false;
        }
        if write_all(&[(TEXT, text)]) {
            Ok(())
        } else {
            Err("The clipboard could not be written.".to_owned())
        }
    })?
}

/// A longer text is not what somebody means to say with a snippet.
const LONGEST_TEXT: usize = 20_000;

/// The text the user has copied, also while a dictation stands in its place.
/// Nothing when there is no text, a very long one or a private one.
pub fn text() -> Option<String> {
    let (private, bytes) = ask(|window, _| {
        let _open = Open::wait(window).ok()?;
        let ours = is_ours(window);
        let state = lock(&STATE);
        if let Some(owed) = state.owed.as_ref().filter(|_| ours) {
            let text = owed.formats.iter().find(|(format, _)| *format == TEXT);
            return text.map(|(_, bytes)| (owed.private, bytes.clone()));
        }
        let private = if ours { state.private } else { is_private() };
        // Reading may ask this thread for the text, which needs the state.
        drop(state);
        if private {
            return None;
        }
        // With room for the zero at the end.
        read_format(TEXT, MOST_BYTES).map(|bytes| (false, bytes))
    })
    .ok()??;
    let text = text_of(&bytes);
    (!private && !text.trim().is_empty() && text.chars().count() <= LONGEST_TEXT).then_some(text)
}

/// Before Sonolect ends: the user's clipboard must not go with it.
pub fn before_exit() {
    if !matches!(WINDOW.get(), Some(Ok(_))) || lock(&STATE).owed.is_none() {
        return;
    }
    let _ = ask(|window, _| {
        let _open = Open::wait(window).ok()?;
        let owed = lock(&STATE).owed.take()?;
        if is_ours(window) {
            put_back(&owed);
        }
        Some(())
    });
}

/// What an app copied when it was asked for its selection.
#[derive(Debug, Clone, PartialEq)]
pub struct Copied {
    pub text: String,
    /// Nothing was selected: the editor copied the line of the cursor.
    pub whole_line: bool,
}

/// How long an app may take to copy its selection.
const COPY_WITHIN: Duration = Duration::from_millis(700);

/// Whether an editor marked a copy as made without a selection. VS Code says
/// so inside the data of its web page, Visual Studio with a format.
fn is_whole_line(formats: &[(String, Vec<u8>)]) -> bool {
    let mark = text_bytes(
        &"\"isFromEmptySelection\":true"
            .encode_utf16()
            .collect::<Vec<_>>(),
    );
    formats.iter().any(|(name, bytes)| {
        name == "VisualStudioEditorOperationsLineCutCopyClipboardTag"
            || (name == "Chromium Web Custom MIME Data Format"
                && bytes.windows(mark.len()).any(|part| part == mark))
    })
}

fn text_of(bytes: &[u8]) -> String {
    let units: Vec<u16> = bytes
        .as_chunks::<2>()
        .0
        .iter()
        .map(|unit| u16::from_ne_bytes(*unit))
        .take_while(|unit| *unit != 0)
        .collect();
    String::from_utf16_lossy(&units).replace("\r\n", "\n")
}

/// Has an app copy its selection with `press`, and gives the user's clipboard
/// back. `None` when the app copied nothing.
pub fn copied_by(press: impl FnOnce() -> Result<(), String>) -> Result<Option<Copied>, String> {
    let (saved, was_owed) = ask(|window, _| {
        let _open = Open::wait(window)?;
        let owed = lock(&STATE).owed.take().filter(|_| is_ours(window));
        let was_owed = owed.is_some();
        stop_timer(window);
        Ok::<_, String>((owed.unwrap_or_else(save), was_owed))
    })??;
    // SAFETY: takes nothing and returns a number.
    let count = || unsafe { GetClipboardSequenceNumber() };
    let before = count();
    let pressed = press();
    let until = Instant::now() + COPY_WITHIN;
    while pressed.is_ok() && count() == before && Instant::now() < until {
        std::thread::sleep(Duration::from_millis(10));
    }
    let changed = count() != before;
    if changed {
        // Some apps copy in more than one go.
        std::thread::sleep(Duration::from_millis(30));
    }
    let copied = ask(move |window, _| {
        if !changed {
            // The clipboard is as it was, or holds the dictation before.
            if was_owed {
                let _open = Open::wait(window)?;
                put_back(&saved);
            }
            return Ok(None);
        }
        let _open = Open::wait(window)?;
        let text = read_format(TEXT, MOST_BYTES).map(|bytes| text_of(&bytes));
        let marks: Vec<(String, Vec<u8>)> = [
            "VisualStudioEditorOperationsLineCutCopyClipboardTag",
            "Chromium Web Custom MIME Data Format",
        ]
        .into_iter()
        .filter_map(|name| {
            let wide = wide(name);
            // SAFETY: the name is a live, null-terminated string.
            let format = unsafe { RegisterClipboardFormatW(wide.as_ptr()) };
            read_format(format, MOST_BYTES).map(|bytes| (name.to_owned(), bytes))
        })
        .collect();
        put_back(&saved);
        Ok::<_, String>(text.filter(|text| !text.is_empty()).map(|text| Copied {
            text,
            whole_line: is_whole_line(&marks),
        }))
    })?;
    pressed?;
    copied
}

#[cfg(test)]
mod tests {
    //! These run on a window station of their own, which has a clipboard of
    //! its own: the one of the person at the computer is never touched. Where
    //! the system does not allow that, they do nothing.
    use super::*;
    use windows_sys::Win32::System::StationsAndDesktops::{
        CreateDesktopW, CreateWindowStationW, GetProcessWindowStation, SetProcessWindowStation,
        SetThreadDesktop,
    };
    use windows_sys::Win32::System::Threading::GetCurrentProcessId;
    use windows_sys::Win32::UI::WindowsAndMessaging::DestroyWindow;

    const EVERYTHING: u32 = 0x1000_0000;

    /// The station and the desktop, as numbers for all threads to share.
    static PRIVATE: OnceLock<Option<(isize, isize)>> = OnceLock::new();
    static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());

    /// Moves this thread, and the process with it, to the private station.
    pub(super) fn join_private_desktop() -> bool {
        let made = PRIVATE.get_or_init(|| {
            // SAFETY: creates two objects without a name of our choice, checks
            // them, and moves only this test process.
            unsafe {
                let station = CreateWindowStationW(null(), 0, EVERYTHING, null());
                if station.is_null() || SetProcessWindowStation(station) == 0 {
                    return None;
                }
                let name = wide("sonolect-tests");
                let desktop = CreateDesktopW(name.as_ptr(), null(), null(), 0, EVERYTHING, null());
                (!desktop.is_null()).then_some((station as isize, desktop as isize))
            }
        });
        let Some((station, desktop)) = *made else {
            return false;
        };
        // SAFETY: the handles were made above and are never closed.
        unsafe {
            GetProcessWindowStation() as isize == station && SetThreadDesktop(desktop as _) != 0
        }
    }

    /// Runs `test` alone with a window on the private desktop.
    fn with_window(test: impl FnOnce(HWND)) {
        let _alone = ONE_AT_A_TIME.lock().unwrap_or_else(PoisonError::into_inner);
        if !join_private_desktop() {
            eprintln!("skipped: no private clipboard here");
            return;
        }
        let class = wide("STATIC");
        // SAFETY: a window without a parent of a class Windows has, destroyed
        // by the thread that made it.
        unsafe {
            let window = CreateWindowExW(
                0,
                class.as_ptr(),
                null(),
                0,
                0,
                0,
                0,
                0,
                HWND_MESSAGE,
                null_mut(),
                null_mut(),
                null(),
            );
            assert!(!window.is_null());
            test(window);
            DestroyWindow(window);
        }
    }

    fn own() -> Vec<u32> {
        // SAFETY: takes nothing and returns a number.
        vec![unsafe { GetCurrentProcessId() }]
    }

    fn format(name: &str) -> u32 {
        let name = wide(name);
        // SAFETY: the name is a live, null-terminated string.
        unsafe { RegisterClipboardFormatW(name.as_ptr()) }
    }

    /// What a user copies in another app. That app has no window here: its
    /// thread would have to answer when the clipboard is taken from it.
    fn user_copies(formats: &[(u32, Vec<u8>)]) {
        let _open = Open::wait(null_mut()).unwrap();
        // SAFETY: the clipboard is open.
        assert_ne!(unsafe { EmptyClipboard() }, 0);
        for (format, bytes) in formats {
            assert!(write_format(*format, bytes));
        }
    }

    fn text(text: &str) -> (u32, Vec<u8>) {
        (TEXT, text_bytes(&wide(text)))
    }

    fn read(window: HWND, format: u32) -> Option<Vec<u8>> {
        let _open = Open::wait(window).unwrap();
        read_format(format, MOST_BYTES)
    }

    fn read_text(window: HWND) -> Option<String> {
        read(window, TEXT).map(|bytes| text_of(&bytes))
    }

    fn wait_until(mut done: impl FnMut() -> bool) -> bool {
        let until = Instant::now() + Duration::from_secs(4);
        while Instant::now() < until {
            if done() {
                return true;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        false
    }

    #[test]
    fn everything_the_user_copied_comes_back_after_the_app_has_read_the_text() {
        with_window(|window| {
            let html = format("HTML Format");
            let files = u32::from(CF_HDROP);
            let picture = u32::from(CF_DIB);
            let copied = [
                text("copied by the user"),
                (html, b"<b>copied</b>".to_vec()),
                (files, vec![7; 300]),
                (picture, (0..=255).cycle().take(70_000).collect()),
            ];
            user_copies(&copied);
            offer("dictated \u{1F600} \u{e9}t\u{e9}", own()).unwrap();
            keys_go_out();
            let started = Instant::now();
            assert_eq!(
                read_text(window).unwrap(),
                "dictated \u{1F600} \u{e9}t\u{e9}"
            );
            assert_eq!(wait_taken(Duration::from_secs(2)), Taken::ByTarget);
            give_back();
            // An app that reads it again straight away still gets it.
            assert!(read_text(window).unwrap().starts_with("dictated"));
            assert!(wait_until(
                || read_text(window).as_deref() == Some("copied by the user")
            ));
            assert!(started.elapsed() >= AFTER_KEYS, "{:?}", started.elapsed());
            for (format, bytes) in &copied {
                let back = read(window, *format).unwrap();
                assert_eq!(&back[..bytes.len()], &bytes[..], "format {format}");
            }
            // Nothing of it goes into the clipboard history again.
            for mark in MARKS {
                let mark = read(window, format(mark)).unwrap();
                assert_eq!(&mark[..4], &[0; 4]);
            }
        });
    }

    #[test]
    fn two_dictations_close_together_give_back_what_was_there_before_the_first() {
        with_window(|window| {
            user_copies(&[text("mine")]);
            for dictation in ["one", "two"] {
                offer(dictation, own()).unwrap();
                keys_go_out();
                assert_eq!(read_text(window).as_deref(), Some(dictation));
                assert_eq!(wait_taken(Duration::from_secs(2)), Taken::ByTarget);
                give_back();
            }
            assert!(wait_until(|| read_text(window).as_deref() == Some("mine")));
            std::thread::sleep(AFTER_KEYS_UNSURE);
            assert_eq!(read_text(window).as_deref(), Some("mine"));
        });
    }

    #[test]
    fn a_copy_the_user_makes_meanwhile_stays() {
        with_window(|window| {
            user_copies(&[text("old")]);
            offer("dictated", own()).unwrap();
            keys_go_out();
            read_text(window);
            give_back();
            user_copies(&[text("new")]);
            std::thread::sleep(AFTER_KEYS_UNSURE + Duration::from_millis(200));
            assert_eq!(read_text(window).as_deref(), Some("new"));
            // Copied before anything read the dictation.
            offer("dictated", own()).unwrap();
            keys_go_out();
            user_copies(&[text("newer")]);
            assert_eq!(wait_taken(Duration::from_secs(2)), Taken::Replaced);
        });
    }

    #[test]
    fn a_text_nothing_took_stays_on_the_clipboard() {
        with_window(|window| {
            user_copies(&[text("old")]);
            offer("dictated", own()).unwrap();
            keys_go_out();
            assert_eq!(wait_taken(Duration::from_millis(100)), Taken::No);
            leave();
            std::thread::sleep(AFTER_KEYS_UNSURE + Duration::from_millis(200));
            assert_eq!(read_text(window).as_deref(), Some("dictated"));
            assert!(read(window, format(MARKS[0])).is_some());
        });
    }

    #[test]
    fn a_reader_that_does_not_say_who_it_is_proves_less() {
        with_window(|window| {
            user_copies(&[]);
            offer("dictated", own()).unwrap();
            // Before the keys: a clipboard manager.
            read_text(window);
            keys_go_out();
            assert_eq!(wait_taken(Duration::from_millis(100)), Taken::BySomeone);
            give_back();
            // The clipboard was empty before, and is again.
            assert!(wait_until(|| read_text(window).is_none()));
            offer("dictated", own()).unwrap();
            keys_go_out();
            read_text(null_mut());
            assert_eq!(wait_taken(Duration::from_millis(100)), Taken::BySomeone);
            before_exit();
            assert_eq!(read_text(window), None);
        });
    }

    #[test]
    fn a_copied_text_is_marked_and_ends_what_was_owed() {
        with_window(|window| {
            user_copies(&[text("old")]);
            offer("dictated", own()).unwrap();
            keys_go_out();
            read_text(window);
            give_back();
            copy("last dictation").unwrap();
            std::thread::sleep(AFTER_KEYS_UNSURE + Duration::from_millis(200));
            assert_eq!(read_text(window).as_deref(), Some("last dictation"));
            for mark in MARKS {
                assert!(read(window, format(mark)).is_some(), "{mark}");
            }
        });
    }

    #[test]
    fn a_snippet_gets_the_text_the_user_copied() {
        with_window(|window| {
            user_copies(&[text("mine\r\ntwice")]);
            assert_eq!(super::text().as_deref(), Some("mine\ntwice"));
            // Also while a dictation stands there, and after it.
            offer("dictated", own()).unwrap();
            keys_go_out();
            read_text(window);
            assert_eq!(super::text().as_deref(), Some("mine\ntwice"));
            give_back();
            assert!(wait_until(
                || read_text(window).is_some_and(|text| text.starts_with("mine"))
            ));
            assert_eq!(super::text().as_deref(), Some("mine\ntwice"));
            // A dictation the user wanted there is theirs too.
            copy("last dictation").unwrap();
            assert_eq!(super::text().as_deref(), Some("last dictation"));
            // No text, and too much of it.
            user_copies(&[(u32::from(CF_DIB), vec![1; 64])]);
            assert_eq!(super::text(), None);
            user_copies(&[text(&"a".repeat(LONGEST_TEXT + 1))]);
            assert_eq!(super::text(), None);
        });
    }

    #[test]
    fn a_password_is_never_read_also_after_a_dictation() {
        with_window(|window| {
            let no = 0u32.to_ne_bytes().to_vec();
            let yes = 1u32.to_ne_bytes().to_vec();
            for (mark, value) in MARKS.into_iter().zip([&no, &no, &yes, &yes]) {
                user_copies(&[text("hunter2"), (format(mark), value.clone())]);
                assert_eq!(super::text(), None, "{mark}");
                offer("dictated", own()).unwrap();
                assert_eq!(super::text(), None, "{mark}");
                keys_go_out();
                read_text(window);
                give_back();
                assert!(wait_until(
                    || read_text(window).as_deref() == Some("hunter2")
                ));
                assert_eq!(super::text(), None, "{mark}");
            }
            // An app that only says that its text may be kept.
            user_copies(&[text("fine"), (format(MARKS[0]), yes)]);
            assert_eq!(super::text().as_deref(), Some("fine"));
        });
    }

    #[test]
    fn a_selection_is_read_and_the_clipboard_put_back() {
        with_window(|window| {
            let mine = [text("mine")];
            user_copies(&mine);
            let copies = |formats: Vec<(u32, Vec<u8>)>| {
                move || {
                    user_copies(&formats);
                    Ok(())
                }
            };
            let copied = copied_by(copies(vec![text("the selection")])).unwrap();
            assert_eq!(
                copied,
                Some(Copied {
                    text: "the selection".into(),
                    whole_line: false
                })
            );
            assert_eq!(read_text(window).as_deref(), Some("mine"));
            // Nothing selected, a picture selected, and a line without a
            // selection.
            assert_eq!(copied_by(|| Ok(())).unwrap(), None);
            let picture = vec![(u32::from(CF_DIB), vec![1; 64])];
            assert_eq!(copied_by(copies(picture)).unwrap(), None);
            let line = vec![
                text("a line\r\n"),
                (
                    format("VisualStudioEditorOperationsLineCutCopyClipboardTag"),
                    vec![1],
                ),
            ];
            assert!(copied_by(copies(line)).unwrap().unwrap().whole_line);
            assert_eq!(read_text(window).as_deref(), Some("mine"));
            // Straight after a dictation, what the user had comes back.
            offer("dictated", own()).unwrap();
            keys_go_out();
            read_text(window);
            give_back();
            copied_by(copies(vec![text("the selection")])).unwrap();
            assert_eq!(read_text(window).as_deref(), Some("mine"));
            assert!(copied_by(|| Err("held".into())).is_err());
        });
    }

    #[test]
    fn formats_windows_makes_or_the_owner_keeps_are_left_out() {
        let names = |format: u32| {
            Some(
                match format {
                    0xC001 => "HTML Format",
                    0xC002 => "Preferred DropEffect",
                    0xC003 => "DataObject",
                    0xC004 => "CanIncludeInClipboardHistory",
                    0xC005 => "PNG",
                    _ => return None,
                }
                .to_owned(),
            )
        };
        let [text, ansi, oem, locale] =
            [CF_UNICODETEXT, CF_TEXT, CF_OEMTEXT, CF_LOCALE].map(u32::from);
        let [dib, dibv5, files] = [CF_DIB, CF_DIBV5, CF_HDROP].map(u32::from);
        assert_eq!(
            to_keep(
                &[0xC002, 0xC001, 0xC003, 0xC004, text, locale, ansi, oem],
                names
            ),
            [text, 0xC001, 0xC002]
        );
        // Only the text of an old app.
        assert_eq!(to_keep(&[ansi, locale], names), [ansi, locale]);
        // A picture: the first of the two is the one that was copied. A bitmap
        // handle (2) cannot be copied as bytes.
        assert_eq!(to_keep(&[0xC005, dibv5, 2, dib], names), [0xC005, dibv5]);
        assert_eq!(to_keep(&[2, dib, dibv5], names), [dib]);
        // Private formats and ones without a name.
        assert_eq!(to_keep(&[0x200, 0x300, 0xC009, files], names), [files]);
    }

    #[test]
    fn the_clipboard_comes_back_only_after_the_text_was_read() {
        let keys = Instant::now();
        let after = |ms| keys + Duration::from_millis(ms);
        assert_eq!(due_at(keys, Taken::ByTarget, Some(after(20))), after(500));
        // A slow app.
        assert_eq!(
            due_at(keys, Taken::ByTarget, Some(after(1500))),
            after(1800)
        );
        assert_eq!(due_at(keys, Taken::BySomeone, Some(after(5))), after(1000));
        assert_eq!(reader(true, 7, &[7, 9]), Taken::ByTarget);
        assert_eq!(reader(true, 9, &[7, 9]), Taken::ByTarget);
        assert_eq!(reader(true, 8, &[7, 9]), Taken::BySomeone);
        assert_eq!(reader(true, 0, &[7, 0]), Taken::BySomeone);
        assert_eq!(reader(false, 7, &[7, 9]), Taken::BySomeone);
    }

    #[test]
    fn a_copy_without_a_selection_is_recognised() {
        let page = |json: &str| {
            let units: Vec<u16> = json.encode_utf16().collect();
            vec![(
                "Chromium Web Custom MIME Data Format".to_owned(),
                text_bytes(&units),
            )]
        };
        assert!(is_whole_line(&page(
            "{\"version\":1,\"isFromEmptySelection\":true}"
        )));
        assert!(!is_whole_line(&page(
            "{\"version\":1,\"isFromEmptySelection\":false}"
        )));
        assert!(!is_whole_line(&[]));
    }
}
