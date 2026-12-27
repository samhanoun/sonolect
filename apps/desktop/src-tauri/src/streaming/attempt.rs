//! A recording in the library that the user has transcribed again: how far it
//! is, and how it is stopped. It gives way to a dictation, which somebody
//! waits for, and changes nothing when it is stopped.

use super::*;

/// What the page is answered when the user has stopped it.
pub const STOPPED: &str = "This was stopped. The text stays as it was.";
const ALREADY: &str = "This recording is being transcribed already.";

/// Those that are going on, with what stops them.
static GOING_ON: Mutex<Vec<(String, Arc<AtomicBool>)>> = Mutex::new(Vec::new());

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
struct Progress {
    capture_id: String,
    /// 0 to 100.
    percent: u8,
    /// It waits until a dictation is over.
    waits: bool,
}

/// Follows an attempt second by second.
pub(super) struct Watch {
    stop: Arc<AtomicBool>,
    gives_way: fn() -> bool,
    total: u64,
    told: Option<(u8, bool)>,
    tell: Box<dyn FnMut(u8, bool) + Send>,
}

impl Watch {
    /// `samples` of the sound have been read. Waits while somebody dictates,
    /// and fails once the user has stopped the attempt.
    pub(super) fn at(&mut self, samples: u64) -> Result<(), String> {
        loop {
            if self.stop.load(Ordering::SeqCst) {
                return Err(STOPPED.into());
            }
            let waits = (self.gives_way)();
            // The end is said by the answer.
            let percent = (samples * 100 / self.total.max(1)).min(99) as u8;
            if self.told != Some((percent, waits)) {
                self.told = Some((percent, waits));
                (self.tell)(percent, waits);
            }
            if !waits {
                return Ok(());
            }
            thread::sleep(WAY_CHECK);
        }
    }

    pub(super) fn follow(
        mut self,
        samples: impl Iterator<Item = Result<i16, String>>,
    ) -> impl Iterator<Item = Result<i16, String>> {
        samples.zip(0u64..).map(move |(sample, index)| {
            if index % SAMPLE_RATE == 0 {
                self.at(index)?;
            }
            sample
        })
    }
}

/// Runs `work` as the attempt for `id`, on a thread of its own: the engine
/// asks the thread it is on whether to stop, or to wait for a dictation.
pub(super) fn run<T: Send>(
    app: &tauri::AppHandle,
    id: &str,
    total: u64,
    work: impl FnOnce(Watch) -> Result<T, String> + Send,
) -> Result<T, String> {
    let app = app.clone();
    let capture_id = id.to_owned();
    let tell = move |percent, waits| {
        let progress = Progress {
            capture_id: capture_id.clone(),
            percent,
            waits,
        };
        let _ = app.emit("capture-attempt", progress);
    };
    run_with(id, total, dictating, Box::new(tell), work)
}

fn run_with<T: Send>(
    id: &str,
    total: u64,
    gives_way: fn() -> bool,
    tell: Box<dyn FnMut(u8, bool) + Send>,
    work: impl FnOnce(Watch) -> Result<T, String> + Send,
) -> Result<T, String> {
    let stop = Arc::<AtomicBool>::default();
    {
        let mut going_on = GOING_ON.lock().map_err(|e| e.to_string())?;
        if going_on.iter().any(|(one, _)| one == id) {
            return Err(ALREADY.into());
        }
        going_on.push((id.to_owned(), Arc::clone(&stop)));
    }
    let watch = Watch {
        stop: Arc::clone(&stop),
        gives_way,
        total,
        told: None,
        tell,
    };
    let given_up = Arc::clone(&stop);
    let result = thread::scope(|scope| {
        scope
            .spawn(move || {
                crate::local_engine::stop_with(given_up);
                crate::local_engine::give_way_while(gives_way);
                work(watch)
            })
            .join()
    });
    if let Ok(mut going_on) = GOING_ON.lock() {
        going_on.retain(|(one, _)| one != id);
    }
    if stop.load(Ordering::SeqCst) {
        return Err(STOPPED.into());
    }
    result.map_err(|_| INTERRUPTED.to_string())?
}

/// Stops transcribing the recording again. Says whether it was going on.
#[tauri::command]
pub fn stop_attempt(id: String) -> bool {
    GOING_ON.lock().is_ok_and(|going_on| {
        let attempt = going_on.iter().find(|(one, _)| *one == id);
        if let Some((_, stop)) = attempt {
            stop.store(true, Ordering::SeqCst);
        }
        attempt.is_some()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const SECOND: usize = SAMPLE_RATE as usize;

    fn nobody() -> bool {
        false
    }

    fn sound(seconds: usize) -> impl Iterator<Item = Result<i16, String>> {
        std::iter::repeat_n(Ok(7), seconds * SECOND)
    }

    type Told = Arc<Mutex<Vec<(u8, bool)>>>;

    fn listener() -> (Told, Box<dyn FnMut(u8, bool) + Send>) {
        let told = Told::default();
        let hears = Arc::clone(&told);
        let tell = move |percent, waits| hears.lock().unwrap().push((percent, waits));
        (told, Box::new(tell))
    }

    #[test]
    fn it_says_how_far_it_is() {
        let (told, tell) = listener();
        let read = run_with("a-1", 4 * SAMPLE_RATE, nobody, tell, |watch| {
            Ok(watch.follow(sound(4)).filter(Result::is_ok).count())
        });
        assert_eq!(read, Ok(4 * SECOND));
        let percents = [(0, false), (25, false), (50, false), (75, false)];
        assert_eq!(*told.lock().unwrap(), percents);
        // It is over: there is nothing to stop.
        assert!(!stop_attempt("a-1".into()));
    }

    #[test]
    fn it_stops_when_the_user_says_so() {
        let (_, tell) = listener();
        let heard = Arc::new(Mutex::new(0));
        let hears = Arc::clone(&heard);
        let ended = run_with("b-1", 100 * SAMPLE_RATE, nobody, tell, move |watch| {
            for sample in watch.follow(sound(100)) {
                sample?;
                let mut heard = hears.lock().unwrap();
                *heard += 1;
                if *heard == 2 * SECOND {
                    assert!(stop_attempt("b-1".into()));
                }
            }
            Ok(())
        });
        assert_eq!(ended, Err(STOPPED.into()));
        assert_eq!(*heard.lock().unwrap(), 2 * SECOND);
    }

    #[test]
    fn a_recording_is_transcribed_once_at_a_time() {
        let (_, tell) = listener();
        let both = run_with("c-1", 1, nobody, tell, |_| {
            let (_, tell) = listener();
            Ok(run_with("c-1", 1, nobody, tell, |_| Ok(())))
        });
        assert_eq!(both, Ok(Err(ALREADY.into())));
    }

    #[test]
    fn a_dictation_goes_first() {
        static DICTATING: AtomicBool = AtomicBool::new(true);
        let told = Told::default();
        let hears = Arc::clone(&told);
        let tell = move |percent, waits| {
            hears.lock().unwrap().push((percent, waits));
            // It is over soon after.
            DICTATING.store(false, Ordering::SeqCst);
        };
        let gives_way = || DICTATING.load(Ordering::SeqCst);
        let read = run_with("d-1", SAMPLE_RATE, gives_way, Box::new(tell), |watch| {
            Ok(watch.follow(sound(1)).count())
        });
        assert_eq!(read, Ok(SECOND));
        assert_eq!(*told.lock().unwrap(), [(0, true), (0, false)]);
    }
}
