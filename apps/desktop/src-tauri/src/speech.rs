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
/// The same for whispered words, which it is less sure of.
const SURE_OF_WHISPER: f32 = 0.45;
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

/// The bands a whisper is looked for in: the vowels are strongest in the low
/// one, and "s", "f" and "t" in the high one.
const WHISPER_SPLIT_HZ: f32 = 2_500.0;
/// How far a whispered syllable is above the quiet around it (6 dB).
const SYLLABLE: f32 = 4.0;
/// A syllable takes from 60 ms, which no key or click does, to half a second,
/// which every breath does.
const SYLLABLE_FRAMES: std::ops::RangeInclusive<usize> = 3..=25;
/// A word may be two syllables; two knocks may be as well.
const FEWEST_SYLLABLES: usize = 3;
/// How much the balance of the two bands changes from one syllable to the
/// next, in decibels. A rustle or a fan sounds the same all along.
const CHANGING: f32 = 3.0;

/// Whether 16 kHz samples sound like whispered words: short bursts of noise,
/// at the pace of syllables, whose sound changes from one to the next.
pub fn has_whisper(samples: &[f32]) -> bool {
    let above_rumble = without_rumble(samples);
    let step = (-std::f32::consts::TAU * WHISPER_SPLIT_HZ / 16_000.0).exp();
    let mut low = 0.0;
    // The energy of each 20 ms in the low and in the high band.
    let frames: Vec<(f32, f32)> = above_rumble
        .as_chunks::<320>()
        .0
        .iter()
        .map(|frame| {
            frame.iter().fold((0.0, 0.0), |(lows, highs), sample| {
                low = sample + step * (low - sample);
                let high = sample - low;
                (lows + low * low, highs + high * high)
            })
        })
        .collect();
    let mut levels: Vec<f32> = frames.iter().map(|(low, high)| low + high).collect();
    let mut sorted = levels.clone();
    sorted.sort_by(f32::total_cmp);
    let Some(floor) = sorted.get(sorted.len() / 5) else {
        return false;
    };
    let quiet = (floor * SYLLABLE).max(320.0 * FAINT * FAINT / 4.0);
    // A last quiet frame ends a syllable at the very end.
    levels.push(0.0);
    let mut balances = vec![];
    let mut run = 0;
    for (index, level) in levels.iter().enumerate() {
        if *level > quiet {
            run += 1;
            continue;
        }
        if SYLLABLE_FRAMES.contains(&run) {
            let (lows, highs) = frames[index - run..index]
                .iter()
                .fold((0.0, 0.0), |sum, frame| (sum.0 + frame.0, sum.1 + frame.1));
            balances.push(10.0 * (highs / lows.max(f32::MIN_POSITIVE)).log10());
        }
        run = 0;
    }
    if balances.len() < FEWEST_SYLLABLES {
        return false;
    }
    let mean = balances.iter().sum::<f32>() / balances.len() as f32;
    let spread = balances.iter().map(|b| (b - mean).powi(2)).sum::<f32>() / balances.len() as f32;
    spread.sqrt() >= CHANGING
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
/// With `whispered`, somebody whispers in the recording.
pub fn is_invented(
    voiced: &[bool],
    whispered: bool,
    start_ms: u64,
    end_ms: u64,
    sureness: f32,
) -> bool {
    if sureness >= if whispered { SURE_OF_WHISPER } else { SURE } {
        return false;
    }
    !has_voice(around(voiced, start_ms, end_ms))
}

/// The frames from `start_ms` to `end_ms`, and a little on both sides.
fn around(voiced: &[bool], start_ms: u64, end_ms: u64) -> &[bool] {
    let end = (end_ms.saturating_add(MARGIN_MS) / FRAME_MS).min(voiced.len() as u64) as usize;
    let start = ((start_ms.saturating_sub(MARGIN_MS) / FRAME_MS) as usize).min(end);
    &voiced[start..end]
}

/// From so many words on, the order of the list gives an echo away.
const ECHO_WORDS: usize = 3;
/// Nobody says a word with less voice than this (100 ms). A single word has 15
/// frames and more.
const FRAMES_PER_WORD: usize = 5;

fn words_of(text: &str) -> Vec<String> {
    text.split(|letter: char| !letter.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .map(str::to_lowercase)
        .collect()
}

/// Whether `text` only repeats the words the engine was told to expect,
/// although nobody said them. It does so in a pause, and is sure of them then.
/// With enough voice for that many words, they were said.
pub fn is_echo(expected: &str, text: &str, voiced: &[bool], start_ms: u64, end_ms: u64) -> bool {
    says_again(expected, text, around(voiced, start_ms, end_ms))
}

/// The same for what the engine has just `written`: in the silence after a
/// sentence it writes it once more, or ten times.
pub fn is_repeat(written: &str, text: &str, voiced: &[bool], start_ms: u64, end_ms: u64) -> bool {
    // The voice before it belongs to the sentence that is repeated.
    let start_ms = start_ms.saturating_add(MARGIN_MS);
    says_again(written, text, around(voiced, start_ms, end_ms))
}

/// Whether `text` stands in `expected`, with too little voice for its words.
fn says_again(expected: &str, text: &str, voiced: &[bool]) -> bool {
    let words = words_of(text);
    let heard = voiced.iter().filter(|voiced| **voiced).count();
    let enough = if words.len() < ECHO_WORDS {
        FEWEST_VOICED
    } else {
        words.len() * FRAMES_PER_WORD
    };
    if words.is_empty() || heard >= enough {
        return false;
    }
    let expected = words_of(expected);
    // The longest stretch of the text that stands like that in the list.
    let longest = (0..words.len())
        .flat_map(|start| {
            let words = &words[start..];
            expected.iter().enumerate().map(move |(at, _)| (words, at))
        })
        .map(|(words, at)| {
            words
                .iter()
                .zip(&expected[at..])
                .take_while(|(word, expected)| word == expected)
                .count()
        })
        .max()
        .unwrap_or(0);
    // The engine may begin or end it with a word of its own.
    longest * 4 >= words.len() * 3
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f32::consts::TAU;

    #[test]
    fn expected_words_that_nobody_said_are_an_echo() {
        let list = "Kubernetes, Ada Lovelace, Grafana, Sonolect.";
        // Two seconds, with this many frames of voice in the middle.
        let voice = |frames: usize| {
            let mut voiced = vec![false; 100];
            voiced[40..40 + frames].fill(true);
            voiced
        };
        let echo = |text: &str, frames| is_echo(list, text, &voice(frames), 0, 2000);
        assert!(echo("Kubernetes, Ada Lovelace, Grafana, Sonolect.", 0));
        assert!(echo("ada lovelace grafana", 14));
        assert!(echo("And Ada Lovelace, Grafana.", 5));
        assert!(echo("Grafana.", 3));
        // Said, or not from the list.
        assert!(!echo("Grafana.", 5));
        assert!(!echo("Ada Lovelace, Grafana.", 45));
        assert!(!echo("Thank you very much.", 3));
        assert!(!echo("Grafana and Kubernetes are down again.", 0));
        assert!(!echo("...", 0));
        // The voice of the sentence before does not count for the next one.
        let mut voiced = vec![true; 100];
        voiced.extend(vec![false; 200]);
        assert!(is_echo(list, "Ada Lovelace, Grafana.", &voiced, 4000, 6000));
        assert!(!is_echo(list, "Ada Lovelace, Grafana.", &voiced, 0, 2000));
    }

    #[test]
    fn a_sentence_written_again_in_a_silence_is_a_repeat() {
        let written = "I don't believe a word of it. Who told you that?";
        // Two seconds of voice, three of silence, two of voice.
        let voiced = [vec![true; 100], vec![false; 150], vec![true; 100]].concat();
        let repeat = |text: &str, start, end| is_repeat(written, text, &voiced, start, end);
        for (start, end) in [(2000, 2000), (2000, 4400), (1900, 1900)] {
            assert!(repeat(written, start, end), "{start} to {end}");
            assert!(repeat("Who told you that?", start, end));
            assert!(repeat("And who told you that?", start, end));
        }
        // Said again, or something else.
        assert!(!repeat(written, 5000, 7000));
        assert!(!repeat("Who told you that?", 4400, 7000));
        assert!(!repeat("Nobody told me anything.", 2000, 4400));
        assert!(!is_repeat("", written, &voiced, 2000, 4400));
        // "No. No." with the second one right after the first.
        assert!(!is_repeat("No.", "No.", &voiced, 1000, 1400));
    }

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
            !is_invented(&voiced, false, 0, 1000, 0.2),
            "spoken, however unsure"
        );
        assert!(
            is_invented(&voiced, false, 5000, 9000, 0.2),
            "\"Thank you.\" after it"
        );
        assert!(!is_invented(&voiced, false, 5000, 9000, 0.9), "whispered");
        // Rough timings: just after the words, or past the end of the audio.
        assert!(!is_invented(&voiced, false, 1100, 1400, 0.2));
        assert!(is_invented(&voiced, false, 20_000, 30_000, 0.2));
    }

    #[test]
    fn whispered_text_may_be_a_little_less_sure() {
        let voiced = vec![false; 500];
        assert!(is_invented(&voiced, false, 0, 1000, 0.5));
        assert!(!is_invented(&voiced, true, 0, 1000, 0.5));
        assert!(is_invented(&voiced, true, 0, 1000, 0.3), "made up");
    }

    /// Bursts of noise, each through a filter that lets the low or the high
    /// notes through.
    fn bursts(length: usize, pause: usize, tones: &[f32]) -> Vec<f32> {
        let mut sound = vec![];
        let mut last = 0.0;
        for (index, sample) in noise((length + pause) * 12).iter().enumerate() {
            let tone = tones[index / (length + pause) % tones.len()];
            last = last * tone + sample * (1.0 - tone);
            let burst = index % (length + pause) < length;
            sound.push(if burst { last * 0.03 } else { sample * 0.0003 });
        }
        sound
    }

    #[test]
    fn hears_whispered_syllables_but_not_keys_breath_or_rustle() {
        let whisper = bursts(2_400, 1_600, &[0.0, 0.8, 0.5]);
        assert!(has_whisper(&whisper));
        let soft: Vec<f32> = whisper.iter().map(|s| s * 0.3).collect();
        assert!(has_whisper(&soft), "very soft");
        let constant: Vec<f32> = noise(5 * SECOND).iter().map(|s| s * 0.02).collect();
        for (name, sound) in [
            ("keys", bursts(500, 3_000, &[0.0, 0.8, 0.5])),
            ("breath", bursts(16_000, 8_000, &[0.0, 0.8, 0.5])),
            ("rustle", bursts(2_400, 1_600, &[0.5])),
            ("fan", constant),
            ("silence", vec![0.0; SECOND]),
            ("nothing", vec![]),
        ] {
            assert!(!has_whisper(&sound), "{name}");
        }
    }

    #[test]
    fn a_word_is_a_weak_clue_to_the_language_and_a_sentence_a_clear_one() {
        assert_eq!(language_clue(&[true; 60]), LanguageClue::Clear);
        assert_eq!(language_clue(&[true; 40]), LanguageClue::Fair);
        assert_eq!(language_clue(&[true; 16]), LanguageClue::Weak);
        assert_eq!(language_clue(&[false; 500]), LanguageClue::Unvoiced);
    }
}
