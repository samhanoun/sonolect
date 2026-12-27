//! Both sides of a call on the disk and in its text: `{id}.you.wav` and
//! `{id}.others.wav` while it is recorded, `{id}.wav` with both of them to
//! play afterwards. The sides stay, compressed, to be transcribed again and
//! to tell the voices of the others apart.

use super::super::*;
use super::{
    echo::{self, Verdict},
    track::Side,
};
use std::{collections::VecDeque, io::BufWriter};

/// The recording's id with its side: the name of its file without the ending.
pub fn stem(id: &str, side: Side) -> String {
    format!("{id}.{}", side.word())
}

pub fn side_file(directory: &Path, id: &str, side: Side) -> Option<PathBuf> {
    compact_audio::audio_file(directory, &stem(id, side))
}

/// The samples of a recording, one after the other: 16 kHz, mono.
fn samples_in(path: &Path) -> Result<Box<dyn Iterator<Item = i16>>, String> {
    // What cannot be read of a file that a crash damaged is its end.
    if compact_audio::is_compressed(path) {
        return Ok(Box::new(compact_audio::open(path)?.map_while(Result::ok)));
    }
    let reader = compact_audio::open_wav(path)?;
    let spec = reader.spec();
    if spec.channels != 1 || u64::from(spec.sample_rate) != SAMPLE_RATE {
        return Err("Local speech requires mono 16 kHz PCM audio.".into());
    }
    Ok(Box::new(reader.into_samples::<i16>().map_while(Result::ok)))
}

/// Writes one sound with both sides, to be played. It is complete or not
/// there. Returns whether there was anything to do.
pub fn mix(directory: &Path, id: &str) -> Result<bool, String> {
    if compact_audio::audio_file(directory, id).is_some() {
        return Ok(false);
    }
    let sides = [Side::You, Side::Others]
        .into_iter()
        .filter_map(|side| side_file(directory, id, side))
        .map(|path| samples_in(&path))
        .collect::<Result<Vec<_>, _>>()?;
    if sides.is_empty() {
        return Ok(false);
    }
    let temp = directory.join(format!("{id}.mix.tmp"));
    let written = write_mix(&temp, sides)
        .and_then(|()| put_in_place(directory, id, &temp))
        .map_err(|error| format!("Cannot save recording: {error}"));
    if !matches!(written, Ok(true)) {
        let _ = fs::remove_file(&temp);
    }
    written
}

/// The sound of a call that was deleted while it was made does not come back:
/// a delete holds the same lock. Returns whether the call is still there.
pub(super) fn put_in_place(directory: &Path, id: &str, temp: &Path) -> std::io::Result<bool> {
    let _records = local_history::lock();
    let kept = [Side::You, Side::Others]
        .into_iter()
        .any(|side| side_file(directory, id, side).is_some());
    if kept {
        fs::rename(temp, directory.join(format!("{id}.wav")))?;
    }
    Ok(kept)
}

fn write_mix(path: &Path, mut sides: Vec<Box<dyn Iterator<Item = i16>>>) -> std::io::Result<()> {
    let mut file = BufWriter::with_capacity(1 << 18, File::create(path)?);
    file.write_all(&wav_header(0))?;
    let mut samples = 0u64;
    loop {
        let mut ended = 0;
        let mut both = 0i32;
        for side in &mut sides {
            match side.next() {
                Some(sample) => both += i32::from(sample),
                None => ended += 1,
            }
        }
        // The longer one goes on alone.
        if ended == sides.len() {
            break;
        }
        let both = both.clamp(i16::MIN.into(), i16::MAX.into()) as i16;
        file.write_all(&both.to_le_bytes())?;
        samples += 1;
    }
    file.seek(SeekFrom::Start(0))?;
    file.write_all(&wav_header(samples))?;
    file.into_inner()?.sync_all()
}

/// The sound of the others from a sample on, for so many samples: silence
/// where there is none (yet).
pub type Others = Box<dyn FnMut(i64, usize) -> Vec<i16> + Send>;

/// The sound of the others right after a piece is there so soon, or never.
const SOON: Duration = Duration::from_millis(1_500);

/// The others while the call goes on: their file grows. With `complete`, the
/// sound right after a piece is waited for, until that says that nothing more
/// comes: the microphone can be ahead of it (see `echo::TAIL`), and what is
/// not there yet would look as if the others were silent.
pub fn others_so_far(path: &Path, complete: Option<Arc<AtomicBool>>) -> Result<Others, String> {
    let mut file = File::open(path).map_err(|e| format!("Cannot read recording: {e}"))?;
    Ok(Box::new(move |from, length| {
        if let Some(complete) = &complete {
            let end = 44 + (from + length as i64).max(0) as u64 * 2;
            let until = Instant::now() + SOON;
            while file.metadata().is_ok_and(|file| file.len() < end)
                && !complete.load(Ordering::SeqCst)
                && Instant::now() < until
            {
                thread::sleep(WAY_CHECK);
            }
        }
        let before = usize::try_from(-from).unwrap_or(0).min(length);
        let mut sound = vec![0i16; before];
        let start = 44 + from.max(0) as u64 * 2;
        let mut bytes = Vec::with_capacity((length - before) * 2);
        let read = file
            .seek(SeekFrom::Start(start))
            .and_then(|_| {
                (&mut file)
                    .take(((length - before) * 2) as u64)
                    .read_to_end(&mut bytes)
            })
            .is_ok();
        if read {
            sound.extend(samples_of(&bytes));
        }
        sound.resize(length, 0);
        sound
    }))
}

/// Gives each sentence the time at which it was said: an engine often counts
/// the silence before it, and an online one may give no times. The order of
/// the two sides comes from them.
pub fn on_time(mut transcribe: Transcriber) -> Transcriber {
    Box::new(move |samples| {
        let mut result = transcribe(samples)?;
        let length_ms = samples.len() as u64 * 1000 / SAMPLE_RATE;
        if result.segments.is_empty() && !result.text.trim().is_empty() {
            result.segments.push(WhisperSegment {
                end_ms: length_ms,
                text: result.text.trim().to_owned(),
                ..Default::default()
            });
        }
        let levels = frame_levels(samples);
        let loudest = levels.iter().copied().fold(0.0, f32::max);
        let frame = |ms: u64| ((ms * SAMPLE_RATE / 1000) as usize / FRAME).min(levels.len());
        for segment in &mut result.segments {
            let from = frame(segment.start_ms);
            let silent = levels[from..frame(segment.end_ms).max(from)]
                .iter()
                .position(|level| *level >= SILENCE_RMS.max(loudest * 0.1));
            if let Some(silent) = silent {
                segment.start_ms += (silent * FRAME) as u64 * 1000 / SAMPLE_RATE;
            }
        }
        Ok(result)
    })
}

/// Transcribes a piece of the microphone, without what it only heard of the
/// others.
pub fn without_echo(transcribe: Transcriber, mut others: Others) -> Transcriber {
    let mut transcribe = on_time(transcribe);
    Box::new(move |mic| {
        let theirs = others(
            PIECE_AT.get() as i64 - echo::LEAD as i64,
            echo::LEAD + mic.len() + echo::TAIL,
        );
        // The engine need not hear it a second time.
        if echo::judge(mic, &theirs) == Verdict::Echo {
            return Ok(WhisperResult::default());
        }
        let mut result = transcribe(mic)?;
        let length_ms = mic.len() as u64 * 1000 / SAMPLE_RATE;
        let at = |ms: u64| (ms.min(length_ms) * SAMPLE_RATE / 1000) as usize;
        result.segments.retain_mut(|segment| {
            let (from, to) = (at(segment.start_ms), at(segment.end_ms));
            let to = to.max(from);
            match echo::judge(&mic[from..to], &theirs[from..echo::LEAD + to + echo::TAIL]) {
                Verdict::Echo => return false,
                Verdict::Both => echo::mark_unsure(segment, true),
                Verdict::Unsure => echo::mark_unsure(segment, false),
                Verdict::Own => {}
            }
            true
        });
        if result.segments.is_empty() {
            result.text.clear();
        }
        Ok(result)
    })
}

/// Shows the words of the microphone while they are spoken, once it is sure
/// that they are the user's own.
pub fn own_words(mut show: Previewer, mut others: Others) -> Previewer {
    Box::new(move |open, said, stop| {
        let theirs = others(
            open.start_sample as i64 - echo::LEAD as i64,
            echo::LEAD + open.samples.len() + echo::TAIL,
        );
        if echo::judge(&open.samples, &theirs) == Verdict::Own {
            show(open, said, stop);
        }
    })
}

/// The field of a segment that says which side it is from. Its speaker is a
/// name, which the user can change.
const TRACK: &str = "track";

pub fn mark(segments: &mut [WhisperSegment], side: Side, name: &str) {
    for segment in segments {
        segment.speaker = Some(name.to_owned());
        segment.extra.insert(TRACK.into(), side.word().into());
    }
}

/// What both sides said, in the order it was said.
pub fn in_order(
    you: Vec<WhisperSegment>,
    others: Vec<WhisperSegment>,
    names: &local_history::Sides,
) -> Vec<WhisperSegment> {
    let mut you = echo::without_repeats(you, &others);
    mark(&mut you, Side::You, &names.you);
    let mut all = others;
    mark(&mut all, Side::Others, &names.others);
    all.extend(you);
    // Stable: at the same moment the others come first.
    all.sort_by_key(|segment| segment.start_ms);
    all
}

/// One text of both sides, with a new line for each change of speaker.
pub fn text_of(segments: &[WhisperSegment]) -> String {
    let mut text = String::new();
    let mut last: Option<&WhisperSegment> = None;
    for segment in segments {
        if let Some(last) = last {
            let same = last.extra.get(TRACK) == segment.extra.get(TRACK);
            text.push(if same { ' ' } else { '\n' });
        }
        text.push_str(segment.text.trim());
        last = Some(segment);
    }
    text
}

/// The languages of both sides, those of the others first. Nothing when all
/// was said in one.
fn languages_of(sides: [&Outcome; 2]) -> Vec<String> {
    let mut all: Vec<String> = vec![];
    for side in sides {
        let of_side = if side.languages.is_empty() {
            let said = letters(&side.text) >= LETTERS_OF_A_LANGUAGE;
            side.language.as_slice().iter().filter(|_| said).collect()
        } else {
            side.languages.iter().collect::<Vec<_>>()
        };
        for language in of_side {
            if !all.contains(language) {
                all.push(language.clone());
            }
        }
    }
    if all.len() < 2 {
        all.clear();
    }
    all
}

/// One recording of what came of its two sides.
pub fn join(you: Outcome, others: Outcome, names: &local_history::Sides) -> Outcome {
    let languages = languages_of([&others, &you]);
    let segments = in_order(you.segments, others.segments, names);
    let interrupted = [&you.error, &others.error]
        .into_iter()
        .any(|error| error.as_deref() == Some(INTERRUPTED));
    Outcome {
        text: text_of(&segments),
        segments,
        language: others.language.or(you.language),
        languages,
        in_english: false,
        error: if interrupted {
            Some(INTERRUPTED.into())
        } else {
            you.error.or(others.error)
        },
        duration_ms: you.duration_ms.max(others.duration_ms),
    }
}

/// What makes the text of one side, and who is told about it.
pub struct Ear {
    pub transcribe: Transcriber,
    pub on_partial: PartialSink,
}

/// The last sound of the others that was read: a piece of the microphone is
/// compared with it.
#[derive(Default)]
struct Behind {
    /// The sample at which `sound` begins.
    start: u64,
    sound: VecDeque<i16>,
}

impl Behind {
    /// A piece is only complete with the chunk that follows it.
    const LONGEST: usize =
        JOINED_CHUNK + MAX_CHUNK + echo::LEAD + echo::TAIL + 3 * SAMPLE_RATE as usize;

    fn add(&mut self, sound: &[i16]) {
        self.sound.extend(sound);
        let over = self.sound.len().saturating_sub(Self::LONGEST);
        self.sound.drain(..over);
        self.start += over as u64;
    }

    fn read(&self, from: i64, length: usize) -> Vec<i16> {
        (from..from + length as i64)
            .map(|at| {
                usize::try_from(at - self.start as i64)
                    .ok()
                    .and_then(|at| self.sound.get(at))
                    .copied()
                    .unwrap_or(0)
            })
            .collect()
    }
}

/// A saved side while it is read.
struct Reading {
    samples: Box<dyn Iterator<Item = i16>>,
    pieces: Pieces,
    transcript: Transcript,
    total: u64,
}

impl Reading {
    fn new(path: Option<PathBuf>, ear: Ear) -> Result<Self, String> {
        Ok(Self {
            samples: match path {
                Some(path) => samples_in(&path)?,
                None => Box::new(std::iter::empty()),
            },
            pieces: Pieces::new(SILENCE_RMS),
            transcript: Transcript::new(ear.transcribe, ear.on_partial),
            total: 0,
        })
    }

    /// The next second. Empty at the end.
    fn read(&mut self) -> Vec<i16> {
        let second: Vec<i16> = self.samples.by_ref().take(SAMPLE_RATE as usize).collect();
        self.total += second.len() as u64;
        second
    }

    fn transcribe(&mut self, second: &[i16]) {
        for piece in self.pieces.push(second) {
            self.transcript.add(&piece);
        }
    }

    fn finish(mut self) -> Outcome {
        for piece in self.pieces.finish() {
            self.transcript.add(&piece);
        }
        self.transcript.into_outcome(self.total)
    }
}

/// Transcribes both sides of a saved call, a piece of one and a piece of the
/// other, so that the text grows in the order in which it was said. `at` is
/// told how far it has read, and can end it.
pub fn transcribe_saved_sides(
    directory: &Path,
    id: &str,
    you: Ear,
    others: Ear,
    names: &local_history::Sides,
    at: &mut dyn FnMut(u64) -> Result<(), String>,
) -> Result<Outcome, String> {
    let behind = Arc::<Mutex<Behind>>::default();
    let heard = Arc::clone(&behind);
    let you = Ear {
        transcribe: without_echo(
            you.transcribe,
            Box::new(move |from, length| {
                heard
                    .lock()
                    .map_or_else(|_| vec![0; length], |behind| behind.read(from, length))
            }),
        ),
        ..you
    };
    let others = Ear {
        transcribe: on_time(others.transcribe),
        ..others
    };
    let mut you = Reading::new(side_file(directory, id, Side::You), you)?;
    let mut others = Reading::new(side_file(directory, id, Side::Others), others)?;
    let know = |sound: &[i16]| {
        if let Ok(mut behind) = behind.lock() {
            behind.add(sound);
        }
    };
    // The others are known a second further than the microphone is read: it
    // can be ahead of them (see `echo::TAIL`).
    let mut theirs = others.read();
    know(&theirs);
    loop {
        let next = others.read();
        let mine = you.read();
        if theirs.is_empty() && mine.is_empty() {
            break;
        }
        know(&next);
        at(you.total.max(others.total))?;
        others.transcribe(&theirs);
        you.transcribe(&mine);
        theirs = next;
    }
    if you.total == 0 && others.total == 0 {
        return Err("No audio was recorded.".into());
    }
    // The end of the others first: theirs may be compared with it.
    let others = others.finish();
    Ok(join(you.finish(), others, names))
}
