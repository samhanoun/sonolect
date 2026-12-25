//! Tells a voice from other sound, without a model.
//!
//! Whisper writes something for every sound it is given: from a fan or a
//! keyboard it invents whole sentences. A voice repeats itself with every
//! vibration of the vocal cords, and noise does not. On its own that would
//! miss whispered words, so it only decides together with how sure the engine
//! was of its text (see `is_invented`).

/// One answer per 20 ms of 16 kHz audio.
const FRAME_MS: u64 = 20;
/// Most hum and rumble is below this, and would hide a voice. A deep voice is
/// still heard above it, in its overtones.
const RUMBLE_HZ: f32 = 160.0;
/// The voice is looked for at 4 kHz.
const DECIMATION: usize = 4;
const STEP: usize = 80;
/// 40 ms, two periods of a deep voice.
const WINDOW: usize = 160;
/// One period of a voice, from 400 Hz down to 70 Hz.
const SHORTEST_PERIOD: usize = 10;
const LONGEST_PERIOD: usize = 57;
/// How alike two periods of a voice are, from 0 to 1. Measured: noise, clicks
/// and chords stay under 0.6, and a voice in as loud a noise is over it.
const ALIKE: f32 = 0.6;
/// Quieter than this (about -58 dBFS) is not looked at.
const FAINT: f32 = 40.0 / 32768.0;
/// A tone that keeps its pitch for this long (0.5 s) is a machine: a voice
/// glides.
const STEADY_FRAMES: usize = 25;

/// A stretch with fewer voiced frames than this (80 ms) has no voice in it.
/// "Stop.", with its one short vowel, has five.
const FEWEST_VOICED: usize = 4;
/// Text the engine is less sure of than this, from 0 to 1, is a guess.
/// Measured: 0.01 to 0.52 for text invented from noise, 0.85 and more for
/// whispered phrases.
const SURE: f32 = 0.6;
/// The engine's timings are rough: a voice this near still counts.
const MARGIN_MS: u64 = 500;
/// Enough voice for the engine to detect its language. Measured: 15 to 20
/// frames for most single words, 38 and more for the shortest sentences, 27
/// for one in a hum as loud.
const FAIR_LANGUAGE: usize = 24;
/// Enough voice to rely on the language that was detected. A slow word has up
/// to 46 frames, and one in six was taken for another language.
const CLEAR_LANGUAGE: usize = 50;

/// For each 20 ms of 16 kHz samples, whether a voice is heard.
pub fn voiced_frames(samples: &[f32]) -> Vec<bool> {
    let low: Vec<f32> = without_rumble(samples)
        .as_chunks::<DECIMATION>()
        .0
        .iter()
        .map(|four| four.iter().sum::<f32>() / DECIMATION as f32)
        .collect();
    let periods: Vec<Option<usize>> = low
        .windows(WINDOW + LONGEST_PERIOD)
        .step_by(STEP)
        .map(period)
        .collect();
    periods
        .chunk_by(|one, next| one == next)
        .flat_map(|same| {
            let voiced = same[0].is_some() && same.len() < STEADY_FRAMES;
            std::iter::repeat_n(voiced, same.len())
        })
        .collect()
}

/// A fourth-order Butterworth high-pass filter.
fn without_rumble(samples: &[f32]) -> Vec<f32> {
    let mut samples = samples.to_vec();
    let turn = std::f32::consts::TAU * RUMBLE_HZ / 16_000.0;
    for q in [0.541_196_1, 1.306_563] {
        let (sine, cosine) = turn.sin_cos();
        let alpha = sine / (2.0 * q);
        let scale = 1.0 / (1.0 + alpha);
        let gain = (1.0 + cosine) / 2.0 * scale;
        let (back1, back2) = (-2.0 * cosine * scale, (1.0 - alpha) * scale);
        let (mut in1, mut in2, mut out1, mut out2) = (0.0, 0.0, 0.0, 0.0);
        for sample in &mut samples {
            let input = *sample;
            let output = gain * (input - 2.0 * in1 + in2) - back1 * out1 - back2 * out2;
            (in2, in1, out2, out1) = (in1, input, out1, output);
            *sample = output;
        }
    }
    samples
}

/// The period at which the sound repeats itself, if it does as a voice would.
fn period(sound: &[f32]) -> Option<usize> {
    let energy = |part: &[f32]| part.iter().map(|sample| sample * sample).sum::<f32>();
    let first = energy(&sound[..WINDOW]);
    if first < FAINT * FAINT * WINDOW as f32 {
        return None;
    }
    // Any sound is alike to itself a moment later. It only counts once it has
    // been different in between.
    let mut differed = false;
    let mut best = (ALIKE, None);
    for period in 1..=LONGEST_PERIOD {
        let later = &sound[period..period + WINDOW];
        let product: f32 = sound.iter().zip(later).map(|(a, b)| a * b).sum();
        let alike = product / (first * energy(later)).sqrt().max(f32::MIN_POSITIVE);
        differed |= alike < ALIKE / 2.0;
        if differed && period >= SHORTEST_PERIOD && alike > best.0 {
            best = (alike, Some(period));
        }
    }
    best.1
}

pub fn has_voice(voiced: &[bool]) -> bool {
    voiced.iter().filter(|voiced| **voiced).count() >= FEWEST_VOICED
}

/// How well the language of some speech can be told from its sound.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum LanguageClue {
    /// Enough of it to be sure.
    Clear,
    /// A short sentence, or one slow word: the engine can tell, but may be
    /// wrong.
    Fair,
    /// A word or two: a "oui" on its own is taken for Chinese.
    Weak,
    /// No voice: noise, or whispered words, which the engine tells well.
    Unvoiced,
}

pub fn language_clue(voiced: &[bool]) -> LanguageClue {
    match voiced.iter().filter(|voiced| **voiced).count() {
        CLEAR_LANGUAGE.. => LanguageClue::Clear,
        FAIR_LANGUAGE.. => LanguageClue::Fair,
        FEWEST_VOICED.. => LanguageClue::Weak,
        _ => LanguageClue::Unvoiced,
    }
}

/// Whether text that the engine places from `start_ms` to `end_ms` was made
/// up: no voice is heard there, and the engine was not sure of it either.
pub fn is_invented(voiced: &[bool], start_ms: u64, end_ms: u64, sureness: f32) -> bool {
    if sureness >= SURE {
        return false;
    }
    let end = (end_ms.saturating_add(MARGIN_MS) / FRAME_MS).min(voiced.len() as u64) as usize;
    let start = ((start_ms.saturating_sub(MARGIN_MS) / FRAME_MS) as usize).min(end);
    !has_voice(&voiced[start..end])
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f32::consts::TAU;

    const SECOND: usize = 16_000;

    /// The same noise every time, from -1 to 1.
    fn noise(length: usize) -> Vec<f32> {
        let mut state = 0x2545_F491u32;
        (0..length)
            .map(|_| {
                state ^= state << 13;
                state ^= state >> 17;
                state ^= state << 5;
                state as f32 / u32::MAX as f32 * 2.0 - 1.0
            })
            .collect()
    }

    /// A buzz like that of the vocal cords, gliding as speech does.
    fn voice(length: usize, pitch: f32, level: f32) -> Vec<f32> {
        let mut phase = 0.0;
        (0..length)
            .map(|i| {
                let glide = 1.0 + 0.15 * (i as f32 / SECOND as f32 * TAU * 0.7).sin();
                phase += pitch * glide / SECOND as f32;
                let harmonics = (1..=8).map(|k| (phase * k as f32 * TAU).sin() / k as f32);
                harmonics.sum::<f32>() * level
            })
            .collect()
    }

    /// Mains hum with its overtones.
    fn hum(length: usize, pitch: f32, level: f32) -> Vec<f32> {
        (0..length)
            .map(|i| {
                let phase = i as f32 / SECOND as f32 * pitch;
                let overtones =
                    (1..=5).map(|k| ((phase * k as f32).fract() * TAU).sin() / k as f32);
                overtones.sum::<f32>() * level
            })
            .collect()
    }

    /// A car or a fan: noise that is all in its low notes.
    fn rumble(length: usize, level: f32) -> Vec<f32> {
        let mut last = 0.0;
        noise(length)
            .iter()
            .map(|sample| {
                last = last * 0.97 + sample * 0.03;
                last * level * 8.0
            })
            .collect()
    }

    fn count(samples: &[f32]) -> usize {
        voiced_frames(samples).iter().filter(|v| **v).count()
    }

    #[test]
    fn hears_deep_and_high_voices_quiet_ones_and_ones_in_noise() {
        for pitch in [85.0, 120.0, 210.0, 330.0] {
            for level in [0.2, 0.005] {
                let heard = count(&voice(SECOND, pitch, level));
                assert!(heard >= 40, "{pitch} Hz at {level}: {heard} of 50");
            }
            let mixed: Vec<f32> = voice(SECOND, pitch, 0.1)
                .iter()
                .zip(noise(SECOND))
                .map(|(voice, noise)| voice + noise * 0.1)
                .collect();
            assert!(
                count(&mixed) >= 25,
                "{pitch} Hz in noise: {}",
                count(&mixed)
            );
            // Under a hum or rumble as loud as the voice, enough is left to
            // know that somebody speaks.
            for (name, low) in [
                ("hum", hum(SECOND, 50.0, 0.1)),
                ("rumble", rumble(SECOND, 0.15)),
            ] {
                let mixed: Vec<f32> = voice(SECOND, pitch, 0.1)
                    .iter()
                    .zip(low)
                    .map(|(voice, low)| voice + low)
                    .collect();
                let heard = count(&mixed);
                assert!(heard >= 2 * FEWEST_VOICED, "{pitch} Hz in {name}: {heard}");
            }
        }
    }

    #[test]
    fn hears_no_voice_in_noise_a_click_hum_or_silence() {
        let loud: Vec<f32> = noise(5 * SECOND).iter().map(|s| s * 0.3).collect();
        let mut click = vec![0.0; 5 * SECOND];
        click[SECOND..SECOND + 300].copy_from_slice(&loud[..300]);
        for pitch in [50.0, 60.0, 100.0, 120.0] {
            for level in [0.03, 0.003] {
                let steady = hum(5 * SECOND, pitch, level);
                let heard = count(&steady);
                assert!(heard < FEWEST_VOICED, "{pitch} Hz hum at {level}: {heard}");
            }
        }
        for (name, sound) in [
            ("noise", loud),
            ("rumble", rumble(5 * SECOND, 0.3)),
            ("click", click),
            ("silence", vec![0.0; SECOND]),
            ("nothing", vec![]),
        ] {
            assert!(
                !has_voice(&voiced_frames(&sound)),
                "{name}: {}",
                count(&sound)
            );
        }
    }

    #[test]
    fn only_unsure_text_without_a_voice_is_invented() {
        // Speech in the first second of ten.
        let mut voiced = vec![false; 500];
        voiced[10..40].fill(true);
        assert!(
            !is_invented(&voiced, 0, 1000, 0.2),
            "spoken, however unsure"
        );
        assert!(
            is_invented(&voiced, 5000, 9000, 0.2),
            "\"Thank you.\" after it"
        );
        assert!(!is_invented(&voiced, 5000, 9000, 0.9), "whispered");
        // Rough timings: just after the words, or past the end of the audio.
        assert!(!is_invented(&voiced, 1100, 1400, 0.2));
        assert!(is_invented(&voiced, 20_000, 30_000, 0.2));
    }

    #[test]
    fn a_word_is_a_weak_clue_to_the_language_and_a_sentence_a_clear_one() {
        assert_eq!(language_clue(&[true; 60]), LanguageClue::Clear);
        assert_eq!(language_clue(&[true; 40]), LanguageClue::Fair);
        assert_eq!(language_clue(&[true; 16]), LanguageClue::Weak);
        assert_eq!(language_clue(&[false; 500]), LanguageClue::Unvoiced);
    }
}
