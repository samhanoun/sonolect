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

/// The small words of a language, by which `goes_on_by_words` tells a sentence
/// that goes on.
struct SmallWords {
    language: &'static str,
    /// Hardly ever the first word of a name. Not "I" and "Sie", which keep
    /// their capital, nor the "i" of Italian.
    plain: &'static str,
    /// Many names begin with them: The Hague, Los Angeles, De Gaulle. None in
    /// German, where every noun has a capital and tells nothing.
    in_names: &'static str,
}

const SMALL_WORDS: [SmallWords; 8] = [
    SmallWords {
        language: "en",
        plain: "a an and are as at because but by for from he if in into is it of on or she so \
                than that their then there these they this to was we were when where which while \
                who with you",
        in_names: "the",
    },
    SmallWords {
        language: "fr",
        plain: "à au aux avec car ce ces cette dans des donc elle elles en est et il ils je leur \
                mais nous on ou où par pas pour puis quand que qui sans se ses si son sur un une \
                vous",
        in_names: "d de du l la le les",
    },
    SmallWords {
        language: "es",
        plain: "a al aunque como con cuando ella ellos en es lo más o para pero por porque que se \
                si sin su sus un una y",
        in_names: "de del el la las los",
    },
    SmallWords {
        language: "de",
        plain: "aber als am an auf aus bei bis da das dass dem den der des die doch ein eine er \
                es für im in ist mit nach nicht oder ob sich sind so um und von vor war weil wenn \
                wie wir wo zu zum zur",
        in_names: "",
    },
    SmallWords {
        language: "it",
        plain: "a al anche che chi ci come con cui dove e in ma non o per perché più poi quando \
                se si su un una",
        in_names: "da dal del della di gli il l la le lo",
    },
    SmallWords {
        language: "pt",
        plain: "ao as com como e ela ele em mas na nas no nos não ou para pela pelo por porque \
                quando que se sem um uma",
        in_names: "a da das de do dos o os",
    },
    SmallWords {
        language: "nl",
        plain: "als dan dat die dit een en er hij in is maar met naar niet of om omdat op toen \
                uit voor want wat we wij ze zij zijn",
        in_names: "de het te van",
    },
    SmallWords {
        language: "ru",
        plain: "а бы в где для и из или к как когда на не но о он по с у что это",
        in_names: "",
    },
];

impl SmallWords {
    fn has(words: &str, word: &str) -> bool {
        words.split_whitespace().any(|small| small == word)
    }

    /// How many of the words are small ones of this language.
    fn count(&self, words: &[String]) -> usize {
        let small = |word: &&String| Self::has(self.plain, word) || Self::has(self.in_names, word);
        words.iter().filter(small).count()
    }
}

/// The same for an engine that cannot be asked: only behind a comma or a bare
/// word, where it heard no end, and only for a small word. "Los" is one in
/// Spanish and a part of a name in English, so the words around it have to
/// tell the language. `told` is the one the user has named, which counts when
/// they do not.
pub fn goes_on_by_words(before: &Before, text: &str, told: Option<&str>) -> bool {
    let end = text
        .find(|c: char| !c.is_alphabetic())
        .unwrap_or(text.len());
    let (word, rest) = text.split_at(end);
    // Not WHO or US, and not the A of A4 or of a list.
    let mut letters = word.chars();
    let capital = letters.next().is_some_and(char::is_uppercase);
    let bare =
        rest.is_empty() || rest.starts_with(|c: char| c.is_whitespace() || ",'’".contains(c));
    if before.stopped || !capital || !letters.all(char::is_lowercase) || !bare {
        return false;
    }
    let word = word.to_lowercase();
    let around: Vec<String> = [before.text.as_str(), rest]
        .iter()
        .flat_map(|text| text.split(|c: char| !c.is_alphabetic()))
        .filter(|word| !word.is_empty())
        .map(str::to_lowercase)
        .collect();
    let counts = SMALL_WORDS.each_ref().map(|small| small.count(&around));
    let most = counts.into_iter().max().unwrap_or(0);
    let named = rest
        .trim_start_matches(|c: char| !c.is_alphanumeric())
        .starts_with(char::is_uppercase);
    SMALL_WORDS.iter().zip(counts).any(|(small, count)| {
        let spoken = if most > 0 {
            count == most
        } else {
            told == Some(small.language)
        };
        spoken
            && (SmallWords::has(small.plain, &word)
                || !named && SmallWords::has(small.in_names, &word))
    })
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
            |before: &str, text| goes_on_by_words(&Before::of(before, None).unwrap(), text, None);
        for (before, text) in [
            ("l'Allemagne capitule,", "Et l'Europe se réveille."),
            ("in a small village by the sea", "There lived a man."),
            ("in a small village by the sea", "The man lived there."),
            ("il pensait", "À la mer."),
            ("wir warten,", "Der Mann kommt auch nicht."),
            ("he came to", "A house"),
            ("we met them,", "And Ada was there."),
            ("and then he left,", "In London we were alone."),
            ("ella dijo que", "Los hombres se van."),
        ] {
            assert!(goes_on(before, text), "{before} {text}");
        }
        for (before, text) in [
            ("We met.", "And that was all."),
            ("send it to the customer,", "Ada wrote."),
            ("on the page,", "I said."),
            ("Dann kam,", "Sie wissen schon, der Mann."),
            ("two of them,", "42 people."),
            ("two of them,", ""),
            // Short for something.
            ("this is what they say at the", "WHO in Geneva."),
            ("it was made in the", "US and in Canada."),
            ("print it on", "A4 paper."),
            ("and then there is", "A. Lovelace"),
            // Names, in their own language and in others.
            ("we flew to", "Los Angeles in March."),
            ("and then we went to", "The Hague."),
            ("this is a painting by", "Van Gogh."),
            ("he lives in", "Las Vegas and in Rome."),
            ("we asked for", "La Traviata."),
            ("volamos a", "Los Ángeles con ella."),
            ("nous avons vu", "Le Havre et la mer."),
            ("c'est ce que dit", "De Gaulle dans son discours."),
            ("dat is een werk van", "Van Gogh."),
            // Nothing says which language it is.
            ("Ada Lovelace,", "Los"),
        ] {
            assert!(!goes_on(before, text), "{before} {text}");
        }
        let before = Before::of("Ada Lovelace,", None).unwrap();
        for (told, text, expected) in [
            (Some("fr"), "Et Charles Babbage.", true),
            (Some("en"), "Et Charles Babbage.", false),
            (Some("es"), "Los", true),
            (Some("en"), "Los", false),
            (Some("pl"), "Los", false),
        ] {
            assert_eq!(
                goes_on_by_words(&before, text, told),
                expected,
                "{told:?} {text}"
            );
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
