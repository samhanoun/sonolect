//! One side of a call: its sound, in step with the clock both sides share.
//!
//! A microphone and a loudspeaker are two devices with two clocks, and one of
//! them may give nothing for a while: Windows hands over no sound while
//! nothing plays, a microphone can be unplugged, the page can hang. What is
//! missing is filled with silence, so that a moment is at the same place on
//! both sides, however long the call is.

use super::super::*;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Side {
    You,
    Others,
}

impl Side {
    /// In the names of its files and on its segments.
    pub fn word(self) -> &'static str {
        match self {
            Self::You => "you",
            Self::Others => "others",
        }
    }
}

/// The time of a call. While the computer sleeps, a call does not go on.
pub struct Clock {
    started: Instant,
    seen: Duration,
    left_out: Duration,
}

/// The clock is read several times a second. When it was not for this long,
/// nothing ran at all.
const LONGEST_BREAK: Duration = Duration::from_secs(10);

impl Clock {
    pub fn start() -> Self {
        Self {
            started: Instant::now(),
            seen: Duration::ZERO,
            left_out: Duration::ZERO,
        }
    }

    pub fn now(&mut self) -> Duration {
        self.at(self.started.elapsed())
    }

    fn at(&mut self, elapsed: Duration) -> Duration {
        let pause = elapsed.saturating_sub(self.seen);
        if pause > LONGEST_BREAK {
            self.left_out += pause - LONGEST_BREAK;
        }
        self.seen = self.seen.max(elapsed);
        self.seen - self.left_out
    }
}

fn samples_in(time: Duration) -> u64 {
    time.as_millis() as u64 * SAMPLE_RATE / 1000
}

/// Two devices may drift apart this far before one is moved.
const DRIFT: i64 = SAMPLE_RATE as i64;

/// What has to happen before a piece is added.
#[derive(Debug, PartialEq, Eq)]
enum Place {
    Here,
    /// After so many samples of silence.
    After(u64),
    /// The side is ahead of the clock, and nobody speaks in this piece.
    LeaveOut,
}

/// Where a piece that has just arrived belongs. `after_pause`: nothing came
/// for a while, so it is not the next piece of a stream that runs.
fn place(due: u64, written: u64, piece: u64, after_pause: bool, silent: bool) -> Place {
    let behind = due as i64 - (written + piece) as i64;
    if behind > 0 && (after_pause || behind >= DRIFT) {
        Place::After(behind as u64)
    } else if behind <= -DRIFT && silent {
        Place::LeaveOut
    } else {
        Place::Here
    }
}

/// What somebody at the computer can see of a side: how loud it is, whether
/// anybody speaks and whether there is any sound at all.
#[derive(Default)]
pub struct Hearing {
    peak: f32,
    /// The room when nobody speaks.
    floor: Option<f32>,
    spoken_at: Duration,
    alive_at: Duration,
    /// There was a sound since the call began.
    alive: bool,
}

/// Softer than any microphone that is on.
const DEAD: u16 = 8;
/// A voice is so much louder than the room.
const OVER_THE_ROOM: f32 = 4.0;
/// The room may become louder, by so much with each frame.
const ROOM_RISES: f32 = 1.001;

impl Hearing {
    fn hear(&mut self, now: Duration, samples: &[i16]) {
        let loudest = samples.iter().map(|s| s.unsigned_abs()).max().unwrap_or(0);
        self.peak = self.peak.max(f32::from(loudest) / f32::from(i16::MAX));
        if loudest > DEAD {
            self.alive = true;
            self.alive_at = now;
        }
        for level in frame_levels(samples) {
            // No room is so silent: the microphone is off, or held back.
            if level < 1.0 {
                continue;
            }
            let room = self
                .floor
                .map_or(level, |floor| level.min(floor * ROOM_RISES))
                .max(1.0);
            self.floor = Some(room);
            if level > SILENCE_RMS.max(room * OVER_THE_ROOM) {
                self.spoken_at = now;
            }
        }
    }

    /// The loudest moment since it was asked last.
    fn take_peak(&mut self) -> f32 {
        std::mem::take(&mut self.peak).min(1.0)
    }
}

/// How a side is doing.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SideState {
    pub level: f32,
    /// How long nobody has spoken on it.
    pub quiet_ms: u64,
    /// How long there has been no sound at all, not even that of a room.
    pub dead_ms: u64,
    /// There was a sound since the call began.
    pub heard: bool,
}

pub struct Track {
    recorder: Recorder,
    /// For the format its sound comes in, which changes with the device.
    converter: Option<Converter>,
    last_piece: Option<Duration>,
    /// A stream that runs never pauses longer.
    longest_pause: Duration,
    hearing: Hearing,
}

impl Track {
    pub fn new(recorder: Recorder, longest_pause: Duration) -> Self {
        Self {
            recorder,
            converter: None,
            last_piece: None,
            longest_pause,
            hearing: Hearing::default(),
        }
    }

    /// Adds a piece that has just arrived.
    pub fn add(&mut self, now: Duration, format: PcmFormat, samples: &[i16]) -> Result<(), String> {
        let channels = usize::from(format.channels);
        if samples.is_empty() || !samples.len().is_multiple_of(channels) {
            return Err(invalid_pcm(format).into());
        }
        if self
            .converter
            .as_ref()
            .is_some_and(|converter| converter.format() != format)
        {
            self.end_format()?;
        }
        let converter = match &mut self.converter {
            Some(converter) => converter,
            None => self.converter.insert(Converter::new(format, false)?),
        };
        let speech = converter.push(samples)?.speech;
        self.place(now, &speech)
    }

    fn place(&mut self, now: Duration, speech: &[i16]) -> Result<(), String> {
        let after_pause = self
            .last_piece
            .is_none_or(|last| now.saturating_sub(last) > self.longest_pause);
        self.last_piece = Some(now);
        if speech.is_empty() {
            return Ok(());
        }
        self.hearing.hear(now, speech);
        match place(
            samples_in(now),
            self.recorder.samples,
            speech.len() as u64,
            after_pause,
            is_silent(speech, SILENCE_RMS),
        ) {
            Place::LeaveOut => return Ok(()),
            Place::After(silence) => self.fill(silence)?,
            Place::Here => {}
        }
        self.recorder.append_samples(speech).map(drop)
    }

    /// How much of it is written down.
    pub fn length_ms(&self) -> u64 {
        self.recorder.recorded_ms()
    }

    /// Follows the clock while nothing arrives. A little is left open: the
    /// next piece may be on its way.
    pub fn keep_up(&mut self, now: Duration) -> Result<(), String> {
        let waited = now.saturating_sub(self.last_piece.unwrap_or_default());
        if waited <= self.longest_pause {
            return Ok(());
        }
        let due = samples_in(now - self.longest_pause);
        self.fill(due.saturating_sub(self.recorder.samples))
    }

    /// Adds silence, in pieces, so that hours of it need no memory.
    fn fill(&mut self, mut samples: u64) -> Result<(), String> {
        const SECOND: usize = SAMPLE_RATE as usize;
        while samples > 0 {
            let piece = samples.min(SAMPLE_RATE) as usize;
            self.recorder.append_samples(&[0; SECOND][..piece])?;
            samples -= piece as u64;
        }
        Ok(())
    }

    /// What the converter still holds, before a device with another format
    /// takes over or the call ends.
    fn end_format(&mut self) -> Result<(), String> {
        let Some(mut converter) = self.converter.take() else {
            return Ok(());
        };
        self.recorder.append_last(&converter.finish()?.speech)
    }

    pub fn state(&mut self, now: Duration) -> SideState {
        let since = |then: Duration| now.saturating_sub(then).as_millis() as u64;
        SideState {
            level: self.hearing.take_peak(),
            quiet_ms: since(self.hearing.spoken_at),
            dead_ms: since(self.hearing.alive_at),
            heard: self.hearing.alive,
        }
    }

    /// Makes the side as long as the call. Its file is then complete.
    pub fn end(&mut self, now: Duration) -> Result<(), String> {
        self.end_format()?;
        let missing = samples_in(now).saturating_sub(self.recorder.samples);
        // At the limit there is no room for it, and nothing is lost.
        let _ = self.fill(missing);
        self.recorder.sync_header()
    }

    /// Waits for its last words.
    pub fn finish(self) -> Result<Outcome, String> {
        self.recorder.finish()
    }

    pub fn abandon(self) {
        self.recorder.abandon();
    }

    /// The samples that wait for a pause to be cut.
    #[cfg(test)]
    pub fn pending(&self) -> usize {
        self.recorder.chunker.pending.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SECOND: u64 = SAMPLE_RATE;

    fn seconds(seconds: f32) -> Duration {
        Duration::from_secs_f32(seconds)
    }

    #[test]
    fn a_stream_that_runs_is_only_moved_when_it_drifts() {
        let half = SECOND / 2;
        assert_eq!(place(half, 0, half, false, false), Place::Here);
        // A late piece, and then one that comes early.
        assert_eq!(
            place(10 * SECOND, 9 * SECOND, half, false, false),
            Place::Here
        );
        assert_eq!(
            place(10 * SECOND, 10 * SECOND, half, false, false),
            Place::Here
        );
        assert_eq!(
            place(10 * SECOND, 8 * SECOND, half, false, false),
            Place::After(3 * half)
        );
        assert_eq!(
            place(10 * SECOND, 11 * SECOND, half, false, true),
            Place::LeaveOut
        );
        // A word is never left out.
        assert_eq!(
            place(10 * SECOND, 11 * SECOND, half, false, false),
            Place::Here
        );
    }

    #[test]
    fn after_a_pause_a_piece_goes_where_it_was_heard() {
        assert_eq!(place(300, 0, 200, true, false), Place::After(100));
        assert_eq!(place(200, 0, 200, true, false), Place::Here);
    }

    #[test]
    fn a_computer_that_slept_adds_a_short_pause_only() {
        let mut clock = Clock::start();
        assert_eq!(clock.at(seconds(1.0)), seconds(1.0));
        assert_eq!(clock.at(seconds(1.5)), seconds(1.5));
        // Three hours.
        assert_eq!(clock.at(seconds(10_801.5)), seconds(11.5));
        assert_eq!(clock.at(seconds(10_802.5)), seconds(12.5));
        // It never goes back.
        assert_eq!(clock.at(seconds(10_802.0)), seconds(12.5));
    }

    fn noise(samples: usize, loud: i32) -> Vec<i16> {
        let mut random = 99u32;
        (0..samples)
            .map(|_| {
                random = random.wrapping_mul(1_103_515_245).wrapping_add(12_345);
                (((random >> 16) as i32 % (2 * loud + 1)) - loud) as i16
            })
            .collect()
    }

    #[test]
    fn tells_a_voice_from_a_loud_room_and_a_room_from_nothing() {
        let mut side = Hearing::default();
        // The fan of a computer.
        for second in 1..=30 {
            side.hear(seconds(second as f32), &noise(16_000, 400));
        }
        assert!(side.alive);
        assert_eq!(side.alive_at, seconds(30.0));
        assert_eq!(side.spoken_at, Duration::ZERO);
        side.hear(seconds(31.0), &noise(3_200, 6_000));
        assert_eq!(side.spoken_at, seconds(31.0));
        assert!(side.take_peak() > 0.1);
        assert_eq!(side.take_peak(), 0.0);
        // Muted by its switch.
        side.hear(seconds(32.0), &[0; 16_000]);
        assert_eq!(side.alive_at, seconds(31.0));
        // After that, the fan is no voice either.
        side.hear(seconds(33.0), &noise(16_000, 400));
        assert_eq!(side.spoken_at, seconds(31.0));
    }

    #[test]
    fn somebody_who_never_pauses_is_still_heard() {
        let mut side = Hearing::default();
        let voice = super::super::echo::tests::voice(120.0, 5);
        for (second, piece) in voice.chunks(8_000).enumerate() {
            let now = seconds(second as f32 / 2.0);
            side.hear(now, piece);
            assert!(now - side.spoken_at < seconds(3.0), "{second}");
        }
    }
}
