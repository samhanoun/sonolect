//! Which speech model is in memory right now, and what is being done with it:
//! for the page of the models, and for the bubble when a dictation waits.
use serde::Serialize;
use std::{
    path::Path,
    sync::{
        mpsc::{self, RecvTimeoutError},
        Mutex, OnceLock, PoisonError,
    },
    thread,
    time::Duration,
};
use tauri::{Emitter, Runtime};

/// Tells the page about every change.
const EVENT: &str = "speech-model-now";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum State {
    Loading,
    /// The driver of the graphics card makes its programs for the model. That
    /// takes long once, see `card_programs.rs`.
    Preparing,
    OnCard,
    OnProcessor,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelNow {
    path: String,
    state: State,
}

static NOW: Mutex<Option<ModelNow>> = Mutex::new(None);
type Tell = Box<dyn Fn(&Option<ModelNow>) + Send + Sync>;
static TELL: OnceLock<Tell> = OnceLock::new();

pub fn init<R: Runtime>(app: &tauri::AppHandle<R>) {
    let app = app.clone();
    let _ = TELL.set(Box::new(move |now| {
        let _ = app.emit(EVENT, now);
    }));
}

/// None is in memory without a state.
pub fn set(model: &Path, state: Option<State>) {
    let next = state.map(|state| ModelNow {
        path: model.to_string_lossy().into_owned(),
        state,
    });
    let mut now = NOW.lock().unwrap_or_else(PoisonError::into_inner);
    if *now == next {
        return;
    }
    *now = next;
    if let Some(tell) = TELL.get() {
        tell(&now);
    }
}

pub fn none() {
    set(Path::new(""), None);
}

/// A second on a card takes a tenth of one, once the driver is ready.
const USUAL: Duration = Duration::from_secs(2);

/// The first work on a card: when it takes longer than usual, the driver is
/// making its programs.
pub fn first_work<T>(model: &Path, work: impl FnOnce() -> T) -> T {
    first_work_within(USUAL, model, work)
}

fn first_work_within<T>(usual: Duration, model: &Path, work: impl FnOnce() -> T) -> T {
    let (done, waits) = mpsc::channel::<()>();
    let path = model.to_owned();
    let teller = thread::spawn(move || {
        if waits.recv_timeout(usual) == Err(RecvTimeoutError::Timeout) {
            set(&path, Some(State::Preparing));
        }
    });
    let result = work();
    drop(done);
    let _ = teller.join();
    result
}

#[tauri::command]
pub fn speech_model_now() -> Option<ModelNow> {
    NOW.lock().unwrap_or_else(PoisonError::into_inner).clone()
}

#[cfg(test)]
pub mod tests {
    use super::*;

    /// For a test that looks at what is in memory: there is one such place.
    pub static ALONE: Mutex<()> = Mutex::new(());

    fn state() -> Option<State> {
        speech_model_now().map(|now| now.state)
    }

    #[test]
    fn a_card_that_takes_long_is_said_to_be_prepared() {
        let _alone = ALONE.lock().unwrap_or_else(PoisonError::into_inner);
        let model = Path::new("a model");
        set(model, Some(State::Loading));
        let quick = first_work_within(Duration::from_secs(5), model, state);
        assert_eq!(quick, Some(State::Loading));
        let slow = first_work_within(Duration::ZERO, model, || {
            thread::sleep(Duration::from_millis(200));
            state()
        });
        assert_eq!(slow, Some(State::Preparing));
        set(model, Some(State::OnCard));
        assert_eq!(speech_model_now().unwrap().path, "a model");
        none();
        assert_eq!(state(), None);
    }
}
