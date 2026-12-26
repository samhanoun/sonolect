//! Puts the pieces of a recording together.
//!
//! A recording is cut at pauses, and people pause in the middle of a
//! sentence. On its own, each piece gets a capital and a full stop from the
//! speech engine. So the engine is asked afterwards whether it would go on in
//! lower case behind the text before. If so, the capital and the full stop
//! between the two go.
//!
//! The words themselves are heard without that text. Measured: an engine that
//! is told what was said before writes the end of a sentence only two times
//! out of three, and now and then says the same words over and over.
use serde::{Deserialize, Serialize};

/// After a longer silence, something new begins.
pub const LONGEST_PAUSE_MS: u64 = 3_000;
/// How many characters of the text before the engine gets to see.
const SHOWN: usize = 200;
/// The end of what was said just before.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Before {
    /// Without its full stop, which is in question.
    pub text: String,
    /// Whether there was one. After a comma, dots or a bare word, the engine
    /// heard no end either.
    pub stopped: bool,
    /// Not every engine tells it.
    pub language: Option<String>,
}

impl Before {
    /// The end of `text`, unless its sentence is surely over.
    pub fn of(text: &str, language: Option<&str>) -> Option<Self> {
        let whole = text.trim();
        let text = open_end(whole);
        let stopped = whole[text.len()..].trim() == "." || whole.ends_with('\u{3002}');
        if text.ends_with(['?', '!']) {
            return None;
        }
        // Whole words only.
        let far = text.char_indices().rev().nth(SHOWN);
        let text = far.map_or(text, |(at, _)| {
            let end = &text[at..];
            end.split_once(char::is_whitespace)
                .map_or("", |(_, whole)| whole)
        });
        (!text.is_empty()).then_some(Self {
            text: text.to_owned(),
            stopped,
            language: language.map(str::to_owned),
        })
    }
}

/// The marks the engine puts at the end of a piece whether the sentence is
/// over or not. A question or an exclamation is one.
const STOPS: [char; 3] = ['.', '\u{2026}', '\u{3002}'];

/// A text without the full stop at its end.
pub fn open_end(text: &str) -> &str {
    text.trim_end_matches(STOPS).trim_end()
}

/// The first word of a piece in lower case and with its capital, as the engine
/// would write it behind other words. Nothing when it has no capital: then it
/// goes on already.
pub fn first_word_in_both_ways(text: &str) -> Option<[String; 2]> {
    let end = text
        .find(|c: char| !c.is_alphabetic())
        .unwrap_or(text.len());
    let word = &text[..end];
    let mut letters = word.chars();
    let first = letters.next().filter(|first| first.is_uppercase())?;
    let lower = format!(" {}{}", first.to_lowercase(), letters.as_str());
    Some([lower, format!(" {word}")])
}

/// Whether a piece goes on with the sentence before. `open` tells by how much
/// lower case is likelier than a capital right behind the text before, and
/// `stopped` the same behind its full stop, both as logarithms. It is only
/// asked if it matters. A name or "I" is unlikely in lower case, so it keeps
/// its capital.
///
/// Measured with 92 dictations of 442 pieces, against pieces that are only put
/// side by side, for the large turbo model and the base one: 126 and 176 false
/// full stops become 56 and 86, 128 and 137 false capitals become 79 and 93,
/// and 10 and 15 more of about 160 real ends are lost.
pub fn goes_on(before: &Before, open: f32, stopped: impl FnOnce() -> Option<f32>) -> bool {
    if before.stopped {
        open > 0.0 && stopped().is_some_and(|stopped| open + stopped > -2.0)
    } else {
        open > -1.0
    }
}

/// Small words that are never names, by which `goes_on_by_words` tells a
/// sentence that goes on. Not "I" and "Sie", which keep their capital, nor the "i" of Italian.
const SMALL_WORDS: [&str; 8] = [
    "a an and are as at because but by for from he if in into is it of on or she so than \
     that the their then there these they this to was we were when where which while who \
     with you",
    "à au aux avec car ce ces cette dans de des donc du elle elles en est et il ils je la \
     le les leur mais nous on ou où par pas pour puis quand que qui sans ses si son sur un \
     une vous",
    "a al aunque como con cuando de del el ella ellos en es la las lo los más o para pero \
     por porque que se si sin su sus un una y",
    "aber als am an auf aus bei bis da das dass dem den der des die doch ein eine er es für \
     im in ist mit nach nicht oder ob sich sind so um und von vor war weil wenn wie wir wo \
     zu zum zur",
    "a al anche che chi ci come con cui da dal del della di dove e gli il in la le lo ma \
     non o per perché più poi quando se si su un una",
    "a ao as com como da das de do dos e ela ele em mas na nas no nos não o os ou para pela \
     pelo por porque quando que se sem um uma",
    "als dan dat de die dit een en er het hij in is maar met naar niet of om omdat op te \
     toen uit van voor want wat we wij ze zij zijn",
    "а бы в где для и из или к как когда на не но о он по с у что это",
];

/// The same for an engine that cannot be asked: only behind a comma or a bare
/// word, where it heard no end, and only for a small word.
pub fn goes_on_by_words(before: &Before, text: &str) -> bool {
    let first = text.split(|c: char| !c.is_alphabetic()).next();
    let first = first.unwrap_or_default().to_lowercase();
    let mut small = SMALL_WORDS
        .iter()
        .flat_map(|words| words.split_whitespace());
    !before.stopped && small.any(|word| word == first)
}

/// The text of a piece whose sentence began before it.
pub fn in_mid_sentence(text: &str) -> String {
    let mut letters = text.chars();
    letters
        .next()
        .map(|first| first.to_lowercase().chain(letters).collect())
        .unwrap_or_default()
}

/// Joins a piece to the one before when its sentence goes on: the text before
/// loses its full stop.
pub fn join(before: &mut String, next: &str) {
    let open = open_end(before);
    if next.trim_start().starts_with(char::is_lowercase) && !open.is_empty() {
        before.truncate(open.len());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn shown(text: &str) -> Option<String> {
        Before::of(text, Some("en")).map(|before| before.text)
    }

    #[test]
    fn the_engine_sees_the_end_of_the_text_before_without_its_full_stop() {
        assert_eq!(shown("We met in March. "), Some("We met in March".into()));
        assert_eq!(shown("whose author..."), Some("whose author".into()));
        for over in ["Who told you that?", "Stop!", " ... ", ""] {
            assert_eq!(shown(over), None, "{over}");
        }
        let stopped = |text| Before::of(text, Some("en")).unwrap().stopped;
        assert!(stopped("We met.") && stopped("We met. "));
        for open in [
            "To the customer,",
            "whose author ",
            "and yet...",
            "and yet\u{2026}",
        ] {
            assert!(!stopped(open), "{open}");
        }
        let long = shown(&"Ada Lovelace wrote it. ".repeat(20)).unwrap();
        assert!(
            long.chars().count() <= SHOWN && long.len() > SHOWN - 20,
            "{long}"
        );
        assert!(long.starts_with(|c: char| c.is_alphabetic()));
        assert_eq!(shown(&"x".repeat(300)), None, "no whole word");
        assert!(shown(&"é ".repeat(300)).unwrap().starts_with('é'));
    }

    #[test]
    fn a_first_word_is_compared_in_lower_case_and_with_a_capital() {
        let ways = |text| first_word_in_both_ways(text).map(|ways| ways.join(","));
        assert_eq!(ways("And that."), Some(" and, And".into()));
        assert_eq!(ways("L'heure"), Some(" l, L".into()));
        assert_eq!(ways("Écrire"), Some(" écrire, Écrire".into()));
        for nothing_to_choose in [
            "and that",
            "42 people",
            "\u{ab} Oui \u{bb}",
            "\u{4eca}\u{65e5}",
            "",
        ] {
            assert_eq!(ways(nothing_to_choose), None, "{nothing_to_choose}");
        }
    }

    #[test]
    fn a_piece_goes_on_when_lower_case_is_likely_even_behind_a_full_stop() {
        let goes_on = |before, open, stopped: Option<f32>| {
            let before = Before::of(before, Some("en")).unwrap();
            goes_on(&before, open, || Some(stopped.expect("not needed")))
        };
        // Followed by "and that the date is not missing".
        assert!(goes_on("the address is correct.", 4.6, Some(-0.5)));
        assert!(!goes_on("the address is correct.", 1.0, Some(-3.2)));
        // Followed by "Who told you that?".
        assert!(!goes_on("I don't believe a word of it.", -1.5, None));
        assert!(goes_on("send it to the customer,", -0.7, None));
        assert!(!goes_on("send it to the customer,", -2.8, None));
        assert_eq!(in_mid_sentence("And that."), "and that.");
        assert_eq!(in_mid_sentence("Éviter"), "éviter");
        assert_eq!(in_mid_sentence(""), "");
    }

    #[test]
    fn an_engine_that_cannot_be_asked_goes_on_with_small_words_only() {
        let goes_on =
            |before: &str, text| goes_on_by_words(&Before::of(before, None).unwrap(), text);
        assert!(goes_on("l'Allemagne capitule,", "Et l'Europe se réveille."));
        assert!(goes_on(
            "in a small village by the sea",
            "There lived a man."
        ));
        assert!(goes_on("il pensait", "À la mer."));
        for (before, text) in [
            ("We met.", "And that was all."),
            ("send it to the customer,", "Ada wrote."),
            ("on the page,", "I said."),
            ("Dann kam,", "Sie wissen schon, der Mann."),
            ("two of them,", "42 people."),
            ("two of them,", ""),
        ] {
            assert!(!goes_on(before, text), "{before} {text}");
        }
    }

    #[test]
    fn a_sentence_that_goes_on_after_a_pause_loses_the_full_stop_in_it() {
        let joined = |before: &str, next| {
            let mut before = before.to_owned();
            join(&mut before, next);
            before
        };
        assert_eq!(joined("the end of March.", "so that"), "the end of March");
        assert_eq!(
            joined("whose author\u{2026}", "gone too soon"),
            "whose author"
        );
        assert_eq!(joined("on the page,", "do not match"), "on the page,");
        for next in [
            "Could you check them?",
            "42 people came",
            "\u{ab} Oui \u{bb}",
            "",
        ] {
            assert_eq!(joined("We met.", next), "We met.", "{next}");
        }
        assert_eq!(joined("Really?", "he asked"), "Really?");
        assert_eq!(joined("...", "and then"), "...", "nothing would be left");
    }
}
