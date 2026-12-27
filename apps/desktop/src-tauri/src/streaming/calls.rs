//! A call: what the user says (the microphone, from the page) and what the
//! others say (the sound of the computer, from here), recorded as one note
//! with two sides. Who said what comes from the side, never from a guess.
//!
//! Each side is written as it comes in, so a crash loses nothing: the note is
//! in the library with an error, and can be transcribed again with both
//! sides. A dictation meanwhile is a recording of its own and comes first in
//! the engine.

use super::*;
use crate::system_audio;
use local_history::Sides;
use track::{Clock, Side, SideState, Track};

mod echo;
mod sides;
#[cfg(test)]
mod tests;
mod track;

pub use sides::mix;

/// The call was as long as the user allows.
pub const FULL: &str = "The call reached its longest length.";
const ONE_AT_A_TIME: &str = "A call is already being recorded.";
/// How often a call looks at itself, and tells the page.
const TICK: Duration = Duration::from_millis(200);
/// How often the text so far is saved, for a crash.
const SAVE_EVERY: Duration = Duration::from_secs(30);
/// How long to wait before the sound of the computer is tried again, after
/// its device went away.
const LISTEN_AGAIN: Duration = Duration::from_secs(2);
/// The page sends a piece of the microphone every half second.
const MICROPHONE_PAUSE: Duration = Duration::from_millis(1_500);
/// The sound of the computer comes every few milliseconds, or not at all.
const COMPUTER_PAUSE: Duration = Duration::from_millis(300);

/// Whether a call has its two sides on the disk.
pub fn has_sides(directory: &Path, id: &str) -> bool {
    [Side::You, Side::Others]
        .into_iter()
        .any(|side| sides::side_file(directory, id, side).is_some())
}

/// How long a call is, by what is on the disk of its two sides.
pub fn length_ms(directory: &Path, id: &str) -> u64 {
    [Side::You, Side::Others]
        .into_iter()
        .filter_map(|side| compact_audio::length(&sides::side_file(directory, id, side)?))
        .max()
        .map_or(0, |samples| samples * 1000 / SAMPLE_RATE)
}

/// The sound of the others alone, where their voices are told apart.
pub fn others_file(directory: &Path, id: &str) -> Option<PathBuf> {
    sides::side_file(directory, id, Side::Others)
}

/// Makes the sound to play of a call that a crash cut short.
pub fn mix_if_missing(directory: &Path, id: &str) -> Result<(), String> {
    if compact_audio::audio_file(directory, id).is_some() || is_live(id) {
        return Ok(());
    }
    static MIXING: Mutex<()> = Mutex::new(());
    let _one_at_a_time = MIXING
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let _hold = compact_audio::hold(id);
    mix(directory, id).map(drop)
}

// ── Two sides, one clock ──────────────────────────────────────────────

/// What writes down one side of a call.
struct Listener {
    ear: sides::Ear,
    preview: Option<Previewer>,
}

/// The two sides of a call while it is recorded.
struct TwoSides {
    clock: Clock,
    you: Track,
    others: Track,
    longest: Duration,
    /// Nothing more comes of the others.
    others_complete: Arc<AtomicBool>,
}

impl TwoSides {
    fn begin(
        directory: &Path,
        id: &str,
        you: Listener,
        others: Listener,
        joined: usize,
        longest: Duration,
        stopped: &Arc<AtomicBool>,
    ) -> Result<Self, String> {
        let pace = || Pace {
            joined,
            // Somebody who dictates waits for the text; a call does not.
            gives_way: dictating,
            silence: SILENCE_RMS,
            stopped: Arc::clone(stopped),
            in_memory: false,
        };
        let path = |side| directory.join(format!("{}.wav", sides::stem(id, side)));
        let theirs = path(Side::Others);
        let mut others_recorder = Recorder::begin(
            &theirs,
            sides::on_time(others.ear.transcribe),
            others.ear.on_partial,
            pace(),
        )?;
        if let Some(show) = others.preview {
            others_recorder.show_open_piece(show);
        }
        let others_complete = Arc::<AtomicBool>::default();
        let heard = sides::others_so_far(&theirs, Some(Arc::clone(&others_complete)))?;
        let mut your_recorder = Recorder::begin(
            &path(Side::You),
            sides::without_echo(you.ear.transcribe, heard),
            you.ear.on_partial,
            pace(),
        )?;
        if let Some(show) = you.preview {
            let heard = sides::others_so_far(&theirs, None)?;
            your_recorder.show_open_piece(sides::own_words(show, heard));
        }
        Ok(Self {
            clock: Clock::start(),
            you: Track::new(your_recorder, MICROPHONE_PAUSE),
            others: Track::new(others_recorder, COMPUTER_PAUSE),
            longest,
            others_complete,
        })
    }

    /// How much of the call is written down.
    fn length_ms(&self) -> u64 {
        self.you.length_ms().max(self.others.length_ms())
    }

    /// The call may become as long as this from now on. A limit it is over
    /// already would end it at once: then the one it has stays. Returns the
    /// limit it has now.
    fn may_last(&mut self, longest: Duration) -> Duration {
        if longest > self.now() {
            self.longest = longest;
        }
        self.longest
    }

    /// The time of the call, which ends at its limit.
    fn now(&mut self) -> Duration {
        self.clock.now().min(self.longest)
    }

    fn is_full(&mut self) -> bool {
        self.now() >= self.longest
    }

    fn add(&mut self, side: Side, format: PcmFormat, samples: &[i16]) -> Result<(), String> {
        let now = self.now();
        self.add_at(now, side, format, samples)
    }

    fn add_at(
        &mut self,
        now: Duration,
        side: Side,
        format: PcmFormat,
        samples: &[i16],
    ) -> Result<(), String> {
        if now >= self.longest {
            return Err(FULL.into());
        }
        match side {
            Side::You => &mut self.you,
            Side::Others => &mut self.others,
        }
        .add(now, format, samples)
    }

    /// Both sides follow the clock, also one that gives nothing.
    fn keep_up(&mut self, now: Duration) -> Result<(), String> {
        self.you.keep_up(now)?;
        self.others.keep_up(now)
    }

    /// Waits for the last words of both sides.
    fn finish(mut self, names: &Sides) -> Result<Outcome, String> {
        let now = self.now();
        self.finish_at(now, names)
    }

    fn finish_at(mut self, now: Duration, names: &Sides) -> Result<Outcome, String> {
        // First the sound of both sides is complete, then their text.
        self.others.end(now)?;
        self.others_complete.store(true, Ordering::SeqCst);
        self.you.end(now)?;
        let others = self.others.finish();
        let you = self.you.finish();
        Ok(sides::join(you?, others?, names))
    }

    fn abandon(self) {
        self.others_complete.store(true, Ordering::SeqCst);
        self.you.abandon();
        self.others.abandon();
    }
}

// ── The call in progress ──────────────────────────────────────────────

struct Call {
    record: local_history::Capture,
    sides: TwoSides,
    names: Sides,
    /// The online speech service both sides are sent to, when there is one.
    provider: Option<String>,
    /// Keeps its files from being compressed while they are written.
    hold: compact_audio::Hold,
    took_over: [TookOver; 2],
    /// What was understood so far, for a page that was loaded again and for
    /// a crash.
    heard: Text,
    /// Who is invited: the engine expects their names.
    people: People,
    /// Why the sound of the computer is not recorded right now.
    others_problem: Option<String>,
    /// Ends the sound of the computer.
    feed: Feed,
    /// Ends the transcription of both sides, also while it gives way to a
    /// dictation.
    stopped: Arc<AtomicBool>,
}

impl Call {
    fn so_far(&self) -> local_history::Capture {
        so_far(&self.record, &self.heard, self.sides.length_ms())
    }

    /// Stops, and forgets what was heard. Its files are for others to remove.
    fn forget(self) {
        self.stopped.store(true, Ordering::SeqCst);
        self.sides.abandon();
        if let Ok(mut heard) = self.heard.lock() {
            heard.clear();
        }
    }
}

type Text = Arc<Mutex<Vec<WhisperSegment>>>;
/// The names in the event of a call. The calendar gives them once it was read.
type People = Arc<Mutex<Vec<String>>>;

/// This thread transcribes a piece of a call with these people next.
fn expect(people: &People) {
    NAMES.set(
        people
            .lock()
            .map(|people| people.clone())
            .unwrap_or_default(),
    );
}

/// One call at a time: there is one user.
static CALL: Mutex<Option<Call>> = Mutex::new(None);

fn call() -> std::sync::MutexGuard<'static, Option<Call>> {
    CALL.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

pub fn is_on() -> bool {
    call().is_some()
}

/// The call that is recorded and those whose last words are being written
/// down: the library does not know them yet. One lock is taken within the
/// other, as in `call_finish`: a call is always in one of the two.
pub fn ids() -> Vec<String> {
    let call = call();
    let mut ids: Vec<String> = call.iter().map(|call| call.record.id.clone()).collect();
    if let Ok(finishing) = FINISHING.lock() {
        ids.extend(
            finishing
                .iter()
                .filter(|finishing| finishing.source == Source::Call)
                .map(|finishing| finishing.id.clone()),
        );
    }
    ids
}

/// What happens with the call `id`, while it is recorded.
fn with_call<T>(id: &str, act: impl FnOnce(&mut Call) -> T) -> Option<T> {
    call().as_mut().filter(|call| call.record.id == id).map(act)
}

fn add(id: &str, side: Side, format: PcmFormat, samples: &[i16]) -> Result<(), String> {
    with_call(id, |call| call.sides.add(side, format, samples))
        .unwrap_or_else(|| Err(NOT_IN_PROGRESS.into()))
}

// ── Its last words ────────────────────────────────────────────────────

/// What is known of a call that has ended while its last words are written
/// down. After an hour on a slow computer that takes minutes, in which a
/// crash or the end of the app must not cost what was understood before.
struct LastWords {
    record: local_history::Capture,
    heard: Text,
}

/// Locked while a call is saved, so that the finished note is never written
/// before its text so far: `Ending` goes in before the call ends, and out
/// before the note is finished.
static LAST_WORDS: Mutex<Vec<LastWords>> = Mutex::new(Vec::new());

fn last_words() -> std::sync::MutexGuard<'static, Vec<LastWords>> {
    LAST_WORDS
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// A call whose last words are written down, until this is dropped.
struct Ending(String);

impl Ending {
    /// Before the call is taken out, so that it is always known somewhere.
    fn begin(id: &str) -> Result<Self, String> {
        let (record, heard) = with_call(id, |call| (call.so_far(), Arc::clone(&call.heard)))
            .ok_or(NOT_IN_PROGRESS)?;
        last_words().push(LastWords { record, heard });
        Ok(Self(id.to_owned()))
    }
}

impl Drop for Ending {
    fn drop(&mut self) {
        last_words().retain(|one| one.record.id != self.0);
    }
}

fn is_ending(id: &str) -> bool {
    last_words().iter().any(|one| one.record.id == id)
}

/// Saves the text so far of every call that is no finished note yet.
fn save_everything(save: &mut dyn FnMut(&mut local_history::Capture)) {
    // Also for the call that is recorded: it cannot end before it is saved.
    let ending = last_words();
    let record = call().as_ref().map(Call::so_far);
    if let Some(mut record) = record {
        save(&mut record);
    }
    for one in ending.iter() {
        save(&mut so_far(&one.record, &one.heard, one.record.duration_ms));
    }
}

/// Puts new segments where they belong in time.
fn insert(heard: &Text, segments: &[WhisperSegment]) {
    let Ok(mut heard) = heard.lock() else {
        return;
    };
    for segment in segments {
        let at = heard.partition_point(|other| other.start_ms <= segment.start_ms);
        heard.insert(at, segment.clone());
    }
}

/// Tells the page what one side said, with its name.
fn side_sink(app: &tauri::AppHandle, id: &str, side: Side, name: &str, heard: Text) -> PartialSink {
    let tell = partial_sink(app, id);
    let name = name.to_owned();
    Box::new(move |segments, language| {
        let mut segments = segments.to_vec();
        for segment in &mut segments {
            echo::forget_mark(segment);
        }
        sides::mark(&mut segments, side, &name);
        insert(&heard, &segments);
        tell(&segments, language);
    })
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SidePreview {
    capture_id: String,
    start_ms: u64,
    text: String,
    track: &'static str,
}

/// Sends the words of one side while they are spoken.
fn side_preview(
    app: &tauri::AppHandle,
    id: &str,
    side: Side,
    language: Option<String>,
    model_path: PathBuf,
    people: &People,
) -> Previewer {
    let (app, capture_id) = (app.clone(), id.to_owned());
    let people = Arc::clone(people);
    let mut show = local_previewer(language, model_path, false, false, move |start_ms, text| {
        let _ = app.emit(
            "capture-preview",
            SidePreview {
                capture_id: capture_id.clone(),
                start_ms,
                text,
                track: side.word(),
            },
        );
    });
    Box::new(move |open, said, stop| {
        if !dictating() {
            expect(&people);
            show(open, said, stop);
        }
    })
}

/// Lets the engine expect the names of the people in the call.
fn with_people(mut transcribe: Transcriber, people: &People) -> Transcriber {
    let people = Arc::clone(people);
    Box::new(move |samples| {
        expect(&people);
        let heard = transcribe(samples);
        // An online service does not take them, and the next recording of
        // this thread is another one.
        NAMES.take();
        heard
    })
}

// ── The sound of the computer ─────────────────────────────────────────

type Closer = Arc<Mutex<Option<system_audio::Closer>>>;

/// The thread that hands over what the others say.
struct Feed {
    closing: Arc<AtomicBool>,
    close: Closer,
    thread: Option<thread::JoinHandle<()>>,
}

impl Feed {
    fn none() -> Self {
        Self {
            closing: Arc::default(),
            close: Arc::default(),
            thread: None,
        }
    }

    /// Listens until it is told to stop. A device that goes away (a headset
    /// that was unplugged) is followed by the one Windows chooses next.
    fn begin(id: &str) -> Result<Self, String> {
        let closing = Arc::new(AtomicBool::new(false));
        let close = Closer::default();
        let thread = thread::Builder::new()
            .name("call-sound".into())
            .spawn({
                let (id, closing, close) =
                    (id.to_owned(), Arc::clone(&closing), Arc::clone(&close));
                move || {
                    while !closing.load(Ordering::SeqCst) {
                        let problem = listen(&id, &closing, &close);
                        if closing.load(Ordering::SeqCst) {
                            break;
                        }
                        if with_call(&id, |call| call.others_problem = Some(problem)).is_none() {
                            break;
                        }
                        let again = Instant::now() + LISTEN_AGAIN;
                        while Instant::now() < again && !closing.load(Ordering::SeqCst) {
                            thread::sleep(WAY_CHECK);
                        }
                    }
                }
            })
            .map_err(|error| format!("Cannot start recording system audio: {error}"))?;
        Ok(Self {
            closing,
            close,
            thread: Some(thread),
        })
    }

    /// Tells it to stop. Not under the lock of the call: it still hands over
    /// what it has.
    fn end(&mut self) {
        self.closing.store(true, Ordering::SeqCst);
        end_source(&self.close);
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

fn end_source(close: &Closer) {
    let close = close.lock().ok().and_then(|mut close| close.take());
    if let Some(close) = close {
        close();
    }
}

/// Hands over the sound of the computer until it ends, and says why.
fn listen(id: &str, closing: &Arc<AtomicBool>, close: &Closer) -> String {
    // The recording keeps in step with the clock by itself.
    let no_clock = || Duration::ZERO;
    let (mut source, closer) = match system_audio::open(closing, Quality::Speech) {
        Ok(opened) => opened,
        Err(problem) => return problem,
    };
    if let Ok(mut close) = close.lock() {
        *close = closer;
    }
    if closing.load(Ordering::SeqCst) {
        // Told to stop while it was opened.
        end_source(close);
    }
    with_call(id, |call| call.others_problem = None);
    let format = source.format();
    let ended = crate::audio_feed::pump(source.as_mut(), no_clock, |samples| {
        add(id, Side::Others, format, samples)
    });
    drop(source);
    end_source(close);
    ended.unwrap_or_else(|| "System audio stopped unexpectedly.".into())
}

// ── What the page sees ────────────────────────────────────────────────

/// How a call is doing, several times a second.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct CallState {
    capture_id: String,
    elapsed_ms: u64,
    /// It is as long as it may be: nothing more is recorded.
    full: bool,
    you: SideState,
    others: SideState,
    #[serde(skip_serializing_if = "Option::is_none")]
    others_problem: Option<String>,
}

fn state_of(call: &mut Call) -> CallState {
    let now = call.sides.now();
    // A disk that is full shows at the next piece of the microphone.
    let _ = call.sides.keep_up(now);
    CallState {
        capture_id: call.record.id.clone(),
        elapsed_ms: now.as_millis() as u64,
        full: call.sides.is_full(),
        you: call.sides.you.state(now),
        others: call.sides.others.state(now),
        others_problem: call.others_problem.clone(),
    }
}

/// The note as it would be after a crash: what was understood so far, still
/// marked for a retry and as a call that goes on.
fn so_far(
    record: &local_history::Capture,
    heard: &Text,
    duration_ms: u64,
) -> local_history::Capture {
    let mut record = record.clone();
    record.duration_ms = duration_ms;
    record.segments = heard.lock().map(|heard| heard.clone()).unwrap_or_default();
    record.transcript = (!record.segments.is_empty()).then(|| sides::text_of(&record.segments));
    record
}

/// Keeps both sides in step, tells the page and saves the text so far, until
/// the call is over and its last words are written down.
fn look_after(app: tauri::AppHandle, id: String) {
    let mut saved = Instant::now();
    loop {
        thread::sleep(TICK);
        let state = with_call(&id, state_of);
        if state.is_none() && !is_ending(&id) {
            return;
        }
        if let Some(state) = state {
            let _ = app.emit("call-state", state);
        }
        if saved.elapsed() >= SAVE_EVERY {
            saved = Instant::now();
            // The next time may go better, and the sound is there either way.
            save_everything(&mut |record| {
                let _ = local_history::write_record_if_kept(&app, record);
            });
        }
    }
}

// ── Commands ──────────────────────────────────────────────────────────

/// Starts to record a call and returns its id. `you` and `others` are the
/// names of the sides in the text. The sound of the computer is recorded from
/// here; the page sends the microphone with `call_append`.
#[tauri::command(async)]
#[allow(clippy::too_many_arguments)] // They are the names the page sends.
pub fn call_begin(
    app: tauri::AppHandle,
    language: Option<String>,
    model_path: Option<String>,
    provider: Option<String>,
    model: Option<String>,
    you: String,
    others: String,
    longest_minutes: u32,
) -> Result<String, String> {
    if is_on() {
        return Err(ONE_AT_A_TIME.into());
    }
    let names = Sides { you, others };
    let longest = minutes(longest_minutes);
    let online = is_online(provider.as_deref());
    let joined = if online { 0 } else { JOINED_CHUNK };
    let model_for_words = (!online)
        .then(|| crate::local_engine::resolve_model(&app, model_path.clone()).ok())
        .flatten();
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?;
    let id = format!("{}-{}", now.as_nanos(), std::process::id());
    let directory = local_history::directory(&app)?;
    let heard = Text::default();
    let people = People::default();
    let stopped = Arc::new(AtomicBool::new(false));
    let listener = |side: Side, name: &str| -> Result<(Listener, TookOver), String> {
        let (transcribe, took_over) = transcriber(
            &app,
            language.clone(),
            model_path.clone(),
            provider.clone(),
            model.clone(),
            Utterance::Recording,
            false,
        )?;
        let preview = model_for_words
            .clone()
            .map(|model| side_preview(&app, &id, side, language.clone(), model, &people));
        Ok((
            Listener {
                ear: sides::Ear {
                    transcribe: with_people(transcribe, &people),
                    on_partial: side_sink(&app, &id, side, name, Arc::clone(&heard)),
                },
                preview,
            },
            took_over,
        ))
    };
    let (your_ear, your_help) = listener(Side::You, &names.you)?;
    let (their_ear, their_help) = listener(Side::Others, &names.others)?;
    let told = language_told(
        &app,
        language.clone(),
        model_path.clone(),
        provider.as_deref(),
    );
    let mut record = call_record(&id, now.as_millis() as u64, told, &names);
    let hold = compact_audio::hold(&id);
    let sides = TwoSides::begin(
        &directory, &id, your_ear, their_ear, joined, longest, &stopped,
    )?;
    {
        let mut call = call();
        if call.is_some() {
            drop(call);
            sides.abandon();
            local_history::discard(&app, &id)?;
            return Err(ONE_AT_A_TIME.into());
        }
        // In the list of recordings in progress before its record is there.
        *call = Some(Call {
            record: record.clone(),
            sides,
            names,
            provider: provider.filter(|_| online),
            hold,
            took_over: [your_help, their_help],
            heard,
            people,
            others_problem: None,
            feed: Feed::none(),
            stopped,
        });
    }
    let started = local_history::write_record(&app, &mut record)
        .and_then(|()| Feed::begin(&id))
        .and_then(|feed| hand_over(&id, feed));
    if let Err(error) = started {
        if let Ok(call) = take_call(&id, |_| ()) {
            call.forget();
        }
        // Also when everything was deleted while it began.
        local_history::discard(&app, &id)?;
        return Err(error);
    }
    thread::spawn({
        let id = id.clone();
        move || look_after(app, id)
    });
    line("call begins").write();
    Ok(id)
}

/// The longest a call may be, as the user chose it: no recording is longer
/// than four hours.
fn minutes(chosen: u32) -> Duration {
    Duration::from_secs(u64::from(chosen.max(1)) * 60)
        .min(Duration::from_secs(MAX_SAMPLES / SAMPLE_RATE))
}

/// The user chose another longest length while the call goes on. Returns the
/// one it has now, in minutes: a call that is longer already keeps its own.
#[tauri::command(async)]
pub fn call_may_last(id: String, longest_minutes: u32) -> Result<u64, String> {
    with_call(&id, |call| call.sides.may_last(minutes(longest_minutes)))
        .map(|longest| longest.as_secs() / 60)
        .ok_or_else(|| NOT_IN_PROGRESS.into())
}

/// Gives a call its sound of the computer. The call can be gone already.
fn hand_over(id: &str, feed: Feed) -> Result<(), String> {
    let mut feed = Some(feed);
    with_call(id, |call| {
        if let Some(feed) = feed.take() {
            call.feed = feed;
        }
    });
    match feed {
        None => Ok(()),
        Some(mut feed) => {
            feed.end();
            Err(NOT_IN_PROGRESS.into())
        }
    }
}

/// The record of a call that begins, marked for a retry until it ends well.
fn call_record(
    id: &str,
    created_at_ms: u64,
    language: Option<String>,
    names: &Sides,
) -> local_history::Capture {
    let mut record = begun(id, created_at_ms, language, None, Some(false));
    record.local.kind = Some("call".into());
    record.local.sides = Some(names.clone());
    record.local.in_progress = Some(true);
    record
}

/// Adds a piece of the microphone. The raw body is interleaved 16-bit PCM in
/// the format its headers say, as for `capture_append`.
#[tauri::command(async)]
pub fn call_append(request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let id = crate::ipc_audio::header(&request, "x-sonolect-capture").unwrap_or_default();
    let format = crate::ipc_audio::pcm_format(&request)?;
    let pcm = crate::ipc_audio::pcm_chunk(&request)?;
    if pcm.len() & 1 == 1 {
        return Err(invalid_pcm(format).into());
    }
    add(&id, Side::You, format, &samples_of(&pcm))
}

/// Keeps what the user writes down during a call in its note.
#[tauri::command(async)]
pub fn call_notes(app: tauri::AppHandle, id: String, notes: String) -> Result<(), String> {
    keep_notes(&local_history::Library::open(&app)?, &id, &notes)
}

/// The note on the disk has the last word on them (see `save_if_kept`): the
/// call may be deleted, or its last words be written down, at this moment.
fn keep_notes(library: &local_history::Library, id: &str, notes: &str) -> Result<(), String> {
    let notes = local_history::written_notes(notes);
    // For a page that is loaded again.
    with_call(id, |call| call.record.local.own_notes = notes.clone());
    library.save_own_notes(id, notes)
}

/// Gives a call the event of the user's calendar it belongs to, or takes it
/// away. The record on the disk has the last word on that too.
#[tauri::command(async)]
pub fn call_event(
    app: tauri::AppHandle,
    id: String,
    event: Option<local_history::Event>,
) -> Result<(), String> {
    keep_event(&id, event, |event| {
        local_history::keep_event(&app, &id, event)
    })
}

fn keep_event(
    id: &str,
    event: Option<local_history::Event>,
    save: impl FnOnce(Option<local_history::Event>) -> Result<local_history::Capture, String>,
) -> Result<(), String> {
    let saved = save(event.and_then(local_history::Event::tidy))?;
    with_call(id, |call| {
        let event = saved.local.event;
        if let Ok(mut people) = call.people.lock() {
            *people = event
                .as_ref()
                .map(|event| event.people.clone())
                .unwrap_or_default();
        }
        // For a page that is loaded again.
        call.record.title = saved.title;
        call.record.local.event = event;
    });
    Ok(())
}

/// A call that goes on, for a page that was loaded again.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CallInProgress {
    capture_id: String,
    elapsed_ms: u64,
    segments: Vec<WhisperSegment>,
    own_notes: Option<String>,
    event: Option<local_history::Event>,
    longest_minutes: u64,
    /// The online speech service it is sent to, when there is one.
    provider: Option<String>,
}

#[tauri::command(async)]
pub fn call_in_progress() -> Option<CallInProgress> {
    call().as_mut().map(|call| CallInProgress {
        capture_id: call.record.id.clone(),
        elapsed_ms: call.sides.now().as_millis() as u64,
        segments: call.so_far().segments,
        own_notes: call.record.local.own_notes.clone(),
        event: call.record.local.event.clone(),
        longest_minutes: call.sides.longest.as_secs() / 60,
        provider: call.provider.clone(),
    })
}

/// Ends the recording of a call and returns its text, once the last words of
/// both sides are written down. `capture_cancel` ends that wait: the call is
/// then kept with what was understood, and can be transcribed again.
#[tauri::command]
pub async fn call_finish(app: tauri::AppHandle, id: String) -> Result<Finished, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (call, ending) = stop(&id)?;
        write_down(app, call, ending)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Ends the call that is recorded although nobody asks for it: its page is
/// gone for good. Its last words are written down in the background. Returns
/// whether there was one.
pub fn end_without_page(app: &tauri::AppHandle) -> bool {
    let recorded = call().as_ref().map(|call| call.record.id.clone());
    let Some((call, ending)) = recorded.and_then(|id| stop(&id).ok()) else {
        return false;
    };
    line("call ends without its page").write();
    if let Ok(mut finishing) = FINISHING.lock() {
        lose_page(&mut finishing);
    }
    let app = app.clone();
    thread::spawn(move || {
        // It can hold what a speech service answered.
        if let Err(error) = write_down(app, call, ending) {
            line("problem").own_words(&error).write();
        }
    });
    true
}

/// Nothing more is recorded of the call from now on.
fn stop(id: &str) -> Result<(Call, Ending), String> {
    let ending = Ending::begin(id)?;
    Ok((take_call(id, is_finishing)?, ending))
}

/// Waits for the last words of a call that was stopped, and saves it.
fn write_down(app: tauri::AppHandle, call: Call, ending: Ending) -> Result<Finished, String> {
    let id = call.record.id.clone();
    let result = finish_call(&app, call, ending);
    has_ended(&app, &id);
    // Nobody waits for this.
    thread::spawn(move || tidy(&app));
    result
}

/// Its last words are written down from now on.
fn is_finishing(call: &Call) {
    if let Ok(mut finishing) = FINISHING.lock() {
        let id = &call.record.id;
        finishing.push(Finishing::new(id, Source::Call, Keep::All, &call.stopped));
    }
}

/// Ends the sound of the computer, with what it still has, and takes the call
/// out. `leaving` is told in the same moment.
fn take_call(id: &str, leaving: impl FnOnce(&Call)) -> Result<Call, String> {
    let mut feed = with_call(id, |call| std::mem::replace(&mut call.feed, Feed::none()))
        .ok_or(NOT_IN_PROGRESS)?;
    feed.end();
    let mut call = call();
    if !call.as_ref().is_some_and(|call| call.record.id == id) {
        return Err(NOT_IN_PROGRESS.into());
    }
    let call = call.take().ok_or(NOT_IN_PROGRESS)?;
    leaving(&call);
    Ok(call)
}

fn finish_call(app: &tauri::AppHandle, call: Call, ending: Ending) -> Result<Finished, String> {
    // `_hold` lasts until the record is written.
    let Call {
        record,
        sides,
        names,
        hold: _hold,
        took_over: [yours, theirs],
        ..
    } = call;
    let asked = Instant::now();
    let outcome = sides.finish(&names).inspect_err(|error| {
        line("call lost").error(error).write();
    })?;
    note_end(Source::Call, &outcome, asked.elapsed());
    // Without it the call cannot be played, and is mixed when it is asked for.
    if let Err(error) = mix(&local_history::directory(app)?, &record.id) {
        line("call not mixed").error(&error).write();
    }
    let took_over = if yours.happened() { yours } else { theirs };
    // From here on, only the finished note is written.
    drop(ending);
    conclude(app, record, outcome, Source::Call, Keep::All, &took_over)
}

/// Throws the call in progress away.
#[tauri::command(async)]
pub fn call_cancel(app: tauri::AppHandle, id: String) -> Result<(), String> {
    take_call(&id, |_| ())?.forget();
    local_history::discard(&app, &id)
}

/// Everything is about to be deleted: the call that is recorded ends without
/// a trace, and the last words of one that has ended are not waited for.
/// Their files go with all the others.
pub fn forget_all() {
    let recorded = call().as_ref().map(|call| call.record.id.clone());
    if let Some(call) = recorded.and_then(|id| take_call(&id, |_| ()).ok()) {
        call.forget();
    }
    if let Ok(finishing) = FINISHING.lock() {
        for one in finishing.iter().filter(|one| one.source == Source::Call) {
            one.abandoned.store(true, Ordering::SeqCst);
        }
    }
    for one in last_words().drain(..) {
        if let Ok(mut heard) = one.heard.lock() {
            heard.clear();
        }
    }
}

/// Ends the calls that a crash cut short, makes the sound to play of every
/// call that lacks it, and compresses the sides of those that are over.
fn tidy(app: &tauri::AppHandle) {
    let Ok(directory) = local_history::directory(app) else {
        return;
    };
    // First: the sound of a long call takes a while.
    local_history::end_calls(app, &with_sides(&directory), |id| {
        ids().iter().any(|one| one == id)
    });
    for id in without_mix(&directory) {
        if let Err(error) = mix_if_missing(&directory, &id) {
            line("call not mixed").error(&error).write();
        }
    }
    if let Err(error) = compact_audio::compress_sides(&directory) {
        line("call not compressed").error(&error).write();
    }
}

/// The calls that have their sides and no sound to play yet.
fn without_mix(directory: &Path) -> Vec<String> {
    let mut ids = with_sides(directory);
    ids.retain(|id| compact_audio::audio_file(directory, id).is_none());
    ids
}

/// The calls that have a side on the disk.
fn with_sides(directory: &Path) -> Vec<String> {
    let Ok(entries) = fs::read_dir(directory) else {
        return vec![];
    };
    let mut ids: Vec<String> = entries
        .filter_map(|entry| entry.ok()?.file_name().into_string().ok())
        .filter_map(|name| {
            let (id, rest) = name.split_once('.')?;
            matches!(rest, "you.wav" | "you.opus" | "others.wav" | "others.opus")
                .then(|| id.to_owned())
        })
        .filter(|id| local_history::valid_id(id).is_ok())
        .collect();
    ids.sort();
    ids.dedup();
    ids
}

/// The app ends during a call: its text so far stays in its note, and its
/// sound is on the disk already.
pub fn before_exit(app: &tauri::AppHandle) {
    let going_on = ids();
    save_everything(&mut |record| {
        let _ = local_history::write_record_if_kept(app, record);
    });
    // Also one whose last words were being written down: nobody goes on.
    local_history::end_calls(app, &going_on, |_| false);
}

/// Looks after the calls that a crash cut short, in the background.
pub fn after_crash(app: &tauri::AppHandle) {
    let app = app.clone();
    thread::spawn(move || tidy(&app));
}

/// Transcribes both sides of a saved call once more.
#[allow(clippy::too_many_arguments)] // They are the choices of the user.
pub(super) fn transcribe_again(
    app: &tauri::AppHandle,
    directory: &Path,
    id: &str,
    language: Option<String>,
    model_path: Option<String>,
    provider: Option<String>,
    model: Option<String>,
    mut watch: attempt::Watch,
) -> Result<(Result<Outcome, String>, TookOver), String> {
    let saved = local_history::read_record(directory, id)
        .map(|record| record.local)
        .unwrap_or_default();
    let names = saved.sides.unwrap_or_else(|| Sides {
        you: "You".into(),
        others: "Others".into(),
    });
    let people: People = Arc::new(Mutex::new(
        saved.event.map(|event| event.people).unwrap_or_default(),
    ));
    let ear = |side: Side, name: &str| -> Result<(sides::Ear, TookOver), String> {
        let (transcribe, took_over) = transcriber(
            app,
            language.clone(),
            model_path.clone(),
            provider.clone(),
            model.clone(),
            Utterance::Recording,
            false,
        )?;
        let on_partial = side_sink(app, id, side, name, Text::default());
        Ok((
            sides::Ear {
                transcribe: with_people(transcribe, &people),
                on_partial,
            },
            took_over,
        ))
    };
    let (you, your_help) = ear(Side::You, &names.you)?;
    let (others, their_help) = ear(Side::Others, &names.others)?;
    let outcome = sides::transcribe_saved_sides(directory, id, you, others, &names, &mut |read| {
        watch.at(read)
    });
    let took_over = if your_help.happened() {
        your_help
    } else {
        their_help
    };
    Ok((outcome, took_over))
}
