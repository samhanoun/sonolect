//! Reads the sound of an audio or video file from disk, a stretch at a time.
//!
//! The web view decodes a file whole, in memory: a recording of two hours no
//! longer fits. Here a file of any length takes the memory of one second.

use std::{fs::File, path::Path};

use symphonia::core::{
    codecs::audio::{well_known::CODEC_ID_OPUS, AudioDecoder, AudioDecoderOptions},
    errors::Error,
    formats::{probe::Hint, FormatOptions, FormatReader, TrackType},
    io::MediaSourceStream,
    meta::MetadataOptions,
};

use super::resample::PcmFormat;

/// This kind of file is not known here; the web view may still read it.
pub const UNSUPPORTED: &str = "This file cannot be read.";
/// A video without sound, say.
pub const NO_SOUND: &str = "There is no sound in this file.";

enum Decoder {
    Known(Box<dyn AudioDecoder>),
    /// Decoded to 16 kHz mono, whatever the file holds.
    Opus(Box<opus::Decoder>),
}

pub struct AudioFile {
    format: Box<dyn FormatReader>,
    track: u32,
    decoder: Decoder,
    duration_ms: Option<u64>,
    /// Decoded, and not handed out yet.
    held: Vec<i16>,
    rate: u32,
    /// Whether any sound was decoded.
    heard: bool,
    over: bool,
    scratch: Vec<f32>,
}

impl AudioFile {
    /// `name` is what the user calls the file: its ending is a hint only.
    pub fn open(path: &Path, name: &str) -> Result<Self, String> {
        let file = File::open(path).map_err(|_| UNSUPPORTED)?;
        let mut hint = Hint::new();
        if let Some((_, ending)) = name.rsplit_once('.') {
            hint.with_extension(&ending.to_lowercase());
        }
        let format = symphonia::default::get_probe()
            .probe(
                &hint,
                MediaSourceStream::new(Box::new(file), Default::default()),
                FormatOptions::default(),
                MetadataOptions::default(),
            )
            .map_err(|_| UNSUPPORTED)?;
        let track = format.default_track(TrackType::Audio).ok_or(NO_SOUND)?;
        let params = track
            .codec_params
            .as_ref()
            .and_then(|params| params.audio())
            .ok_or(UNSUPPORTED)?;
        let decoder = if params.codec == CODEC_ID_OPUS {
            Decoder::Opus(Box::new(
                opus::Decoder::new(PcmFormat::SPEECH.rate, opus::Channels::Mono)
                    .map_err(|_| UNSUPPORTED)?,
            ))
        } else {
            Decoder::Known(
                symphonia::default::get_codecs()
                    .make_audio_decoder(params, &AudioDecoderOptions::default())
                    .map_err(|_| UNSUPPORTED)?,
            )
        };
        let from_frames = || {
            let rate = u64::from(params.sample_rate.filter(|rate| *rate > 0)?);
            Some(track.num_frames? * 1000 / rate)
        };
        let duration_ms = track
            .time_base
            .zip(track.duration)
            .and_then(|(base, duration)| base.calc_duration(duration))
            .and_then(|time| u64::try_from(time.as_millis()).ok())
            .or_else(from_frames)
            .filter(|ms| *ms > 0);
        Ok(Self {
            track: track.id,
            decoder,
            duration_ms,
            held: Vec::new(),
            rate: 0,
            heard: false,
            over: false,
            scratch: Vec::new(),
            format,
        })
    }

    /// How long it says it is; some files do not say.
    pub fn duration_ms(&self) -> Option<u64> {
        self.duration_ms
    }

    /// The next second or so, mixed down to one channel at the file's own
    /// rate. `None` at the end.
    pub fn next(&mut self) -> Result<Option<(PcmFormat, Vec<i16>)>, String> {
        while !self.over && (self.held.is_empty() || self.held.len() < self.rate as usize) {
            let rate = self.rate;
            let before = self.held.len();
            if !self.decode_packet()? {
                self.over = true;
            } else if before > 0 && self.rate != rate {
                // The rate changes in the middle of the file.
                let after = self.held.split_off(before);
                let full = std::mem::replace(&mut self.held, after);
                return Ok(Some((PcmFormat::new(rate, 1)?, full)));
            }
        }
        if self.held.is_empty() {
            return if self.heard {
                Ok(None)
            } else {
                Err(UNSUPPORTED.into())
            };
        }
        Ok(Some((
            PcmFormat::new(self.rate, 1)?,
            std::mem::take(&mut self.held),
        )))
    }

    /// Adds one packet of the track to what is held. `false` at the end.
    fn decode_packet(&mut self) -> Result<bool, String> {
        let packet = match self.format.next_packet() {
            Ok(Some(packet)) => packet,
            Ok(None) => return Ok(false),
            // Cut off, or damaged from here on: what came before is kept.
            Err(_) if self.heard => return Ok(false),
            Err(_) => return Err(UNSUPPORTED.into()),
        };
        if packet.track_id != self.track {
            return Ok(true);
        }
        match &mut self.decoder {
            Decoder::Opus(decoder) => {
                // 120 ms is the longest Opus packet.
                let mut frame = [0i16; 1920];
                if let Ok(decoded) = decoder.decode(&packet.data, &mut frame, false) {
                    self.rate = PcmFormat::SPEECH.rate;
                    self.held.extend_from_slice(&frame[..decoded]);
                    self.heard |= decoded > 0;
                }
            }
            Decoder::Known(decoder) => match decoder.decode(&packet) {
                Ok(sound) => {
                    let channels = sound.spec().channels().count().max(1);
                    // What is held grows to a second of this: a rate that no
                    // sound has would fill the memory first.
                    self.rate = PcmFormat::new(sound.spec().rate(), 1)
                        .map_err(|_| UNSUPPORTED)?
                        .rate;
                    self.scratch.resize(sound.samples_interleaved(), 0.0);
                    sound.copy_to_slice_interleaved(&mut self.scratch);
                    self.held
                        .extend(self.scratch.chunks_exact(channels).map(|frame| {
                            let mixed = frame.iter().sum::<f32>() / channels as f32;
                            (mixed.clamp(-1.0, 1.0) * f32::from(i16::MAX)) as i16
                        }));
                    self.heard |= !self.scratch.is_empty();
                }
                // One damaged packet is skipped.
                Err(Error::DecodeError(_)) => {}
                Err(_) if self.heard => return Ok(false),
                Err(_) => return Err(UNSUPPORTED.into()),
            },
        }
        Ok(true)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn fixture(name: &str) -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("fixtures")
            .join(name)
    }

    fn read(path: &Path, name: &str) -> Result<(u32, Vec<i16>), String> {
        let mut file = AudioFile::open(path, name)?;
        let (mut rate, mut sound) = (0, Vec::new());
        while let Some((format, samples)) = file.next()? {
            assert_eq!(format.channels, 1);
            rate = format.rate;
            sound.extend(samples);
        }
        Ok((rate, sound))
    }

    /// How often a second the sound crosses zero upwards: its pitch.
    fn pitch(rate: u32, sound: &[i16]) -> f64 {
        // Encoders add a little silence at both ends.
        let middle = &sound[sound.len() / 4..sound.len() * 3 / 4];
        let crossings = middle
            .windows(2)
            .filter(|pair| pair[0] < 0 && pair[1] >= 0)
            .count();
        crossings as f64 * f64::from(rate) / middle.len() as f64
    }

    #[test]
    fn reads_the_usual_kinds_of_files() {
        // 1.2 seconds of 440 Hz, in stereo.
        for name in ["tone.mp3", "tone.m4a", "tone.ogg", "tone.webm"] {
            let (rate, sound) = read(&fixture("tone").join(name), name).expect(name);
            let seconds = sound.len() as f64 / f64::from(rate);
            assert!((1.15..1.4).contains(&seconds), "{name}: {seconds} s");
            let pitch = pitch(rate, &sound);
            assert!((435.0..445.0).contains(&pitch), "{name}: {pitch} Hz");
        }
    }

    #[test]
    fn the_ending_is_only_a_hint() {
        let (_, sound) = read(&fixture("tone/tone.m4a"), "voice.mp3").expect("read");
        assert!(!sound.is_empty());
    }

    #[test]
    fn a_file_that_holds_no_sound_is_refused() {
        let text = fixture("two-speakers.rttm");
        assert_eq!(read(&text, "two-speakers.mp3").unwrap_err(), UNSUPPORTED);
        assert_eq!(
            read(&fixture("missing.mp3"), "missing.mp3").unwrap_err(),
            UNSUPPORTED
        );
    }

    #[test]
    fn a_file_that_was_cut_off_is_read_as_far_as_it_goes() {
        let whole = std::fs::read(fixture("tone/tone.mp3")).expect("fixture");
        let path = std::env::temp_dir().join(format!("sonolect-cut-{}.mp3", std::process::id()));
        std::fs::write(&path, &whole[..whole.len() / 2]).expect("write");
        let read = read(&path, "cut.mp3");
        let _ = std::fs::remove_file(&path);
        let (rate, sound) = read.expect("read");
        let seconds = sound.len() as f64 / f64::from(rate);
        assert!((0.4..0.9).contains(&seconds), "{seconds} s");
    }

    #[test]
    fn a_rate_that_no_sound_has_is_refused_before_anything_is_kept() {
        let rate: u32 = 3_000_000_000;
        let mut wav = Vec::new();
        wav.extend(b"RIFF\x24\x10\0\0WAVEfmt \x10\0\0\0\x01\0\x01\0");
        wav.extend(rate.to_le_bytes());
        wav.extend(rate.to_le_bytes());
        wav.extend(b"\x02\0\x10\0data\0\x10\0\0");
        wav.extend([0u8; 4096]);
        let path = std::env::temp_dir().join(format!("sonolect-rate-{}.wav", std::process::id()));
        std::fs::write(&path, wav).expect("write");
        let mut file = AudioFile::open(&path, "rate.wav").expect("a sound file");
        let read = file.next();
        let _ = std::fs::remove_file(&path);
        assert_eq!(read.unwrap_err(), UNSUPPORTED);
        assert!(file.held.is_empty());
    }
}
