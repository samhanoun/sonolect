//! Parakeet by NVIDIA, the second engine of whisper.cpp.
//!
//! It is made for the processor: a phrase takes it a fraction of a second
//! where the large Whisper needs ten. In exchange it takes nothing but the
//! sound. It finds the language out by itself, among the 25 of Europe it has
//! learned, and it cannot be told words to expect.
//!
//! It gives all it heard as one text with a time for each part of a word. The
//! sentences are made of that here.
use std::{
    ffi::{c_void, CStr, CString},
    path::Path,
    ptr::NonNull,
};
use whisper_rs::whisper_rs_sys as sys;

use super::speech_worker::Stop;

/// A part of a word, or a mark.
#[derive(Clone, Debug, PartialEq)]
pub struct Token {
    /// With a space before it when a new word begins.
    pub text: String,
    pub start_ms: u64,
    pub end_ms: u64,
    /// How sure the engine was of it, from 0 to 1.
    pub sure: f32,
}

/// The model in the memory of this process, or of the card.
pub struct Parakeet(NonNull<sys::parakeet_context>);

// SAFETY: the engine keeps nothing that belongs to a thread, and `&mut self`
// lets one thread at a time in.
unsafe impl Send for Parakeet {}

impl Drop for Parakeet {
    fn drop(&mut self) {
        // SAFETY: it came from the engine, and nobody else has it.
        unsafe { sys::parakeet_free(self.0.as_ptr()) }
    }
}

/// Asked by the engine between its steps; `asked` is the address of a `Stop`.
unsafe extern "C" fn is_no_longer_wanted(asked: *mut c_void) -> bool {
    // SAFETY: `hear` sets this address, of a value that outlives the call.
    unsafe { (*asked.cast::<Stop<'_>>())() }
}

impl Parakeet {
    /// `card` counts as whisper.cpp does; without one it is for the processor.
    pub fn load(model: &Path, card: Option<i32>) -> Result<Self, String> {
        let path = model
            .to_str()
            .and_then(|path| CString::new(path).ok())
            .ok_or("Invalid model path")?;
        let params = sys::parakeet_context_params {
            use_gpu: cfg!(target_os = "macos") || card.is_some(),
            gpu_device: card.unwrap_or(0),
        };
        // SAFETY: the path ends with a zero and outlives the call.
        let context = unsafe { sys::parakeet_init_from_file_with_params(path.as_ptr(), params) };
        NonNull::new(context)
            .map(Self)
            .ok_or_else(|| "Cannot load speech model: Parakeet".into())
    }

    /// What is said in 16 kHz mono samples. No more than half a minute at a
    /// time: the engine needs room for each moment beside each other one.
    pub fn hear(
        &mut self,
        samples: &[f32],
        threads: i32,
        mut stop: Stop<'_>,
    ) -> Result<Vec<Token>, String> {
        let length_ms = samples.len() as u64 / 16;
        let samples = with_silence_around(samples);
        let context = self.0.as_ptr();
        let amount = i32::try_from(samples.len()).unwrap_or(i32::MAX);
        // SAFETY: the context is loaded, the samples and `stop` outlive the
        // call, and the function only reads `stop`.
        let failed = unsafe {
            let mut params = sys::parakeet_full_default_params(
                sys::parakeet_sampling_strategy_PARAKEET_SAMPLING_GREEDY,
            );
            params.n_threads = threads;
            // Each piece is heard on its own.
            params.no_context = true;
            params.abort_callback = Some(is_no_longer_wanted);
            params.abort_callback_user_data = (&raw mut stop).cast();
            sys::parakeet_full(context, params, samples.as_ptr(), amount)
        };
        if failed != 0 {
            return Err(format!("The speech engine stopped: error {failed}."));
        }
        // SAFETY: each number is below the count that the engine gives.
        Ok(unsafe {
            (0..sys::parakeet_full_n_segments(context))
                .flat_map(|part| {
                    (0..sys::parakeet_full_n_tokens(context, part)).map(move |at| (part, at))
                })
                .filter_map(|(part, at)| {
                    let about = sys::parakeet_full_get_token_data(context, part, at);
                    let text = CStr::from_ptr(sys::parakeet_token_to_str(context, about.id));
                    // In hundredths of a second, with the silence around it.
                    let ms = |time: i64| {
                        let time = time.max(0) as u64 * 10;
                        time.saturating_sub(SILENCE_MS).min(length_ms)
                    };
                    Some(Token {
                        text: plain(&text.to_string_lossy())?,
                        start_ms: ms(about.t0),
                        end_ms: ms(about.t1),
                        sure: about.p,
                    })
                })
                .collect()
        })
    }
}

/// Silence before and after the sound.
///
/// The engine measures how loud each moment is by all of what it gets, and it
/// has learned from recordings with a little silence in them. Cut tightly, a
/// phrase of French is now and then heard as English, and a word that nobody
/// said ("and", "Uh") is put at the end. Measured with 114 sentences of 1 to
/// 10 s, by the share of wrong words, where a number in words counts as wrong:
///
/// | silence before and after | clean  | faint noise | a loud fan |
/// | ------------------------ | ------ | ----------- | ---------- |
/// | none                     | 14.3 % | 11.8 %      | 8.5 %      |
/// | 1 s and 1 s              | 9.9 %  | 5.2 %       | 7.7 %      |
/// | 3 s and 1 s              | 7.0 %  | 5.0 %       | 10.3 %     |
///
/// It takes 60 ms more on the processor.
const SILENCE_MS: u64 = 1_000;

fn with_silence_around(samples: &[f32]) -> Vec<f32> {
    let silence = SILENCE_MS as usize * 16;
    let mut padded = vec![0.0; samples.len() + 2 * silence];
    padded[silence..silence + samples.len()].copy_from_slice(samples);
    padded
}

/// The text of a part of a word: the engine writes a space as "\u{2581}", and
/// has marks such as "<|fr|>" that are no text.
fn plain(token: &str) -> Option<String> {
    let is_mark = token.len() > 2 && token.starts_with('<') && token.ends_with('>');
    (!token.is_empty() && !is_mark).then(|| token.replace('\u{2581}', " "))
}

/// A sentence, or a part of a long one.
#[derive(Clone, Debug, PartialEq)]
pub struct Sentence {
    pub text: String,
    pub start_ms: u64,
    pub end_ms: u64,
    /// How sure the engine was of its words: the geometric mean, which one
    /// wild guess among them brings down.
    pub sure: f32,
}

/// A silence this long ends a sentence, whatever comes next.
const PAUSE_MS: u64 = 1_000;
/// A longer sentence is parted, at a comma or where the speaker took a breath.
const LONGEST_MS: u64 = 12_000;
/// No part is made shorter than this.
const SHORTEST_PART_MS: u64 = 3_000;

struct Word<'a> {
    tokens: &'a [Token],
    text: String,
    start_ms: u64,
    end_ms: u64,
}

fn words_of(tokens: &[Token]) -> Vec<Word<'_>> {
    let mut words = vec![];
    let mut start = 0;
    for end in 1..=tokens.len() {
        if end < tokens.len() && !tokens[end].text.starts_with(' ') {
            continue;
        }
        let of_word = &tokens[start..end];
        start = end;
        let text: String = of_word.iter().map(|token| token.text.as_str()).collect();
        if text.trim().is_empty() {
            continue;
        }
        words.push(Word {
            tokens: of_word,
            text: text.trim().to_owned(),
            start_ms: of_word[0].start_ms,
            end_ms: of_word.iter().map(|token| token.end_ms).max().unwrap_or(0),
        });
    }
    words
}

/// Short forms that end with a full stop and go on with a capital.
const SHORT_FORMS: [&str; 16] = [
    "mr", "mrs", "ms", "dr", "st", "prof", "mme", "mlle", "mgr", "hr", "fr", "sr", "sra", "sig",
    "dott", "nr",
];

/// Whether a sentence is over behind `word`, with `next` to follow.
fn ends_sentence(word: &str, next: &str) -> bool {
    let closing = |c: char| matches!(c, '"' | '\'' | ')' | '\u{bb}' | '\u{201d}' | '\u{2019}');
    let word = word.trim_end_matches(closing);
    let begins = next
        .chars()
        .find(|c| c.is_alphanumeric())
        .is_some_and(|first| !first.is_lowercase());
    if !begins {
        return false;
    }
    if word.ends_with(['?', '!', '\u{2026}']) {
        return true;
    }
    let Some(word) = word.strip_suffix('.') else {
        return false;
    };
    // "J. Dupont", "Dr. Lovelace"
    let bare = word.trim_start_matches(|c: char| !c.is_alphanumeric());
    let is_initial = bare.chars().count() == 1 && bare.starts_with(char::is_uppercase);
    !is_initial && !SHORT_FORMS.contains(&bare.to_lowercase().as_str())
}

/// The sentences of what was heard, each with its time.
pub fn sentences(tokens: &[Token]) -> Vec<Sentence> {
    let words = words_of(tokens);
    let mut sentences = vec![];
    let mut start = 0;
    for end in 1..=words.len() {
        let is_over = words.get(end).is_none_or(|next| {
            let last = &words[end - 1];
            next.start_ms.saturating_sub(last.end_ms) >= PAUSE_MS
                || ends_sentence(&last.text, &next.text)
        });
        if is_over {
            part(&words[start..end], &mut sentences);
            start = end;
        }
    }
    sentences
}

/// Adds these words as one sentence, or in parts when it is a long one.
fn part(words: &[Word<'_>], to: &mut Vec<Sentence>) {
    let (Some(first), Some(last)) = (words.first(), words.last()) else {
        return;
    };
    let is_long = last.end_ms.saturating_sub(first.start_ms) > LONGEST_MS;
    // The longest silence between two words. A comma counts for half a second.
    let cut = (1..words.len())
        .filter(|at| {
            is_long
                && words[*at].start_ms >= first.start_ms + SHORTEST_PART_MS
                && words[at - 1].end_ms + SHORTEST_PART_MS <= last.end_ms
        })
        .max_by_key(|at| {
            let before = &words[at - 1];
            let silence = words[*at].start_ms.saturating_sub(before.end_ms);
            silence
                + if before.text.ends_with([',', ';', ':']) {
                    500
                } else {
                    0
                }
        });
    if let Some(cut) = cut {
        part(&words[..cut], to);
        part(&words[cut..], to);
        return;
    }
    to.push(Sentence {
        text: words
            .iter()
            .map(|word| word.text.as_str())
            .collect::<Vec<_>>()
            .join(" "),
        start_ms: first.start_ms,
        end_ms: last.end_ms,
        sure: sureness(words),
    });
}

fn sureness(words: &[Word<'_>]) -> f32 {
    let sure: Vec<f32> = words
        .iter()
        .flat_map(|word| word.tokens)
        .filter(|token| token.text.contains(char::is_alphanumeric))
        .map(|token| token.sure.max(1e-6).ln())
        .collect();
    if sure.is_empty() {
        return 1.0;
    }
    (sure.iter().sum::<f32>() / sure.len() as f32).exp()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model_file;
    use std::sync::atomic::{AtomicUsize, Ordering};

    /// Words that take as long as they are in the text, a third of a second
    /// apart, from "word" or "word@milliseconds".
    fn said(text: &str) -> Vec<Token> {
        let mut now = 0;
        let mut tokens = vec![];
        for word in text.split_whitespace() {
            let (word, at) = word.split_once('@').unwrap_or((word, ""));
            now = at.parse().unwrap_or(now);
            let mark = word.trim_end_matches(['.', ',', '?', '!']).len();
            tokens.push(Token {
                text: format!(" {}", &word[..mark]),
                start_ms: now,
                end_ms: now + 300,
                sure: 0.9,
            });
            if mark < word.len() {
                // As the engine gives them: at the end of the word before.
                tokens.push(Token {
                    text: word[mark..].to_owned(),
                    start_ms: now + 300,
                    end_ms: now + 300,
                    sure: 0.2,
                });
            }
            now += 330;
        }
        tokens
    }

    fn texts(text: &str) -> Vec<String> {
        let found = sentences(&said(text));
        found.into_iter().map(|sentence| sentence.text).collect()
    }

    #[test]
    fn a_text_is_parted_at_its_sentences() {
        assert_eq!(
            texts("Good morning. How are you? Fine! And you"),
            ["Good morning.", "How are you?", "Fine!", "And you"]
        );
        for one in [
            "Dr. Smith met J. Dupont and Mme. Lefèvre.",
            "It costs 3.50 euros and so on. or not",
            "Ada, Grace.",
        ] {
            assert_eq!(texts(one), [one]);
        }
        assert_eq!(
            texts("« Vraiment ? » demanda-t-il."),
            ["« Vraiment ? » demanda-t-il."]
        );
        assert!(texts("").is_empty());
    }

    #[test]
    fn a_silence_ends_a_sentence_whatever_comes_next() {
        let found = sentences(&said("we met and@5000 went on"));
        assert_eq!(found.len(), 2);
        assert_eq!((found[0].start_ms, found[0].end_ms), (0, 630));
        assert_eq!((found[1].start_ms, found[1].end_ms), (5_000, 5_960));
        assert_eq!(texts("we met and@1500 went on").len(), 1, "a breath");
    }

    #[test]
    fn a_long_sentence_is_parted_where_the_speaker_took_a_breath() {
        // Forty words of a third of a second, and a comma in the middle.
        let words = |from: usize, to| (from..to).map(|n| format!("w{n}")).collect::<Vec<_>>();
        let text = format!("{}, {}", words(0, 22).join(" "), words(22, 45).join(" "));
        let parts = texts(&text);
        assert_eq!(parts.len(), 2, "{parts:?}");
        assert!(parts[0].ends_with("w21,"));
        assert_eq!(parts.join(" "), text, "no word is lost");
        // With no comma and no breath, all the same.
        let found = sentences(&said(&words(0, 150).join(" ")));
        assert!(found.len() > 3);
        for part in &found {
            let length = part.end_ms - part.start_ms;
            assert!(
                (SHORTEST_PART_MS..=LONGEST_MS).contains(&length),
                "{length}"
            );
        }
    }

    #[test]
    fn one_wild_guess_makes_a_sentence_unsure() {
        let mut tokens = said("Shall be compared.");
        assert!(sentences(&tokens)[0].sure > 0.89, "marks do not count");
        tokens[2].sure = 0.01;
        assert!(sentences(&tokens)[0].sure < 0.3);
    }

    #[test]
    fn a_token_becomes_text_and_a_mark_does_not() {
        assert_eq!(plain("\u{2581}Bon").as_deref(), Some(" Bon"));
        assert_eq!(plain("jour").as_deref(), Some("jour"));
        assert_eq!(plain("<").as_deref(), Some("<"));
        for mark in ["<|fr|>", "<unk>", ""] {
            assert_eq!(plain(mark), None, "{mark}");
        }
    }

    #[test]
    fn a_tiny_model_goes_through_every_step_of_the_engine() {
        let mut engine = Parakeet::load(&model_file::tests::tiny_parakeet(), None).unwrap();
        let hum: Vec<f32> = (0..32_000)
            .map(|at| (at as f32 * 0.05).sin() * 0.3)
            .collect();
        for length in [0, 1, 400, 32_000] {
            let tokens = engine.hear(&hum[..length], 2, &|| false).unwrap();
            let end = length as u64 / 16;
            assert!(tokens.iter().all(|token| token.end_ms <= end));
        }
        assert_eq!(
            engine.hear(&hum, 2, &|| false),
            engine.hear(&hum, 2, &|| false)
        );

        // Given up before and in the middle, and ready again.
        assert!(engine.hear(&hum, 2, &|| true).is_err());
        let asked = AtomicUsize::new(0);
        let later = || asked.fetch_add(1, Ordering::SeqCst) > 3;
        assert!(engine.hear(&hum, 2, &later).is_err());
        assert!(engine.hear(&hum, 2, &|| false).is_ok());
    }

    #[test]
    fn a_file_that_is_no_model_is_refused() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("Modèle d'Ada.bin");
        assert!(Parakeet::load(&path, None).is_err(), "it is not there");
        std::fs::write(&path, [7; 5000]).unwrap();
        assert!(Parakeet::load(&path, None).is_err());
        std::fs::copy(model_file::tests::tiny_parakeet(), &path).unwrap();
        assert!(Parakeet::load(&path, None).is_ok(), "a path of any letters");
    }
}
