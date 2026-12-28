//! Whether, and on which graphics card, speech is transcribed.
//!
//! Builds with the `vulkan` feature (the Windows releases) can run the speech
//! engine on a graphics card. On a laptop with an RTX 4070, a 3 s phrase takes
//! the large model 0.1 s there, 0.6 s on the graphics built into the processor
//! and 7 s on the processor itself.
//!
//! The Vulkan code of the engine ends its process when the driver fails (see
//! `speech_worker.rs`). The phrase is then transcribed on the processor, and
//! the card gets another chance with the next recording. Every use is noted in
//! a file first and struck out after, for a driver that takes the app or the
//! computer along. After two uses that were never struck out, with no phrase
//! that went well in between, Vulkan is left alone.
use crate::diagnostics::line;
use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicU32, Ordering},
        Mutex, MutexGuard, OnceLock, PoisonError,
    },
    thread,
    time::Duration,
};
use tauri::{Manager, RunEvent};

use super::{
    card_programs, local_engine, model_now, speech_supervisor,
    speech_worker::{Failure, SpeechEngine},
};

/// Holds the name of the card chosen in Settings, or nothing for the
/// processor. Without this file, the choice is automatic.
const CHOICE: &str = "graphics-card";
/// How many uses have started and not ended since a phrase went well.
const UNFINISHED: &str = "graphics-card-unfinished";
/// One can be bad luck: the computer was shut down, for example.
const MOST_UNFINISHED: u32 = 2;
/// How often a card may end the engine before the app is started again, even
/// if other phrases went well. Each time, somebody waited.
const MOST_CRASHES: u32 = 3;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Card {
    /// Its place among the cards that whisper.cpp counts.
    pub index: i32,
    model: String,
    /// The model, with a number when there are more of them.
    name: String,
    /// Part of the processor, without memory of its own.
    built_in: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CardsStatus {
    names: Vec<String>,
    /// The one to use, or none for the processor.
    chosen: Option<String>,
    /// Why the processor is used all the same.
    problem: Option<Problem>,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
enum Problem {
    /// The card returned an error.
    Failed,
    /// The card has too little free memory for the model.
    NoRoom,
    /// The app or its speech engine ended twice while it used a card.
    Stopped,
    /// The same, but the cards are tried again once the app has been restarted.
    Restart,
}

/// Where to load a model.
pub enum Place {
    Card(Card),
    /// On the processor, until the card has room.
    NoRoom,
    Processor,
    /// On the processor for now: the driver has just ended the engine, and may
    /// do better the next time.
    Later,
}

/// Where the two files are kept. Not set in the command-line modes, which use
/// the processor unless `SONOLECT_GRAPHICS_CARD` names a card or says "auto".
static FOLDER: OnceLock<PathBuf> = OnceLock::new();

/// Set when a card failed. None is used again until the next start, or until
/// one is chosen.
static FAILED: AtomicBool = AtomicBool::new(false);

/// How often a card has ended the engine since the app started.
static CRASHES: AtomicU32 = AtomicU32::new(0);

/// Whether Vulkan is left alone, once that was looked up. It does not change
/// while a use is noted in the file.
static STOPPED: Mutex<Option<bool>> = Mutex::new(None);

/// The cards of this computer, once an engine has found them.
static CARDS: Mutex<Option<Vec<Card>>> = Mutex::new(None);

/// Set when the last model that was to be loaded on a card found no room there.
static NO_ROOM: AtomicBool = AtomicBool::new(false);

/// What the count goes back to if the app is closed during a use.
static IN_USE: Mutex<Option<u32>> = Mutex::new(None);

/// A plugin, as the bubble's hooks are: see `bubble::init`.
pub fn init<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("sonolect-graphics-card")
        .setup(|app, _api| {
            let _ = FOLDER.set(app.path().app_local_data_dir()?);
            model_now::init(app);
            Ok(())
        })
        .on_event(|_, event| {
            // Closing the app during a use says nothing about the card.
            if let (RunEvent::Exit, Some(folder)) = (event, FOLDER.get()) {
                if let Some(before) = lock(&IN_USE).take() {
                    note(folder, before);
                }
            }
        })
        .build()
}

/// Where the engine keeps what the driver made for it. As with the card, a
/// variable names it where there is no app.
pub fn programs_file() -> Option<PathBuf> {
    match FOLDER.get() {
        Some(folder) => Some(folder.join(card_programs::FILE)),
        None => std::env::var_os(card_programs::KEPT_IN).map(PathBuf::from),
    }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

fn choice() -> Option<String> {
    match FOLDER.get() {
        Some(folder) => read_choice(folder),
        None => Some(std::env::var("SONOLECT_GRAPHICS_CARD").unwrap_or_default()),
    }
}

/// Whether an engine that is started now should look for graphics cards. One
/// that does not is ready sooner and takes less memory.
pub fn is_wanted() -> bool {
    !FAILED.load(Ordering::Relaxed)
        && !is_stopped()
        && choice().as_deref() != Some("")
        && lock(&CARDS).as_ref().is_none_or(|cards| !cards.is_empty())
}

/// Where to load a model of `model_bytes`.
pub fn for_model(model_bytes: u64, engine: &mut dyn SpeechEngine) -> Place {
    let place = place_for(model_bytes, engine);
    NO_ROOM.store(matches!(place, Place::NoRoom), Ordering::Relaxed);
    place
}

fn place_for(model_bytes: u64, engine: &mut dyn SpeechEngine) -> Place {
    if FAILED.load(Ordering::Relaxed) {
        return Place::Processor;
    }
    let cards = match cards(engine) {
        Ok(cards) => cards,
        Err(failed) => return failed,
    };
    let Some(card) = choose(&cards, choice().as_deref()) else {
        return Place::Processor;
    };
    let asking_the_driver = begin_loading();
    let free = match engine.free_bytes(card.index) {
        Ok(free) => free,
        Err(failure) => return asking_the_driver.place_after(failure),
    };
    asking_the_driver.ended();
    // Next to the weights, the engine needs room for its own work. That
    // hardly depends on the model: over 100 MB for the smallest too. It ends
    // when there turns out to be too little.
    if free > model_bytes.saturating_add(model_bytes.max(400_000_000)) {
        Place::Card(card.clone())
    } else {
        Place::NoRoom
    }
}

/// The cards the speech engine can use, or where to load a model when the
/// driver has failed at the question. They stay the same until the app ends.
fn cards(engine: &mut dyn SpeechEngine) -> Result<Vec<Card>, Place> {
    if let Some(known) = lock(&CARDS).clone() {
        return Ok(known);
    }
    if is_stopped() || !engine.sees_cards() {
        return Ok(vec![]);
    }
    let asking_the_driver = begin_loading();
    match engine.cards() {
        Ok(cards) => {
            asking_the_driver.ended();
            let cards = told_apart(cards);
            note_cards(&cards);
            *lock(&CARDS) = Some(cards.clone());
            Ok(cards)
        }
        Err(failure) => Err(asking_the_driver.place_after(failure)),
    }
}

/// The same for Settings, which has no engine at hand.
fn cards_to_choose_from() -> Vec<Card> {
    loop {
        if let Some(known) = lock(&CARDS).clone() {
            return known;
        }
        if is_stopped() {
            return vec![];
        }
        if let Some(cards) = local_engine::ask_for_cards(|engine| cards(engine)) {
            return cards.unwrap_or_default();
        }
        // The engine is at work, and may have just asked for them.
        thread::sleep(Duration::from_millis(50));
    }
}

fn note_cards(cards: &[Card]) {
    if cards.is_empty() {
        line("no graphics card found").write();
    }
    for card in cards {
        line("graphics card found")
            .device("name", &card.name)
            .word("built_in", if card.built_in { "yes" } else { "no" })
            .write();
    }
}

/// Two cards of the same model get a number, since they are chosen by name.
fn told_apart(mut cards: Vec<Card>) -> Vec<Card> {
    for at in 1..cards.len() {
        let same = cards[..at]
            .iter()
            .filter(|card| card.model == cards[at].model)
            .count();
        if same > 0 {
            cards[at].name = format!("{} ({})", cards[at].model, same + 1);
        }
    }
    cards
}

/// One with its own memory comes first. Built-in graphics can be slower than
/// the processor, so they are used only when they are chosen. The same goes
/// when the chosen card is no longer there.
fn choose<'a>(cards: &'a [Card], choice: Option<&str>) -> Option<&'a Card> {
    if choice == Some("") {
        return None;
    }
    cards
        .iter()
        .find(|card| Some(card.name.as_str()) == choice)
        .or_else(|| cards.iter().find(|card| !card.built_in))
}

fn read_choice(folder: &Path) -> Option<String> {
    fs::read_to_string(folder.join(CHOICE)).ok()
}

/// The engine could not use the card, and works on the processor from now on.
pub fn give_up(error: &str) {
    eprintln!("The graphics card is not used until the next start: {error}");
    line("graphics card given up until the next start")
        .error(error)
        .write();
    FAILED.store(true, Ordering::Relaxed);
}

/// Notes that the card is used, until `ended`.
///
/// Nothing is struck out when this is only dropped. In the app itself, an error
/// of the driver can be a C++ exception: it goes through the Rust code, where
/// it drops every value on its way, and then ends the app.
#[must_use]
pub struct Use {
    folder: Option<PathBuf>,
    before: u32,
    /// What is left of the count when the use has ended.
    after: u32,
}

/// A phrase. One that goes well shows that the card works.
pub fn begin_phrase() -> Use {
    begin(FOLDER.get().cloned(), false)
}

/// Loading a model. It says nothing about the phrases to come: if they end the
/// app each time, loading it at the next start must not reset the count.
pub fn begin_loading() -> Use {
    begin(FOLDER.get().cloned(), true)
}

fn begin(folder: Option<PathBuf>, keeps_count: bool) -> Use {
    let before = folder.as_deref().map_or(0, unfinished);
    if let Some(folder) = &folder {
        note(folder, before + 1);
        *lock(&IN_USE) = Some(before);
    }
    Use {
        folder,
        before,
        after: if keeps_count { before } else { 0 },
    }
}

impl Use {
    /// The card has done its work, or has returned an error.
    pub fn ended(self) {
        self.leave(self.after);
    }

    /// It was cut short, or failed for another reason than the card.
    pub fn says_nothing(self) {
        self.leave(self.before);
    }

    fn leave(&self, count: u32) {
        if let Some(folder) = &self.folder {
            *lock(&IN_USE) = None;
            note(folder, count);
        }
    }

    /// The engine died of it: it stays in the count. Tells whether the card
    /// gets another chance before the app is started again.
    pub fn crashed(self, error: &str) -> bool {
        line("speech engine ended while it used the graphics card")
            .error(error)
            .write();
        *lock(&IN_USE) = None;
        if let Some(folder) = &self.folder {
            card_programs::forget(folder);
        }
        if self.folder.is_some() && self.before + 1 >= MOST_UNFINISHED {
            *lock(&STOPPED) = Some(true);
            return false;
        }
        if CRASHES.fetch_add(1, Ordering::Relaxed) + 1 >= MOST_CRASHES {
            FAILED.store(true, Ordering::Relaxed);
            return false;
        }
        true
    }

    /// The engine ended while it did something ahead, beside this use. The
    /// card is not to blame for what nobody has asked for, and that is not done
    /// again: see `card_programs::leave`.
    pub fn died_ahead(self, error: &str) {
        line("speech engine ended while it prepared the graphics card")
            .error(error)
            .write();
        self.says_nothing();
    }

    /// The card has failed at what works without it. Tells whether it gets
    /// another chance before the app is started again.
    pub fn failed(self, failure: Failure) -> bool {
        match failure {
            Failure::Died(error) => self.crashed(&error),
            Failure::DiedAhead(error) => {
                self.died_ahead(&error);
                true
            }
            failure => {
                self.ended();
                give_up(&failure.into_text());
                false
            }
        }
    }

    /// Where to load the model then.
    fn place_after(self, failure: Failure) -> Place {
        if self.failed(failure) {
            Place::Later
        } else {
            Place::Processor
        }
    }
}

fn note(folder: &Path, count: u32) {
    let file = folder.join(UNFINISHED);
    let _ = if count == 0 {
        fs::remove_file(file)
    } else {
        fs::write(file, count.to_string())
    };
}

fn unfinished(folder: &Path) -> u32 {
    fs::read_to_string(folder.join(UNFINISHED))
        .ok()
        .and_then(|count| count.trim().parse().ok())
        .unwrap_or(0)
}

fn is_stopped() -> bool {
    *lock(&STOPPED).get_or_insert_with(|| {
        let stopped = FOLDER
            .get()
            .is_some_and(|folder| unfinished(folder) >= MOST_UNFINISHED);
        if stopped {
            line("graphics cards left alone, after two bad ends").write();
        }
        stopped
    })
}

/// The graphics cards of this computer, and the one to use.
#[tauri::command(async)]
pub fn graphics_cards() -> CardsStatus {
    let cards = cards_to_choose_from();
    let choice = FOLDER.get().and_then(|folder| read_choice(folder));
    let chosen = choose(&cards, choice.as_deref());
    let problem = if is_stopped() {
        let retried = FOLDER.get().is_some_and(|folder| unfinished(folder) == 0);
        Some(if retried {
            Problem::Restart
        } else {
            Problem::Stopped
        })
    } else if chosen.is_none() {
        None
    } else if FAILED.load(Ordering::Relaxed) {
        Some(Problem::Failed)
    } else {
        NO_ROOM.load(Ordering::Relaxed).then_some(Problem::NoRoom)
    };
    CardsStatus {
        names: cards.iter().map(|card| card.name.clone()).collect(),
        chosen: chosen.map(|card| card.name.clone()),
        problem,
    }
}

/// Uses this card, or the processor without a name. Answers once the model has
/// been loaded there, which takes a card up to 15 s the first time.
#[tauri::command(async)]
pub fn choose_graphics_card(
    app: tauri::AppHandle,
    name: Option<String>,
    model_path: Option<String>,
) -> Result<CardsStatus, String> {
    let folder = FOLDER.get().ok_or("The app has not started yet.")?;
    fs::create_dir_all(folder)
        .and_then(|()| fs::write(folder.join(CHOICE), name.unwrap_or_default()))
        .map_err(|e| e.to_string())?;
    // Only once nothing runs on the card used so far: if that fails now, it
    // says nothing about this one.
    local_engine::unload(give_another_chance);
    // No model installed is no error: there is nothing to load yet.
    if let Ok(path) = local_engine::resolve_model(&app, model_path) {
        local_engine::load_now(&path)?;
    }
    Ok(graphics_cards())
}

fn give_another_chance() {
    FAILED.store(false, Ordering::Relaxed);
    NO_ROOM.store(false, Ordering::Relaxed);
    CRASHES.store(0, Ordering::Relaxed);
}

/// Tries the graphics cards again: with the next recording, or once the app
/// has been restarted where the engine is part of it. That one asks the driver
/// for its cards only the first time.
#[tauri::command(async)]
pub fn retry_graphics_cards() -> CardsStatus {
    if let Some(folder) = FOLDER.get() {
        note(folder, 0);
    }
    if speech_supervisor::is_apart() {
        local_engine::unload(|| {
            give_another_chance();
            *lock(&STOPPED) = Some(false);
            *lock(&CARDS) = None;
        });
    }
    graphics_cards()
}

/// Whether the engine in this process may look for graphics cards. It asks
/// for them once, when its first model is loaded.
static MAY_LOOK: AtomicBool = AtomicBool::new(false);

pub fn let_engine_look(may: bool) {
    MAY_LOOK.store(may, Ordering::Relaxed);
}

pub fn engine_cards() -> Vec<Card> {
    engine::cards()
}

pub fn engine_free_bytes(card: i32) -> u64 {
    engine::free_bytes(card)
}

pub use engine::{give_programs, size_of_programs, take_programs};

#[cfg(not(all(feature = "vulkan", target_os = "windows")))]
mod engine {
    pub fn cards() -> Vec<super::Card> {
        vec![]
    }

    pub fn free_bytes(_: i32) -> u64 {
        0
    }

    pub fn give_programs(_: &[u8]) {}

    pub fn size_of_programs(_: i32) -> usize {
        0
    }

    pub fn take_programs(_: i32) -> Vec<u8> {
        vec![]
    }
}

#[cfg(all(feature = "vulkan", target_os = "windows"))]
mod engine {
    use super::Card;
    use std::{
        ffi::{c_char, c_void, CStr},
        ptr,
    };
    use whisper_rs::whisper_rs_sys as sys;
    use windows_sys::Win32::Foundation::HMODULE;
    use windows_sys::Win32::System::LibraryLoader::{
        GetModuleHandleW, GetProcAddress, LoadLibraryExW, LOAD_LIBRARY_SEARCH_SYSTEM32,
    };

    /// The devices whisper.cpp counts as graphics cards, in its order.
    fn devices() -> impl Iterator<Item = (sys::ggml_backend_dev_t, bool)> {
        // SAFETY: the devices live as long as the app, and each place is below
        // the count.
        (0..unsafe { sys::ggml_backend_dev_count() }).filter_map(|place| unsafe {
            let device = sys::ggml_backend_dev_get(place);
            match sys::ggml_backend_dev_type(device) {
                sys::ggml_backend_dev_type_GGML_BACKEND_DEVICE_TYPE_GPU => Some((device, false)),
                sys::ggml_backend_dev_type_GGML_BACKEND_DEVICE_TYPE_IGPU => Some((device, true)),
                _ => None,
            }
        })
    }

    pub fn cards() -> Vec<Card> {
        devices()
            .zip(0..)
            .map(|((device, built_in), index)| {
                // SAFETY: the engine gives a text that ends with a zero.
                let model = unsafe { CStr::from_ptr(sys::ggml_backend_dev_description(device)) }
                    .to_string_lossy()
                    .into_owned();
                Card {
                    index,
                    name: model.clone(),
                    model,
                    built_in,
                }
            })
            .collect()
    }

    pub fn free_bytes(index: i32) -> u64 {
        let (mut free, mut total) = (0, 0);
        if let Some((device, _)) = devices().nth(index as usize) {
            // SAFETY: both numbers outlive the call.
            unsafe { sys::ggml_backend_dev_memory(device, &mut free, &mut total) };
        }
        free as u64
    }

    /// For the cards that start after this: see `card_programs.rs`.
    pub fn give_programs(programs: &[u8]) {
        // SAFETY: the engine copies as many bytes as there are.
        unsafe {
            sys::ggml_backend_vk_set_pipeline_cache(programs.as_ptr().cast(), programs.len())
        };
    }

    pub fn size_of_programs(card: i32) -> usize {
        // SAFETY: without a place to write to, it only tells the size.
        unsafe { sys::ggml_backend_vk_get_pipeline_cache(card as usize, ptr::null_mut(), 0) }
    }

    /// What the driver has made for this card, or nothing if it has not been
    /// used here.
    pub fn take_programs(card: i32) -> Vec<u8> {
        let mut programs = vec![0; size_of_programs(card)];
        // SAFETY: it writes no more bytes than there is room for.
        let written = unsafe {
            sys::ggml_backend_vk_get_pipeline_cache(
                card as usize,
                programs.as_mut_ptr().cast(),
                programs.len(),
            )
        };
        programs.truncate(written);
        programs
    }

    // The app would not even start on a computer without the library of a
    // Vulkan driver. So it is linked to be loaded on first use (see build.rs),
    // and that use goes through the hooks below. The engine asks for Vulkan
    // whether a card is used or not, and one function is all it asks the
    // library for. Without a driver, or when it is to be left alone, the hooks
    // give it their own, which answers that Vulkan is too old. The engine then
    // does without.

    const BEFORE_LOADING: u32 = 1;
    const FAILED_TO_FIND: u32 = 4;

    type Hook = unsafe extern "system" fn(u32, *const c_void) -> *const c_void;

    #[no_mangle]
    #[allow(non_upper_case_globals)]
    pub static __pfnDliNotifyHook2: Hook = before;

    #[no_mangle]
    #[allow(non_upper_case_globals)]
    pub static __pfnDliFailureHook2: Hook = without_driver;

    unsafe extern "system" fn before(event: u32, _: *const c_void) -> *const c_void {
        match event {
            BEFORE_LOADING => driver().cast(),
            _ => ptr::null(),
        }
    }

    /// The driver's library, from the system folder only. Otherwise the app
    /// itself, never nothing: Windows would then search other folders, where
    /// anyone may have put a library of that name. The function is not found in
    /// the app, which calls the other hook.
    unsafe fn driver() -> HMODULE {
        if super::MAY_LOOK.load(std::sync::atomic::Ordering::Relaxed) {
            let name: Vec<u16> = "vulkan-1.dll\0".encode_utf16().collect();
            let library =
                LoadLibraryExW(name.as_ptr(), ptr::null_mut(), LOAD_LIBRARY_SEARCH_SYSTEM32);
            // The first drivers do not have this function. The engine calls it
            // without a check, and needs a newer version of Vulkan anyway.
            if !library.is_null()
                && GetProcAddress(library, c"vkEnumerateInstanceVersion".as_ptr().cast()).is_some()
            {
                return library;
            }
        }
        GetModuleHandleW(ptr::null())
    }

    unsafe extern "system" fn without_driver(event: u32, _: *const c_void) -> *const c_void {
        match event {
            FAILED_TO_FIND => get_instance_proc_addr as *const c_void,
            _ => ptr::null(),
        }
    }

    unsafe extern "system" fn get_instance_proc_addr(
        _: *const c_void,
        name: *const c_char,
    ) -> *const c_void {
        if !name.is_null() && CStr::from_ptr(name) == c"vkEnumerateInstanceVersion" {
            return enumerate_instance_version as *const c_void;
        }
        ptr::null()
    }

    /// Vulkan 1.0; the engine needs 1.2.
    unsafe extern "system" fn enumerate_instance_version(version: *mut u32) -> i32 {
        *version = 1 << 22;
        0
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    fn phrase(folder: &Path) -> Use {
        begin(Some(folder.into()), false)
    }

    fn loading(folder: &Path) -> Use {
        begin(Some(folder.into()), true)
    }

    /// The app ends during this use: at once, or by an exception that drops
    /// every value first.
    fn ends_the_app(used: Use) {
        drop(used);
    }

    #[test]
    fn uses_that_end_the_app_are_counted_until_a_phrase_goes_well() {
        let folder = tempfile::tempdir().unwrap();
        let folder = folder.path();
        ends_the_app(phrase(folder));
        assert_eq!(unfinished(folder), 1);
        phrase(folder).ended();
        assert_eq!(unfinished(folder), 0);
        ends_the_app(loading(folder));
        ends_the_app(loading(folder));
        assert_eq!(unfinished(folder), MOST_UNFINISHED);
    }

    #[test]
    fn a_model_that_loads_does_not_excuse_phrases_that_end_the_app() {
        let folder = tempfile::tempdir().unwrap();
        let folder = folder.path();
        for _ in 0..2 {
            loading(folder).ended();
            ends_the_app(phrase(folder));
        }
        assert_eq!(unfinished(folder), MOST_UNFINISHED);
    }

    #[test]
    fn an_engine_that_dies_of_the_card_counts_and_one_that_is_cut_short_does_not() {
        let folder = tempfile::tempdir().unwrap();
        let folder = folder.path();
        assert!(phrase(folder).crashed("a test"), "it gets another chance");
        assert_eq!(unfinished(folder), 1);
        phrase(folder).says_nothing();
        assert_eq!(unfinished(folder), 1, "neither good nor bad");
        phrase(folder).ended();
        assert_eq!(unfinished(folder), 0);
    }

    #[test]
    fn an_engine_that_ends_over_what_nobody_asked_for_says_nothing_about_the_card() {
        let folder = tempfile::tempdir().unwrap();
        let folder = folder.path();
        let file = card_programs::tests::begun_for(folder, 7);
        let kept = fs::read(&file).unwrap();
        // More often than the card may fail.
        for _ in 0..=MOST_CRASHES {
            let ended = Failure::DiedAhead("a test".into());
            assert!(phrase(folder).failed(ended), "the card is still used");
            assert_eq!(unfinished(folder), 0);
        }
        assert_eq!(fs::read(&file).unwrap(), kept, "its programs are too");
    }

    /// A driver that ends the engine at the first question.
    pub(crate) struct Dies;

    impl SpeechEngine for Dies {
        fn sees_cards(&self) -> bool {
            true
        }
        fn is_alive(&mut self) -> bool {
            false
        }
        fn cards(&mut self) -> Result<Vec<Card>, Failure> {
            Err(Failure::Died("a test".into()))
        }
        fn free_bytes(&mut self, _: i32) -> Result<u64, Failure> {
            Err(Failure::Died("a test".into()))
        }
        fn load(&mut self, _: &Path, _: Option<i32>) -> Result<(), Failure> {
            unreachable!("it is gone")
        }
        fn transcribe(
            &mut self,
            _: &[f32],
            _: &local_engine::Heard,
            _: crate::speech_worker::Stop<'_>,
        ) -> Result<crate::WhisperResult, Failure> {
            unreachable!("it is gone")
        }
    }

    #[test]
    fn a_driver_that_dies_when_asked_gets_another_chance_too() {
        assert!(matches!(place_for(1, &mut Dies), Place::Later));
    }

    fn card(index: i32, name: &str, built_in: bool) -> Card {
        Card {
            index,
            model: name.into(),
            name: name.into(),
            built_in,
        }
    }

    #[test]
    fn two_cards_of_the_same_model_can_both_be_chosen() {
        let cards = told_apart(vec![
            card(0, "RTX", false),
            card(1, "Radeon", true),
            card(2, "RTX", false),
            card(3, "RTX", false),
        ]);
        let names: Vec<_> = cards.iter().map(|card| card.name.as_str()).collect();
        assert_eq!(names, ["RTX", "Radeon", "RTX (2)", "RTX (3)"]);
        assert_eq!(choose(&cards, Some("RTX (2)")).unwrap().index, 2);
    }

    #[test]
    fn built_in_graphics_are_used_only_when_chosen() {
        let both = [card(0, "Radeon", true), card(1, "RTX", false)];
        let name = |choice| choose(&both, choice).map(|card| card.name.as_str());
        assert_eq!(name(None), Some("RTX"));
        assert_eq!(name(Some("Radeon")), Some("Radeon"));
        assert_eq!(name(Some("")), None, "the processor");
        assert_eq!(name(Some("a card that was taken out")), Some("RTX"));
        assert_eq!(choose(&both[..1], None), None);
    }
}
