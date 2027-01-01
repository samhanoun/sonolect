//! Starting a dictation by words that are said, as "Hey Sonolect". The page
//! listens for the beginning of speech and sends it here; the speech model of
//! the user writes down what was said, and this compares it with the words.
//!
//! The model does not know these words: it writes "Hey Sonolect" as "Hey sono
//! lekt" or "Hey, son elect". So letters are compared as they sound, and a way
//! in which the model writes them for this user can be added to the words.
//!
//! What is heard goes nowhere else: no file, no log, no online service.

use super::*;
use crate::ipc_audio;
use tauri::ipc::Request;

/// Shorter words are said by accident.
const FEWEST_LETTERS: usize = 6;
const MOST_LETTERS: usize = 40;
/// How much may differ, for each letter of the words. Of 50,000 beginnings of
/// sentences none came this near to "Hey Sonolect"; at 0.2, 57 did.
const NEAR: f32 = 0.13;
/// From what the model wrote before, for the same words.
const NEAR_LEARNED: f32 = 0.12;
/// The words were said, and are looked for to take them out of the text. What
/// was heard of them is known by then. Further away it is something else, when
/// the model has left them out by itself: "So now select" is at 0.36.
const KNOWN_TO_BE_THERE: f32 = 0.25;
/// A recording begins a moment before them.
const BEGINS_WITHIN_MS: u64 = 1_000;
/// They end where a word ends. "Hey Sonolectures" is something else.
const INSIDE_A_WORD: f32 = 2.0;
/// "Um, hey Sonolect": so many letters may come before them. Not "I said".
const MOST_BEFORE: usize = 4;
/// The page sends the first two or three seconds.
const LONGEST_SAMPLES: usize = 10 * SAMPLE_RATE as usize;

const TOO_SHORT: &str = "These words are too short: others would start a dictation as well.";
const TOO_LONG: &str = "These words are too long.";

/// A letter as it sounds. No accents, one sign for one sound.
fn sound_of(letter: char) -> char {
    match letter {
        'à'..='å' | 'ā' | 'ă' | 'ą' => 'a',
        'è'..='ë' | 'ē' | 'ė' | 'ę' | 'ě' | 'æ' | 'œ' => 'e',
        'ì'..='ï' | 'ī' | 'į' | 'ı' | 'y' | 'ý' | 'ÿ' => 'i',
        'ò'..='ö' | 'ø' | 'ō' | 'ő' => 'o',
        'ù'..='ü' | 'ū' | 'ů' | 'ű' | 'ų' => 'u',
        'c' | 'q' | 'ç' | 'ć' | 'č' => 'k',
        'z' | 'ß' | 'ś' | 'ş' | 'š' | 'ș' | 'ź' | 'ż' | 'ž' => 's',
        'ñ' | 'ń' | 'ň' => 'n',
        'ł' => 'l',
        'ř' => 'r',
        'ď' | 'đ' => 'd',
        'ť' | 'ţ' | 'ț' => 't',
        'ğ' => 'g',
        'w' => 'v',
        other => other,
    }
}

/// An accent that is a sign of its own, or an apostrophe: inside a word.
fn is_inside(sign: char) -> bool {
    matches!(sign, '\'' | '’' | '\u{300}'..='\u{36f}')
}

/// Chinese, Japanese, Thai, Lao, Burmese and Khmer have no space between words.
fn has_no_spaces(sign: char) -> bool {
    matches!(sign,
        '\u{e00}'..='\u{eff}'
        | '\u{1000}'..='\u{109f}'
        | '\u{1780}'..='\u{17ff}'
        | '\u{3040}'..='\u{30ff}'
        | '\u{3400}'..='\u{4dbf}'
        | '\u{4e00}'..='\u{9fff}'
        | '\u{f900}'..='\u{faff}'
        | '\u{20000}'..='\u{3ffff}')
}

#[derive(Clone, Copy, Debug)]
struct Letter {
    sound: char,
    /// Where it ends in the text.
    end: usize,
    /// Whether a word begins with it.
    begins: bool,
    /// Whether one may end before it.
    follows: bool,
}

/// The letters of a text. One that is doubled counts once.
fn letters_of(text: &str) -> Vec<Letter> {
    let mut found: Vec<Letter> = vec![];
    let mut begins = true;
    for (at, sign) in text.char_indices() {
        if !sign.is_alphanumeric() {
            begins |= !is_inside(sign);
            continue;
        }
        let end = at + sign.len_utf8();
        for letter in sign.to_lowercase().filter(|sign| !is_inside(*sign)) {
            let sound = sound_of(letter);
            let alone =
                has_no_spaces(letter) || found.last().is_some_and(|last| has_no_spaces(last.sound));
            match found.last_mut() {
                Some(last) if !begins && last.sound == sound => last.end = end,
                _ => found.push(Letter {
                    sound,
                    end,
                    begins,
                    follows: begins || alone,
                }),
            }
            begins = false;
        }
    }
    found
}

fn is_vowel(sound: char) -> bool {
    "aeiou".contains(sound)
}

/// What it costs to take one sound for another, from 0 to 1.
fn swapped(one: char, other: char) -> f32 {
    const ALIKE: [&str; 6] = ["gk", "dt", "bp", "vf", "sx", "mn"];
    let alike = |pair: &&str| pair.contains(one) && pair.contains(other);
    if one == other {
        0.0
    } else if (is_vowel(one) && is_vowel(other)) || ALIKE.iter().any(alike) {
        0.5
    } else {
        1.0
    }
}

/// What it costs when a sound is missing, or there is one more.
fn added(sound: char) -> f32 {
    if is_vowel(sound) || sound == 'h' {
        0.5
    } else {
        1.0
    }
}

/// How far each beginning of `heard` is from `words`: one cost for each length.
fn costs(words: &[Letter], heard: &[Letter]) -> Vec<f32> {
    let mut row = vec![0.0];
    for letter in heard {
        row.push(row[row.len() - 1] + added(letter.sound));
    }
    for word in words {
        let mut next = vec![row[0] + added(word.sound)];
        for (at, letter) in heard.iter().enumerate() {
            let cost = (row[at] + swapped(word.sound, letter.sound))
                .min(row[at + 1] + added(word.sound))
                .min(next[at] + added(letter.sound));
            next.push(cost);
        }
        row = next;
    }
    row
}

/// The words at the beginning of a text.
#[derive(Clone, Copy, Debug)]
struct Found {
    /// Where they end in it.
    end: usize,
    /// How much differs, for each letter of the words.
    far: f32,
}

/// Looks for `words` at the beginning of `heard`, with so many letters before
/// them at most. `inside` is what it costs when they end inside a word.
fn find(words: &[Letter], heard: &[Letter], before: usize, inside: f32) -> Option<Found> {
    // Not the whole of a long dictation: they are at its beginning.
    let near = &heard[..heard.len().min(before + 2 * words.len())];
    let mut best: Option<(usize, f32)> = None;
    for from in (0..near.len().min(before + 1)).filter(|from| near[*from].begins) {
        for (length, cost) in costs(words, &near[from..]).into_iter().enumerate().skip(1) {
            let next = heard.get(from + length);
            let whole = next.is_none_or(|next| next.follows);
            let cost = if whole { cost } else { cost + inside };
            if best.is_none_or(|(_, least)| cost < least) {
                best = Some((from + length - 1, cost));
            }
        }
    }
    best.map(|(last, cost)| Found {
        end: heard[last].end,
        far: cost / words.len() as f32,
    })
}

/// The words that start a dictation.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartWords {
    words: String,
    /// How the speech model writes them when this user says them.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    learned: Vec<String>,
}

impl StartWords {
    fn check(&self) -> Result<(), String> {
        // A sign that stands for a syllable counts as several letters.
        if letters(&self.words) < FEWEST_LETTERS {
            return Err(TOO_SHORT.into());
        }
        if letters_of(&self.words).len() > MOST_LETTERS {
            return Err(TOO_LONG.into());
        }
        Ok(())
    }

    /// The nearest of the words and of what was learned, and whether that is
    /// near enough: `near` for the words, `learned` for the others. `inside`
    /// as for `find`.
    fn look(&self, text: &str, near: f32, learned: f32, inside: f32) -> Option<(Found, bool)> {
        let heard = letters_of(text);
        let words = std::iter::once((&self.words, near));
        words
            .chain(self.learned.iter().map(|text| (text, learned)))
            .filter_map(|(text, near)| {
                let words = letters_of(text);
                // Learned from a cough, it would begin everything.
                let counts = letters(text) >= FEWEST_LETTERS;
                let found = counts.then(|| find(&words, &heard, MOST_BEFORE, inside))??;
                Some((found, found.far <= near))
            })
            .min_by(|(one, fits), (other, other_fits)| {
                other_fits.cmp(fits).then(one.far.total_cmp(&other.far))
            })
    }

    /// Whether the text may be the beginning of them: somebody paused between
    /// two of the words.
    fn goes_on(&self, text: &str) -> bool {
        let (words, heard) = (letters_of(&self.words), letters_of(text));
        !heard.is_empty()
            && heard.len() < words.len()
            && find(&heard, &words, 0, 0.0).is_some_and(|found| {
                found.far <= NEAR && words.last().is_some_and(|last| found.end < last.end)
            })
    }

    /// How many bytes at the beginning of the text are these words, and what
    /// separates them from the rest.
    fn length_in(&self, text: &str) -> usize {
        let (near, never) = (KNOWN_TO_BE_THERE, f32::INFINITY);
        let Some((Found { end, .. }, true)) = self.look(text, near, near, never) else {
            return 0;
        };
        let rest = &text[end..];
        let next = rest.find(|sign: char| {
            // What opens belongs to what follows.
            sign.is_alphanumeric() || "¿¡(\"“„«[".contains(sign)
        });
        end + next.unwrap_or(rest.len())
    }

    /// The text without them. What is not there stays.
    fn left_out(&self, text: &str) -> String {
        match self.length_in(text) {
            0 => text.to_owned(),
            length => with_a_capital(&text[length..]),
        }
    }

    fn left_out_of(&self, result: &mut WhisperResult) {
        // They can be in two segments: "Hey." "Sonolect, write to Ada."
        let all = result.segments.iter().map(|segment| segment.text.trim());
        let all = all.collect::<Vec<_>>().join(" ");
        let mut left = self.length_in(&all);
        if left > 0 {
            result.segments.retain_mut(|segment| {
                let text = segment.text.trim();
                if left == 0 {
                    return true;
                }
                if left >= text.len() {
                    left = left.saturating_sub(text.len() + 1);
                    return false;
                }
                segment.text = with_a_capital(&text[left..]);
                left = 0;
                true
            });
        }
        result.text = self.left_out(result.text.trim());
        if result.text.is_empty() {
            result.segments.clear();
            // Nothing is left to be heard once more in another language.
            result.languages.clear();
        }
    }

    /// Transcribes without them, where a recording begins with these words.
    pub(super) fn out_of_transcript(self, mut transcribe: Transcriber) -> Transcriber {
        Box::new(move |samples| {
            let at = PIECE_AT.get();
            let mut result = transcribe(samples)?;
            // Without a text it can still say that there are several languages.
            let says_something = !result.text.trim().is_empty() || !result.segments.is_empty();
            if says_something && at * 1000 / SAMPLE_RATE <= BEGINS_WITHIN_MS {
                self.left_out_of(&mut result);
            }
            Ok(result)
        })
    }

    /// The same for the words that are shown while they are spoken.
    pub(super) fn out_of_preview(
        self,
        show: impl Fn(u64, String) + Send + 'static,
    ) -> impl Fn(u64, String) + Send + 'static {
        move |start_ms, text| {
            if start_ms <= BEGINS_WITHIN_MS {
                show(start_ms, self.left_out(&text));
            } else {
                show(start_ms, text);
            }
        }
    }
}

/// `transcribe` for a recording that may begin with `words`.
pub(super) fn without(words: Option<StartWords>, transcribe: Transcriber) -> Transcriber {
    match words {
        Some(words) => words.out_of_transcript(transcribe),
        None => transcribe,
    }
}

fn with_a_capital(text: &str) -> String {
    let Some((at, letter)) = text.char_indices().find(|(_, sign)| sign.is_alphanumeric()) else {
        return text.to_owned();
    };
    let (before, rest) = text.split_at(at);
    let after = &rest[letter.len_utf8()..];
    // An "iPhone" stays one.
    if after.starts_with(char::is_uppercase) {
        return text.to_owned();
    }
    format!("{before}{}{after}", letter.to_uppercase())
}

/// What was heard at the beginning of some speech.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HeardStart {
    /// Empty when it was no voice, or nobody is at the computer.
    text: String,
    starts: bool,
    /// The words may still come.
    goes_on: bool,
    /// How far it is from them, from 0 to 1, to learn how the model writes
    /// them.
    far: f32,
    /// The whole of it is these words.
    alone: bool,
    /// How they were written this time: the recording will have them so too.
    said: String,
    took_ms: u64,
}

fn compare(words: &StartWords, text: String) -> HeardStart {
    let look = words.look(&text, NEAR, NEAR_LEARNED, INSIDE_A_WORD);
    let starts = look.is_some_and(|(_, near)| near);
    let said = look.map_or(
        "",
        |(found, near)| if near { &text[..found.end] } else { "" },
    );
    HeardStart {
        said: said.to_owned(),
        starts,
        goes_on: !starts && words.goes_on(&text),
        far: look.map_or(1.0, |(found, _)| found.far.min(1.0)),
        alone: starts && words.left_out(&text).trim().is_empty(),
        took_ms: 0,
        text,
    }
}

/// Stops what is heard at the moment: a dictation has begun in another way.
static GIVEN_UP: Mutex<Option<Arc<AtomicBool>>> = Mutex::new(None);

pub(super) fn give_up() {
    if let Some(given_up) = GIVEN_UP.lock().ok().and_then(|mut one| one.take()) {
        given_up.store(true, Ordering::SeqCst);
    }
}

/// Whether there is a voice in it, so that the model has something to write.
/// From a noise it makes up words.
fn says_something(audio: &[f32], quiet: bool) -> bool {
    speech::has_voice(&speech::voiced_frames(audio)) || (quiet && speech::has_whisper(audio))
}

/// Hears the beginning of some speech (16 kHz mono PCM as the body) and says
/// whether it is the words in the header `x-sonolect-words`. Only with the
/// speech model on this computer, whatever is chosen for dictations, and not
/// while the computer is locked. Only Windows says whether it is, so this
/// hears nothing elsewhere.
#[tauri::command(async)]
pub fn spoken_start_hear(
    app: tauri::AppHandle,
    request: Request<'_>,
) -> Result<HeardStart, String> {
    let words: StartWords = ipc_audio::header(&request, "x-sonolect-words")
        .and_then(|words| serde_json::from_str(&words).ok())
        .ok_or("The words that start a dictation are missing.")?;
    words.check()?;
    let pcm = ipc_audio::pcm_chunk(&request)?;
    if pcm.len() & 1 == 1 || pcm.len() / 2 > LONGEST_SAMPLES {
        return Err(INVALID_MONO_PCM.into());
    }
    if !crate::input_hook::desktop_is_ours() || dictating() {
        return Ok(HeardStart::default());
    }
    let chosen = ipc_audio::header(&request, "x-sonolect-model-path");
    let model_path = crate::local_engine::resolve_model(&app, chosen)?;
    let language = ipc_audio::header(&request, "x-sonolect-language");
    let DictationOptions {
        languages,
        quiet_voice: quiet,
        ..
    } = options();
    let mut audio = as_floats(&samples_of(&pcm));
    if !says_something(&audio, quiet) {
        return Ok(HeardStart::default());
    }
    if quiet {
        make_louder(&mut audio);
    }
    let given_up = Arc::new(AtomicBool::new(false));
    if let Ok(mut one) = GIVEN_UP.lock() {
        *one = Some(Arc::clone(&given_up));
    }
    let heard = Heard {
        language,
        among: languages,
        quiet,
        ..Default::default()
    };
    let started = Instant::now();
    // What a thread stops for, and gives way to, stays with that thread.
    let result = thread::spawn(move || {
        crate::local_engine::stop_with(given_up);
        crate::local_engine::give_way_while(dictating);
        crate::local_engine::transcribe_samples(&model_path, &audio, &heard)
    })
    .join()
    .map_err(|_| "Speech engine unavailable")??;
    // It was locked while the model wrote.
    if !crate::input_hook::desktop_is_ours() {
        return Ok(HeardStart::default());
    }
    Ok(HeardStart {
        took_ms: started.elapsed().as_millis() as u64,
        ..compare(&words, result.text.trim().to_owned())
    })
}

/// Says whether words can start a dictation, before they are used.
#[tauri::command]
pub fn spoken_start_check(words: String) -> Result<(), String> {
    StartWords {
        words,
        learned: vec![],
    }
    .check()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn words(words: &str) -> StartWords {
        StartWords {
            words: words.into(),
            learned: vec![],
        }
    }

    /// What `ggml-base.bin` and `ggml-large-v3-turbo-q5_0.bin` wrote for these
    /// words, said by voices of Windows at three speeds.
    const WRITTEN: [(&str, &[&str]); 5] = [
        (
            "Hey Sonolect",
            &[
                "Hey sono elect.",
                "Hey sono lekt.",
                "Hey sono-lect!",
                "Hey sonolect.",
                "Hey, son elect.",
                "Hey so nolect, write to Ada that I am late.",
                "Hey Sono Lect.",
            ],
        ),
        ("Hey computer", &["Hey, computer.", "Hey computer!"]),
        (
            "Salut Sonolect",
            &["Salut son Oleg.", "Salut son elect !", "Salut sonorect"],
        ),
        (
            "Bonjour ordinateur",
            &["Bonjour, ordinateur !", "Bonjour ordinateur."],
        ),
        ("Hallo Computer", &["Hallo, Komputer.", "Halo Computer"]),
    ];

    #[test]
    fn the_words_are_found_however_the_model_writes_them() {
        for (start, texts) in WRITTEN {
            for text in texts {
                assert!(compare(&words(start), (*text).into()).starts, "{text}");
            }
        }
        // After a sound of thinking, and with a word that is said before them.
        let hey = words("Hey Sonolect");
        assert!(compare(&hey, "Um, hey Sonolect.".into()).starts);
        assert!(compare(&hey, "So hey, sono lekt, what is next?".into()).starts);
    }

    #[test]
    fn other_words_start_nothing() {
        let hey = words("Hey Sonolect");
        for text in [
            "",
            "...",
            "Hey.",
            "Hey, so no luck today?",
            "Hey, sounds like a plan.",
            "Hey Sonolectures are long.",
            "I said hey Sonolect to my computer.",
            "So now select the first line.",
            "He's so connected to it.",
            "Hey, some other time.",
            "ヘイ、そのレクト",
        ] {
            assert!(!compare(&hey, text.into()).starts, "{text}");
        }
        let hey = words("Hey computer");
        for text in [
            "Hey, commuters are late.",
            "The computer is off.",
            "Hey, come over here.",
            "Hey, can you put her on?",
        ] {
            assert!(!compare(&hey, text.into()).starts, "{text}");
        }
    }

    #[test]
    fn what_the_model_makes_of_them_can_be_learned() {
        let mut dis = words("Dis Sonolect");
        let text = "Disse when you like it.";
        let heard = compare(&dis, text.into());
        assert!(!heard.starts && heard.far > NEAR, "{heard:?}");
        dis.learned = vec![text.into()];
        assert!(compare(&dis, text.into()).alone);
        assert!(compare(&dis, "Diss when you like it, écris à Ada.".into()).starts);
        assert!(!compare(&dis, "Dis, when will you come?".into()).starts);
        assert_eq!(dis.left_out("Disse when you like it, écris."), "Écris.");
        // A cough is no word.
        dis.learned = vec!["Uh.".into()];
        assert!(!compare(&dis, "Uh, no.".into()).starts);
    }

    #[test]
    fn a_pause_between_the_words_is_waited_for() {
        let hey = words("Hey Sonolect");
        for (text, goes_on) in [
            ("Hey.", true),
            ("Hey Sono", true),
            ("No.", false),
            ("Hey Sonolect", false),
            ("Hey, what a day it was.", false),
            ("", false),
        ] {
            assert_eq!(compare(&hey, text.into()).goes_on, goes_on, "{text}");
        }
    }

    #[test]
    fn they_end_where_a_word_ends_also_without_a_space() {
        let hello = words("你好电脑");
        let heard = compare(&hello, "你好电脑打开邮件".into());
        assert!(heard.starts && !heard.alone, "{heard:?}");
        assert_eq!(hello.left_out("你好电脑打开邮件"), "打开邮件");
        assert!(compare(&hello, "你好电脑Excel".into()).starts);
        assert_eq!(hello.left_out("你好电脑Excel"), "Excel");
        assert!(!compare(&hello, "我说你好电脑".into()).starts);
        assert!(!compare(&hello, "你好老师".into()).starts);
    }

    #[test]
    fn what_was_heard_of_them_is_taken_out_as_well() {
        let mut dis = words("Dis Sonolect");
        dis.learned = vec!["Disse when you like it.".into()];
        let heard = compare(&dis, "Diss when you like it, écris.".into());
        assert_eq!(heard.said, "Diss when you like it");
        assert_eq!(compare(&dis, "Hey.".into()).said, "");
    }

    #[test]
    fn they_are_taken_out_and_nothing_else() {
        let hey = words("Hey Sonolect");
        for (text, rest) in [
            ("Hey Sonolect, write to Ada.", "Write to Ada."),
            ("Hey, son elect. what is next?", "What is next?"),
            ("Hey sono lekt (really) yes", "(Really) yes"),
            ("Hey Sonolect: 3 apples", "3 apples"),
            ("Hey Sonolect iPhone cases", "iPhone cases"),
            ("Hey Sonolect écris", "Écris"),
            ("Hey Sonolect ¿qué hora es?", "¿Qué hora es?"),
            ("Hey Sonolect.", ""),
            ("Write to Ada.", "Write to Ada."),
            // The model has left them out by itself.
            ("So now select the line.", "So now select the line."),
            ("Can you collect the parcel?", "Can you collect the parcel?"),
            ("Hey Sonolectures are long.", "Hey Sonolectures are long."),
            ("", ""),
        ] {
            assert_eq!(hey.left_out(text), rest, "{text}");
        }
        assert!(compare(&hey, "Hey, Sonolect!".into()).alone);
        assert!(!compare(&hey, "Hey, Sonolect, yes.".into()).alone);
    }

    fn said(texts: &[&str]) -> WhisperResult {
        WhisperResult {
            text: texts.join(" "),
            segments: texts
                .iter()
                .map(|text| WhisperSegment {
                    text: (*text).into(),
                    ..Default::default()
                })
                .collect(),
            ..Default::default()
        }
    }

    #[test]
    fn a_recording_does_not_begin_with_them() {
        let texts = |result: &WhisperResult| {
            let segments = result.segments.iter().map(|one| one.text.clone());
            (result.text.clone(), segments.collect::<Vec<_>>())
        };
        for (heard, text, segments) in [
            (
                &["Hey Sonolect, write to Ada.", "Hey Sonolect is a name."][..],
                "Write to Ada. Hey Sonolect is a name.",
                &["Write to Ada.", "Hey Sonolect is a name."][..],
            ),
            (&["Hey.", "Sonolect, write."], "Write.", &["Write."]),
            (&["Hey Sonolect.", "write."], "Write.", &["write."]),
            (&["Hey Sonolect."], "", &[]),
            (&["Good morning."], "Good morning.", &["Good morning."]),
        ] {
            let mut pieces = vec![said(&["Hey Sonolect, again."]), said(heard)];
            let engine: Transcriber =
                Box::new(move |_| pieces.pop().ok_or_else(|| "No more.".into()));
            let mut engine = words("Hey Sonolect").out_of_transcript(engine);
            PIECE_AT.set(0);
            let segments = segments.iter().map(|text| (*text).to_owned()).collect();
            assert_eq!(texts(&engine(&[]).unwrap()), (text.to_owned(), segments));
            // What is said later stays as it is.
            PIECE_AT.set(80_000);
            assert_eq!(engine(&[]).unwrap().text, "Hey Sonolect, again.");
            PIECE_AT.set(0);
        }
        // A model of a service gives no segments.
        let engine: Transcriber = Box::new(|_| {
            Ok(WhisperResult {
                text: "Hey Sonolect, yes.".into(),
                ..Default::default()
            })
        });
        let mut engine = words("Hey Sonolect").out_of_transcript(engine);
        assert_eq!(engine(&[]).unwrap().text, "Yes.");
    }

    #[test]
    fn they_are_not_shown_while_they_are_spoken() {
        let (shown, shows) = mpsc::channel();
        let show = words("Hey Sonolect").out_of_preview(move |at, text| {
            let _ = shown.send((at, text));
        });
        for (at, text) in [
            (0, "Hey Sonolect"),
            (0, "Hey Sonolect, write"),
            (4000, "Hey Sonolect"),
        ] {
            show(at, text.into());
        }
        let all: Vec<_> = shows.try_iter().collect();
        let all: Vec<_> = all.iter().map(|(at, text)| (*at, text.as_str())).collect();
        assert_eq!(all, [(0, ""), (0, "Write"), (4000, "Hey Sonolect")]);
    }

    #[test]
    fn short_words_and_noise_start_nothing() {
        assert_eq!(spoken_start_check("Hey".into()), Err(TOO_SHORT.into()));
        assert_eq!(spoken_start_check("...".into()), Err(TOO_SHORT.into()));
        assert_eq!(
            spoken_start_check("many words ".repeat(9)),
            Err(TOO_LONG.into())
        );
        for good in ["Hey Sonolect", "Computer", "你好电脑", "مرحبا حاسوب"] {
            assert_eq!(spoken_start_check(good.into()), Ok(()), "{good}");
        }
        assert!(!says_something(&vec![0.0; 32_000], true));
        let hum: Vec<f32> = (0..32_000)
            .map(|at| (at as f32 * 0.04).sin() * 0.2)
            .collect();
        assert!(!says_something(&hum, false));
    }

    #[test]
    fn a_dictation_stops_what_is_heard() {
        let mine = Arc::new(AtomicBool::new(false));
        *GIVEN_UP.lock().unwrap() = Some(Arc::clone(&mine));
        give_up();
        give_up();
        assert!(mine.load(Ordering::SeqCst));
    }
}
