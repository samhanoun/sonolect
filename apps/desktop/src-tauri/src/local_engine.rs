//! Embedded Whisper, adapted from sonolect/sonolect's whisper.rs at 021a50b,
//! and Parakeet (see `parakeet.rs`). The file of a model tells which of the two
//! it is for. No command shell, external service, or test-stub backend is used
//! here.
//!
//! `Here` is the engine itself. On Windows it works in a process of its own
//! (see `speech_worker.rs`), and the rest of this file is in the app.
use serde::{Deserialize, Serialize};
use std::{
    borrow::Cow,
    cell::{Cell, RefCell},
    fs,
    io::{Cursor, ErrorKind},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering},
        Arc, Mutex, MutexGuard, Once, OnceLock,
    },
    thread::{self, JoinHandle},
    time::{Duration, Instant, SystemTime},
};
use tauri::{Emitter, Manager};
use whisper_rs::{
    FullParams, SamplingStrategy, WhisperContext, WhisperContextParameters, WhisperState,
    WhisperSysContext, WhisperSysState,
};

use super::{
    card_programs::Kept,
    diagnostics::line,
    file_import,
    graphics_card::{self, Card, Place},
    joining::{self, Before},
    model_download::{self, DownloadError, PinnedModel},
    model_file::{self, Kind},
    model_now::{self, State as Now},
    parakeet::{self, Parakeet},
    speech::{self, LanguageClue},
    speech_supervisor,
    speech_worker::{Ahead, Failure, GoingAhead, SpeechEngine, Stop},
    streaming, WhisperResult,
};

struct ModelPreset {
    id: &'static str,
    filename: &'static str,
    pin: PinnedModel,
}

const DEFAULT_PRESET_ID: &str = "base-q8_0";
const LEGACY_MODEL_FILENAME: &str = "ggml-base.bin";

/// Verified quantized multilingual models: of Whisper (Q8_0/Q5_0 so
/// GGML_LLAMAFILE AVX2 SGEMM accelerates them on x86-64 CPUs) and of Parakeet.
const PRESETS: [ModelPreset; 4] = [
    ModelPreset {
        id: "base-q8_0",
        filename: "ggml-base-q8_0.bin",
        pin: PinnedModel {
            url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q8_0.bin",
            sha256: "c577b9a86e7e048a0b7eada054f4dd79a56bbfa911fbdacf900ac5b567cbb7d9",
            size: 81_768_585,
        },
    },
    ModelPreset {
        id: "small-q8_0",
        filename: "ggml-small-q8_0.bin",
        pin: PinnedModel {
            url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q8_0.bin",
            sha256: "49c8fb02b65e6049d5fa6c04f81f53b867b5ec9540406812c643f177317f779f",
            size: 264_464_607,
        },
    },
    ModelPreset {
        id: "large-v3-turbo-q5_0",
        filename: "ggml-large-v3-turbo-q5_0.bin",
        pin: PinnedModel {
            url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin",
            sha256: "394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2",
            size: 574_041_195,
        },
    },
    ModelPreset {
        id: "parakeet-tdt-0.6b-v3-q4_k",
        filename: "ggml-parakeet-tdt-0.6b-v3-q4_k.bin",
        pin: PinnedModel {
            url: "https://huggingface.co/ggml-org/parakeet-GGUF/resolve/35156454d1a39de06863303dd209fd2bed6ee079/ggml-parakeet-tdt-0.6b-v3-q4_k.bin",
            sha256: "8b205b8b39c6535e153de6fb11c51db46125d45c4f16ba496fe41a0fe71b885e",
            size: 415_611_879,
        },
    },
];

/// The engine with the model it has loaded.
struct LoadedEngine {
    path: PathBuf,
    on_card: bool,
    /// On the processor for now: the graphics card had no room, or its error
    /// was not its fault, or it may do better the next time.
    try_card_again: bool,
    engine: Box<dyn SpeechEngine>,
}

impl LoadedEngine {
    fn now(&self) -> Now {
        if self.on_card {
            Now::OnCard
        } else {
            Now::OnProcessor
        }
    }
}

/// A model in the memory of this process, with the engine it is for.
enum Model {
    Whisper(Whisper),
    Parakeet(Parakeet),
}

struct Whisper {
    /// The fewest encoder frames it needs; see `shortest_window`.
    shortest_window: usize,
    /// The encoder frames of the last call, with which the state looks for a
    /// language: all of them (0) when it is new.
    window: i32,
    // Declared before `context` so the state drops before its context.
    state: WhisperState,
    context: WhisperContext,
}

static ENGINE: OnceLock<Mutex<Option<LoadedEngine>>> = OnceLock::new();

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelStatus {
    pub path: String,
    pub ready: bool,
    pub size_bytes: u64,
    /// The languages it hears; nothing when it hears all of them.
    pub languages: Option<&'static [&'static str]>,
    /// Whether it takes a language to listen for and words to expect.
    pub takes_hints: bool,
    /// Whether it can write down in English what is said in any language.
    pub translates: bool,
    /// How large a Whisper model is, as the number of its layers; 0 for others.
    pub layers: i32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalModelPresetStatus {
    pub id: String,
    pub filename: String,
    pub path: String,
    pub size_bytes: u64,
    /// What a stopped download has left: the next one goes on from there.
    pub partial_bytes: u64,
    pub installed: bool,
    /// The languages it hears; nothing when it hears all of them.
    pub languages: Option<&'static [&'static str]>,
    /// Whether it can write down in English what is said in any language.
    pub translates: bool,
}

/// How far the download of a model is.
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ModelProgress {
    preset: &'static str,
    done_bytes: u64,
    total_bytes: u64,
}

impl ModelPreset {
    fn languages(&self) -> Option<&'static [&'static str]> {
        self.id
            .starts_with("parakeet")
            .then_some(&model_file::PARAKEET_LANGUAGES[..])
    }

    /// As `model_file::translates` finds it in the file.
    fn translates(&self) -> bool {
        self.languages().is_none() && !self.id.contains("turbo")
    }
}

fn find_preset(id: &str) -> Option<&'static ModelPreset> {
    PRESETS.iter().find(|preset| preset.id == id)
}

fn models_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("models"))
}

fn default_model(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            for filename in ["ggml-base-q8_0.bin", LEGACY_MODEL_FILENAME] {
                let bundled = parent.join("models").join(filename);
                if bundled.is_file() {
                    return Ok(bundled);
                }
            }
        }
    }
    Ok(installed_model(&models_dir(app)?))
}

/// Which installed model is used until one is chosen in Settings: the
/// quickest. The large model takes many times as long per phrase, so it is
/// never picked ahead of a small one that is there too.
///
/// Parakeet is as quick as the smallest, but does not hear every language: it
/// comes behind the two that do and are quick enough.
const FASTEST_FIRST: [&str; 5] = [
    "ggml-base-q8_0.bin",
    LEGACY_MODEL_FILENAME,
    "ggml-small-q8_0.bin",
    "ggml-parakeet-tdt-0.6b-v3-q4_k.bin",
    "ggml-large-v3-turbo-q5_0.bin",
];

/// The model to use from `dir`, or where the default one would be installed.
fn installed_model(dir: &Path) -> PathBuf {
    FASTEST_FIRST
        .iter()
        .map(|filename| dir.join(filename))
        .find(|candidate| is_ggml_model(candidate))
        .unwrap_or_else(|| dir.join(FASTEST_FIRST[0]))
}

/// Checked before a path chosen in the web layer reaches the C++ loaders.
fn is_ggml_model(path: &Path) -> bool {
    model_file::kind_of(path).is_some()
}

const DAMAGED: &str = "This speech model is damaged. Delete it and download it again.";
const NO_MODEL: &str = "The selected file is not a speech model that Sonolect knows.";
const OTHER_LANGUAGE: &str =
    "This speech model does not hear the chosen language. Choose another model in Settings.";

/// Whether the model hears this language, as far as one was chosen. It would
/// write something in another one instead, and nobody could use that.
pub fn hears(model_path: &Path, language: Option<&str>) -> bool {
    let chosen = language.filter(|code| *code != "auto");
    chosen.is_none_or(|code| {
        model_file::languages(model_path).is_none_or(|heard| heard.contains(&code))
    })
}

impl Model {
    fn load(path: &Path, card: Option<i32>) -> Result<Self, String> {
        match model_file::engine_for(path).ok_or(NO_MODEL)? {
            Kind::Whisper => Whisper::load(path, card).map(Self::Whisper),
            // Its loader would take the file, and end the app over it later.
            Kind::Parakeet if !model_file::is_whole_parakeet(path) => Err(DAMAGED.into()),
            Kind::Parakeet => Parakeet::load(path, card).map(Self::Parakeet),
        }
    }
}

impl Whisper {
    fn load(model_path: &Path, card: Option<i32>) -> Result<Self, String> {
        let mut config = WhisperContextParameters::default();
        config.use_gpu(cfg!(target_os = "macos") || card.is_some());
        config.gpu_device(card.unwrap_or(0));
        config.flash_attn(true);
        let context = WhisperContext::new_with_params(
            model_path.to_str().ok_or("Invalid model path")?,
            config,
        )
        .map_err(|e| format!("Cannot load speech model: {e}"))?;
        let state = context
            .create_state()
            .map_err(|e| format!("Cannot load speech model: {e}"))?;
        Ok(Self {
            shortest_window: shortest_window(context.model_n_audio_layer(), card.is_some()),
            window: 0,
            state,
            context,
        })
    }
}

/// The speech engine in this process.
pub struct Here {
    model: Option<Model>,
    sees_cards: bool,
    /// The card the model was loaded on last, and the size of its file.
    on: Option<(i32, u64)>,
    /// Whether the driver has been asked for what is still missing.
    looked_ahead: bool,
    rehearsal: Option<Rehearsal>,
    programs: Kept,
}

impl Here {
    pub fn new(sees_cards: bool) -> Self {
        // Before anything of the engine runs: it asks for the cards at once.
        graphics_card::let_engine_look(sees_cards);
        Self {
            model: None,
            sees_cards,
            on: None,
            looked_ahead: false,
            rehearsal: None,
            programs: Kept::new(sees_cards),
        }
    }
}

impl SpeechEngine for Here {
    fn sees_cards(&self) -> bool {
        self.sees_cards
    }

    fn is_alive(&mut self) -> bool {
        true
    }

    fn cards(&mut self) -> Result<Vec<Card>, Failure> {
        Ok(graphics_card::engine_cards())
    }

    fn free_bytes(&mut self, card: i32) -> Result<u64, Failure> {
        Ok(graphics_card::engine_free_bytes(card))
    }

    fn load(&mut self, model: &Path, card: Option<i32>) -> Result<(), Failure> {
        self.rehearsal = None;
        self.model = None;
        self.on = None;
        self.model = Some(Model::load(model, card)?);
        self.on = card.map(|card| (card, size_of(model)));
        self.looked_ahead = false;
        Ok(())
    }

    fn transcribe(
        &mut self,
        samples: &[f32],
        heard: &Heard,
        stop: Stop<'_>,
    ) -> Result<WhisperResult, Failure> {
        let model = self
            .model
            .as_mut()
            .ok_or_else(|| "Speech engine unavailable".to_owned())?;
        let result = match model {
            Model::Whisper(model) => run(model, samples, heard, stop),
            Model::Parakeet(model) => run_parakeet(model, samples, heard, stop),
        };
        result.map_err(|error| {
            if stop() {
                Failure::Stopped
            } else {
                error.into()
            }
        })
    }

    /// Has the driver make ahead what a dictation would wait for, and keeps
    /// it: see `card_programs.rs`.
    fn rest(&mut self, ahead: &Ahead) -> bool {
        let Some((card, model)) = self.on else {
            return false;
        };
        if let Some(rehearsal) = self.rehearsal.take() {
            if !rehearsal
                .thread
                .as_ref()
                .is_some_and(JoinHandle::is_finished)
            {
                self.rehearsal = Some(rehearsal);
                // The app can be closed before all is there.
                self.programs.keep(card);
                return true;
            }
            if rehearsal.went_well() {
                self.programs.is_complete(card, model);
            }
        }
        let first = !std::mem::replace(&mut self.looked_ahead, true);
        if !self.programs.has_heard(card, model, first)
            || graphics_card::engine_free_bytes(card) < ROOM_TO_REHEARSE
        {
            return false;
        }
        // Parakeet cannot be used twice at a time. What it needs is kept as it
        // comes.
        let Some(Model::Whisper(whisper)) = &self.model else {
            return false;
        };
        let going = GoingAhead::begin(ahead);
        let Ok(state) = whisper.context.create_state() else {
            return false;
        };
        self.programs.begins(card, model);
        self.rehearsal = Some(Rehearsal::begin(state, whisper.shortest_window, going));
        true
    }
}

/// What a second state of the largest model takes on the card, twice over.
const ROOM_TO_REHEARSE: u64 = 600_000_000;

/// Hears nothing in all the lengths a piece of a dictation can have, so that
/// the driver makes what each of them needs. On a state and a thread of its
/// own: a dictation that comes meanwhile goes on beside it.
struct Rehearsal {
    stop: Arc<AtomicBool>,
    thread: Option<JoinHandle<bool>>,
}

impl Rehearsal {
    fn begin(mut state: WhisperState, shortest_window: usize, going: GoingAhead) -> Self {
        let stop = Arc::new(AtomicBool::new(false));
        let stopped = Arc::clone(&stop);
        let thread = thread::spawn(move || {
            let started = Instant::now();
            let whole = rehearse(&mut state, shortest_window, &stopped);
            // The driver has work until its memory is free again.
            drop(state);
            drop(going);
            let time = started.elapsed().as_millis();
            eprintln!("graphics card programs made ahead: all {whole}, {time} ms");
            whole
        });
        Self {
            stop,
            thread: Some(thread),
        }
    }

    fn went_well(mut self) -> bool {
        self.thread
            .take()
            .is_some_and(|thread| thread.join().unwrap_or(false))
    }
}

/// The driver finishes what it is at. The memory is free then.
impl Drop for Rehearsal {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

/// The decoder has other programs for each of up to eight tokens at a time,
/// and for few, for some and for many: words to expect are many. The one that
/// takes longest comes first, for the dictation that begins right away.
const TOKENS_AT_ONCE: [usize; 14] = [40, 4, 3, 12, 1, 2, 5, 6, 7, 8, 24, 60, 100, 200];

/// Whether it came to the end.
fn rehearse(state: &mut WhisperState, shortest_window: usize, stop: &AtomicBool) -> bool {
    let threads = default_threads() as usize;
    let mut hear = |window: i32| -> Option<()> {
        limit_language_detection(state, window);
        state.pcm_to_mel(&SILENCE, threads).ok()?;
        state.lang_detect(0, threads).ok()?;
        for tokens in TOKENS_AT_ONCE {
            if stop.load(Ordering::SeqCst) {
                return None;
            }
            state.decode(&vec![0; tokens], 0, threads).ok()?;
        }
        // On top of others, as each word is.
        for tokens in [1, 4] {
            state.decode(&vec![0; tokens], 37, threads).ok()?;
        }
        Some(())
    };
    [shortest_window as i32, LONGEST_PART, WHOLE_WINDOW]
        .into_iter()
        .all(|window| hear(window).is_some())
}

/// Lets the engine of a test do what the one of the app does between two
/// questions.
#[cfg(test)]
pub fn rest() -> bool {
    match lock_engine().as_deref_mut() {
        Ok(Some(loaded)) => loaded.engine.rest(&(Arc::new(|_| ()) as Ahead)),
        _ => false,
    }
}

/// Loads the model on the graphics card if there is one to use, or else for
/// the processor.
fn load_where_fastest(model_path: &Path) -> Result<LoadedEngine, String> {
    let mut engine = speech_supervisor::open(graphics_card::is_wanted());
    let place = graphics_card::for_model(size_of(model_path), engine.as_mut());
    let mut card_error = None;
    let mut try_card_again = matches!(place, Place::NoRoom | Place::Later);
    if let Place::Card(card) = &place {
        let loading = graphics_card::begin_loading();
        // Its first phrase takes longer than the next ones, since the driver
        // prepares its programs then. A second of silence gets that done.
        let ready = engine.load(model_path, Some(card.index)).and_then(|()| {
            model_now::first_work(model_path, || {
                engine.transcribe(&SILENCE, &Heard::in_english(), &|| false)
            })
        });
        match ready {
            Ok(_) => {
                loading.ended();
                return Ok(LoadedEngine {
                    path: model_path.to_path_buf(),
                    on_card: true,
                    try_card_again: false,
                    engine,
                });
            }
            Err(failure @ (Failure::Died(_) | Failure::DiedAhead(_))) => {
                try_card_again = loading.failed(failure);
            }
            Err(failure) => {
                loading.ended();
                card_error = Some(failure.into_text());
            }
        }
        // Not on the card, then: that takes a moment too.
        model_now::set(model_path, Some(Now::Loading));
    }
    if !engine.is_alive() {
        engine = speech_supervisor::open(false);
    }
    engine.load(model_path, None).map_err(Failure::into_text)?;
    // Not before: a file that does not load here either is a bad file, not a
    // bad card.
    if let Some(error) = card_error {
        graphics_card::give_up(&error);
    }
    Ok(LoadedEngine {
        path: model_path.to_path_buf(),
        on_card: false,
        try_card_again,
        engine,
    })
}

pub fn size_of(model_path: &Path) -> u64 {
    fs::metadata(model_path).map(|m| m.len()).unwrap_or(0)
}

fn lock_engine() -> Result<MutexGuard<'static, Option<LoadedEngine>>, String> {
    ENGINE
        .get_or_init(|| Mutex::new(None))
        .lock()
        .map_err(|_| "Speech engine lock failed".into())
}

/// How many threads wait for the engine with something that must be done. A
/// preview makes way for them.
static WANTED: AtomicUsize = AtomicUsize::new(0);

fn lock_for_work(
    gives_way: fn() -> bool,
    stop: Stop<'_>,
) -> Result<MutexGuard<'static, Option<LoadedEngine>>, String> {
    let take = || {
        WANTED.fetch_add(1, Ordering::SeqCst);
        let engine = lock_engine();
        WANTED.fetch_sub(1, Ordering::SeqCst);
        engine
    };
    take_in_turn(take, gives_way, stop)
}

/// Takes what others wait for as well. Somebody who gives way asks again once
/// it is there: a dictation can have begun while it waited in line, and would
/// then wait for this one too.
fn take_in_turn<T>(take: impl Fn() -> T, gives_way: fn() -> bool, stop: Stop<'_>) -> T {
    loop {
        let taken = take();
        if !gives_way() || stop() {
            return taken;
        }
        drop(taken);
        while gives_way() && !stop() {
            thread::sleep(super::streaming::WAY_CHECK);
        }
    }
}

/// Asks an engine that may look for graphics cards: the one that is loaded, or
/// one only for this. Nothing when the engine is at work.
pub fn ask_for_cards<T>(ask: impl FnOnce(&mut dyn SpeechEngine) -> T) -> Option<T> {
    let mut loaded = ENGINE.get_or_init(|| Mutex::new(None)).try_lock().ok()?;
    let loaded = loaded
        .as_mut()
        .map(|loaded| &mut loaded.engine)
        .filter(|engine| engine.sees_cards());
    if let Some(engine) = loaded {
        if engine.is_alive() {
            return Some(ask(engine.as_mut()));
        }
    }
    Some(ask(speech_supervisor::open(true).as_mut()))
}

/// Frees the model, and does `then` before anything can load it again.
pub fn unload(then: impl FnOnce()) {
    let engine = lock_engine();
    if let Ok(mut engine) = engine {
        *engine = None;
        model_now::none();
        then();
    }
}

/// When the engine was last used, in seconds since `CLOCK` started.
static LAST_USED: AtomicU64 = AtomicU64::new(0);
static CLOCK: OnceLock<Instant> = OnceLock::new();
/// After how many seconds without use the model is freed; 0 for never.
static FREE_AFTER: AtomicU64 = AtomicU64::new(0);
const LOOK_EVERY: Duration = Duration::from_secs(30);

fn seconds() -> u64 {
    CLOCK.get_or_init(Instant::now).elapsed().as_secs()
}

fn used() {
    LAST_USED.store(seconds(), Ordering::Relaxed);
}

/// Whether a model that was last used at `last_used` has to go by `now`.
fn is_idle(free_after: u64, last_used: u64, now: u64) -> bool {
    free_after > 0 && now.saturating_sub(last_used) >= free_after
}

/// Whether the computer slept between two looks at the clock.
fn has_slept(since_last_look: Duration) -> bool {
    since_last_look > LOOK_EVERY * 4
}

/// Frees the model after `minutes` without use, or never for 0. The next
/// dictation loads it again while the user speaks.
pub fn free_after(app: &tauri::AppHandle, minutes: u32) {
    FREE_AFTER.store(u64::from(minutes) * 60, Ordering::Relaxed);
    used();
    static LOOKING: Once = Once::new();
    let app = app.clone();
    LOOKING.call_once(|| {
        std::thread::spawn(move || look_after_model(&app));
    });
}

/// Frees a model nobody uses, and makes sure that one on the graphics card
/// still works after the computer slept. Also ends the time of recordings that
/// only wait for a retry.
fn look_after_model(app: &tauri::AppHandle) {
    let mut looked = SystemTime::now();
    loop {
        std::thread::sleep(LOOK_EVERY);
        let slept = has_slept(looked.elapsed().unwrap_or_default());
        looked = SystemTime::now();
        super::streaming::forget_old_failures(app);
        if super::streaming::is_busy() {
            continue;
        }
        let changed = if slept {
            wake_model()
        } else {
            free_idle_model()
        };
        if changed {
            let _ = app.emit("local-model-loaded", ());
        }
    }
}

/// Returns whether there was a model to free.
fn free_idle_model() -> bool {
    let idle = || {
        is_idle(
            FREE_AFTER.load(Ordering::Relaxed),
            LAST_USED.load(Ordering::Relaxed),
            seconds(),
        )
    };
    // In use right now: not idle, then.
    let Some(mut engine) = ENGINE.get().and_then(|engine| engine.try_lock().ok()) else {
        return false;
    };
    let freed = idle() && engine.take().is_some();
    if freed {
        model_now::none();
    }
    freed
}

/// A graphics card can lose what is on it while the computer sleeps. Found
/// out by the next dictation, that would look like a card that does not work.
/// Returns whether the model was loaded again.
fn wake_model() -> bool {
    let Ok(mut engine) = lock_engine() else {
        return false;
    };
    let Some(loaded) = engine.as_mut().filter(|loaded| loaded.on_card) else {
        return false;
    };
    let phrase = graphics_card::begin_phrase();
    let works = loaded
        .engine
        .transcribe(&SILENCE, &Heard::in_english(), &|| false)
        .is_ok();
    if works {
        phrase.ended();
        return false;
    }
    phrase.says_nothing();
    let path = loaded.path.clone();
    let _ = load_into(&mut engine, &path);
    true
}

/// Frees the model now. The next dictation loads it again.
#[tauri::command(async)]
pub fn free_local_model(app: tauri::AppHandle) -> Result<(), String> {
    if super::streaming::is_busy() {
        return Err("The speech model is in use. Try again after this recording.".into());
    }
    unload(|| ());
    let _ = app.emit("local-model-loaded", ());
    Ok(())
}

/// Loads the model, unless it is loaded already. One that is on the processor
/// moves to the graphics card if that is possible by now.
pub fn load_now(model_path: &Path) -> Result<(), String> {
    let mut engine = lock_engine()?;
    let stays = engine.as_mut().is_some_and(|loaded| {
        loaded.path == model_path
            && loaded.engine.is_alive()
            && !(loaded.try_card_again && card_may_take(loaded))
    });
    if !stays {
        load_into(&mut engine, model_path)?;
    }
    used();
    Ok(())
}

fn load_into(engine: &mut Option<LoadedEngine>, model_path: &Path) -> Result<(), String> {
    if engine
        .as_mut()
        .is_some_and(|loaded| !loaded.engine.is_alive())
    {
        line("speech engine had ended and is started again").write();
    }
    // The old model is freed first, so that both need not fit in memory.
    *engine = None;
    model_now::set(model_path, Some(Now::Loading));
    let started = Instant::now();
    let megabytes = fs::metadata(model_path).map_or(0, |file| file.len() / 1_000_000);
    let mut loaded = load_where_fastest(model_path).inspect_err(|error| {
        model_now::none();
        line("speech model not loaded")
            .number("mb", megabytes)
            .error(error)
            .write();
    })?;
    line("speech model loaded")
        .word("on", if loaded.on_card { "card" } else { "processor" })
        .number("mb", megabytes)
        .ms("ms", started.elapsed())
        .write();
    say_where(&mut loaded);
    *engine = Some(loaded);
    Ok(())
}

/// Tells the page where the model is. Its process can end just before that, and
/// what is said then must not stay.
fn say_where(loaded: &mut LoadedEngine) {
    model_now::set(&loaded.path, Some(loaded.now()));
    if !loaded.engine.is_alive() {
        model_now::none();
    }
}

/// Whether a model that is on the processor for now could move to the card.
fn card_may_take(loaded: &mut LoadedEngine) -> bool {
    graphics_card::is_wanted()
        // An engine that sees no cards cannot tell. Loading finds it out.
        && (!loaded.engine.sees_cards()
            || matches!(
                graphics_card::for_model(size_of(&loaded.path), loaded.engine.as_mut()),
                Place::Card(_)
            ))
}

/// Transcribes with this model, loading (or switching) it first. When that
/// fails on the graphics card, it is done again on the processor.
fn transcribe_with(
    model_path: &Path,
    samples: &[f32],
    heard: &Heard,
    gives_way: fn() -> bool,
    stop: Stop<'_>,
) -> Result<WhisperResult, String> {
    if !hears(model_path, heard.language.as_deref()) {
        return Err(OTHER_LANGUAGE.into());
    }
    let mut engine = lock_for_work(gives_way, stop)?;
    if stop() {
        return Err(Failure::Stopped.into_text());
    }
    // One that has ended since is no reason to fail.
    if engine
        .as_mut()
        .is_none_or(|loaded| loaded.path != model_path || !loaded.engine.is_alive())
    {
        load_into(&mut engine, model_path)?;
    }
    let loaded = engine.as_mut().ok_or("Speech engine unavailable")?;
    let result = transcribe_loaded(loaded, samples, heard, stop);
    used();
    let failure = match result {
        Ok(result) => return Ok(result),
        Err(failure) => failure,
    };
    match failure {
        Failed::Stopped => {
            // It did not stop in time and was ended. The next recording should
            // not wait for the model.
            if !loaded.engine.is_alive() {
                let _ = load_into(&mut engine, model_path);
            }
            Err(Failure::Stopped.into_text())
        }
        Failed::OnProcessor(error) => {
            if !loaded.engine.is_alive() {
                *engine = None;
                model_now::none();
            }
            Err(error)
        }
        Failed::OnCard(error, phrase) => {
            *engine = None;
            let (loaded, result) = again_on_processor(model_path, error, phrase, |engine| {
                engine.transcribe(samples, heard, stop)
            })?;
            *engine = Some(loaded);
            used();
            result.map_err(Failure::into_text)
        }
    }
}

enum Failed {
    Stopped,
    OnProcessor(String),
    /// With the use of the card that is still to be judged.
    OnCard(Failure, graphics_card::Use),
}

fn transcribe_loaded(
    loaded: &mut LoadedEngine,
    samples: &[f32],
    heard: &Heard,
    stop: Stop<'_>,
) -> Result<WhisperResult, Failed> {
    let phrase = loaded.on_card.then(graphics_card::begin_phrase);
    match (loaded.engine.transcribe(samples, heard, stop), phrase) {
        (Ok(result), phrase) => {
            if let Some(phrase) = phrase {
                phrase.ended();
            }
            Ok(result)
        }
        (Err(Failure::Stopped), phrase) => {
            if let Some(phrase) = phrase {
                phrase.says_nothing();
            }
            Err(Failed::Stopped)
        }
        (Err(failure), None) => Err(Failed::OnProcessor(failure.into_text())),
        (Err(failure), Some(phrase)) => Err(Failed::OnCard(failure, phrase)),
    }
}

/// Loads the model for the processor and does the work there that the card
/// has failed at. What comes of it tells whether it was the fault of the card.
fn again_on_processor<T>(
    model_path: &Path,
    failure: Failure,
    phrase: graphics_card::Use,
    work: impl FnOnce(&mut dyn SpeechEngine) -> Result<T, Failure>,
) -> Result<(LoadedEngine, Result<T, Failure>), String> {
    model_now::set(model_path, Some(Now::Loading));
    let mut engine = speech_supervisor::open(false);
    if let Err(failure) = engine.load(model_path, None) {
        phrase.says_nothing();
        model_now::none();
        return Err(failure.into_text());
    }
    let result = work(engine.as_mut());
    let try_card_again = match (&result, failure) {
        // It was the recording, then, or nobody waits any longer.
        (Err(_), _) => {
            phrase.says_nothing();
            true
        }
        (Ok(_), failure) => phrase.failed(failure),
    };
    let mut loaded = LoadedEngine {
        path: model_path.to_path_buf(),
        on_card: false,
        try_card_again,
        engine,
    };
    say_where(&mut loaded);
    Ok((loaded, result))
}

/// Whether the words can be shown while they are spoken: on a graphics card,
/// or with a model that is quick enough without one.
fn is_quick(loaded: &LoadedEngine) -> bool {
    loaded.on_card || model_file::engine_for(&loaded.path) == Some(Kind::Parakeet)
}

/// What the open end of a dictation says so far, to show it while the user
/// speaks. Only when the engine has nothing else to do: anything that must be
/// done stops it. It fails for no one.
pub fn preview(
    model_path: &Path,
    samples: &[f32],
    heard: &Heard,
    stop: Stop<'_>,
) -> Option<WhisperResult> {
    let mut engine = ENGINE.get()?.try_lock().ok()?;
    let loaded = engine
        .as_mut()
        .filter(|loaded| loaded.path == model_path && is_quick(loaded))?;
    if !loaded.engine.is_alive() {
        return None;
    }
    let made_way = || WANTED.load(Ordering::SeqCst) > 0 || stop();
    if made_way() {
        return None;
    }
    let result = transcribe_loaded(
        loaded,
        &at_least_shortest(samples),
        &heard.with_expected_words(),
        &made_way,
    );
    used();
    match result {
        Ok(result) => return Some(result),
        Err(Failed::OnCard(failure, phrase)) => {
            // The piece that follows finds the engine ready again.
            *engine = None;
            *engine = again_on_processor(model_path, failure, phrase, |_| Ok(()))
                .ok()
                .map(|(loaded, _)| loaded);
        }
        Err(_) => {}
    }
    None
}

/// Loads a model in the background, so that a dictation does not wait for its
/// weights to be read. One that starts meanwhile waits on the same lock
/// instead of loading it twice. Does nothing when it is loaded already.
/// Settings, if open, then shows where it runs.
pub fn warm(app: &tauri::AppHandle, model_path: PathBuf) {
    let app = app.clone();
    std::thread::spawn(move || {
        let _ = load_now(&model_path);
        let _ = app.emit("local-model-loaded", ());
    });
}

/// Loads the model dictation will use: the one chosen in Settings, which only
/// the web layer knows, or else the installed one. Called at startup and when
/// the choice changes. No model installed is no error: there is nothing to do.
#[tauri::command(async)]
pub fn warm_local_model(app: tauri::AppHandle, model_path: Option<String>) -> Result<(), String> {
    if let Ok(path) = resolve_model(&app, model_path) {
        warm(&app, path);
    }
    Ok(())
}

#[tauri::command]
pub fn local_model_status(
    app: tauri::AppHandle,
    model_path: Option<String>,
) -> Result<ModelStatus, String> {
    let path = match model_path.filter(|p| !p.trim().is_empty()) {
        Some(path) => PathBuf::from(path),
        None => default_model(&app)?,
    };
    let size = fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
    let ready = is_ggml_model(&path);
    Ok(ModelStatus {
        path: path.to_string_lossy().into(),
        ready,
        size_bytes: size,
        languages: model_file::languages(&path),
        takes_hints: model_file::takes_hints(&path),
        translates: model_file::translates(&path),
        layers: model_file::layers(&path),
    })
}

#[tauri::command]
pub fn list_local_models(app: tauri::AppHandle) -> Result<Vec<LocalModelPresetStatus>, String> {
    let dir = models_dir(&app)?;
    Ok(PRESETS
        .iter()
        .map(|preset| {
            let path = dir.join(preset.filename);
            let installed = is_ggml_model(&path);
            LocalModelPresetStatus {
                id: preset.id.to_owned(),
                filename: preset.filename.to_owned(),
                path: path.to_string_lossy().into(),
                size_bytes: preset.pin.size,
                partial_bytes: model_download::partial_size(&path),
                installed,
                languages: preset.languages(),
                translates: preset.translates(),
            }
        })
        .collect())
}

/// The files of the models that were downloaded, for a script. `folder` is
/// where Sonolect keeps its data.
pub fn installed_files(folder: &Path) -> Vec<String> {
    PRESETS
        .iter()
        .map(|preset| folder.join("models").join(preset.filename))
        .filter(|path| is_ggml_model(path))
        .map(|path| path.to_string_lossy().into_owned())
        .collect()
}

const UNKNOWN_MODEL: &str = "Choose a valid model from the catalog.";

/// The latest download, by the number the page gives it, and whether it is to
/// stop. A stop may arrive before the download it means.
pub struct Latest(Mutex<Option<(u64, Arc<AtomicBool>)>>);
static DOWNLOAD: Latest = Latest::none();

impl Latest {
    pub const fn none() -> Self {
        Self(Mutex::new(None))
    }

    pub fn stop_sign(&self, attempt: u64) -> Arc<AtomicBool> {
        let mut latest = self.0.lock().unwrap_or_else(|e| e.into_inner());
        match &*latest {
            Some((latest, sign)) if *latest == attempt => sign.clone(),
            // Too late: it is over, and the next one goes on.
            Some((latest, _)) if *latest > attempt => Arc::default(),
            _ => latest.insert((attempt, Arc::default())).1.clone(),
        }
    }
}

/// Often enough for a bar that moves, not for a page that does nothing else.
const TELL_EVERY: Duration = Duration::from_millis(200);

/// Calls `tell` with how much of `total` bytes is there, now and then and at
/// the end.
pub fn now_and_then(total: u64, mut tell: impl FnMut(u64)) -> impl FnMut(u64) {
    let mut told: Option<Instant> = None;
    move |done| {
        let is_due = told.is_none_or(|told| told.elapsed() >= TELL_EVERY);
        if is_due || done == total {
            told = Some(Instant::now());
            tell(done);
        }
    }
}

/// Explicit model installation only. No audio or transcript is transmitted.
/// Answers nothing when `stop_model_download` stopped it.
#[tauri::command]
pub async fn download_local_model(
    app: tauri::AppHandle,
    preset: Option<String>,
    attempt: u64,
) -> Result<Option<ModelStatus>, String> {
    let preset_id = preset
        .as_deref()
        .map(str::trim)
        .filter(|id| !id.is_empty())
        .unwrap_or(DEFAULT_PRESET_ID);
    let chosen = find_preset(preset_id).ok_or(UNKNOWN_MODEL)?;
    let stopped = DOWNLOAD.stop_sign(attempt);
    if stopped.load(Ordering::SeqCst) {
        return Ok(None);
    }
    tauri::async_runtime::spawn_blocking(move || {
        let path = models_dir(&app)?.join(chosen.filename);
        let total_bytes = chosen.pin.size;
        let mut progress = now_and_then(total_bytes, |done_bytes| {
            let progress = ModelProgress {
                preset: chosen.id,
                done_bytes,
                total_bytes,
            };
            let _ = app.emit("local-model-progress", progress);
        });
        let file = (&chosen.pin).into();
        match model_download::download_resumable(&file, &path, &stopped, &mut progress) {
            Ok(()) => {
                local_model_status(app.clone(), Some(path.to_string_lossy().into_owned())).map(Some)
            }
            Err(DownloadError::Cancelled) => Ok(None),
            Err(DownloadError::Failed(message)) => Err(message),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Stops the download of a model. What came until now is kept.
#[tauri::command]
pub fn stop_model_download(attempt: u64) {
    DOWNLOAD.stop_sign(attempt).store(true, Ordering::SeqCst);
}

/// Throws away what a stopped download has left of a model.
#[tauri::command(async)]
pub fn discard_model_download(app: tauri::AppHandle, preset: String) -> Result<(), String> {
    let chosen = find_preset(&preset).ok_or(UNKNOWN_MODEL)?;
    model_download::discard(&models_dir(&app)?.join(chosen.filename))
}

/// Deletes a downloaded model from this computer.
#[tauri::command(async)]
pub fn remove_local_model(app: tauri::AppHandle, preset: String) -> Result<(), String> {
    let chosen = find_preset(&preset).ok_or(UNKNOWN_MODEL)?;
    if streaming::is_busy() {
        return Err("Finish your recording first.".into());
    }
    let path = models_dir(&app)?.join(chosen.filename);
    model_download::discard(&path)?;
    // The engine may have loaded it: it waits for what is being written.
    let mut removed = Ok(());
    unload(|| removed = fs::remove_file(&path));
    match removed {
        Err(error) if error.kind() != ErrorKind::NotFound => {
            Err("The model could not be deleted.".into())
        }
        _ => Ok(()),
    }
}

/// Lets the user choose a model file of their own. `kind` is what the dialog
/// calls them. Nothing if the dialog is closed.
#[tauri::command]
pub async fn choose_local_model(
    window: tauri::WebviewWindow,
    kind: String,
) -> Result<Option<String>, String> {
    let chosen = file_import::ask(&window, move |dialog| {
        let file = dialog.add_filter(kind, &["bin"]).pick_file();
        async { file.await.into_iter().collect() }
    })
    .await?;
    match chosen.first() {
        Some(path) if !is_ggml_model(path) => {
            Err("This file is not a model of Whisper or Parakeet for whisper.cpp (.bin).".into())
        }
        Some(path)
            if model_file::engine_for(path) == Some(Kind::Parakeet)
                && !model_file::is_whole_parakeet(path) =>
        {
            Err("This file is damaged or not complete.".into())
        }
        path => Ok(path.map(|path| path.to_string_lossy().into_owned())),
    }
}

pub fn transcribe(
    app: &tauri::AppHandle,
    payload: super::WhisperPayload,
) -> Result<WhisperResult, String> {
    transcribe_with_model(default_model(app)?, payload)
}

pub fn transcribe_with_model(
    default_path: PathBuf,
    payload: super::WhisperPayload,
) -> Result<WhisperResult, String> {
    if payload.audio_bytes.len() > 5_800_044 {
        return Err("Recording exceeds the three-minute limit.".into());
    }
    let mut reader = hound::WavReader::new(Cursor::new(&payload.audio_bytes))
        .map_err(|e| format!("Invalid WAV audio: {e}"))?;
    let spec = reader.spec();
    if spec.channels != 1
        || spec.sample_rate != 16000
        || spec.bits_per_sample != 16
        || spec.sample_format != hound::SampleFormat::Int
    {
        return Err("Local speech requires mono 16 kHz PCM audio.".into());
    }
    let samples = reader
        .samples::<i16>()
        .map(|s| s.map(|v| v as f32 / 32768.0))
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    if samples.is_empty() {
        return Err("No audio was recorded.".into());
    }
    let model_path = usable_model(default_path, payload.model_path)?;
    transcribe_samples(
        &model_path,
        &samples,
        &Heard {
            language: payload.language,
            ..Default::default()
        },
    )
}

/// The chosen model file, or the installed one, checked before whisper.cpp
/// opens it.
fn usable_model(default_path: PathBuf, chosen: Option<String>) -> Result<PathBuf, String> {
    let model_path = chosen
        .filter(|p| !p.trim().is_empty())
        .map(PathBuf::from)
        .unwrap_or(default_path);
    if !model_path.is_file() {
        return Err("Install the local speech model in Settings first.".into());
    }
    if !is_ggml_model(&model_path) {
        return Err(NO_MODEL.into());
    }
    Ok(model_path)
}

/// The model a live recording will use, checked before recording starts.
pub fn resolve_model(app: &tauri::AppHandle, chosen: Option<String>) -> Result<PathBuf, String> {
    usable_model(default_model(app)?, chosen)
}

/// whisper.cpp returns nothing for less than a second of audio.
const SHORTEST_INPUT: usize = 17_600;
static SILENCE: [f32; SHORTEST_INPUT] = [0.0; SHORTEST_INPUT];

/// A single short word: with silence after it, it is not dropped.
fn at_least_shortest(samples: &[f32]) -> Cow<'_, [f32]> {
    if samples.len() >= SHORTEST_INPUT {
        return samples.into();
    }
    let mut padded = samples.to_vec();
    padded.resize(SHORTEST_INPUT, 0.0);
    padded.into()
}
/// Beyond 24.32 s at 16 kHz, use Whisper's full 1500-frame encoder context (0).
const FULL_CTX_THRESHOLD_SAMPLES: usize = 389_120;
const WHOLE_WINDOW: i32 = 0;
/// The largest part of it.
const LONGEST_PART: i32 = 1280;

/// Tiny has 4 encoder layers, base 6, small 12, medium 24 and large 32.
const LAYERS_OF_BASE: i32 = 6;

/// The fewest encoder frames (50 a second) a model gets, however short the
/// phrase is.
///
/// The models learned from windows of 1500 frames, and the larger they are the
/// less of that they can do without: they then write a sentence two or three
/// times, or end it with something else. Measured with 114 sentences of 1 to
/// 10 s, by the share of wrong words:
///
/// | frames   | 512  | 768  | 896  | 1024  | 1500  |
/// | -------- | ---- | ---- | ---- | ----- | ----- |
/// | v3 turbo | 58 % | 27 % | 19 % | 5.5 % | 5.5 % |
/// | base     | 23 % | 21 % |      | 21 %  | 22 %  |
///
/// On a graphics card 1024 frames take no longer than 512. On the processor
/// they take twice as long, so the small models, which hardly gain from them,
/// stay at 512 there.
fn shortest_window(encoder_layers: i32, on_card: bool) -> usize {
    if encoder_layers <= LAYERS_OF_BASE && !on_card {
        512
    } else {
        1024
    }
}

/// Picks an encoder context size that is an exact multiple of 256 (up to 1280)
/// for clips up to 24.32 s, so flash-attention padding matches `n_ctx` and
/// never exposes stale K/V entries across reused states. It is never under the
/// `shortest_window` of the model.
fn audio_ctx_for_samples(sample_count: usize, shortest_window: usize) -> i32 {
    if sample_count > FULL_CTX_THRESHOLD_SAMPLES {
        return WHOLE_WINDOW;
    }
    let frames = sample_count.div_ceil(320) + 64;
    let padded = frames.div_ceil(256) * 256;
    padded.clamp(shortest_window, LONGEST_PART as usize) as i32
}

/// How many threads whisper.cpp gets: one per fast core, from 4 (or all the
/// logical processors there are) up to 6.
///
/// Each thread gets an equal share of the work, and they wait for each other
/// by spinning. So a share on a slow core, or more threads than free cores,
/// makes a phrase slower and starves the interface. On an 8-core, 16-thread
/// laptop, a 6 s phrase took 0.27 s with 4 threads, 0.25 s with 6, 0.23 s with
/// 8, up to 1 s with 12 and over 20 s with 16.
///
/// The fast cores are those that run two threads: every core of most
/// processors, and only the performance cores of a hybrid one. A processor
/// without such cores does not tell, and gets 4.
fn threads_for(logical: usize, physical: usize) -> usize {
    logical
        .saturating_sub(physical)
        .clamp(logical.clamp(1, 4), 6)
}

/// The number of threads to transcribe with. `SONOLECT_WHISPER_THREADS`
/// overrides it.
fn default_threads() -> i32 {
    if let Ok(value) = std::env::var("SONOLECT_WHISPER_THREADS") {
        if let Ok(parsed) = value.trim().parse::<usize>() {
            if parsed >= 1 {
                return parsed.clamp(1, 16) as i32;
            }
        }
    }
    let logical = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(4);
    threads_for(logical, num_cpus::get_physical()) as i32
}

/// Makes the next language detection look at `audio_ctx` frames only.
///
/// whisper.cpp detects the language before it reads the `audio_ctx` of the
/// call, with the size the previous call left in the state: at first all 30 s.
/// For a short phrase, that pass took several times as long as the
/// transcription itself. This call only leaves the right size there: it stops
/// before the encoder runs, and takes about 3 ms. whisper.cpp reports the stop
/// on stderr ("encoder_begin_callback returned false - aborting"); that is
/// expected.
fn limit_language_detection(state: &mut WhisperState, audio_ctx: i32) {
    unsafe extern "C" fn stop_before_encoding(
        _: *mut WhisperSysContext,
        _: *mut WhisperSysState,
        _: *mut std::ffi::c_void,
    ) -> bool {
        false
    }
    let mut params = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
    // Any language but "auto", which would run the detection.
    params.set_language(Some("en"));
    params.set_audio_ctx(audio_ctx);
    params.set_n_threads(1);
    params.set_print_progress(false);
    params.set_print_realtime(false);
    params.set_print_special(false);
    params.set_print_timestamps(false);
    // SAFETY: the callback only returns a constant and reads none of its
    // arguments.
    unsafe { params.set_start_encoder_callback(Some(stop_before_encoding)) };
    // It has no result, and a failure only means a slower detection.
    let _ = state.full(params, &SILENCE);
}

/// The names and spellings of the user's dictionary.
static EXPECTED_WORDS: Mutex<Vec<String>> = Mutex::new(Vec::new());
/// whisper.cpp keeps the last 224 tokens; a name takes several.
const EXPECTED_WORDS_CHARACTERS: usize = 800;
/// How much of that the names of one recording may take from the dictionary.
const EXPECTED_NAMES_CHARACTERS: usize = 400;

/// As many of the words as fit into so many characters, with commas.
fn line_of(words: &[String], longest: usize) -> String {
    let mut line = String::new();
    for word in words {
        // A null character cannot be handed to the engine.
        let word = word.replace(char::is_control, " ");
        let word = word.trim();
        if word.is_empty() || line.len() + word.len() + 2 > longest {
            continue;
        }
        if !line.is_empty() {
            line.push_str(", ");
        }
        line.push_str(word);
    }
    line
}

/// The words to expect, as whisper.cpp takes them: a line of text the speech
/// is supposed to follow. The end of it counts most, so the names of the one
/// recording come last.
fn expected_words_line(words: &[String], names: &[String]) -> Option<String> {
    let names = line_of(names, EXPECTED_NAMES_CHARACTERS);
    // With a comma between the two, and the full stop.
    let words = line_of(words, EXPECTED_WORDS_CHARACTERS - names.len() - 3);
    let between = if words.is_empty() || names.is_empty() {
        ""
    } else {
        ", "
    };
    let line = words + between + &names;
    (!line.is_empty()).then(|| line + ".")
}

/// Tells the speech engine the words of the user's dictionary. They count from
/// the next stretch of speech on, in every recording.
#[tauri::command(async)]
pub fn set_expected_words(words: Vec<String>) {
    if let Ok(mut expected) = EXPECTED_WORDS.lock() {
        *expected = words;
    }
}

/// Where speech can be in another language than what was said before it. Only
/// somebody who speaks several changes, and nobody without a pause.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum Change {
    #[default]
    Nowhere,
    AtStart,
    /// Several pieces with a pause between them, joined to hear them in one go.
    Within,
}

/// What is known of some speech before the engine hears it.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Heard {
    /// Its language; the engine finds it out when this is `None` or "auto".
    pub language: Option<String>,
    /// The only languages it can be in then; any when this is empty.
    pub among: Vec<String>,
    /// Where it can change to another one of these.
    pub change: Change,
    /// To be written down in English, whatever the language. Only for a model
    /// that can (see `model_file::translates`).
    pub in_english: bool,
    /// Whispered or very soft speech is expected.
    pub quiet: bool,
    /// What was said just before, perhaps in the same sentence.
    pub before: Option<Before>,
    /// Names to expect in this recording only, besides the dictionary.
    pub names: Vec<String>,
    /// The words to expect, as one line. Filled in for every recording.
    pub words: Option<String>,
}

impl Heard {
    fn in_english() -> Self {
        Self {
            language: Some("en".into()),
            ..Default::default()
        }
    }

    fn with_expected_words(&self) -> Self {
        let words = EXPECTED_WORDS
            .lock()
            .ok()
            .and_then(|words| expected_words_line(&words, &self.names));
        Self {
            words,
            names: vec![],
            ..self.clone()
        }
    }
}

thread_local! {
    static GIVEN_UP: RefCell<Option<Arc<AtomicBool>>> = const { RefCell::new(None) };
    static GIVES_WAY: Cell<fn() -> bool> = const { Cell::new(to_nobody) };
}

fn to_nobody() -> bool {
    false
}

/// Whatever this thread transcribes from now on stops when `given_up` is set.
pub fn stop_with(given_up: Arc<AtomicBool>) {
    GIVEN_UP.set(Some(given_up));
}

/// Whatever this thread transcribes from now on waits while `gives_way` says
/// that somebody else goes first.
pub fn give_way_while(gives_way: fn() -> bool) {
    GIVES_WAY.set(gives_way);
}

/// Whether the engine knows a language by this code.
pub fn knows_language(code: &str) -> bool {
    !code.contains(char::is_control) && whisper_rs::get_lang_id(code).is_some()
}

/// Transcribes 16 kHz mono samples with an already checked model.
pub fn transcribe_samples(
    model_path: &Path,
    samples: &[f32],
    heard: &Heard,
) -> Result<WhisperResult, String> {
    // Exact/near-digital silence should never manufacture a transcript.
    if samples.iter().all(|s| s.abs() < 0.0001) {
        return Ok(WhisperResult {
            text: String::new(),
            segments: vec![],
            language: heard.language.clone(),
            ..Default::default()
        });
    }
    let given_up = GIVEN_UP.with_borrow(Clone::clone);
    let stop = || {
        given_up
            .as_ref()
            .is_some_and(|given_up| given_up.load(Ordering::SeqCst))
    };
    let samples = at_least_shortest(samples);
    transcribe_with(
        model_path,
        &samples,
        &heard.with_expected_words(),
        GIVES_WAY.get(),
        &stop,
    )
}

/// How likely each language is which the speech must be: all those `among`,
/// the likeliest first, or only the likeliest there is. The engine's own
/// detection would take a word of French with an accent for any of a hundred
/// languages. The pass of the encoder that it takes is used again for the
/// words.
fn chances_among(
    state: &mut WhisperState,
    samples: &[f32],
    among: &[String],
) -> Option<Vec<(String, f32)>> {
    let threads = default_threads() as usize;
    state.pcm_to_mel(samples, threads).ok()?;
    let (best, chances) = state.lang_detect(0, threads).ok()?;
    if among.is_empty() {
        return Some(vec![(whisper_rs::get_lang_str(best)?.to_owned(), 1.0)]);
    }
    Some(likeliest_first(among, |code| {
        let index = usize::try_from(whisper_rs::get_lang_id(code)?).ok()?;
        chances.get(index).copied()
    }))
}

fn likeliest_first(among: &[String], chance: impl Fn(&str) -> Option<f32>) -> Vec<(String, f32)> {
    let mut chances: Vec<_> = among
        .iter()
        .filter_map(|code| Some((code.clone(), chance(code)?)))
        .collect();
    chances.sort_by(|(_, one), (_, other)| other.total_cmp(one));
    chances
}

/// A change is only looked for where there is enough voice to tell. A word or
/// two stay in the language before.
fn told_by(voiced: &[bool], change: Change) -> Change {
    match speech::language_clue(voiced) {
        LanguageClue::Clear | LanguageClue::Fair => change,
        LanguageClue::Weak | LanguageClue::Unvoiced => Change::Nowhere,
    }
}

/// Another language is only taken for a change when it is this likely, and so
/// many times likelier than the one before.
///
/// Measured with 66 recordings of 639 pieces in French and English, by nine
/// voices, for the large turbo model and the base one. In those that mix the
/// two, 34 and 45 words of a hundred were wrong with the language of the first
/// piece for all, and are 6 and 14 with this. In no recording of one language
/// did a piece change to the other, not even with English words in the French.
///
/// French with a very strong English accent is what sets the limit of the
/// large models: with that of base, turbo took 21 of 55 such pieces for
/// English, and got 64 words of a hundred wrong instead of 57. Base cannot
/// write that accent down in either language, and is less sure of itself: with
/// the limit of the large ones, it would miss 27 changes of a hundred and not 8.
/// The models between the two were not measured and get the careful limit.
fn clearly_ahead(encoder_layers: i32) -> (f32, f32) {
    if encoder_layers <= LAYERS_OF_BASE {
        (0.7, 20.0)
    } else {
        (0.98, 50.0)
    }
}

/// In joined pieces, already this share of a second language gives it away.
/// Of 43 that had two, it finds 42 and 36, and suspects 3 and 16 of 112 that
/// had one. Those only take longer.
const TRACE: f32 = 1.0 / 300.0;

/// The language of some speech after what was `spoken` before, by the chances
/// of the languages it can be in, the likeliest first. Nothing for joined
/// pieces that are in more than one: they have to be heard one by one.
fn language_after(
    spoken: Option<&str>,
    change: Change,
    chances: &[(String, f32)],
    (likely, times_likelier): (f32, f32),
) -> Option<String> {
    let (best, chance) = chances.first()?;
    if change == Change::Within
        && chances
            .get(1)
            .is_some_and(|(_, second)| *second > TRACE * (chance + second))
    {
        return None;
    }
    let before = |spoken: &str| {
        let of = |(code, chance): &(String, f32)| (code == spoken).then_some(*chance);
        chances.iter().find_map(of).unwrap_or(0.0)
    };
    Some(match spoken {
        Some(spoken) if *chance < likely.max(times_likelier * before(spoken)) => spoken.to_owned(),
        _ => best.clone(),
    })
}

/// Whisper's marks (end of text, languages, times) come after its words.
const FIRST_MARK: i32 = 50_256;

/// How sure the engine was of the words of a segment, from 0 to 1: the
/// geometric mean, which one wild guess among them brings down. A word that
/// is repeated counts once: the engine is sure of it only because it has just
/// written it.
fn sureness(segment: &whisper_rs::WhisperSegment<'_>) -> f32 {
    let mut written = std::collections::HashSet::new();
    let words: Vec<f32> = (0..segment.n_tokens())
        .filter_map(|index| segment.get_token(index))
        .filter(|token| token.token_id() < FIRST_MARK && written.insert(token.token_id()))
        .map(|token| token.token_probability().max(1e-6).ln())
        .collect();
    if words.is_empty() {
        return 1.0;
    }
    (words.iter().sum::<f32>() / words.len() as f32).exp()
}

/// Asked by whisper.cpp between its steps; `asked` is the address of a `Stop`.
unsafe extern "C" fn is_no_longer_wanted(asked: *mut std::ffi::c_void) -> bool {
    // SAFETY: `run` sets this address, of a value that outlives the call.
    unsafe { (*asked.cast::<Stop<'_>>())() }
}

/// So many samples go through the encoder in one go: 30 seconds.
const HEARD_AT_ONCE: usize = 30 * 16_000;

/// Whether the piece just heard, which says `text`, goes on with the sentence
/// before it. A few steps of the decoder: about 10 ms on a card.
fn goes_on(
    context: &WhisperContext,
    state: &mut WhisperState,
    before: &Before,
    text: &str,
    in_english: bool,
) -> Option<bool> {
    const MOST: usize = 256;
    let threads = default_threads() as usize;
    let tokens = |text: &str| context.tokenize(text, MOST).ok();
    let [lower, upper] = joining::first_word_in_both_ways(text)?.map(|word| {
        let token = tokens(&word)?.first().copied()?;
        usize::try_from(token).ok()
    });
    let (lower, upper) = (lower?, upper?);
    let mut shown = vec![context.token_prev()];
    shown.extend(tokens(&format!(" {}", before.text))?);
    let kept = shown.len();
    let language = whisper_rs::get_lang_id(before.language.as_deref()?)?;
    let start = [
        context.token_sot(),
        context.token_lang(language),
        if in_english {
            context.token_translate()
        } else {
            context.token_transcribe()
        },
    ];
    let mut lower_over_upper = |tokens: &[i32], known: usize| {
        state.decode(tokens, known, threads).ok()?;
        // On its own: only the first token of a step can be read afterwards.
        let last = [context.token_beg()];
        state.decode(&last, known + tokens.len(), threads).ok()?;
        let likely = state.get_logits().ok()?;
        Some(likely.get(lower)? - likely.get(upper)?)
    };
    shown.extend(start);
    let open = lower_over_upper(&shown, 0)?;
    let stopped = || {
        let mut stop = tokens(".")?;
        stop.extend(start);
        lower_over_upper(&stop, kept)
    };
    Some(joining::goes_on(before, open, stopped))
}

/// Parakeet takes nothing but the sound, and does not say which language it
/// heard. The one it was told is no answer: the text can be in another.
fn run_parakeet(
    model: &mut Parakeet,
    samples: &[f32],
    heard: &Heard,
    stop: Stop<'_>,
) -> Result<WhisperResult, String> {
    let voiced = speech::voiced_frames(samples);
    let whispered = heard.quiet && speech::has_whisper(samples);
    let mut segments = vec![];
    for (start_ms, piece) in streaming::at_most(HEARD_AT_ONCE, samples) {
        let tokens = model.hear(&piece, default_threads(), stop)?;
        for sentence in parakeet::sentences(&tokens) {
            let [start_ms, end_ms] = [sentence.start_ms, sentence.end_ms].map(|ms| ms + start_ms);
            if sentence.text.contains(char::is_alphanumeric)
                && !speech::is_invented(&voiced, whispered, start_ms, end_ms, sentence.sure)
            {
                segments.push(super::WhisperSegment {
                    start_ms,
                    end_ms,
                    text: sentence.text,
                    ..Default::default()
                });
            }
        }
    }
    if let (Some(before), Some(first)) = (&heard.before, segments.first_mut()) {
        if joining::goes_on_by_words(before, &first.text, heard.language.as_deref()) {
            first.text = joining::in_mid_sentence(&first.text);
        }
    }
    Ok(WhisperResult {
        text: text_of(&segments),
        segments,
        language: None,
        ..Default::default()
    })
}

fn text_of(segments: &[super::WhisperSegment]) -> String {
    segments
        .iter()
        .map(|segment| segment.text.as_str())
        .collect::<Vec<_>>()
        .join(" ")
}

fn run(
    model: &mut Whisper,
    samples: &[f32],
    heard: &Heard,
    mut stop: Stop<'_>,
) -> Result<WhisperResult, String> {
    let audio_ctx = audio_ctx_for_samples(samples.len(), model.shortest_window);
    let state = &mut model.state;
    let mut params = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
    let mut language = heard
        .language
        .as_deref()
        .filter(|l| *l != "auto")
        .map(|l| l.split('-').next().unwrap_or(l).to_owned());
    let voiced = speech::voiced_frames(samples);
    let change = told_by(&voiced, heard.change);
    if language.is_none() || change != Change::Nowhere {
        if model.window != audio_ctx {
            limit_language_detection(state, audio_ctx);
            model.window = audio_ctx;
        }
        // The engine would find it out by itself, but too late to tell whether
        // there is anything to translate.
        if let Some(chances) = (!heard.among.is_empty() || heard.in_english)
            .then(|| chances_among(state, samples, &heard.among))
            .flatten()
            .filter(|chances| !chances.is_empty())
        {
            let limit = clearly_ahead(model.context.model_n_audio_layer());
            language = language_after(language.as_deref(), change, &chances, limit);
            if language.is_none() {
                return Ok(WhisperResult {
                    languages: chances.into_iter().map(|(code, _)| code).take(2).collect(),
                    ..Default::default()
                });
            }
        }
    }
    let in_english = heard.in_english && language.as_deref() != Some("en");
    params.set_language(language.as_deref());
    params.set_detect_language(false);
    params.set_translate(in_english);
    params.set_print_progress(false);
    params.set_print_realtime(false);
    params.set_print_special(false);
    params.set_print_timestamps(false);
    params.set_no_context(true);
    params.set_suppress_blank(true);
    params.set_suppress_nst(true);
    params.set_temperature_inc(0.4);
    params.set_audio_ctx(audio_ctx);
    model.window = audio_ctx;
    params.set_n_threads(default_threads());
    let whispered = heard.quiet && speech::has_whisper(samples);
    // Only for a voice. Measured: with words to expect, the engine is sure of
    // the text it makes up for a hum, which is dropped without them.
    let has_voice = whispered || speech::has_voice(&voiced);
    if let Some(expected) = heard.words.as_deref().filter(|_| has_voice) {
        params.set_initial_prompt(expected);
    }
    // SAFETY: the function only reads `stop`, which outlives the work.
    unsafe {
        params.set_abort_callback(Some(is_no_longer_wanted));
        params.set_abort_callback_user_data((&raw mut stop).cast());
    }
    state.full(params, samples).map_err(|e| e.to_string())?;
    let mut segments = vec![];
    let mut written = String::new();
    for index in 0..state.full_n_segments() {
        let segment = state.get_segment(index).ok_or("Missing speech segment")?;
        let text = segment
            .to_str_lossy()
            .map_err(|e| e.to_string())?
            .trim()
            .to_owned();
        let start_ms = segment.start_timestamp().max(0) as u64 * 10;
        let end_ms = segment.end_timestamp().max(0) as u64 * 10;
        // Dots or a dash on their own are not words either.
        if !text.contains(char::is_alphanumeric)
            || speech::is_invented(&voiced, whispered, start_ms, end_ms, sureness(&segment))
            || !whispered && speech::is_repeat(&written, &text, &voiced, start_ms, end_ms)
            || heard.words.as_deref().is_some_and(|expected| {
                !whispered && speech::is_echo(expected, &text, &voiced, start_ms, end_ms)
            })
        {
            continue;
        }
        written.push_str(&text);
        written.push(' ');
        segments.push(super::WhisperSegment {
            start_ms,
            end_ms,
            text,
            ..Default::default()
        });
    }
    let language = whisper_rs::get_lang_str(state.full_lang_id_from_state()).map(str::to_owned);
    // A longer piece was heard in several parts, and only the last is at hand.
    let before = heard.before.as_ref().filter(|before| {
        samples.len() <= HEARD_AT_ONCE && language.is_some() && language == before.language
    });
    if let (Some(before), Some(first)) = (before, segments.first_mut()) {
        if goes_on(&model.context, state, before, &first.text, in_english) == Some(true) {
            first.text = joining::in_mid_sentence(&first.text);
        }
    }
    Ok(WhisperResult {
        text: text_of(&segments),
        segments,
        language,
        in_english,
        ..Default::default()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_process_that_ended_while_it_loaded_has_no_model_in_memory() {
        let _alone = model_now::tests::ALONE
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let mut loaded = LoadedEngine {
            path: PathBuf::from("a model"),
            on_card: true,
            try_card_again: false,
            engine: Box::new(graphics_card::tests::Dies),
        };
        say_where(&mut loaded);
        assert!(model_now::speech_model_now().is_none());
    }

    #[test]
    fn a_stop_reaches_its_download_in_either_order_and_no_later_one() {
        let latest = Latest::none();
        let set = |sign: Arc<AtomicBool>| sign.store(true, Ordering::SeqCst);
        let stopped = |sign: Arc<AtomicBool>| sign.load(Ordering::SeqCst);
        let running = latest.stop_sign(7);
        set(latest.stop_sign(7));
        assert!(stopped(running));
        // The stop was faster than the download.
        set(latest.stop_sign(8));
        assert!(stopped(latest.stop_sign(8)));
        // A stop that comes when the next one has begun.
        let next = latest.stop_sign(9);
        set(latest.stop_sign(8));
        assert!(!stopped(next));
    }

    #[test]
    fn progress_is_told_at_the_start_and_the_end_and_not_all_the_time() {
        let mut told = Vec::new();
        let mut progress = now_and_then(1_000, |done| told.push(done));
        (0..=1_000).for_each(&mut progress);
        drop(progress);
        assert_eq!(told.first(), Some(&0));
        assert_eq!(told.last(), Some(&1_000));
        // The loop takes no second, unless the computer stands still.
        assert!(told.len() < 20, "{told:?}");
    }

    #[test]
    fn the_words_to_expect_are_one_clean_line() {
        let owned = |words: &[&str]| words.iter().map(|w| (*w).to_owned()).collect::<Vec<_>>();
        let words = |words: &[&str]| expected_words_line(&owned(words), &[]);
        assert_eq!(words(&[]), None);
        assert_eq!(words(&[" ", "\0"]), None);
        assert_eq!(
            words(&["Sonolect", " Ada\nLovelace ", "C\0++"]).as_deref(),
            Some("Sonolect, Ada Lovelace, C ++.")
        );
        let many: Vec<String> = (0..500).map(|index| format!("Name{index}")).collect();
        let line = expected_words_line(&many, &[]).unwrap();
        assert!(line.len() <= EXPECTED_WORDS_CHARACTERS);

        // The names of a call come last, and the dictionary makes room.
        let names = owned(&["Grace Hopper", "Ada"]);
        let line = expected_words_line(&owned(&["Sonolect"]), &names);
        assert_eq!(line.as_deref(), Some("Sonolect, Grace Hopper, Ada."));
        let line = expected_words_line(&[], &names);
        assert_eq!(line.as_deref(), Some("Grace Hopper, Ada."));
        let line = expected_words_line(&many, &names).unwrap();
        assert!(line.starts_with("Name0, Name1, "));
        assert!(line.ends_with(", Grace Hopper, Ada."), "{line}");
        assert!(line.len() <= EXPECTED_WORDS_CHARACTERS, "{}", line.len());
        // They take half of the room at most.
        let line = expected_words_line(&many, &many).unwrap();
        assert!(line.len() <= EXPECTED_WORDS_CHARACTERS, "{}", line.len());
        let names = line.len() - line.rfind("Name0, ").unwrap();
        assert!(names <= EXPECTED_NAMES_CHARACTERS + 1, "{names}");
        assert!(line.starts_with("Name0, "));
    }

    #[test]
    fn the_language_is_the_likeliest_of_those_the_user_speaks() {
        let chances = |code: &str| match code {
            "zh" => Some(0.7),
            "fr" => Some(0.2),
            "en" => Some(0.05),
            _ => None,
        };
        let among = |codes: &[&str]| codes.iter().map(|c| (*c).to_owned()).collect::<Vec<_>>();
        assert_eq!(
            likeliest_first(&among(&["en", "fr"]), chances),
            [("fr".to_owned(), 0.2), ("en".to_owned(), 0.05)],
            "although Chinese is likelier"
        );
        assert_eq!(likeliest_first(&among(&["xx"]), chances), []);
        assert_eq!(likeliest_first(&[], chances), []);
        assert!(knows_language("fr") && !knows_language("xx") && !knows_language("f\0r"));
    }

    #[test]
    fn a_language_changes_only_when_another_is_clearly_ahead() {
        let of = |fr: f32, en: f32| {
            likeliest_first(&["fr".to_owned(), "en".to_owned()], |code| {
                Some(if code == "fr" { fr } else { en })
            })
        };
        let (base, large) = (clearly_ahead(6), clearly_ahead(32));
        let after = |spoken, change, fr, en| language_after(spoken, change, &of(fr, en), base);
        use Change::{AtStart, Within};
        for (fr, en, language) in [
            (0.01, 0.97, "en"),
            (0.03, 0.9, "en"),
            // A strong accent, or an English word in a French sentence.
            (0.1, 0.8, "fr"),
            (0.3, 0.6, "fr"),
            // Neither: a language the user does not speak, or noise.
            (0.001, 0.3, "fr"),
            (0.98, 0.01, "fr"),
        ] {
            let spoken = after(Some("fr"), AtStart, fr, en);
            assert_eq!(spoken.as_deref(), Some(language), "{fr} and {en}");
        }
        // Nothing was said before: the likeliest one.
        assert_eq!(after(None, AtStart, 0.3, 0.2).as_deref(), Some("fr"));
        assert_eq!(language_after(Some("fr"), AtStart, &[], base), None);
        // The large models are surer of themselves, also with a strong accent.
        for (fr, en, language) in [
            (0.003, 0.97, "fr"),
            (0.03, 0.985, "fr"),
            (0.002, 0.99, "en"),
        ] {
            for limit in [large, clearly_ahead(12)] {
                let spoken = language_after(Some("fr"), AtStart, &of(fr, en), limit);
                assert_eq!(spoken.as_deref(), Some(language), "{fr} and {en}");
            }
        }

        let voice = |frames| told_by(&vec![true; frames], AtStart);
        assert_eq!([voice(60), voice(30)], [AtStart; 2]);
        assert_eq!([voice(16), voice(0)], [Change::Nowhere; 2]);

        // Two languages in one stretch, even if one is there for a moment only.
        assert_eq!(after(Some("fr"), Within, 0.93, 0.05), None);
        assert_eq!(after(None, Within, 0.02, 0.97), None);
        assert_eq!(after(None, Within, 0.98, 0.001).as_deref(), Some("fr"));
        assert_eq!(
            after(Some("fr"), Within, 0.001, 0.98).as_deref(),
            Some("en")
        );
    }

    #[test]
    fn who_gives_way_does_not_take_the_engine_before_a_dictation() {
        static DICTATING: AtomicBool = AtomicBool::new(false);
        let engine = Arc::new(Mutex::new(()));
        let (taken, takes) = std::sync::mpsc::channel();
        // One side of a call is in the engine, the other waits in line.
        let at_work = engine.lock().unwrap();
        let waiting = thread::spawn({
            let engine = Arc::clone(&engine);
            move || {
                let take = || {
                    let guard = engine.lock().unwrap();
                    taken.send(()).unwrap();
                    guard
                };
                let _guard = take_in_turn(take, || DICTATING.load(Ordering::SeqCst), &|| false);
                assert!(!DICTATING.load(Ordering::SeqCst), "it went first");
            }
        });
        thread::sleep(Duration::from_millis(50));
        // Somebody begins to dictate at this moment.
        DICTATING.store(true, Ordering::SeqCst);
        drop(at_work);
        // It is its turn, and it lets go at once.
        takes.recv().unwrap();
        let dictation = engine.lock().unwrap();
        assert!(!waiting.is_finished());
        drop(dictation);
        DICTATING.store(false, Ordering::SeqCst);
        waiting.join().unwrap();
        assert!(takes.recv().is_ok());
        // Given up meanwhile: it does not wait for the end of the dictation.
        DICTATING.store(true, Ordering::SeqCst);
        take_in_turn(|| (), || DICTATING.load(Ordering::SeqCst), &|| true);
    }

    #[test]
    fn a_model_is_freed_only_after_the_time_that_was_chosen() {
        assert!(!is_idle(0, 0, 1_000_000), "never");
        assert!(!is_idle(300, 1_000, 1_299));
        assert!(is_idle(300, 1_000, 1_300));
        assert!(!is_idle(300, 1_000, 900), "used just now");
        assert!(!has_slept(LOOK_EVERY));
        assert!(!has_slept(LOOK_EVERY * 3), "a busy computer");
        assert!(has_slept(Duration::from_secs(600)));
    }

    #[test]
    fn audio_ctx_uses_safe_multiples_of_256() {
        let base = |samples| audio_ctx_for_samples(samples, 512);
        assert_eq!(base(16_000), 512);
        assert_eq!(base(3 * 16_000), 512);
        assert_eq!(base(10 * 16_000), 768);
        assert_eq!(base(15 * 16_000), 1024);
        assert_eq!(base(20 * 16_000), 1280);
        assert_eq!(base(FULL_CTX_THRESHOLD_SAMPLES), 1280);
        assert_eq!(base(FULL_CTX_THRESHOLD_SAMPLES + 1), 0);
        assert_eq!(base(30 * 16_000), 0);
    }

    #[test]
    fn a_large_model_hears_a_short_phrase_through_a_long_window() {
        // Twice as fast for base on the processor.
        assert_eq!(shortest_window(6, false), 512);
        assert_eq!(shortest_window(6, true), 1024);
        for layers in [12, 24, 32] {
            assert_eq!(shortest_window(layers, false), 1024);
            assert_eq!(shortest_window(layers, true), 1024);
        }
        let large = |samples| audio_ctx_for_samples(samples, 1024);
        assert_eq!(large(3 * 16_000), 1024, "it wrote sentences twice at 512");
        assert_eq!(large(10 * 16_000), 1024);
        assert_eq!(large(20 * 16_000), 1280);
        assert_eq!(large(30 * 16_000), 0, "the whole window");
    }

    #[test]
    fn threads_follow_the_fast_cores_up_to_six() {
        let cases = [
            // Two threads on every core.
            (2, 1, 2),
            (4, 2, 4),
            (8, 4, 4),
            (12, 6, 6),
            (16, 8, 6),
            // Hybrid: 4 performance cores with 4 or 8 efficient ones, then 6 with 8.
            (12, 8, 4),
            (16, 12, 4),
            (20, 14, 6),
            // One thread per core.
            (1, 1, 1),
            (8, 8, 4),
            // More cores than processors, as a limited container can report.
            (2, 8, 2),
        ];
        for (logical, physical, threads) in cases {
            assert_eq!(
                threads_for(logical, physical),
                threads,
                "{logical} processors, {physical} cores"
            );
        }
    }

    /// A file `is_ggml_model` accepts.
    fn fake_model(dir: &Path, filename: &str) -> PathBuf {
        let kind = if filename.contains("parakeet") {
            Kind::Parakeet
        } else {
            Kind::Whisper
        };
        model_file::tests::looks_like(kind, dir.join(filename))
    }

    #[test]
    fn the_large_model_is_only_the_default_when_it_is_alone() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(
            installed_model(dir.path()),
            dir.path().join("ggml-base-q8_0.bin"),
            "nothing installed: where the default model goes"
        );
        let large = fake_model(dir.path(), "ggml-large-v3-turbo-q5_0.bin");
        assert_eq!(installed_model(dir.path()), large);
        let parakeet = fake_model(dir.path(), "ggml-parakeet-tdt-0.6b-v3-q4_k.bin");
        assert_eq!(installed_model(dir.path()), parakeet);
        let small = fake_model(dir.path(), "ggml-small-q8_0.bin");
        assert_eq!(installed_model(dir.path()), small);
        let legacy = fake_model(dir.path(), LEGACY_MODEL_FILENAME);
        assert_eq!(installed_model(dir.path()), legacy);
        let base = fake_model(dir.path(), "ggml-base-q8_0.bin");
        assert_eq!(installed_model(dir.path()), base);
    }

    #[test]
    fn finds_only_known_quantized_presets() {
        assert_eq!(
            find_preset("base-q8_0").unwrap().filename,
            "ggml-base-q8_0.bin"
        );
        assert_eq!(
            find_preset("small-q8_0").unwrap().filename,
            "ggml-small-q8_0.bin"
        );
        assert_eq!(
            find_preset("large-v3-turbo-q5_0").unwrap().filename,
            "ggml-large-v3-turbo-q5_0.bin"
        );
        assert!(find_preset("base-q5_1").is_none());
        assert!(find_preset("../etc/passwd").is_none());
    }

    #[test]
    fn only_parakeet_is_limited_to_some_languages() {
        for preset in &PRESETS {
            let is_parakeet = preset.filename.contains("parakeet");
            assert_eq!(preset.languages().is_some(), is_parakeet, "{}", preset.id);
            assert_eq!(
                preset.translates(),
                !is_parakeet && !preset.filename.contains("turbo"),
                "{}",
                preset.id
            );
            // The quickest installed one is found among all of them.
            assert!(FASTEST_FIRST.contains(&preset.filename));
        }
        let heard = find_preset("parakeet-tdt-0.6b-v3-q4_k")
            .unwrap()
            .languages();
        assert!(heard.unwrap().contains(&"de") && !heard.unwrap().contains(&"ar"));
    }

    #[test]
    fn a_language_that_the_model_does_not_hear_is_said_before_it_is_loaded() {
        let dir = tempfile::tempdir().unwrap();
        let parakeet = fake_model(dir.path(), "parakeet.bin");
        let whisper = fake_model(dir.path(), "whisper.bin");
        for language in [None, Some("auto"), Some("fr"), Some("uk")] {
            assert!(hears(&parakeet, language), "{language:?}");
        }
        assert!(!hears(&parakeet, Some("ja")) && hears(&whisper, Some("ja")));
        let heard = Heard {
            language: Some("ja".into()),
            ..Default::default()
        };
        let result = transcribe_with(&parakeet, &[], &heard, || false, &|| false);
        assert_eq!(result.err().as_deref(), Some(OTHER_LANGUAGE));
    }

    fn hum(milliseconds: usize) -> Vec<f32> {
        (0..milliseconds * 16)
            .map(|at| (at as f32 * 0.05).sin() * 0.3)
            .collect()
    }

    #[test]
    fn the_engine_runs_a_parakeet_and_gives_it_up() {
        let mut engine = Here::new(false);
        let tiny = model_file::tests::tiny_parakeet();
        engine.load(&tiny, None).unwrap();
        let heard = Heard {
            language: Some("fr".into()),
            words: Some("Lovelace".into()),
            ..Default::default()
        };
        // It has learned nothing, so what it hears does not count, only where.
        // Longer than it takes in one go, too.
        for length in [0, 500, 70_000] {
            let result = engine
                .transcribe(&hum(length), &heard, &|| false)
                .ok()
                .unwrap();
            assert_eq!(result.language, None, "it was told, not heard");
            let mut before = 0;
            for segment in &result.segments {
                assert!(before <= segment.start_ms && segment.start_ms <= segment.end_ms);
                before = segment.start_ms;
            }
        }
        let stopped = engine.transcribe(&hum(2_000), &heard, &|| true);
        assert!(matches!(stopped, Err(Failure::Stopped)));
        assert!(engine.transcribe(&hum(500), &heard, &|| false).is_ok());
    }

    #[test]
    fn a_damaged_or_foreign_model_is_a_clear_sentence() {
        let dir = tempfile::tempdir().unwrap();
        let error = |path: &Path| match Here::new(false).load(path, None) {
            Ok(()) => panic!("{} was loaded", path.display()),
            Err(failure) => failure.into_text(),
        };
        let cut = dir.path().join("cut.bin");
        let good = fs::read(model_file::tests::tiny_parakeet()).unwrap();
        fs::write(&cut, &good[..good.len() - 100]).unwrap();
        assert_eq!(error(&cut), DAMAGED);
        assert_eq!(error(&fake_model(dir.path(), "parakeet.bin")), DAMAGED);
        fs::write(&cut, b"GGUF and more").unwrap();
        assert_eq!(error(&cut), NO_MODEL);
        assert_eq!(error(&dir.path().join("missing.bin")), NO_MODEL);
        // This one has the header of a Whisper and nothing else.
        let whisper = fake_model(dir.path(), "whisper.bin");
        assert!(error(&whisper).starts_with("Cannot load"));
    }

    /// Prints how likely the languages of `LAB_LANGUAGES` ("fr,en") are for
    /// each piece of the recordings in the folder `LAB_DICTATIONS`, and what
    /// each of them makes of it. `LAB_JOINED` joins the pieces as those of a
    /// saved recording. The limits of `language_after` come from it.
    #[test]
    #[ignore = "needs a model and recordings"]
    fn language_lab() {
        let var = |name| std::env::var(name).unwrap_or_default();
        let folder = PathBuf::from(var("LAB_DICTATIONS"));
        let path = PathBuf::from(var("LAB_MODEL"));
        let among: Vec<String> = var("LAB_LANGUAGES").split(',').map(str::to_owned).collect();
        let mut here = Here::new(true);
        let card = match graphics_card::for_model(size_of(&path), &mut here) {
            Place::Card(card) => Some(card.index),
            _ => None,
        };
        let mut model = Whisper::load(&path, card).unwrap();
        let list: Vec<serde_json::Value> =
            serde_json::from_slice(&fs::read(folder.join("list.json")).unwrap()).unwrap();
        for entry in list {
            let name = entry["name"].as_str().unwrap();
            let samples: Vec<i16> = hound::WavReader::open(folder.join(format!("{name}.wav")))
                .unwrap()
                .into_samples::<i16>()
                .map(Result::unwrap)
                .collect();
            let mut found = vec![];
            if var("LAB_JOINED").is_empty() {
                let mut chunker = streaming::Chunker::default();
                found.extend(chunker.push(&samples));
                found.extend(chunker.finish());
            } else {
                let mut pieces = streaming::Pieces::new(100.0);
                found.extend(pieces.push(&samples));
                found.extend(pieces.finish());
            }
            for piece in found.iter().filter(|piece| !piece.silent) {
                let audio: Vec<f32> = piece
                    .samples
                    .iter()
                    .map(|s| f32::from(*s) / 32768.0)
                    .collect();
                let audio = at_least_shortest(&audio);
                let window = audio_ctx_for_samples(audio.len(), model.shortest_window);
                limit_language_detection(&mut model.state, window);
                let chances = chances_among(&mut model.state, &audio, &among).unwrap();
                let texts: Vec<_> = among
                    .iter()
                    .map(|language| {
                        let heard = Heard {
                            language: Some(language.clone()),
                            ..Default::default()
                        };
                        run(&mut model, &audio, &heard, &|| false).unwrap().text
                    })
                    .collect();
                let voiced = speech::voiced_frames(&audio);
                println!(
                    "PIECE {}",
                    serde_json::json!({
                        "name": name,
                        "start": piece.start_sample as f64 / 16_000.0,
                        "seconds": piece.samples.len() as f64 / 16_000.0,
                        "voiced": voiced.iter().filter(|voiced| **voiced).count(),
                        "chances": chances,
                        "texts": texts,
                    })
                );
            }
        }
    }

    /// The real engine with somebody who goes from one language to another.
    /// `LAB_MODEL` names a model, `LAB_CLIP` a WAV file of 16 kHz with a
    /// sentence in French, and `LAB_ENGLISH` one with a sentence in English.
    #[test]
    #[ignore = "needs a model and recordings"]
    fn the_real_engine_follows_a_change_of_language() {
        let var = |name| PathBuf::from(std::env::var(name).unwrap());
        let read = |path: &Path| -> Vec<f32> {
            let clip = hound::WavReader::open(path).unwrap().into_samples::<i16>();
            clip.map(|s| f32::from(s.unwrap()) / 32768.0).collect()
        };
        let (path, french, english) =
            (var("LAB_MODEL"), read(&var("LAB_CLIP")), var("LAB_ENGLISH"));
        let english = read(&english);
        let hear = |samples: &[f32], heard: &Heard| {
            let result = transcribe_samples(&path, samples, heard).unwrap();
            println!(
                "{:?} {:?} {}",
                result.language, result.languages, result.text
            );
            result
        };
        let after = |language: Option<&str>, change| Heard {
            language: language.map(str::to_owned),
            among: vec!["en".into(), "fr".into()],
            change,
            ..Default::default()
        };
        // The words do not depend on how the language was found out.
        let told = hear(&french, &after(Some("fr"), Change::Nowhere));
        for heard in [
            after(None, Change::Nowhere),
            after(Some("en"), Change::AtStart),
        ] {
            let found = hear(&french, &heard);
            assert_eq!((&found.text, &found.language), (&told.text, &told.language));
        }
        // Without a pause, it stays with the language before.
        let kept = hear(&french, &after(Some("en"), Change::Nowhere));
        assert_eq!(kept.language.as_deref(), Some("en"));
        let told = hear(&english, &after(Some("en"), Change::Nowhere));
        assert_eq!(hear(&english, &after(Some("fr"), Change::AtStart)), told);

        let both = [&french[..], &vec![0.0; 16_000], &english].concat();
        let joined = hear(&both, &after(Some("fr"), Change::Within));
        assert_eq!((joined.text.as_str(), joined.languages.len()), ("", 2));

        if model_file::translates(&path) {
            let translated = |samples: &[f32]| {
                let heard = Heard {
                    in_english: true,
                    ..after(None, Change::Nowhere)
                };
                hear(samples, &heard)
            };
            let from_french = translated(&french);
            assert_eq!(from_french.language.as_deref(), Some("fr"));
            assert!(from_french.in_english && from_french.text != told.text);
            assert_eq!(translated(&english), told, "it is English already");
        }
        unload(|| ());
    }

    /// Runs the real engine through everything that can happen to it, and
    /// prints what it takes. `LAB_MODEL` names a model, `LAB_CLIP` a WAV file
    /// of 16 kHz, `SONOLECT_GRAPHICS_CARD` a card and `SONOLECT_SPEECH_PROGRAM`
    /// the program with the engine. With `SONOLECT_CARD_PROGRAMS`, a file that
    /// is not there yet, it also ends while it works ahead: a copy of the
    /// program with a new name has the most to do then.
    #[cfg(windows)]
    #[test]
    #[ignore = "needs a model, a card and a built program"]
    fn the_real_engine_survives() {
        use speech_supervisor::tests::STARTED;
        use std::{process::Command, thread, time::Instant};
        let model = PathBuf::from(std::env::var("LAB_MODEL").unwrap());
        let clip: Vec<f32> = hound::WavReader::open(std::env::var("LAB_CLIP").unwrap())
            .unwrap()
            .into_samples::<i16>()
            .map(|sample| f32::from(sample.unwrap()) / 32_768.0)
            .take(16_000 * 12)
            .collect();
        let heard = Heard {
            language: Some("en".into()),
            ..Default::default()
        };
        let on_card = || lock_engine().unwrap().as_ref().map(|loaded| loaded.on_card);
        let kill = || {
            use windows_sys::Win32::System::Threading::{
                OpenProcess, TerminateProcess, PROCESS_TERMINATE,
            };
            // SAFETY: the process is the engine that this test has started.
            unsafe {
                let engine = OpenProcess(PROCESS_TERMINATE, 0, STARTED.load(Ordering::SeqCst));
                assert_ne!(TerminateProcess(engine, 9), 0);
                windows_sys::Win32::Foundation::CloseHandle(engine);
            }
        };
        let step = |what: &str| {
            let started = Instant::now();
            let result = transcribe_samples(&model, &clip, &heard);
            println!(
                "STEP {what}: {} ms, card {:?}, {:?}",
                started.elapsed().as_millis(),
                on_card(),
                result.as_ref().map(|result| &result.text)
            );
            result
        };
        load_now(&model).unwrap();
        let first = step("first").unwrap().text;
        assert_eq!(step("second").unwrap().text, first);

        // Ended over what it did ahead, beside a phrase. This one does not
        // count: the card is still used after two more.
        if let Some(file) = graphics_card::programs_file() {
            use crate::card_programs::{tests::attempts, MOST_ATTEMPTS};
            let size = size_of(&model);
            let started = Instant::now();
            while attempts(&file, size) == 0 {
                assert!(started.elapsed().as_secs() < 10, "it works ahead");
                thread::sleep(std::time::Duration::from_millis(20));
            }
            assert_eq!(step("beside the work ahead").unwrap().text, first);
            thread::scope(|scope| {
                scope.spawn(|| {
                    thread::sleep(std::time::Duration::from_millis(40));
                    kill();
                });
                assert!(!step("killed while it worked ahead")
                    .unwrap()
                    .text
                    .is_empty());
            });
            assert_eq!(attempts(&file, size), MOST_ATTEMPTS, "never again");
            load_now(&model).unwrap();
            assert_eq!(on_card(), Some(true));
            assert_eq!(step("the one after it").unwrap().text, first);
        }
        kill();
        thread::sleep(std::time::Duration::from_millis(300));
        assert_eq!(step("after a kill while idle").unwrap().text, first);

        // Killed at different moments of a phrase.
        for (round, after) in [20, 60].into_iter().enumerate() {
            thread::scope(|scope| {
                scope.spawn(|| {
                    thread::sleep(std::time::Duration::from_millis(after));
                    kill();
                });
                assert!(!step("killed in the middle").unwrap().text.is_empty());
            });
            let started = Instant::now();
            // As each new recording does.
            load_now(&model).unwrap();
            println!(
                "STEP back on the card: {} ms",
                started.elapsed().as_millis()
            );
            assert_eq!(on_card(), Some(true), "round {round}");
            assert_eq!(step("the next one").unwrap().text, first);
        }

        // Two at a time, and one that begins while the engine starts again.
        kill();
        thread::sleep(std::time::Duration::from_millis(300));
        thread::scope(|scope| {
            let (step, first) = (&step, &first);
            for name in ["one of two", "two of two"] {
                scope.spawn(move || {
                    for _ in 0..4 {
                        assert_eq!(&step(name).unwrap().text, first);
                    }
                });
            }
        });

        // A file beside a dictation: its pieces are long, and one of them can
        // be under way when the dictation needs the engine.
        let imported: Vec<f32> = clip.iter().chain(&clip).copied().collect();
        thread::scope(|scope| {
            let file = scope.spawn(|| {
                let mut texts = vec![];
                for _ in 0..6 {
                    texts.push(transcribe_samples(&model, &imported, &heard).unwrap().text);
                }
                texts
            });
            for _ in 0..4 {
                thread::sleep(std::time::Duration::from_millis(90));
                assert_eq!(step("beside a file").unwrap().text, first);
            }
            let texts = file.join().unwrap();
            assert!(texts
                .iter()
                .all(|text| *text == texts[0] && !text.is_empty()));
        });

        // Previews all the time: how long does a real piece wait for one?
        let over = AtomicBool::new(false);
        thread::scope(|scope| {
            let previews = scope.spawn(|| {
                let (mut shown, mut made_way) = (0, 0);
                while !over.load(Ordering::SeqCst) {
                    match preview(&model, &clip, &heard, &|| false) {
                        Some(_) => shown += 1,
                        None => made_way += 1,
                    }
                    thread::sleep(std::time::Duration::from_millis(1));
                }
                (shown, made_way)
            });
            for pause in [150, 170, 190, 210, 230] {
                thread::sleep(std::time::Duration::from_millis(pause));
                assert_eq!(step("beside previews").unwrap().text, first);
            }
            over.store(true, Ordering::SeqCst);
            println!(
                "PREVIEWS shown and given up: {:?}",
                previews.join().unwrap()
            );
        });

        // Given up in the middle.
        thread::spawn({
            let (model, clip, heard) = (model.clone(), clip.clone(), heard.clone());
            move || {
                let given_up = Arc::new(AtomicBool::new(false));
                stop_with(Arc::clone(&given_up));
                thread::spawn(move || {
                    thread::sleep(std::time::Duration::from_millis(30));
                    given_up.store(true, Ordering::SeqCst);
                });
                let started = Instant::now();
                assert!(transcribe_samples(&model, &clip, &heard).is_err());
                println!(
                    "STEP given up after 30 ms: {} ms",
                    started.elapsed().as_millis()
                );
            }
        })
        .join()
        .unwrap();
        step("after that").unwrap();

        // The third crash since the start is one too many.
        thread::scope(|scope| {
            scope.spawn(|| {
                thread::sleep(std::time::Duration::from_millis(40));
                kill();
            });
            step("killed once more").unwrap();
        });
        load_now(&model).unwrap();
        assert!(!graphics_card::is_wanted());
        assert_eq!(on_card(), Some(false));
        step("on the processor from now on").unwrap();
        let started = Instant::now();
        unload(|| {});
        println!("STEP freed: {} ms", started.elapsed().as_millis());
        let id = STARTED.load(Ordering::SeqCst).to_string();
        let left = Command::new("tasklist")
            .args(["/FI", &format!("PID eq {id}")])
            .output()
            .unwrap();
        assert!(
            !String::from_utf8_lossy(&left.stdout).contains(&id),
            "it has ended"
        );
    }
}
