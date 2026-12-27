//! A log of what Sonolect does, for a report that the user can read and pass on.
//! Sonolect sends nothing.
//!
//! What may go in is decided by how a line is made: words of the code,
//! numbers, names of hardware, and errors, of which only what cannot be the
//! user's own is kept. There is no way to log a text as it is, so no dictated
//! text, name of a file, title of a window, key or address gets here.
//!
//! A line costs the caller a push on a queue. A thread of its own writes it,
//! to files that are replaced when they are full.

use serde::Serialize;
use std::fmt::Write as _;
use std::fs::{self, File, OpenOptions, TryLockError};
use std::io::{Read, Seek, SeekFrom, Write as _};
use std::path::{Path, PathBuf};
use std::sync::{mpsc, Mutex, MutexGuard, OnceLock, PoisonError};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::plugin::TauriPlugin;
use tauri::{Manager, RunEvent, Runtime};

/// The one that is written, then the ones before it.
const FILES: [&str; 3] = ["sonolect.log", "sonolect.1.log", "sonolect.2.log"];
const MOST_BYTES: u64 = 256 * 1024;
/// There while Sonolect runs, and held by the copy that does.
const RUNNING: &str = "running";
/// How much of the end of the log goes into a report.
const REPORT_BYTES: u64 = 192 * 1024;
const LONGEST_ERROR: usize = 240;
const LONGEST_NAME: usize = 80;
const WRITER: &str = "sonolect-log";

enum Message {
    Line(SystemTime, String),
    /// Answered once everything before it is in the file.
    Written(mpsc::Sender<()>),
    Clear(mpsc::Sender<Result<(), String>>),
}

/// Not there in the command-line modes, which keep no log.
static QUEUE: OnceLock<mpsc::Sender<Message>> = OnceLock::new();
static FOLDER: OnceLock<PathBuf> = OnceLock::new();
static HELD: Mutex<Option<File>> = Mutex::new(None);

fn held() -> MutexGuard<'static, Option<File>> {
    HELD.lock().unwrap_or_else(PoisonError::into_inner)
}

/// One line of the log: `what` happened, and some facts about it.
#[must_use = "a line is only logged by `write`"]
pub struct Line(String);

pub fn line(what: &'static str) -> Line {
    Line(what.to_owned())
}

impl Line {
    fn fact(mut self, name: &str, value: &str) -> Self {
        let quote = if value.contains(' ') { "\"" } else { "" };
        let _ = write!(self.0, "  {name}={quote}{value}{quote}");
        self
    }

    pub fn number(self, name: &'static str, value: impl Into<u64>) -> Self {
        self.fact(name, &value.into().to_string())
    }

    pub fn ms(self, name: &'static str, time: Duration) -> Self {
        self.number(name, time.as_millis() as u64)
    }

    pub fn word(self, name: &'static str, value: &'static str) -> Self {
        self.fact(name, value)
    }

    /// What a part of the computer calls itself.
    pub fn device(self, name: &'static str, value: &str) -> Self {
        self.fact(name, &shortened(&one_line(value), LONGEST_NAME))
    }

    /// An error of Sonolect's own parts: the speech engine, a driver, a file.
    pub fn error(self, error: &str) -> Self {
        self.fact("error", &without_what_is_private(error))
    }

    /// An error that can hold the words of somebody else, such as a server
    /// that repeats what it was sent: only what Sonolect says about it.
    pub fn own_words(self, error: &str) -> Self {
        self.fact("error", &without_what_is_private(&own_part(error)))
    }

    pub fn write(self) {
        if let Some(queue) = QUEUE.get() {
            let _ = queue.send(Message::Line(SystemTime::now(), self.0));
        }
    }
}

fn one_line(text: &str) -> String {
    text.split(|letter: char| letter.is_whitespace() || letter.is_control())
        .filter(|word| !word.is_empty())
        .collect::<Vec<_>>()
        .join(" ")
}

fn shortened(text: &str, most: usize) -> String {
    if text.chars().count() <= most {
        return text.to_owned();
    }
    text.chars().take(most - 1).chain(['…']).collect()
}

/// The number of a system error says enough, in any language.
fn system_error(text: &str) -> Option<&str> {
    let from = text.rfind("(os error ")?;
    let to = text[from..].find(')')?;
    Some(&text[from..=from + to])
}

/// Every error of Sonolect is a sentence of its own, with the words of others
/// after a colon or between brackets.
fn own_part(error: &str) -> String {
    let end = [": ", " (", "\n"]
        .iter()
        .filter_map(|sign| error.find(sign))
        .min()
        .unwrap_or(error.len());
    match system_error(&error[end..]) {
        Some(number) => format!("{} {number}", &error[..end]),
        None => error[..end].to_owned(),
    }
}

/// Takes out what stands between quotation marks. An apostrophe is none.
fn without_quotes(text: &str) -> String {
    let mut kept = String::new();
    let mut end = None;
    let mut before = ' ';
    for letter in text.chars() {
        match end {
            Some(sign) if letter == sign => end = None,
            Some(_) => {}
            None => {
                end = match letter {
                    '"' | '`' => Some(letter),
                    '\'' | '‘' if !before.is_alphanumeric() => {
                        Some(if letter == '‘' { '’' } else { '\'' })
                    }
                    '“' | '„' => Some('”'),
                    '«' => Some('»'),
                    _ => None,
                };
                kept.push(if end.is_some() { '…' } else { letter });
            }
        }
        before = letter;
    }
    kept
}

/// A path or an address: what follows can belong to it, since names of
/// folders have spaces.
fn starts_a_place(word: &str) -> bool {
    let word = word.trim_start_matches(['(', '[', '<']);
    word.contains('\\') || word.contains("://") || word.starts_with('/') || word.starts_with('~')
}

/// The name of a file or a server, an email address, or a key.
fn is_a_name(word: &str) -> bool {
    let word = word.trim_matches(|letter: char| !letter.is_alphanumeric());
    let has_ending = word.rsplit_once('.').is_some_and(|(name, ending)| {
        !name.is_empty()
            && ending.chars().any(char::is_alphabetic)
            && ending.chars().all(char::is_alphanumeric)
    });
    let is_an_address = word.split('.').count() == 4
        && word
            .chars()
            .all(|letter| letter.is_ascii_digit() || ".:".contains(letter));
    let is_a_key = word.len() >= 20 && word.contains(|letter: char| letter.is_ascii_digit());
    has_ending || is_an_address || is_a_key || word.contains(['@', '/', '\\'])
}

/// An error without what can say something about the user. Rather too much is
/// taken out than too little.
fn without_what_is_private(error: &str) -> String {
    let number = system_error(error).unwrap_or_default();
    let others = match number {
        "" => error.to_owned(),
        _ => error.replace(number, " "),
    };
    let text = one_line(&without_quotes(&others));
    let mut kept: Vec<&str> = Vec::new();
    let mut in_a_place = false;
    for word in text.split(' ').filter(|word| !word.is_empty()) {
        if in_a_place || starts_a_place(word) || is_a_name(word) {
            in_a_place = (in_a_place || starts_a_place(word)) && !word.ends_with([':', ';']);
            if kept.last() != Some(&"…") {
                kept.push("…");
            }
        } else {
            kept.push(word);
        }
    }
    let mut said = shortened(&kept.join(" "), LONGEST_ERROR);
    if !number.is_empty() {
        said = format!("{said} {number}");
    }
    said
}

/// Where in the code something stands, without the folders of the computer
/// it was built on.
fn place_in_code(file: &str, line: u32) -> String {
    let parts: Vec<&str> = file.split(['/', '\\']).collect();
    let from = parts
        .iter()
        .rposition(|part| *part == "src")
        .map_or(parts.len() - 1, |at| at.saturating_sub(1));
    format!("{}:{line}", parts[from..].join("/"))
}

/// The day and time in UTC, since the log is read on another computer.
fn utc(time: SystemTime) -> String {
    let since = time.duration_since(UNIX_EPOCH).unwrap_or_default();
    let (seconds, ms) = (since.as_secs(), since.subsec_millis());
    // Days to a date, counted in years that start in March.
    let days = (seconds / 86_400) as i64 + 719_468;
    let era = days.div_euclid(146_097);
    let day_of_era = days.rem_euclid(146_097);
    let year_of_era =
        (day_of_era - day_of_era / 1460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let shifted = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * shifted + 2) / 5 + 1;
    let month = if shifted < 10 {
        shifted + 3
    } else {
        shifted - 9
    };
    let year = year_of_era + era * 400 + i64::from(month <= 2);
    format!(
        "{year:04}-{month:02}-{day:02} {:02}:{:02}:{:02}.{ms:03}",
        seconds / 3600 % 24,
        seconds / 60 % 60,
        seconds % 60
    )
}

/// The files of the log. Only its thread has one.
struct Log {
    folder: PathBuf,
    most_bytes: u64,
    file: Option<(File, u64)>,
    last: String,
    again: u32,
}

impl Log {
    fn new(folder: PathBuf, most_bytes: u64) -> Self {
        Self {
            folder,
            most_bytes,
            file: None,
            last: String::new(),
            again: 0,
        }
    }

    /// Something that goes wrong each second must not push out the rest.
    fn line(&mut self, time: SystemTime, text: String) -> std::io::Result<()> {
        if text == self.last {
            self.again += 1;
            return Ok(());
        }
        self.end_of_the_same(time)?;
        self.append(&format!("{}  {text}\n", utc(time)))?;
        self.last = text;
        Ok(())
    }

    fn end_of_the_same(&mut self, time: SystemTime) -> std::io::Result<()> {
        let again = std::mem::take(&mut self.again);
        if again == 0 {
            return Ok(());
        }
        self.append(&format!("{}  the same again  times={again}\n", utc(time)))
    }

    fn append(&mut self, text: &str) -> std::io::Result<()> {
        if self
            .file
            .as_ref()
            .is_some_and(|(_, bytes)| bytes + text.len() as u64 > self.most_bytes)
        {
            self.turn()?;
        }
        if self.file.is_none() {
            crate::local_history::create_private_dir(&self.folder)?;
            let file = open_private(&self.folder.join(FILES[0]))?;
            let bytes = file.metadata()?.len();
            self.file = Some((file, bytes));
        }
        if let Some((file, bytes)) = &mut self.file {
            file.write_all(text.as_bytes())?;
            *bytes += text.len() as u64;
        }
        Ok(())
    }

    /// Starts a new file. The oldest one goes.
    fn turn(&mut self) -> std::io::Result<()> {
        // Closed first: Windows does not rename an open file.
        self.file = None;
        for at in (1..FILES.len()).rev() {
            let from = self.folder.join(FILES[at - 1]);
            if from.exists() {
                fs::rename(from, self.folder.join(FILES[at]))?;
            }
        }
        Ok(())
    }

    fn clear(&mut self) -> std::io::Result<()> {
        self.file = None;
        self.last.clear();
        self.again = 0;
        for name in FILES {
            match fs::remove_file(self.folder.join(name)) {
                Err(error) if error.kind() != std::io::ErrorKind::NotFound => return Err(error),
                _ => {}
            }
        }
        Ok(())
    }

    fn obey(&mut self, message: Message) {
        match message {
            // A full disk is no reason to stop, and there is nobody to tell.
            Message::Line(time, text) => {
                let _ = self.line(time, text);
            }
            Message::Written(done) => {
                let _ = self.end_of_the_same(SystemTime::now());
                let _ = done.send(());
            }
            Message::Clear(done) => {
                let cleared = self
                    .clear()
                    .map_err(|error| format!("The log could not be deleted: {error}"));
                let _ = done.send(cleared);
            }
        }
    }
}

fn open_private(path: &Path) -> std::io::Result<File> {
    let mut options = OpenOptions::new();
    // Reading too: Windows does not lock a file that is only added to.
    options.append(true).read(true).create(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    options.open(path)
}

/// The end of the log, from the start of a line.
fn last_lines(folder: &Path, most: u64) -> String {
    let mut text = String::new();
    let mut left = most;
    for name in FILES {
        if left == 0 {
            break;
        }
        let Ok(mut file) = File::open(folder.join(name)) else {
            continue;
        };
        let bytes = file.metadata().map_or(0, |found| found.len());
        let _ = file.seek(SeekFrom::Start(bytes.saturating_sub(left)));
        let mut read = Vec::new();
        let _ = file.take(left).read_to_end(&mut read);
        let mut part = String::from_utf8_lossy(&read).into_owned();
        if bytes > left {
            part = part
                .split_once('\n')
                .map_or("", |(_, rest)| rest)
                .to_owned();
        }
        text.insert_str(0, &part);
        left = left.saturating_sub(bytes);
    }
    text
}

/// Whether the copy before this one ended without saying so. `None`: another
/// copy runs, and the mark is its own.
fn hold(folder: &Path) -> std::io::Result<Option<(File, bool)>> {
    let path = folder.join(RUNNING);
    let was_there = path.exists();
    let file = open_private(&path)?;
    match file.try_lock() {
        Ok(()) => Ok(Some((file, was_there))),
        Err(TryLockError::WouldBlock) => Ok(None),
        Err(TryLockError::Error(error)) => Err(error),
    }
}

fn start(folder: PathBuf) -> std::io::Result<()> {
    crate::local_history::create_private_dir(&folder)?;
    let (queue, waiting) = mpsc::channel();
    let mut log = Log::new(folder.clone(), MOST_BYTES);
    std::thread::Builder::new()
        .name(WRITER.to_owned())
        .spawn(move || {
            while let Ok(message) = waiting.recv() {
                log.obey(message);
            }
        })?;
    let _ = QUEUE.set(queue);
    let holding = hold(&folder);
    let _ = FOLDER.set(folder);
    Line(format!("start  version={}", env!("CARGO_PKG_VERSION"))).write();
    if let Ok(Some((mark, was_there))) = holding {
        *held() = Some(mark);
        if was_there {
            line("the last run did not end by itself").write();
        }
    }
    Ok(())
}

/// Waits until everything so far is in the file, but not for long.
fn written(patience: Duration) {
    let Some(queue) = QUEUE.get() else { return };
    let (done, wait) = mpsc::channel();
    if queue.send(Message::Written(done)).is_ok() {
        let _ = wait.recv_timeout(patience);
    }
}

fn end() {
    line("end").write();
    written(Duration::from_millis(500));
    if let (Some(mark), Some(folder)) = (held().take(), FOLDER.get()) {
        drop(mark);
        let _ = fs::remove_file(folder.join(RUNNING));
    }
}

/// Notes where the code gave up. Not what it said: that can hold a piece of
/// the text it was working on.
fn watch_panics() {
    let before = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |panic| {
        let thread = std::thread::current();
        if let Some(place) = panic.location() {
            line("panic")
                .fact("at", &place_in_code(place.file(), place.line()))
                .fact("thread", thread.name().unwrap_or("?"))
                .write();
        }
        // It may be the last thing this process does.
        if thread.name() != Some(WRITER) {
            written(Duration::from_millis(300));
        }
        before(panic);
    }));
}

/// A plugin, as the bubble's hooks are: see `bubble::init`. Registered before
/// the others, so that what they do is in the log.
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::new("sonolect-diagnostics")
        .setup(|app, _api| {
            // Without a log, Sonolect works as well.
            if let Ok(folder) = app.path().app_log_dir() {
                if start(folder).is_ok() {
                    watch_panics();
                    std::thread::spawn(note_computer);
                }
            }
            Ok(())
        })
        .on_event(|_, event| {
            if let RunEvent::Exit = event {
                end();
            }
        })
        .build()
}

fn note_computer() {
    line("computer")
        .device("system", &system())
        .word("processor", std::env::consts::ARCH)
        .number("cores", num_cpus::get_physical() as u64)
        .number("threads", num_cpus::get() as u64)
        .device("webview", &webview())
        .write();
}

fn webview() -> String {
    tauri::webview_version().unwrap_or_else(|_| "unknown".to_owned())
}

#[cfg(target_os = "windows")]
fn system() -> String {
    use windows_sys::core::w;
    use windows_sys::Win32::System::Registry::{
        RegGetValueW, HKEY_LOCAL_MACHINE, RRF_RT_REG_DWORD, RRF_RT_REG_SZ,
    };
    const KEY: *const u16 = w!("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion");
    let mut build = [0_u16; 16];
    let mut bytes = std::mem::size_of_val(&build) as u32;
    let mut update = 0_u32;
    let mut four = 4_u32;
    // SAFETY: the names are constants that end with a zero, and Windows is
    // told how much room each value has.
    unsafe {
        RegGetValueW(
            HKEY_LOCAL_MACHINE,
            KEY,
            w!("CurrentBuildNumber"),
            RRF_RT_REG_SZ,
            std::ptr::null_mut(),
            build.as_mut_ptr().cast(),
            &mut bytes,
        );
        RegGetValueW(
            HKEY_LOCAL_MACHINE,
            KEY,
            w!("UBR"),
            RRF_RT_REG_DWORD,
            std::ptr::null_mut(),
            (&raw mut update).cast(),
            &mut four,
        );
    }
    let build = String::from_utf16_lossy(&build);
    windows_name(build.trim_matches('\0'), update)
}

/// Windows 11 still calls itself version 10: the build tells.
#[cfg(any(target_os = "windows", test))]
fn windows_name(build: &str, update: u32) -> String {
    let name = match build.parse::<u32>() {
        Ok(22_000..) => "Windows 11",
        Ok(_) => "Windows 10",
        Err(_) => return "Windows".to_owned(),
    };
    format!("{name} build {build}.{update}")
}

#[cfg(target_os = "macos")]
fn system() -> String {
    let version = std::process::Command::new("sw_vers")
        .arg("-productVersion")
        .output()
        .map(|said| String::from_utf8_lossy(&said.stdout).trim().to_owned());
    format!("macOS {}", version.unwrap_or_default())
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
fn system() -> String {
    let about = fs::read_to_string("/etc/os-release").unwrap_or_default();
    about
        .lines()
        .find_map(|line| line.strip_prefix("PRETTY_NAME="))
        .map_or("Linux", |name| name.trim_matches('"'))
        .to_owned()
}

#[derive(Serialize)]
pub struct Report {
    text: String,
    /// For the name of the file it is saved in.
    day: String,
}

/// What the user can pass on, after reading it.
#[tauri::command(async)]
pub fn diagnostics_report() -> Result<Report, String> {
    let folder = FOLDER.get().ok_or("There is no log on this computer.")?;
    written(Duration::from_secs(2));
    let now = utc(SystemTime::now());
    Ok(Report {
        text: format!(
            "Sonolect {version}, {}, {}\nReport made {} UTC. All times are in UTC.\n\n{}",
            system(),
            std::env::consts::ARCH,
            &now[..16],
            last_lines(folder, REPORT_BYTES),
            version = env!("CARGO_PKG_VERSION"),
        ),
        day: now[..10].to_owned(),
    })
}

#[tauri::command(async)]
pub fn diagnostics_clear() -> Result<(), String> {
    // Without a log, there is nothing to delete.
    let Some(queue) = QUEUE.get() else {
        return Ok(());
    };
    let (done, wait) = mpsc::channel();
    let _ = queue.send(Message::Clear(done));
    wait.recv_timeout(Duration::from_secs(5))
        .map_err(|_| "The log could not be deleted: it is in use".to_owned())?
}

/// Whether the page may use this word in the log: a name of the code, or a
/// line of it.
fn is_plain(word: &str) -> bool {
    (1..=48).contains(&word.len())
        && word
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"._-:".contains(&b))
}

/// Something went wrong for the page: `place` is the command it called, or
/// the part of the page.
#[tauri::command(async)]
pub fn diagnostics_note(place: String, error: String) {
    if is_plain(&place) {
        line("problem").fact("in", &place).own_words(&error).write();
    }
}

/// No dictation has more steps than this.
const MOST_STEPS: usize = 12;

/// How long each step of a dictation took, by the names the page has for them.
fn steps_line(ended: &str, steps: &[(String, u64)]) -> Option<Line> {
    if !is_plain(ended) || steps.len() > MOST_STEPS {
        return None;
    }
    let mut dictation = line("dictation").fact("ended", ended);
    for (step, ms) in steps {
        if !is_plain(step) {
            return None;
        }
        dictation = dictation.fact(&format!("{step}_ms"), &ms.to_string());
    }
    Some(dictation)
}

#[tauri::command(async)]
pub fn diagnostics_steps(ended: String, steps: Vec<(String, u64)>) {
    if let Some(line) = steps_line(&ended, &steps) {
        line.write();
    }
}

/// The kind of a notice the user saw: a word of the code, and not its text.
#[tauri::command(async)]
pub fn diagnostics_notice(kind: String) {
    if is_plain(&kind) {
        line("notice").fact("kind", &kind).write();
    }
}

/// What opens a folder or a page of the system for the user.
pub fn opened_by_system(what: &std::ffi::OsStr) -> std::process::Command {
    #[cfg(target_os = "windows")]
    let program =
        PathBuf::from(std::env::var_os("SystemRoot").unwrap_or_else(|| r"C:\Windows".into()))
            .join("explorer.exe");
    #[cfg(target_os = "macos")]
    let program = "/usr/bin/open";
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let program = "xdg-open";
    let mut command = std::process::Command::new(program);
    command.arg(what);
    command
}

/// Shows the folder of the log. The page cannot choose another one.
#[tauri::command(async)]
pub fn diagnostics_open_folder() -> Result<(), String> {
    let folder = FOLDER.get().ok_or("There is no log on this computer.")?;
    opened_by_system(folder.as_os_str())
        .spawn()
        .map(|_| ())
        .map_err(|_| "The folder of the log could not be opened.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAID: &str = "Ada Lovelace meets the bank on Monday";

    fn at(seconds: u64) -> SystemTime {
        UNIX_EPOCH + Duration::from_secs(seconds)
    }

    #[test]
    fn the_steps_of_a_dictation_are_words_of_the_code_and_numbers() {
        let steps = |list: &[(&str, u64)]| -> Vec<(String, u64)> {
            list.iter()
                .map(|(step, ms)| ((*step).to_owned(), *ms))
                .collect()
        };
        assert_eq!(
            steps_line("inserted", &steps(&[("speechModel", 420), ("paste", 35)]))
                .unwrap()
                .0,
            "dictation  ended=inserted  speechModel_ms=420  paste_ms=35"
        );
        // A text does not get in by this way either.
        assert!(steps_line(SAID, &[]).is_none());
        assert!(steps_line("inserted", &steps(&[(SAID, 1)])).is_none());
        assert!(steps_line("inserted", &steps(&[("paste", 1); 13])).is_none());
    }

    #[test]
    fn the_system_gets_the_folder_as_it_is() {
        let folder = std::ffi::OsStr::new("logs of Ada & /select,x");
        let command = opened_by_system(folder);
        assert_eq!(command.get_args().collect::<Vec<_>>(), [folder]);
    }

    #[test]
    fn a_line_says_what_happened_and_the_facts() {
        let made = line("model loaded")
            .word("on", "graphics card")
            .ms("ms", Duration::from_millis(850))
            .device("card", "Example\n  Card 4070")
            .0;
        assert_eq!(
            made,
            "model loaded  on=\"graphics card\"  ms=850  card=\"Example Card 4070\""
        );
    }

    #[test]
    fn errors_lose_what_is_the_users_own() {
        for (error, kept) in [
            // Paths, with spaces in the names of folders.
            (
                r"Cannot read C:\Users\Ada Lovelace\My plan.wav: access denied",
                "Cannot read … access denied",
            ),
            ("Cannot read /home/ada/My plan.wav", "Cannot read …"),
            ("Could not delete plan.wav", "Could not delete …"),
            // Quotation marks of several languages, and apostrophes.
            (
                "There is no “Ada's list” and no \"plan\"",
                "There is no … and no …",
            ),
            ("Impossible d'ouvrir « Mon plan »", "Impossible d'ouvrir …"),
            ("It doesn't work", "It doesn't work"),
            ("unknown field 'my notes', sorry", "unknown field …, sorry"),
            // Addresses, people and keys.
            (
                "No answer from https://ada:secret@example.com/v1?key=1",
                "No answer from …",
            ),
            ("No answer from 192.168.1.20:11434", "No answer from …"),
            ("ada@example.com is unknown", "… is unknown"),
            (
                "The key sk-or-v1-0123456789abcdef is bad",
                "The key … is bad",
            ),
            // What helps stays.
            (
                "Failed to create a Whisper context.",
                "Failed to create a Whisper context.",
            ),
            (
                "ErrorDeviceLost after 2.5 seconds",
                "ErrorDeviceLost after 2.5 seconds",
            ),
            (
                "Cannot save recording: disk is full (os error 112)",
                "Cannot save recording: disk is full (os error 112)",
            ),
        ] {
            assert_eq!(without_what_is_private(error), kept, "{error}");
        }
    }

    #[test]
    fn the_words_of_others_stay_out() {
        for error in [
            format!("The text model server refused: {SAID}"),
            format!("The provider rejected this API key. ({SAID})"),
            format!("The page failed\n{SAID}"),
        ] {
            let made = line("problem").own_words(&error).0;
            assert!(!made.contains("Ada"), "{made}");
            assert!(made.contains("The "), "{made}");
        }
        assert_eq!(
            line("problem")
                .own_words("Cannot save recording: Zugriff verweigert (os error 5)")
                .0,
            "problem  error=\"Cannot save recording (os error 5)\""
        );
        let long = without_what_is_private(&"word ".repeat(500));
        assert_eq!(long.chars().count(), LONGEST_ERROR);
    }

    #[test]
    fn a_panic_says_where_and_not_on_whose_computer() {
        for (file, place) in [
            (r"src\streaming.rs", "src/streaming.rs:12"),
            (
                r"C:\Users\Ada\.cargo\registry\src\index-1\whisper-rs-0.16.0\src\state.rs",
                "whisper-rs-0.16.0/src/state.rs:12",
            ),
            (
                "/rustc/0a1b2c/library/core/src/str/mod.rs",
                "core/src/str/mod.rs:12",
            ),
            ("/home/ada/build.rs", "build.rs:12"),
        ] {
            assert_eq!(place_in_code(file, 12), place);
        }
    }

    #[test]
    fn tells_the_time() {
        assert_eq!(utc(UNIX_EPOCH), "1970-01-01 00:00:00.000");
        assert_eq!(utc(at(951_782_400)), "2000-02-29 00:00:00.000");
        assert_eq!(utc(at(1_798_761_599)), "2026-12-31 23:59:59.000");
        assert_eq!(utc(at(1_798_761_600)), "2027-01-01 00:00:00.000");
    }

    #[test]
    fn full_files_make_room_and_the_end_can_be_read() {
        let folder = tempfile::tempdir().unwrap();
        let mut log = Log::new(folder.path().to_path_buf(), 400);
        for number in 0..60 {
            log.line(at(number), format!("line {number}")).unwrap();
        }
        let size = |name: &str| fs::metadata(folder.path().join(name)).unwrap().len();
        assert!(FILES.iter().all(|name| (1..=400).contains(&size(name))));
        assert_eq!(fs::read_dir(folder.path()).unwrap().count(), FILES.len());

        let all = last_lines(folder.path(), 10_000);
        assert!(all.ends_with("line 59\n") && !all.contains("line 1\n"));
        let numbers: Vec<u32> = all
            .lines()
            .map(|line| line.rsplit(' ').next().unwrap().parse().unwrap())
            .collect();
        assert!(numbers.is_sorted(), "{numbers:?}");

        let end = last_lines(folder.path(), 500);
        assert!(end.len() <= 500 && end.starts_with("1970-") && all.ends_with(&end));

        log.clear().unwrap();
        assert_eq!(last_lines(folder.path(), 10_000), "");
        log.line(at(1), "line 1".to_owned()).unwrap();
        assert_eq!(last_lines(folder.path(), 10_000).lines().count(), 1);
    }

    #[test]
    fn the_same_line_is_counted() {
        let folder = tempfile::tempdir().unwrap();
        let mut log = Log::new(folder.path().to_path_buf(), MOST_BYTES);
        for text in ["a", "b", "b", "b", "c"] {
            log.line(at(0), text.to_owned()).unwrap();
        }
        let lines = last_lines(folder.path(), 10_000);
        let said: Vec<&str> = lines.lines().map(|line| &line[25..]).collect();
        assert_eq!(said, ["a", "b", "the same again  times=2", "c"]);
    }

    #[test]
    fn knows_how_the_last_run_ended() {
        let folder = tempfile::tempdir().unwrap();
        let (first, ended_badly) = hold(folder.path()).unwrap().unwrap();
        assert!(!ended_badly);
        // A second copy beside it is no bad end.
        assert!(hold(folder.path()).unwrap().is_none());
        drop(first);
        let (second, ended_badly) = hold(folder.path()).unwrap().unwrap();
        assert!(ended_badly);
        drop(second);
        fs::remove_file(folder.path().join(RUNNING)).unwrap();
        assert!(!hold(folder.path()).unwrap().unwrap().1);
    }

    #[test]
    fn the_page_names_places_and_nothing_else() {
        assert!(is_plain("capture_finish"));
        assert!(is_plain("index-Ab3.js:12:3456"));
        assert!(!is_plain("Ada Lovelace"));
        assert!(!is_plain(""));
        assert!(!is_plain(&"a".repeat(49)));
    }

    #[test]
    fn names_windows_as_people_do() {
        assert_eq!(windows_name("26100", 4061), "Windows 11 build 26100.4061");
        assert_eq!(windows_name("19045", 1), "Windows 10 build 19045.1");
        assert_eq!(windows_name("", 0), "Windows");
    }
}
