//! Starts the process of the speech engine, asks it, and sees to it that no
//! failure of it is more than a failed question: see `speech_worker.rs`.
use super::{
    card_programs::{self, KEPT_IN},
    diagnostics::line,
    graphics_card::{self, Card},
    local_engine::{self, Heard, Here},
    model_now,
    speech_worker::{
        frame, read_frame, Answer, Failure, Question, SpeechEngine, Stop, ARGUMENT, NOISE,
        WITH_CARDS,
    },
    WhisperResult,
};
use std::{
    io::{Read, Write},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{
        mpsc::{self, RecvTimeoutError},
        Arc, Mutex, MutexGuard, PoisonError,
    },
    thread,
    time::{Duration, Instant},
};

/// How long the process may take to say that it is there. A virus scanner can
/// look at the program first.
const START: Duration = Duration::from_secs(20);
/// Asking a driver for its cards starts it.
const ASK_DRIVER: Duration = Duration::from_secs(60);
/// A driver prepares its programs with the first work on a model, which took
/// up to 33 s on a computer that is not slow (see `card_programs.rs`).
const LOAD: Duration = Duration::from_secs(180);
/// How often to look whether the result is still wanted.
const LOOK: Duration = Duration::from_millis(5);
/// The engine looks for a stop between its steps. One step of a large model
/// on a slow processor takes seconds: starting again is quicker then. On a
/// card it is the other way round.
fn stops_within(on_card: bool) -> Duration {
    Duration::from_millis(if on_card { 5_000 } else { 800 })
}
/// How long it may take to end once it is no longer needed.
const ENDS_WITHIN: Duration = Duration::from_secs(2);
/// Reading what a process has said before it ended takes no time.
const LAST_WORDS: Duration = Duration::from_millis(200);

/// How long the engine may take for this much sound. Many times what it needs:
/// it is only to tell a long wait from an endless one.
pub fn time_for(samples: usize, on_card: bool) -> Duration {
    let sound = Duration::from_secs_f64(samples as f64 / 16_000.0);
    if on_card {
        Duration::from_secs(30) + sound * 2
    } else {
        Duration::from_secs(300) + sound * 10
    }
}

/// The speech engine: in a process of its own on Windows, where a driver can
/// end it, and in this one elsewhere. If that process cannot start, it works
/// here, for the processor.
pub fn open(may_see_cards: bool) -> Box<dyn SpeechEngine> {
    let Some(mut program) = program() else {
        return Box::new(Here::new(may_see_cards));
    };
    program.arg(ARGUMENT);
    let programs = graphics_card::programs_file().filter(|_| may_see_cards);
    if may_see_cards {
        program.arg(WITH_CARDS);
        if let Some(file) = &programs {
            program.env(KEPT_IN, file);
        }
    }
    match Worker::start(program, may_see_cards, programs) {
        Ok(worker) => Box::new(worker),
        Err(error) => {
            line("speech engine works in the app, its process did not start")
                .error(&error)
                .write();
            Box::new(Here::new(false))
        }
    }
}

/// Whether the engine has a process of its own.
pub fn is_apart() -> bool {
    program().is_some()
}

#[cfg(not(test))]
fn program() -> Option<Command> {
    cfg!(windows)
        .then(std::env::current_exe)?
        .ok()
        .map(Command::new)
}

/// A test is no Sonolect: the engine works in it, unless this names one.
#[cfg(test)]
fn program() -> Option<Command> {
    std::env::var_os("SONOLECT_SPEECH_PROGRAM").map(Command::new)
}

/// What the thread that reads the answers has found.
type Found = Result<(u32, Answer), String>;

/// What is known of the process, by whoever asks it and by the thread that
/// reads its answers. That one is the first to see that it ended, and the only
/// one when nobody was asking.
#[derive(Default)]
struct Life {
    /// The size of the model in its memory. Nothing once it is known that the
    /// process has ended, or is to end.
    model: Option<u64>,
    /// It does something ahead that nobody has asked for.
    ahead: bool,
    /// Where it keeps what the driver of the card has made.
    programs: Option<PathBuf>,
    /// The process is no more. That can be known before `load` has heard of
    /// the model it still loaded.
    ended: bool,
}

impl Life {
    /// The model is in the memory of the process, unless that has just ended.
    fn has_loaded(&mut self, model: u64) {
        self.model = Some(model);
        if self.ended {
            self.is_over();
        }
    }

    /// The process has ended, and not because the app was done with it. No
    /// model is in memory any more. What was done ahead is not tried again.
    fn is_over(&mut self) {
        self.ended = true;
        let Some(model) = self.model.take() else {
            return;
        };
        if let Some(file) = self.programs.as_ref().filter(|_| self.ahead) {
            card_programs::leave(file, model);
        }
        model_now::none();
    }
}

fn lock(life: &Mutex<Life>) -> MutexGuard<'_, Life> {
    life.lock().unwrap_or_else(PoisonError::into_inner)
}

struct Worker {
    process: Child,
    /// To the thread that writes, so that a process that no longer reads
    /// blocks nobody. Closing it closes the pipe.
    questions: Option<mpsc::Sender<Vec<u8>>>,
    answers: mpsc::Receiver<Found>,
    asked: u32,
    sees_cards: bool,
    on_card: bool,
    /// Its model has not heard anything yet.
    fresh: bool,
    alive: bool,
    life: Arc<Mutex<Life>>,
}

impl Worker {
    fn start(
        mut program: Command,
        sees_cards: bool,
        programs: Option<PathBuf>,
    ) -> Result<Self, String> {
        program.stdin(Stdio::piped()).stdout(Stdio::piped());
        #[cfg(windows)]
        std::os::windows::process::CommandExt::creation_flags(
            &mut program,
            windows_sys::Win32::System::Threading::CREATE_NO_WINDOW,
        );
        let mut process = program.spawn().map_err(|e| e.to_string())?;
        ends_with_app(&process);
        #[cfg(test)]
        tests::STARTED.store(process.id(), std::sync::atomic::Ordering::SeqCst);
        let (mut stdin, stdout) = (process.stdin.take(), process.stdout.take());
        let (questions, to_write) = mpsc::channel::<Vec<u8>>();
        thread::spawn(move || {
            for bytes in to_write {
                // The other thread notices that the process is gone.
                if stdin
                    .as_mut()
                    .is_none_or(|pipe| pipe.write_all(&bytes).is_err())
                {
                    break;
                }
            }
        });
        let (found, answers) = mpsc::channel();
        let life = Arc::new(Mutex::new(Life {
            programs,
            ..Default::default()
        }));
        let its_life = Arc::clone(&life);
        thread::spawn(move || {
            if let Some(stdout) = stdout {
                read_answers(stdout, &found, &its_life);
            }
            // Before whoever waits for an answer hears of it, and loads the
            // model somewhere else.
            lock(&its_life).is_over();
            drop(found);
        });
        let mut worker = Self {
            process,
            questions: Some(questions),
            answers,
            asked: 0,
            sees_cards,
            on_card: false,
            fresh: false,
            alive: true,
            life,
        };
        match worker.wait_for(0, START, &|| false) {
            Ok(Answer::Ready) => Ok(worker),
            Ok(_) => Err(worker.senseless().into_text()),
            Err(failure) => Err(failure.into_text()),
        }
    }

    fn time_for(&self, samples: usize) -> Duration {
        let usual = time_for(samples, self.on_card);
        if self.fresh {
            usual.max(LOAD)
        } else {
            usual
        }
    }

    fn ask(
        &mut self,
        question: &Question,
        samples: &[f32],
        within: Duration,
        stop: Stop<'_>,
    ) -> Result<Answer, Failure> {
        if !self.alive {
            return Err(Failure::Died("The speech engine is not running.".into()));
        }
        self.asked += 1;
        let number = self.asked;
        self.send(number, question, samples)?;
        match self.wait_for(number, within, stop)? {
            Answer::Refused(error) => Err(Failure::Refused(error)),
            Answer::Stopped => Err(Failure::Stopped),
            answer => Ok(answer),
        }
    }

    fn send(&self, number: u32, question: &Question, samples: &[f32]) -> Result<(), Failure> {
        let bytes = frame(number, question, samples).map_err(|e| e.to_string())?;
        if let Some(questions) = &self.questions {
            // It fails when the process is gone, and so do the answers then.
            let _ = questions.send(bytes);
        }
        Ok(())
    }

    fn wait_for(
        &mut self,
        number: u32,
        within: Duration,
        stop: Stop<'_>,
    ) -> Result<Answer, Failure> {
        let mut until = Instant::now() + within;
        let mut stopping = false;
        loop {
            if !stopping && stop() {
                stopping = true;
                self.send(number, &Question::Stop, &[])?;
                until = until.min(Instant::now() + stops_within(self.on_card));
            }
            let left = until.saturating_duration_since(Instant::now());
            match self.answers.recv_timeout(left.min(LOOK)) {
                Ok(Ok((of, answer))) if of == number => return Ok(answer),
                Ok(Ok(_)) => return Err(self.senseless()),
                Ok(Err(error)) => return Err(self.died(&error)),
                Err(RecvTimeoutError::Disconnected) => return Err(self.died("it ended")),
                Err(RecvTimeoutError::Timeout) if left.is_zero() => {
                    if stopping {
                        // Nobody waits for that result: no failure of the
                        // engine, nor of what it did ahead.
                        lock(&self.life).ahead = false;
                    }
                    let failure = self.died("it did not answer in time");
                    return Err(if stopping { Failure::Stopped } else { failure });
                }
                Err(RecvTimeoutError::Timeout) => {}
            }
        }
    }

    fn senseless(&mut self) -> Failure {
        self.died("its answer made no sense")
    }

    /// Ends the process, should it not have done so by itself.
    fn died(&mut self, how: &str) -> Failure {
        self.alive = false;
        self.questions = None;
        let _ = self.process.kill();
        let status = self
            .process
            .wait()
            .map_or_else(|error| error.to_string(), |status| status.to_string());
        let mut life = lock(&self.life);
        life.is_over();
        let error = format!("The speech engine stopped: {how} ({status}).");
        if life.ahead {
            Failure::DiedAhead(error)
        } else {
            Failure::Died(error)
        }
    }

    /// An answer to something else.
    fn unexpected<T>(&mut self, _: Answer) -> Result<T, Failure> {
        Err(self.senseless())
    }
}

fn read_answers(mut from: impl Read, found: &mpsc::Sender<Found>, life: &Mutex<Life>) {
    let mut noise = NOISE;
    loop {
        let answer = match read_frame(&mut from, noise) {
            Ok(Some(frame)) => serde_json::from_slice(&frame.text)
                .map(|answer| (frame.number, answer))
                .map_err(|_| "its answer made no sense".to_owned()),
            Ok(None) => return,
            Err(error) if error.kind() == std::io::ErrorKind::InvalidData => {
                Err("its answer made no sense".to_owned())
            }
            Err(_) => return,
        };
        noise = 0;
        if let Ok((0, Answer::Ahead(going))) = answer {
            lock(life).ahead = going;
            continue;
        }
        let last = answer.is_err();
        if found.send(answer).is_err() || last {
            return;
        }
    }
}

impl Failure {
    pub fn into_text(self) -> String {
        match self {
            Self::Refused(error) | Self::Died(error) | Self::DiedAhead(error) => error,
            Self::Stopped => super::streaming::INTERRUPTED.to_owned(),
        }
    }
}

impl SpeechEngine for Worker {
    fn sees_cards(&self) -> bool {
        self.sees_cards
    }

    fn is_alive(&mut self) -> bool {
        self.alive && matches!(self.process.try_wait(), Ok(None))
    }

    fn cards(&mut self) -> Result<Vec<Card>, Failure> {
        match self.ask(&Question::Cards, &[], ASK_DRIVER, &|| false)? {
            Answer::Cards(cards) => Ok(cards),
            other => self.unexpected(other),
        }
    }

    fn free_bytes(&mut self, card: i32) -> Result<u64, Failure> {
        match self.ask(&Question::FreeBytes(card), &[], ASK_DRIVER, &|| false)? {
            Answer::FreeBytes(bytes) => Ok(bytes),
            other => self.unexpected(other),
        }
    }

    fn load(&mut self, model: &Path, card: Option<i32>) -> Result<(), Failure> {
        let question = Question::Load {
            model: model.to_owned(),
            card,
        };
        lock(&self.life).model = None;
        match self.ask(&question, &[], LOAD, &|| false)? {
            Answer::Loaded => {
                self.on_card = card.is_some();
                self.fresh = true;
                lock(&self.life).has_loaded(local_engine::size_of(model));
                Ok(())
            }
            other => self.unexpected(other),
        }
    }

    fn transcribe(
        &mut self,
        samples: &[f32],
        heard: &Heard,
        stop: Stop<'_>,
    ) -> Result<WhisperResult, Failure> {
        let within = self.time_for(samples.len());
        match self.ask(&Question::Transcribe(heard.clone()), samples, within, stop)? {
            Answer::Heard(result) => {
                self.fresh = false;
                Ok(result)
            }
            other => self.unexpected(other),
        }
    }
}

/// The memory of the model is free once this is done.
impl Drop for Worker {
    fn drop(&mut self) {
        if !self.alive {
            return;
        }
        let ended = !self.is_alive();
        if ended {
            // What it said last comes first.
            while self.answers.recv_timeout(LAST_WORDS).is_ok() {}
        }
        let mut life = lock(&self.life);
        if ended {
            life.is_over();
        }
        // The other thread sees it end from now on, as it is meant to.
        life.model = None;
        drop(life);
        // The process ends when the pipe closes.
        self.questions = None;
        let until = Instant::now() + ENDS_WITHIN;
        while matches!(self.process.try_wait(), Ok(None)) && Instant::now() < until {
            thread::sleep(LOOK);
        }
        let _ = self.process.kill();
        let _ = self.process.wait();
    }
}

/// Windows ends the process when this app is gone, however it ended: the job
/// lives as long as its only handle, which is ours. The pipe closes then too,
/// which is all there is elsewhere.
#[cfg(windows)]
fn ends_with_app(process: &Child) {
    use std::{os::windows::io::AsRawHandle, ptr, sync::OnceLock};
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation,
        SetInformationJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
        JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };
    static JOB: OnceLock<usize> = OnceLock::new();
    // SAFETY: the limits outlive the call, which gets their exact size, and
    // both handles are open. The job's is never closed.
    unsafe {
        let job = *JOB.get_or_init(|| {
            let job = CreateJobObjectW(ptr::null(), ptr::null());
            let mut limits: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            SetInformationJobObject(
                job,
                JobObjectExtendedLimitInformation,
                ptr::from_ref(&limits).cast(),
                size_of_val(&limits) as u32,
            );
            job as usize
        });
        AssignProcessToJobObject(job as _, process.as_raw_handle());
    }
}

#[cfg(not(windows))]
fn ends_with_app(_: &Child) {}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::{
        model_now::{speech_model_now, State},
        speech_worker::{tests::Fake, work},
    };
    use std::{env, fs, io, sync::atomic::AtomicU32};

    /// The process that was started last.
    pub static STARTED: AtomicU32 = AtomicU32::new(0);

    const PLAY: &str = "SONOLECT_TEST_WORKER";
    const SOON: Duration = Duration::from_millis(400);

    /// This test program in the part of a worker that behaves like `part`. It
    /// prints a few lines before the first frame, which are skipped.
    fn worker(part: &str) -> Result<Worker, String> {
        worker_that_keeps(part, None)
    }

    fn worker_that_keeps(part: &str, programs: Option<PathBuf>) -> Result<Worker, String> {
        let mut program = Command::new(env::current_exe().unwrap());
        program
            .args(["--exact", "speech_supervisor::tests::plays_a_worker"])
            .args(["--ignored", "--nocapture"])
            .env(PLAY, part)
            .stderr(Stdio::null());
        Worker::start(program, true, programs)
    }

    #[test]
    #[ignore = "started by the other tests"]
    fn plays_a_worker() {
        let Ok(part) = env::var(PLAY) else {
            return;
        };
        let mut out = io::stdout();
        let mut say = |number, answer: &Answer| {
            out.write_all(&frame(number, answer, &[]).unwrap()).unwrap();
            out.flush().unwrap();
        };
        if part == "good" {
            let _ = work(io::stdin(), out, &mut Fake, || {});
            std::process::exit(0);
        }
        if part != "ends at once" {
            say(0, &Answer::Ready);
            let _ = read_frame(&mut io::stdin(), 0);
        }
        if part.starts_with("loads") {
            say(1, &Answer::Loaded);
            say(0, &Answer::Ahead(part != "loads and dies"));
            if part == "loads, looks ahead and dies when asked" {
                let _ = read_frame(&mut io::stdin(), 0);
            }
            if part == "loads, looks ahead and dies later" {
                say(0, &Answer::Ahead(false));
                let _ = read_frame(&mut io::stdin(), 0);
            }
        }
        match part.as_str() {
            "hangs" => thread::sleep(Duration::from_secs(60)),
            "talks nonsense" => {
                println!("terminate called after throwing an instance of 'vk::DeviceLostError'");
                thread::sleep(Duration::from_secs(60));
            }
            "answers something else" => say(1, &Answer::FreeBytes(1)),
            "answers another question" => say(9, &Answer::Loaded),
            _ => {}
        }
        std::process::exit(3);
    }

    fn transcribe(worker: &mut Worker, seconds: usize) -> Result<String, Failure> {
        worker
            .transcribe(&vec![0.1; seconds * 16_000], &Heard::default(), &|| false)
            .map(|result| result.text)
    }

    #[test]
    fn a_worker_answers_and_ends_when_it_is_no_longer_needed() {
        let mut worker = worker("good").unwrap();
        assert!(worker.is_alive());
        assert_eq!(worker.free_bytes(4), Ok(40));
        assert_eq!(transcribe(&mut worker, 25), Ok("400000".into()));
        let refused = worker.load(Path::new("model.bin"), Some(1));
        assert_eq!(refused, Err(Failure::Refused("no such card".into())));
        assert_eq!(worker.load(Path::new("model.bin"), None), Ok(()));
        // On a card, the driver makes its programs with the first work.
        worker.on_card = true;
        assert_eq!(worker.time_for(16_000), LOAD);
        assert_eq!(transcribe(&mut worker, 1), Ok("16000".into()));
        assert!(worker.time_for(16_000) < LOAD);
        // It works until it is stopped, and is there for the next question.
        let endless = Heard {
            quiet: true,
            ..Default::default()
        };
        let asked = Instant::now();
        let stopped = worker.transcribe(&[0.1], &endless, &|| asked.elapsed() > SOON / 4);
        assert_eq!(stopped, Err(Failure::Stopped));
        assert_eq!(transcribe(&mut worker, 1), Ok("16000".into()));
        let ending = Instant::now();
        drop(worker);
        assert!(ending.elapsed() < ENDS_WITHIN, "it ended by itself");
    }

    #[test]
    fn whatever_becomes_of_a_worker_is_a_failure_and_no_more() {
        let ended = if cfg!(windows) {
            "exit code: 3"
        } else {
            "exit status: 3"
        };
        for (part, how) in [
            ("dies", ended),
            ("talks nonsense", "made no sense"),
            ("answers something else", "made no sense"),
            ("answers another question", "made no sense"),
        ] {
            let mut worker = worker(part).unwrap();
            let Err(Failure::Died(error)) = transcribe(&mut worker, 1) else {
                panic!("{part}");
            };
            assert!(error.contains(how), "{part}: {error}");
            assert!(!worker.is_alive());
            let Err(Failure::Died(_)) = transcribe(&mut worker, 1) else {
                panic!("{part}: the next question");
            };
        }
        assert!(worker("ends at once").is_err());
    }

    #[test]
    fn a_worker_that_hangs_is_ended_when_its_time_is_up() {
        let mut hangs = worker("hangs").unwrap();
        let asked = Instant::now();
        let Err(Failure::Died(error)) = hangs.ask(&Question::Cards, &[], SOON, &|| false) else {
            panic!("it hangs");
        };
        assert!(error.contains("in time"), "{error}");
        assert!(asked.elapsed() >= SOON && !hangs.is_alive());

        // One that nobody waits for any longer is no failure.
        let mut hangs = worker("hangs").unwrap();
        let asked = Instant::now();
        let stopped = hangs.ask(&Question::Cards, &[], LOAD, &|| true);
        assert!(matches!(stopped, Err(Failure::Stopped)));
        assert!(asked.elapsed() < LOAD / 10 && !hangs.is_alive());
    }

    #[test]
    fn a_worker_that_is_ended_from_outside_is_noticed_at_once() {
        let mut worker = worker("hangs").unwrap();
        worker.process.kill().unwrap();
        let asked = Instant::now();
        assert!(matches!(transcribe(&mut worker, 25), Err(Failure::Died(_))));
        assert!(asked.elapsed() < Duration::from_secs(5));
    }

    const MODEL: &str = "model.bin";
    /// Of a file that is not there.
    const ITS_SIZE: u64 = 0;

    fn with_model(part: &str, programs: Option<PathBuf>) -> Worker {
        let mut worker = worker_that_keeps(part, programs).unwrap();
        model_now::set(Path::new(MODEL), Some(State::OnCard));
        worker.load(Path::new(MODEL), Some(1)).unwrap();
        worker
    }

    #[test]
    fn what_was_done_ahead_is_to_blame_when_the_process_ends_meanwhile() {
        let _alone = model_now::tests::ALONE
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        let folder = tempfile::tempdir().unwrap();
        let kept = || Some(card_programs::tests::begun_for(folder.path(), ITS_SIZE));
        let still_made = || card_programs::tests::is_still_made(folder.path(), ITS_SIZE);

        let mut asked = with_model("loads, looks ahead and dies when asked", kept());
        let failure = transcribe(&mut asked, 1).unwrap_err();
        assert!(matches!(failure, Failure::DiedAhead(_)), "{failure:?}");
        assert!(!still_made(), "not again");

        // It was over: the question is to blame, and the rest is made again.
        fs::remove_file(folder.path().join(card_programs::FILE)).unwrap();
        let mut later = with_model("loads, looks ahead and dies later", kept());
        let failure = transcribe(&mut later, 1).unwrap_err();
        assert!(matches!(failure, Failure::Died(_)), "{failure:?}");
        assert!(still_made());

        // Nobody asks: the app learns of it all the same, or when it lets the
        // engine go.
        for waits in [true, false] {
            fs::remove_file(folder.path().join(card_programs::FILE)).unwrap();
            let mut at_rest = with_model("loads, looks ahead and dies at rest", kept());
            if waits {
                until(|| lock(&at_rest.life).model.is_none());
            } else {
                until(|| !at_rest.is_alive());
            }
            drop(at_rest);
            assert!(!still_made(), "waits: {waits}");
        }
        model_now::none();
    }

    #[test]
    fn a_process_that_ends_right_after_it_has_loaded_keeps_no_model() {
        let _alone = model_now::tests::ALONE
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        let folder = tempfile::tempdir().unwrap();
        model_now::set(Path::new(MODEL), Some(State::OnCard));
        let mut life = Life {
            ahead: true,
            programs: Some(card_programs::tests::begun_for(folder.path(), ITS_SIZE)),
            ..Default::default()
        };
        // The thread that reads sees the end before `load` has its answer.
        life.is_over();
        life.has_loaded(ITS_SIZE);
        assert_eq!(life.model, None);
        assert!(speech_model_now().is_none());
        assert!(!card_programs::tests::is_still_made(
            folder.path(),
            ITS_SIZE
        ));
    }

    fn until(done: impl FnMut() -> bool) {
        let mut done = done;
        let started = Instant::now();
        while !done() {
            assert!(started.elapsed() < Duration::from_secs(20), "it never came");
            thread::sleep(LOOK);
        }
    }

    #[test]
    fn no_model_is_said_to_be_in_memory_once_the_process_has_ended() {
        let _alone = model_now::tests::ALONE
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        // By itself, or from outside, and nobody was asking.
        let ended = with_model("loads and dies", None);
        until(|| speech_model_now().is_none());
        // What comes after it is not lost when the old one goes.
        model_now::set(Path::new(MODEL), Some(State::Loading));
        drop(ended);
        assert!(speech_model_now().is_some());

        // One that the app is done with says nothing: whoever ended it does.
        let mut worker = worker("good").unwrap();
        worker.load(Path::new(MODEL), None).unwrap();
        drop(worker);
        thread::sleep(SOON);
        assert!(speech_model_now().is_some());
        model_now::none();
    }

    #[test]
    fn a_long_recording_gets_a_long_time() {
        assert_eq!(time_for(16_000 * 10, true), Duration::from_secs(50));
        assert_eq!(time_for(16_000 * 60, false), Duration::from_secs(900));
    }

    /// Prints what the process costs. `SONOLECT_SPEECH_PROGRAM` names it.
    #[test]
    #[ignore = "needs a built program"]
    fn costs_of_a_process() {
        for cards in [false, true] {
            let mut starts = vec![];
            let mut ends = vec![];
            for _ in 0..8 {
                let started = Instant::now();
                let engine = open(cards);
                starts.push(started.elapsed().as_millis());
                let ending = Instant::now();
                drop(engine);
                ends.push(ending.elapsed().as_millis());
            }
            println!("START with cards {cards}: {starts:?} ms, END {ends:?} ms");
        }
        let mut good = worker("good").unwrap();
        for seconds in [0, 5, 25] {
            let mut times: Vec<_> = (0..40)
                .map(|_| {
                    let asked = Instant::now();
                    transcribe(&mut good, seconds).unwrap();
                    asked.elapsed().as_micros()
                })
                .collect();
            times.sort_unstable();
            println!(
                "PIPE {seconds} s: median {} us, worst {} us",
                times[20], times[39]
            );
        }
    }
}
