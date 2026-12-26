//! The voices of the reader: which there are, the download of the natural
//! ones, and the reading itself.
//!
//! One thread speaks, for the page and for an audio file alike: a voice takes
//! much of the processor and, for a natural one, some 400 MB of memory. Jobs
//! are done in the order asked; those of an audio file wait while the page
//! wants something, so listening goes on during a long export. The model is
//! put away after some minutes without work.
//!
//! What is read never leaves this module but as sound: no log, no error and
//! no file name holds a word of it, except the title given to an export.
use super::{
    compact_audio::OpusWriter,
    local_history,
    model_download::{self, DownloadError},
    natural_voice::{self, NaturalVoice},
    resample::StreamResampler,
    system_voice::{self, Sound},
};
use serde::Serialize;
use std::{
    collections::VecDeque,
    ffi::OsStr,
    fs, io,
    panic::{catch_unwind, AssertUnwindSafe},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering::SeqCst},
        mpsc, Arc, Condvar, Mutex, MutexGuard, OnceLock, TryLockError,
    },
    time::{Duration, Instant},
};
use tauri::{Emitter, Manager};

const CANCELLED: &str = "Reading was cancelled.";
const DOWNLOAD_CANCELLED: &str = "The voice download was cancelled.";
const EXPORT_CANCELLED: &str = "The export was cancelled.";
const DOWNLOAD_RUNNING: &str = "A voice download is already running.";
const EXPORT_RUNNING: &str = "An export is already running.";
const UNKNOWN: &str = "This voice does not exist. Choose another voice.";
const NOT_SAID: &str = "This voice could not read a sentence. Try again or choose another voice.";
const OTHER_LANGUAGE: &str = "This voice cannot read this language. Choose another voice.";
const NOT_OFFERED: &str = "The natural voices are not available yet.";
const STOPPED: &str = "The voice stopped working. Try again.";
const TOO_LONG: &str = "This text is too long to be read at once.";
const NOTHING: &str = "There is nothing to read in this text.";
const NOT_REMOVED: &str = "The downloaded voices could not be deleted.";
const NOT_SAVED: &str = "The audio file could not be saved in the Downloads folder.";

/// The ids of the voices start with the engine they belong to.
const NATURAL: &str = "natural:";
const SYSTEM: &str = "system:";

/// Whether the app offers the natural voices for download: on Windows, where
/// they were tested. The tests that run everywhere only have made-up files, so
/// before another system is added, `real_voices_speak` has to run there with the
/// real ones, and somebody has to listen to every sound it writes
/// (docs/release.md, "Downloadable models"). Where they are not offered, a voice
/// that is installed already still reads.
const NATURAL_VOICES_ARE_READY: bool = cfg!(windows);
/// Set to 1, this copy offers them all the same, for that test.
const OFFER_NATURAL_VOICES: &str = "SONOLECT_NATURAL_VOICES";

/// Without work for this long, the model leaves the memory.
const IDLE: Duration = Duration::from_secs(5 * 60);
/// The page asks for some 300 characters at a time.
const MOST_CHARACTERS: usize = 12_000;

const PAUSE_MS: u64 = 250;
/// Between the parts of a sentence that is too long for its voice.
const SHORT_PAUSE_MS: u64 = 120;
/// For a sentence with nothing to say, such as "* * *".
const NOTHING_MS: u64 = 300;
/// What stays of the silence a voice leaves around its words.
const MARGIN_MS: u64 = 60;
/// Quieter than this is silence: about -44 dB.
const SILENCE: u16 = 200;
/// Until a voice made a sound.
const USUAL_RATE: u32 = natural_voice::RATE;

/// The first try at a text always sounds the same.
const FIRST_SEED: u64 = 42;

/// The rate and the bitrate of an exported file, for one voice.
const FILE_RATE: u32 = 24_000;
const FILE_BITRATE: i32 = 32_000;
/// A long export is not lost for a sentence that went wrong.
const TRIES: usize = 3;
/// When so many went wrong before one was heard, the voice does not work, and
/// the rest of the book would be a silence too.
const MOST_FAILED_AT_FIRST: usize = 5;

/// A file that was not touched for longer than this belongs to nobody, whatever
/// process has the number in its name.
const PASSING_AGE: Duration = Duration::from_secs(24 * 3600);

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// `None` while somebody else holds it.
fn try_lock(mutex: &Mutex<()>) -> Option<MutexGuard<'_, ()>> {
    match mutex.try_lock() {
        Ok(guard) => Some(guard),
        Err(TryLockError::Poisoned(poisoned)) => Some(poisoned.into_inner()),
        Err(TryLockError::WouldBlock) => None,
    }
}

/// Why there is no sound.
#[derive(Debug, PartialEq)]
pub enum Failure {
    Cancelled,
    /// This try went wrong; another one may not.
    Unusable,
    Broken(String),
}

/// Asked again and again while a voice speaks.
type Stopped<'a> = &'a (dyn Fn() -> bool + Sync);

/// A voice ready to speak. Small, so that everything around it can be tested
/// with a made-up one.
trait Speaker {
    /// The sentence as this voice should get it, in parts it can say in one
    /// go. Nothing when there is nothing to say.
    fn prepare(&self, sentence: &str) -> Vec<String>;

    /// Says one part. Another seed gives another try at it.
    fn say(&mut self, part: &str, seed: u64, stopped: Stopped) -> Result<Sound, Failure>;

    /// Whether it may lose its way, skip words or babble on. A voice that
    /// cannot says a text the same way each time: there is no second try, and
    /// the length of its sound proves nothing.
    fn can_stray(&self) -> bool {
        true
    }
}

/// Where the voices come from.
trait Engine {
    /// Makes a voice ready, with what is in the memory already if it can.
    fn voice(&mut self, id: &str) -> Result<&mut dyn Speaker, String>;

    /// Frees the memory.
    fn unload(&mut self);
}

impl Speaker for NaturalVoice {
    fn prepare(&self, sentence: &str) -> Vec<String> {
        NaturalVoice::prepare(self, sentence)
    }

    fn say(&mut self, part: &str, seed: u64, stopped: Stopped) -> Result<Sound, Failure> {
        let samples = NaturalVoice::say(self, part, seed, stopped)?;
        Ok(Sound {
            rate: natural_voice::RATE,
            samples,
        })
    }
}

/// A voice of the system says figures and abbreviations by itself, in its own
/// language, so it gets the sentence as it is written.
struct SystemSpeaker {
    id: String,
    voice: system_voice::Voice,
    /// Where macOS writes a sound for a moment.
    folder: PathBuf,
}

impl Speaker for SystemSpeaker {
    fn prepare(&self, sentence: &str) -> Vec<String> {
        vec![sentence.trim().into()]
    }

    fn say(&mut self, part: &str, _seed: u64, _stopped: Stopped) -> Result<Sound, Failure> {
        match self.voice.speak(part, 1.0, &self.folder) {
            Err(error) if error == system_voice::EMPTY => Ok(silence(0)),
            sound => sound.map_err(Failure::Broken),
        }
    }

    fn can_stray(&self) -> bool {
        false
    }
}

/// So many milliseconds without a sound.
fn silence(ms: u64) -> Sound {
    Sound {
        rate: USUAL_RATE,
        samples: vec![0; (ms * u64::from(USUAL_RATE) / 1000) as usize],
    }
}

/// The voices of this device.
struct Installed {
    /// Of the downloaded voices, and of what has to be a file for a moment.
    folders: [PathBuf; 2],
    natural: Option<(NaturalVoice, Instant)>,
    system: Option<SystemSpeaker>,
}

impl Installed {
    fn natural(&mut self, id: &str) -> Result<&mut dyn Speaker, String> {
        let voice = natural_voice::Voice::parse(id).ok_or(UNKNOWN)?;
        let folder = &self.folders[0];
        // The model of another language goes before the next one comes: there
        // is not always room for both.
        let (loaded, used) = match self.natural.take() {
            Some((mut loaded, _)) if loaded.voice().tag() == voice.tag() => {
                loaded.change(voice, folder)?;
                (loaded, Instant::now())
            }
            other => {
                drop(other);
                (NaturalVoice::load(voice, folder)?, Instant::now())
            }
        };
        Ok(&mut self.natural.insert((loaded, used)).0)
    }

    fn system(&mut self, id: &str) -> Result<&mut dyn Speaker, String> {
        let is_idle = |(_, used): &(NaturalVoice, Instant)| used.elapsed() > IDLE;
        if self.natural.as_ref().is_some_and(is_idle) {
            self.natural = None;
        }
        let speaker = match self.system.take() {
            Some(speaker) if speaker.id == id => speaker,
            _ => SystemSpeaker {
                id: id.into(),
                voice: system_voice::Voice::open(id)?,
                folder: self.folders[1].clone(),
            },
        };
        Ok(self.system.insert(speaker))
    }
}

impl Engine for Installed {
    fn voice(&mut self, id: &str) -> Result<&mut dyn Speaker, String> {
        if let Some(id) = id.strip_prefix(NATURAL) {
            self.natural(id)
        } else if let Some(id) = id.strip_prefix(SYSTEM) {
            self.system(id)
        } else {
            Err(UNKNOWN.into())
        }
    }

    fn unload(&mut self) {
        self.natural = None;
        self.system = None;
    }
}

/// When a sentence is heard. The pause after it belongs to none.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
struct Timing {
    start_ms: u64,
    end_ms: u64,
}

/// The sound of some sentences.
#[derive(Debug, PartialEq)]
struct Speech {
    sound: Sound,
    sentences: Vec<Timing>,
    /// How many sentences are heard, and how many have words but are not.
    heard: usize,
    left_out: usize,
}

impl Speech {
    fn duration_ms(&self) -> u64 {
        self.sound.samples.len() as u64 * 1000 / u64::from(self.sound.rate)
    }

    /// What the page takes: the length of the table, the table, a WAV file.
    fn into_bytes(self) -> Vec<u8> {
        #[derive(Serialize)]
        #[serde(rename_all = "camelCase")]
        struct Table {
            duration_ms: u64,
            sentences: Vec<Timing>,
            /// There were words, and no sound for any of them: most voices
            /// leave out the letters of another alphabet. The page decides,
            /// as it may be a quotation in a book this voice can read.
            is_unsaid: bool,
        }
        let table = Table {
            duration_ms: self.duration_ms(),
            is_unsaid: self.heard == 0 && self.left_out > 0,
            sentences: self.sentences,
        };
        let table = serde_json::to_vec(&table).expect("numbers become JSON");
        let mut bytes = (table.len() as u32).to_le_bytes().to_vec();
        bytes.extend(table);
        bytes.extend(system_voice::wav(self.sound.rate, &self.sound.samples));
        bytes
    }
}

/// Says the sentences one after the other: that is what makes their times
/// exact.
fn speak(
    speaker: &mut dyn Speaker,
    sentences: &[String],
    stopped: Stopped,
) -> Result<Speech, Failure> {
    let mut spoken = Vec::with_capacity(sentences.len());
    let mut with_words = 0;
    for sentence in sentences {
        let mut parts = vec![];
        if super::spoken_text::is_sayable(sentence) {
            with_words += 1;
            for part in speaker.prepare(sentence) {
                parts.push(say_well(speaker, &part, stopped)?);
            }
        }
        parts.retain(|part| !part.samples.is_empty());
        spoken.push(parts);
    }
    if stopped() {
        return Err(Failure::Cancelled);
    }
    let heard = spoken.iter().filter(|parts| !parts.is_empty()).count();
    let first = spoken.iter().flatten().next();
    let rate = first.map_or(USUAL_RATE, |sound| sound.rate);
    let count = |ms: u64| (ms * u64::from(rate) / 1000) as usize;
    let mut samples: Vec<i16> = vec![];
    let ms = |samples: &Vec<i16>| samples.len() as u64 * 1000 / u64::from(rate);
    let mut timings = Vec::with_capacity(sentences.len());
    for parts in &spoken {
        let start_ms = ms(&samples);
        for (at, part) in parts.iter().enumerate() {
            if at > 0 {
                samples.resize(samples.len() + count(SHORT_PAUSE_MS), 0);
            }
            samples.extend(&part.samples);
        }
        if parts.is_empty() {
            samples.resize(samples.len() + count(NOTHING_MS), 0);
        }
        timings.push(Timing {
            start_ms,
            end_ms: ms(&samples),
        });
        if !parts.is_empty() {
            samples.resize(samples.len() + count(PAUSE_MS), 0);
        }
    }
    Ok(Speech {
        sound: Sound { rate, samples },
        sentences: timings,
        heard,
        left_out: with_words - heard,
    })
}

/// Says a part, and once more in another way if the result cannot be right.
fn say_well(speaker: &mut dyn Speaker, part: &str, stopped: Stopped) -> Result<Sound, Failure> {
    // A new number each time: when the page asks again for a text that went
    // wrong, it must not get the same two tries.
    static OTHER_SEED: AtomicU64 = AtomicU64::new(FIRST_SEED + 1);
    let can_stray = speaker.can_stray();
    let tries: &[bool] = if can_stray { &[true, false] } else { &[true] };
    for is_first in tries {
        if stopped() {
            return Err(Failure::Cancelled);
        }
        let seed = match is_first {
            true => FIRST_SEED,
            false => OTHER_SEED.fetch_add(1, SeqCst),
        };
        match speaker.say(part, seed, stopped) {
            Ok(sound) => {
                let sound = trimmed(sound);
                let is_right = if can_stray {
                    is_plausible(&sound, part)
                } else {
                    !is_missing(&sound, part)
                };
                if is_right {
                    return Ok(sound);
                }
            }
            Err(Failure::Unusable) => {}
            Err(failure) => return Err(failure),
        }
    }
    Err(Failure::Unusable)
}

/// Cuts the silence around the words, which every voice leaves longer or
/// shorter. A sound that is all silence becomes empty.
fn trimmed(mut sound: Sound) -> Sound {
    let is_heard = |sample: &i16| sample.unsigned_abs() > SILENCE;
    let margin = (MARGIN_MS * u64::from(sound.rate) / 1000) as usize;
    let first = sound.samples.iter().position(is_heard);
    let last = sound.samples.iter().rposition(is_heard);
    let (Some(first), Some(last)) = (first, last) else {
        sound.samples.clear();
        return sound;
    };
    sound.samples.truncate(last + 1 + margin);
    sound.samples.drain(..first.saturating_sub(margin));
    sound
}

/// Whether there is no sound for a text that has one with every voice. Many
/// have none for the letters of another alphabet.
fn is_missing(sound: &Sound, text: &str) -> bool {
    sound.samples.is_empty() && text.chars().any(is_latin_or_digit)
}

/// Whether the sound is about as long as its text. People say 12 to 18
/// letters a second; a voice that lost its way skips words or babbles on.
fn is_plausible(sound: &Sound, text: &str) -> bool {
    if sound.samples.is_empty() {
        return !is_missing(sound, text);
    }
    // What is not a letter may be read as a word or two: "€", "1984".
    let weight = |c: char| match c {
        c if c.is_whitespace() => 0,
        // One sign of Chinese or Japanese is a syllable or more.
        '\u{2e80}'.. if c.is_alphabetic() => 3,
        c if c.is_alphabetic() => 1,
        _ => 10,
    };
    let letters = text.chars().filter(|c| c.is_alphabetic()).count();
    let most = text.chars().map(weight).sum::<usize>();
    let seconds = sound.samples.len() as f64 / f64::from(sound.rate);
    (letters as f64 / 35.0..=3.0 + most as f64 / 5.0).contains(&seconds)
}

fn is_latin_or_digit(c: char) -> bool {
    c.is_ascii_alphanumeric() || ('\u{c0}'..='\u{24f}').contains(&c) && c.is_alphabetic()
}

type Answer = Box<dyn FnOnce(Result<Speech, String>) + Send>;

/// Who wants the sound, and so who may stop it.
#[derive(Clone, Copy)]
enum For {
    /// The page, with its generation.
    Listening(u64),
    File,
}

struct Job {
    voice: String,
    sentences: Vec<String>,
    wanted: For,
    answer: Answer,
}

/// A job, and how often everything had been stopped when it came.
struct Asked {
    job: Job,
    stops: u64,
}

#[derive(Default)]
struct Waiting {
    listening: VecDeque<Asked>,
    file: VecDeque<Asked>,
    /// To do with no voice in the memory, before anything else.
    alone: Vec<Box<dyn FnOnce() + Send>>,
}

/// Where the commands leave their jobs and the speaking thread finds them.
#[derive(Default)]
struct Desk {
    waiting: Mutex<Waiting>,
    changed: Condvar,
    /// The generations before this one are cancelled. It outlives a reload of
    /// the page.
    first_wanted: AtomicU64,
    /// How often everything was stopped. The generations cannot tell: a sample
    /// of a voice has a higher one than any reading.
    stops: AtomicU64,
    file_cancelled: AtomicBool,
    /// Held while an audio file is made: one at a time.
    exporting: Mutex<()>,
}

enum Next {
    Job(Asked),
    Alone(Box<dyn FnOnce() + Send>),
    Idle,
}

impl Desk {
    /// A desk with its thread. The engine is made on that thread: some voices
    /// must not leave the one they were opened on.
    fn open<E: Engine>(idle: Duration, engine: impl FnOnce() -> E + Send + 'static) -> Arc<Self> {
        let desk = Arc::new(Self::default());
        let worker = desk.clone();
        std::thread::Builder::new()
            .name("reader-speech".into())
            .spawn(move || worker.work(engine(), idle))
            .expect("a thread for the reader");
        desk
    }

    fn is_cancelled(&self, wanted: For, stops: u64) -> bool {
        match wanted {
            For::Listening(generation) => {
                generation < self.first_wanted.load(SeqCst) || stops < self.stops.load(SeqCst)
            }
            For::File => self.is_file_cancelled(),
        }
    }

    fn is_file_cancelled(&self) -> bool {
        self.file_cancelled.load(SeqCst)
    }

    fn add(&self, job: Job) {
        let mut waiting = lock(&self.waiting);
        // Seen under the lock: a cancel that comes now finds the job here.
        let stops = self.stops.load(SeqCst);
        if self.is_cancelled(job.wanted, stops) {
            drop(waiting);
            return (job.answer)(Err(CANCELLED.into()));
        }
        let asked = Asked { job, stops };
        match asked.job.wanted {
            For::Listening(_) => waiting.listening.push_back(asked),
            For::File => waiting.file.push_back(asked),
        }
        self.changed.notify_all();
    }

    /// Answers the jobs that nobody wants any more. The one being done stops
    /// by itself.
    fn drop_cancelled(&self) {
        let mut waiting = lock(&self.waiting);
        let mut dropped = vec![];
        let Waiting {
            listening, file, ..
        } = &mut *waiting;
        for jobs in [listening, file] {
            let (gone, kept): (Vec<_>, Vec<_>) = std::mem::take(jobs)
                .into_iter()
                .partition(|asked| self.is_cancelled(asked.job.wanted, asked.stops));
            jobs.extend(kept);
            dropped.extend(gone);
        }
        drop(waiting);
        for asked in dropped {
            (asked.job.answer)(Err(CANCELLED.into()));
        }
    }

    fn cancel_listening(&self, generation: u64) {
        self.first_wanted
            .fetch_max(generation.saturating_add(1), SeqCst);
        self.drop_cancelled();
    }

    fn cancel_file(&self) {
        self.file_cancelled.store(true, SeqCst);
        self.drop_cancelled();
    }

    /// Cancels every reading asked for so far and the export, and waits until
    /// the unfinished file is gone. No export begins while the guard is held.
    fn stop_all(&self) -> MutexGuard<'_, ()> {
        self.stops.fetch_add(1, SeqCst);
        loop {
            // Each time anew: an export that only begins now takes an earlier
            // cancel back.
            self.cancel_file();
            if let Some(guard) = try_lock(&self.exporting) {
                return guard;
            }
            std::thread::sleep(Duration::from_millis(10));
        }
    }

    /// Does `work` with no voice in the memory, after the job being done, and
    /// waits for it.
    fn alone<T: Send + 'static>(&self, work: impl FnOnce() -> T + Send + 'static) -> Option<T> {
        let (sender, receiver) = mpsc::channel();
        lock(&self.waiting).alone.push(Box::new(move || {
            let _ = sender.send(work());
        }));
        self.changed.notify_all();
        receiver.recv().ok()
    }

    fn next(&self, idle: Option<Duration>) -> Next {
        let deadline = idle.map(|idle| Instant::now() + idle);
        let mut waiting = lock(&self.waiting);
        loop {
            if let Some(work) = waiting.alone.pop() {
                return Next::Alone(work);
            }
            let job = waiting.listening.pop_front();
            if let Some(asked) = job.or_else(|| waiting.file.pop_front()) {
                return Next::Job(asked);
            }
            let left = deadline.map(|deadline| deadline.saturating_duration_since(Instant::now()));
            waiting = match left {
                Some(Duration::ZERO) => return Next::Idle,
                Some(left) => {
                    let result = self.changed.wait_timeout(waiting, left);
                    result.unwrap_or_else(|poisoned| poisoned.into_inner()).0
                }
                None => self
                    .changed
                    .wait(waiting)
                    .unwrap_or_else(|poisoned| poisoned.into_inner()),
            };
        }
    }

    fn work(&self, mut engine: impl Engine, idle: Duration) -> ! {
        let mut is_loaded = false;
        loop {
            match self.next(is_loaded.then_some(idle)) {
                Next::Job(Asked { job, stops }) => {
                    is_loaded = true;
                    let stopped = || self.is_cancelled(job.wanted, stops);
                    let spoken = catch_unwind(AssertUnwindSafe(|| {
                        if stopped() {
                            return Err(Failure::Cancelled);
                        }
                        let voice = engine.voice(&job.voice).map_err(Failure::Broken)?;
                        speak(voice, &job.sentences, &stopped)
                    }));
                    let spoken = spoken.unwrap_or_else(|_| Err(Failure::Broken(STOPPED.into())));
                    if matches!(spoken, Err(Failure::Broken(_))) {
                        // The next job starts afresh.
                        engine.unload();
                    }
                    (job.answer)(spoken.map_err(|failure| match failure {
                        Failure::Cancelled => CANCELLED.into(),
                        Failure::Unusable => NOT_SAID.into(),
                        Failure::Broken(message) => message,
                    }));
                }
                Next::Alone(work) => {
                    engine.unload();
                    is_loaded = false;
                    work();
                }
                Next::Idle => {
                    engine.unload();
                    is_loaded = false;
                }
            }
        }
    }
}

/// The page and the audio files share one desk, opened with the first job.
static DESK: OnceLock<Arc<Desk>> = OnceLock::new();

fn desk(app: &tauri::AppHandle) -> Result<&'static Arc<Desk>, String> {
    let folders = [voices_folder(app)?, passing_folder(app)?];
    Ok(DESK.get_or_init(|| {
        Desk::open(IDLE, move || Installed {
            folders,
            natural: None,
            system: None,
        })
    }))
}

/// Ends the reading and the export because the documents are about to be
/// deleted: a job keeps their words in the memory, and an export would still
/// put them in the Downloads folder. No export begins while the guard is held.
pub fn stop_all() -> Option<MutexGuard<'static, ()>> {
    DESK.get().map(|desk| desk.stop_all())
}

/// Not in the folder of the books, which is emptied with them.
fn voices_folder<R: tauri::Runtime>(app: &impl Manager<R>) -> Result<PathBuf, String> {
    let folder = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    Ok(folder.join("models").join("reader-voices"))
}

/// For files that exist while they are made. Emptied when the app starts.
fn passing_folder<R: tauri::Runtime>(app: &impl Manager<R>) -> Result<PathBuf, String> {
    let folder = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    Ok(folder.join("tts"))
}

/// Removes what a crash left behind: a sound, or a text for an online voice.
pub fn init<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("sonolect-reader-voices")
        .setup(|app, _api| {
            if let Ok(folder) = passing_folder(app) {
                empty(&folder);
            }
            Ok(())
        })
        .build()
}

/// Another copy of the app may run beside this one and be in the middle of an
/// export: what it is making stays.
fn empty(folder: &Path) {
    for entry in fs::read_dir(folder).into_iter().flatten().flatten() {
        let path = entry.path();
        if !is_being_made(&path) {
            let _ = fs::remove_file(path);
        }
    }
}

/// Whether another process that runs made the file, going by its name:
/// "export-4242-0.opus" is the first one of process 4242.
fn is_being_made(path: &Path) -> bool {
    let process = path.file_stem().and_then(|name| {
        let process = name.to_str()?.rsplit('-').nth(1)?;
        process.parse::<u32>().ok()
    });
    let modified = fs::metadata(path).and_then(|file| file.modified());
    let is_recent = modified.is_ok_and(|at| at.elapsed().is_ok_and(|age| age < PASSING_AGE));
    // This process has made none yet: its number was that of an earlier one.
    process.is_some_and(|id| id != std::process::id() && is_recent && is_running(id))
}

#[cfg(target_os = "windows")]
fn is_running(process: u32) -> bool {
    use windows_sys::Win32::{
        Foundation::{CloseHandle, GetLastError, ERROR_ACCESS_DENIED, WAIT_TIMEOUT},
        System::Threading::{OpenProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE},
    };
    // SAFETY: takes a number and returns null when there is no such process.
    let handle = unsafe { OpenProcess(PROCESS_SYNCHRONIZE, 0, process) };
    if handle.is_null() {
        // It is there, with more rights than this one.
        // SAFETY: only reads the error of the call above.
        return unsafe { GetLastError() } == ERROR_ACCESS_DENIED;
    }
    // A process that ended is still found while somebody holds it.
    // SAFETY: the handle was opened above, and is closed once.
    unsafe {
        let is_running = WaitForSingleObject(handle, 0) == WAIT_TIMEOUT;
        CloseHandle(handle);
        is_running
    }
}

#[cfg(not(target_os = "windows"))]
fn is_running(process: u32) -> bool {
    // The signal 0 is never sent: it only asks whether it could be.
    std::process::Command::new("kill")
        .args(["-0", &process.to_string()])
        .stderr(std::process::Stdio::null())
        .status()
        .is_ok_and(|status| status.success())
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReaderVoice {
    id: String,
    name: String,
    language: String,
    engine: &'static str,
    installed: bool,
    download_bytes: u64,
}

fn natural_voices(folder: &Path) -> Vec<ReaderVoice> {
    let described = |voice: natural_voice::Voice| {
        let missing = voice.missing(folder);
        ReaderVoice {
            id: format!("{NATURAL}{}", voice.id()),
            name: voice.name().into(),
            language: voice.tag().into(),
            engine: "natural",
            installed: missing.is_empty(),
            download_bytes: missing.iter().map(|(_, file)| file.size).sum(),
        }
    };
    natural_voice::voices().into_iter().map(described).collect()
}

fn offers_natural_voices(setting: Option<&OsStr>) -> bool {
    NATURAL_VOICES_ARE_READY || setting.is_some_and(|value| value == "1")
}

fn natural_voices_are_offered() -> bool {
    offers_natural_voices(std::env::var_os(OFFER_NATURAL_VOICES).as_deref())
}

/// One that is on this computer already is always listed.
fn listed(mut voices: Vec<ReaderVoice>, are_offered: bool) -> Vec<ReaderVoice> {
    voices.retain(|voice| voice.installed || are_offered);
    voices
}

fn system_voices() -> Vec<ReaderVoice> {
    let described = |voice: system_voice::SystemVoice| ReaderVoice {
        id: format!("{SYSTEM}{}", voice.id),
        name: voice.name,
        language: voice.language,
        engine: "system",
        installed: true,
        download_bytes: 0,
    };
    // A system without voices still has the natural ones.
    let installed = system_voice::installed().unwrap_or_default();
    installed.into_iter().map(described).collect()
}

/// Runs what takes a while away from the threads that serve the page.
async fn in_background<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn reader_voices(app: tauri::AppHandle) -> Result<Vec<ReaderVoice>, String> {
    let folder = voices_folder(&app)?;
    in_background(move || {
        let mut voices = listed(natural_voices(&folder), natural_voices_are_offered());
        voices.extend(system_voices());
        Ok(voices)
    })
    .await
}

/// Held while a voice comes, or while all of them go.
static DOWNLOAD: Mutex<()> = Mutex::new(());
static DOWNLOAD_STOPPED: AtomicBool = AtomicBool::new(false);
/// A voice arrives in thousands of pieces: the page is told this often.
const TELL_EVERY: Duration = Duration::from_millis(200);

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct VoiceProgress {
    voice: String,
    done_bytes: u64,
    total_bytes: u64,
}

#[tauri::command]
pub async fn reader_download_voice(app: tauri::AppHandle, voice: String) -> Result<(), String> {
    if !natural_voices_are_offered() {
        return Err(NOT_OFFERED.into());
    }
    let folder = voices_folder(&app)?;
    in_background(move || {
        let _guard = try_lock(&DOWNLOAD).ok_or(DOWNLOAD_RUNNING)?;
        DOWNLOAD_STOPPED.store(false, SeqCst);
        let id = voice.strip_prefix(NATURAL);
        let wanted = id.and_then(natural_voice::Voice::parse).ok_or(UNKNOWN)?;
        download(&wanted, &folder, &mut |done_bytes, total_bytes| {
            let voice = voice.clone();
            let progress = VoiceProgress {
                voice,
                done_bytes,
                total_bytes,
            };
            let _ = app.emit("reader-voice-progress", progress);
        })
    })
    .await
}

fn download(
    voice: &natural_voice::Voice,
    folder: &Path,
    tell: &mut dyn FnMut(u64, u64),
) -> Result<(), String> {
    let missing = voice.missing(folder);
    let total = missing.iter().map(|(_, file)| file.size).sum();
    let mut before = 0;
    let mut told: Option<Instant> = None;
    for (path, file) in &missing {
        let mut progress = |done: u64| {
            let is_due = told.is_none_or(|told| told.elapsed() >= TELL_EVERY);
            if is_due || before + done == total {
                told = Some(Instant::now());
                tell(before + done, total);
            }
        };
        model_download::download_resumable(file, path, &DOWNLOAD_STOPPED, &mut progress).map_err(
            |error| match error {
                DownloadError::Cancelled => {
                    let _ = model_download::discard(path);
                    DOWNLOAD_CANCELLED.to_string()
                }
                DownloadError::Failed(message) => message,
            },
        )?;
        before += file.size;
    }
    Ok(())
}

#[tauri::command]
pub fn reader_cancel_voice_download() {
    DOWNLOAD_STOPPED.store(true, SeqCst);
}

#[tauri::command]
pub async fn reader_remove_voices(app: tauri::AppHandle) -> Result<(), String> {
    let desk = desk(&app)?;
    let folder = voices_folder(&app)?;
    in_background(move || {
        // A download that goes on would put a file back.
        DOWNLOAD_STOPPED.store(true, SeqCst);
        let _guard = lock(&DOWNLOAD);
        desk.alone(move || remove_all(&folder))
            .unwrap_or_else(|| Err(STOPPED.into()))
    })
    .await
}

fn remove_all(folder: &Path) -> Result<(), String> {
    match fs::remove_dir_all(folder) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => {
            Err(format!("{NOT_REMOVED} ({error})"))
        }
        _ => Ok(()),
    }
}

#[tauri::command]
pub async fn reader_speak(
    app: tauri::AppHandle,
    voice: String,
    sentences: Vec<String>,
    generation: u64,
) -> Result<tauri::ipc::Response, String> {
    let characters: usize = sentences.iter().map(|text| text.chars().count()).sum();
    if characters > MOST_CHARACTERS {
        return Err(TOO_LONG.into());
    }
    let (sender, mut receiver) = tauri::async_runtime::channel(1);
    desk(&app)?.add(Job {
        voice,
        sentences,
        wanted: For::Listening(generation),
        answer: Box::new(move |spoken| {
            let _ = sender.try_send(spoken);
        }),
    });
    let speech = receiver.recv().await.ok_or(STOPPED)??;
    Ok(tauri::ipc::Response::new(speech.into_bytes()))
}

#[tauri::command]
pub fn reader_cancel_speech(app: tauri::AppHandle, generation: u64) -> Result<(), String> {
    desk(&app)?.cancel_listening(generation);
    Ok(())
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
struct ExportProgress {
    done: usize,
    total: usize,
    /// Sentences with words that are only a silence in the file.
    skipped: usize,
}

#[tauri::command]
pub async fn reader_export(
    app: tauri::AppHandle,
    title: String,
    voice: String,
    pieces: Vec<Vec<String>>,
) -> Result<String, String> {
    let desk = desk(&app)?;
    let passing = passing_folder(&app)?;
    let downloads = app.path().download_dir();
    let downloads = downloads.map_err(|error| format!("{NOT_SAVED} ({error})"))?;
    in_background(move || {
        let mut tell = |progress: ExportProgress| {
            let _ = app.emit("reader-export-progress", progress);
        };
        let path = export(
            desk,
            &title,
            &voice,
            pieces,
            [&passing, &downloads],
            &mut tell,
        )?;
        Ok(path.to_string_lossy().into_owned())
    })
    .await
}

/// Makes the audio file in the first folder and moves it to the second one.
fn export(
    desk: &Desk,
    title: &str,
    voice: &str,
    pieces: Vec<Vec<String>>,
    [passing, downloads]: [&Path; 2],
    tell: &mut dyn FnMut(ExportProgress),
) -> Result<PathBuf, String> {
    // Goes after the unfinished file, which `stop_all` waits for.
    let _exporting = try_lock(&desk.exporting).ok_or(EXPORT_RUNNING)?;
    desk.file_cancelled.store(false, SeqCst);
    let passing = Passing::new(passing)?;
    record(desk, voice, pieces, &passing.0, tell)?;
    let path =
        publish(&passing.0, downloads, title).map_err(|error| format!("{NOT_SAVED} ({error})"))?;
    // The cancel may have come while the file was moved.
    if desk.is_file_cancelled() {
        let _ = fs::remove_file(path);
        return Err(EXPORT_CANCELLED.into());
    }
    Ok(path)
}

#[tauri::command]
pub fn reader_cancel_export(app: tauri::AppHandle) -> Result<(), String> {
    desk(&app)?.cancel_file();
    Ok(())
}

/// The audio file while it is made, away from the Downloads folder, where a
/// half file could be taken for a whole one. It goes with this, if it was not
/// moved.
struct Passing(PathBuf);

impl Passing {
    fn new(folder: &Path) -> Result<Self, String> {
        static COUNTER: AtomicU64 = AtomicU64::new(0);
        let name = format!(
            "export-{}-{}.opus",
            std::process::id(),
            COUNTER.fetch_add(1, SeqCst)
        );
        let path = folder.join(name);
        let made = local_history::create_private_dir(folder)
            .and_then(|()| local_history::create_private_file(&path));
        made.map_err(|error| format!("{NOT_SAVED} ({error})"))?;
        Ok(Self(path))
    }
}

impl Drop for Passing {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

/// Reads the pieces into the file `path`. They are asked for one at a time,
/// so that the page can be served in between.
fn record(
    desk: &Desk,
    voice: &str,
    pieces: Vec<Vec<String>>,
    path: &Path,
    tell: &mut dyn FnMut(ExportProgress),
) -> Result<(), String> {
    let has_words = |piece: &Vec<String>| {
        let mut sentences = piece.iter();
        sentences.any(|sentence| super::spoken_text::is_sayable(sentence))
    };
    if !pieces.iter().any(has_words) {
        return Err(NOTHING.into());
    }
    let mut file = AudioFile::create(path)?;
    let mut tally = Tally::default();
    let total = pieces.len();
    for (done, piece) in pieces.into_iter().enumerate() {
        tell(tally.progress(done, total));
        record_piece(desk, voice, piece, &mut file, &mut tally)?;
    }
    tell(tally.progress(total, total));
    file.finish()?;
    // The last piece may have been read when the cancel came.
    if desk.is_file_cancelled() {
        return Err(EXPORT_CANCELLED.into());
    }
    tally.verdict()
}

/// What became of the sentences of an audio file.
#[derive(Default)]
struct Tally {
    heard: usize,
    /// Not in the alphabet of the voice.
    left_out: usize,
    /// Gone wrong at every try.
    failed: usize,
}

impl Tally {
    fn progress(&self, done: usize, total: usize) -> ExportProgress {
        ExportProgress {
            done,
            total,
            skipped: self.left_out + self.failed,
        }
    }

    fn add(&mut self, speech: &Speech) {
        self.heard += speech.heard;
        self.left_out += speech.left_out;
    }

    /// A file is only made when the voice can read the text. A few numbers
    /// heard in a whole book of another alphabet do not count as that.
    fn verdict(&self) -> Result<(), String> {
        if self.heard * 10 >= self.left_out + self.failed {
            Ok(())
        } else if self.failed > self.left_out {
            Err(NOT_SAID.into())
        } else {
            Err(OTHER_LANGUAGE.into())
        }
    }
}

/// A book is not lost for a sentence that cannot be read: a silence takes its
/// place, and the page is told how many there are.
fn record_piece(
    desk: &Desk,
    voice: &str,
    piece: Vec<String>,
    file: &mut AudioFile,
    tally: &mut Tally,
) -> Result<(), String> {
    match read_aloud(desk, voice, piece.clone()) {
        Ok(speech) => {
            tally.add(&speech);
            return file.add(&speech.sound);
        }
        Err(message) if message == NOT_SAID => {}
        Err(message) => return Err(message),
    }
    // One sentence spoils the others of its piece: each is read for itself.
    for sentence in piece {
        let mut spoken = read_aloud(desk, voice, vec![sentence.clone()]);
        for _ in 1..TRIES {
            // Only this comes from chance.
            if spoken == Err(NOT_SAID.into()) {
                spoken = read_aloud(desk, voice, vec![sentence.clone()]);
            }
        }
        match spoken {
            Ok(speech) => {
                tally.add(&speech);
                file.add(&speech.sound)?;
                continue;
            }
            Err(message) if message == NOT_SAID => tally.failed += 1,
            Err(message) => return Err(message),
        }
        if tally.heard == 0 && tally.failed >= MOST_FAILED_AT_FIRST {
            return Err(NOT_SAID.into());
        }
        file.add(&silence(NOTHING_MS))?;
    }
    Ok(())
}

fn read_aloud(desk: &Desk, voice: &str, sentences: Vec<String>) -> Result<Speech, String> {
    let (sender, receiver) = mpsc::channel();
    desk.add(Job {
        voice: voice.into(),
        sentences,
        wanted: For::File,
        answer: Box::new(move |spoken| {
            let _ = sender.send(spoken);
        }),
    });
    match receiver.recv().unwrap_or_else(|_| Err(STOPPED.into())) {
        Err(_) if desk.is_file_cancelled() => Err(EXPORT_CANCELLED.into()),
        spoken => spoken,
    }
}

/// Writes sounds one after the other as Ogg Opus.
struct AudioFile {
    writer: OpusWriter<fs::File>,
    /// From the rate of the last sound. A silence may have another one than
    /// the voice.
    resampler: Option<(u32, StreamResampler)>,
    ready: Vec<f32>,
}

impl AudioFile {
    fn create(path: &Path) -> Result<Self, String> {
        let application = opus::Application::Audio;
        Ok(Self {
            writer: OpusWriter::create(path, FILE_RATE, 1, FILE_BITRATE, application)?,
            resampler: None,
            ready: vec![],
        })
    }

    fn add(&mut self, sound: &Sound) -> Result<(), String> {
        let resampler = match &mut self.resampler {
            Some((rate, resampler)) if *rate == sound.rate => resampler,
            other => {
                if let Some((_, mut last)) = other.take() {
                    last.finish(&mut self.ready)?;
                }
                let resampler = StreamResampler::new(sound.rate, FILE_RATE, 1)?;
                &mut other.insert((sound.rate, resampler)).1
            }
        };
        let samples: Vec<f32> = sound.samples.iter().map(|s| f32::from(*s)).collect();
        resampler.push(&samples, &mut self.ready)?;
        self.write()
    }

    fn write(&mut self) -> Result<(), String> {
        let samples: Vec<i16> = self.ready.drain(..).map(|s| s.round() as i16).collect();
        self.writer.write(&samples)
    }

    fn finish(mut self) -> Result<(), String> {
        if let Some((_, resampler)) = &mut self.resampler {
            resampler.finish(&mut self.ready)?;
        }
        self.write()?;
        self.writer.finish().map(|_| ())
    }
}

/// Puts the finished file in the folder under a name that is free, and never
/// in the place of another file.
fn publish(finished: &Path, folder: &Path, title: &str) -> io::Result<PathBuf> {
    fs::create_dir_all(folder)?;
    let name = file_name(title);
    let mut count = 1;
    loop {
        let path = folder.join(match count {
            1 => format!("{name}.opus"),
            _ => format!("{name} ({count}).opus"),
        });
        // An empty file keeps the name while the finished one comes.
        let taken = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path);
        match taken {
            Ok(_) => {}
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {
                count += 1;
                continue;
            }
            Err(error) => return Err(error),
        }
        let moved = fs::rename(finished, &path)
            // The Downloads folder can be on another disk.
            .or_else(|_| fs::copy(finished, &path).map(|_| ()));
        if moved.is_err() {
            let _ = fs::remove_file(&path);
        }
        return moved.map(|()| path);
    }
}

/// A title as every system takes it for a file: no sign with a meaning in a
/// path, no invisible sign that would show another name than the real one, no
/// name that Windows keeps for a device.
fn file_name(title: &str) -> String {
    const LONGEST: usize = 100;
    // Linux takes 255 bytes for a name, with the " (2).opus" that follows.
    const MOST_BYTES: usize = 200;
    let is_invisible = |c: char| matches!(c, '\u{200b}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2060}'..='\u{206f}' | '\u{feff}');
    let clean: String = title
        .chars()
        .filter(|&c| !is_invisible(c))
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => ' ',
            c if c.is_control() => ' ',
            c => c,
        })
        .collect();
    let words = clean.split_whitespace().collect::<Vec<_>>().join(" ");
    let fits = |&(at, c): &(usize, char)| at + c.len_utf8() <= MOST_BYTES;
    let first = words.char_indices().take(LONGEST).take_while(fits);
    let short: String = first.map(|(_, c)| c).collect();
    let name = short.trim_matches(|c: char| c == '.' || c.is_whitespace());
    if name.is_empty() {
        "Sonolect".into()
    } else if is_device(name) {
        format!("_{name}")
    } else {
        name.into()
    }
}

/// "CON" or "COM1.txt": Windows never makes a file of such a name.
fn is_device(name: &str) -> bool {
    let name = name.split('.').next().unwrap_or_default();
    let name = name.trim().to_ascii_uppercase();
    let is_numbered = |start| {
        let number: Option<&str> = name.strip_prefix(start);
        number.is_some_and(|number| number.len() == 1 && number.as_bytes()[0].is_ascii_digit())
    };
    matches!(name.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || is_numbered("COM")
        || is_numbered("LPT")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::compact_audio;

    /// What the made-up voice was asked: the part and the seed.
    type Said = Arc<Mutex<Vec<(String, u64)>>>;

    /// A voice whose text says how it behaves. It speaks 20 letters a second.
    #[derive(Clone, Default)]
    struct FakeVoice {
        said: Said,
        /// How many are speaking at this moment, and the most there were.
        busy: Arc<Mutex<(usize, usize)>>,
        unloads: Arc<AtomicU64>,
    }

    impl Speaker for FakeVoice {
        fn prepare(&self, sentence: &str) -> Vec<String> {
            sentence.split('|').map(Into::into).collect()
        }

        fn say(&mut self, part: &str, seed: u64, stopped: Stopped) -> Result<Sound, Failure> {
            lock(&self.said).push((part.into(), seed));
            {
                let mut busy = lock(&self.busy);
                busy.0 += 1;
                busy.1 = busy.1.max(busy.0);
            }
            let is_first_try = seed == FIRST_SEED;
            let result = match part {
                "wait" => loop {
                    if stopped() {
                        break Err(Failure::Cancelled);
                    }
                    std::thread::sleep(Duration::from_millis(1));
                },
                "never" => Err(Failure::Unusable),
                "once" if is_first_try => Err(Failure::Unusable),
                "mute" => Ok(sound(0)),
                "babble" => Ok(sound(60_000)),
                "broken" => Err(Failure::Broken("broken".into())),
                "panic" => panic!("as asked"),
                _ => Ok(sound(part.chars().count() * 50)),
            };
            lock(&self.busy).0 -= 1;
            result
        }
    }

    impl Engine for FakeVoice {
        fn voice(&mut self, id: &str) -> Result<&mut dyn Speaker, String> {
            match id {
                "gone" => Err("gone".into()),
                _ => Ok(self),
            }
        }

        fn unload(&mut self) {
            self.unloads.fetch_add(1, SeqCst);
        }
    }

    /// A voice of the system: it says a text the same way each time, 20 letters
    /// a second, and skips the letters of other alphabets.
    struct LatinVoice;

    impl Speaker for LatinVoice {
        fn prepare(&self, sentence: &str) -> Vec<String> {
            vec![sentence.into()]
        }

        fn say(&mut self, part: &str, _: u64, _: Stopped) -> Result<Sound, Failure> {
            Ok(sound(
                part.chars().filter(|&c| is_latin_or_digit(c)).count() * 50,
            ))
        }

        fn can_stray(&self) -> bool {
            false
        }
    }

    impl Engine for LatinVoice {
        fn voice(&mut self, _: &str) -> Result<&mut dyn Speaker, String> {
            Ok(self)
        }

        fn unload(&mut self) {}
    }

    /// A process that waits for its input until it is closed.
    fn other_process() -> std::process::Child {
        std::process::Command::new(if cfg!(windows) { "cmd" } else { "cat" })
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::null())
            .spawn()
            .unwrap()
    }

    fn end(mut process: std::process::Child) {
        drop(process.stdin.take());
        process.wait().unwrap();
    }

    /// A tone of so many milliseconds, at 24 kHz.
    fn sound(ms: usize) -> Sound {
        let wave = |at: usize| if at % 100 < 50 { 8_000 } else { -8_000 };
        Sound {
            rate: 24_000,
            samples: (0..ms * 24).map(wave).collect(),
        }
    }

    fn texts(texts: &[&str]) -> Vec<String> {
        texts.iter().map(|text| text.to_string()).collect()
    }

    fn fake_desk(voice: &FakeVoice, idle: Duration) -> Arc<Desk> {
        let voice = voice.clone();
        Desk::open(idle, move || voice)
    }

    const LONG: Duration = Duration::from_secs(60);

    type Answers = mpsc::Receiver<Result<Speech, String>>;

    fn ask(desk: &Desk, voice: &str, sentences: &[&str], wanted: For) -> Answers {
        let (sender, receiver) = mpsc::channel();
        desk.add(Job {
            voice: voice.into(),
            sentences: texts(sentences),
            wanted,
            answer: Box::new(move |spoken| {
                let _ = sender.send(spoken);
            }),
        });
        receiver
    }

    fn answer(answers: &Answers) -> Result<Speech, String> {
        answers.recv_timeout(Duration::from_secs(20)).unwrap()
    }

    #[test]
    fn each_sentence_is_heard_when_its_time_says_so() {
        let sentences = texts(&["Ten chars.", "* * *", "One part|and another", "…"]);
        let speech = speak(&mut FakeVoice::default(), &sentences, &|| false).unwrap();
        let times: Vec<_> = speech
            .sentences
            .iter()
            .map(|time| (time.start_ms, time.end_ms))
            .collect();
        // 500 ms and a pause; a silence; 400, a short pause and 550 ms and a
        // pause; a silence.
        assert_eq!(times, [(0, 500), (750, 1050), (1050, 2120), (2370, 2670)]);
        assert_eq!(speech.duration_ms(), 2670);
        let is_loud = |ms: u64| speech.sound.samples[ms as usize * 24].abs() > 0;
        for (ms, loud) in [
            (0, true),
            (499, true),
            (500, false),
            (749, false),
            (900, false),
            (1050, true),
            (1449, true),
            (1450, false),
            (1570, true),
            (2119, true),
            (2120, false),
            (2669, false),
        ] {
            assert_eq!(is_loud(ms), loud, "{ms} ms");
        }
    }

    #[test]
    fn nothing_to_say_is_a_silence_and_not_an_error() {
        for sentences in [&["***"][..], &["—", "", "\u{1f600}"], &[]] {
            let mut voice = FakeVoice::default();
            let speech = speak(&mut voice, &texts(sentences), &|| false).unwrap();
            assert_eq!(speech.sentences.len(), sentences.len());
            assert_eq!(speech.duration_ms(), NOTHING_MS * sentences.len() as u64);
            assert!(lock(&voice.said).is_empty());
        }
    }

    #[test]
    fn a_try_that_went_wrong_is_done_once_more_and_differently() {
        let mut voice = FakeVoice::default();
        let mut say = |text: &str| {
            lock(&voice.said).clear();
            let result = speak(&mut voice, &texts(&[text]), &|| false);
            let seeds: Vec<u64> = lock(&voice.said).iter().map(|(_, seed)| *seed).collect();
            (result, seeds)
        };
        let (result, seeds) = say("once");
        assert_eq!(result.unwrap().sentences[0].end_ms, 200);
        assert_eq!((seeds.len(), seeds[0]), (2, FIRST_SEED));

        let mut before = seeds[1];
        for text in ["never", "mute", "babble", "never"] {
            let (result, seeds) = say(text);
            assert_eq!(result, Err(Failure::Unusable), "{text}");
            assert_eq!(seeds.len(), 2, "{text}");
            // Asking again is another chance.
            assert!(seeds[1] > before, "{text}");
            before = seeds[1];
        }

        // Another try would not repair this.
        let (result, seeds) = say("broken");
        assert_eq!(result, Err(Failure::Broken("broken".into())));
        assert_eq!(seeds.len(), 1);
    }

    #[test]
    fn a_sound_must_be_about_as_long_as_its_text() {
        let sentence = "Il était une fois une petite fille de village.";
        for (text, ms, plausible) in [
            (sentence, 2_800, true),
            (sentence, 1_500, true),
            (sentence, 6_000, true),
            (sentence, 500, false),
            (sentence, 40_000, false),
            ("Oui.", 300, true),
            ("Oui.", 9_000, false),
            // A system voice gets figures as they are: they take their time.
            ("1 234 567 890", 7_000, true),
            ("5 €", 2_000, true),
            ("我们一起去看电影", 2_500, true),
            // Another alphabet may stay silent, one's own may not.
            ("我们一起去看电影", 0, true),
            ("Привет", 0, true),
            ("Été", 0, false),
            ("12", 0, false),
        ] {
            assert_eq!(is_plausible(&sound(ms), text), plausible, "{text} {ms}");
        }
    }

    /// Sentences whose foreign letters a voice of the system leaves out.
    const MIXED: [&str; 3] = [
        "Homère écrit : « Μῆνιν ἄειδε θεὰ Πηληϊάδεω Ἀχιλῆος οὐλομένην, ἣ μυρί᾽ Ἀχαιοῖς ἄλγε᾽ ἔθηκε ».",
        "Pouchkine commence ainsi : « Я помню чудное мгновенье: передо мной явилась ты, как мимолетное виденье ».",
        "Глава 12. Война и мир, том первый, часть вторая, в которой рассказывается о многом.",
    ];

    #[test]
    fn a_quote_in_another_alphabet_does_not_refuse_its_sentence() {
        for text in MIXED {
            let speech = speak(&mut LatinVoice, &texts(&[text]), &|| false);
            assert!(speech.is_ok(), "{text}: {speech:?}");
        }
        // Nor does a word that is spelled, slowly.
        let mut letters = LatinVoice
            .say("bcdfghjklmnpqrstvwxz", 0, &|| false)
            .unwrap();
        letters.samples = letters.samples.repeat(10);
        assert!(!is_missing(&letters, "bcdfghjklmnpqrstvwxz"));
    }

    #[test]
    fn words_this_voice_cannot_say_are_a_silence_and_the_page_is_told() {
        let error = "This voice cannot read this language. Choose another voice.";
        let desk = Desk::open(LONG, || LatinVoice);
        let is_unsaid = |texts: &[&str]| {
            let speech = answer(&ask(&desk, "any", texts, For::Listening(1))).unwrap();
            assert!(speech.duration_ms() >= NOTHING_MS);
            let bytes = speech.into_bytes();
            let length = u32::from_le_bytes(bytes[..4].try_into().unwrap()) as usize;
            let table: serde_json::Value = serde_json::from_slice(&bytes[4..4 + length]).unwrap();
            table["isUnsaid"].as_bool().unwrap()
        };
        assert!(is_unsaid(&["Война и мир.", "***"]));
        assert!(!is_unsaid(&["Война и мир.", "Oui."]));
        // No words at all.
        assert!(!is_unsaid(&["***"]));

        let folder = tempfile::tempdir().unwrap();
        let quiet = &mut |_: ExportProgress| {};
        let result = export_to(folder.path(), &desk, &[&["Война"], &["и мир"]], quiet);
        assert_eq!(result, Err(error.into()));
        assert!(names(&folder.path().join("Downloads")).is_empty());
        let result = export_to(folder.path(), &desk, &[&["Война"], &["Oui."]], quiet);
        assert!(result.is_ok());
        // The number of a chapter is no reading of its book.
        let mut book = vec![&["Война и мир."][..]; 30];
        book[0] = &["Глава 12"];
        let result = export_to(folder.path(), &desk, &book, quiet);
        assert_eq!(result, Err(error.into()));
    }

    #[test]
    fn the_silence_around_the_words_is_cut() {
        let quiet = |ms: usize| vec![100i16; ms * 24];
        let with_silence = |before: usize, after: usize| {
            let samples = [quiet(before), sound(100).samples, quiet(after)].concat();
            let length = trimmed(Sound {
                rate: 24_000,
                samples,
            })
            .samples
            .len();
            length / 24
        };
        assert_eq!(with_silence(500, 900), 60 + 100 + 60);
        assert_eq!(with_silence(20, 0), 120);
        let silent = trimmed(Sound {
            rate: 24_000,
            samples: quiet(700),
        });
        assert!(silent.samples.is_empty());
    }

    #[test]
    fn jobs_are_done_one_at_a_time_in_the_order_asked() {
        let voice = FakeVoice::default();
        let desk = fake_desk(&voice, LONG);
        let names: Vec<String> = (0..20).map(|n| format!("job {n}")).collect();
        let answers: Vec<_> = names
            .iter()
            .map(|name| ask(&desk, "any", &[name], For::Listening(1)))
            .collect();
        for answers in &answers {
            assert!(answer(answers).is_ok());
        }
        let said: Vec<String> = lock(&voice.said).iter().map(|(t, _)| t.clone()).collect();
        assert_eq!(said, names);
        assert_eq!(lock(&voice.busy).1, 1);
    }

    #[test]
    fn a_cancel_stops_the_voice_and_drops_what_waits() {
        let voice = FakeVoice::default();
        let desk = fake_desk(&voice, LONG);
        let speaking = ask(&desk, "any", &["wait"], For::Listening(4));
        let waiting = ask(&desk, "any", &["Dropped."], For::Listening(5));
        let later = ask(&desk, "any", &["Kept."], For::Listening(6));
        while lock(&voice.said).is_empty() {
            std::thread::sleep(Duration::from_millis(1));
        }
        desk.cancel_listening(5);
        for answers in [speaking, waiting] {
            assert_eq!(answer(&answers), Err(CANCELLED.into()));
        }
        assert!(answer(&later).is_ok());
        let said: Vec<String> = lock(&voice.said).iter().map(|(t, _)| t.clone()).collect();
        assert_eq!(said, ["wait", "Kept."]);

        // The cancelled generations stay so, also after a smaller number.
        desk.cancel_listening(2);
        let late = ask(&desk, "any", &["Late."], For::Listening(5));
        assert_eq!(answer(&late), Err(CANCELLED.into()));
        assert!(answer(&ask(&desk, "any", &["New."], For::Listening(6))).is_ok());
        assert_eq!(lock(&voice.said).len(), 3);
    }

    #[test]
    fn listening_goes_before_an_audio_file() {
        let voice = FakeVoice::default();
        let desk = fake_desk(&voice, LONG);
        let first = ask(&desk, "any", &["wait"], For::Listening(1));
        let file = ask(&desk, "any", &["file"], For::File);
        let page = ask(&desk, "any", &["page"], For::Listening(2));
        desk.cancel_listening(1);
        assert_eq!(answer(&first), Err(CANCELLED.into()));
        assert!(answer(&file).is_ok() && answer(&page).is_ok());
        let said: Vec<String> = lock(&voice.said).iter().map(|(t, _)| t.clone()).collect();
        assert_eq!(said[said.len() - 2..], ["page", "file"]);
        // Each has its own cancel.
        desk.cancel_file();
        assert!(answer(&ask(&desk, "any", &["page"], For::Listening(2))).is_ok());
        let file = ask(&desk, "any", &["file"], For::File);
        assert_eq!(answer(&file), Err(CANCELLED.into()));
    }

    #[test]
    fn an_error_or_a_crash_of_the_voice_ends_only_its_job() {
        let voice = FakeVoice::default();
        let desk = fake_desk(&voice, LONG);
        for (id, text, expected) in [
            ("gone", "Hello.", "gone"),
            ("any", "broken", "broken"),
            ("any", "never", NOT_SAID),
            ("any", "panic", STOPPED),
        ] {
            let answers = ask(&desk, id, &[text], For::Listening(1));
            assert_eq!(answer(&answers), Err(expected.into()));
            let answers = ask(&desk, "any", &["Hello."], For::Listening(1));
            assert!(answer(&answers).is_ok(), "after {text}");
        }
        // A sentence that went wrong says nothing against the model.
        assert_eq!(voice.unloads.load(SeqCst), 3);
    }

    #[test]
    fn the_model_leaves_the_memory_when_nobody_reads() {
        let voice = FakeVoice::default();
        let desk = fake_desk(&voice, Duration::from_millis(50));
        std::thread::sleep(Duration::from_millis(150));
        // Nothing was loaded yet.
        assert_eq!(voice.unloads.load(SeqCst), 0);
        for round in 1..=2 {
            assert!(answer(&ask(&desk, "any", &["Hello."], For::Listening(1))).is_ok());
            let start = Instant::now();
            while voice.unloads.load(SeqCst) < round {
                assert!(start.elapsed() < Duration::from_secs(20));
                std::thread::sleep(Duration::from_millis(5));
            }
            std::thread::sleep(Duration::from_millis(150));
            assert_eq!(voice.unloads.load(SeqCst), round);
        }
    }

    #[test]
    fn the_voices_are_removed_with_no_model_in_the_memory() {
        let voice = FakeVoice::default();
        let desk = fake_desk(&voice, LONG);
        let folder = tempfile::tempdir().unwrap();
        let voices = folder.path().join("voices");
        fs::create_dir_all(voices.join("fr")).unwrap();
        fs::write(voices.join("fr").join("model.safetensors"), b"x").unwrap();
        for _ in 0..2 {
            let path = voices.clone();
            assert_eq!(desk.alone(move || remove_all(&path)), Some(Ok(())));
            assert!(!voices.exists());
        }
        assert_eq!(voice.unloads.load(SeqCst), 2);
    }

    #[test]
    fn the_page_gets_the_times_then_the_sound() {
        let sentences = texts(&["Ten chars.", "***"]);
        let speech = speak(&mut FakeVoice::default(), &sentences, &|| false).unwrap();
        let samples = speech.sound.samples.clone();
        let bytes = speech.into_bytes();
        let length = u32::from_le_bytes(bytes[..4].try_into().unwrap()) as usize;
        let table: serde_json::Value = serde_json::from_slice(&bytes[4..4 + length]).unwrap();
        assert_eq!(
            table,
            serde_json::json!({
                "durationMs": 1050,
                "sentences": [
                    { "startMs": 0, "endMs": 500 },
                    { "startMs": 750, "endMs": 1050 },
                ],
                "isUnsaid": false,
            })
        );
        let mut wav = hound::WavReader::new(&bytes[4 + length..]).unwrap();
        assert_eq!((wav.spec().sample_rate, wav.spec().channels), (24_000, 1));
        let read: Vec<i16> = wav.samples::<i16>().map(Result::unwrap).collect();
        assert_eq!(read, samples);
    }

    /// The audio file of the pieces, made in "tts" and moved to "Downloads".
    fn export_to(
        folder: &Path,
        desk: &Desk,
        pieces: &[&[&str]],
        tell: &mut dyn FnMut(ExportProgress),
    ) -> Result<PathBuf, String> {
        let pieces = pieces.iter().map(|piece| texts(piece)).collect();
        let folders = [&*folder.join("tts"), &*folder.join("Downloads")];
        export(desk, "A: title?", "any", pieces, folders, tell)
    }

    fn names(folder: &Path) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(folder)
            .into_iter()
            .flatten()
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .collect();
        names.sort();
        names
    }

    #[test]
    fn an_export_is_an_opus_file_beside_the_others() {
        let desk = fake_desk(&FakeVoice::default(), LONG);
        let folder = tempfile::tempdir().unwrap();
        let mut told: Vec<ExportProgress> = vec![];
        let pieces: [&[&str]; 3] = [&["Ten chars.", "Ten chars."], &["***"], &["Ten chars."]];
        for name in ["A title.opus", "A title (2).opus", "A title (3).opus"] {
            told.clear();
            let mut tell = |progress| told.push(progress);
            let path = export_to(folder.path(), &desk, &pieces, &mut tell).unwrap();
            assert_eq!(path, folder.path().join("Downloads").join(name));
            assert!(told.iter().all(|told| told.total == 3 && told.skipped == 0));
            assert!(told.iter().map(|told| told.done).eq(0..=3));
            // Three sentences with their pauses and a silence.
            let length = length_ms(&path);
            assert!(length.abs_diff(3 * 750 + 300) < 2, "{length} ms");
        }
        assert!(names(&folder.path().join("tts")).is_empty());
    }

    #[test]
    fn an_export_that_fails_or_is_cancelled_leaves_no_file() {
        let voice = FakeVoice::default();
        let desk = fake_desk(&voice, LONG);
        let folder = tempfile::tempdir().unwrap();
        let left =
            |folder: &Path| [names(&folder.join("tts")), names(&folder.join("Downloads"))].concat();
        let quiet = &mut |_: ExportProgress| {};

        // A voice that never gets a sentence right is not tried with them all.
        let result = export_to(folder.path(), &desk, &[&["never"][..]; 100], quiet);
        assert_eq!(result, Err(NOT_SAID.into()));
        let tries = MOST_FAILED_AT_FIRST * (2 + 2 * TRIES);
        assert_eq!(lock(&voice.said).len(), tries);
        assert!(left(folder.path()).is_empty());

        let result = export_to(folder.path(), &desk, &[&["broken"]], quiet);
        assert_eq!(result, Err("broken".into()));
        for empty in [&[][..], &[&[][..]], &[&["***", ""][..]]] {
            let result = export_to(folder.path(), &desk, empty, quiet);
            assert_eq!(result, Err(NOTHING.into()));
        }

        // While a piece is read, and after the last one.
        let other = desk.clone();
        let mut cancel = |progress: ExportProgress| {
            if progress.done == 1 {
                let desk = other.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_millis(20));
                    desk.cancel_file();
                });
            }
        };
        let result = export_to(folder.path(), &desk, &[&["One."], &["wait"]], &mut cancel);
        assert_eq!(result, Err(EXPORT_CANCELLED.into()));
        let mut cancel = |_: ExportProgress| desk.cancel_file();
        let result = export_to(folder.path(), &desk, &[&["One."]], &mut cancel);
        assert_eq!(result, Err(EXPORT_CANCELLED.into()));
        assert!(left(folder.path()).is_empty());
    }

    #[test]
    fn a_voice_at_another_rate_keeps_its_length_in_the_file() {
        let folder = tempfile::tempdir().unwrap();
        for rate in [16_000, 22_050, 24_000] {
            let path = folder.path().join(format!("{rate}.opus"));
            let mut file = AudioFile::create(&path).unwrap();
            for _ in 0..5 {
                let samples = vec![1_000; rate as usize / 2];
                file.add(&Sound { rate, samples }).unwrap();
            }
            file.finish().unwrap();
            let mut samples = compact_audio::open(&path).unwrap();
            let count = std::iter::from_fn(|| samples.next()).count();
            assert!(count.abs_diff(40_000) < 32, "{rate}: {count}");
        }
    }

    /// How long an exported file is.
    fn length_ms(path: &Path) -> usize {
        let mut samples = compact_audio::open(path).unwrap();
        std::iter::from_fn(|| samples.next()).count() / 16
    }

    #[test]
    fn a_silence_does_not_choose_the_rate_of_the_file() {
        let folder = tempfile::tempdir().unwrap();
        for rate in [16_000, 22_050, 44_100] {
            let path = folder.path().join(format!("{rate}.opus"));
            let mut file = AudioFile::create(&path).unwrap();
            let silent = || Sound {
                rate: USUAL_RATE,
                samples: vec![0; USUAL_RATE as usize * 3 / 10],
            };
            let spoken = || Sound {
                rate,
                samples: vec![1_000; rate as usize * 2],
            };
            for sound in [silent(), spoken(), silent(), spoken()] {
                file.add(&sound).unwrap();
            }
            file.finish().unwrap();
            let length = length_ms(&path);
            assert!(length.abs_diff(4_600) < 5, "{rate}: {length} ms");
        }
    }

    #[test]
    fn a_sentence_that_cannot_be_read_is_a_silence_in_the_file() {
        let desk = fake_desk(&FakeVoice::default(), LONG);
        let folder = tempfile::tempdir().unwrap();
        let quiet = &mut |_: ExportProgress| {};
        let pieces: [&[&str]; 3] = [&["Ten chars."], &["Ten chars.", "never"], &["Ten chars."]];
        let path = export_to(folder.path(), &desk, &pieces, quiet).unwrap();
        let expected = 3 * 750 + NOTHING_MS as usize;
        assert!(length_ms(&path).abs_diff(expected) < 5);
        // The page is told, once the sentence is given up.
        let mut skipped = vec![];
        let mut tell = |progress: ExportProgress| skipped.push(progress.skipped);
        export_to(folder.path(), &desk, &pieces, &mut tell).unwrap();
        assert_eq!(skipped, [0, 0, 1, 1]);
    }

    #[test]
    fn a_purge_ends_the_reading_and_the_export() {
        let voice = FakeVoice::default();
        let desk = fake_desk(&voice, LONG);
        let folder = tempfile::tempdir().unwrap();
        let (other, path) = (desk.clone(), folder.path().to_path_buf());
        let exported = std::thread::spawn(move || {
            export_to(&path, &other, &[&["One."], &["wait"]], &mut |_| {})
        });
        while !lock(&voice.said).iter().any(|(part, _)| part == "wait") {
            std::thread::sleep(Duration::from_millis(1));
        }
        let page = ask(&desk, "any", &["Private."], For::Listening(7));
        let guard = desk.stop_all();
        // Its file went before the books do.
        assert!(names(&folder.path().join("tts")).is_empty());
        assert!(names(&folder.path().join("Downloads")).is_empty());
        assert_eq!(answer(&page), Err(CANCELLED.into()));
        assert_eq!(exported.join().unwrap(), Err(EXPORT_CANCELLED.into()));

        // Nothing begins while they are deleted, and everything works after.
        let again = || export_to(folder.path(), &desk, &[&["One."]], &mut |_| {});
        assert_eq!(again(), Err(EXPORT_RUNNING.into()));
        drop(guard);
        assert!(again().is_ok());
        assert!(answer(&ask(&desk, "any", &["New."], For::Listening(8))).is_ok());
    }

    #[test]
    fn everything_can_be_heard_again_after_a_purge() {
        let desk = fake_desk(&FakeVoice::default(), LONG);
        // The samples of the voices have the highest generation of the page.
        let sample = For::Listening(u32::MAX.into());
        assert!(answer(&ask(&desk, "any", &["A sample."], sample)).is_ok());
        drop(desk.stop_all());
        assert!(answer(&ask(&desk, "any", &["A book."], For::Listening(9))).is_ok());
        assert!(answer(&ask(&desk, "any", &["A sample."], sample)).is_ok());
    }

    #[test]
    fn a_title_becomes_a_safe_file_name() {
        for (title, name) in [
            ("Le Petit Prince", "Le Petit Prince"),
            ("  a \n b\t ", "a b"),
            ("C:\\x/../y*?.txt", "C x .. y .txt"),
            ("..\\..\\Windows", "Windows"),
            ("fin...", "fin"),
            ("", "Sonolect"),
            ("???", "Sonolect"),
            ("...", "Sonolect"),
            ("con", "_con"),
            ("NUL .txt", "_NUL .txt"),
            ("COM1", "_COM1"),
            ("COM10", "COM10"),
            ("Consul", "Consul"),
            ("a\u{202e}gpj.exe", "agpj.exe"),
            ("L’Étranger : tome 1", "L’Étranger tome 1"),
        ] {
            assert_eq!(file_name(title), name, "{title:?}");
        }
        assert_eq!(file_name(&"é".repeat(300)).chars().count(), 100);
        // Linux counts bytes, and takes 255 of them.
        let name = file_name(&"战争与和平".repeat(24));
        assert_eq!(
            name,
            "战争与和平".repeat(24).chars().take(66).collect::<String>()
        );
        assert!(name.len() <= 200);
    }

    #[test]
    fn a_voice_tells_what_is_left_to_download() {
        let folder = tempfile::tempdir().unwrap();
        let voices = natural_voices(folder.path());
        assert_eq!(voices.len(), natural_voice::voices().len());
        let first = &voices[0];
        assert_eq!(first.id, "natural:fr:estelle");
        assert_eq!(
            (first.name.as_str(), first.language.as_str()),
            ("Estelle", "fr")
        );
        assert!(!first.installed);
        assert_eq!(first.download_bytes, 246_403 + 7_571_256 + 219_029_196);
        let voice = natural_voice::Voice::parse("fr:estelle").unwrap();
        for (path, file) in voice.files(folder.path()) {
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            let made = fs::File::create(path).unwrap();
            made.set_len(file.size).unwrap();
        }
        let voices = natural_voices(folder.path());
        assert!(voices[0].installed && voices[0].download_bytes == 0);
        // The model is there for the others.
        assert_eq!(voices[1].download_bytes, 6_244_152);
        assert_eq!(voices[2].id, "natural:en:alba");
        assert_eq!(voices[2].download_bytes, 245_020 + 6_244_152 + 219_029_196);
        let json = serde_json::to_value(&voices[0]).unwrap();
        assert_eq!(
            json,
            serde_json::json!({
                "id": "natural:fr:estelle", "name": "Estelle", "language": "fr",
                "engine": "natural", "installed": true, "downloadBytes": 0,
            })
        );
        for voice in system_voices() {
            assert!(voice.id.starts_with("system:") && voice.installed);
        }
    }

    #[test]
    fn a_natural_voice_is_only_offered_once_it_has_spoken() {
        let folder = tempfile::tempdir().unwrap();
        assert!(offers_natural_voices(Some(OsStr::new("1"))));
        for setting in [None, Some(OsStr::new("")), Some(OsStr::new("0"))] {
            assert_eq!(offers_natural_voices(setting), NATURAL_VOICES_ARE_READY);
        }
        let voices = || natural_voices(folder.path());
        assert_eq!(listed(voices(), true).len(), voices().len());
        assert!(listed(voices(), false).is_empty());
        // One that is here already stays.
        let mut voices = voices();
        voices[3].installed = true;
        let id = voices[3].id.clone();
        let left = listed(voices, false);
        assert_eq!((left.len(), &left[0].id), (1, &id));
    }

    #[test]
    fn an_unknown_or_missing_voice_is_an_error() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().to_path_buf();
        let desk = Desk::open(LONG, move || Installed {
            folders: [path.clone(), path],
            natural: None,
            system: None,
        });
        for id in ["", "estelle", "natural:", "natural:fr:cosette", "edge:x"] {
            let answers = ask(&desk, id, &["Hello."], For::Listening(1));
            assert_eq!(answer(&answers), Err(UNKNOWN.into()), "{id}");
        }
        let answers = ask(
            &desk,
            "natural:fr:estelle",
            &["Bonjour."],
            For::Listening(1),
        );
        assert_eq!(
            answer(&answers),
            Err("This voice is not installed. Download it first.".into())
        );
        let answers = ask(&desk, "system:nobody", &["Hello."], For::Listening(1));
        assert!(answer(&answers).is_err());
    }

    /// The whole way with a voice of this computer.
    #[cfg(target_os = "windows")]
    #[test]
    fn a_voice_of_windows_reads_and_is_cancelled() {
        let voices = system_voice::voices_for_a_test();
        let ids: Vec<String> = voices.iter().map(|v| format!("{SYSTEM}{}", v.id)).collect();
        let Some(first) = ids.first() else {
            return;
        };
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("tts");
        let desk = Desk::open(LONG, move || Installed {
            folders: [path.clone(), path],
            natural: None,
            system: None,
        });
        let sentences = [
            "Hello, how are you today?",
            "***",
            "It costs 1 234,50 € since 1984!",
            "你好世界。",
        ];
        let speech = answer(&ask(&desk, first, &sentences, For::Listening(1))).unwrap();
        let lengths: Vec<u64> = speech
            .sentences
            .iter()
            .map(|time| time.end_ms - time.start_ms)
            .collect();
        println!("{} {lengths:?}", voices[0].name);
        assert!((700..6_000).contains(&lengths[0]));
        assert_eq!(lengths[1], NOTHING_MS);
        assert!((1_500..15_000).contains(&lengths[2]));
        // The text and the sound were never in a file.
        assert!(!folder.path().join("tts").exists());

        for (id, name) in ids.iter().zip(voices.iter().map(|voice| &voice.name)) {
            for text in MIXED {
                let spoken = answer(&ask(&desk, id, &[text], For::Listening(1)));
                assert!(spoken.is_ok(), "{name}: {text}");
            }
            // A title it leaves out does not change the sound of the rest.
            let hello: &[&str] = &["Hello, how are you today?"];
            let length = |pieces: &[&[&str]]| {
                let pieces = pieces.iter().map(|piece| texts(piece)).collect();
                let folders = [&*folder.path().join("file"), folder.path()];
                let path = export(&desk, "A", id, pieces, folders, &mut |_| {}).unwrap();
                length_ms(&path)
            };
            let (alone, titled) = (length(&[hello]), length(&[&["Война и мир"], hello]));
            println!("{name}: {alone} ms, with a title {titled} ms");
            assert!(titled >= alone, "{name}: {alone} {titled}");
        }

        let many = vec!["Hello, how are you today?"; 200];
        let answers = ask(&desk, first, &many, For::Listening(2));
        std::thread::sleep(Duration::from_millis(100));
        let start = Instant::now();
        desk.cancel_listening(2);
        assert_eq!(answer(&answers), Err(CANCELLED.into()));
        assert!(start.elapsed() < Duration::from_secs(3));
    }

    #[test]
    fn what_a_crash_left_is_removed_at_the_start() {
        let folder = tempfile::tempdir().unwrap();
        let passing = folder.path().join("tts");
        // On the first start there is no such folder.
        empty(&passing);
        fs::create_dir_all(passing.join("kept")).unwrap();
        let crashed = other_process();
        let ids = [crashed.id(), std::process::id()];
        end(crashed);
        for id in ids {
            for name in [
                "speech-ID-0.txt",
                "local-speech-ID-0.wav",
                "export-ID-0.opus",
            ] {
                let name = name.replace("ID", &id.to_string());
                fs::write(passing.join(name), b"private").unwrap();
            }
        }
        fs::write(passing.join("of nobody"), b"private").unwrap();
        empty(&passing);
        assert_eq!(names(&passing), ["kept"]);
    }

    #[test]
    fn the_files_of_another_copy_that_runs_are_left_alone() {
        let folder = tempfile::tempdir().unwrap();
        let other = other_process();
        let [export, text] = ["export-ID-3.opus", "speech-ID-0.txt"]
            .map(|name| name.replace("ID", &other.id().to_string()));
        for name in [&export, &text] {
            fs::write(folder.path().join(name), b"private").unwrap();
        }
        empty(folder.path());
        let files = [export, text];
        assert_eq!(names(folder.path()), files);

        // The number of a process can be given again: no file stays for ever.
        let old = std::time::SystemTime::now() - Duration::from_secs(3 * 24 * 3600);
        let file = fs::File::options()
            .write(true)
            .open(folder.path().join(&files[1]));
        file.unwrap().set_modified(old).unwrap();
        empty(folder.path());
        assert_eq!(names(folder.path()), files[..1]);

        end(other);
        empty(folder.path());
        assert!(names(folder.path()).is_empty());
    }

    /// The memory of this process in MB, as the system counts it.
    fn memory() -> u64 {
        let id = std::process::id().to_string();
        let digits = |text: &str| -> u64 {
            let digits: String = text.chars().filter(char::is_ascii_digit).collect();
            digits.parse().unwrap_or_default()
        };
        let run = |program: &str, arguments: &[&str]| {
            let output = std::process::Command::new(program).args(arguments).output();
            String::from_utf8_lossy(&output.unwrap().stdout).into_owned()
        };
        let kilobytes = if cfg!(windows) {
            let filter = format!("PID eq {id}");
            let line = run("tasklist", &["/FI", &filter, "/FO", "CSV", "/NH"]);
            digits(line.rsplit(",\"").next().unwrap_or_default())
        } else {
            digits(&run("ps", &["-o", "rss=", "-p", &id]))
        };
        kilobytes / 1024
    }

    /// Speaks with the real files, which no test may download. The folder is
    /// that of the app: "fr" and "en", as in `Voice::files`.
    ///
    /// SONOLECT_VOICES=<folder> cargo test --release real_voices -- --ignored --nocapture
    ///
    /// With SONOLECT_VOICES_OUT the sounds are written there, to be listened
    /// to.
    #[test]
    #[ignore = "needs the downloaded voices"]
    fn real_voices_speak() {
        let folder = PathBuf::from(std::env::var("SONOLECT_VOICES").expect("SONOLECT_VOICES"));
        let out = std::env::var("SONOLECT_VOICES_OUT").map(PathBuf::from);
        let mut engine = Installed {
            folders: [folder.clone(), folder.clone()],
            natural: None,
            system: None,
        };
        let french = texts(&[
            "Bonjour.",
            "Le 3 mai 1998, à 14h30, Mme Dupont paya 12,50 € pour ses livres.",
            "« Vraiment ? » demanda-t-il ; puis il se tut, et l'on n'entendit plus rien.",
            "Chapitre IV",
        ]);
        let english = texts(&[
            "Good morning.",
            "On May 3rd, 1998, at 2:30 pm, Mrs. Jones paid $12.50 for her books.",
            "\u{201c}Really?\u{201d} he asked; then he fell silent, and nothing more was heard.",
            "Chapter IV",
        ]);
        println!("memory at the start: {} MB", memory());
        let mut count = 0;
        for voice in natural_voices(&folder) {
            if !voice.installed {
                continue;
            }
            count += 1;
            // Special tokens would need another call of the tokenizer.
            let tokenizer = fs::read(folder.join(&voice.language).join("tokenizer.json")).unwrap();
            let tokenizer: serde_json::Value = serde_json::from_slice(&tokenizer).unwrap();
            assert!(tokenizer["post_processor"].is_null(), "{}", voice.id);

            let sentences = match voice.language.as_str() {
                "fr" => &french,
                _ => &english,
            };
            let start = Instant::now();
            let speaker = engine.voice(&voice.id).unwrap();
            let loaded = start.elapsed();
            speak(speaker, &sentences[1..2], &|| false).unwrap();
            let first = start.elapsed();
            let start = Instant::now();
            let speech = speak(speaker, sentences, &|| false).unwrap();
            let seconds = speech.duration_ms() as f64 / 1000.0;
            println!(
                "{}: ready in {loaded:?}, first sentence after {first:?}, {seconds:.1} s of sound at {:.1} times real time, {} MB",
                voice.id,
                seconds / start.elapsed().as_secs_f64(),
                memory()
            );
            println!("  {:?}", speech.sentences);
            if let Ok(out) = &out {
                fs::create_dir_all(out).unwrap();
                let name = format!("{}.wav", voice.id.replace(':', "-"));
                let wav = system_voice::wav(speech.sound.rate, &speech.sound.samples);
                fs::write(out.join(name), wav).unwrap();
            }
        }
        engine.unload();
        println!("memory at the end: {} MB", memory());
        assert!(count > 0, "no voice in {}", folder.display());
    }
}
