//! The process the speech engine runs in, and what it is asked.
//!
//! A graphics driver that fails ends the process that uses it: an error of
//! Vulkan reaches us as a C++ exception. So the app starts itself a second
//! time with `ARGUMENT`, without a window, and that copy does nothing but
//! load models and transcribe. When it ends, no recording is lost, and its
//! memory is free. `speech_supervisor.rs` is the side of the app.
//!
//! The two talk over the standard input and output in frames: four fixed
//! bytes, a number that ties an answer to its question, two lengths, a JSON
//! text and the samples. Nothing is written to a file or sent anywhere.
//!
//! Windows only so far: elsewhere the engine stays in the app (see
//! `speech_supervisor::open`).
use super::{graphics_card::Card, local_engine::Heard, WhisperResult};
use serde::{Deserialize, Serialize};
use std::{
    io::{self, Read, Write},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU32, Ordering},
        mpsc::{self, RecvTimeoutError},
        Arc, Mutex, PoisonError,
    },
    thread,
    time::Duration,
};

/// Starts this program as the speech engine. Not a word for users.
pub const ARGUMENT: &str = "--speech-worker";
/// Follows it when the engine may look for graphics cards.
pub const WITH_CARDS: &str = "with-cards";

/// Why there is no result.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Failure {
    /// The engine could not do it. It is ready for the next question.
    Refused(String),
    /// It was asked to stop.
    Stopped,
    /// The engine is gone: it ended, took too long or made no sense.
    Died(String),
    /// The same, while it did ahead what nobody had asked for: see `Ahead`.
    /// That can have been the reason, so it says nothing about the question.
    DiedAhead(String),
}

impl From<String> for Failure {
    fn from(error: String) -> Self {
        Self::Refused(error)
    }
}

/// Asked while the engine works: whether the result is still wanted.
pub type Stop<'a> = &'a (dyn Fn() -> bool + Sync);

/// Tells the app that the engine does something ahead from now on, or no more.
/// If it ends meanwhile, the app knows what can have been the reason.
pub type Ahead = Arc<dyn Fn(bool) + Send + Sync>;

/// Says so for as long as it lives, on whatever thread.
pub struct GoingAhead(Ahead);

impl GoingAhead {
    pub fn begin(ahead: &Ahead) -> Self {
        ahead(true);
        Self(Arc::clone(ahead))
    }
}

impl Drop for GoingAhead {
    fn drop(&mut self) {
        (self.0)(false);
    }
}

/// The speech engine, in this process or in another one.
pub trait SpeechEngine: Send {
    /// Whether it may look for graphics cards.
    fn sees_cards(&self) -> bool;
    /// Whether it can still be asked something.
    fn is_alive(&mut self) -> bool;
    fn cards(&mut self) -> Result<Vec<Card>, Failure>;
    /// The free memory of the card with this index.
    fn free_bytes(&mut self, card: i32) -> Result<u64, Failure>;
    /// Loads a model on this card, or for the processor. The one before is
    /// freed first, so that both need not fit in memory.
    fn load(&mut self, model: &Path, card: Option<i32>) -> Result<(), Failure>;
    fn transcribe(
        &mut self,
        samples: &[f32],
        heard: &Heard,
        stop: Stop<'_>,
    ) -> Result<WhisperResult, Failure>;
    /// Nobody has asked for a while: the time for what nobody should wait for.
    /// Whether it is to be called again.
    fn rest(&mut self, _ahead: &Ahead) -> bool {
        false
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub enum Question {
    Cards,
    FreeBytes(i32),
    Load {
        model: PathBuf,
        card: Option<i32>,
    },
    Transcribe(Heard),
    /// The work with the number of this frame is no longer wanted. It has no
    /// answer of its own.
    Stop,
}

#[derive(Debug, Serialize, Deserialize)]
pub enum Answer {
    /// The first frame, with number 0.
    Ready,
    Cards(Vec<Card>),
    FreeBytes(u64),
    Loaded,
    Heard(WhisperResult),
    Stopped,
    Refused(String),
    /// No answer to a question: it has number 0, and can come between a
    /// question and its answer. See `Ahead`.
    Ahead(bool),
}

const MARK: [u8; 4] = *b"SNL1";
/// Longer ones are not ours.
const LONGEST_TEXT: u32 = 16 << 20;
const LONGEST_SOUND: u32 = 512 << 20;
/// What may come before the first frame: a library that was loaded into the
/// process can print something.
pub const NOISE: usize = 1 << 16;

#[derive(Debug, PartialEq)]
pub struct Frame {
    pub number: u32,
    pub text: Vec<u8>,
    pub sound: Vec<u8>,
}

/// A whole frame. The samples go as they are in memory: 25 s of them are
/// 1.6 MB.
pub fn frame(number: u32, message: &impl Serialize, samples: &[f32]) -> io::Result<Vec<u8>> {
    let text = serde_json::to_vec(message)?;
    let too_long = |_| io::Error::from(io::ErrorKind::InvalidInput);
    let text_length = u32::try_from(text.len()).map_err(too_long)?;
    let sound_length = u32::try_from(samples.len() * 4).map_err(too_long)?;
    let mut bytes = Vec::with_capacity(16 + text.len() + samples.len() * 4);
    bytes.extend(MARK);
    for number in [number, text_length, sound_length] {
        bytes.extend(number.to_le_bytes());
    }
    bytes.extend(text);
    let sound = bytes.len();
    bytes.resize(sound + samples.len() * 4, 0);
    for (four, sample) in bytes[sound..]
        .as_chunks_mut::<4>()
        .0
        .iter_mut()
        .zip(samples)
    {
        *four = sample.to_le_bytes();
    }
    Ok(bytes)
}

fn samples_of(sound: &[u8]) -> Vec<f32> {
    let (fours, _) = sound.as_chunks::<4>();
    fours.iter().map(|four| f32::from_le_bytes(*four)).collect()
}

/// The next frame, or nothing when the other side has closed the pipe. Up to
/// `noise` bytes before it are skipped.
pub fn read_frame(from: &mut impl Read, mut noise: usize) -> io::Result<Option<Frame>> {
    let bad = |what| io::Error::new(io::ErrorKind::InvalidData, what);
    let mut mark = [0; 4];
    // Only here may the pipe end.
    if from.read(&mut mark[..1])? == 0 {
        return Ok(None);
    }
    from.read_exact(&mut mark[1..])?;
    while mark != MARK {
        noise = noise.checked_sub(1).ok_or_else(|| bad("not a frame"))?;
        mark.rotate_left(1);
        from.read_exact(&mut mark[3..])?;
    }
    let mut numbers = [[0; 4]; 3];
    from.read_exact(numbers.as_flattened_mut())?;
    let [number, text, sound] = numbers.map(u32::from_le_bytes);
    if text > LONGEST_TEXT || sound > LONGEST_SOUND {
        return Err(bad("a frame that is too long"));
    }
    let mut take = |length: u32| -> io::Result<Vec<u8>> {
        let mut bytes = vec![0; length as usize];
        from.read_exact(&mut bytes)?;
        Ok(bytes)
    };
    Ok(Some(Frame {
        number,
        text: take(text)?,
        sound: take(sound)?,
    }))
}

/// How long nobody has asked anything before the engine does what can wait.
#[cfg(not(test))]
const REST_AFTER: Duration = Duration::from_millis(1_500);
#[cfg(test)]
const REST_AFTER: Duration = Duration::from_millis(50);

/// Everything is to stop: the app is gone.
const EVERYTHING: u32 = u32::MAX;

/// Answers questions until the pipe is closed. `closed` is called then, while
/// the last work may still go on.
pub fn work(
    mut questions: impl Read + Send + 'static,
    answers: impl Write + Send + 'static,
    engine: &mut dyn SpeechEngine,
    closed: impl FnOnce() + Send + 'static,
) -> io::Result<()> {
    // What is done ahead has a thread of its own, and speaks up too.
    let answers = Arc::new(Mutex::new(answers));
    let answer = move |number, answer: &Answer| {
        let bytes = frame(number, answer, &[])?;
        let mut answers = answers.lock().unwrap_or_else(PoisonError::into_inner);
        answers.write_all(&bytes)?;
        answers.flush()
    };
    answer(0, &Answer::Ready)?;
    let tell = answer.clone();
    let ahead: Ahead = Arc::new(move |going| {
        // An app that is gone need not know.
        let _ = tell(0, &Answer::Ahead(going));
    });
    // Read beside the work, so that a stop arrives in the middle of it.
    let unwanted = Arc::new(AtomicU32::new(0));
    let (sender, queue) = mpsc::channel();
    let stopped = Arc::clone(&unwanted);
    thread::spawn(move || {
        while let Ok(Some(frame)) = read_frame(&mut questions, 0) {
            match serde_json::from_slice(&frame.text) {
                Ok(Question::Stop) => stopped.store(frame.number, Ordering::SeqCst),
                Ok(question) => {
                    if sender.send((frame.number, question, frame.sound)).is_err() {
                        break;
                    }
                }
                Err(_) => break,
            }
        }
        stopped.store(EVERYTHING, Ordering::SeqCst);
        drop(sender);
        closed();
    });
    let mut at_rest = false;
    loop {
        let (number, question, sound) = match queue.recv_timeout(REST_AFTER) {
            Ok(next) => next,
            Err(RecvTimeoutError::Disconnected) => break,
            Err(RecvTimeoutError::Timeout) => {
                if !at_rest {
                    at_rest = !engine.rest(&ahead);
                }
                continue;
            }
        };
        at_rest = false;
        let stop = || {
            let unwanted = unwanted.load(Ordering::SeqCst);
            unwanted == number || unwanted == EVERYTHING
        };
        let result = match question {
            Question::Cards => engine.cards().map(Answer::Cards),
            Question::FreeBytes(card) => engine.free_bytes(card).map(Answer::FreeBytes),
            Question::Load { model, card } => engine.load(&model, card).map(|()| Answer::Loaded),
            Question::Transcribe(heard) => engine
                .transcribe(&samples_of(&sound), &heard, &stop)
                .map(Answer::Heard),
            Question::Stop => continue,
        };
        let said = result.unwrap_or_else(|failure| match failure {
            Failure::Refused(error) | Failure::Died(error) | Failure::DiedAhead(error) => {
                Answer::Refused(error)
            }
            Failure::Stopped => Answer::Stopped,
        });
        answer(number, &said)?;
    }
    Ok(())
}

/// How long the last work may go on once the app has closed the pipe.
const LAST_WORK: Duration = Duration::from_secs(2);

/// What this program does when it was started with `ARGUMENT`.
pub fn serve(may_see_cards: bool) {
    let Ok(answers) = own_output() else {
        return;
    };
    prepare();
    let mut engine = super::local_engine::Here::new(may_see_cards);
    let _ = work(io::stdin(), answers, &mut engine, || {
        // A driver that hangs must not keep this process.
        thread::sleep(LAST_WORK);
        leave();
    });
    // The model first: the driver then has nothing left to clean up.
    drop(engine);
}

/// The standard output, for frames only: what any code of the engine prints
/// goes to the error output from now on.
#[cfg(windows)]
fn own_output() -> io::Result<std::fs::File> {
    use std::os::windows::io::{AsHandle, AsRawHandle};
    use windows_sys::Win32::System::Console::{SetStdHandle, STD_OUTPUT_HANDLE};
    extern "C" {
        fn _dup2(from: i32, to: i32) -> i32;
    }
    let answers = io::stdout().as_handle().try_clone_to_owned()?;
    // SAFETY: both only change where this process prints. The pipe stays
    // open through the handle that was cloned above.
    unsafe {
        SetStdHandle(STD_OUTPUT_HANDLE, io::stderr().as_raw_handle());
        _dup2(2, 1);
    }
    Ok(answers.into())
}

#[cfg(not(windows))]
fn own_output() -> io::Result<io::Stdout> {
    Ok(io::stdout())
}

/// A crash ends this process at once, without a window that asks or a report
/// that is collected first. And Windows does not slow it down for having no
/// window of its own: somebody waits for its words.
#[cfg(windows)]
fn prepare() {
    use windows_sys::Win32::System::{
        Diagnostics::Debug::{SetErrorMode, SEM_FAILCRITICALERRORS, SEM_NOGPFAULTERRORBOX},
        Threading::{
            GetCurrentProcess, ProcessPowerThrottling, SetProcessInformation,
            PROCESS_POWER_THROTTLING_CURRENT_VERSION, PROCESS_POWER_THROTTLING_EXECUTION_SPEED,
            PROCESS_POWER_THROTTLING_STATE,
        },
    };
    let full_speed = PROCESS_POWER_THROTTLING_STATE {
        Version: PROCESS_POWER_THROTTLING_CURRENT_VERSION,
        ControlMask: PROCESS_POWER_THROTTLING_EXECUTION_SPEED,
        StateMask: 0,
    };
    // SAFETY: the value outlives the call, which gets its exact size.
    unsafe {
        SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX);
        SetProcessInformation(
            GetCurrentProcess(),
            ProcessPowerThrottling,
            std::ptr::from_ref(&full_speed).cast(),
            size_of_val(&full_speed) as u32,
        );
    }
}

#[cfg(not(windows))]
fn prepare() {}

/// Ends this process whatever its threads do.
#[cfg(windows)]
fn leave() {
    use windows_sys::Win32::System::Threading::{GetCurrentProcess, TerminateProcess};
    // SAFETY: it only ends this process.
    unsafe { TerminateProcess(GetCurrentProcess(), 1) };
}

#[cfg(not(windows))]
fn leave() {
    std::process::abort();
}

#[cfg(test)]
pub mod tests {
    use super::*;

    #[test]
    fn a_frame_comes_out_as_it_went_in() {
        let samples = [0.5, -1.0, f32::MIN_POSITIVE];
        let mut bytes = frame(7, &Question::FreeBytes(2), &samples).unwrap();
        bytes.extend(frame(8, &Question::Cards, &[]).unwrap());
        let mut pipe = bytes.as_slice();
        let first = read_frame(&mut pipe, 0).unwrap().unwrap();
        assert_eq!(first.number, 7);
        assert_eq!(first.text, br#"{"FreeBytes":2}"#);
        assert_eq!(samples_of(&first.sound), samples);
        assert_eq!(read_frame(&mut pipe, 0).unwrap().unwrap().number, 8);
        assert_eq!(read_frame(&mut pipe, 0).unwrap(), None, "closed");
    }

    #[test]
    fn what_is_printed_before_the_first_frame_is_skipped() {
        let mut bytes = b"overlay SNL loaded\nSNSNL".to_vec();
        bytes.extend(frame(0, &Answer::Ready, &[]).unwrap());
        let read = |noise| read_frame(&mut bytes.as_slice(), noise);
        assert_eq!(read(NOISE).unwrap().unwrap().number, 0);
        assert_eq!(
            read(0).unwrap_err().kind(),
            io::ErrorKind::InvalidData,
            "later on it is an error"
        );
    }

    #[test]
    fn a_frame_that_is_cut_or_too_long_is_an_error() {
        let whole = frame(1, &Answer::Loaded, &[0.0; 4]).unwrap();
        for length in 1..whole.len() {
            assert!(read_frame(&mut &whole[..length], 0).is_err(), "{length}");
        }
        let mut long = whole;
        long[8..12].copy_from_slice(&u32::MAX.to_le_bytes());
        assert!(read_frame(&mut long.as_slice(), 0).is_err());
    }

    /// Hears one word for each question, or works until it is stopped.
    pub struct Fake;

    impl SpeechEngine for Fake {
        fn sees_cards(&self) -> bool {
            true
        }
        fn is_alive(&mut self) -> bool {
            true
        }
        fn cards(&mut self) -> Result<Vec<Card>, Failure> {
            Ok(vec![])
        }
        fn free_bytes(&mut self, card: i32) -> Result<u64, Failure> {
            Ok(card as u64 * 10)
        }
        fn load(&mut self, _: &Path, card: Option<i32>) -> Result<(), Failure> {
            card.map_or(Ok(()), |_| Err("no such card".to_owned().into()))
        }
        fn transcribe(
            &mut self,
            samples: &[f32],
            heard: &Heard,
            stop: Stop<'_>,
        ) -> Result<WhisperResult, Failure> {
            while heard.quiet && !stop() {
                thread::sleep(Duration::from_millis(1));
            }
            if stop() {
                return Err(Failure::Stopped);
            }
            Ok(WhisperResult {
                text: samples.len().to_string(),
                segments: vec![],
                language: heard.language.clone(),
                ..Default::default()
            })
        }
    }

    #[test]
    fn each_question_gets_its_answer_and_a_stop_reaches_the_work() {
        let (asked, mut asks) = io::pipe().unwrap();
        let (mut answers, answered) = io::pipe().unwrap();
        let (closed, was_closed) = mpsc::channel();
        let worker = thread::spawn(move || {
            work(asked, answered, &mut Fake, move || {
                closed.send(()).unwrap();
            })
        });
        let mut answer = || {
            let frame = read_frame(&mut answers, 0).unwrap().unwrap();
            (frame.number, String::from_utf8(frame.text).unwrap())
        };
        assert_eq!(answer(), (0, r#""Ready""#.into()));
        let mut ask = |number, question, samples: &[f32]| {
            asks.write_all(&frame(number, &question, samples).unwrap())
                .unwrap();
        };
        ask(1, Question::FreeBytes(3), &[]);
        assert_eq!(answer(), (1, r#"{"FreeBytes":30}"#.into()));
        let load = |card| Question::Load {
            model: "model.bin".into(),
            card,
        };
        ask(2, load(Some(1)), &[]);
        assert_eq!(answer(), (2, r#"{"Refused":"no such card"}"#.into()));
        ask(3, load(None), &[]);
        assert_eq!(answer().1, r#""Loaded""#);
        // One that never ends by itself.
        let endless = Heard {
            quiet: true,
            ..Default::default()
        };
        ask(4, Question::Transcribe(endless), &[]);
        ask(4, Question::Stop, &[]);
        assert_eq!(answer(), (4, r#""Stopped""#.into()));
        // A stop that comes too late stops nothing else.
        ask(4, Question::Stop, &[]);
        ask(5, Question::Transcribe(Heard::default()), &[0.0; 12]);
        assert_eq!(
            answer(),
            (5, r#"{"Heard":{"text":"12","segments":[]}}"#.into())
        );
        drop(asks);
        worker.join().unwrap().unwrap();
        was_closed.recv().unwrap();
    }

    /// Has something to do for three rests in a row.
    struct Tired(Fake, mpsc::Sender<()>, u32);

    impl SpeechEngine for Tired {
        fn sees_cards(&self) -> bool {
            true
        }
        fn is_alive(&mut self) -> bool {
            true
        }
        fn cards(&mut self) -> Result<Vec<Card>, Failure> {
            self.0.cards()
        }
        fn free_bytes(&mut self, card: i32) -> Result<u64, Failure> {
            self.0.free_bytes(card)
        }
        fn load(&mut self, model: &Path, card: Option<i32>) -> Result<(), Failure> {
            self.0.load(model, card)
        }
        fn transcribe(
            &mut self,
            samples: &[f32],
            heard: &Heard,
            stop: Stop<'_>,
        ) -> Result<WhisperResult, Failure> {
            self.0.transcribe(samples, heard, stop)
        }
        fn rest(&mut self, ahead: &Ahead) -> bool {
            let _going = GoingAhead::begin(ahead);
            self.1.send(()).unwrap();
            self.2 += 1;
            !self.2.is_multiple_of(3)
        }
    }

    #[test]
    fn what_can_wait_is_done_when_nobody_asks_and_only_then() {
        let (asked, mut asks) = io::pipe().unwrap();
        let (mut answers, answered) = io::pipe().unwrap();
        let (rests, rested) = mpsc::channel();
        let worker =
            thread::spawn(move || work(asked, answered, &mut Tired(Fake, rests, 0), || {}));
        let a_while = || {
            thread::sleep(REST_AFTER * 8);
            rested.try_iter().count()
        };
        assert_eq!(a_while(), 3);
        assert_eq!(a_while(), 0, "it has said that there is no more to do");
        asks.write_all(&frame(1, &Question::Cards, &[]).unwrap())
            .unwrap();
        assert_eq!(a_while(), 3, "a question can have brought new things");
        drop(asks);
        worker.join().unwrap().unwrap();
        // The app knows of each time, and when it is over.
        let mut said = vec![];
        while let Some(frame) = read_frame(&mut answers, 0).unwrap() {
            said.push((frame.number, String::from_utf8(frame.text).unwrap()));
        }
        let ahead = [true, false].map(|going| (0, format!(r#"{{"Ahead":{going}}}"#)));
        let three = [&ahead[..]; 3].concat();
        assert_eq!(said[0], (0, r#""Ready""#.into()));
        assert_eq!(said[1..7], three);
        assert_eq!(said[7], (1, r#"{"Cards":[]}"#.into()));
        assert_eq!(said[8..], three);
    }
}
