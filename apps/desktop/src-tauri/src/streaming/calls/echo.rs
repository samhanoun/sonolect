//! With loudspeakers, the voices of the others reach the microphone as well,
//! and would be written down twice: once as theirs and once as the user's.
//! The web view is asked to cancel that echo, but it only knows the sound it
//! plays itself. So a piece of the microphone is compared with what the others
//! said just before it, first by its sound, then by its words.
//!
//! In doubt a text stays: a sentence that is there twice is a smaller harm
//! than one that is gone.

use super::super::{frame_levels, WhisperSegment, FRAME, SAMPLE_RATE};

/// How much sound of the others is looked at before a piece begins: the way
/// through the loudspeaker and the room is short, but both sides are kept in
/// step with the clock to a second only.
pub const LEAD: usize = SAMPLE_RATE as usize;
/// And after it ends: the microphone can be ahead just as well.
pub const TAIL: usize = LEAD;
/// Under this level nobody is heard.
const HEARD: f32 = 60.0;
/// A shorter sound says too little about where it comes from.
const ENOUGH_FRAMES: usize = 25;
/// How much of the loudness of 20 ms is still in the room 20 ms later.
const REVERB: f32 = 0.75;
/// How alike the loudness of both sides must rise and fall.
const ALIKE: f32 = 0.8;
/// So much louder than the echo so far, and it is somebody in the room.
const LOUDER: f32 = 2.5;
/// So many such frames within this many are a short word. An echo has one of
/// them at most, however long it is.
const WORD_FRAMES: usize = 3;
const WORD_WITHIN: usize = 15;
/// The mark of a segment whose words decide, once those of the others are
/// there: whether somebody in the room was heard as well. It never leaves
/// this module's callers.
const UNSURE: &str = "unsure";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Verdict {
    /// Only what the others said, once more.
    Echo,
    /// Somebody in the room spoke while the others did, perhaps over their
    /// echo.
    Both,
    /// Somebody spoke while the others were silent.
    Own,
    Unsure,
}

/// Where a piece of the microphone comes from. `others` begins `LEAD` samples
/// before `mic` and ends `TAIL` samples after it.
pub fn judge(mic: &[i16], others: &[i16]) -> Verdict {
    let mic = frame_levels(mic);
    let others = frame_levels(others);
    let loudest = mic.iter().copied().fold(0.0, f32::max);
    let is_sound = |level: f32| level >= HEARD && level >= loudest * 0.1;
    let sounds = mic.iter().filter(|level| is_sound(**level)).count();
    if sounds < ENOUGH_FRAMES {
        return Verdict::Unsure;
    }
    let part = |count: usize| count as f32 / sounds as f32;

    // The others are heard nowhere near: it cannot be their echo.
    let reach = (LEAD + TAIL) / FRAME;
    let alone = mic
        .iter()
        .enumerate()
        .filter(|(at, level)| {
            is_sound(**level)
                && others[(*at).min(others.len())..(at + reach + 1).min(others.len())]
                    .iter()
                    .all(|other| *other < HEARD)
        })
        .count();
    if part(alone) >= 0.3 {
        return Verdict::Own;
    }

    let mut room = 0.0f32;
    let room: Vec<f32> = others
        .iter()
        .map(|level| {
            room = level.max(room * REVERB);
            room
        })
        .collect();
    let Some((likeness, shift)) = (0..=reach)
        .filter(|shift| shift + mic.len() <= room.len())
        .map(|shift| (likeness(&mic, &room[shift..shift + mic.len()]), shift))
        .max_by(|one, other| one.0.total_cmp(&other.0))
    else {
        return Verdict::Unsure;
    };
    // A hum is the same everywhere: where to compare it is not known.
    if likeness <= 0.0 {
        return Verdict::Unsure;
    }
    let room = &room[shift..shift + mic.len()];
    let mut gains: Vec<f32> = mic
        .iter()
        .zip(room)
        .filter(|(level, other)| is_sound(**level) && **other >= HEARD)
        .map(|(level, other)| level / other)
        .collect();
    if gains.len() < ENOUGH_FRAMES {
        return Verdict::Unsure;
    }
    gains.sort_by(f32::total_cmp);
    let gain = gains[gains.len() / 2];
    let own: Vec<bool> = mic
        .iter()
        .zip(room)
        .map(|(level, other)| is_sound(*level) && *level > LOUDER * gain * other + HEARD)
        .collect();
    // Counted where it is loudest and not as a part of the whole: a "yes" is
    // little of a piece of 25 seconds, and still an answer.
    let word = own
        .windows(WORD_WITHIN)
        .any(|near| near.iter().filter(|own| **own).count() >= WORD_FRAMES);
    match (word, likeness >= ALIKE) {
        (true, _) => Verdict::Both,
        (false, true) => Verdict::Echo,
        (false, false) => Verdict::Unsure,
    }
}

/// How alike two lines of loudness are, from -1 to 1 (their correlation). As
/// an ear hears them: twice as loud is one step, however loud it was.
fn likeness(one: &[f32], other: &[f32]) -> f32 {
    let heard = |level: &f32| f64::from(level + HEARD).ln();
    let count = one.len() as f64;
    let mean = |levels: &[f32]| levels.iter().map(heard).sum::<f64>() / count;
    let (mean_one, mean_other) = (mean(one), mean(other));
    let (mut both, mut square_one, mut square_other) = (0.0, 0.0, 0.0);
    for (a, b) in one.iter().zip(other) {
        let (a, b) = (heard(a) - mean_one, heard(b) - mean_other);
        both += a * b;
        square_one += a * a;
        square_other += b * b;
    }
    // Something that never changes is like everything and nothing.
    if square_one / count < 0.02 || square_other / count < 0.02 {
        return 0.0;
    }
    (both / (square_one * square_other).sqrt()) as f32
}

/// Marks a segment of the microphone whose words decide. `user_heard`: it is
/// not the echo of the others alone.
pub fn mark_unsure(segment: &mut WhisperSegment, user_heard: bool) {
    segment.extra.insert(UNSURE.into(), user_heard.into());
}

/// Takes the mark away and says what it was.
pub fn forget_mark(segment: &mut WhisperSegment) -> Option<bool> {
    let mark = segment.extra.remove(UNSURE)?;
    Some(mark.as_bool().unwrap_or(false))
}

/// The words of a text, without case and punctuation.
fn words(text: &str) -> Vec<String> {
    text.split(|letter: char| !letter.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .map(str::to_lowercase)
        .collect()
}

/// How many words of `one` are in `other` in the same order, two or more of
/// them in a row. Single ones do not count: "is", "it" and "do" are in every
/// sentence.
fn in_common(one: &[String], other: &[String]) -> usize {
    let row = || vec![0usize; other.len() + 1];
    // The most so far, and the most with a row of words that ends here.
    let (mut before, mut above) = (row(), row());
    let mut rows_above = row();
    for (at, word) in one.iter().enumerate() {
        let (mut best, mut rows) = (row(), row());
        for (to, candidate) in other.iter().enumerate() {
            if word == candidate {
                if rows_above[to] > 0 {
                    rows[to + 1] = rows_above[to] + 1;
                }
                if at > 0 && to > 0 && one[at - 1] == other[to - 1] {
                    rows[to + 1] = rows[to + 1].max(before[to - 1] + 2);
                }
            }
            best[to + 1] = above[to + 1].max(best[to]).max(rows[to + 1]);
        }
        before = std::mem::replace(&mut above, best);
        rows_above = rows;
    }
    above[other.len()]
}

/// A repetition of less than this is what people do: "Monday?" "Monday."
const FEWEST_WORDS: usize = 3;
/// The engine's times are not exact.
const TIMES_ARE_OFF_MS: u64 = 1_000;

/// Whether the user's segment only says what the others were saying at that
/// moment. Who repeats a sentence begins once it is over. `user_heard`: one
/// word that is not theirs is then the user's, and not misheard.
fn repeats(segment: &WhisperSegment, others: &[WhisperSegment], user_heard: bool) -> bool {
    let said = words(&segment.text);
    if said.len() < FEWEST_WORDS {
        return false;
    }
    let near: Vec<&WhisperSegment> = others
        .iter()
        .filter(|other| {
            other.start_ms <= segment.end_ms && other.end_ms + TIMES_ARE_OFF_MS >= segment.start_ms
        })
        .collect();
    let speaks = near
        .iter()
        .any(|other| other.start_ms <= segment.start_ms && segment.start_ms <= other.end_ms)
        || near.iter().any(|other| {
            segment.start_ms <= other.start_ms
                && other.start_ms <= segment.start_ms + TIMES_ARE_OFF_MS
        });
    if !speaks {
        return false;
    }
    let theirs: Vec<String> = near.iter().flat_map(|other| words(&other.text)).collect();
    // An echo is their sentence, with a word misheard here and there: its
    // words are as close together as they were. The same words picked from
    // all that was said meanwhile are an answer.
    let length = (said.len() * 4 / 3 + 1).min(theirs.len());
    let common = theirs
        .windows(length.max(1))
        .map(|part| in_common(&said, part))
        .max()
        .unwrap_or(0);
    if user_heard {
        common == said.len()
    } else {
        common * 5 >= said.len() * 4
    }
}

/// Leaves out what the microphone only heard of the others. Only segments
/// whose sound did not tell are looked at.
pub fn without_repeats(you: Vec<WhisperSegment>, others: &[WhisperSegment]) -> Vec<WhisperSegment> {
    you.into_iter()
        .filter_map(|mut segment| {
            let only_theirs = forget_mark(&mut segment)
                .is_some_and(|user_heard| repeats(&segment, others, user_heard));
            (!only_theirs).then_some(segment)
        })
        .collect()
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;

    /// Somebody who speaks: a buzz whose loudness follows syllables and
    /// pauses of their own, so that no two voices are alike.
    pub fn voice(seconds: f32, seed: u32) -> Vec<i16> {
        let mut random = seed.wrapping_mul(2_654_435_761) | 1;
        let mut next = || {
            random ^= random << 13;
            random ^= random >> 17;
            random ^= random << 5;
            (random >> 8) as f32 / (1u32 << 24) as f32
        };
        let total = (seconds * SAMPLE_RATE as f32) as usize;
        let pitch = 90.0 + 120.0 * next();
        let mut out = Vec::with_capacity(total);
        while out.len() < total {
            // A syllable, then a short gap; now and then a longer one.
            let length = ((0.08 + 0.18 * next()) * 16_000.0) as usize;
            let loud = 2_000.0 + 9_000.0 * next();
            for at in 0..length {
                let swell = (at as f32 / length as f32 * std::f32::consts::PI).sin();
                let t = out.len() as f32 / 16_000.0;
                let wave = (t * pitch * std::f32::consts::TAU).sin()
                    + 0.5 * (t * pitch * 2.0 * std::f32::consts::TAU).sin();
                out.push((wave * swell * loud * 0.6) as i16);
            }
            let gap = if next() < 0.2 {
                0.35
            } else {
                0.03 + 0.05 * next()
            };
            out.extend(vec![0; (gap * 16_000.0) as usize]);
        }
        out.truncate(total);
        out
    }

    fn quiet(seconds: f32) -> Vec<i16> {
        vec![0; (seconds * 16_000.0) as usize]
    }

    fn mix(one: &[i16], other: &[i16]) -> Vec<i16> {
        one.iter()
            .zip(other)
            .map(|(a, b)| a.saturating_add(*b))
            .collect()
    }

    /// The others as the microphone hears them: later, softer, with two walls
    /// and the hiss of a cheap microphone.
    fn echo_of(others: &[i16], later: usize, gain: f32) -> Vec<i16> {
        let mut hiss = 7u32;
        (0..others.len())
            .map(|at| {
                let heard =
                    |back: usize| at.checked_sub(back).map_or(0.0, |i| f32::from(others[i]));
                hiss = hiss.wrapping_mul(1_103_515_245).wrapping_add(12_345);
                let noise = (hiss >> 16 & 63) as f32 - 32.0;
                let sound = heard(later) + 0.4 * heard(later + 480) + 0.25 * heard(later + 1_100);
                (sound * gain + noise) as i16
            })
            .collect()
    }

    /// What `judge` gets of the others for a piece of the microphone.
    fn around(others: &[i16], from: usize, to: usize) -> Vec<i16> {
        (from as i64 - LEAD as i64..(to + TAIL) as i64)
            .map(|at| {
                usize::try_from(at)
                    .ok()
                    .and_then(|at| others.get(at))
                    .copied()
                    .unwrap_or(0)
            })
            .collect()
    }

    fn verdict(mic: &[i16], others: &[i16], from: f32, to: f32) -> Verdict {
        let (from, to) = ((from * 16_000.0) as usize, (to * 16_000.0) as usize);
        judge(&mic[from..to], &around(others, from, to))
    }

    #[test]
    fn with_a_headset_everything_the_microphone_hears_is_the_user() {
        // They speak in turns.
        let others = [voice(5.0, 1), quiet(6.0)].concat();
        let you = [quiet(6.5), voice(4.5, 2)].concat();
        assert_eq!(verdict(&you, &others, 6.5, 11.0), Verdict::Own);
        // And at the same time.
        for seed in 0..40 {
            let (others, you) = (voice(6.0, 2 * seed + 1), voice(6.0, 2 * seed + 2));
            assert_ne!(verdict(&you, &others, 1.0, 6.0), Verdict::Echo, "{seed}");
        }
    }

    #[test]
    fn with_loudspeakers_the_others_are_not_the_user() {
        for seed in 0..20 {
            for (later, gain) in [(320, 0.5), (1_900, 0.3), (4_800, 0.1), (7_900, 0.8)] {
                let others = voice(8.0, seed + 100);
                let mic = echo_of(&others, later, gain);
                assert_eq!(
                    verdict(&mic, &others, 2.0, 7.0),
                    Verdict::Echo,
                    "seed {seed}, {later} samples later, {gain} as loud"
                );
            }
        }
    }

    #[test]
    fn the_echo_is_known_when_the_two_sides_are_out_of_step() {
        // The microphone before the others, and after them: both sides follow
        // the clock to a second only.
        for seed in 0..20 {
            let others = voice(12.0, seed + 600);
            let mic = echo_of(&others, 1_600, 0.3);
            for ahead in [0.4f32, 0.6, 0.9] {
                let ahead_by = (ahead * 16_000.0) as usize;
                let ahead_of_them = &mic[ahead_by..];
                assert_eq!(
                    verdict(ahead_of_them, &others, 3.0, 8.0),
                    Verdict::Echo,
                    "seed {seed}, {ahead} s ahead"
                );
                let behind_them = [vec![0; ahead_by - 1_600], mic.clone()].concat();
                assert_eq!(
                    verdict(&behind_them, &others, 3.0, 8.0),
                    Verdict::Echo,
                    "seed {seed}, {ahead} s behind"
                );
            }
        }
    }

    /// "Yes", as loud as somebody at the microphone says it.
    pub fn yes(seconds: f32) -> Vec<i16> {
        let length = (seconds * 16_000.0) as usize;
        (0..length)
            .map(|at| {
                let swell = (at as f32 / length as f32 * std::f32::consts::PI).sin();
                ((at as f32 * 0.06).sin() * swell * 8_000.0) as i16
            })
            .collect()
    }

    #[test]
    fn a_short_word_counts_in_a_long_echo() {
        for seed in 0..20 {
            for (piece, word) in [(5.0, 0.3), (15.0, 0.3), (15.0, 0.6), (25.0, 0.3)] {
                let others = voice(piece + 4.0, seed + 700);
                let before = 2.0 + piece / 2.0;
                let word_only = [quiet(before), yes(word), quiet(piece)].concat();
                let mic = mix(&echo_of(&others, 1_600, 0.3), &word_only);
                assert_eq!(
                    verdict(&mic, &others, 2.0, 2.0 + piece),
                    Verdict::Both,
                    "seed {seed}, {word} s within {piece} s"
                );
            }
        }
    }

    #[test]
    fn both_at_once_is_kept() {
        for seed in 0..40 {
            let others = voice(8.0, seed + 200);
            let mic = mix(&echo_of(&others, 1_600, 0.3), &voice(8.0, seed + 300));
            assert_ne!(verdict(&mic, &others, 2.0, 7.0), Verdict::Echo, "{seed}");
        }
        // One word of the user within a long sentence of the others.
        for seed in 0..20 {
            let others = voice(8.0, seed + 400);
            let word = [quiet(4.0), voice(0.6, seed + 500), quiet(3.4)].concat();
            let mic = mix(&echo_of(&others, 1_600, 0.2), &word);
            assert_ne!(verdict(&mic, &others, 2.0, 7.0), Verdict::Echo, "{seed}");
        }
    }

    #[test]
    fn little_or_even_sound_leaves_it_to_the_words() {
        let others = voice(3.0, 9);
        let mic = echo_of(&others, 1_600, 0.3);
        assert_eq!(verdict(&mic, &others, 1.0, 1.2), Verdict::Unsure);
        let hum: Vec<i16> = (0..48_000)
            .map(|at| ((at as f32 * 0.08).sin() * 3_000.0) as i16)
            .collect();
        assert_eq!(verdict(&hum, &hum, 1.0, 3.0), Verdict::Unsure);
    }

    fn segment(start_ms: u64, end_ms: u64, text: &str) -> WhisperSegment {
        let mut segment = WhisperSegment {
            start_ms,
            end_ms,
            text: text.into(),
            ..Default::default()
        };
        mark_unsure(&mut segment, false);
        segment
    }

    fn kept(you: WhisperSegment, others: &[WhisperSegment]) -> bool {
        let left = without_repeats(vec![you], others);
        assert!(left.iter().all(|segment| segment.extra.is_empty()));
        !left.is_empty()
    }

    #[test]
    fn a_sentence_heard_twice_at_the_same_moment_is_left_out() {
        let others = [
            segment(1_000, 4_000, "Shall we move the review to Monday morning?"),
            segment(4_100, 6_000, "The room is free until ten."),
        ];
        // Not word for word: an echo is hard to understand.
        assert!(!kept(
            segment(1_300, 4_200, "Shall we move a review to Monday morning"),
            &others
        ));
        assert!(!kept(
            segment(
                3_000,
                6_100,
                "to Monday morning? The room is free until ten."
            ),
            &others
        ));
    }

    #[test]
    fn an_answer_stays_also_with_the_words_of_the_question() {
        let others = [segment(
            1_000,
            4_000,
            "Shall we move the review to Monday morning?",
        )];
        // Said once the others had finished.
        assert!(kept(
            segment(4_300, 6_000, "Move the review to Monday morning"),
            &others
        ));
        assert!(kept(segment(3_800, 4_400, "Monday."), &others));
        assert!(kept(
            segment(
                2_000,
                5_000,
                "Monday morning is bad for me, what about Tuesday?"
            ),
            &others
        ));
        assert!(kept(
            segment(60_000, 61_000, "Shall we move the review?"),
            &others
        ));
    }

    #[test]
    fn an_answer_with_the_small_words_of_a_long_sentence_stays() {
        for (theirs, answer) in [
            (
                "Yes, I think the plan is good and we do it on Monday.",
                "Yes, I do.",
            ),
            (
                "I think we should do it, and you can send the offer on Friday.",
                "I can do it.",
            ),
            (
                "So the question is, do we want to go with the first one or not, \
                 and who is going to do it?",
                "I want to do it.",
            ),
            (
                "That is what I said, it is not a good idea to do that now.",
                "That is a good idea.",
            ),
        ] {
            let others = [segment(0, 8_000, theirs)];
            assert!(kept(segment(3_000, 4_500, answer), &others), "{answer}");
        }
    }

    #[test]
    fn a_word_that_is_not_theirs_stays_when_the_user_was_heard() {
        let others = [segment(
            1_000,
            4_000,
            "Shall we move the review to Monday morning?",
        )];
        let heard = |text: &str| {
            let mut segment = segment(1_300, 4_200, text);
            mark_unsure(&mut segment, true);
            segment
        };
        assert!(kept(
            heard("Shall we move the review, yes, to Monday morning?"),
            &others
        ));
        assert!(!kept(
            heard("Shall we move the review to Monday morning?"),
            &others
        ));
    }

    #[test]
    fn what_is_surely_the_user_is_never_compared() {
        let others = [segment(1_000, 4_000, "Can you all hear me now?")];
        let mut own = segment(1_100, 4_000, "Can you all hear me now?");
        forget_mark(&mut own);
        assert_eq!(without_repeats(vec![own.clone()], &others), [own]);
    }
}
