//! Live recordings of any length.
//!
//! The web layer sends PCM in small pieces while it records: 16 kHz mono,
//! or, for a high-quality recording, the rate and channels of its source.
//! Each piece is written straight away to the recording's 16 kHz mono WAV
//! file, the working copy that the speech engine reads, so nothing is lost
//! if the app stops, and the audio is transcribed chunk by chunk at natural
//! pauses. A high-quality recording also writes a 48 kHz Opus copy as it
//! goes, which replaces the WAV once the recording is finished. Every
//! finished chunk is announced with a `capture-partial` event, which is how
//! text appears while the user is still speaking.
use serde::{Deserialize, Serialize};
use std::{
    cell::{Cell, RefCell},
    fs::{self, File},
    io::{Read, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc, Arc, Mutex,
    },
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::{Emitter, Manager};

use super::{
    compact_audio,
    diagnostics::line,
    joining::{self, Before},
    local_engine::{Change, Heard},
    local_history,
    resample::{Converter, PcmFormat, HIGH_RATE},
    speech::{self, LanguageClue},
    speech_services::{self, LocalModel, Service, TookOver},
    speech_worker::Stop,
    WhisperResult, WhisperSegment,
};

/// Tries a dictation once more that could not be transcribed.
pub mod again;
/// Transcribes a recording in the library again.
pub mod attempt;
/// A call, with what the user says and what the others say apart.
pub mod calls;
/// Brings back a dictation that was cancelled a moment ago.
pub mod cancelled;
/// Starting a dictation by words that are said.
pub mod spoken_start;

pub const SAMPLE_RATE: u64 = 16_000;
/// Four hours, the longest session the product promises.
pub const MAX_SAMPLES: u64 = 4 * 3600 * SAMPLE_RATE;
/// Loudness is measured in 20 ms frames.
const FRAME: usize = 320;
/// A chunk is never cut shorter than this, so the engine has context.
const MIN_CHUNK: usize = 3 * SAMPLE_RATE as usize;
/// Without any pause, a chunk is cut here (under Whisper's 30 s window).
const MAX_CHUNK: usize = 25 * SAMPLE_RATE as usize;
/// A pause is 300 ms of quiet.
const PAUSE_FRAMES: usize = 15;
/// Frames under this level (about -50 dBFS) count as silence.
const SILENCE_RMS: f32 = 100.0;
/// The same for somebody who whispers (about -62 dBFS).
const QUIET_SILENCE_RMS: f32 = 26.0;
/// A sound shorter than this (100 ms) with no voice in it is a click or a
/// knock.
const CLICK_FRAMES: usize = 5;
/// Chunks that wait for the engine, and those of a saved recording, are joined
/// up to this length. Above it the engine looks at its whole 30 s window,
/// which takes longer.
const JOINED_CHUNK: usize = 389_120;
/// The WAV header is brought up to date this often while recording.
const HEADER_SYNC_SAMPLES: u64 = 5 * SAMPLE_RATE;

/// A stretch of the recording, ready to be transcribed on its own.
#[derive(Debug, Default, PartialEq)]
pub struct Chunk {
    pub start_sample: u64,
    pub samples: Vec<i16>,
    /// Nothing but silence, or a click in it: not worth sending to the
    /// engine, which tends to invent words for silent audio.
    pub silent: bool,
    pub pauses: Pauses,
}

/// Where somebody who speaks several languages can have changed to another.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Pauses {
    /// Nobody spoke just before.
    before: bool,
    /// The samples at which pieces were joined that have a pause in between.
    within: Vec<usize>,
}

impl Pauses {
    /// Takes in those of what follows after so many samples.
    fn join(&mut self, after: usize, next: &Self) {
        self.within.extend(next.before.then_some(after));
        self.within.extend(next.within.iter().map(|at| after + at));
    }

    fn change(&self) -> Change {
        match self {
            Self { within, .. } if !within.is_empty() => Change::Within,
            Self { before: true, .. } => Change::AtStart,
            _ => Change::Nowhere,
        }
    }
}

impl Chunk {
    /// The pieces between the pauses at which this one was joined.
    fn apart(&self) -> impl Iterator<Item = Self> + '_ {
        let end = self.samples.len();
        let starts = std::iter::once(0).chain(self.pauses.within.iter().copied());
        let ends = self.pauses.within.iter().copied().chain([end]);
        starts.zip(ends).map(|(from, to)| Self {
            start_sample: self.start_sample + from as u64,
            samples: self.samples[from..to].to_vec(),
            silent: false,
            pauses: Pauses {
                before: from > 0 || self.pauses.before,
                within: vec![],
            },
        })
    }
}

/// The loudness of each whole 20 ms frame of `samples`, as an RMS of the
/// 16-bit values. A partial frame at the end is left out.
pub(crate) fn frame_levels(samples: &[i16]) -> Vec<f32> {
    samples
        .as_chunks::<FRAME>()
        .0
        .iter()
        .map(|frame| {
            let energy: f64 = frame.iter().map(|s| f64::from(*s) * f64::from(*s)).sum();
            (energy / FRAME as f64).sqrt() as f32
        })
        .collect()
}

/// Frames under this level count as a pause. Quiet is relative to the
/// loudest speech around it, so a noisy room still has pauses.
pub(crate) fn quiet_level(loudest: f32) -> f32 {
    pause_level(loudest, SILENCE_RMS)
}

fn pause_level(loudest: f32, silence: f32) -> f32 {
    (loudest * 0.08).max(silence * 2.0)
}

fn is_silent(samples: &[i16], silence: f32) -> bool {
    let heard = frame_levels(samples)
        .iter()
        .filter(|level| **level >= silence)
        .count();
    heard == 0
        || (heard < CLICK_FRAMES && !speech::has_voice(&speech::voiced_frames(&as_floats(samples))))
}

/// Where the first sound of `samples` begins and the last one ends. Nothing
/// when all of it is equally quiet.
fn sound_in(samples: &[i16]) -> Option<(usize, usize)> {
    let levels = frame_levels(samples);
    let loudest = levels.iter().copied().fold(0.0, f32::max);
    // Relative only: somebody may whisper.
    let is_sound = |level: &f32| *level > 0.0 && *level >= loudest * 0.08;
    let first = levels.iter().position(is_sound)?;
    let last = levels.iter().rposition(is_sound)?;
    Some((first * FRAME, (last + 1) * FRAME))
}

/// 16-bit samples as the engine takes them, from -1 to 1.
fn as_floats(samples: &[i16]) -> Vec<f32> {
    samples.iter().map(|s| f32::from(*s) / 32768.0).collect()
}

/// How loud soft speech is made for the engine, as the loudness of its loudest
/// moments (about -20 dBFS), and by how much at most (20 dB).
const LOUD_ENOUGH: f32 = 0.1;
const MOST_GAIN: f32 = 10.0;

/// Makes soft speech as loud as normal speech. Speech that is loud enough
/// stays as it is.
fn make_louder(audio: &mut [f32]) {
    let mut levels: Vec<f32> = audio
        .as_chunks::<FRAME>()
        .0
        .iter()
        .map(|frame| (frame.iter().map(|s| s * s).sum::<f32>() / FRAME as f32).sqrt())
        .collect();
    levels.sort_by(f32::total_cmp);
    // Not the very loudest moment, which can be a knock on the table.
    let Some(loud) = levels.get(levels.len() * 19 / 20) else {
        return;
    };
    let gain = (LOUD_ENOUGH / loud.max(f32::MIN_POSITIVE)).min(MOST_GAIN);
    if gain > 1.0 {
        for sample in audio {
            *sample = (*sample * gain).clamp(-1.0, 1.0);
        }
    }
}

/// Cuts a stream of samples into chunks at pauses in the speech.
pub struct Chunker {
    pending: Vec<i16>,
    start: u64,
    /// Frames under this level are silent.
    silence: f32,
    /// Whether nobody spoke at the last cut.
    paused: bool,
}

impl Default for Chunker {
    fn default() -> Self {
        Self {
            pending: Vec::new(),
            start: 0,
            silence: SILENCE_RMS,
            paused: true,
        }
    }
}

impl Chunker {
    /// Adds audio and returns the chunks that are now complete.
    pub fn push(&mut self, samples: &[i16]) -> Vec<Chunk> {
        self.pending.extend_from_slice(samples);
        let mut chunks = vec![];
        while let Some((cut, paused)) = self.cut_point() {
            chunks.push(self.take(cut));
            self.paused = paused;
        }
        chunks
    }

    /// The audio left after the last cut, when the recording ends.
    pub fn finish(&mut self) -> Option<Chunk> {
        (!self.pending.is_empty()).then(|| self.take(self.pending.len()))
    }

    fn take(&mut self, cut: usize) -> Chunk {
        let samples: Vec<i16> = self.pending.drain(..cut).collect();
        let chunk = Chunk {
            start_sample: self.start,
            silent: is_silent(&samples, self.silence),
            samples,
            pauses: Pauses {
                before: self.paused,
                within: vec![],
            },
        };
        self.start += cut as u64;
        chunk
    }

    /// Where the next chunk ends, and whether nobody speaks there.
    fn cut_point(&self) -> Option<(usize, bool)> {
        if self.pending.len() < MIN_CHUNK {
            return None;
        }
        // No further, however much came in one go: a chunk is never longer.
        let next = &self.pending[..self.pending.len().min(MAX_CHUNK)];
        let levels = frame_levels(next);
        let loudest = levels.iter().copied().fold(0.0, f32::max);
        if loudest < self.silence {
            // Only silence so far: hand it over so a long pause never piles up.
            return Some((levels.len() * FRAME, true));
        }
        let quiet = pause_level(loudest, self.silence);
        let earliest = MIN_CHUNK / FRAME;
        let mut run = 0;
        for (index, level) in levels.iter().enumerate() {
            run = if *level < quiet { run + 1 } else { 0 };
            if run >= PAUSE_FRAMES {
                let middle = index + 1 - PAUSE_FRAMES / 2;
                if middle >= earliest {
                    return Some((middle * FRAME, true));
                }
            }
        }
        if self.pending.len() < MAX_CHUNK {
            return None;
        }
        // Nobody paused: cut at the quietest moment of the last five seconds.
        let from = levels.len().saturating_sub(250);
        (from..levels.len())
            .min_by(|a, b| levels[*a].total_cmp(&levels[*b]))
            .map(|frame| (frame.max(1) * FRAME, false))
    }
}

/// Cuts a saved recording into pieces for the engine: at its pauses, as while
/// it was recorded, and joined again up to `JOINED_CHUNK`, so that the engine
/// runs seldom. A longer silence is in no piece: around one, the engine writes
/// sentences twice, or leaves them out.
pub struct Pieces {
    chunker: Chunker,
    /// Waits for what follows it.
    held: Option<Chunk>,
}

impl Pieces {
    /// Frames under the level `silence` are silent.
    pub fn new(silence: f32) -> Self {
        Self {
            chunker: Chunker {
                silence,
                ..Chunker::default()
            },
            held: None,
        }
    }

    /// Adds audio and returns the pieces that are now complete.
    pub fn push(&mut self, samples: &[i16]) -> Vec<Chunk> {
        let chunks = self.chunker.push(samples);
        chunks.into_iter().filter_map(|it| self.join(it)).collect()
    }

    /// The pieces left when the recording ends.
    pub fn finish(mut self) -> impl Iterator<Item = Chunk> {
        let last = self.chunker.finish().and_then(|it| self.join(it));
        last.into_iter().chain(self.held)
    }

    /// Returns the piece before this chunk once it is complete.
    fn join(&mut self, chunk: Chunk) -> Option<Chunk> {
        if chunk.silent {
            return self.held.take();
        }
        match &mut self.held {
            Some(held) if held.samples.len() + chunk.samples.len() <= JOINED_CHUNK => {
                held.pauses.join(held.samples.len(), &chunk.pauses);
                held.samples.extend(chunk.samples);
                None
            }
            held => held.replace(chunk),
        }
    }
}

/// Sound for an engine that takes no more than `most` samples in one go: all
/// of it, or its pieces, each with the time where it starts.
pub fn at_most(most: usize, samples: &[f32]) -> Vec<(u64, Vec<f32>)> {
    const { assert!(JOINED_CHUNK <= MAX_CHUNK) };
    debug_assert!(most >= MAX_CHUNK);
    if samples.len() <= most {
        return vec![(0, samples.to_vec())];
    }
    let whole: Vec<i16> = samples.iter().map(|s| (s * 32768.0) as i16).collect();
    let mut pieces = Pieces::new(QUIET_SILENCE_RMS);
    let mut found = pieces.push(&whole);
    found.extend(pieces.finish());
    let in_ms = |sample: u64| sample * 1000 / SAMPLE_RATE;
    let with_time = |piece: Chunk| (in_ms(piece.start_sample), as_floats(&piece.samples));
    found.into_iter().map(with_time).collect()
}

/// A 16 kHz mono 16-bit WAV file of the given samples.
pub fn wav_bytes(samples: &[i16]) -> Vec<u8> {
    let mut bytes = wav_header(samples.len() as u64).to_vec();
    bytes.extend(samples.iter().flat_map(|sample| sample.to_le_bytes()));
    bytes
}

pub fn wav_header(samples: u64) -> [u8; 44] {
    let data = (samples * 2).min(u64::from(u32::MAX - 36)) as u32;
    let mut header = [0u8; 44];
    header[0..4].copy_from_slice(b"RIFF");
    header[4..8].copy_from_slice(&(36 + data).to_le_bytes());
    header[8..16].copy_from_slice(b"WAVEfmt ");
    header[16..20].copy_from_slice(&16u32.to_le_bytes());
    header[20..22].copy_from_slice(&1u16.to_le_bytes());
    header[22..24].copy_from_slice(&1u16.to_le_bytes());
    header[24..28].copy_from_slice(&(SAMPLE_RATE as u32).to_le_bytes());
    header[28..32].copy_from_slice(&(SAMPLE_RATE as u32 * 2).to_le_bytes());
    header[32..34].copy_from_slice(&2u16.to_le_bytes());
    header[34..36].copy_from_slice(&16u16.to_le_bytes());
    header[36..40].copy_from_slice(b"data");
    header[40..44].copy_from_slice(&data.to_le_bytes());
    header
}

/// Transcribes one chunk of samples.
pub type Transcriber = Box<dyn FnMut(&[i16]) -> Result<WhisperResult, String> + Send>;
/// How a recording goes through its chunks.
#[derive(Clone)]
pub struct Pace {
    /// How long chunks that wait may get when they are joined; 0 keeps them
    /// apart.
    joined: usize,
    /// Whether another recording goes first at the moment.
    gives_way: fn() -> bool,
    /// Frames under this level are silent.
    silence: f32,
    /// Set to go on no longer, with what was understood until then. The two
    /// sides of a call share one.
    stopped: Arc<AtomicBool>,
    /// The sound never reaches the disk.
    in_memory: bool,
}

impl From<usize> for Pace {
    /// A recording that waits for no other.
    fn from(joined: usize) -> Self {
        Self {
            joined,
            gives_way: || false,
            silence: SILENCE_RMS,
            stopped: Arc::default(),
            in_memory: false,
        }
    }
}

/// How often a recording that gives way looks whether it can go on.
pub const WAY_CHECK: Duration = Duration::from_millis(50);

/// Told about the segments of each chunk as soon as it is transcribed, and
/// about their language, if it is known.
pub type PartialSink = Box<dyn Fn(&[WhisperSegment], Option<&str>) + Send>;

/// A piece that failed so soon is tried once more. After a longer wait, for an
/// online model that does not answer, say, the user would wait twice.
const TRY_AGAIN_WITHIN: Duration = Duration::from_secs(12);
/// More segments than the engine ever gets to see.
const MOST_SEGMENTS_BEFORE: usize = 8;
/// After so many failed pieces in a row, the next ones would fail as well.
const GIVE_UP_AFTER: usize = 2;

/// What was said before the piece that comes next.
#[derive(Clone, Default)]
pub struct Said {
    text: String,
    language: Option<String>,
    /// The sample where its last sound ends.
    until: u64,
}

impl Said {
    /// What to show the engine of it with a piece that starts at `start`.
    fn before(&self, start: u64, samples: &[i16]) -> Option<Before> {
        let (first, _) = sound_in(samples)?;
        let pause = (start + first as u64).saturating_sub(self.until) * 1000 / SAMPLE_RATE;
        (pause < joining::LONGEST_PAUSE_MS)
            .then(|| Before::of(&self.text, self.language.as_deref()))
            .flatten()
    }
}

thread_local! {
    /// What was said before the piece this thread transcribes. Beside the
    /// `Transcriber`, since only the local engine makes use of it.
    static BEFORE: RefCell<Option<Before>> = const { RefCell::new(None) };
    /// Who may be named in it, besides the words of the dictionary. An online
    /// service is not told: these are people out of a calendar, who agreed to
    /// nothing, and the user was only asked about the sound.
    static NAMES: RefCell<Vec<String>> = const { RefCell::new(Vec::new()) };
    /// Where that piece can be in another language, for somebody who speaks
    /// several.
    static CHANGE: Cell<Change> = const { Cell::new(Change::Nowhere) };
    /// The language that joined pieces sounded most like, while they are heard
    /// one by one. A short one alone is easily taken for another.
    static MOSTLY: RefCell<Option<String>> = const { RefCell::new(None) };
    /// The sample of the recording at which that piece begins.
    static PIECE_AT: Cell<u64> = const { Cell::new(0) };
}

/// Everything heard so far, with timings on the recording's own clock.
struct Transcript {
    transcribe: Transcriber,
    on_partial: PartialSink,
    said: Arc<Mutex<Said>>,
    segments: Vec<WhisperSegment>,
    language: Option<String>,
    /// How much was said in each language, in letters.
    letters: Vec<(String, usize)>,
    /// A piece was translated into English.
    translated: bool,
    /// A piece is not in English, as when a service heard it.
    others: bool,
    /// The first failure, which left a piece out.
    error: Option<String>,
    /// How many pieces in a row failed.
    failed: usize,
}

impl Transcript {
    fn new(transcribe: Transcriber, on_partial: PartialSink) -> Self {
        Self {
            transcribe,
            on_partial,
            said: Arc::default(),
            segments: vec![],
            language: None,
            letters: vec![],
            translated: false,
            others: false,
            error: None,
            failed: 0,
        }
    }

    /// Transcribes a piece, a second time if the first one failed for a
    /// moment only.
    fn transcribe_piece(&mut self, samples: &[i16]) -> Result<WhisperResult, String> {
        let started = Instant::now();
        // The first try takes what is known about the piece.
        let (before, change) = (BEFORE.with_borrow(Clone::clone), CHANGE.get());
        (self.transcribe)(samples).or_else(|error| {
            if self.failed > 0 || started.elapsed() > TRY_AGAIN_WITHIN {
                return Err(error);
            }
            BEFORE.set(before);
            CHANGE.set(change);
            (self.transcribe)(samples).map_err(|_| error)
        })
    }

    fn add(&mut self, chunk: &Chunk) {
        // The audio is saved either way; the user retries later.
        if chunk.silent || self.failed >= GIVE_UP_AFTER {
            return;
        }
        let offset_ms = chunk.start_sample * 1000 / SAMPLE_RATE;
        let length_ms = chunk.samples.len() as u64 * 1000 / SAMPLE_RATE;
        let before = self
            .said
            .lock()
            .ok()
            .and_then(|said| said.before(chunk.start_sample, &chunk.samples));
        let follows = before.is_some();
        BEFORE.set(before);
        CHANGE.set(chunk.pauses.change());
        PIECE_AT.set(chunk.start_sample);
        match self.transcribe_piece(&chunk.samples) {
            Ok(result) if result.text.is_empty() && result.languages.len() > 1 => {
                self.add_apart(chunk, result.languages.first());
            }
            Ok(result) => {
                self.failed = 0;
                let (translated, english) = (result.in_english, result.reads_english());
                let mut found = result.segments;
                let text = result.text.trim();
                if found.is_empty() && !text.is_empty() {
                    // Online models return text without timings.
                    found.push(WhisperSegment {
                        start_ms: 0,
                        end_ms: length_ms,
                        text: text.to_owned(),
                        ..Default::default()
                    });
                }
                for segment in &mut found {
                    segment.start_ms = segment.start_ms.min(length_ms) + offset_ms;
                    segment.end_ms = segment.end_ms.min(length_ms) + offset_ms;
                }
                if let Some(first) = found.first() {
                    if let Some(last) = self.segments.last_mut().filter(|_| follows) {
                        joining::join(&mut last.text, &first.text);
                    }
                    if let Some(language) = &result.language {
                        let said = found.iter().map(|segment| letters(&segment.text));
                        self.count(language, said.sum());
                    }
                    // The first words may have been too few to tell.
                    self.language = result.language.or(self.language.take());
                    self.translated |= translated;
                    self.others |= !english;
                    (self.on_partial)(&found, self.language.as_deref());
                    self.segments.extend(found);
                    self.remember(chunk);
                }
            }
            Err(error) => {
                self.failed += 1;
                self.error.get_or_insert(error);
            }
        }
    }

    /// Joined pieces that seem to be in several languages are heard one by one.
    /// If they are all in the same one, they are better heard together after
    /// all: Whisper makes fewer mistakes when it hears more of a text.
    fn add_apart(&mut self, chunk: &Chunk, mostly: Option<&String>) {
        let last = self.segments.last().cloned();
        let (heard, language) = (self.segments.len(), self.language.clone());
        let said = self.said.lock().ok().map(|said| said.clone());
        let letters = std::mem::take(&mut self.letters);
        let tell = std::mem::replace(&mut self.on_partial, Box::new(|_, _| ()));
        MOSTLY.set(mostly.cloned());
        chunk.apart().for_each(|piece| self.add(&piece));
        MOSTLY.set(None);
        self.on_partial = tell;
        let found = std::mem::replace(&mut self.letters, letters);
        if found.len() == 1 && self.failed == 0 {
            self.segments.truncate(heard);
            if let (Some(place), Some(last)) = (self.segments.last_mut(), last) {
                *place = last;
            }
            self.language = language;
            if let (Ok(mut now), Some(said)) = (self.said.lock(), said) {
                *now = said;
            }
            self.add(&Chunk {
                start_sample: chunk.start_sample,
                samples: chunk.samples.clone(),
                ..Default::default()
            });
            return;
        }
        for (language, letters) in found {
            self.count(&language, letters);
        }
        if self.segments.len() > heard {
            (self.on_partial)(&self.segments[heard..], self.language.as_deref());
        }
    }

    fn count(&mut self, language: &str, letters: usize) {
        match self.letters.iter_mut().find(|(code, _)| code == language) {
            Some((_, sum)) => *sum += letters,
            None => self.letters.push((language.to_owned(), letters)),
        }
    }

    /// Keeps the end of what was said for the next piece.
    fn remember(&self, chunk: &Chunk) {
        let Ok(mut said) = self.said.lock() else {
            return;
        };
        let last = self.segments.len().saturating_sub(MOST_SEGMENTS_BEFORE);
        let texts: Vec<_> = self.segments[last..]
            .iter()
            .map(|segment| segment.text.as_str())
            .collect();
        let sound = sound_in(&chunk.samples).map_or(chunk.samples.len(), |(_, end)| end);
        *said = Said {
            text: texts.join(" "),
            language: self.language.clone(),
            until: chunk.start_sample + sound as u64,
        };
    }

    /// Nothing more is transcribed.
    fn fail(&mut self, error: String) {
        self.failed = GIVE_UP_AFTER;
        self.error = Some(error);
    }

    fn into_outcome(self, samples: u64) -> Outcome {
        let main = most_said(&self.letters);
        let languages = languages_by(self.letters);
        Outcome {
            text: self
                .segments
                .iter()
                .map(|segment| segment.text.as_str())
                .collect::<Vec<_>>()
                .join(" "),
            segments: self.segments,
            language: main.or(self.language),
            languages,
            in_english: self.translated && !self.others,
            error: self.error,
            duration_ms: samples * 1000 / SAMPLE_RATE,
        }
    }
}

/// A short sentence. With fewer letters, a language can be a mistake, or be a
/// "hello" in a text of another.
const LETTERS_OF_A_LANGUAGE: usize = 20;

/// How much text there is, in letters of an alphabet. A sign that stands for a
/// syllable or a word counts as the letters it would take: a sentence of ten
/// Chinese signs is no "hello".
fn letters(text: &str) -> usize {
    text.chars()
        .filter(|sign| sign.is_alphabetic())
        .map(|sign| match sign {
            // Chinese signs, also in Japanese.
            '\u{3400}'..='\u{4dbf}'
            | '\u{4e00}'..='\u{9fff}'
            | '\u{f900}'..='\u{faff}'
            | '\u{20000}'..='\u{3ffff}' => 4,
            // Korean.
            '\u{ac00}'..='\u{d7a3}' => 3,
            // Amharic, and the syllables of Japanese.
            '\u{1200}'..='\u{137f}' | '\u{3040}'..='\u{30ff}' => 2,
            _ => 1,
        })
        .sum()
}

/// The language most was said in, however little that is: the last words can be
/// a goodbye in another one.
fn most_said(letters: &[(String, usize)]) -> Option<String> {
    let counted = letters.iter().filter(|(_, letters)| *letters > 0);
    // Of two with as much, the first one that was heard.
    counted
        .rev()
        .max_by_key(|(_, letters)| *letters)
        .map(|(language, _)| language.clone())
}

/// The languages of a recording by how much was said in each, the main one
/// first. Nothing when it has only one.
fn languages_by(mut letters: Vec<(String, usize)>) -> Vec<String> {
    letters.retain(|(_, letters)| *letters >= LETTERS_OF_A_LANGUAGE);
    if letters.len() < 2 {
        return vec![];
    }
    letters.sort_by_key(|(_, letters)| std::cmp::Reverse(*letters));
    letters.into_iter().map(|(language, _)| language).collect()
}

/// What a finished recording produced.
#[derive(Debug)]
pub struct Outcome {
    pub text: String,
    pub segments: Vec<WhisperSegment>,
    /// The main one, if there are several.
    pub language: Option<String>,
    /// All of them, when it has more than one.
    pub languages: Vec<String>,
    /// The text is what was said in them, in English.
    pub in_english: bool,
    /// The first transcription failure. The audio is on disk either way.
    pub error: Option<String>,
    pub duration_ms: u64,
}

/// Where the sound of a recording is while it is made.
enum Sound {
    /// 16-bit mono PCM after a WAV header.
    File(File),
    /// Of a dictation that must not leave a file, not even after a crash.
    Memory(Arc<Mutex<Vec<i16>>>),
}

/// A chunk that waits in the recording's file. The worker reads its samples
/// when it gets to it, so a slow engine never piles audio up in memory.
struct Job {
    start_sample: u64,
    samples: usize,
    pauses: Pauses,
}

/// The next chunk to transcribe. When the engine has fallen behind, chunks
/// that follow one another are joined up to `joined` samples: it takes about
/// as long for 20 seconds of audio as for two chunks of 3.
fn next_job(queue: &mpsc::Receiver<Job>, held: &mut Option<Job>, joined: usize) -> Option<Job> {
    let mut job = held.take().or_else(|| queue.recv().ok())?;
    while let Ok(next) = queue.try_recv() {
        let follows = next.start_sample == job.start_sample + job.samples as u64;
        if !follows || job.samples + next.samples > joined {
            *held = Some(next);
            break;
        }
        job.pauses.join(job.samples, &next.pauses);
        job.samples += next.samples;
    }
    Some(job)
}

fn read_chunk(sound: &mut Sound, job: &Job) -> std::io::Result<Chunk> {
    let samples = match sound {
        Sound::File(file) => {
            file.seek(SeekFrom::Start(44 + job.start_sample * 2))?;
            let mut bytes = vec![0u8; job.samples * 2];
            file.read_exact(&mut bytes)?;
            samples_of(&bytes)
        }
        Sound::Memory(all) => {
            let start = job.start_sample as usize;
            all.lock()
                .ok()
                .and_then(|all| all.get(start..start + job.samples).map(<[i16]>::to_vec))
                .ok_or(std::io::ErrorKind::UnexpectedEof)?
        }
    };
    Ok(Chunk {
        start_sample: job.start_sample,
        samples,
        silent: false,
        pauses: job.pauses.clone(),
    })
}

/// One recording in progress: writes the WAV file as audio arrives and
/// transcribes on a worker thread, so appending audio never waits for the
/// engine.
pub struct Recorder {
    sound: Sound,
    samples: u64,
    synced: u64,
    chunker: Chunker,
    jobs: Option<mpsc::Sender<Job>>,
    worker: Option<thread::JoinHandle<Transcript>>,
    abandoned: Arc<AtomicBool>,
    said: Arc<Mutex<Said>>,
    previews: Option<Previews>,
}

/// The piece that is still being spoken.
pub struct Open {
    pub start_sample: u64,
    pub samples: Vec<i16>,
    pauses: Pauses,
}

/// Transcribes the open piece and shows its words, unless it is stopped.
pub type Previewer = Box<dyn FnMut(&Open, &Said, Stop<'_>) + Send>;

/// Shorter pieces say too little.
const PREVIEW_FROM: usize = SAMPLE_RATE as usize;
/// Words that are shown while they are spoken come this often.
const PREVIEW_EVERY: u64 = 9 * SAMPLE_RATE / 10;
/// A card that takes longer for one is too slow: the piece that must be
/// transcribed would wait for it. Not the first time, for once can be chance.
const SLOW_PREVIEW: Duration = Duration::from_millis(500);

struct Previews {
    open: mpsc::Sender<Open>,
    /// The length of the recording at the last one.
    offered: u64,
    /// The recording has ended.
    over: Arc<AtomicBool>,
}

impl Previews {
    /// On a thread of its own: the pieces that count never wait in line
    /// behind a preview.
    fn begin(mut show: Previewer, said: Arc<Mutex<Said>>) -> Self {
        let (open, offers) = mpsc::channel::<Open>();
        let over = Arc::new(AtomicBool::new(false));
        let is_over = Arc::clone(&over);
        thread::spawn(move || {
            let mut shown = 0;
            let mut slow = 0;
            while let Ok(mut open) = offers.recv() {
                while let Ok(newer) = offers.try_recv() {
                    open = newer;
                }
                let sound = sound_in(&open.samples).map_or(0, |(_, end)| end);
                let until = open.start_sample + sound as u64;
                // Nothing was said since the last one.
                if until <= shown || is_silent(&open.samples, QUIET_SILENCE_RMS) {
                    continue;
                }
                let Ok(said) = said.lock().map(|said| said.clone()) else {
                    return;
                };
                let started = Instant::now();
                show(&open, &said, &|| is_over.load(Ordering::SeqCst));
                shown = until;
                slow += usize::from(started.elapsed() > SLOW_PREVIEW);
                if slow > 1 {
                    return;
                }
            }
        });
        Self {
            open,
            offered: 0,
            over,
        }
    }

    fn offer(&mut self, recorded: u64, chunker: &Chunker) {
        if chunker.pending.len() < PREVIEW_FROM || recorded - self.offered < PREVIEW_EVERY {
            return;
        }
        self.offered = recorded;
        // It fails once the card turned out to be too slow.
        let _ = self.open.send(Open {
            start_sample: chunker.start,
            samples: chunker.pending.clone(),
            pauses: Pauses {
                before: chunker.paused,
                within: vec![],
            },
        });
    }
}

impl Drop for Previews {
    fn drop(&mut self) {
        self.over.store(true, Ordering::SeqCst);
    }
}

impl Recorder {
    pub fn begin(
        wav_path: &Path,
        transcribe: Transcriber,
        on_partial: PartialSink,
        pace: impl Into<Pace>,
    ) -> Result<Self, String> {
        let Pace {
            joined,
            gives_way,
            silence,
            stopped: abandoned,
            in_memory,
        } = pace.into();
        let (sound, mut saved) = if in_memory {
            let all = Arc::<Mutex<Vec<i16>>>::default();
            (Sound::Memory(Arc::clone(&all)), Sound::Memory(all))
        } else {
            let failed = |e: std::io::Error| format!("Cannot save recording: {e}");
            let mut file = File::create(wav_path).map_err(failed)?;
            file.write_all(&wav_header(0)).map_err(failed)?;
            let saved = File::open(wav_path).map_err(failed)?;
            (Sound::File(file), Sound::File(saved))
        };
        let (jobs, queue) = mpsc::channel::<Job>();
        let cancelled = Arc::clone(&abandoned);
        let said = Arc::<Mutex<Said>>::default();
        let says = Arc::clone(&said);
        let worker = thread::spawn(move || {
            super::local_engine::stop_with(Arc::clone(&cancelled));
            // The engine asks once more when it is this recording's turn.
            super::local_engine::give_way_while(gives_way);
            let mut transcript = Transcript {
                said: says,
                ..Transcript::new(transcribe, on_partial)
            };
            let mut held = None;
            while let Some(job) = next_job(&queue, &mut held, joined) {
                while gives_way() && !cancelled.load(Ordering::SeqCst) {
                    thread::sleep(WAY_CHECK);
                }
                if cancelled.load(Ordering::SeqCst) {
                    transcript.fail(INTERRUPTED.into());
                    break;
                }
                match read_chunk(&mut saved, &job) {
                    Ok(chunk) => transcript.add(&chunk),
                    Err(error) => transcript.fail(format!("Cannot read recording: {error}")),
                }
            }
            transcript
        });
        Ok(Self {
            sound,
            samples: 0,
            synced: 0,
            chunker: Chunker {
                silence,
                ..Chunker::default()
            },
            jobs: Some(jobs),
            worker: Some(worker),
            abandoned,
            said,
            previews: None,
        })
    }

    /// Shows the words of the open piece while they are spoken.
    fn show_open_piece(&mut self, show: Previewer) {
        self.previews = Some(Previews::begin(show, Arc::clone(&self.said)));
    }

    /// Adds little-endian 16-bit samples, as the web layer sends them.
    /// Returns the length recorded so far in milliseconds.
    #[cfg(test)]
    pub fn append(&mut self, pcm: &[u8]) -> Result<u64, String> {
        if pcm.len() & 1 == 1 {
            return Err(INVALID_MONO_PCM.into());
        }
        self.append_samples(&samples_of(pcm))
    }

    /// Adds 16 kHz mono samples. Returns the length recorded so far in
    /// milliseconds.
    pub fn append_samples(&mut self, samples: &[i16]) -> Result<u64, String> {
        if samples.is_empty() {
            return Err(INVALID_MONO_PCM.into());
        }
        if self.samples >= MAX_SAMPLES {
            return Err(FOUR_HOURS.into());
        }
        self.write(samples)?;
        Ok(self.recorded_ms())
    }

    /// Adds the last samples of a recording, which the four-hour limit has
    /// already let in: the end of audio a converter was still holding.
    fn append_last(&mut self, samples: &[i16]) -> Result<(), String> {
        if samples.is_empty() {
            return Ok(());
        }
        self.write(samples)
    }

    fn write(&mut self, samples: &[i16]) -> Result<(), String> {
        match &mut self.sound {
            Sound::File(file) => {
                let pcm: Vec<u8> = samples.iter().flat_map(|s| s.to_le_bytes()).collect();
                file.write_all(&pcm)
                    .map_err(|e| format!("Cannot save recording: {e}"))?;
            }
            Sound::Memory(all) => all
                .lock()
                .map_err(|_| "Speech engine unavailable")?
                .extend_from_slice(samples),
        }
        self.samples += samples.len() as u64;
        if self.samples - self.synced >= HEADER_SYNC_SAMPLES {
            self.sync_header()?;
        }
        for chunk in self.chunker.push(samples) {
            self.send(chunk);
        }
        if let Some(previews) = &mut self.previews {
            previews.offer(self.samples, &self.chunker);
        }
        Ok(())
    }

    /// The length recorded so far, in milliseconds.
    pub fn recorded_ms(&self) -> u64 {
        self.samples * 1000 / SAMPLE_RATE
    }

    fn send(&self, chunk: Chunk) {
        // Silence is not worth the engine's time, and its samples are
        // already in the file: only the position travels.
        if chunk.silent {
            return;
        }
        if let Some(jobs) = &self.jobs {
            // The worker only goes away once the recording is abandoned.
            let _ = jobs.send(Job {
                start_sample: chunk.start_sample,
                samples: chunk.samples.len(),
                pauses: chunk.pauses,
            });
        }
    }

    /// Keeps the file a valid WAV at any moment, so an interrupted recording
    /// can still be played and transcribed again.
    fn sync_header(&mut self) -> Result<(), String> {
        let write = |file: &mut File, samples: u64| -> std::io::Result<()> {
            file.seek(SeekFrom::Start(0))?;
            file.write_all(&wav_header(samples))?;
            file.seek(SeekFrom::End(0))?;
            Ok(())
        };
        if let Sound::File(file) = &mut self.sound {
            write(file, self.samples).map_err(|e| format!("Cannot save recording: {e}"))?;
        }
        self.synced = self.samples;
        Ok(())
    }

    /// Transcribes what is left and waits for the worker to catch up.
    pub fn finish(mut self) -> Result<Outcome, String> {
        self.previews = None;
        if let Some(chunk) = self.chunker.finish() {
            self.send(chunk);
        }
        self.sync_header()?;
        if let Sound::File(file) = &self.sound {
            file.sync_all()
                .map_err(|e| format!("Cannot save recording: {e}"))?;
        }
        drop(self.jobs.take());
        let transcript = self
            .worker
            .take()
            .ok_or("Speech engine unavailable")?
            .join()
            .map_err(|_| INTERRUPTED)?;
        Ok(transcript.into_outcome(self.samples))
    }

    /// Stops without transcribing what is still queued.
    pub fn abandon(mut self) {
        self.previews = None;
        self.abandoned.store(true, Ordering::SeqCst);
        drop(self.jobs.take());
        let _ = self.sync_header();
    }
}

pub const INTERRUPTED: &str = "Processing was interrupted. Retry this recording.";
const INVALID_MONO_PCM: &str = "Invalid 16-bit mono PCM audio or sample rate.";
const INVALID_PCM: &str = "Invalid 16-bit PCM audio or frame size.";
pub const FOUR_HOURS: &str = "The recording reached the four-hour limit.";
const FORMAT_CHANGED: &str = "The audio format changed during the recording.";

fn samples_of(pcm: &[u8]) -> Vec<i16> {
    pcm.as_chunks::<2>()
        .0
        .iter()
        .map(|pair| i16::from_le_bytes(*pair))
        .collect()
}

/// How a live recording is kept.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Quality {
    /// 16 kHz mono, what the speech engine works with.
    Speech,
    /// A 48 kHz Opus copy of one or two channels as well, which replaces the
    /// working WAV once the recording is finished.
    High,
}

impl Quality {
    /// "speech" (the default) or "high".
    pub fn parse(value: Option<&str>) -> Result<Self, String> {
        match value {
            None | Some("speech") => Ok(Self::Speech),
            Some("high") => Ok(Self::High),
            Some(_) => Err("Invalid recording quality.".into()),
        }
    }
}

/// The high-quality copy is tuned for any sound, not only speech, at these
/// rates: about 44 MB an hour in stereo and 29 MB in mono.
const HIGH_BITRATE_STEREO: i32 = 96_000;
const HIGH_BITRATE_MONO: i32 = 64_000;

/// The audio of a recording in progress: its working 16 kHz mono WAV and,
/// for a high-quality recording, the Opus copy written beside it
/// (`{id}.hq.opus`). Each piece goes to both as it arrives.
///
/// The copy is optional. Should it fail to be started, written or ended (a
/// full disk, say), it is removed, and the recording goes on in the WAV,
/// which then stays as its audio, as in speech quality.
pub struct LiveAudio {
    wav: PathBuf,
    high_path: PathBuf,
    opus: PathBuf,
    quality: Quality,
    recorder: Recorder,
    /// Made with the first piece, whose format every later piece must have.
    converter: Option<Converter>,
    high: Option<compact_audio::OpusWriter<File>>,
    /// The longest a recording may be, in 16 kHz samples.
    limit: u64,
}

impl LiveAudio {
    pub fn begin(
        directory: &Path,
        id: &str,
        quality: Quality,
        transcribe: Transcriber,
        on_partial: PartialSink,
        pace: impl Into<Pace>,
    ) -> Result<Self, String> {
        let wav = directory.join(format!("{id}.wav"));
        let recorder = Recorder::begin(&wav, transcribe, on_partial, pace)?;
        Ok(Self {
            wav,
            high_path: directory.join(format!("{id}.hq.opus")),
            opus: directory.join(format!("{id}.opus")),
            quality,
            recorder,
            converter: None,
            high: None,
            limit: MAX_SAMPLES,
        })
    }

    /// Adds interleaved samples in `format`. The first piece fixes the
    /// format; every later one must have it and hold whole frames. Returns
    /// the length recorded so far in milliseconds.
    pub fn append(&mut self, format: PcmFormat, samples: &[i16]) -> Result<u64, String> {
        let channels = usize::from(format.channels);
        if samples.is_empty() || !samples.len().is_multiple_of(channels) {
            return Err(invalid_pcm(format).into());
        }
        self.take_format(format)?;
        let Some(converter) = self.converter.as_mut() else {
            return Err(FORMAT_CHANGED.into());
        };
        // Counted on the speech engine's samples, before anything of this
        // piece is written, so the copy never holds more than the WAV.
        if converter.speech_length() >= self.limit {
            return Err(FOUR_HOURS.into());
        }
        let converted = converter.push(samples)?;
        self.write_high(&converted.high);
        if !converted.speech.is_empty() {
            self.recorder.append_samples(&converted.speech)?;
        }
        Ok(self.recorder.recorded_ms())
    }

    /// Fixes the format with the first piece, and starts the high-quality
    /// copy then, when it has the channels to know.
    fn take_format(&mut self, format: PcmFormat) -> Result<(), String> {
        if let Some(converter) = &self.converter {
            return if converter.format() == format {
                Ok(())
            } else {
                Err(FORMAT_CHANGED.into())
            };
        }
        let converter = Converter::new(format, self.quality == Quality::High)?;
        let channels = converter.high_channels();
        self.converter = Some(converter);
        if let Some(channels) = channels {
            let bitrate = if channels == 2 {
                HIGH_BITRATE_STEREO
            } else {
                HIGH_BITRATE_MONO
            };
            match compact_audio::OpusWriter::create(
                &self.high_path,
                HIGH_RATE,
                channels,
                bitrate,
                opus::Application::Audio,
            ) {
                Ok(high) => self.high = Some(high),
                Err(error) => self.drop_high(&error),
            }
        }
        Ok(())
    }

    /// Adds 48 kHz audio to the high-quality copy, while there is one.
    fn write_high(&mut self, samples: &[i16]) {
        if samples.is_empty() {
            return;
        }
        if let Some(Err(error)) = self.high.as_mut().map(|high| high.write(samples)) {
            self.drop_high(&error);
        }
    }

    /// Gives up the high-quality copy after `error`: the copy is removed and
    /// the recording goes on in the WAV, which then stays as its audio.
    fn drop_high(&mut self, error: &str) {
        // Closed before it is removed: Windows keeps open files.
        drop(self.high.take());
        remove_high(&self.high_path, error);
        if let Some(converter) = self.converter.as_mut() {
            converter.drop_high();
        }
    }

    /// What the converter still holds goes to the copy and the WAV.
    fn flush(&mut self) -> Result<(), String> {
        let Some(converter) = self.converter.as_mut() else {
            return Ok(());
        };
        let rest = converter.finish()?;
        self.write_high(&rest.high);
        self.recorder.append_last(&rest.speech)
    }

    /// Transcribes what is left and waits for the engine. A complete
    /// high-quality copy then takes the WAV's place. Should the rename fail,
    /// the WAV stays, with the whole recording, and the copy left beside it
    /// is taken up later (see `compact_audio::compress`). Without a complete
    /// copy, the WAV is the recording.
    pub fn finish(mut self) -> Result<Outcome, String> {
        self.flush()?;
        let outcome = self.recorder.finish()?;
        if end_high(self.high.take(), &self.high_path)
            && fs::rename(&self.high_path, &self.opus).is_ok()
        {
            // Left behind, the WAV is removed by the next compression.
            let _ = fs::remove_file(&self.wav);
        }
        Ok(outcome)
    }

    /// Stops without transcribing what is still queued. The WAV stays, and
    /// a high-quality copy is completed beside it, to take its place later
    /// as a copy a crash left would.
    pub fn abandon(mut self) {
        let _ = self.flush();
        self.recorder.abandon();
        end_high(self.high.take(), &self.high_path);
    }

    /// Stops and removes the high-quality copy. The caller removes the rest.
    pub fn cancel(mut self) {
        self.recorder.abandon();
        // Closed before it is removed: Windows keeps open files.
        drop(self.high.take());
        let _ = fs::remove_file(&self.high_path);
    }
}

/// Ends the high-quality copy `high` at `path`, if there still is one.
/// Returns whether it is complete, every piece of the recording in it; one
/// that cannot be ended is removed.
fn end_high(high: Option<compact_audio::OpusWriter<File>>, path: &Path) -> bool {
    match high.map(compact_audio::OpusWriter::finish) {
        Some(Ok(_)) => true,
        Some(Err(error)) => {
            remove_high(path, &error);
            false
        }
        None => false,
    }
}

/// Removes a high-quality copy that could not be written, closed already.
fn remove_high(path: &Path, error: &str) {
    let _ = fs::remove_file(path);
    line("high-quality copy stopped").error(error).write();
}

fn invalid_pcm(format: PcmFormat) -> &'static str {
    if format.channels == 1 {
        INVALID_MONO_PCM
    } else {
        INVALID_PCM
    }
}

/// Transcribes a saved recording chunk by chunk, however long it is and
/// whichever format it is kept in.
fn transcribe_saved(
    audio_path: &Path,
    silence: f32,
    transcribe: Transcriber,
    on_partial: PartialSink,
) -> Result<Outcome, String> {
    let samples = saved_samples(audio_path)?;
    transcribe_samples(samples, Pieces::new(silence), transcribe, on_partial)
}

type Samples = Box<dyn Iterator<Item = Result<i16, String>>>;

/// The sound of a saved recording, whichever format it is kept in.
fn saved_samples(audio_path: &Path) -> Result<Samples, String> {
    if compact_audio::is_compressed(audio_path) {
        return Ok(Box::new(compact_audio::open(audio_path)?));
    }
    // Counts the last seconds of a recording cut off by a crash, which its
    // header was not brought up to date with.
    let reader = compact_audio::open_wav(audio_path)?;
    let spec = reader.spec();
    if spec.channels != 1
        || u64::from(spec.sample_rate) != SAMPLE_RATE
        || spec.bits_per_sample != 16
        || spec.sample_format != hound::SampleFormat::Int
    {
        return Err("Local speech requires mono 16 kHz PCM audio.".into());
    }
    Ok(Box::new(reader.into_samples::<i16>().map(|sample| {
        sample.map_err(|e| format!("Invalid WAV audio: {e}"))
    })))
}

fn transcribe_samples(
    samples: impl Iterator<Item = Result<i16, String>>,
    mut pieces: Pieces,
    transcribe: Transcriber,
    on_partial: PartialSink,
) -> Result<Outcome, String> {
    let mut transcript = Transcript::new(transcribe, on_partial);
    let mut block = Vec::with_capacity(SAMPLE_RATE as usize);
    let mut total = 0u64;
    for sample in samples {
        block.push(sample?);
        if block.len() == SAMPLE_RATE as usize {
            total += block.len() as u64;
            for piece in pieces.push(&block) {
                transcript.add(&piece);
            }
            block.clear();
        }
    }
    total += block.len() as u64;
    let last = pieces.push(&block);
    for piece in last.into_iter().chain(pieces.finish()) {
        transcript.add(&piece);
    }
    if total == 0 {
        return Err("No audio was recorded.".into());
    }
    Ok(transcript.into_outcome(total))
}

/// What stays of a dictation into another app once its text is there.
#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
enum Keep {
    #[default]
    All,
    /// The text, without the sound.
    Text,
    Nothing,
    /// It goes into a password field: nothing at any time, also when it fails.
    #[serde(skip)]
    Secret,
}

impl Keep {
    /// How long a recording that could not be transcribed waits for a retry.
    fn wait_for_retry(self) -> Option<Duration> {
        match self {
            Self::All => None,
            Self::Text => Some(Duration::from_secs(24 * 3600)),
            Self::Nothing => Some(Duration::from_secs(3600)),
            Self::Secret => Some(Duration::ZERO),
        }
    }
}

/// How the user wants dictations to work. The page tells it at the start and
/// at each change.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct DictationOptions {
    /// The languages the user speaks; any when there are none.
    languages: Vec<String>,
    /// Whether the user whispers or speaks very softly.
    quiet_voice: bool,
    /// Whether the speech model writes down in English what is said.
    in_english: bool,
    keep: Keep,
    /// Frees the speech model after so many minutes without use; 0 for never.
    free_model_after: u32,
    /// The words of a dictation into another app are shown nowhere while they
    /// are spoken.
    hides_words: bool,
}

static OPTIONS: Mutex<Option<DictationOptions>> = Mutex::new(None);

fn options() -> DictationOptions {
    OPTIONS
        .lock()
        .ok()
        .and_then(|options| options.clone())
        .unwrap_or_default()
}

/// Whether anything of a dictation stays. A user who wants that nothing does
/// also finds nothing of it in the earlier states of a note. Nothing, too, as
/// long as the page has not said what the user wants.
pub(crate) fn keeps_something() -> bool {
    OPTIONS.lock().is_ok_and(|options| {
        options
            .as_ref()
            .is_some_and(|options| matches!(options.keep, Keep::All | Keep::Text))
    })
}

/// The languages of the user as the engine names them, each once.
fn known_languages(languages: &[String]) -> Vec<String> {
    let mut known: Vec<String> = vec![];
    for language in languages {
        let code = language
            .split(['-', '_'])
            .next()
            .unwrap_or_default()
            .trim()
            .to_lowercase();
        if super::local_engine::knows_language(&code) && !known.contains(&code) {
            known.push(code);
        }
    }
    known
}

/// Sets how dictations work, from the next one on.
#[tauri::command(async)]
pub fn set_dictation_options(
    app: tauri::AppHandle,
    options: DictationOptions,
) -> Result<(), String> {
    let options = DictationOptions {
        languages: known_languages(&options.languages),
        ..options
    };
    super::local_engine::free_after(&app, options.free_model_after);
    *OPTIONS.lock().map_err(|_| "Speech engine unavailable")? = Some(options);
    forget_old_failures(&app);
    Ok(())
}

/// Opens the page of the system that says which apps may use the microphone.
#[tauri::command(async)]
pub fn open_microphone_settings() -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let page = "ms-settings:privacy-microphone";
    #[cfg(target_os = "macos")]
    let page = "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone";
    #[cfg(any(target_os = "windows", target_os = "macos"))]
    let opening = super::diagnostics::opened_by_system(page.as_ref()).spawn();
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let opening: std::io::Result<()> = Err(std::io::ErrorKind::Unsupported.into());
    opening
        .map(|_| ())
        .map_err(|_| "The microphone settings of the system could not be opened.".into())
}

/// The recordings that failed while the user wants no recordings, and when
/// each of them goes. Kept in a file, so that it also happens after a restart.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
struct Waiting {
    id: String,
    until_ms: u64,
}

static WAITING: Mutex<()> = Mutex::new(());

fn waiting_file(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("failed-dictations.json"))
}

fn read_waiting(path: &Path) -> Vec<Waiting> {
    let mut waiting: Vec<Waiting> = fs::read(path)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default();
    // Files are removed by these names.
    waiting.retain(|one| local_history::valid_id(&one.id).is_ok());
    waiting
}

fn write_waiting(path: &Path, waiting: &[Waiting]) -> Result<(), String> {
    if waiting.is_empty() {
        return match fs::remove_file(path) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.to_string()),
            _ => Ok(()),
        };
    }
    let bytes = serde_json::to_vec(waiting).map_err(|e| e.to_string())?;
    fs::write(path, bytes).map_err(|e| e.to_string())
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |time| time.as_millis() as u64)
}

/// Splits what waits into what is over by `now` and what still waits.
fn over_by(waiting: Vec<Waiting>, now: u64) -> (Vec<Waiting>, Vec<Waiting>) {
    waiting.into_iter().partition(|one| one.until_ms <= now)
}

/// Removes the recording `id` after `wait`, unless it is transcribed by then,
/// or leaves it alone again.
fn forget_after(app: &tauri::AppHandle, id: &str, wait: Option<Duration>) {
    let Ok(_one_at_a_time) = WAITING.lock() else {
        return;
    };
    let Ok(path) = waiting_file(app) else { return };
    let mut waiting = read_waiting(&path);
    waiting.retain(|one| one.id != id);
    waiting.extend(wait.map(|wait| Waiting {
        id: id.to_owned(),
        until_ms: now_ms().saturating_add(wait.as_millis() as u64),
    }));
    if let Err(error) = write_waiting(&path, &waiting) {
        line("a failed dictation may stay in the library")
            .error(&error)
            .write();
    }
}

/// What stays of a recording that failed, once its time is over. Of one that
/// was understood in part, the text. One that the user has transcribed since,
/// in the library, is a note like any other, but without its sound where the
/// user keeps none of a dictation.
fn stays_when_over(record: Option<&local_history::Capture>, keep: Keep) -> Stays {
    match record {
        Some(record) if record.error.is_none() && keep == Keep::All => Stays::Everything,
        Some(record) if record.error.is_none() || record.transcript.is_some() => Stays::Text,
        _ => Stays::Nothing,
    }
}

/// Removes the failed recordings whose time is over (see `stays_when_over`).
pub fn forget_old_failures(app: &tauri::AppHandle) {
    let Ok(_one_at_a_time) = WAITING.lock() else {
        return;
    };
    let Ok(path) = waiting_file(app) else { return };
    let (over, mut waits) = over_by(read_waiting(&path), now_ms());
    // One that is still recorded stays on the list, should the app crash.
    let (live, over): (Vec<_>, Vec<_>) = over.into_iter().partition(|one| is_live(&one.id));
    waits.extend(live);
    if over.is_empty() {
        return;
    }
    let Ok(directory) = local_history::directory(app) else {
        return;
    };
    for Waiting { id, .. } in &over {
        let record = local_history::read_record(&directory, id);
        match stays_when_over(record.as_ref(), options().keep) {
            Stays::Text => remove_sound(&directory, id),
            Stays::Nothing => {
                let _ = local_history::discard(app, id);
            }
            Stays::Everything | Stays::Waits => {}
        }
    }
    let _ = write_waiting(&path, &waits);
}

/// Removes the sound of a recording whose text is kept.
fn remove_sound(directory: &Path, id: &str) {
    let _ = local_history::remove_sound(directory, id);
}

/// What stays of one of `waiting_to_go` that the user deletes: as much as
/// would once its time is over.
pub fn stays_of_waiting(record: Option<&local_history::Capture>) -> Stays {
    stays_when_over(record, options().keep)
}

/// The recordings that only stay for a retry: the user keeps no sound of a
/// dictation, or nothing at all.
pub fn waiting_to_go(app: &tauri::AppHandle) -> Vec<String> {
    let Ok(_one_at_a_time) = WAITING.lock() else {
        return vec![];
    };
    waiting_file(app)
        .map(|path| read_waiting(&path).into_iter().map(|one| one.id).collect())
        .unwrap_or_default()
}

// ── Commands ──────────────────────────────────────────────────────────

struct Live {
    id: String,
    record: local_history::Capture,
    audio: LiveAudio,
    /// Keeps the WAV from being compressed while it is still being written.
    hold: compact_audio::Hold,
    source: Source,
    keep: Keep,
    /// The speech model is asked for what it means in English.
    in_english: bool,
    took_over: TookOver,
}

/// Where the sound of a recording comes from.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Source {
    /// Somebody who dictates and waits for the text.
    Dictation,
    /// The sound of the computer, or a microphone that records for longer.
    Device,
    /// A file, which can wait.
    File,
    /// Both sides of a call. They are kept in `calls`, not in `LIVE`.
    Call,
}

/// What a command answers when its recording has ended or was replaced.
pub const NOT_IN_PROGRESS: &str = "This recording is no longer in progress.";

/// The recordings in progress: one from a device and one from a file at most.
/// The microphone is a single device, so a second recording replaces a first
/// that was never finished.
static LIVE: Mutex<Vec<Live>> = Mutex::new(Vec::new());

/// Whether somebody dictates or waits for the last words. A file that is
/// transcribed meanwhile stops until then, so it never makes them wait for
/// more than the chunk it is at.
fn dictating() -> bool {
    LIVE.lock()
        .is_ok_and(|live| live.iter().any(|live| live.source == Source::Dictation))
        || FINISHING.lock().is_ok_and(|finishing| {
            finishing
                .iter()
                .any(|finishing| finishing.source == Source::Dictation)
        })
}

/// Whether anything is recorded or transcribed.
pub fn is_busy() -> bool {
    calls::is_on()
        || LIVE.lock().is_ok_and(|live| !live.is_empty())
        || FINISHING
            .lock()
            .is_ok_and(|finishing| !finishing.is_empty())
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PartialEvent {
    capture_id: String,
    segments: Vec<WhisperSegment>,
    #[serde(skip_serializing_if = "Option::is_none")]
    language: Option<String>,
}

fn partial_sink(app: &tauri::AppHandle, id: &str) -> PartialSink {
    let app = app.clone();
    let capture_id = id.to_owned();
    Box::new(move |segments, language| {
        let _ = app.emit(
            "capture-partial",
            PartialEvent {
                capture_id: capture_id.clone(),
                segments: segments.to_vec(),
                language: language.map(str::to_owned),
            },
        );
    })
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PreviewEvent {
    capture_id: String,
    /// Where the piece starts. A piece that was transcribed since replaces
    /// what is shown of it.
    start_ms: u64,
    text: String,
}

/// Shows what the open piece says so far. The text is provisional: it is not
/// kept, and nothing waits for it.
fn local_previewer(
    language: Option<String>,
    model_path: PathBuf,
    dictation: bool,
    in_english: bool,
    show: impl Fn(u64, String) + Send + 'static,
) -> Previewer {
    let DictationOptions {
        languages,
        quiet_voice,
        ..
    } = options();
    let quiet = quiet_voice && dictation;
    let in_english = in_english && super::model_file::translates(&model_path);
    let chosen = SpokenLanguage::expect(language.filter(|l| l != "auto"), &languages, None).known;
    let changes = chosen.is_none() && can_change(&languages, &model_path);
    Box::new(move |open, said, stop| {
        let mut audio = as_floats(&open.samples);
        if quiet {
            make_louder(&mut audio);
        }
        let heard = Heard {
            language: chosen.clone().or_else(|| said.language.clone()),
            among: languages.clone(),
            change: if changes {
                open.pauses.change()
            } else {
                Change::Nowhere
            },
            in_english,
            quiet,
            before: said.before(open.start_sample, &open.samples),
            names: NAMES.take(),
            ..Default::default()
        };
        let Some(result) = super::local_engine::preview(&model_path, &audio, &heard, stop) else {
            return;
        };
        // The user still speaks: no sentence is over.
        let text = joining::open_end(&result.text);
        if !stop() && !text.is_empty() {
            show(open.start_sample * 1000 / SAMPLE_RATE, text.to_owned());
        }
    })
}

/// Sends each preview of a recording as a `capture-preview` event.
fn preview_sink(app: &tauri::AppHandle, id: &str) -> impl Fn(u64, String) + Send + 'static {
    let (app, capture_id) = (app.clone(), id.to_owned());
    move |start_ms, text| {
        let _ = app.emit(
            "capture-preview",
            PreviewEvent {
                capture_id: capture_id.clone(),
                start_ms,
                text,
            },
        );
    }
}

/// What is transcribed: that decides how loud it has to be, and what a word or
/// two of an unknown language are taken for.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Utterance {
    Recording,
    Dictation,
    /// A dictation from the library. What was said long ago says nothing about
    /// the language of the next one, nor the other way round.
    OldDictation,
}

impl Utterance {
    fn may_be_quiet(self) -> bool {
        self != Self::Recording
    }

    /// It is in a row with the last dictation, and the next one with it.
    fn is_in_a_row(self) -> bool {
        self == Self::Dictation
    }
}

/// What transcribes each chunk: a speech service when one is named, otherwise
/// the local engine. Both are checked here, before any audio is recorded.
/// The local engine takes over from a service that does not answer; the second
/// value then says so.
fn transcriber(
    app: &tauri::AppHandle,
    language: Option<String>,
    model_path: Option<String>,
    provider: Option<String>,
    model: Option<String>,
    said: Utterance,
    in_english: bool,
) -> Result<(Transcriber, TookOver), String> {
    let language = language.filter(|l| !l.trim().is_empty() && l != "auto");
    let took_over = TookOver::default();
    let Some(provider) = provider.filter(|p| is_online(Some(p))) else {
        let model_path = super::local_engine::resolve_model(app, model_path)?;
        // Loaded while the user speaks, should it not be yet.
        super::local_engine::warm(app, model_path.clone());
        return Ok((
            local_transcriber(language, model_path, said, in_english),
            took_over,
        ));
    };
    let service = Service::choose(
        &provider,
        &model.unwrap_or_default(),
        language.clone(),
        options().languages,
    )?;
    let here = super::local_engine::resolve_model(app, model_path)
        .or_else(|_| super::local_engine::resolve_model(app, None))
        .ok()
        .filter(|model| can_take_over(model, language.as_deref(), &options().languages));
    // A saved recording is sent at once: there is no time to find out before.
    let unreachable = if said == Utterance::Dictation {
        let (app, here) = (app.clone(), here.clone());
        service.greet(move || {
            if let Some(model_path) = here {
                super::local_engine::warm(&app, model_path);
            }
        })
    } else {
        Arc::default()
    };
    let local = here.map(|model_path| -> LocalModel {
        Box::new(move |all_english| {
            Ok(local_transcriber(
                language,
                model_path,
                said,
                in_english && all_english,
            ))
        })
    });
    Ok((
        speech_services::transcriber(service, local, unreachable, took_over.clone()),
        took_over,
    ))
}

/// Whether a local model is of any help when a service does not answer: it has
/// to hear the language that was chosen, or one of those the user speaks. If it
/// does not, the user is better told what is wrong with the service.
fn can_take_over(model: &Path, language: Option<&str>, languages: &[String]) -> bool {
    let hears = |code: &str| super::local_engine::hears(model, Some(code));
    match language {
        Some(language) => hears(language),
        None => languages.is_empty() || languages.iter().any(|code| hears(code)),
    }
}

/// The language to put down for a recording that begins: the chosen one, if
/// what hears it is told. A local model that takes none may hear another.
fn language_told(
    app: &tauri::AppHandle,
    language: Option<String>,
    model_path: Option<String>,
    provider: Option<&str>,
) -> Option<String> {
    let model = (!is_online(provider))
        .then(|| super::local_engine::resolve_model(app, model_path).ok())
        .flatten();
    told_to(model.as_deref(), language)
}

fn told_to(model: Option<&Path>, language: Option<String>) -> Option<String> {
    language.filter(|_| model.is_none_or(super::model_file::takes_hints))
}

/// Transcribes with a local model that was checked. In a dictation, a word or
/// two are taken to be in the language of the one before. `in_english` writes
/// down what it means, if the model can do that.
fn local_transcriber(
    language: Option<String>,
    model_path: PathBuf,
    said: Utterance,
    in_english: bool,
) -> Transcriber {
    let DictationOptions {
        languages,
        quiet_voice,
        ..
    } = options();
    let quiet = quiet_voice && said.may_be_quiet();
    let in_english = in_english && super::model_file::translates(&model_path);
    let changes = language.is_none() && can_change(&languages, &model_path);
    // An engine that finds the language out by itself never says which one it
    // was, so a guess would never be put right.
    let guesses = said.is_in_a_row() && super::model_file::takes_hints(&model_path);
    let recent = guesses.then(recent_language).flatten();
    let mut spoken = SpokenLanguage::expect(language, &languages, recent);
    Box::new(move |samples: &[i16]| {
        let mut audio = as_floats(samples);
        if quiet {
            make_louder(&mut audio);
        }
        let change = CHANGE.take();
        let clue = match spoken.known {
            Some(_) => LanguageClue::Clear,
            None => speech::language_clue(&speech::voiced_frames(&audio)),
        };
        let heard = Heard {
            language: spoken
                .of_chunk(clue)
                .or_else(|| MOSTLY.with_borrow(Clone::clone)),
            among: languages.clone(),
            change: if changes { change } else { Change::Nowhere },
            in_english,
            quiet,
            before: BEFORE.take(),
            names: NAMES.take(),
            ..Default::default()
        };
        let result = super::local_engine::transcribe_samples(&model_path, &audio, &heard)?;
        let learned = if changes && spoken.known.is_some() {
            spoken.change(&result)
        } else {
            spoken.learn(clue, &result)
        };
        if learned && said.is_in_a_row() {
            remember_language(spoken.known.clone().or(spoken.likely.clone()));
        }
        Ok(result)
    })
}

/// Whether somebody can go from one language to another in a recording: the
/// user speaks several, and the model tells which one it hears.
fn can_change(languages: &[String], model_path: &Path) -> bool {
    languages.len() > 1 && super::model_file::takes_hints(model_path)
}

/// The language of a recording, found out while it is transcribed.
struct SpokenLanguage {
    /// Chosen by the user, or detected in enough speech to be sure of it.
    known: Option<String>,
    /// What a word or two are taken for.
    likely: Option<String>,
}

impl SpokenLanguage {
    /// What is known before anything is said: the language that was `chosen`,
    /// or the only one the user speaks. Otherwise the `recent` one is likely,
    /// if it is one of theirs.
    fn expect(chosen: Option<String>, languages: &[String], recent: Option<String>) -> Self {
        let only = match languages {
            [only] => Some(only.clone()),
            _ => None,
        };
        Self {
            known: chosen.or(only),
            likely: recent.filter(|recent| languages.is_empty() || languages.contains(recent)),
        }
    }

    /// The language to transcribe a chunk in; the engine detects it when this
    /// is `None`.
    fn of_chunk(&self, clue: LanguageClue) -> Option<String> {
        self.known.clone().or_else(|| {
            (clue == LanguageClue::Weak)
                .then(|| self.likely.clone())
                .flatten()
        })
    }

    /// Goes on in the language of a chunk that was clearly in another one.
    fn change(&mut self, result: &WhisperResult) -> bool {
        let changed = result.language.is_some()
            && result.language != self.known
            && !result.text.trim().is_empty();
        if changed {
            self.known.clone_from(&result.language);
        }
        changed
    }

    /// Takes in the language of a chunk. Tells whether what is known or likely
    /// has changed.
    fn learn(&mut self, clue: LanguageClue, result: &WhisperResult) -> bool {
        if self.known.is_some() || (result.text.trim().is_empty() && result.segments.is_empty()) {
            return false;
        }
        let Some(language) = result.language.as_ref().filter(|l| !l.trim().is_empty()) else {
            return false;
        };
        match clue {
            LanguageClue::Clear => {
                self.known = Some(language.clone());
                true
            }
            // Not enough to rely on, but enough to doubt what was likely.
            LanguageClue::Fair
                if self
                    .likely
                    .as_ref()
                    .is_some_and(|likely| likely != language) =>
            {
                self.likely = None;
                true
            }
            _ => false,
        }
    }
}

/// The language last detected in a dictation.
static RECENT_LANGUAGE: Mutex<Option<String>> = Mutex::new(None);

fn recent_language() -> Option<String> {
    RECENT_LANGUAGE.lock().ok()?.clone()
}

fn remember_language(language: Option<String>) {
    if let Ok(mut recent) = RECENT_LANGUAGE.lock() {
        *recent = language;
    }
}

/// An online speech model, when one is named.
fn is_online(provider: Option<&str>) -> bool {
    provider.is_some_and(|provider| !provider.is_empty() && provider != "local")
}

fn finished(
    record: &mut local_history::Capture,
    outcome: Outcome,
) -> Result<WhisperResult, String> {
    record.duration_ms = outcome.duration_ms;
    record.language = outcome.language.clone().or(record.language.take());
    record.local.languages.clone_from(&outcome.languages);
    record.local.in_english = outcome.in_english.then_some(true);
    record.local.in_progress = None;
    match outcome.error {
        Some(error) => {
            // Keep what was understood before the failure; retry redoes it all.
            record.transcript = (!outcome.text.is_empty()).then_some(outcome.text);
            record.segments = outcome.segments;
            record.error = Some(error.clone());
            Err(error)
        }
        None => {
            record.transcript = Some(outcome.text.clone());
            record.segments = outcome.segments.clone();
            record.error = None;
            Ok(WhisperResult {
                text: outcome.text,
                segments: outcome.segments,
                language: outcome.language,
                languages: outcome.languages,
                in_english: outcome.in_english,
                capture_id: Some(record.id.clone()),
            })
        }
    }
}

/// What the page gets when a recording is finished.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Finished {
    #[serde(flatten)]
    pub result: WhisperResult,
    /// Why a part of the text is missing. The recording is kept for a retry.
    #[serde(skip_serializing_if = "Option::is_none")]
    problem: Option<String>,
    /// The user wants no record of it, and there is none.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    not_kept: bool,
    /// The chosen speech service did not answer, and the local model did it.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    took_over: bool,
}

impl From<WhisperResult> for Finished {
    /// All of it was understood, and is in the library.
    fn from(result: WhisperResult) -> Self {
        Self {
            result,
            problem: None,
            not_kept: false,
            took_over: false,
        }
    }
}

/// Somebody waits for the text of a recording: a piece that failed does not
/// take the others along.
fn finished_with_gaps(
    record: &mut local_history::Capture,
    outcome: Outcome,
) -> Result<Finished, String> {
    let interrupted = outcome.error.as_deref() == Some(INTERRUPTED);
    let understood = WhisperResult {
        text: outcome.text.clone(),
        segments: outcome.segments.clone(),
        language: outcome.language.clone(),
        languages: outcome.languages.clone(),
        in_english: outcome.in_english,
        capture_id: Some(record.id.clone()),
    };
    match finished(record, outcome) {
        Err(problem) if !interrupted && !understood.text.trim().is_empty() => Ok(Finished {
            problem: Some(problem),
            ..understood.into()
        }),
        result => result.map(Finished::from),
    }
}

/// The title a file's recording gets: its name, without the ending.
fn title_of_file(name: &str) -> Option<String> {
    let name = name.rsplit(['/', '\\']).next().unwrap_or(name).trim();
    let title: String = name
        .rsplit_once('.')
        .map_or(name, |(start, _)| start)
        .trim()
        .chars()
        .filter(|letter| !letter.is_control())
        .take(120)
        .collect();
    (!title.is_empty()).then_some(title)
}

/// The record of a recording that begins, marked for retry until it ends
/// well. It says whether it is a dictation into another app, among the fields
/// that every synced device keeps as they are. Without that word nobody may
/// take it for a mere recording (see `ai_tools`).
pub(super) fn begun(
    id: &str,
    created_at_ms: u64,
    language: Option<String>,
    file: Option<&str>,
    into_app: Option<bool>,
) -> local_history::Capture {
    let dictated = if file.is_some() {
        Some(false)
    } else {
        into_app
    };
    local_history::Capture {
        id: id.to_owned(),
        created_at_ms,
        error: Some(INTERRUPTED.into()),
        language,
        title: file.and_then(title_of_file),
        extra: dictated
            .map(|dictated| ("dictated".to_owned(), dictated.into()))
            .into_iter()
            .collect(),
        local: local_history::Local {
            kind: match (file, into_app) {
                (Some(_), _) => Some("file".into()),
                (None, Some(true)) => Some("dictation".into()),
                (None, Some(false)) => Some("recording".into()),
                (None, None) => None,
            },
            ..Default::default()
        },
        ..Default::default()
    }
}

/// Whether a recording is translated, should the user want that: a dictation
/// into another app. A question to the assistant goes into none, and what
/// goes into a password field from its start stays as it was said.
fn is_translated(into_app: Option<bool>, forget: Option<bool>, secret: bool) -> bool {
    into_app == Some(true) && forget != Some(true) && !secret
}

/// Starts a live recording and returns its ID. `quality` is "speech" (the
/// default) or "high", which keeps a 48 kHz Opus copy of what is recorded.
/// `dictation` tells somebody at the microphone from the sound of the
/// computer. `file` is the name of the file the audio comes from, if it does:
/// it is transcribed beside a recording and gives way to a dictation.
/// `into_app` says whether what is said goes into another app, and `forget`
/// that nothing of it is kept, whatever the user keeps of a dictation: a
/// question to the assistant. With `secret` it goes into a password field, and
/// not even a file of its sound is made meanwhile. `spoken_start` are the
/// words that started it, when its sound begins with them: they are left out.
#[tauri::command(async)]
#[allow(clippy::too_many_arguments)] // They are the names the page sends.
pub fn capture_begin(
    app: tauri::AppHandle,
    language: Option<String>,
    model_path: Option<String>,
    provider: Option<String>,
    model: Option<String>,
    quality: Option<String>,
    dictation: Option<bool>,
    file: Option<String>,
    into_app: Option<bool>,
    forget: Option<bool>,
    secret: Option<bool>,
    spoken_start: Option<spoken_start::StartWords>,
) -> Result<String, String> {
    let secret = secret == Some(true);
    let quality = if secret {
        // The better copy would be a file.
        Quality::Speech
    } else {
        Quality::parse(quality.as_deref())?
    };
    // Only for a dictation: a recording of the Studio is made to be kept.
    let keep = if secret {
        Keep::Secret
    } else if forget == Some(true) {
        Keep::Nothing
    } else if into_app == Some(true) {
        options().keep
    } else {
        Keep::All
    };
    let source = match (&file, dictation) {
        (Some(_), _) => Source::File,
        (None, Some(true)) => Source::Dictation,
        _ => Source::Device,
    };
    if source == Source::Dictation {
        spoken_start::give_up();
    }
    // Only a dictation is translated, as with a text model. What the assistant
    // is asked, and what is recorded in the Studio, stay as they were said.
    let in_english = is_translated(into_app, forget, secret) && options().in_english;
    // An online model may give no timings: a longer chunk would blur them.
    let joined = if is_online(provider.as_deref()) {
        0
    } else {
        JOINED_CHUNK
    };
    // Somebody has to see the words, and the engine must be here.
    let shows_words = source != Source::File
        && !secret
        && !is_online(provider.as_deref())
        && !(into_app == Some(true) && options().hides_words);
    let model_for_words = shows_words
        .then(|| super::local_engine::resolve_model(&app, model_path.clone()).ok())
        .flatten();
    let told = language_told(
        &app,
        language.clone(),
        model_path.clone(),
        provider.as_deref(),
    );
    let (transcribe, took_over) = transcriber(
        &app,
        language.clone(),
        model_path,
        provider,
        model,
        if source == Source::Dictation {
            Utterance::Dictation
        } else {
            Utterance::Recording
        },
        in_english,
    )?;
    let transcribe = spoken_start::without(spoken_start.clone(), transcribe);
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?;
    let id = format!("{}-{}", now.as_nanos(), std::process::id());
    let directory = local_history::directory(&app)?;
    let mut record = begun(&id, now.as_millis() as u64, told, file.as_deref(), into_app);
    // Its sound begins with them whenever it is written down again.
    record.local.start_words.clone_from(&spoken_start);
    let hold = compact_audio::hold(&id);
    let show = model_for_words.map(|model| {
        let sink = preview_sink(&app, &id);
        let show: Box<dyn Fn(u64, String) + Send> = match spoken_start {
            Some(words) => Box::new(words.out_of_preview(sink)),
            None => Box::new(sink),
        };
        local_previewer(
            language.clone(),
            model,
            source == Source::Dictation,
            in_english,
            show,
        )
    });
    let mut audio = LiveAudio::begin(
        &directory,
        &id,
        quality,
        transcribe,
        partial_sink(&app, &id),
        Pace {
            joined,
            gives_way: if source == Source::File {
                dictating
            } else {
                || false
            },
            silence: if source == Source::Dictation {
                silence_of_dictations()
            } else {
                SILENCE_RMS
            },
            stopped: Arc::default(),
            in_memory: secret,
        },
    )?;
    if let Some(show) = show {
        audio.recorder.show_open_piece(show);
    }
    if keep == Keep::Nothing {
        // Written should it fail. Until then, this removes what a crash
        // would leave.
        forget_after(&app, &id, keep.wait_for_retry());
    } else if !secret {
        local_history::write_record(&app, &mut record)?;
    }
    let previous = {
        let mut live = LIVE.lock().map_err(|_| "Speech engine unavailable")?;
        let previous = take_same_kind(&mut live, source);
        live.push(Live {
            id: id.clone(),
            record,
            audio,
            hold,
            source,
            keep,
            in_english,
            took_over,
        });
        previous
    };
    if let Some(previous) = previous {
        // Never finished (the window was reloaded, say). Its audio stays in
        // the library, marked for retry.
        previous.audio.abandon();
    }
    Ok(id)
}

/// Ends what the page recorded before it was loaded anew. Nobody can end that
/// any more, and a call would wait for such a dictation from then on.
#[tauri::command(async)]
pub fn capture_left_behind(window: tauri::WebviewWindow) {
    if window.label() == "main" {
        leave_behind(tauri::Manager::app_handle(&window));
    }
}

/// Its sound stays in the library, marked for retry. Returns whether anything
/// was being recorded, or still written down. A file is neither.
pub fn leave_behind(app: &tauri::AppHandle) -> bool {
    let left = LIVE
        .lock()
        .map(|mut live| take_without_page(&mut live))
        .unwrap_or_default();
    let written_down = FINISHING
        .lock()
        .map(|mut finishing| lose_page(&mut finishing))
        .unwrap_or_default();
    let any = left.iter().any(|one| one.keep != Keep::Secret) || !written_down.is_empty();
    for (id, keep) in written_down {
        if keep == Keep::Nothing {
            // Sonolect itself may end before its last words are there.
            if let Err(error) = save_until_it_ends(app, &id) {
                line("problem").error(&error).write();
            }
        }
    }
    for one in left {
        if one.source == Source::Device {
            // It comes without the page, and would come for hours.
            super::system_audio::stop_system_audio_capture();
        }
        let Live {
            mut record,
            audio,
            keep,
            ..
        } = one;
        audio.abandon();
        if let Err(error) = save_for_the_library(app, &mut record, keep) {
            line("problem").error(&error).write();
        }
        if let Some(wait) = keep.wait_for_retry().filter(|_| keep != Keep::Secret) {
            forget_after(app, &record.id, Some(wait));
        }
    }
    any
}

/// Marks the recordings whose last words are being written down: nobody waits
/// for them any more. Returns those that the user finds in the library, and
/// how they are kept. Nothing stays of a password, nor of a dictation that was
/// cancelled, and one whose text is there already may be gone by now.
fn lose_page(finishing: &mut [Finishing]) -> Vec<(String, Keep)> {
    finishing
        .iter_mut()
        .filter(|one| one.keep != Keep::Secret && one.stage != Stage::Cancelled)
        .filter(|one| one.keep != Keep::Nothing || one.stage != Stage::Saving)
        .filter_map(|one| {
            one.page_gone = true;
            (one.source != Source::File).then(|| (one.id.clone(), one.keep))
        })
        .collect()
}

/// Of a dictation of which nothing is to stay, only the sound is there while
/// its last words are written down. Without a page it waits in the library
/// like one that failed, for as long.
fn save_until_it_ends(app: &tauri::AppHandle, id: &str) -> Result<(), String> {
    if local_history::read_record(&local_history::directory(app)?, id).is_some() {
        return Ok(());
    }
    let mut record = begun(id, cancelled::made_at_ms(id), None, None, Some(true));
    save_for_the_library(app, &mut record, Keep::Nothing)?;
    forget_after(app, id, Keep::Nothing.wait_for_retry());
    Ok(())
}

/// Takes out what nobody can end once the page is gone. A file goes on.
fn take_without_page(live: &mut Vec<Live>) -> Vec<Live> {
    live.extract_if(.., |live| live.source != Source::File)
        .collect()
}

/// Adds audio to the live recording. The raw IPC body is interleaved 16-bit
/// PCM, 16 kHz mono unless `x-sonolect-rate` and `x-sonolect-channels` say
/// otherwise; the recording's ID travels in `x-sonolect-capture`. Returns
/// the recorded length in milliseconds.
#[tauri::command(async)]
pub fn capture_append(request: tauri::ipc::Request<'_>) -> Result<u64, String> {
    let id = super::ipc_audio::header(&request, "x-sonolect-capture").unwrap_or_default();
    let format = super::ipc_audio::pcm_format(&request)?;
    let pcm = super::ipc_audio::pcm_chunk(&request)?;
    if pcm.len() & 1 == 1 {
        return Err(invalid_pcm(format).into());
    }
    append_live(&id, format, &samples_of(&pcm))
}

/// Adds interleaved samples in `format` to the live recording, from the
/// window or a native source (system audio). Returns the recorded length in
/// milliseconds.
pub fn append_live(id: &str, format: PcmFormat, samples: &[i16]) -> Result<u64, String> {
    let mut live = LIVE.lock().map_err(|_| "Speech engine unavailable")?;
    match live.iter_mut().find(|live| live.id == id) {
        Some(live) => live.audio.append(format, samples),
        None => Err(NOT_IN_PROGRESS.into()),
    }
}

/// How the recording `id` is kept, while it is in progress.
pub fn live_quality(id: &str) -> Option<Quality> {
    LIVE.lock().ok().and_then(|live| {
        live.iter()
            .find(|live| live.id == id)
            .map(|live| live.audio.quality)
    })
}

/// The IDs of the recordings in progress, of those that end without a trace,
/// of calls whose last words are being written down and of dictations that
/// were cancelled: the library does not know them.
pub fn live_ids() -> Vec<String> {
    let mut ids: Vec<String> = LIVE
        .lock()
        .map(|live| live.iter().map(|live| live.id.clone()).collect())
        .unwrap_or_default();
    if let Ok(finishing) = FINISHING.lock() {
        ids.extend(
            finishing
                .iter()
                .filter(|finishing| ends_without_trace(finishing.keep))
                .map(|finishing| finishing.id.clone()),
        );
    }
    ids.extend(cancelled::ids());
    ids.extend(calls::ids());
    ids
}

/// Whether the library never gets to know a recording that ends well.
fn ends_without_trace(keep: Keep) -> bool {
    matches!(keep, Keep::Nothing | Keep::Secret)
}

pub fn is_live(id: &str) -> bool {
    live_ids().iter().any(|live| live == id)
}

/// Takes out the recording a new one from `source` replaces.
fn take_same_kind(live: &mut Vec<Live>, source: Source) -> Option<Live> {
    let is_file = source == Source::File;
    live.iter()
        .position(|live| (live.source == Source::File) == is_file)
        .map(|index| live.swap_remove(index))
}

fn take_live(id: &str) -> Result<Live, String> {
    let mut live = LIVE.lock().map_err(|_| "Speech engine unavailable")?;
    live.iter()
        .position(|live| live.id == id)
        .map(|index| live.swap_remove(index))
        .ok_or_else(|| NOT_IN_PROGRESS.into())
}

/// A recording whose last words are being transcribed.
struct Finishing {
    id: String,
    source: Source,
    keep: Keep,
    /// See `Live`: one that is brought back is written down in the same way.
    in_english: bool,
    /// The words that started it, when its sound begins with them.
    start_words: Option<spoken_start::StartWords>,
    /// Ends its transcription.
    abandoned: Arc<AtomicBool>,
    stage: Stage,
    /// The page that waited for its text was lost.
    page_gone: bool,
    /// It has been in the library since it failed, and is tried once more.
    /// Cancelled, it stays there as it was.
    again: bool,
}

impl Finishing {
    fn new(id: &str, source: Source, keep: Keep, abandoned: &Arc<AtomicBool>) -> Self {
        Self {
            id: id.to_owned(),
            source,
            keep,
            in_english: false,
            start_words: None,
            abandoned: Arc::clone(abandoned),
            stage: Stage::Transcribing,
            page_gone: false,
            again: false,
        }
    }
}

/// How far a recording that ends has come.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Stage {
    Transcribing,
    /// Cancelled, and may be brought back: nothing of it is saved now.
    Cancelled,
    /// Its text is there. It is too late to cancel it.
    Saving,
}

static FINISHING: Mutex<Vec<Finishing>> = Mutex::new(Vec::new());

/// Ends the live recording and returns its full transcript.
#[tauri::command]
pub async fn capture_finish(app: tauri::AppHandle, id: String) -> Result<Finished, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let live = take_live(&id)?;
        if let Ok(mut finishing) = FINISHING.lock() {
            let abandoned = &live.audio.recorder.abandoned;
            finishing.push(Finishing {
                in_english: live.in_english,
                start_words: live.record.local.start_words.clone(),
                ..Finishing::new(&id, live.source, live.keep, abandoned)
            });
        }
        let result = finish_live(&app, live);
        has_ended(&app, &id);
        result
    })
    .await
    .map_err(|e| e.to_string())?
}

/// It is in the library from now on, or was removed. When the page that waited
/// for it is gone, the one there is now has listed the library too early.
fn has_ended(app: &tauri::AppHandle, id: &str) {
    if take_ended(id) {
        let _ = app.emit("library-changed", ());
    }
}

/// Returns whether its page was lost.
fn take_ended(id: &str) -> bool {
    FINISHING.lock().is_ok_and(|mut finishing| {
        let ended = finishing.iter().any(|one| one.id == id && one.page_gone);
        finishing.retain(|one| one.id != id);
        ended
    })
}

/// How long somebody spoke, and then waited for the text.
fn note_end(source: Source, outcome: &Outcome, waited: Duration) {
    let what = match source {
        Source::Dictation => "dictation",
        Source::Device => "recording",
        Source::File => "file",
        Source::Call => "call",
    };
    let done = line(what)
        .number("speech_ms", outcome.duration_ms)
        .ms("wait_ms", waited);
    match &outcome.error {
        // An online service can have its own words in it.
        Some(error) => done.own_words(error),
        None => done,
    }
    .write();
}

fn finish_live(app: &tauri::AppHandle, live: Live) -> Result<Finished, String> {
    // `_hold` lasts until the record is written.
    let Live {
        id: _,
        record,
        audio,
        hold: _hold,
        source,
        keep,
        in_english: _,
        took_over,
    } = live;
    let asked = Instant::now();
    let outcome = audio.finish().inspect_err(|error| {
        line("recording lost").error(error).write();
    })?;
    note_end(source, &outcome, asked.elapsed());
    conclude(app, record, outcome, source, keep, &took_over)
}

/// It goes into a password field, as it turned out after it had begun: nothing
/// of it stays, whatever becomes of it.
#[tauri::command(async)]
pub fn capture_secret(app: tauri::AppHandle, id: String) -> Result<(), String> {
    local_history::valid_id(&id)?;
    // Should the app crash now, the next start removes it.
    forget_after(&app, &id, Keep::Secret.wait_for_retry());
    if !will_be_removed(&id) {
        remove_all_of(&app, &id)?;
    }
    Ok(())
}

/// Marks a recording that is made or written down as one of which nothing
/// stays. False when its end was already too far for that.
fn will_be_removed(id: &str) -> bool {
    if let Ok(mut live) = LIVE.lock() {
        if let Some(one) = live.iter_mut().find(|live| live.id == id) {
            one.keep = Keep::Secret;
            return true;
        }
    }
    FINISHING.lock().is_ok_and(|mut finishing| {
        finishing
            .iter_mut()
            .find(|finishing| finishing.id == id)
            .is_some_and(|one| {
                one.keep = Keep::Secret;
                one.stage != Stage::Saving
            })
    })
}

/// What is kept of a recording that ends, as it is known by now, and whether
/// the page that waited for it is gone.
fn keep_by_now(id: &str, keep: Keep) -> (Keep, bool) {
    FINISHING
        .lock()
        .ok()
        .and_then(|finishing| {
            let one = finishing.iter().find(|finishing| finishing.id == id)?;
            Some((one.keep, one.page_gone))
        })
        .unwrap_or((keep, false))
}

/// What becomes of a recording that has ended.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Stays {
    Everything,
    /// The text, without the sound.
    Text,
    Nothing,
    /// It is in the library as one that failed, for as long as `keep` says.
    Waits,
}

/// `complete`: all of it was understood. Without a page, nobody has got the
/// text of which nothing was to stay: it waits then.
fn what_stays(keep: Keep, complete: bool, page_gone: bool) -> Stays {
    match keep {
        Keep::Secret => Stays::Nothing,
        Keep::Nothing if complete && !page_gone => Stays::Nothing,
        Keep::Text if complete => Stays::Text,
        Keep::All if complete => Stays::Everything,
        _ => Stays::Waits,
    }
}

fn remove_all_of(app: &tauri::AppHandle, id: &str) -> Result<(), String> {
    local_history::discard(app, id)?;
    forget_after(app, id, None);
    Ok(())
}

/// Saves the record of a recording that ended, unless the user deleted it
/// meanwhile. Returns whether it was saved.
fn save_for_the_library(
    app: &tauri::AppHandle,
    record: &mut local_history::Capture,
    keep: Keep,
) -> Result<bool, String> {
    if keep == Keep::Secret {
        remove_all_of(app, &record.id)?;
        return Ok(false);
    }
    if keep != Keep::Nothing {
        return local_history::write_record_if_kept(app, record);
    }
    // Nothing of it is on the disk until something goes wrong. Without its
    // text, it is not sent to the other devices either.
    record.transcript = None;
    record.segments.clear();
    local_history::write_record(app, record)?;
    Ok(true)
}

/// Saves what came of a recording, as much of it as the user keeps.
fn conclude(
    app: &tauri::AppHandle,
    mut record: local_history::Capture,
    outcome: Outcome,
    source: Source,
    keep: Keep,
    took_over: &TookOver,
) -> Result<Finished, String> {
    let id = record.id.clone();
    if !cancelled::can_be_saved(&id) {
        return Err(INTERRUPTED.into());
    }
    let (keep, page_gone) = keep_by_now(&id, keep);
    if outcome.duration_ms == 0 {
        local_history::discard(app, &id)?;
        return Err("No audio was recorded.".into());
    }
    let mut result = if source == Source::File {
        finished(&mut record, outcome).map(Finished::from)
    } else {
        finished_with_gaps(&mut record, outcome)
    };
    if took_over.happened() {
        record.local.took_over = Some(true);
        if let Ok(done) = &mut result {
            done.took_over = true;
        }
    }
    let complete = result.as_ref().is_ok_and(|done| done.problem.is_none());
    let stays = what_stays(keep, complete, page_gone);
    if stays == Stays::Nothing {
        remove_all_of(app, &id)?;
        if let Ok(done) = &mut result {
            done.result.capture_id = None;
            done.not_kept = true;
        }
        return result;
    }
    if complete && stays == Stays::Waits {
        record.error = Some(INTERRUPTED.into());
    }
    if !save_for_the_library(app, &mut record, keep)? {
        // Taken from LIVE, the note is listed, so the user can delete it
        // while its last words are transcribed. It then stays deleted.
        if let Ok(done) = &mut result {
            done.result.capture_id = None;
        }
        return result;
    }
    match stays {
        Stays::Waits => {
            if let Some(wait) = keep.wait_for_retry() {
                forget_after(app, &id, Some(wait));
            }
        }
        Stays::Text => remove_sound(&local_history::directory(app)?, &id),
        Stays::Everything | Stays::Nothing => {}
    }
    result
}

/// Stops the live recording and throws its audio away. One that is being
/// finished only skips what is still to be transcribed, so that the next
/// dictation does not wait for it; `capture_finish` then says that it was
/// interrupted.
///
/// With `undo`, a dictation stays on this computer for some seconds, unknown
/// to the library, so that it can be brought back (see `cancelled`). Returns
/// whether it does.
#[tauri::command(async)]
pub fn capture_cancel(
    app: tauri::AppHandle,
    id: String,
    undo: Option<bool>,
) -> Result<bool, String> {
    let undo = undo == Some(true);
    if let Ok(mut finishing) = FINISHING.lock() {
        if let Some(finishing) = finishing.iter_mut().find(|finishing| finishing.id == id) {
            if finishing.again {
                again::give_up(finishing);
                return Ok(false);
            }
            let kept = undo
                && finishing.stage == Stage::Transcribing
                && cancelled::keep(&app, &id, finishing.keep, finishing.in_english, || {
                    finishing.start_words.clone()
                });
            if kept {
                finishing.stage = Stage::Cancelled;
            }
            // One whose text is there already is left to end by itself.
            if kept || !undo {
                finishing.abandoned.store(true, Ordering::SeqCst);
            }
            return Ok(kept);
        }
    }
    let live = take_live(&id)?;
    if undo
        && live.source == Source::Dictation
        && cancelled::keep(&app, &id, live.keep, live.in_english, || {
            live.record.local.start_words.clone()
        })
    {
        live.audio.abandon();
        return Ok(true);
    }
    live.audio.cancel();
    local_history::discard(&app, &live.id)?;
    Ok(false)
}

/// The level under which a dictation is silent for this user.
fn silence_of_dictations() -> f32 {
    if options().quiet_voice {
        QUIET_SILENCE_RMS
    } else {
        SILENCE_RMS
    }
}

/// `finished`, for a recording that was transcribed again. One that had failed
/// is not done when nothing was heard in it: it can be tried once more, with
/// another model.
fn finished_again(
    record: &mut local_history::Capture,
    outcome: Outcome,
) -> Result<WhisperResult, String> {
    let before = record.error.take();
    let heard = !outcome.text.trim().is_empty();
    let result = finished(record, outcome);
    if result.is_ok() && !heard && before.is_some() {
        record.transcript = None;
        record.error = before;
    }
    result
}

/// Transcribes a saved recording again, in chunks, whatever its length.
pub fn retranscribe(
    app: &tauri::AppHandle,
    id: &str,
    model_path: Option<String>,
    language: Option<String>,
    provider: Option<String>,
    model: Option<String>,
) -> Result<WhisperResult, String> {
    let directory = local_history::directory(app)?;
    let _hold = compact_audio::hold(id);
    // Audio whose record could not be read gets a new one. A note that the
    // user deletes while this runs stays deleted.
    let record = local_history::read_record(&directory, id);
    let had_record = record.is_some();
    let dictated = record.as_ref().is_some_and(|record| record.is_dictation());
    let start_words = record.and_then(|record| record.local.start_words);
    let told = language_told(
        app,
        language.clone(),
        model_path.clone(),
        provider.as_deref(),
    );
    let wav = compact_audio::audio_file(&directory, id)
        .unwrap_or_else(|| directory.join(format!("{id}.wav")));
    let is_call = calls::has_sides(&directory, id);
    let total = if is_call {
        calls::length_ms(&directory, id) * SAMPLE_RATE / 1000
    } else {
        compact_audio::length(&wav).unwrap_or(0)
    };
    let (outcome, took_over) = attempt::run(app, id, total, |watch| {
        if is_call {
            return calls::transcribe_again(
                app, &directory, id, language, model_path, provider, model, watch,
            );
        }
        let (said, silence) = if dictated {
            (Utterance::OldDictation, silence_of_dictations())
        } else {
            (Utterance::Recording, SILENCE_RMS)
        };
        let (transcribe, took_over) =
            transcriber(app, language, model_path, provider, model, said, false)?;
        let transcribe = spoken_start::without(start_words, transcribe);
        let outcome = saved_samples(&wav).and_then(|samples| {
            let samples = watch.follow(samples);
            transcribe_samples(
                samples,
                Pieces::new(silence),
                transcribe,
                partial_sink(app, id),
            )
        });
        Ok((outcome, took_over))
    })?;
    // Read again now: a change that came through sync while this ran stays.
    local_history::change_record(
        app,
        id,
        || {
            (!had_record).then(|| local_history::Capture {
                id: id.to_owned(),
                created_at_ms: modified_ms(&wav),
                language: told,
                ..Default::default()
            })
        },
        |record| match outcome {
            Ok(outcome) => {
                record.local.took_over = took_over.happened().then_some(true);
                finished_again(record, outcome)
            }
            Err(error) => {
                record.error = Some(error.clone());
                Err(error)
            }
        },
    )?
    .unwrap_or_else(|| Err(local_history::NOT_IN_LIBRARY.into()))
}

fn modified_ms(path: &Path) -> u64 {
    fs::metadata(path)
        .and_then(|metadata| metadata.modified())
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|time| time.as_millis() as u64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex as TestMutex;

    fn transcribe_file(
        audio_path: &Path,
        transcribe: Transcriber,
        on_partial: PartialSink,
    ) -> Result<Outcome, String> {
        transcribe_saved(audio_path, SILENCE_RMS, transcribe, on_partial)
    }

    /// A 220 Hz tone, loud enough to count as speech.
    fn speech(seconds: f32) -> Vec<i16> {
        (0..(seconds * SAMPLE_RATE as f32) as usize)
            .map(|i| ((i as f32 * 220.0 * std::f32::consts::TAU / 16000.0).sin() * 8000.0) as i16)
            .collect()
    }

    fn silence(seconds: f32) -> Vec<i16> {
        vec![0; (seconds * SAMPLE_RATE as f32) as usize]
    }

    fn pcm(samples: &[i16]) -> Vec<u8> {
        samples.iter().flat_map(|s| s.to_le_bytes()).collect()
    }

    /// Answers each chunk with one segment that names its length.
    fn fake_engine() -> Transcriber {
        Box::new(|samples| {
            let ms = samples.len() as u64 * 1000 / SAMPLE_RATE;
            Ok(WhisperResult {
                text: String::new(),
                segments: vec![WhisperSegment {
                    start_ms: 100,
                    end_ms: ms + 5000,
                    text: format!("{ms} ms"),
                    ..Default::default()
                }],
                language: Some("en".into()),
                ..Default::default()
            })
        })
    }

    fn collector() -> (Arc<TestMutex<Vec<WhisperSegment>>>, PartialSink) {
        let seen = Arc::new(TestMutex::new(vec![]));
        let sink = Arc::clone(&seen);
        (
            seen,
            Box::new(move |segments, _| sink.lock().unwrap().extend_from_slice(segments)),
        )
    }

    #[test]
    fn cuts_at_the_first_pause_after_the_minimum_length() {
        let mut chunker = Chunker::default();
        let mut audio = speech(4.0);
        audio.extend(silence(1.0));
        audio.extend(speech(1.0));
        let chunks = chunker.push(&audio);
        assert_eq!(chunks.len(), 1);
        let cut = chunks[0].samples.len();
        // Inside the pause, leaving a little silence on both sides.
        assert!(cut > 4 * 16000 && cut < 4 * 16000 + 8000, "{cut}");
        assert_eq!(chunks[0].start_sample, 0);
        assert!(!chunks[0].silent);
        let tail = chunker.finish().unwrap();
        assert_eq!(tail.start_sample, cut as u64);
        assert_eq!(cut + tail.samples.len(), audio.len());
        assert!(chunker.finish().is_none());
    }

    #[test]
    fn a_pause_before_the_minimum_length_does_not_cut() {
        let mut chunker = Chunker::default();
        let mut audio = speech(1.0);
        audio.extend(silence(0.5));
        audio.extend(speech(1.0));
        assert!(chunker.push(&audio).is_empty());
        // The next pause, after three seconds, does.
        let mut more = speech(1.0);
        more.extend(silence(0.5));
        assert_eq!(chunker.push(&more).len(), 1);
    }

    #[test]
    fn speech_without_a_pause_is_cut_before_the_engine_window() {
        let mut chunker = Chunker::default();
        let mut cut = 0;
        for _ in 0..60 {
            for chunk in chunker.push(&speech(0.5)) {
                assert!(chunk.samples.len() <= MAX_CHUNK);
                assert!(chunk.samples.len() >= 20 * 16000);
                assert_eq!(chunk.start_sample, cut);
                cut += chunk.samples.len() as u64;
            }
        }
        assert!(cut > 0);
    }

    #[test]
    fn long_silence_is_handed_over_as_silent_chunks() {
        let mut chunker = Chunker::default();
        let mut silent = 0;
        for _ in 0..40 {
            for chunk in chunker.push(&silence(0.5)) {
                assert!(chunk.silent);
                silent += chunk.samples.len();
            }
        }
        assert!(silent >= 17 * 16000, "{silent}");
        assert!(chunker.pending.len() < MIN_CHUNK);
    }

    #[test]
    fn a_click_is_not_worth_transcribing_and_a_short_word_is() {
        let mut click = silence(4.0);
        let mut noise = 0x2545_F491u32;
        for sample in &mut click[20_000..20_600] {
            noise ^= noise << 13;
            noise ^= noise >> 17;
            noise ^= noise << 5;
            *sample = (noise >> 18) as i16 - 8192;
        }
        assert!(is_silent(&click, SILENCE_RMS));
        let mut word = silence(4.0);
        word[20_000..22_000].copy_from_slice(&speech(0.125));
        assert!(!is_silent(&word, SILENCE_RMS));
    }

    #[test]
    fn only_a_word_or_two_borrow_the_language_of_the_last_dictation() {
        let heard = |text: &str, language: &str| WhisperResult {
            text: text.into(),
            segments: vec![],
            language: Some(language.into()),
            ..Default::default()
        };
        let mut spoken = SpokenLanguage {
            known: None,
            likely: Some("fr".into()),
        };
        assert_eq!(spoken.of_chunk(LanguageClue::Weak).as_deref(), Some("fr"));
        for clue in [
            LanguageClue::Fair,
            LanguageClue::Clear,
            LanguageClue::Unvoiced,
        ] {
            assert_eq!(spoken.of_chunk(clue), None);
        }
        // Nothing settles it but a sentence with words in it.
        assert!(!spoken.learn(LanguageClue::Weak, &heard("Oui.", "fr")));
        assert!(!spoken.learn(LanguageClue::Clear, &heard("", "nn")));
        assert_eq!(spoken.of_chunk(LanguageClue::Clear), None);
        assert!(spoken.learn(LanguageClue::Clear, &heard("Call me back.", "en")));
        assert!(!spoken.learn(LanguageClue::Clear, &heard("Merci.", "fr")));
        for clue in [LanguageClue::Weak, LanguageClue::Clear] {
            assert_eq!(spoken.of_chunk(clue).as_deref(), Some("en"));
        }
    }

    #[test]
    fn who_changes_the_language_goes_on_in_the_new_one() {
        let heard = |text: &str, language: Option<&str>| WhisperResult {
            text: text.into(),
            language: language.map(str::to_owned),
            ..Default::default()
        };
        let mut spoken = SpokenLanguage {
            known: Some("fr".into()),
            likely: None,
        };
        assert!(!spoken.change(&heard("Merci.", Some("fr"))));
        assert!(!spoken.change(&heard("", Some("en"))), "nothing was said");
        assert!(!spoken.change(&heard("Merci.", None)));
        assert!(spoken.change(&heard("Call me back.", Some("en"))));
        assert_eq!(spoken.of_chunk(LanguageClue::Weak).as_deref(), Some("en"));

        let codes = |codes: &[&str]| codes.iter().map(|c| (*c).to_owned()).collect::<Vec<_>>();
        let folder = tempfile::tempdir().unwrap();
        use crate::model_file::{tests::looks_like, Kind};
        let whisper = looks_like(Kind::Whisper, folder.path().join("whisper.bin"));
        let parakeet = looks_like(Kind::Parakeet, folder.path().join("parakeet.bin"));
        assert!(can_change(&codes(&["fr", "en"]), &whisper));
        assert!(!can_change(&codes(&["fr"]), &whisper), "nothing to change");
        assert!(!can_change(&[], &whisper), "any: as it was");
        assert!(
            !can_change(&codes(&["fr", "en"]), &parakeet),
            "it never says"
        );
    }

    #[test]
    fn one_slow_word_does_not_set_the_language_of_the_next_ones() {
        let heard = |text: &str, language: &str| WhisperResult {
            text: text.into(),
            segments: vec![],
            language: Some(language.into()),
            ..Default::default()
        };
        let mut spoken = SpokenLanguage {
            known: None,
            likely: Some("fr".into()),
        };
        assert!(!spoken.learn(LanguageClue::Fair, &heard("Merci beaucoup.", "fr")));
        assert_eq!(spoken.of_chunk(LanguageClue::Weak).as_deref(), Some("fr"));
        // A slow "Allô ?", taken for Arabic: neither is likely any more.
        assert!(spoken.learn(LanguageClue::Fair, &heard("Alo", "ar")));
        assert_eq!(spoken.known, None);
        assert_eq!(spoken.of_chunk(LanguageClue::Weak), None);
    }

    #[test]
    fn a_language_changes_at_a_pause_and_never_without_one() {
        let of = |chunks: Vec<Chunk>| -> Vec<_> {
            let voiced = chunks.into_iter().filter(|chunk| !chunk.silent);
            voiced.map(|chunk| chunk.pauses.change()).collect()
        };
        let mut chunker = Chunker::default();
        // Somebody who talks for 40 seconds, pauses, and goes on.
        let mut audio = speech(40.0);
        audio.extend(silence(1.0));
        audio.extend(speech(4.0));
        let mut chunks = vec![];
        for second in audio.chunks(16_000) {
            chunks.extend(chunker.push(second));
        }
        chunks.extend(chunker.finish());
        assert_eq!(
            of(chunks),
            [Change::AtStart, Change::Nowhere, Change::AtStart]
        );

        // Joined, they change where there was a pause.
        let mut pieces = Pieces::new(SILENCE_RMS);
        let mut audio = vec![];
        for seconds in [4.0, 5.0, 6.0] {
            audio.extend(speech(seconds));
            audio.extend(silence(1.0));
        }
        let mut found = pieces.push(&audio);
        found.extend(pieces.finish());
        let [joined] = &found[..] else {
            panic!("{} pieces", found.len());
        };
        assert_eq!(joined.pauses.change(), Change::Within);
        let apart: Vec<_> = joined.apart().collect();
        assert_eq!(apart.len(), 3);
        let mut end = joined.start_sample;
        for piece in &apart {
            assert_eq!(piece.start_sample, end);
            assert_eq!(piece.pauses.change(), Change::AtStart);
            end += piece.samples.len() as u64;
        }
        assert_eq!(end, joined.start_sample + joined.samples.len() as u64);

        // One that goes on without a pause stays with the one before.
        let flowing = Pauses::default();
        let mut pauses = Pauses {
            before: true,
            within: vec![],
        };
        pauses.join(100, &flowing);
        assert_eq!(pauses.change(), Change::AtStart);
    }

    #[test]
    fn joined_pieces_in_two_languages_are_heard_one_by_one() {
        let folder = tempfile::tempdir().unwrap();
        let wav = folder.path().join("7-1.wav");
        let mut audio = vec![];
        for _ in 0..3 {
            audio.extend(speech(5.0));
            audio.extend(silence(1.0));
        }
        fs::write(&wav, wav_bytes(&audio)).unwrap();
        let heard = Arc::new(TestMutex::new(vec![]));
        let hears = Arc::clone(&heard);
        let mut answers = [
            ("Elle arrive demain matin.", "fr"),
            ("She will be here tomorrow.", "en"),
            ("On ira la chercher \u{e0} la gare.", "fr"),
        ]
        .into_iter();
        let engine: Transcriber = Box::new(move |samples| {
            let change = CHANGE.take();
            let seconds = (samples.len() as u64 + SAMPLE_RATE / 2) / SAMPLE_RATE;
            hears.lock().unwrap().push((change, seconds));
            if change == Change::Within {
                return Ok(WhisperResult {
                    languages: vec!["fr".into(), "en".into()],
                    ..Default::default()
                });
            }
            let (text, language) = answers.next().unwrap();
            Ok(WhisperResult {
                text: text.into(),
                language: Some(language.into()),
                ..Default::default()
            })
        });
        let told = Arc::new(TestMutex::new(vec![]));
        let tell = Arc::clone(&told);
        let sink: PartialSink = Box::new(move |_, language| {
            tell.lock().unwrap().push(language.map(str::to_owned));
        });
        let outcome = transcribe_file(&wav, engine, sink).unwrap();
        let changes: Vec<_> = heard.lock().unwrap().iter().map(|(it, _)| *it).collect();
        assert_eq!(
            changes,
            [
                Change::Within,
                Change::AtStart,
                Change::AtStart,
                Change::AtStart
            ]
        );
        let lengths: Vec<_> = heard.lock().unwrap().iter().map(|(_, it)| *it).collect();
        assert_eq!(lengths[0], lengths[1..].iter().sum::<u64>());
        assert_eq!(outcome.segments.len(), 3);
        assert!(outcome.segments[1].start_ms > 5_000, "on the clock of all");
        assert_eq!(outcome.languages, ["fr", "en"], "the main one first");
        assert_eq!(outcome.language.as_deref(), Some("fr"));
        let told: Vec<_> = told.lock().unwrap().iter().flatten().cloned().collect();
        assert_eq!(told, ["fr"], "all of them at once");
        assert!(outcome.error.is_none());
    }

    #[test]
    fn a_saved_recording_is_written_down_without_the_words_that_started_it() {
        let folder = tempfile::tempdir().unwrap();
        let wav = folder.path().join("7-1.wav");
        let audio = [speech(5.0), silence(1.0), speech(5.0), silence(1.0)].concat();
        fs::write(&wav, wav_bytes(&audio)).unwrap();
        // In one language, and in two: then the pieces are heard one by one.
        for languages in [1, 2] {
            let mut answers = [
                "Hey Sonolect, elle arrive demain.",
                "Hey Sonolect is a name.",
            ]
            .into_iter();
            let engine: Transcriber = Box::new(move |_| {
                if CHANGE.take() == Change::Within && languages == 2 {
                    return Ok(WhisperResult {
                        languages: vec!["fr".into(), "en".into()],
                        ..Default::default()
                    });
                }
                let text = answers.next().unwrap_or_default();
                let language = if text.contains("name") { "en" } else { "fr" };
                Ok(WhisperResult {
                    text: text.into(),
                    language: Some(language.into()),
                    ..Default::default()
                })
            });
            let words = serde_json::from_str(r#"{"words":"Hey Sonolect"}"#).unwrap();
            let engine = spoken_start::without(Some(words), engine);
            let outcome = transcribe_file(&wav, engine, Box::new(|_, _| ())).unwrap();
            assert!(
                outcome.text.starts_with("Elle arrive demain."),
                "{languages}: {}",
                outcome.text
            );
            if languages == 2 {
                assert!(outcome.text.ends_with("Hey Sonolect is a name."));
            }
        }
    }

    #[test]
    fn joined_pieces_that_are_in_one_language_after_all_are_heard_together() {
        let folder = tempfile::tempdir().unwrap();
        let wav = folder.path().join("7-1.wav");
        let audio = [speech(5.0), silence(1.0), speech(5.0), silence(1.0)].concat();
        fs::write(&wav, wav_bytes(&audio)).unwrap();
        let heard = Arc::new(TestMutex::new(vec![]));
        let hears = Arc::clone(&heard);
        let engine: Transcriber = Box::new(move |samples| {
            let change = CHANGE.take();
            let mostly = MOSTLY.with_borrow(Clone::clone);
            let seconds = samples.len() as u64 / SAMPLE_RATE;
            hears.lock().unwrap().push((change, mostly, seconds));
            if change == Change::Within {
                return Ok(WhisperResult {
                    languages: vec!["fr".into(), "en".into()],
                    ..Default::default()
                });
            }
            Ok(WhisperResult {
                text: format!("{seconds} secondes de texte en fran\u{e7}ais."),
                language: Some("fr".into()),
                ..Default::default()
            })
        });
        let told = Arc::new(TestMutex::new(vec![]));
        let tell = Arc::clone(&told);
        let sink: PartialSink = Box::new(move |segments, _| {
            tell.lock().unwrap().push(segments[0].text.clone());
        });
        let outcome = transcribe_file(&wav, engine, sink).unwrap();
        let heard = heard.lock().unwrap();
        let changes: Vec<_> = heard.iter().map(|(change, ..)| *change).collect();
        use Change::{AtStart, Nowhere, Within};
        assert_eq!(changes, [Within, AtStart, AtStart, Nowhere]);
        let mostly: Vec<_> = heard.iter().map(|(_, it, _)| it.as_deref()).collect();
        assert_eq!(mostly, [None, Some("fr"), Some("fr"), None]);
        assert_eq!(heard[3].2, heard[0].2, "the whole of it");
        // The text of the pieces is gone, and nobody was told of it.
        assert_eq!(outcome.segments.len(), 1);
        assert_eq!(*told.lock().unwrap(), [outcome.text.as_str()]);
        assert_eq!(outcome.language.as_deref(), Some("fr"));
        assert_eq!(outcome.languages, [""; 0]);
    }

    #[test]
    fn a_word_of_another_language_does_not_count_as_one() {
        let by = |letters: &[(&str, usize)]| {
            let owned = letters.iter().map(|(code, sum)| ((*code).to_owned(), *sum));
            languages_by(owned.collect())
        };
        assert_eq!(by(&[("en", 30), ("fr", 200)]), ["fr", "en"]);
        assert_eq!(by(&[("en", 5), ("fr", 200)]), [""; 0]);
        assert_eq!(by(&[("fr", 200)]), [""; 0]);
        assert_eq!(by(&[]), [""; 0]);
    }

    #[test]
    fn a_recording_has_the_language_of_its_last_words() {
        let folder = tempfile::tempdir().unwrap();
        let mut answers = [
            ("", "nn"),
            ("Also", "en"),
            ("Wir treffen uns.", "de"),
            ("", "nn"),
        ]
        .into_iter()
        .map(|(text, language)| WhisperResult {
            text: text.into(),
            segments: vec![],
            language: Some(language.into()),
            ..Default::default()
        });
        let engine: Transcriber = Box::new(move |_| answers.next().ok_or("too many".into()));
        let wav = folder.path().join("7-1.wav");
        let mut recorder = Recorder::begin(&wav, engine, Box::new(|_, _| {}), 0).unwrap();
        for _ in 0..4 {
            let mut audio = speech(4.0);
            audio.extend(silence(1.0));
            recorder.append(&pcm(&audio)).unwrap();
        }
        let outcome = recorder.finish().unwrap();
        assert_eq!(outcome.text, "Also Wir treffen uns.");
        assert_eq!(outcome.language.as_deref(), Some("de"));
    }

    #[test]
    fn a_goodbye_in_another_language_does_not_name_the_recording() {
        let outcome = what_comes_of(&[
            ("Je vous envoie le compte rendu de la r\u{e9}union.", "fr"),
            ("On se retrouve \u{e0} la gare \u{e0} huit heures.", "fr"),
            ("See you tomorrow.", "en"),
        ]);
        assert_eq!(outcome.language.as_deref(), Some("fr"));
        assert_eq!(outcome.languages, [""; 0], "it is no recording in two");
        // Two words of each: the first ones, not the last.
        let outcome = what_comes_of(&[("Merci.", "fr"), ("Hello.", "en")]);
        assert_eq!(outcome.language.as_deref(), Some("fr"));
        // No letters at all.
        let outcome = what_comes_of(&[("12", "fr"), ("13", "en")]);
        assert_eq!(outcome.language.as_deref(), Some("en"));
    }

    /// What becomes of a recording of pieces with these texts and languages.
    fn what_comes_of(pieces: &[(&str, &str)]) -> Outcome {
        what_comes_of_all(pieces.iter().map(|(text, language)| WhisperResult {
            text: (*text).into(),
            language: Some((*language).into()),
            ..Default::default()
        }))
    }

    fn what_comes_of_all(answers: impl Iterator<Item = WhisperResult>) -> Outcome {
        let mut answers = answers.collect::<Vec<_>>().into_iter();
        let count = answers.len() as u64;
        let engine: Transcriber = Box::new(move |_| answers.next().ok_or("too many".into()));
        let mut transcript = Transcript::new(engine, Box::new(|_, _| {}));
        for place in 0..count {
            transcript.add(&Chunk {
                start_sample: place * 5 * SAMPLE_RATE,
                samples: speech(4.0),
                ..Default::default()
            });
        }
        transcript.into_outcome(count * 5 * SAMPLE_RATE)
    }

    #[test]
    fn a_short_sentence_counts_in_every_writing() {
        let counts = |text: &str| letters(text) >= LETTERS_OF_A_LANGUAGE;
        for sentence in [
            "See you there tomorrow morning.",
            "\u{41c}\u{44b} \u{432}\u{441}\u{442}\u{440}\u{435}\u{442}\u{438}\u{43c}\u{441}\u{44f} \u{437}\u{430}\u{432}\u{442}\u{440}\u{430} \u{443}\u{442}\u{440}\u{43e}\u{43c}.",
            // "We meet at the station tomorrow at nine", in Chinese.
            "\u{6211}\u{4eec}\u{660e}\u{5929}\u{4e5d}\u{70b9}\u{5728}\u{8f66}\u{7ad9}\u{89c1}\u{9762}\u{3002}",
            // "Let us meet at nine tomorrow morning", in Japanese.
            "\u{660e}\u{65e5}\u{306e}\u{671d}\u{4e5d}\u{6642}\u{306b}\u{4f1a}\u{3044}\u{307e}\u{3057}\u{3087}\u{3046}\u{3002}",
            // "See you tomorrow morning", in Korean.
            "\u{b0b4}\u{c77c} \u{c544}\u{ce68}\u{c5d0} \u{b9cc}\u{b098}\u{c694}.",
        ] {
            assert!(counts(sentence), "{sentence}: {}", letters(sentence));
        }
        for hello in [
            "Hello there.",
            "\u{4f60}\u{597d}\u{3002}",
            "\u{3053}\u{3093}\u{306b}\u{3061}\u{306f}\u{3002}",
            "\u{c548}\u{b155}\u{d558}\u{c138}\u{c694}.",
            "2026, 27, 100 %",
        ] {
            assert!(!counts(hello), "{hello}: {}", letters(hello));
        }
        let outcome = what_comes_of(&[
            ("Die Unterlagen schicke ich Ihnen heute noch.", "de"),
            (
                "\u{6211}\u{4eec}\u{660e}\u{5929}\u{4e5d}\u{70b9}\u{5728}\u{8f66}\u{7ad9}\u{89c1}\u{9762}\u{3002}",
                "zh",
            ),
        ]);
        assert_eq!(outcome.languages, ["zh", "de"]);
    }

    #[test]
    fn a_dictation_is_in_english_only_when_all_of_it_is() {
        let piece = |text: &str, language: Option<&str>, in_english: bool| WhisperResult {
            text: text.into(),
            language: language.map(str::to_owned),
            in_english,
            ..Default::default()
        };
        let translated = || piece("I will call you back.", Some("fr"), true);
        let of = |pieces: Vec<WhisperResult>| what_comes_of_all(pieces.into_iter()).in_english;
        assert!(of(vec![translated(), translated()]));
        assert!(of(vec![
            translated(),
            piece("Thank you.", Some("en"), false)
        ]));
        assert!(of(vec![translated(), piece("", Some("nn"), false)]));
        // The service wrote down the first half before it broke off.
        let french = || piece("Je vous rappelle.", Some("fr"), false);
        assert!(!of(vec![french(), translated()]));
        assert!(!of(vec![
            piece("Je vous rappelle.", None, false),
            translated()
        ]));
        assert!(!of(vec![piece("Thank you.", Some("en"), false)]));
        assert!(!of(vec![french()]));
    }

    #[test]
    fn only_a_dictation_into_another_app_is_translated() {
        assert!(is_translated(Some(true), None, false));
        assert!(is_translated(Some(true), Some(false), false));
        assert!(!is_translated(Some(true), Some(true), false), "a question");
        assert!(!is_translated(Some(true), None, true), "a password");
        assert!(!is_translated(Some(false), None, false), "in the Studio");
        assert!(!is_translated(None, None, false));
    }

    #[test]
    fn the_second_try_at_a_piece_knows_as_much_as_the_first() {
        let shown = Arc::new(TestMutex::new(vec![]));
        let show = Arc::clone(&shown);
        let mut answers = [
            Ok("Ich komme morgen,"),
            Err("the card is busy"),
            Ok("wenn der Zug f\u{e4}hrt."),
        ]
        .into_iter();
        let engine: Transcriber = Box::new(move |_| {
            let before = BEFORE.take().map(|before| before.text);
            show.lock().unwrap().push((before, CHANGE.take()));
            let text = answers.next().unwrap()?;
            Ok(WhisperResult {
                text: text.into(),
                language: Some("de".into()),
                ..Default::default()
            })
        });
        let mut transcript = Transcript::new(engine, Box::new(|_, _| {}));
        for place in 0..2 {
            transcript.add(&Chunk {
                start_sample: place * 4 * SAMPLE_RATE,
                samples: speech(4.0),
                pauses: Pauses {
                    before: true,
                    within: vec![],
                },
                ..Default::default()
            });
        }
        let shown = shown.lock().unwrap();
        assert_eq!(shown.len(), 3);
        assert_eq!(shown[1].0.as_deref(), Some("Ich komme morgen,"));
        assert_eq!(shown[1].1, Change::AtStart);
        assert_eq!(shown[2], shown[1]);
    }

    /// Hears one of these texts after the other, and notes what it was shown.
    fn engine_that_hears(
        texts: &'static [&'static str],
        shown: &Arc<TestMutex<Vec<Option<String>>>>,
    ) -> Transcriber {
        let shown = Arc::clone(shown);
        let mut texts = texts.iter();
        Box::new(move |samples| {
            let before = BEFORE.take().map(|before| before.text);
            shown.lock().unwrap().push(before);
            Ok(WhisperResult {
                text: String::new(),
                segments: vec![WhisperSegment {
                    end_ms: samples.len() as u64 * 1000 / SAMPLE_RATE,
                    text: (*texts.next().unwrap()).to_owned(),
                    ..Default::default()
                }],
                language: Some("en".into()),
                ..Default::default()
            })
        })
    }

    #[test]
    fn a_sentence_with_a_pause_in_it_is_one_sentence() {
        let folder = tempfile::tempdir().unwrap();
        let wav = folder.path().join("9-1.wav");
        let shown = Arc::default();
        let engine = engine_that_hears(
            &[
                "Check the address.",
                "and the date.",
                "We meet.",
                "later on",
            ],
            &shown,
        );
        let mut recorder = Recorder::begin(&wav, engine, Box::new(|_, _| {}), 0).unwrap();
        for pause in [1.0, 1.0, 4.0, 1.0] {
            let mut audio = speech(4.0);
            audio.extend(silence(pause));
            recorder.append(&pcm(&audio)).unwrap();
        }
        let outcome = recorder.finish().unwrap();
        // After four seconds of silence, something new begins.
        assert_eq!(
            outcome.text,
            "Check the address and the date. We meet. later on"
        );
        assert_eq!(outcome.segments[0].text, "Check the address");
        assert_eq!(
            *shown.lock().unwrap(),
            [
                None,
                Some("Check the address".to_owned()),
                Some("Check the address and the date".to_owned()),
                None
            ]
        );
    }

    #[test]
    fn the_open_piece_is_shown_while_it_grows() {
        let folder = tempfile::tempdir().unwrap();
        let wav = folder.path().join("9-2.wav");
        let mut recorder = Recorder::begin(&wav, fake_engine(), Box::new(|_, _| {}), 0).unwrap();
        let (seen, sees) = mpsc::channel();
        recorder.show_open_piece(Box::new(move |open, said, stop| {
            assert!(!stop());
            let seconds = open.samples.len() as f32 / SAMPLE_RATE as f32;
            seen.send((open.start_sample, seconds, said.text.clone()))
                .unwrap();
        }));
        let mut say = |samples: Vec<i16>| {
            for tenth in samples.chunks(1_600) {
                recorder.append(&pcm(tenth)).unwrap();
            }
            // Nothing is skipped: it has time for each.
            sees.recv_timeout(Duration::from_millis(500)).ok()
        };
        assert_eq!(say(speech(0.8)), None, "too short to say anything");
        assert_eq!(say(speech(0.4)), Some((0, 1.0, String::new())));
        assert_eq!(say(speech(0.4)), None, "not that often");
        assert_eq!(say(speech(0.5)), Some((0, 1.9, String::new())));
        assert!(say(silence(0.2)).is_none());
        say(speech(2.0)).unwrap();
        // Cut in this pause. Nothing is said in it, so nothing is shown.
        say(silence(1.0));
        assert_eq!(say(silence(1.2)), None);
        let (start, _, said) = say(speech(1.5)).unwrap();
        assert!(
            start > 4 * SAMPLE_RATE && !said.is_empty(),
            "{start} {said}"
        );
        assert_eq!(recorder.finish().unwrap().error, None);
    }

    #[test]
    fn nobody_waits_for_a_preview_and_a_slow_card_shows_none() {
        let folder = tempfile::tempdir().unwrap();
        let wav = folder.path().join("9-3.wav");
        let mut recorder = Recorder::begin(&wav, fake_engine(), Box::new(|_, _| {}), 0).unwrap();
        let (began, begins) = mpsc::channel();
        let (stopped, stops) = mpsc::channel();
        recorder.show_open_piece(Box::new(move |_, _, stop| {
            began.send(()).unwrap();
            while !stop() {
                thread::sleep(Duration::from_millis(1));
            }
            stopped.send(()).unwrap();
        }));
        recorder.append(&pcm(&speech(2.0))).unwrap();
        begins.recv().unwrap();
        let outcome = recorder.finish().unwrap();
        assert_eq!(outcome.segments.len(), 1);
        stops.recv_timeout(Duration::from_secs(5)).unwrap();

        let wav = folder.path().join("9-4.wav");
        let mut recorder = Recorder::begin(&wav, fake_engine(), Box::new(|_, _| {}), 0).unwrap();
        let (began, begins) = mpsc::channel();
        recorder.show_open_piece(Box::new(move |_, _, _| {
            began.send(()).unwrap();
            thread::sleep(SLOW_PREVIEW + Duration::from_millis(20));
        }));
        for _ in 0..4 {
            recorder.append(&pcm(&speech(1.0))).unwrap();
            thread::sleep(SLOW_PREVIEW + Duration::from_millis(40));
        }
        assert_eq!(begins.iter().count(), 2);
        recorder.finish().unwrap();
    }

    #[test]
    fn chunks_that_wait_for_the_engine_are_joined() {
        let job = |start_sample, samples| Job {
            start_sample,
            samples,
            pauses: Pauses::default(),
        };
        let taken = |joined| {
            let (jobs, queue) = mpsc::channel();
            // The third one follows a silence that was left out.
            for waiting in [job(0, 100), job(100, 50), job(300, 100), job(400, 200)] {
                jobs.send(waiting).unwrap();
            }
            drop(jobs);
            let mut held = None;
            std::iter::from_fn(move || next_job(&queue, &mut held, joined))
                .map(|job| (job.start_sample, job.samples))
                .collect::<Vec<_>>()
        };
        let (jobs, queue) = mpsc::channel();
        for (start_sample, before) in [(0, true), (100, true), (200, false)] {
            let pauses = Pauses {
                before,
                within: vec![],
            };
            jobs.send(Job {
                pauses,
                ..job(start_sample, 100)
            })
            .unwrap();
        }
        let all = next_job(&queue, &mut None, 1000).unwrap();
        assert_eq!((all.samples, all.pauses.within), (300, vec![100]));

        assert_eq!(taken(1000), [(0, 150), (300, 300)]);
        assert_eq!(taken(299), [(0, 150), (300, 100), (400, 200)]);
        assert_eq!(taken(0), [(0, 100), (100, 50), (300, 100), (400, 200)]);
    }

    #[test]
    fn an_abandoned_recording_skips_what_still_waits() {
        let folder = tempfile::tempdir().unwrap();
        let (started, starts) = mpsc::channel();
        let (release, released) = mpsc::channel::<()>();
        let engine: Transcriber = Box::new(move |_| {
            started.send(()).unwrap();
            released.recv().unwrap();
            Ok(WhisperResult {
                text: "The start.".into(),
                segments: vec![],
                language: None,
                ..Default::default()
            })
        });
        let wav = folder.path().join("6-1.wav");
        let mut recorder = Recorder::begin(&wav, engine, Box::new(|_, _| {}), 0).unwrap();
        for _ in 0..4 {
            let mut audio = speech(4.0);
            audio.extend(silence(1.0));
            recorder.append(&pcm(&audio)).unwrap();
        }
        // As `capture_cancel` does while `capture_finish` waits.
        let abandoned = Arc::clone(&recorder.abandoned);
        starts.recv().unwrap();
        let finishing = thread::spawn(move || recorder.finish().unwrap());
        abandoned.store(true, Ordering::SeqCst);
        release.send(()).unwrap();
        let outcome = finishing.join().unwrap();
        assert_eq!(outcome.duration_ms, 20_000);
        assert_eq!(outcome.text, "The start.");
        assert_eq!(
            outcome.error.as_deref(),
            Some(INTERRUPTED),
            "not passed off as whole"
        );
        assert!(starts.recv().is_err(), "nothing else was transcribed");
    }

    #[test]
    fn a_file_waits_while_somebody_dictates_and_can_still_be_cancelled() {
        static DICTATING: AtomicBool = AtomicBool::new(true);
        let pace = || Pace {
            joined: 0,
            gives_way: || DICTATING.load(Ordering::SeqCst),
            silence: SILENCE_RMS,
            stopped: Arc::default(),
            in_memory: false,
        };
        let folder = tempfile::tempdir().unwrap();
        let mut audio = speech(4.0);
        audio.extend(silence(1.0));

        // Cancelled while it waits: nothing is transcribed.
        let wav = folder.path().join("8-1.wav");
        let mut recorder =
            Recorder::begin(&wav, fake_engine(), Box::new(|_, _| {}), pace()).unwrap();
        recorder.append(&pcm(&audio)).unwrap();
        recorder.abandoned.store(true, Ordering::SeqCst);
        let outcome = recorder.finish().unwrap();
        assert_eq!((outcome.text.as_str(), outcome.segments.len()), ("", 0));

        let wav = folder.path().join("8-2.wav");
        let (heard, hears) = mpsc::channel();
        let sink: PartialSink = Box::new(move |_, _| heard.send(()).unwrap());
        let mut recorder = Recorder::begin(&wav, fake_engine(), sink, pace()).unwrap();
        recorder.append(&pcm(&audio)).unwrap();
        assert!(hears.recv_timeout(Duration::from_millis(200)).is_err());
        DICTATING.store(false, Ordering::SeqCst);
        assert!(hears.recv_timeout(Duration::from_secs(5)).is_ok());
        assert_eq!(recorder.finish().unwrap().error, None);
    }

    #[test]
    fn a_dictation_into_a_password_field_never_reaches_the_disk() {
        let folder = tempfile::tempdir().unwrap();
        let begin = || {
            let pace = Pace {
                in_memory: true,
                ..Pace::from(0)
            };
            let sink: PartialSink = Box::new(|_, _| {});
            LiveAudio::begin(
                folder.path(),
                "13-1",
                Quality::Speech,
                fake_engine(),
                sink,
                pace,
            )
            .unwrap()
        };
        let nothing_there = || fs::read_dir(folder.path()).unwrap().next().is_none();
        let speech_format = PcmFormat::new(16_000, 1).unwrap();
        // Longer than a header is left alone, and in two pieces.
        let mut audio = speech(4.0);
        audio.extend(silence(1.0));
        audio.extend(speech(8.0));
        let mut live = begin();
        for piece in audio.chunks(8_000) {
            live.append(speech_format, piece).unwrap();
        }
        assert!(nothing_there());
        let outcome = live.finish().unwrap();
        assert_eq!((outcome.error, outcome.duration_ms), (None, 13_000));
        assert!(!outcome.text.is_empty());
        assert!(nothing_there());

        let mut live = begin();
        live.append(speech_format, &audio).unwrap();
        live.abandon();
        assert!(nothing_there());
    }

    fn ending(id: &str, keep: Keep, stage: Stage) -> Finishing {
        Finishing {
            stage,
            ..Finishing::new(id, Source::Dictation, keep, &Arc::default())
        }
    }

    #[test]
    fn a_lost_page_is_told_only_of_what_is_in_the_library() {
        use Stage::{Cancelled, Saving, Transcribing};
        let left = |keep, stage| {
            let mut one = [ending("17-1", keep, stage)];
            let told = lose_page(&mut one) == [("17-1".to_owned(), keep)];
            assert_eq!(one[0].page_gone, told);
            told
        };
        for keep in [Keep::All, Keep::Text] {
            assert!(left(keep, Transcribing) && left(keep, Saving), "{keep:?}");
        }
        // It waits there, as one that failed. Its text is on its way to
        // nobody once it is there: then nothing of it stays.
        assert!(left(Keep::Nothing, Transcribing));
        assert!(!left(Keep::Nothing, Saving));
        for stage in [Transcribing, Saving] {
            assert!(!left(Keep::Secret, stage), "a password");
        }
        for keep in [Keep::All, Keep::Text, Keep::Nothing] {
            assert!(!left(keep, Cancelled), "{keep:?}");
        }
        assert_eq!(lose_page(&mut []), []);

        // Nobody recorded a file, but the next page has to hear of its end.
        let mut file = [Finishing {
            source: Source::File,
            ..ending("17-2", Keep::All, Transcribing)
        }];
        assert_eq!(lose_page(&mut file), []);
        assert!(file[0].page_gone);
    }

    #[test]
    fn the_next_page_hears_of_what_ends_without_its_own() {
        let one = |id, page_gone| Finishing {
            page_gone,
            ..ending(id, Keep::All, Stage::Saving)
        };
        FINISHING
            .lock()
            .unwrap()
            .extend([one("test-ended-1", false), one("test-ended-2", true)]);
        assert!(!take_ended("test-ended-1"), "its page has the text");
        assert!(take_ended("test-ended-2"));
        assert!(!take_ended("test-ended-2"), "said once");
    }

    #[test]
    fn an_old_dictation_says_nothing_about_the_next_one() {
        assert!(Utterance::Dictation.is_in_a_row() && Utterance::Dictation.may_be_quiet());
        assert!(!Utterance::OldDictation.is_in_a_row() && Utterance::OldDictation.may_be_quiet());
        assert!(!Utterance::Recording.is_in_a_row() && !Utterance::Recording.may_be_quiet());
    }

    #[test]
    fn what_nobody_got_is_not_thrown_away() {
        let ends = |keep| what_stays(keep, true, false);
        assert_eq!(ends(Keep::All), Stays::Everything);
        assert_eq!(ends(Keep::Text), Stays::Text);
        assert_eq!(ends(Keep::Nothing), Stays::Nothing);
        for keep in [Keep::All, Keep::Text, Keep::Nothing] {
            assert_eq!(what_stays(keep, false, false), Stays::Waits, "{keep:?}");
        }
        // The page is gone: the text was for a window that never got it.
        assert_eq!(what_stays(Keep::Nothing, true, true), Stays::Waits);
        assert_eq!(what_stays(Keep::Text, true, true), Stays::Text);
        for complete in [true, false] {
            for page_gone in [true, false] {
                let stays = what_stays(Keep::Secret, complete, page_gone);
                assert_eq!(stays, Stays::Nothing);
            }
        }
    }

    #[test]
    fn after_its_time_one_that_failed_stays_as_the_user_keeps_dictations() {
        let record = |error: Option<&str>, text: Option<&str>| local_history::Capture {
            error: error.map(Into::into),
            transcript: text.map(Into::into),
            ..Default::default()
        };
        let failed = record(Some(INTERRUPTED), None);
        let in_part = record(Some(INTERRUPTED), Some("Hel"));
        let since = record(None, Some("Hello."));
        for keep in [Keep::All, Keep::Text, Keep::Nothing] {
            assert_eq!(stays_when_over(None, keep), Stays::Nothing);
            assert_eq!(stays_when_over(Some(&failed), keep), Stays::Nothing);
            assert_eq!(stays_when_over(Some(&in_part), keep), Stays::Text);
        }
        // Transcribed in the library: the text was wanted there.
        assert_eq!(stays_when_over(Some(&since), Keep::All), Stays::Everything);
        for keep in [Keep::Text, Keep::Nothing] {
            assert_eq!(stays_when_over(Some(&since), keep), Stays::Text);
        }
    }

    #[test]
    fn one_that_failed_is_not_done_when_nothing_is_heard() {
        let outcome = |text: &str| Outcome {
            text: text.into(),
            segments: vec![],
            language: None,
            languages: vec![],
            in_english: false,
            error: None,
            duration_ms: 4_000,
        };
        let mut record = begun("17-1", 1, None, None, Some(true));
        let result = finished_again(&mut record, outcome(" ")).unwrap();
        assert_eq!(result.text.trim(), "");
        assert_eq!(record.error.as_deref(), Some(INTERRUPTED));
        assert_eq!(record.transcript, None);
        finished_again(&mut record, outcome("Hello.")).unwrap();
        assert_eq!(
            (record.error.as_deref(), record.transcript.as_deref()),
            (None, Some("Hello."))
        );
        // Where nothing had failed, silence is an answer.
        finished_again(&mut record, outcome("")).unwrap();
        assert_eq!(record.error, None);
    }

    #[test]
    fn a_password_field_can_be_known_late() {
        FINISHING.lock().unwrap().extend([
            ending("test-late", Keep::All, Stage::Transcribing),
            ending("test-saving", Keep::All, Stage::Saving),
        ]);
        assert!(will_be_removed("test-late"));
        assert_eq!(keep_by_now("test-late", Keep::All), (Keep::Secret, false));
        // The library must not list it for the moment that is left of it.
        assert!(is_live("test-late"));
        assert!(!is_live("test-saving"));
        // Its record may be written at this moment: it is removed at once.
        assert!(!will_be_removed("test-saving"));
        assert!(!will_be_removed("test-gone"));
        assert_eq!(keep_by_now("test-gone", Keep::Text), (Keep::Text, false));
        FINISHING
            .lock()
            .unwrap()
            .retain(|one| !["test-late", "test-saving"].contains(&one.id.as_str()));
        // No setting says so: only the field does.
        assert!(serde_json::from_str::<DictationOptions>(r#"{"keep":"secret"}"#).is_err());
    }

    #[test]
    fn a_file_gives_its_name_to_its_recording() {
        let title = |name: &str| title_of_file(name);
        assert_eq!(title("Team call.mp3").as_deref(), Some("Team call"));
        assert_eq!(title("v1.2 notes.m4a").as_deref(), Some("v1.2 notes"));
        assert_eq!(title("no ending").as_deref(), Some("no ending"));
        assert_eq!(title(r"C:\calls\one.wav").as_deref(), Some("one"));
        assert_eq!(title(".mp3"), None);
        assert_eq!(title(""), None);
        assert_eq!(title(&"é".repeat(300)).unwrap().chars().count(), 120);
    }

    #[test]
    fn records_a_valid_wav_and_times_segments_on_the_recording_clock() {
        let folder = tempfile::tempdir().unwrap();
        let wav = folder.path().join("1-1.wav");
        let (seen, sink) = collector();
        let mut recorder = Recorder::begin(&wav, fake_engine(), sink, 0).unwrap();
        let mut audio = speech(4.0);
        audio.extend(silence(6.0));
        audio.extend(speech(2.0));
        // Half-second pieces, as the web layer sends them.
        for piece in audio.chunks(8000) {
            recorder.append(&pcm(piece)).unwrap();
        }
        // Readable while recording: the header is kept up to date.
        let partial = hound::WavReader::open(&wav).unwrap();
        assert!(partial.duration() >= 5 * 16000);
        drop(partial);

        let outcome = recorder.finish().unwrap();
        assert_eq!(outcome.duration_ms, 12_000);
        assert_eq!(outcome.error, None);
        assert_eq!(outcome.language.as_deref(), Some("en"));
        // The silence in the middle was never sent to the engine.
        assert_eq!(outcome.segments.len(), 2);
        let first = &outcome.segments[0];
        assert_eq!(first.start_ms, 100);
        // An end time past the chunk is clamped to the chunk.
        assert!(first.end_ms > 4000 && first.end_ms < 4500, "{first:?}");
        let second = &outcome.segments[1];
        // The last chunk starts inside the long silence, after the part that
        // was skipped.
        assert!(
            second.start_ms > 7000 && second.start_ms < 10_000 && second.end_ms == 12_000,
            "{second:?}"
        );
        assert_eq!(outcome.text, format!("{} {}", first.text, second.text));
        assert_eq!(*seen.lock().unwrap(), outcome.segments);

        let mut saved = hound::WavReader::open(&wav).unwrap();
        assert_eq!(saved.duration() as usize, audio.len());
        let read: Vec<i16> = saved.samples::<i16>().map(Result::unwrap).collect();
        assert_eq!(read, audio);
    }

    /// An engine that fails for the calls named, counted from 1.
    fn failing_at(calls: &'static [usize]) -> Transcriber {
        let mut call = 0;
        let mut works = fake_engine();
        Box::new(move |samples| {
            call += 1;
            if calls.contains(&call) {
                return Err(format!("failure {call}"));
            }
            works(samples)
        })
    }

    /// What is understood of `pieces` seconds of speech, one piece each.
    fn understood(pieces: u64, engine: Transcriber) -> Outcome {
        let mut transcript = Transcript::new(engine, Box::new(|_, _| {}));
        for piece in 0..pieces {
            transcript.add(&Chunk {
                start_sample: piece * SAMPLE_RATE,
                samples: speech(1.0),
                silent: false,
                pauses: Pauses::default(),
            });
        }
        transcript.into_outcome(pieces * SAMPLE_RATE)
    }

    #[test]
    fn a_piece_that_fails_is_tried_once_more_and_does_not_take_the_others_along() {
        let whole = understood(3, failing_at(&[2]));
        assert_eq!((whole.segments.len(), whole.error), (3, None));

        let gap = understood(3, failing_at(&[2, 3]));
        assert_eq!(gap.error.as_deref(), Some("failure 2"));
        let starts: Vec<u64> = gap.segments.iter().map(|s| s.start_ms / 1000).collect();
        assert_eq!(starts, [0, 2], "the middle one is missing");

        // The second one in a row is not tried twice, and then it is enough.
        let broken = understood(9, failing_at(&[2, 3, 4]));
        assert_eq!(broken.segments.len(), 1);
        assert_eq!(broken.error.as_deref(), Some("failure 2"));
    }

    #[test]
    fn a_dictation_with_a_gap_is_handed_over_and_says_so() {
        let mut record = begun("9-1", 1, None, None, Some(true));
        let done = finished_with_gaps(&mut record, understood(3, failing_at(&[2, 3]))).unwrap();
        assert_eq!(done.result.text, "1000 ms 1000 ms");
        assert_eq!(done.result.capture_id.as_deref(), Some("9-1"));
        assert_eq!(done.problem.as_deref(), Some("failure 2"));
        assert_eq!(record.error.as_deref(), Some("failure 2"), "to retry");
        assert_eq!(record.transcript.as_deref(), Some("1000 ms 1000 ms"));
        let sent = serde_json::to_value(&done).unwrap();
        assert_eq!(sent["captureId"], "9-1");
        assert_eq!(sent["problem"], "failure 2");
        assert_eq!(sent.get("notKept"), None);

        // Nothing was understood, or it was cancelled.
        let none = understood(1, failing_at(&[1, 2]));
        assert!(finished_with_gaps(&mut record, none).is_err());
        let mut cancelled = understood(3, fake_engine());
        cancelled.error = Some(INTERRUPTED.into());
        assert!(finished_with_gaps(&mut record, cancelled).is_err());
        let whole = finished_with_gaps(&mut record, understood(2, fake_engine())).unwrap();
        assert_eq!(whole.problem, None);
        assert_eq!(record.error, None);
    }

    #[test]
    fn a_model_that_takes_no_language_is_told_none_and_helps_only_where_it_hears() {
        use super::super::model_file::{tests::looks_like, Kind};
        let folder = tempfile::tempdir().unwrap();
        let whisper = looks_like(Kind::Whisper, folder.path().join("whisper.bin"));
        let parakeet = looks_like(Kind::Parakeet, folder.path().join("parakeet.bin"));
        // What was chosen is no more than a guess there.
        let put_down = |model| told_to(model, Some("fr".into()));
        assert_eq!(put_down(Some(whisper.as_path())), Some("fr".into()));
        assert_eq!(put_down(None), Some("fr".into()), "a service is told");
        assert_eq!(put_down(Some(parakeet.as_path())), None);

        let helps = |language, languages: &[&str]| {
            let languages: Vec<String> = languages.iter().map(|&code| code.into()).collect();
            assert!(can_take_over(&whisper, language, &languages));
            can_take_over(&parakeet, language, &languages)
        };
        assert!(helps(None, &[]) && helps(Some("fr"), &["ja"]) && helps(None, &["ja", "fr"]));
        // The service then says what is wrong with it.
        assert!(
            !helps(Some("ja"), &["fr"]) && !helps(None, &["ja"]) && !helps(None, &["ja", "ko"])
        );
    }

    #[test]
    fn only_the_languages_the_user_speaks_are_expected() {
        let codes = |codes: &[&str]| codes.iter().map(|c| (*c).to_owned()).collect::<Vec<_>>();
        assert_eq!(
            known_languages(&codes(&[
                "fr-FR", "EN", "fr", "", "klingon", "zh_TW", "e\0n"
            ])),
            ["fr", "en", "zh"]
        );
        let expect = |chosen: Option<&str>, languages: &[&str], recent: Option<&str>| {
            let spoken = SpokenLanguage::expect(
                chosen.map(str::to_owned),
                &codes(languages),
                recent.map(str::to_owned),
            );
            (spoken.known, spoken.likely)
        };
        let some = |code: &str| Some(code.to_owned());
        assert_eq!(expect(None, &["fr"], None), (some("fr"), None));
        assert_eq!(expect(Some("de"), &["fr"], None), (some("de"), None));
        assert_eq!(expect(None, &["fr", "en"], Some("en")), (None, some("en")));
        assert_eq!(expect(None, &["fr", "en"], Some("zh")), (None, None));
        assert_eq!(expect(None, &[], Some("zh")), (None, some("zh")));
    }

    #[test]
    fn soft_speech_is_made_louder_and_heard_in_a_quiet_dictation() {
        let soft: Vec<i16> = speech(1.0).iter().map(|sample| sample / 160).collect();
        assert!(is_silent(&soft, SILENCE_RMS));
        assert!(!is_silent(&soft, QUIET_SILENCE_RMS));
        assert!(is_silent(&silence(1.0), QUIET_SILENCE_RMS));

        let mut louder = as_floats(&soft);
        make_louder(&mut louder);
        let gain = louder[20] / as_floats(&soft)[20];
        assert!((gain - MOST_GAIN).abs() < 0.01, "{gain}");
        let mut loud = as_floats(&speech(1.0));
        make_louder(&mut loud);
        assert_eq!(loud, as_floats(&speech(1.0)), "loud enough already");
        make_louder(&mut []);
        make_louder(&mut [0.0; 400]);
    }

    #[test]
    fn dictation_options_are_read_with_what_is_missing_left_as_it_was() {
        let read = |json: &str| serde_json::from_str::<DictationOptions>(json);
        let none = read("{}").unwrap();
        assert_eq!((none.keep, none.quiet_voice), (Keep::All, false));
        let all =
            read(r#"{"languages":["fr"],"quietVoice":true,"keep":"nothing","freeModelAfter":15}"#)
                .unwrap();
        assert_eq!((all.keep, all.free_model_after), (Keep::Nothing, 15));
        assert!(read(r#"{"keep":"some"}"#).is_err(), "never kept by mistake");
    }

    #[test]
    fn a_failed_dictation_waits_for_its_retry_in_a_file() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("failed-dictations.json");
        assert_eq!(read_waiting(&path), []);
        let one = |id: &str, until_ms| Waiting {
            id: id.to_owned(),
            until_ms,
        };
        let elsewhere = one("../2-1", 100);
        write_waiting(&path, &[one("1-1", 100), elsewhere, one("2-1", 300)]).unwrap();
        let (over, waits) = over_by(read_waiting(&path), 200);
        assert_eq!(over, [one("1-1", 100)]);
        assert_eq!(waits, [one("2-1", 300)]);
        write_waiting(&path, &[]).unwrap();
        assert!(!path.exists());
        write_waiting(&path, &[]).unwrap();
        fs::write(&path, "damaged").unwrap();
        assert_eq!(read_waiting(&path), []);
    }

    #[test]
    fn the_sound_goes_and_the_text_stays() {
        let folder = tempfile::tempdir().unwrap();
        for name in ["1-1.wav", "1-1.hq.opus", "1-1.json", "1-10.wav"] {
            fs::write(folder.path().join(name), "x").unwrap();
        }
        remove_sound(folder.path(), "1-1");
        assert_eq!(files(folder.path()), ["1-1.json", "1-10.wav"]);
    }

    #[test]
    fn a_failing_engine_keeps_the_audio_and_reports_the_first_error() {
        let folder = tempfile::tempdir().unwrap();
        let wav = folder.path().join("2-1.wav");
        let mut calls = 0;
        let engine: Transcriber = Box::new(move |_| {
            calls += 1;
            Err(format!("failure {calls}"))
        });
        let mut recorder = Recorder::begin(&wav, engine, Box::new(|_, _| {}), 0).unwrap();
        for _ in 0..3 {
            let mut audio = speech(4.0);
            audio.extend(silence(1.0));
            recorder.append(&pcm(&audio)).unwrap();
        }
        let outcome = recorder.finish().unwrap();
        assert_eq!(outcome.error.as_deref(), Some("failure 1"));
        assert!(outcome.segments.is_empty());
        assert_eq!(hound::WavReader::open(&wav).unwrap().duration(), 15 * 16000);
    }

    #[test]
    fn refuses_odd_or_empty_audio_and_stops_at_four_hours() {
        let folder = tempfile::tempdir().unwrap();
        let mut recorder = Recorder::begin(
            &folder.path().join("3-1.wav"),
            fake_engine(),
            Box::new(|_, _| {}),
            0,
        )
        .unwrap();
        assert!(recorder.append(&[]).is_err());
        assert!(recorder.append(&[1, 2, 3]).is_err());
        assert_eq!(recorder.append(&[0; 32]).unwrap(), 1);
        recorder.samples = MAX_SAMPLES;
        assert_eq!(
            recorder.append(&[0; 32]).unwrap_err(),
            "The recording reached the four-hour limit."
        );
        recorder.abandon();
    }

    #[test]
    fn text_without_timings_spans_its_chunk() {
        let folder = tempfile::tempdir().unwrap();
        let wav = folder.path().join("4-1.wav");
        let engine: Transcriber = Box::new(|_| {
            Ok(WhisperResult {
                text: " online text ".into(),
                segments: vec![],
                language: None,
                ..Default::default()
            })
        });
        let mut recorder = Recorder::begin(&wav, engine, Box::new(|_, _| {}), 0).unwrap();
        recorder.append(&pcm(&silence(3.0))).unwrap();
        recorder.append(&pcm(&speech(2.0))).unwrap();
        let outcome = recorder.finish().unwrap();
        assert_eq!(outcome.segments.len(), 1);
        assert_eq!(outcome.segments[0].text, "online text");
        assert_eq!(outcome.segments[0].start_ms, 3000);
        assert_eq!(outcome.segments[0].end_ms, 5000);
    }

    #[test]
    fn a_saved_recording_is_transcribed_again_in_chunks() {
        let folder = tempfile::tempdir().unwrap();
        let wav = folder.path().join("5-1.wav");
        let mut audio = Vec::new();
        for _ in 0..10 {
            audio.extend(speech(5.0));
            audio.extend(silence(1.0));
        }
        fs::write(&wav, wav_bytes(&audio)).unwrap();
        let (seen, sink) = collector();
        let outcome = transcribe_file(&wav, fake_engine(), sink).unwrap();
        assert_eq!(outcome.duration_ms, 60_000);
        // Four sentences each, and the last two.
        assert_eq!(outcome.segments.len(), 3);
        assert_eq!(seen.lock().unwrap().len(), 3);
        assert!(outcome
            .segments
            .windows(2)
            .all(|pair| pair[0].end_ms <= pair[1].start_ms));

        fs::write(&wav, wav_bytes(&[])).unwrap();
        assert_eq!(
            transcribe_file(&wav, fake_engine(), Box::new(|_, _| {})).unwrap_err(),
            "No audio was recorded."
        );
    }

    #[test]
    fn a_saved_recording_is_cut_at_long_silences_and_joined_over_short_ones() {
        // Three sentences in one go, a silence, one more, and a long end.
        let mut audio = Vec::new();
        for pause in [1.0, 1.0, 9.0, 12.0] {
            audio.extend(speech(5.0));
            audio.extend(silence(pause));
        }
        let mut pieces = Pieces::new(SILENCE_RMS);
        let mut found = vec![];
        for second in audio.chunks(16_000) {
            found.extend(pieces.push(second));
        }
        found.extend(pieces.finish());
        let sounds: Vec<_> = found
            .iter()
            .map(|piece| {
                let (first, end) = sound_in(&piece.samples).unwrap();
                let at = |sample: usize| (piece.start_sample + sample as u64) / 16_000;
                assert!(piece.samples.len() <= JOINED_CHUNK);
                assert!(piece.samples.len() - (end - first) <= 2 * MIN_CHUNK);
                (at(first), at(end))
            })
            .collect();
        assert_eq!(sounds, [(0, 17), (26, 31)]);

        // Somebody who never pauses: nothing is lost.
        let mut pieces = Pieces::new(SILENCE_RMS);
        let audio = speech(70.0);
        let mut found = vec![];
        for second in audio.chunks(16_000) {
            found.extend(pieces.push(second));
        }
        found.extend(pieces.finish());
        let mut end = 0;
        for piece in &found {
            assert_eq!(piece.start_sample, end);
            assert!(piece.samples.len() <= MAX_CHUNK);
            end += piece.samples.len() as u64;
        }
        assert_eq!(end, audio.len() as u64);
    }

    #[test]
    fn no_piece_is_longer_than_the_engine_takes_in_one_go() {
        const MOST: usize = 30 * 16_000;
        // Nobody pauses for 70 seconds. Then a pause comes after 40.
        let mut late = speech(40.0);
        late.extend(silence(0.5));
        late.extend(speech(20.0));
        for audio in [speech(70.0), late] {
            let mut end = 0;
            for (start_ms, piece) in at_most(MOST, &as_floats(&audio)) {
                assert!(piece.len() <= MOST, "{} s", piece.len() / 16_000);
                assert_eq!(start_ms, end as u64 / 16);
                end += piece.len();
            }
            assert_eq!(end, audio.len());

            // It is cut as if it had come little by little.
            let mut little = Pieces::new(QUIET_SILENCE_RMS);
            let mut found: Vec<_> = audio.chunks(1_600).flat_map(|it| little.push(it)).collect();
            found.extend(little.finish());
            let starts: Vec<_> = found.iter().map(|piece| piece.start_sample / 16).collect();
            let at_once: Vec<_> = at_most(MOST, &as_floats(&audio))
                .into_iter()
                .map(|(start_ms, _)| start_ms)
                .collect();
            assert_eq!(starts, at_once);
        }
    }

    #[test]
    fn a_recording_cut_off_by_a_crash_is_transcribed_to_its_end() {
        let folder = tempfile::tempdir().unwrap();
        let recording = folder.path().join("7-1.wav");
        let mut recorder =
            Recorder::begin(&recording, fake_engine(), Box::new(|_, _| {}), 0).unwrap();
        let mut audio = speech(5.0);
        audio.extend(silence(1.0));
        audio.extend(speech(3.5));
        for piece in audio.chunks(8000) {
            recorder.append(&pcm(piece)).unwrap();
        }
        // What is on disk when the app is killed now: the header was last
        // brought up to date at five seconds, but all 9.5 seconds are there.
        let wav = folder.path().join("8-1.wav");
        fs::copy(&recording, &wav).unwrap();
        recorder.abandon();
        assert_eq!(hound::WavReader::open(&wav).unwrap().duration(), 5 * 16_000);

        let outcome = transcribe_file(&wav, fake_engine(), Box::new(|_, _| {})).unwrap();
        assert_eq!(outcome.duration_ms, 9_500);
        assert_eq!(outcome.segments.last().unwrap().end_ms, 9_500);
        // And the file now says so too.
        assert_eq!(
            hound::WavReader::open(&wav).unwrap().duration() as usize,
            audio.len()
        );
    }

    #[test]
    fn a_compressed_recording_is_transcribed_like_the_original() {
        let folder = tempfile::tempdir().unwrap();
        let mut audio = Vec::new();
        for _ in 0..10 {
            audio.extend(speech(5.0));
            audio.extend(silence(1.0));
        }
        fs::write(folder.path().join("6-1.wav"), wav_bytes(&audio)).unwrap();
        assert!(compact_audio::compress(folder.path(), "6-1").unwrap() > 0);
        let opus = compact_audio::audio_file(folder.path(), "6-1").unwrap();
        assert!(compact_audio::is_compressed(&opus));
        let (seen, sink) = collector();
        let outcome = transcribe_file(&opus, fake_engine(), sink).unwrap();
        // Same length and the same pauses found as in the WAV.
        assert_eq!(outcome.duration_ms, 60_000);
        assert_eq!(outcome.segments.len(), 3);
        assert_eq!(seen.lock().unwrap().len(), 3);

        fs::write(&opus, b"not audio").unwrap();
        assert_eq!(
            transcribe_file(&opus, fake_engine(), Box::new(|_, _| {})).unwrap_err(),
            "Invalid compressed audio."
        );
    }

    /// `seconds` of 48 kHz audio: a 220 Hz tone on the left and, in
    /// stereo, 3 kHz on the right, interleaved.
    fn high(seconds: f32, channels: usize) -> Vec<i16> {
        (0..(seconds * 48_000.0) as usize)
            .flat_map(|i| {
                let t = i as f32 / 48_000.0;
                [220.0f32, 3000.0]
                    .into_iter()
                    .take(channels)
                    .map(move |hz| ((t * hz * std::f32::consts::TAU).sin() * 8000.0) as i16)
            })
            .collect()
    }

    fn stereo_48k() -> PcmFormat {
        PcmFormat::new(48_000, 2).unwrap()
    }

    fn files(folder: &Path) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(folder)
            .unwrap()
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .collect();
        names.sort();
        names
    }

    fn live(folder: &Path, id: &str, quality: Quality) -> LiveAudio {
        LiveAudio::begin(folder, id, quality, fake_engine(), Box::new(|_, _| {}), 0).unwrap()
    }

    #[test]
    fn a_high_quality_recording_keeps_a_working_wav_and_ends_as_one_opus_file() {
        let folder = tempfile::tempdir().unwrap();
        let (seen, sink) = collector();
        let mut audio =
            LiveAudio::begin(folder.path(), "11-1", Quality::High, fake_engine(), sink, 0).unwrap();
        let mut sent = high(4.0, 2);
        sent.extend(vec![0; 2 * 48_000 * 6]);
        sent.extend(high(2.0, 2));
        // Half-second pieces, as the web layer sends them.
        let mut recorded = 0;
        for piece in sent.chunks(2 * 24_000) {
            recorded = audio.append(stereo_48k(), piece).unwrap();
        }
        assert!(recorded > 11_900 && recorded <= 12_000, "{recorded}");
        // While recording: the 16 kHz WAV the engine reads, and the copy.
        assert_eq!(files(folder.path()), ["11-1.hq.opus", "11-1.wav"]);
        let wav = hound::WavReader::open(folder.path().join("11-1.wav")).unwrap();
        assert_eq!((wav.spec().sample_rate, wav.spec().channels), (16_000, 1));
        assert!(wav.duration() >= 10 * 16_000);
        drop(wav);

        let outcome = audio.finish().unwrap();
        // The WAV had exactly the recording's length, to the sample.
        assert_eq!(outcome.duration_ms, 12_000);
        assert_eq!(outcome.segments.len(), 2);
        assert_eq!(*seen.lock().unwrap(), outcome.segments);
        // One Opus file is left: two channels, the recording's length.
        assert_eq!(files(folder.path()), ["11-1.opus"]);
        let opus = folder.path().join("11-1.opus");
        let bytes = fs::read(&opus).unwrap();
        assert_eq!((bytes[28 + 9], &bytes[28..36]), (2, &b"OpusHead"[..]));
        assert_eq!(compact_audio::open(&opus).unwrap().count(), 12 * 16_000);
        // And it is transcribed again like any recording.
        let again = transcribe_file(&opus, fake_engine(), Box::new(|_, _| {})).unwrap();
        assert_eq!(again.duration_ms, 12_000);
        assert_eq!(again.segments.len(), 2);
    }

    #[test]
    fn a_high_quality_mono_source_keeps_a_mono_copy_at_48_khz() {
        let folder = tempfile::tempdir().unwrap();
        let mut audio = live(folder.path(), "12-1", Quality::High);
        // A 44.1 kHz microphone, resampled on the way.
        let format = PcmFormat::new(44_100, 1).unwrap();
        let samples: Vec<i16> = (0..44_100 * 2)
            .map(|i| ((i as f32 * 440.0 * std::f32::consts::TAU / 44_100.0).sin() * 8000.0) as i16)
            .collect();
        for piece in samples.chunks(22_050) {
            audio.append(format, piece).unwrap();
        }
        assert_eq!(audio.finish().unwrap().duration_ms, 2_000);
        let opus = folder.path().join("12-1.opus");
        assert_eq!(fs::read(&opus).unwrap()[28 + 9], 1);
        assert_eq!(compact_audio::open(&opus).unwrap().count(), 2 * 16_000);
        assert_eq!(files(folder.path()), ["12-1.opus"]);
    }

    #[test]
    fn a_speech_quality_recording_is_a_wav_as_before() {
        let folder = tempfile::tempdir().unwrap();
        let mut audio = live(folder.path(), "13-1", Quality::Speech);
        let sent = speech(3.0);
        for piece in sent.chunks(8000) {
            audio.append(PcmFormat::SPEECH, piece).unwrap();
        }
        assert_eq!(audio.finish().unwrap().duration_ms, 3_000);
        assert_eq!(files(folder.path()), ["13-1.wav"]);
        let mut saved = hound::WavReader::open(folder.path().join("13-1.wav")).unwrap();
        let read: Vec<i16> = saved.samples::<i16>().map(Result::unwrap).collect();
        assert_eq!(read, sent);

        // 48 kHz stereo sent for a speech-quality recording: only the WAV.
        let mut audio = live(folder.path(), "14-1", Quality::Speech);
        audio.append(stereo_48k(), &high(1.0, 2)).unwrap();
        assert_eq!(audio.finish().unwrap().duration_ms, 1_000);
        assert_eq!(files(folder.path()), ["13-1.wav", "14-1.wav"]);
    }

    #[test]
    fn the_first_piece_fixes_the_format_and_every_piece_holds_whole_frames() {
        let folder = tempfile::tempdir().unwrap();
        let mut audio = live(folder.path(), "15-1", Quality::High);
        // Refused pieces fix nothing.
        assert_eq!(
            audio.append(stereo_48k(), &[1, 2, 3]).unwrap_err(),
            INVALID_PCM
        );
        assert_eq!(audio.append(stereo_48k(), &[]).unwrap_err(), INVALID_PCM);
        assert_eq!(
            audio.append(PcmFormat::SPEECH, &[]).unwrap_err(),
            INVALID_MONO_PCM
        );
        assert!(audio.converter.is_none() && audio.high.is_none());
        audio.append(stereo_48k(), &high(0.5, 2)).unwrap();
        for other in [
            PcmFormat::SPEECH,
            PcmFormat::new(48_000, 1).unwrap(),
            PcmFormat::new(44_100, 2).unwrap(),
        ] {
            assert_eq!(
                audio.append(other, &[0; 960]).unwrap_err(),
                FORMAT_CHANGED,
                "{other:?}"
            );
        }
        assert_eq!(
            audio.append(stereo_48k(), &[0; 961]).unwrap_err(),
            INVALID_PCM
        );
        // Nothing refused reached either file.
        assert_eq!(audio.finish().unwrap().duration_ms, 500);
        let opus = folder.path().join("15-1.opus");
        assert_eq!(compact_audio::open(&opus).unwrap().count(), 8_000);
    }

    #[test]
    fn the_four_hour_limit_counts_speech_samples_before_anything_is_written() {
        let folder = tempfile::tempdir().unwrap();
        let mut audio = live(folder.path(), "16-1", Quality::High);
        // A one-second limit stands in for four hours.
        audio.limit = 16_000;
        // A 44.1 kHz stereo device: 0.6 s pieces.
        let format = PcmFormat::new(44_100, 2).unwrap();
        let piece = vec![1000i16; 2 * 26_460];
        audio.append(format, &piece).unwrap();
        audio.append(format, &piece).unwrap();
        // 1.2 s counted: no more, and nothing of the refused piece is kept.
        assert_eq!(audio.append(format, &piece).unwrap_err(), FOUR_HOURS);
        assert_eq!(audio.append(format, &piece).unwrap_err(), FOUR_HOURS);
        let outcome = audio.finish().unwrap();
        assert_eq!(outcome.duration_ms, 1_200);
        let opus = folder.path().join("16-1.opus");
        assert_eq!(compact_audio::open(&opus).unwrap().count(), 19_200);

        // At 16 kHz mono the limit is the recorder's, as before.
        let mut audio = live(folder.path(), "17-1", Quality::Speech);
        audio.limit = 16_000;
        audio.append(PcmFormat::SPEECH, &[0; 16_000]).unwrap();
        assert_eq!(
            audio.append(PcmFormat::SPEECH, &[0; 10]).unwrap_err(),
            FOUR_HOURS
        );
        audio.abandon();
    }

    #[test]
    fn cancelling_removes_the_copy_and_abandoning_completes_it() {
        let folder = tempfile::tempdir().unwrap();
        let mut audio = live(folder.path(), "18-1", Quality::High);
        audio.append(stereo_48k(), &high(1.5, 2)).unwrap();
        audio.cancel();
        // The caller then removes the WAV and the record.
        assert_eq!(files(folder.path()), ["18-1.wav"]);

        // Replaced before it was finished (the window was reloaded): the
        // WAV stays for a retry, and the copy is complete beside it, to take
        // its place.
        let mut audio = live(folder.path(), "19-1", Quality::High);
        for piece in high(2.0, 2).chunks(2 * 24_000) {
            audio.append(stereo_48k(), piece).unwrap();
        }
        audio.abandon();
        assert_eq!(
            files(folder.path()),
            ["18-1.wav", "19-1.hq.opus", "19-1.wav"]
        );
        assert_eq!(
            hound::WavReader::open(folder.path().join("19-1.wav"))
                .unwrap()
                .duration(),
            2 * 16_000
        );
        // Its thread lets go of it a moment later.
        let since = Instant::now();
        while compact_audio::held("19-1") && since.elapsed() < Duration::from_secs(20) {
            std::thread::sleep(Duration::from_millis(5));
        }
        assert!(compact_audio::compress(folder.path(), "19-1").unwrap() > 0);
        assert_eq!(files(folder.path()), ["18-1.wav", "19-1.opus"]);
        let opus = folder.path().join("19-1.opus");
        assert_eq!(compact_audio::open(&opus).unwrap().count(), 2 * 16_000);
    }

    /// Records `sent` (48 kHz stereo) in speech quality, in half-second
    /// pieces: what a high-quality recording whose copy fails must equal.
    #[cfg(unix)]
    fn speech_quality_samples(folder: &Path, id: &str, sent: &[i16]) -> (Vec<i16>, Outcome) {
        let mut audio = live(folder, id, Quality::Speech);
        for piece in sent.chunks(2 * 24_000) {
            audio.append(stereo_48k(), piece).unwrap();
        }
        let outcome = audio.finish().unwrap();
        let path = folder.join(format!("{id}.wav"));
        let samples = hound::WavReader::open(&path)
            .unwrap()
            .samples::<i16>()
            .map(Result::unwrap)
            .collect();
        fs::remove_file(path).unwrap();
        (samples, outcome)
    }

    #[cfg(unix)]
    fn wav_samples(path: &Path) -> Vec<i16> {
        hound::WavReader::open(path)
            .unwrap()
            .samples::<i16>()
            .map(Result::unwrap)
            .collect()
    }

    /// A high-quality copy whose output breaks once `reader` is dropped: a
    /// pipe nobody reads any more, as a full disk refuses every write. Its
    /// headers are written already.
    #[cfg(unix)]
    fn breakable_copy() -> (compact_audio::OpusWriter<File>, std::io::PipeReader) {
        let (reader, writer) = std::io::pipe().unwrap();
        let file = File::from(std::os::fd::OwnedFd::from(writer));
        let copy = compact_audio::OpusWriter::new(
            file,
            HIGH_RATE,
            2,
            HIGH_BITRATE_STEREO,
            opus::Application::Audio,
        )
        .unwrap();
        (copy, reader)
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn a_copy_that_cannot_be_started_leaves_the_whole_recording_in_the_wav() {
        let folder = tempfile::tempdir().unwrap();
        let mut sent = high(4.0, 2);
        sent.extend(vec![0; 2 * 48_000 * 6]);
        sent.extend(high(2.0, 2));
        let (expected, speech) = speech_quality_samples(folder.path(), "20-1", &sent);

        // A full disk: the copy's first page cannot be written.
        std::os::unix::fs::symlink("/dev/full", folder.path().join("21-1.hq.opus")).unwrap();
        let (seen, sink) = collector();
        let mut audio =
            LiveAudio::begin(folder.path(), "21-1", Quality::High, fake_engine(), sink, 0).unwrap();
        for piece in sent.chunks(2 * 24_000) {
            audio.append(stereo_48k(), piece).unwrap();
        }
        assert!(audio.high.is_none());
        assert_eq!(audio.converter.as_ref().unwrap().high_channels(), None);
        let outcome = audio.finish().unwrap();
        // The recording and its text are whole, as in speech quality.
        assert_eq!(outcome.duration_ms, 12_000);
        assert_eq!(outcome.segments.len(), 2);
        assert_eq!(outcome.segments, speech.segments);
        assert_eq!(*seen.lock().unwrap(), outcome.segments);
        // The WAV stays as the recording, every sample in it.
        assert_eq!(files(folder.path()), ["21-1.wav"]);
        assert_eq!(wav_samples(&folder.path().join("21-1.wav")), expected);
    }

    #[cfg(unix)]
    #[test]
    fn a_copy_that_stops_being_written_leaves_the_whole_recording_in_the_wav() {
        let folder = tempfile::tempdir().unwrap();
        let sent = high(3.0, 2);
        let (expected, speech) = speech_quality_samples(folder.path(), "22-0", &sent);

        // The disk fills up a second into the recording.
        let mut audio = live(folder.path(), "22-1", Quality::High);
        let mut pieces = sent.chunks(2 * 24_000);
        audio.append(stereo_48k(), pieces.next().unwrap()).unwrap();
        let (copy, reader) = breakable_copy();
        drop(reader);
        audio.high = Some(copy);
        for piece in pieces {
            audio.append(stereo_48k(), piece).unwrap();
        }
        // The copy is gone, and no more of it is made.
        assert!(audio.high.is_none());
        assert_eq!(audio.converter.as_ref().unwrap().high_channels(), None);
        assert_eq!(files(folder.path()), ["22-1.wav"]);
        let outcome = audio.finish().unwrap();
        assert_eq!(outcome.duration_ms, 3_000);
        assert_eq!(outcome.segments, speech.segments);
        assert_eq!(files(folder.path()), ["22-1.wav"]);
        assert_eq!(wav_samples(&folder.path().join("22-1.wav")), expected);

        // Or only once the recording ends: the copy cannot be ended.
        let (expected, _) = speech_quality_samples(folder.path(), "23-0", &sent[..2 * 48_000]);
        let mut audio = live(folder.path(), "23-1", Quality::High);
        let mut pieces = sent.chunks(2 * 24_000);
        audio.append(stereo_48k(), pieces.next().unwrap()).unwrap();
        let (copy, reader) = breakable_copy();
        audio.high = Some(copy);
        // Less than a page: nothing of it is written before the end.
        audio.append(stereo_48k(), pieces.next().unwrap()).unwrap();
        drop(reader);
        assert!(audio.high.is_some());
        assert_eq!(audio.finish().unwrap().duration_ms, 1_000);
        assert_eq!(files(folder.path()), ["22-1.wav", "23-1.wav"]);
        assert_eq!(wav_samples(&folder.path().join("23-1.wav")), expected);

        // Abandoned with a copy that cannot be ended: the WAV is left alone.
        let mut audio = live(folder.path(), "24-1", Quality::High);
        let mut pieces = sent.chunks(2 * 24_000);
        audio.append(stereo_48k(), pieces.next().unwrap()).unwrap();
        let (copy, reader) = breakable_copy();
        audio.high = Some(copy);
        drop(reader);
        audio.abandon();
        assert_eq!(files(folder.path()), ["22-1.wav", "23-1.wav", "24-1.wav"]);
    }

    #[test]
    fn recording_quality_is_speech_unless_asked_for_high() {
        assert_eq!(Quality::parse(None), Ok(Quality::Speech));
        assert_eq!(Quality::parse(Some("speech")), Ok(Quality::Speech));
        assert_eq!(Quality::parse(Some("high")), Ok(Quality::High));
        for other in ["", "HIGH", "hq", "lossless"] {
            assert!(Quality::parse(Some(other)).is_err(), "{other}");
        }
    }

    #[test]
    fn wav_bytes_round_trip() {
        let audio = speech(0.25);
        let bytes = wav_bytes(&audio);
        assert_eq!(bytes.len(), 44 + audio.len() * 2);
        let mut reader = hound::WavReader::new(std::io::Cursor::new(bytes)).unwrap();
        assert_eq!(reader.spec().sample_rate, 16000);
        let read: Vec<i16> = reader.samples::<i16>().map(Result::unwrap).collect();
        assert_eq!(read, audio);
    }

    /// Measures dictations with the real engine. `LAB_DICTATIONS` is a folder
    /// of 16 kHz WAV files with a `list.json` ([{name, lang}]), `LAB_MODEL` a
    /// model, and `LAB_ONLY` a part of the names. `LAB_LANGUAGES` are those the
    /// user speaks, with commas; with `LAB_JOINED`, the pieces are joined as
    /// for a saved recording. `SONOLECT_GRAPHICS_CARD` names the card, and
    /// `SONOLECT_SPEECH_PROGRAM` the program whose `--speech-worker` is measured
    /// instead of the engine in this process. `SONOLECT_CARD_PROGRAMS` is where
    /// it keeps what the driver made (see `card_programs.rs`); with
    /// `LAB_AT_ONCE` the dictation does not wait for the rest of it.
    #[test]
    #[ignore = "needs a model and recordings"]
    fn dictation_lab() {
        let var = |name| std::env::var(name).unwrap_or_default();
        let folder = PathBuf::from(var("LAB_DICTATIONS"));
        let model = PathBuf::from(var("LAB_MODEL"));
        let started = Instant::now();
        super::super::local_engine::load_now(&model).unwrap();
        println!("LOADED {} ms", started.elapsed().as_millis());
        // As after the start: with `LAB_AT_ONCE`, the dictation begins at once.
        if var("LAB_AT_ONCE").is_empty() {
            while super::super::local_engine::rest() {
                thread::sleep(Duration::from_millis(100));
            }
            println!("RESTED {} ms", started.elapsed().as_millis());
        } else {
            super::super::local_engine::rest();
        }
        *OPTIONS.lock().unwrap() = Some(DictationOptions {
            languages: known_languages(
                &var("LAB_LANGUAGES")
                    .split(',')
                    .map(str::to_owned)
                    .collect::<Vec<_>>(),
            ),
            ..Default::default()
        });
        let list: Vec<serde_json::Value> =
            serde_json::from_slice(&fs::read(folder.join("list.json")).unwrap()).unwrap();
        for entry in list {
            let name = entry["name"].as_str().unwrap();
            if !name.contains(&var("LAB_ONLY")) {
                continue;
            }
            let samples: Vec<i16> = hound::WavReader::open(folder.join(format!("{name}.wav")))
                .unwrap()
                .into_samples::<i16>()
                .map(Result::unwrap)
                .collect();
            let language = entry["lang"].as_str().map(str::to_owned);
            let mut hears = local_transcriber(language, model.clone(), Utterance::Recording, false);
            let times = Arc::new(TestMutex::new(vec![]));
            let took = Arc::clone(&times);
            let no_context = !var("LAB_NO_CONTEXT").is_empty();
            let timed: Transcriber = Box::new(move |samples| {
                if no_context {
                    BEFORE.take();
                }
                let started = Instant::now();
                let result = hears(samples);
                took.lock().unwrap().push(started.elapsed().as_millis());
                result
            });
            let (pieces, sink) = collector();
            let outcome = if var("LAB_JOINED").is_empty() {
                let mut transcript = Transcript::new(timed, sink);
                let mut chunker = Chunker::default();
                let mut chunks = chunker.push(&samples);
                chunks.extend(chunker.finish());
                for chunk in &chunks {
                    transcript.add(chunk);
                }
                transcript.into_outcome(samples.len() as u64)
            } else {
                let samples = samples.iter().map(|sample| Ok(*sample));
                transcribe_samples(samples, Pieces::new(SILENCE_RMS), timed, sink).unwrap()
            };
            super::super::local_engine::rest();
            assert_eq!(outcome.error, None);
            let pieces: Vec<_> = pieces
                .lock()
                .unwrap()
                .iter()
                .map(|s| s.text.clone())
                .collect();
            println!(
                "LAB {}",
                serde_json::json!({
                    "name": name,
                    "ms": *times.lock().unwrap(),
                    "pieces": pieces,
                    "text": outcome.text,
                    "language": outcome.language,
                })
            );
        }
    }

    /// Dictates a recording at the speed of speech, with the words shown while
    /// they are spoken. The same variables as above; `LAB_CLIP` names the file.
    #[test]
    #[ignore = "needs a model and a recording"]
    fn live_lab() {
        let model = PathBuf::from(std::env::var("LAB_MODEL").unwrap());
        let samples: Vec<i16> = hound::WavReader::open(std::env::var("LAB_CLIP").unwrap())
            .unwrap()
            .into_samples::<i16>()
            .map(Result::unwrap)
            .collect();
        super::super::local_engine::load_now(&model).unwrap();
        for previews in [false, true] {
            let folder = tempfile::tempdir().unwrap();
            let wav = folder.path().join("lab.wav");
            let started = Instant::now();
            let now = move || started.elapsed().as_millis();
            let hears = local_transcriber(None, model.clone(), Utterance::Dictation, false);
            let sink: PartialSink = Box::new(move |segments, _| {
                println!("{:6} FINAL   {}", now(), segments[0].text);
            });
            let mut recorder = Recorder::begin(&wav, hears, sink, 0).unwrap();
            if previews {
                recorder.show_open_piece(local_previewer(
                    None,
                    model.clone(),
                    true,
                    false,
                    move |start, text| println!("{:6} preview {start}: {text}", now()),
                ));
            }
            for tenth in samples.chunks(1_600) {
                recorder.append(&pcm(tenth)).unwrap();
                thread::sleep(Duration::from_millis(100));
            }
            let ended = Instant::now();
            let outcome = recorder.finish().unwrap();
            println!(
                "LIVE previews {previews}: ready {} ms after the end: {}",
                ended.elapsed().as_millis(),
                outcome.text
            );
        }
    }
}
