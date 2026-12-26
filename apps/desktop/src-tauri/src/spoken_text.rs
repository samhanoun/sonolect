//! What the natural voices are given to say. Their models learned from the
//! words of a transcript: they garble figures, and stumble over signs they
//! never met. So numbers, dates, times, money, units, abbreviations and
//! symbols are written out here first, in French or in English, and no digit
//! is left.
//!
//! The rules rewrite the text one after the other, from the most particular
//! (an address, a date) to the most general (any number that is left).
//! Doubtful cases stay as they are written: a wrong word is worse than a
//! letter read out.
use icu_normalizer::{ComposingNormalizerBorrowed, DecomposingNormalizerBorrowed};
use regex::{Captures, Regex};
use std::{collections::HashMap, sync::LazyLock};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Language {
    French,
    English,
}
use Language::{English, French};

impl Language {
    /// The words of the language that `french` and `english` stand for.
    fn pick<T>(self, french: T, english: T) -> T {
        match self {
            French => french,
            English => english,
        }
    }
}

macro_rules! pattern {
    ($text:expr) => {{
        static PATTERN: LazyLock<Regex> =
            LazyLock::new(|| Regex::new($text).expect("a valid pattern"));
        &*PATTERN
    }};
}

/// Whether there is anything to say in a text: a letter or a figure.
pub fn is_sayable(text: &str) -> bool {
    text.chars().any(char::is_alphanumeric)
}

/// `text` as the voice should say it, ready for its model: one line, no
/// digit, a capital first and a mark at the end. Empty when there is nothing
/// to say.
pub fn speakable(text: &str, language: Language) -> String {
    let shouted = is_shouted(text);
    let text = plain_characters(text, language);
    let text = addresses(&text, language);
    let text = roman_numerals(&text, language);
    let text = abbreviations(&text, language);
    let text = phone_numbers(&text, language);
    let text = dates(&text, language);
    let text = match language {
        French => text,
        English => english_years(&text),
    };
    let text = grouped_digits(&text, language);
    let text = times(&text, language);
    let text = money(&text, language);
    let text = if shouted {
        quiet(&text, language)
    } else {
        text
    };
    let text = match language {
        French => text,
        English => english_decades(&text),
    };
    let text = units(&text, language);
    let text = ordinals(&text, language);
    let text = fractions(&text, language);
    let text = between_numbers(&text, language);
    let text = numbers(&text, language);
    let text = symbols(&text, language);
    finished(&punctuation(&text, language))
}

/// Cuts what `speakable` gave into parts that each satisfy `fits`: at the
/// mark nearest the middle, or between two words when there is none. A single
/// word that does not fit is kept whole.
pub fn parts(text: &str, fits: &dyn Fn(&str) -> bool) -> Vec<String> {
    if text.is_empty() {
        return vec![];
    }
    let Some(cut) = (!fits(text)).then(|| best_cut(text)).flatten() else {
        return vec![text.to_string()];
    };
    let (before, after) = text.split_at(cut);
    let mut all = parts(&finished(before), fits);
    all.extend(parts(&finished(after), fits));
    all
}

/// The space where a long sentence is best cut, with enough on both sides.
fn best_cut(text: &str) -> Option<usize> {
    let middle = text.len() / 2;
    let spaces = || {
        text.match_indices(' ')
            .map(|(at, _)| at)
            .filter(|&at| is_sayable(&text[..at]) && is_sayable(&text[at..]))
    };
    // A mark at the very edge would leave a word alone.
    let after_a_mark = spaces()
        .filter(|&at| text[..at].ends_with([',', ';', ':', '.', '!', '?']))
        .filter(|&at| at.min(text.len() - at) * 5 >= text.len());
    after_a_mark
        .min_by_key(|&at| at.abs_diff(middle))
        .or_else(|| spaces().min_by_key(|&at| at.abs_diff(middle)))
}

// Characters

/// Composed letters, one kind of each quote, dash and space, and nothing
/// that is invisible. Unbreakable spaces stay apart until `grouped_digits`.
fn plain_characters(text: &str, language: Language) -> String {
    let composed = ComposingNormalizerBorrowed::new_nfc().normalize(text);
    // Lost by the simple letters below: "Mᵉ" is a lawyer, "Me" a pronoun.
    let text = composed.replace("Mᵉ ", "Maître ");
    let mut plain = String::with_capacity(text.len());
    for c in text.chars() {
        match c {
            '\u{ad}'
            | '\u{200b}'..='\u{200f}'
            | '\u{202a}'..='\u{202e}'
            | '\u{2060}'..='\u{206f}'
            | '\u{feff}' => {}
            '\u{a0}' | '\u{202f}' | '\u{2007}' | '\u{2009}' => plain.push('\u{a0}'),
            c if c.is_whitespace() || c.is_control() => plain.push(' '),
            '‘' | '’' | '‚' | '‛' | 'ʼ' | '`' | '´' => plain.push('\''),
            '“' | '”' | '„' | '‟' | '«' | '»' | '‹' | '›' => plain.push('"'),
            '‐' | '‑' => plain.push('-'),
            '‒' => plain.push('–'),
            '―' => plain.push('—'),
            '…' => plain.push_str("..."),
            'º' => plain.push('°'),
            '№' => plain.push_str("n°"),
            '⁄' => plain.push('/'),
            // Both are read with the word before them, never as "2" or "3".
            '²' | '³' => plain.push(c),
            // The other small figures above a word call a note.
            '¹' | '⁰' | '⁴'..='⁹' => {}
            '½' | '⅓' | '⅔' | '¼' | '¾' => {
                if plain.ends_with(|c: char| c.is_ascii_digit()) {
                    plain.push(' ');
                }
                plain.push_str(match c {
                    '½' => "1/2",
                    '⅓' => "1/3",
                    '⅔' => "2/3",
                    '¼' => "1/4",
                    _ => "3/4",
                });
            }
            c if has_a_simple_form(c) => {
                plain.extend(
                    DecomposingNormalizerBorrowed::new_nfkd().normalize_iter([c].into_iter()),
                );
            }
            c => match digit(c) {
                Some(value) => plain.push(value),
                None => plain.push(c),
            },
        }
    }
    let plain = pattern!(r"(?:\. ?){4,}").replace_all(&plain, ", ");
    // "x²" is a square; a small 2 after a word is one more note.
    let plain =
        pattern!(r"(^|[^\pL])(\pL|\d+|\))([²³])").replace_all(&plain, |found: &Captures| {
            let unit = found[2].eq("m");
            let power = match (&found[3], unit) {
                (sign, true) => sign.to_string(),
                ("²", _) => language.pick(" au carré", " squared").into(),
                _ => language.pick(" au cube", " cubed").into(),
            };
            format!("{}{}{power}", &found[1], &found[2])
        });
    plain.into_owned()
}

/// Ligatures, full width letters, letters in a circle, small letters above
/// the line, Roman numerals of one character: the same thing written plainly.
fn has_a_simple_form(c: char) -> bool {
    matches!(c,
        '\u{fb00}'..='\u{fb06}'
        | '\u{ff01}'..='\u{ff5e}'
        | '\u{2160}'..='\u{217f}'
        | '\u{2460}'..='\u{24ff}'
        | '\u{2070}'..='\u{209c}'
        | '\u{02b0}'..='\u{02b8}'
        | '\u{02e0}'..='\u{02e4}'
        | '\u{1d2c}'..='\u{1d6a}'
        | '\u{1d400}'..='\u{1d7ff}')
}

/// The figure a digit of another script stands for.
fn digit(c: char) -> Option<char> {
    const ZEROS: [u32; 8] = [0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xe50, 0xed0, 0x1040];
    let zero = ZEROS
        .into_iter()
        .find(|zero| (*zero..zero + 10).contains(&(c as u32)))?;
    char::from_digit(c as u32 - zero, 10)
}

/// A link is read as its site, an address of mail in full.
fn addresses(text: &str, language: Language) -> String {
    let dot = language.pick(" point ", " dot ");
    let at = language.pick(" arobase ", " at ");
    let text =
        pattern!(r"\b([\w.+-]+)@([\w-]+(?:\.[\w-]+)+)").replace_all(text, |found: &Captures| {
            format!(
                "{}{at}{}",
                found[1].replace('.', dot),
                found[2].replace('.', dot)
            )
        });
    let text = pattern!(r#"(?i)\b(?:https?://(?:www\.)?|www\.)([\w-]+(?:\.[\w-]+)*)(?::\d+)?(?:[/?#][^\s"<>)]*[\w/=])?"#)
        .replace_all(&text, |found: &Captures| found[1].replace('.', dot));
    pattern!(r"\b([a-z0-9-]+)\.(com|org|net|fr|eu|io|gov|edu|info|dev|app)\b")
        .replace_all(&text, |found: &Captures| {
            format!("{}{dot}{}", &found[1], &found[2])
        })
        .into_owned()
}

// Roman numerals

/// The value of a numeral written as it should be: "IIII" and "IC" are none.
fn roman(numeral: &str) -> Option<u64> {
    const SIGNS: [(u64, &str); 13] = [
        (1000, "M"),
        (900, "CM"),
        (500, "D"),
        (400, "CD"),
        (100, "C"),
        (90, "XC"),
        (50, "L"),
        (40, "XL"),
        (10, "X"),
        (9, "IX"),
        (5, "V"),
        (4, "IV"),
        (1, "I"),
    ];
    let mut rest = numeral;
    let mut value = 0;
    let mut written = String::new();
    for (worth, sign) in SIGNS {
        while let Some(after) = rest.strip_prefix(sign) {
            value += worth;
            written.push_str(sign);
            rest = after;
        }
    }
    // Read back the only way it can be written.
    let mut left = value;
    let mut canonical = String::new();
    for (worth, sign) in SIGNS {
        while left >= worth {
            left -= worth;
            canonical.push_str(sign);
        }
    }
    (value > 0 && rest.is_empty() && written == canonical).then_some(value)
}

/// A numeral of a title. "DIX" and "MIX" are words, "C" and "M" initials.
fn title_numeral(numeral: &str) -> Option<u64> {
    let value = roman(numeral)?;
    let sure = match numeral.len() {
        1 => matches!(numeral, "I" | "V" | "X"),
        2 | 3 => !numeral.contains(['D', 'M']),
        _ => true,
    };
    sure.then_some(value)
}

/// A numeral met in the middle of a text: only the letters I, V and X, and at
/// least two of them.
fn plain_numeral(numeral: &str) -> Option<u64> {
    let sure = numeral.len() >= 2 && numeral.chars().all(|c| "IVX".contains(c));
    sure.then(|| roman(numeral)).flatten()
}

fn roman_numerals(text: &str, language: Language) -> String {
    let text = title_of_numeral(text).unwrap_or_else(|| text.to_string());
    let text = match language {
        French => french_centuries(&text),
        English => text,
    };
    let headed = language.pick(
        pattern!(r"(?i)\b(chapitres?|livre|tome|partie|acte|scène|volume|section|article|annexe|titre|épisode|figure|planche|leçon|psaume|saison|phase|classe|type|chap\.|vol\.|fig\.|art\.)(\s+)((?-i:[IVXLCDM]+))\b"),
        pattern!(r"(?i)\b(chapters?|book|volume|part|act|scene|section|article|appendix|title|episode|figure|plate|lesson|psalm|season|canto|phase|stage|type|class|war|ch\.|chap\.|vol\.|fig\.|art\.)(\s+)((?-i:[IVXLCDM]+))\b"),
    );
    let text = headed.replace_all(&text, |found: &Captures| {
        // "the book I read" is about a reader, "Book I" about a volume.
        let pronoun =
            language == English && &found[3] == "I" && !found[1].starts_with(char::is_uppercase);
        match title_numeral(&found[3]) {
            Some(value) if !pronoun => format!("{}{}{value}", &found[1], &found[2]),
            _ => found[0].to_string(),
        }
    });
    let text = reigns(&text, language);
    pattern!(r"\b[IVX]{2,}\b")
        .replace_all(&text, |found: &Captures| {
            plain_numeral(&found[0]).map_or_else(|| found[0].to_string(), |value| value.to_string())
        })
        .into_owned()
}

/// "IV", "IV.", "IV. The return" and "XII — The return": a numeral that is a
/// title, or begins one.
fn title_of_numeral(text: &str) -> Option<String> {
    let found = pattern!(r"^\s*([IVXLCDM]+)\s*([.:)–—-]?)(\s.*|\s*)$").captures(text)?;
    let value = title_numeral(&found[1])?;
    let rest = found[3].trim();
    if rest.is_empty() {
        return Some(format!("{value}."));
    }
    // "V. Hugo est né ici." begins with a first name, "V. Le retour" does not:
    // a title has no mark at its end.
    let sentence = rest.ends_with(['.', '!', '?', ',', ';', ':']);
    let sure = match &found[2] {
        "" => false,
        _ => found[1].len() > 1 || !sentence,
    };
    sure.then(|| match &found[2] {
        "." | ")" => format!("{value}. {rest}"),
        _ => format!("{value}, {rest}"),
    })
}

/// "XIXe siècle", "Ier", "Ve République".
fn french_centuries(text: &str) -> String {
    let text = pattern!(r"\b([IVX]+)E SI[EÈ]CLE").replace_all(text, "${1}e SIÈCLE");
    let text = pattern!(r"\b([IVXLC]+)(ers?|res?|ères?|es?|èmes?|ièmes?)\b(\s+s\.)?").replace_all(
        &text,
        |found: &Captures| {
            let numeral = &found[1];
            let first = found[2].contains('r');
            // "Ce", "Le", "Vers" and "Les" are words.
            let value = match numeral.len() {
                1 if numeral == "I" => first.then_some(1),
                1 if first => None,
                1 => matches!(numeral, "V" | "X")
                    .then(|| roman(numeral))
                    .flatten(),
                _ => roman(numeral).filter(|_| !first),
            };
            let Some(value) = value else {
                return found[0].to_string();
            };
            let century = found.get(3).map_or("", |_| " siècle");
            format!("{}{century}", french_ordinal_with(value, &found[2]))
        },
    );
    text.into_owned()
}

/// "Louis XIV" is said "Louis quatorze", "Henry VIII" "Henry the eighth".
fn reigns(text: &str, language: Language) -> String {
    match language {
        // From two letters on, the general rule does the same.
        French => pattern!(r"\b(Charles|Henri|Louis|Philippe|François|Napoléon|Pie|Paul|Jean|Benoît|Grégoire|Léon|Georges|Édouard|Guillaume|Robert|Jacques|Alphonse|Ferdinand|Frédéric|Gustave|Christian|Hassan|Mohammed)\s+([IVX])\b")
            .replace_all(text, |found: &Captures| match &found[2] {
                "I" => format!("{} premier", &found[1]),
                numeral => format!("{} {}", &found[1], roman(numeral).unwrap_or_default()),
            })
            .into_owned(),
        English => pattern!(r"\b(Henry|Edward|George|William|Charles|James|Elizabeth|Mary|Richard|John|Louis|Philip|Frederick|Napoleon|Pius|Leo|Benedict|Gregory|Innocent|Clement|Urban|Paul|Alexander|Nicholas|Catherine|Peter|Ivan|Ferdinand|Francis|Leopold|Albert|Ptolemy|Ramses|Ramesses|Darius|Xerxes|Otto|Henri|Robert|Constantine|Justinian|Boniface|Julius|Christian|Gustav|Umberto|Alfonso|Philippe|Malcolm|Harold|Haakon)\s+([IVX]+)\b( of\b|'s\b|[,.;:!?)]|$)?")
            .replace_all(text, |found: &Captures| {
                let after = found.get(3).map(|after| after.as_str());
                // "With John I went home."
                let pronoun = &found[2] == "I" && after.is_none();
                match roman(&found[2]).filter(|_| !pronoun) {
                    Some(value) => format!(
                        "{} the {}{}",
                        &found[1],
                        english_ordinal(value),
                        after.unwrap_or_default()
                    ),
                    None => found[0].to_string(),
                }
            })
            .into_owned(),
    }
}

// Abbreviations

type Rules = Vec<(Regex, &'static str)>;

fn rules(list: &[(&str, &'static str)]) -> Rules {
    list.iter()
        .map(|(pattern, words)| (Regex::new(pattern).expect("a valid pattern"), *words))
        .collect()
}

static FRENCH_ABBREVIATIONS: LazyLock<Rules> = LazyLock::new(|| {
    rules(&[
        (r"\bM\.\s?(\p{Lu})", "Monsieur $1"),
        (r"\bM\. (et|ou|le|la|l'|de|d')", "Monsieur $1"),
        (r"\bMM\.\s?(\p{Lu}|et |les )", "Messieurs $1"),
        (r"\bMmes\b\.?", "Mesdames"),
        (r"\bMme\b\.?", "Madame"),
        (r"\bMlles\b\.?", "Mesdemoiselles"),
        (r"\bMlle\b\.?", "Mademoiselle"),
        (r"\bMgr\b\.?", "Monseigneur"),
        (r"\bDrs?\b\.?\s(\p{Lu})", "Docteur $1"),
        (r"\bPr\b\.?\s(\p{Lu})", "Professeur $1"),
        (r"\bVve\b\.?\s(\p{Lu})", "Veuve $1"),
        (r"\bSt(es?)?\b\.?([ -])(\p{Lu})", "Saint$1$2$3"),
        (r"(?i)\betc\b(?:\.\.\.|\.)?", "et cetera"),
        (r"(?i)\bp\.\s?ex\.", "par exemple"),
        (r"(?i)\bc\.?[ -]?à[ -]?d(?:ire)?\.", "c'est-à-dire"),
        (r"(?i)\bcf\b\.?", "confer"),
        (r"\b[Aa]v\.\s?J\.?\s?-?\s?C\b\.?", "avant Jésus-Christ"),
        (r"\b[Aa]pr?\.\s?J\.?\s?-?\s?C\b\.?", "après Jésus-Christ"),
        (r"\bJ\.\s?-\s?C\b\.?", "Jésus-Christ"),
        (r"\b(?:[Bb]d|[Bb]oul)\b\.?\s(\p{Lu}|d)", "boulevard $1"),
        (r"\b[Aa]v\.\s(\p{Lu}|d)", "avenue $1"),
        // The number of a law: "78-17" is no range.
        (r"\b([nN]° ?\d+|[LRD]\. ?\d+)-(\d)", "$1 tiret $2"),
        (r"\b(\d{1,2})°\)", "$1,"),
        (r"\bn°s\s?(\d)", "numéros $1"),
        (r"\bN°s?\s?(\d)", "Numéro $1"),
        (r"\bn(?:°|o\.)\s?(\d)", "numéro $1"),
        (r"\bn°", "numéro"),
        (r"\bN°", "Numéro"),
        (r"\bpp\.\s?(\d)", "pages $1"),
        (r"\bp\.\s?(\d)", "page $1"),
        (r"\b[Vv]ol\.\s?(\d)", "volume $1"),
        (r"\b[Cc]h(?:ap)?\.\s?(\d)", "chapitre $1"),
        (r"\bal\.\s?(\d)", "alinéa $1"),
        (r"\b[Aa]rt\.\s?(\d)", "article $1"),
        (r"\b[Ff]ig\.\s?(\d)", "figure $1"),
        (r"\bt\.\s?(\d)", "tome $1"),
        (r"\b[Ee]nv\.\s(\d)", "environ $1"),
        (r"\b[Tt]él\.", "téléphone"),
        (r"\béd\.", "édition"),
        (r"\b[Ee]x\.\s?:", "exemple :"),
        (r"\bN\.?B\b\.?\s?:", "nota bene :"),
        (r"\bP\.?-?S\b\.?\s?:", "post-scriptum :"),
        (r"(?i)\bs\.?v\.?p\b\.?", "s'il vous plaît"),
        (r"\b(?:RDV|rdv)\b", "rendez-vous"),
        (r"\bqqch\b\.?", "quelque chose"),
        (r"\bqqn\b\.?", "quelqu'un"),
        (r"(\d) ?(?:Mds?|MM) ?€", "$1 milliards €"),
    ])
});

static ENGLISH_ABBREVIATIONS: LazyLock<Rules> = LazyLock::new(|| {
    rules(&[
        (r"\bMr\b\.?", "Mister"),
        (r"\bMrs\b\.?", "Missus"),
        (r"\bDr\b\.?\s(\p{Lu})", "Doctor $1"),
        (r"\bProf\b\.?\s(\p{Lu})", "Professor $1"),
        (r"\bSt\b\.?\s(\p{Lu})", "Saint $1"),
        (r"(\p{Lu}\p{Ll}+|\d(?:st|nd|rd|th)) St\b\.?", "$1 Street"),
        (r"(\p{Lu}\p{Ll}+|\d(?:st|nd|rd|th)) Ave\b\.?", "$1 Avenue"),
        (
            r"(\p{Lu}\p{Ll}+|\d(?:st|nd|rd|th)) Blvd\b\.?",
            "$1 Boulevard",
        ),
        (r"(\p{Lu}\p{Ll}+|\d(?:st|nd|rd|th)) Rd\b\.?", "$1 Road"),
        (r#"\b(\d)'\s?(\d{1,2})""#, "$1 feet $2"),
        (r"\bMt\b\.?\s(\p{Lu})", "Mount $1"),
        (r"\bFt\.\s(\p{Lu})", "Fort $1"),
        (r"\bJr\b\.?", "Junior"),
        (r"\bSr\b\.?", "Senior"),
        (r"\bGen\.\s(\p{Lu})", "General $1"),
        (r"\bCol\.\s(\p{Lu})", "Colonel $1"),
        (r"\bMaj\.\s(\p{Lu})", "Major $1"),
        (r"\bCapt\.\s(\p{Lu})", "Captain $1"),
        (r"\bLt\b\.?\s(\p{Lu})", "Lieutenant $1"),
        (r"\bSgt\b\.?\s(\p{Lu})", "Sergeant $1"),
        (r"\bCpl\b\.?\s(\p{Lu})", "Corporal $1"),
        (r"\bRev\.\s(\p{Lu})", "Reverend $1"),
        (r"\bHon\.\s(\p{Lu})", "Honorable $1"),
        (r"\bGov\.\s(\p{Lu})", "Governor $1"),
        (r"\bSen\.\s(\p{Lu})", "Senator $1"),
        (r"\bRep\.\s(\p{Lu})", "Representative $1"),
        (r"\bInc\b\.?", "Incorporated"),
        (r"\bLtd\b\.?", "Limited"),
        (r"\bCorp\b\.?", "Corporation"),
        (r"(\pL)\sCo\.", "$1 Company"),
        (r"(?i)\betc\b(?:\.\.\.|\.)?", "et cetera"),
        (r"\bvs?\.\s", "versus "),
        (r"\bvs\b", "versus"),
        (r"(?i)\be\.\s?g\.,?", "for example,"),
        (r"(?i)\bi\.\s?e\.,?", "that is,"),
        (r"(?i)\ba\.k\.a\.", "also known as"),
        (r"\bcf\.", "compare"),
        (r"\b(?:Nos\.|n°s)\s?(\d)", "numbers $1"),
        (r"\b(?:[Nn]o\.|[Nn]°)\s?(\d)", "number $1"),
        (r"\bn°", "number"),
        (r"\bpp\.\s?(\d)", "pages $1"),
        (r"\bp\.\s?(\d)", "page $1"),
        (r"\b[Vv]ol\.\s?(\d)", "volume $1"),
        (r"\b[Cc]h(?:ap)?\.\s?(\d)", "chapter $1"),
        (r"\b[Ff]igs?\.\s?(\d)", "figure $1"),
        (r"\b[Ss]ec\.\s?(\d)", "section $1"),
        (r"\b[Aa]rt\.\s?(\d)", "article $1"),
        (r"\b[Aa]pprox\.", "approximately"),
        (r"\b[Dd]ept\.", "department"),
        (r"\b[Ee]st\.\s(\d)", "established $1"),
        (r"\bca?\.\s(\d)", "circa $1"),
        (r"\bw/\s?(\pL)", "with $1"),
    ])
});

fn abbreviations(text: &str, language: Language) -> String {
    let rules = language.pick(&*FRENCH_ABBREVIATIONS, &*ENGLISH_ABBREVIATIONS);
    let mut text = text.to_string();
    for (pattern, words) in rules {
        if pattern.is_match(&text) {
            text = pattern.replace_all(&text, *words).into_owned();
        }
    }
    if language == French {
        // "S.N.C.F.", "J.R.R. Tolkien". English keeps "U.S." and "a.m.": its
        // model met them written so.
        text = pattern!(r"\b(?:\p{Lu}\.){2,}")
            .replace_all(&text, |found: &Captures| found[0].replace('.', ""))
            .into_owned();
    }
    text
}

// Numbers as they are written

/// The figures of an English number are said one by one, the pairs of a
/// French one each as a number.
fn phone_numbers(text: &str, language: Language) -> String {
    if language == French {
        let pairs = pattern!(r"\b0\d(?:[.-]\d{2}){4}\b");
        return pairs
            .replace_all(text, |found: &Captures| found[0].replace(['.', '-'], ", "))
            .into_owned();
    }
    let phone = pattern!(
        r"(?:\+?\b(1)[-. ])?(?:\((\d{3})\) ?|\b(\d{3})[-. ])(\d{3})[-. ](\d{4})\b|\b(\d{3})-(\d{4})\b"
    );
    phone
        .replace_all(text, |found: &Captures| {
            let groups = (1..=7).filter_map(|at| found.get(at));
            let groups: Vec<_> = groups.map(|group| spaced(group.as_str())).collect();
            groups.join(", ")
        })
        .into_owned()
}

/// Joins the groups of a long number: "1 234 567", "1,234,567", "1.234.567".
fn grouped_digits(text: &str, language: Language) -> String {
    // Spaces that cannot break only stand inside a number.
    let text = join(text, pattern!(r"\b\d{1,3}(?:\u{a0}\d{3})+\b"));
    let text = text.replace('\u{a0}', " ");
    match language {
        French => {
            let text = join(&text, pattern!(r"\b\d{1,3}(?: \d{3})+\b"));
            let text = join(&text, pattern!(r"\b\d{1,3}(?:\.\d{3})+\b"));
            join(&text, pattern!(r"\b\d{1,3}(?:,\d{3}){2,}\b"))
        }
        English => join(&text, pattern!(r"\b\d{1,3}(?:,\d{3})+\b")),
    }
}

fn join(text: &str, pattern: &Regex) -> String {
    pattern
        .replace_all(text, |found: &Captures| {
            found[0].replace(|c: char| !c.is_ascii_digit(), "")
        })
        .into_owned()
}

/// "555" as "5 5 5", to be read one figure at a time.
fn spaced(digits: &str) -> String {
    let digits: Vec<_> = digits.chars().map(String::from).collect();
    digits.join(" ")
}

const FRENCH_MONTHS: [&str; 12] = [
    "janvier",
    "février",
    "mars",
    "avril",
    "mai",
    "juin",
    "juillet",
    "août",
    "septembre",
    "octobre",
    "novembre",
    "décembre",
];
const ENGLISH_MONTHS: [&str; 12] = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];

fn dates(text: &str, language: Language) -> String {
    let iso = pattern!(r"\b(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b");
    let text = iso.replace_all(text, |found: &Captures| {
        date(number(&found[3]), number(&found[2]), &found[1], language)
    });
    let figures = pattern!(r"\b(\d{1,2})([/.-])(\d{1,2})([/.-])(\d{4}|\d{2})\b");
    let text = figures.replace_all(&text, |found: &Captures| {
        let (first, second) = (number(&found[1]), number(&found[3]));
        // "1.2.10" is a version, "01/02/10" a date.
        let written_as_a_date = found[2] == found[4] && (&found[2] == "/" || found[5].len() == 4);
        // Without a doubt it is the day first, but in America.
        let (day, month) = match language {
            English if second <= 12 && first > 12 => (first, second),
            English => (second, first),
            French => (first, second),
        };
        if written_as_a_date && (1..=31).contains(&day) && (1..=12).contains(&month) {
            date(day, month, &found[5], language)
        } else {
            found[0].to_string()
        }
    });
    let month_and_year = pattern!(r"\b(0?[1-9]|1[0-2])/((?:19|20)\d{2})\b");
    let text = month_and_year.replace_all(&text, |found: &Captures| {
        let months = language.pick(FRENCH_MONTHS, ENGLISH_MONTHS);
        format!("{} {}", months[number(&found[1]) as usize - 1], &found[2])
    });
    match language {
        French => french_days(&text),
        English => english_days(&text),
    }
}

fn number(digits: &str) -> u64 {
    digits.parse().unwrap_or(u64::MAX)
}

fn date(day: u64, month: u64, year: &str, language: Language) -> String {
    let month = month as usize - 1;
    let year = match year.len() {
        4 => year.to_string(),
        _ if number(year) < 50 => format!("20{year}"),
        _ => format!("19{year}"),
    };
    match language {
        French if day == 1 => format!("premier {} {year}", FRENCH_MONTHS[month]),
        French => format!("{day} {} {year}", FRENCH_MONTHS[month]),
        English => format!("{} {}, {year}", ENGLISH_MONTHS[month], english_ordinal(day)),
    }
}

fn french_days(text: &str) -> String {
    let short = pattern!(r"\b(\d{1,2}(?:er)?) (janv|févr|avr|juil|sept|oct|nov|déc)\.");
    let text = short.replace_all(text, |found: &Captures| {
        let month = FRENCH_MONTHS
            .iter()
            .find(|month| month.starts_with(&found[2]))
            .unwrap_or(&"");
        format!("{} {month}", &found[1])
    });
    pattern!(r"\b(?:0?1(?:er)?|0([2-9])) (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\b")
        .replace_all(&text, |found: &Captures| {
            let day = found.get(1).map_or("premier", |day| day.as_str());
            format!("{day} {}", &found[2])
        })
        .into_owned()
}

fn english_days(text: &str) -> String {
    let short =
        pattern!(r"\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\b\.?( \d{1,2}\b| \d{4}\b)");
    let text = short.replace_all(text, |found: &Captures| {
        let month = ENGLISH_MONTHS
            .iter()
            .find(|month| month.starts_with(&found[1]))
            .unwrap_or(&"");
        format!("{month}{}", &found[2])
    });
    let day_first = pattern!(
        r"\b(?:([Tt])he )?(\d{1,2})(?:st|nd|rd|th)?(?: of)? (January|February|March|April|May|June|July|August|September|October|November|December)\b"
    );
    let text = day_first.replace_all(&text, |found: &Captures| match number(&found[2]) {
        day @ 1..=31 => {
            let the = found.get(1).map_or("t", |the| the.as_str());
            format!("{the}he {} of {}", english_ordinal(day), &found[3])
        }
        _ => found[0].to_string(),
    });
    let month_first = pattern!(
        r"\b(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2})(?:st|nd|rd|th)?\b(:|,\d{3})?"
    );
    month_first
        .replace_all(&text, |found: &Captures| match number(&found[2]) {
            // "March 10:30", "March 10,000".
            day @ 1..=31 if found.get(3).is_none() => {
                format!("{} {}", &found[1], english_ordinal(day))
            }
            _ => found[0].to_string(),
        })
        .into_owned()
}

fn times(text: &str, language: Language) -> String {
    match language {
        French => french_times(text),
        English => english_times(text),
    }
}

fn french_times(text: &str) -> String {
    let time = |hours: &str, minutes: &str, seconds: Option<&str>| {
        let hours = number(hours);
        let mut said = format!("{hours} heure{}", if hours > 1 { "s" } else { "" });
        // Feminine, as the word it stands for: "vingt et une heures une".
        let minutes = match number(minutes) {
            0 => String::new(),
            1 => " une".into(),
            minutes => format!(" {minutes}"),
        };
        said.push_str(&minutes);
        if let Some(seconds) = seconds.map(number).filter(|&seconds| seconds > 0) {
            said.push_str(&format!(" et {seconds} secondes"));
        }
        said
    };
    let with_an_h = pattern!(r"\b([01]?\d|2[0-4]) ?[hH] ?([0-5]\d)(?: ?(?:min|mn))?\b");
    let text = with_an_h.replace_all(text, |found: &Captures| time(&found[1], &found[2], None));
    let hours = pattern!(r"\b(\d{1,3}) ?[hH]\b");
    let text = hours.replace_all(&text, |found: &Captures| time(&found[1], "0", None));
    // One figure before the colon is a verse as often as an hour: "Jean 3:16".
    let with_a_colon = pattern!(r"\b([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?\b");
    with_a_colon
        .replace_all(&text, |found: &Captures| {
            time(&found[1], &found[2], found.get(3).map(|m| m.as_str()))
        })
        .into_owned()
}

fn english_times(text: &str) -> String {
    let half = |found: &Captures, at: usize| {
        found.get(at).map(|half| match half.as_str() {
            "a" | "A" => " a.m.",
            _ => " p.m.",
        })
    };
    let clock = pattern!(
        r"\b([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?(?: ?([aApP])(?:\. ?[mM]\.|[mM]\b\.?))?"
    );
    let text = clock.replace_all(text, |found: &Captures| {
        let hour = number(&found[1]);
        let half = half(found, 4);
        let minutes = match (number(&found[2]), half) {
            (0, Some(_)) => String::new(),
            (0, None) if hour > 12 => " hundred".into(),
            (0, None) => " o'clock".into(),
            (minutes @ 1..=9, _) => format!(" oh {minutes}"),
            (minutes, _) => format!(" {minutes}"),
        };
        let seconds = match found.get(3).map(|seconds| number(seconds.as_str())) {
            Some(seconds) if seconds > 0 => format!(" and {seconds} seconds"),
            _ => String::new(),
        };
        format!("{hour}{minutes}{seconds}{}", half.unwrap_or_default())
    });
    let hours = pattern!(r"\b(\d{1,2}) ?([aApP])(?:\. ?[mM]\.|[mM]\b\.?)");
    hours
        .replace_all(&text, |found: &Captures| {
            format!("{}{}", &found[1], half(found, 2).unwrap_or_default())
        })
        .into_owned()
}

/// A currency: its sign, one, many, and its hundredth part.
struct Currency {
    signs: &'static [&'static str],
    one: &'static str,
    many: &'static str,
    cent: &'static str,
    cents: &'static str,
}

const FRENCH_CURRENCIES: [Currency; 5] = [
    Currency {
        signs: &["€", "EUR"],
        one: "euro",
        many: "euros",
        cent: "centime",
        cents: "centimes",
    },
    Currency {
        signs: &["$", "USD"],
        one: "dollar",
        many: "dollars",
        cent: "cent",
        cents: "cents",
    },
    Currency {
        signs: &["£", "GBP"],
        one: "livre",
        many: "livres",
        cent: "penny",
        cents: "pence",
    },
    Currency {
        signs: &["¥", "JPY"],
        one: "yen",
        many: "yens",
        cent: "sen",
        cents: "sens",
    },
    Currency {
        signs: &["CHF"],
        one: "franc suisse",
        many: "francs suisses",
        cent: "centime",
        cents: "centimes",
    },
];

const ENGLISH_CURRENCIES: [Currency; 5] = [
    Currency {
        signs: &["$", "USD"],
        one: "dollar",
        many: "dollars",
        cent: "cent",
        cents: "cents",
    },
    Currency {
        signs: &["€", "EUR"],
        one: "euro",
        many: "euros",
        cent: "cent",
        cents: "cents",
    },
    Currency {
        signs: &["£", "GBP"],
        one: "pound",
        many: "pounds",
        cent: "penny",
        cents: "pence",
    },
    Currency {
        signs: &["¥", "JPY"],
        one: "yen",
        many: "yen",
        cent: "sen",
        cents: "sen",
    },
    Currency {
        signs: &["CHF"],
        one: "Swiss franc",
        many: "Swiss francs",
        cent: "centime",
        cents: "centimes",
    },
];

fn money(text: &str, language: Language) -> String {
    let currencies = language.pick(&FRENCH_CURRENCIES, &ENGLISH_CURRENCIES);
    let currency = |sign: &str| {
        currencies
            .iter()
            .find(|currency| currency.signs.contains(&sign))
            .unwrap_or(&currencies[0])
    };
    let text = pattern!(r"\b(?:US|CA|AU|NZ|HK)\$").replace_all(text, "$$");
    let before = pattern!(
        r"(?i)([€$£¥]) ?(\d+(?:[.,]\d+)?)(?: ?(k|m|bn|b|millions?|milliards?|billions?|trillions?)\b)?"
    );
    let text = before.replace_all(&text, |found: &Captures| {
        let scale = found.get(3).map_or("", |scale| scale.as_str());
        amount(&found[2], scale, currency(&found[1]), language)
    });
    let after = pattern!(
        r"\b(\d+(?:[.,]\d+)?)(?: ?(k|K|M|Mds?|bn|millions?|milliards?|billions?))?(?: d'| de)? ?(€|\$|£|¥|(?:EUR|USD|GBP|JPY|CHF)\b)"
    );
    let text = after.replace_all(&text, |found: &Captures| {
        let scale = found.get(2).map_or("", |scale| scale.as_str());
        amount(&found[1], scale, currency(&found[3]), language)
    });
    let text = pattern!(r"(\d) ?¢").replace_all(&text, "$1 cents");
    // A sign on its own, as in "prix en €".
    pattern!(r"[€$£¥]")
        .replace_all(&text, |found: &Captures| {
            format!(" {} ", currency(&found[0]).many)
        })
        .into_owned()
}

fn amount(figures: &str, scale: &str, currency: &Currency, language: Language) -> String {
    let (whole, decimals) = figures.split_once(['.', ',']).unwrap_or((figures, ""));
    let one = |count: u64| match language {
        French => count < 2,
        English => count == 1,
    };
    let scale = match (scale.to_lowercase().as_str(), language) {
        ("", _) => "",
        ("k", _) => {
            let thousands: String = format!("{decimals:0<3}").chars().take(3).collect();
            let whole = format!("{whole}{thousands}");
            return format!("{} {}", number(&whole), currency.many);
        }
        ("m" | "million" | "millions", English) => "million",
        ("trillion" | "trillions", English) => "trillion",
        (_, English) => "billion",
        ("m" | "million" | "millions", French) if one(number(whole)) => "million",
        ("m" | "million" | "millions", French) => "millions",
        ("trillion" | "trillions", French) => "trillions",
        (_, French) if one(number(whole)) => "milliard",
        (_, French) => "milliards",
    };
    if !scale.is_empty() {
        let of = match language {
            French if currency.many.starts_with('e') => "d'",
            French => "de ",
            English => "",
        };
        return format!("{figures} {scale} {of}{}", currency.many);
    }
    let unit = |count: u64| {
        if one(count) {
            currency.one
        } else {
            currency.many
        }
    };
    if decimals.len() != 2 {
        let unit = if decimals.is_empty() || language == French {
            unit(number(whole))
        } else {
            currency.many
        };
        return format!("{figures} {unit}");
    }
    let cents = number(decimals);
    let hundredths = if cents == 1 {
        currency.cent
    } else {
        currency.cents
    };
    match (number(whole), cents, language) {
        (whole, 0, _) => format!("{whole} {}", unit(whole)),
        (0, _, _) => format!("{cents} {hundredths}"),
        (whole, _, French) => format!("{whole} {} {cents}", unit(whole)),
        (whole, _, English) => format!("{whole} {} and {cents} {hundredths}", unit(whole)),
    }
}

/// Signs of units after a number: the sign, one, many.
const FRENCH_UNITS: &[(&str, &str, &str)] = &[
    ("km/h", "kilomètre heure", "kilomètres heure"),
    ("m/s", "mètre par seconde", "mètres par seconde"),
    ("mph", "mile à l'heure", "miles à l'heure"),
    ("km", "kilomètre", "kilomètres"),
    ("hm", "hectomètre", "hectomètres"),
    ("m", "mètre", "mètres"),
    ("dm", "décimètre", "décimètres"),
    ("cm", "centimètre", "centimètres"),
    ("mm", "millimètre", "millimètres"),
    ("µm", "micromètre", "micromètres"),
    ("nm", "nanomètre", "nanomètres"),
    ("km²", "kilomètre carré", "kilomètres carrés"),
    ("m²", "mètre carré", "mètres carrés"),
    ("cm²", "centimètre carré", "centimètres carrés"),
    ("mm²", "millimètre carré", "millimètres carrés"),
    ("km³", "kilomètre cube", "kilomètres cubes"),
    ("m³", "mètre cube", "mètres cubes"),
    ("cm³", "centimètre cube", "centimètres cubes"),
    ("ha", "hectare", "hectares"),
    ("kg", "kilo", "kilos"),
    ("g", "gramme", "grammes"),
    ("mg", "milligramme", "milligrammes"),
    ("µg", "microgramme", "microgrammes"),
    ("t", "tonne", "tonnes"),
    ("l", "litre", "litres"),
    ("dl", "décilitre", "décilitres"),
    ("cl", "centilitre", "centilitres"),
    ("ml", "millilitre", "millilitres"),
    ("hl", "hectolitre", "hectolitres"),
    ("°c", "degré Celsius", "degrés Celsius"),
    ("°f", "degré Fahrenheit", "degrés Fahrenheit"),
    ("°", "degré", "degrés"),
    ("j", "jour", "jours"),
    ("min", "minute", "minutes"),
    ("mn", "minute", "minutes"),
    ("s", "seconde", "secondes"),
    ("ms", "milliseconde", "millisecondes"),
    ("W", "watt", "watts"),
    ("kW", "kilowatt", "kilowatts"),
    ("MW", "mégawatt", "mégawatts"),
    ("GW", "gigawatt", "gigawatts"),
    ("TW", "térawatt", "térawatts"),
    ("Wh", "wattheure", "wattheures"),
    ("kWh", "kilowattheure", "kilowattheures"),
    ("MWh", "mégawattheure", "mégawattheures"),
    ("GWh", "gigawattheure", "gigawattheures"),
    ("TWh", "térawattheure", "térawattheures"),
    ("V", "volt", "volts"),
    ("Hz", "hertz", "hertz"),
    ("kHz", "kilohertz", "kilohertz"),
    ("MHz", "mégahertz", "mégahertz"),
    ("GHz", "gigahertz", "gigahertz"),
    ("dB", "décibel", "décibels"),
    ("ko", "kilooctet", "kilooctets"),
    ("mo", "mégaoctet", "mégaoctets"),
    ("go", "gigaoctet", "gigaoctets"),
    ("to", "téraoctet", "téraoctets"),
    ("kb", "kilooctet", "kilooctets"),
    ("MB", "mégaoctet", "mégaoctets"),
    ("GB", "gigaoctet", "gigaoctets"),
    ("TB", "téraoctet", "téraoctets"),
    ("cal", "calorie", "calories"),
    ("kcal", "kilocalorie", "kilocalories"),
    ("hPa", "hectopascal", "hectopascals"),
    ("px", "pixel", "pixels"),
    ("ch", "cheval", "chevaux"),
    ("F", "franc", "francs"),
];

const ENGLISH_UNITS: &[(&str, &str, &str)] = &[
    ("km/h", "kilometer per hour", "kilometers per hour"),
    ("kph", "kilometer per hour", "kilometers per hour"),
    ("mph", "mile per hour", "miles per hour"),
    ("m/s", "meter per second", "meters per second"),
    ("km", "kilometer", "kilometers"),
    ("m", "meter", "meters"),
    ("cm", "centimeter", "centimeters"),
    ("mm", "millimeter", "millimeters"),
    ("µm", "micrometer", "micrometers"),
    ("nm", "nanometer", "nanometers"),
    ("km²", "square kilometer", "square kilometers"),
    ("m²", "square meter", "square meters"),
    ("cm²", "square centimeter", "square centimeters"),
    ("mm²", "square millimeter", "square millimeters"),
    ("km³", "cubic kilometer", "cubic kilometers"),
    ("m³", "cubic meter", "cubic meters"),
    ("cm³", "cubic centimeter", "cubic centimeters"),
    ("ha", "hectare", "hectares"),
    ("mi", "mile", "miles"),
    ("ft", "foot", "feet"),
    ("yd", "yard", "yards"),
    ("yds", "yard", "yards"),
    ("kg", "kilogram", "kilograms"),
    ("g", "gram", "grams"),
    ("mg", "milligram", "milligrams"),
    ("µg", "microgram", "micrograms"),
    ("lb", "pound", "pounds"),
    ("lbs", "pound", "pounds"),
    ("oz", "ounce", "ounces"),
    ("l", "liter", "liters"),
    ("cl", "centiliter", "centiliters"),
    ("ml", "milliliter", "milliliters"),
    ("gal", "gallon", "gallons"),
    ("°c", "degree Celsius", "degrees Celsius"),
    ("°f", "degree Fahrenheit", "degrees Fahrenheit"),
    ("°", "degree", "degrees"),
    ("h", "hour", "hours"),
    ("hr", "hour", "hours"),
    ("hrs", "hour", "hours"),
    ("min", "minute", "minutes"),
    ("mins", "minute", "minutes"),
    ("s", "second", "seconds"),
    ("sec", "second", "seconds"),
    ("ms", "millisecond", "milliseconds"),
    ("W", "watt", "watts"),
    ("kW", "kilowatt", "kilowatts"),
    ("MW", "megawatt", "megawatts"),
    ("GW", "gigawatt", "gigawatts"),
    ("TW", "terawatt", "terawatts"),
    ("Wh", "watt hour", "watt hours"),
    ("kWh", "kilowatt hour", "kilowatt hours"),
    ("MWh", "megawatt hour", "megawatt hours"),
    ("GWh", "gigawatt hour", "gigawatt hours"),
    ("TWh", "terawatt hour", "terawatt hours"),
    ("V", "volt", "volts"),
    ("Hz", "hertz", "hertz"),
    ("kHz", "kilohertz", "kilohertz"),
    ("MHz", "megahertz", "megahertz"),
    ("GHz", "gigahertz", "gigahertz"),
    ("dB", "decibel", "decibels"),
    ("KB", "kilobyte", "kilobytes"),
    ("MB", "megabyte", "megabytes"),
    ("GB", "gigabyte", "gigabytes"),
    ("TB", "terabyte", "terabytes"),
    ("cal", "calorie", "calories"),
    ("kcal", "kilocalorie", "kilocalories"),
    ("hPa", "hectopascal", "hectopascals"),
    ("px", "pixel", "pixels"),
];

type Units = HashMap<&'static str, (&'static str, &'static str)>;

static UNITS: LazyLock<HashMap<Language, Units>> = LazyLock::new(|| {
    let table = |units: &'static [(&'static str, &'static str, &'static str)]| {
        units
            .iter()
            .map(|(sign, one, many)| (*sign, (*one, *many)))
            .collect()
    };
    HashMap::from([
        (French, table(FRENCH_UNITS)),
        (English, table(ENGLISH_UNITS)),
    ])
});

fn units(text: &str, language: Language) -> String {
    let table = &UNITS[&language];
    let text = pattern!(r"(\d) ?%").replace_all(text, language.pick("$1 pour cent", "$1 percent"));
    let text =
        pattern!(r"(\d) ?‰").replace_all(&text, language.pick("$1 pour mille", "$1 per thousand"));
    let text = pattern!(r"\b(\d+(?:[.,]\d+)?) ?([\pLμ°]+(?:/[hs]\b)?[²³23]?)").replace_all(
        &text,
        |found: &Captures| {
            // The two letters that look like a micron.
            let sign = found[2].replace('μ', "µ");
            let sign = match sign.strip_suffix(['2', '3']) {
                Some(sign_of) => {
                    format!("{sign_of}{}", if sign.ends_with('2') { "²" } else { "³" })
                }
                None => sign,
            };
            // "5 L", "20 °C" and "3 Go" as well as "5 l", "20 °c" and "3 go".
            let known = table.get(sign.as_str()).or_else(|| {
                let small = sign.to_lowercase();
                let alike = matches!(
                    small.as_str(),
                    "l" | "ml" | "cl" | "dl" | "hl" | "°c" | "°f" | "kg"
                ) || (language == French
                    && matches!(small.as_str(), "ko" | "mo" | "go" | "to" | "kb"));
                alike.then(|| table.get(small.as_str())).flatten()
            });
            let Some((one, many)) = known else {
                return found[0].to_string();
            };
            let whole = number(found[1].split(['.', ',']).next().unwrap_or_default());
            let alone = match language {
                French => whole < 2,
                English => &found[1] == "1",
            };
            format!("{} {}", &found[1], if alone { one } else { many })
        },
    );
    // "80 euros/mois": the price of a month.
    pattern!(r"(\pL|\d) ?/ ?(h|heure|jour|j|semaine|mois|an|année|personne|kg|l|L|litre|liter|hour|hr|day|week|month|year|person)\b")
        .replace_all(&text, |found: &Captures| {
            let each = match &found[2] {
                "h" | "hr" => language.pick("heure", "hour"),
                "j" => "jour",
                "kg" => language.pick("kilo", "kilogram"),
                "l" | "L" => language.pick("litre", "liter"),
                each => each,
            };
            format!("{} {} {each}", &found[1], language.pick("par", "per"))
        })
        .into_owned()
}

fn ordinals(text: &str, language: Language) -> String {
    match language {
        French => pattern!(r"\b(\d{1,12})(ers?|res?|ères?|èmes?|ièmes?|emes?|nde?s?|de?|es?)\b")
            .replace_all(text, |found: &Captures| {
                french_ordinal_with(number(&found[1]), &found[2])
            })
            .into_owned(),
        English => pattern!(r"(?i)\b(\d{1,12})(?:st|nd|rd|th)\b")
            .replace_all(text, |found: &Captures| english_ordinal(number(&found[1])))
            .into_owned(),
    }
}

fn fractions(text: &str, language: Language) -> String {
    let nine_eleven = pattern!(r"\b9/11\b");
    let text = match language {
        French => text.into(),
        English => nine_eleven.replace_all(text, "9 11"),
    };
    pattern!(r"(\b\d+ )?\b(\d+)/(\d+)\b")
        .replace_all(&text, |found: &Captures| {
            let whole = found.get(1).map(|whole| whole.as_str());
            let (above, below) = (number(&found[2]), number(&found[3]));
            let fraction = match language {
                French => french_fraction(above, below, whole.is_some()),
                English => english_fraction(above, below, whole.is_some()),
            };
            match (fraction, whole) {
                (Some(fraction), Some(whole)) => {
                    format!("{whole}{} {fraction}", language.pick("et", "and"))
                }
                (Some(fraction), None) => fraction,
                (None, _) => {
                    let joined = if found[2].len() == 4 && found[3].len() == 4 {
                        language.pick("à", "to")
                    } else if above > below {
                        ""
                    } else {
                        language.pick("sur", "out of")
                    };
                    format!(
                        "{}{} {joined} {}",
                        whole.unwrap_or_default(),
                        &found[2],
                        &found[3]
                    )
                }
            }
        })
        .into_owned()
}

fn french_fraction(above: u64, below: u64, after_a_number: bool) -> Option<String> {
    Some(match (above, below) {
        (1, 2) if after_a_number => "demi".into(),
        (1, 2) => "un demi".into(),
        (1, 3) => "un tiers".into(),
        (2, 3) => "deux tiers".into(),
        (1, 4) => "un quart".into(),
        (3, 4) => "trois quarts".into(),
        (1, 5..=9) => format!("un {}", french_ordinal(below)),
        (2..=8, 5..=9) if above < below => format!("{above} {}s", french_ordinal(below)),
        _ => return None,
    })
}

fn english_fraction(above: u64, below: u64, after_a_number: bool) -> Option<String> {
    Some(match (above, below) {
        (1, 2) if after_a_number => "a half".into(),
        (1, 2) => "one half".into(),
        (1, 4) if after_a_number => "a quarter".into(),
        (1, 4) => "one quarter".into(),
        (3, 4) => "three quarters".into(),
        (1, 3 | 5..=9) => format!("one {}", english_ordinal(below)),
        (2..=8, 3 | 5..=9) if above < below => format!("{above} {}s", english_ordinal(below)),
        _ => return None,
    })
}

/// Signs that have a meaning only next to a number.
fn between_numbers(text: &str, language: Language) -> String {
    // The number of an item in a list.
    let text = pattern!(r"^\s*\(?(\d{1,3})\)\s").replace(text, "$1. ");
    let text = pattern!(r"(\d) ?\^ ?(\d)").replace_all(
        &text,
        language.pick("$1 puissance $2", "$1 to the power of $2"),
    );
    let text =
        pattern!(r"(\d) ?· ?(\d)").replace_all(&text, language.pick("$1 fois $2", "$1 times $2"));
    // "5 pounds–10 pounds": the sign of the money came between.
    let text = pattern!(r"(\pL)–(\d)").replace_all(&text, language.pick("$1 à $2", "$1 to $2"));
    let versions = pattern!(r"\b\d+(?:\.\d+){2,}\b");
    let text = versions.replace_all(&text, |found: &Captures| {
        found[0].replace('.', language.pick(" point ", " point "))
    });
    let codes = pattern!(r"\b\d+(?:-\d+){2,}\b");
    let text = codes.replace_all(&text, |found: &Captures| found[0].replace('-', ", "));
    let text = if text.contains('=') {
        pattern!(r"(\d) ?[-–−] ?(\d)")
            .replace_all(&text, language.pick("$1 moins $2", "$1 minus $2"))
    } else {
        pattern!(r"(\d) ?[-–—] ?(\d)").replace_all(&text, language.pick("$1 à $2", "$1 to $2"))
    };
    let text = pattern!(r"(^|[\s(\[:=/])[-–−](\d)")
        .replace_all(&text, language.pick("${1}moins $2", "${1}minus $2"));
    let text = pattern!(r"(\d) ?[x×] ?(\d)")
        .replace_all(&text, language.pick("$1 fois $2", "$1 times $2"));
    let text = pattern!(r"(\d) ?[x×]\b").replace_all(&text, language.pick("$1 fois", "$1 times"));
    let text = pattern!(r"(\d)M\b").replace_all(&text, language.pick("$1 millions", "$1 million"));
    let text = pattern!(r"#(\d)").replace_all(&text, language.pick("numéro $1", "number $1"));
    let text = pattern!(r"(\d) ?< ?(\d)")
        .replace_all(&text, language.pick("$1 inférieur à $2", "$1 less than $2"));
    pattern!(r"(\d) ?> ?(\d)")
        .replace_all(
            &text,
            language.pick("$1 supérieur à $2", "$1 greater than $2"),
        )
        .into_owned()
}

/// Every number that is left, in words.
fn numbers(text: &str, language: Language) -> String {
    // "COVID-19". English keeps the hyphen of "5-year-old".
    let text = pattern!(r"(\pL)-(\d)").replace_all(text, "$1 $2");
    let mut said = String::with_capacity(text.len());
    let mut done = 0;
    for found in pattern!(r"\d+(?:[.,]\d+)?").find_iter(&text) {
        said.push_str(&text[done..found.start()]);
        if said.ends_with(char::is_alphabetic) {
            said.push(' ');
        }
        let after = &text[found.end()..];
        match language {
            French => said.push_str(&french_number(found.as_str(), after)),
            English => said.push_str(&english_number(found.as_str())),
        }
        if after.starts_with(char::is_alphabetic) {
            said.push(' ');
        }
        done = found.end();
    }
    said.push_str(&text[done..]);
    said
}

/// Feminine nouns often counted: "une page", "vingt et une pages".
const FEMININE: &str = "heure heures minute minutes seconde secondes page pages fois personne personnes semaine semaines année années journée journées nuit nuits livre livres tonne tonnes calorie calories partie parties chose choses femme femmes fille filles pièce pièces place places voix ligne lignes phrase phrases question questions raison raisons étape étapes millisecondes milliseconde";

fn french_number(figures: &str, after: &str) -> String {
    let (whole, decimals) = figures.split_once(['.', ',']).unwrap_or((figures, ""));
    let mut said = in_words(whole, French);
    if decimals.is_empty() {
        let next: String = after
            .trim_start()
            .chars()
            .take_while(|c| c.is_alphabetic())
            .collect();
        let feminine = FEMININE.split(' ').any(|noun| noun == next);
        if feminine && (said == "un" || said.ends_with(" un") || said.ends_with("-un")) {
            said.push('e');
        }
        return said;
    }
    said.push_str(if figures.contains(',') {
        " virgule "
    } else {
        " point "
    });
    said.push_str(&match decimals.len() {
        1..=3 => in_words(decimals, French),
        _ => one_by_one(decimals, French),
    });
    said
}

fn english_number(figures: &str) -> String {
    match figures.split_once(['.', ',']) {
        Some((whole, decimals)) if figures.contains('.') => {
            let decimals = one_by_one(decimals, English);
            format!("{} point {decimals}", in_words(whole, English))
        }
        // Two numbers of a list, written without a space.
        Some((first, second)) => {
            format!(
                "{}, {}",
                in_words(first, English),
                in_words(second, English)
            )
        }
        None => in_words(figures, English),
    }
}

/// The largest number said in one breath; a longer one is an identifier.
const LONGEST: usize = 15;

/// The words of a whole number. Its first zeros are said too, as in "007".
fn in_words(digits: &str, language: Language) -> String {
    let zero = language.pick("zéro", "zero");
    let rest = digits.trim_start_matches('0');
    let zeros = digits.len() - rest.len();
    if digits.len() > LONGEST {
        return one_by_one(digits, language);
    }
    let mut words = vec![zero.to_string(); zeros];
    if !rest.is_empty() {
        let value = number(rest);
        words.push(match language {
            French => french_cardinal(value),
            English => english_cardinal(value),
        });
    }
    words.join(" ")
}

fn one_by_one(digits: &str, language: Language) -> String {
    let words: Vec<_> = digits
        .bytes()
        .map(|digit| language.pick(FRENCH_SMALL, ENGLISH_SMALL)[usize::from(digit - b'0')])
        .collect();
    words.join(" ")
}

const FRENCH_SMALL: [&str; 17] = [
    "zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze",
    "douze", "treize", "quatorze", "quinze", "seize",
];
const ENGLISH_SMALL: [&str; 17] = [
    "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
    "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
];

fn french_cardinal(value: u64) -> String {
    const TENS: [&str; 7] = [
        "",
        "dix",
        "vingt",
        "trente",
        "quarante",
        "cinquante",
        "soixante",
    ];
    match value {
        0..=16 => FRENCH_SMALL[value as usize].into(),
        17..=19 => format!("dix-{}", FRENCH_SMALL[value as usize - 10]),
        20..=69 => {
            let ten = TENS[value as usize / 10];
            match value % 10 {
                0 => ten.into(),
                1 => format!("{ten} et un"),
                one => format!("{ten}-{}", FRENCH_SMALL[one as usize]),
            }
        }
        71 => "soixante et onze".into(),
        70..=79 => format!("soixante-{}", french_cardinal(value - 60)),
        80 => "quatre-vingts".into(),
        81..=99 => format!("quatre-vingt-{}", french_cardinal(value - 80)),
        100..=999 => {
            let hundreds = match value / 100 {
                1 => "cent".to_string(),
                many => format!("{} cent", FRENCH_SMALL[many as usize]),
            };
            match value % 100 {
                0 if value > 100 => format!("{hundreds}s"),
                0 => hundreds,
                rest => format!("{hundreds} {}", french_cardinal(rest)),
            }
        }
        1_000..=999_999 => {
            let thousands = match value / 1_000 {
                1 => "mille".to_string(),
                // "quatre-vingt mille" and "deux cent mille" lose their "s".
                many => {
                    let many = french_cardinal(many);
                    let many = match many.strip_suffix('s') {
                        Some(short) if many.ends_with("vingts") || many.ends_with("cents") => short,
                        _ => &many,
                    };
                    format!("{many} mille")
                }
            };
            with_the_rest(thousands, value % 1_000, french_cardinal)
        }
        _ => {
            let (size, name) = match value {
                0..1_000_000_000 => (1_000_000, "million"),
                1_000_000_000..1_000_000_000_000 => (1_000_000_000, "milliard"),
                _ => (1_000_000_000_000, "billion"),
            };
            let many = value / size;
            let plural = if many > 1 { "s" } else { "" };
            let said = format!("{} {name}{plural}", french_cardinal(many));
            with_the_rest(said, value % size, french_cardinal)
        }
    }
}

fn english_cardinal(value: u64) -> String {
    const TENS: [&str; 10] = [
        "", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety",
    ];
    match value {
        0..=16 => ENGLISH_SMALL[value as usize].into(),
        18 => "eighteen".into(),
        17..=19 => format!("{}teen", ENGLISH_SMALL[value as usize - 10]),
        20..=99 => {
            let ten = TENS[value as usize / 10];
            match value % 10 {
                0 => ten.into(),
                one => format!("{ten}-{}", ENGLISH_SMALL[one as usize]),
            }
        }
        100..=999 => {
            let hundreds = format!("{} hundred", ENGLISH_SMALL[value as usize / 100]);
            with_the_rest(hundreds, value % 100, english_cardinal)
        }
        _ => {
            let (size, name) = match value {
                0..1_000_000 => (1_000, "thousand"),
                1_000_000..1_000_000_000 => (1_000_000, "million"),
                1_000_000_000..1_000_000_000_000 => (1_000_000_000, "billion"),
                _ => (1_000_000_000_000, "trillion"),
            };
            let said = format!("{} {name}", english_cardinal(value / size));
            with_the_rest(said, value % size, english_cardinal)
        }
    }
}

fn with_the_rest(said: String, rest: u64, words: fn(u64) -> String) -> String {
    match rest {
        0 => said,
        rest => format!("{said} {}", words(rest)),
    }
}

/// "nineteen eighty-four", "twenty twenty-six". "1500 people" is said this
/// way too, but not "$1,500", "1500 m" or "1500.5".
fn english_years(text: &str) -> String {
    let years = pattern!(r"\b(\d{4})(?: ?[-–—] ?(\d{4}|\d{2}))?\b");
    years
        .replace_all(text, |found: &Captures| {
            let (before, after) = match found.get(0) {
                Some(all) => (&text[..all.start()], &text[all.end()..]),
                None => ("", ""),
            };
            let unit = pattern!(r"^ ?([\pL°µ]+(?:/h)?[²³]?)").captures(after);
            let counted = unit.is_some_and(|unit| {
                let unit = &unit[1];
                UNITS[&English].contains_key(unit)
                    || ENGLISH_CURRENCIES.iter().any(|c| c.signs.contains(&unit))
            });
            let part_of_a_number = pattern!(r"(?:[$€£¥] ?|\d[.,:/-])$").is_match(before)
                || pattern!(r"^(?:[.,:/-]\d| ?[%‰€$£¥°])").is_match(after);
            let first = english_year(&found[1]).filter(|_| !counted && !part_of_a_number);
            match (first, found.get(2)) {
                (None, _) => found[0].to_string(),
                (Some(first), None) => first,
                (Some(first), Some(last)) => {
                    let last = last.as_str();
                    let last = english_year(last).unwrap_or_else(|| in_words(last, English));
                    format!("{first} to {last}")
                }
            }
        })
        .into_owned()
}

fn english_year(digits: &str) -> Option<String> {
    let year = (digits.len() == 4).then(|| number(digits))?;
    if !matches!(year, 1010..=1999 | 2010..=2099) {
        return None;
    }
    let century = english_cardinal(year / 100);
    Some(match year % 100 {
        0 => format!("{century} hundred"),
        rest @ 1..=9 => format!("{century} oh {}", english_cardinal(rest)),
        rest => format!("{century} {}", english_cardinal(rest)),
    })
}

/// "the 1990s", "the '90s", "the 1800s". Alone, "90s" is a time.
fn english_decades(text: &str) -> String {
    pattern!(r"\b(\d{2})(\d0)'?s\b|'(\d0)s\b|\b((?:[Tt]he|early|late|mid)[ -])(\d0)'?s\b")
        .replace_all(text, |found: &Captures| {
            let before = found.get(4).map_or("", |before| before.as_str());
            let years = [2, 3, 5].iter().find_map(|&at| found.get(at));
            let years = years.map_or(0, |years| number(years.as_str()));
            let decade = match years {
                0 => "hundreds".into(),
                10 => "tens".into(),
                _ => english_cardinal(years).replace("ty", "ties"),
            };
            match found.get(1).map(|century| number(century.as_str())) {
                Some(20) if years == 0 => "two thousands".into(),
                Some(century) => format!("{} {decade}", english_cardinal(century)),
                None => format!("{before}{decade}"),
            }
        })
        .into_owned()
}

fn french_ordinal(value: u64) -> String {
    if value == 1 {
        return "premier".into();
    }
    let cardinal = french_cardinal(value);
    let stem = match cardinal.as_str() {
        said if said.ends_with("vingts") || said.ends_with("cents") => &said[..said.len() - 1],
        said if said.ends_with("lions") || said.ends_with("liards") => &said[..said.len() - 1],
        said => said.strip_suffix('e').unwrap_or(said),
    };
    match stem {
        stem if stem.ends_with("cinq") => format!("{stem}uième"),
        stem if stem.ends_with("neuf") => format!("{}vième", &stem[..stem.len() - 1]),
        stem => format!("{stem}ième"),
    }
}

/// "1re" is "première", "2nde" "seconde", "3es" "troisièmes".
fn french_ordinal_with(value: u64, ending: &str) -> String {
    let plural = if ending.ends_with('s') { "s" } else { "" };
    let feminine = ending.trim_end_matches('s').ends_with("re");
    let second = value == 2 && ending.contains('d');
    let word = match value {
        1 if feminine => "première".into(),
        2 if second && ending.contains("de") => "seconde".into(),
        2 if second => "second".into(),
        value => french_ordinal(value),
    };
    format!("{word}{plural}")
}

fn english_ordinal(value: u64) -> String {
    let cardinal = english_cardinal(value);
    let start = cardinal.rfind([' ', '-']).map_or(0, |at| at + 1);
    let (before, last) = cardinal.split_at(start);
    let last = match last {
        "one" => "first".into(),
        "two" => "second".into(),
        "three" => "third".into(),
        "five" => "fifth".into(),
        "eight" => "eighth".into(),
        "nine" => "ninth".into(),
        "twelve" => "twelfth".into(),
        last => match last.strip_suffix('y') {
            Some(stem) => format!("{stem}ieth"),
            None => format!("{last}th"),
        },
    };
    format!("{before}{last}")
}

// What is left: signs, then punctuation

fn symbol(c: char, language: Language) -> Option<&'static str> {
    Some(match c {
        '&' => language.pick("et", "and"),
        '@' => language.pick("arobase", "at"),
        '+' => "plus",
        '=' => language.pick("égale", "equals"),
        '≠' => language.pick("différent de", "is not equal to"),
        '±' => language.pick("plus ou moins", "plus or minus"),
        '×' => language.pick("fois", "times"),
        '÷' => language.pick("divisé par", "divided by"),
        '−' => language.pick("moins", "minus"),
        '≈' | '~' => language.pick("environ", "about"),
        '≤' => language.pick("inférieur ou égal à", "at most"),
        '≥' => language.pick("supérieur ou égal à", "at least"),
        '√' => language.pick("racine de", "the square root of"),
        '∞' => language.pick("l'infini", "infinity"),
        '%' => language.pick("pour cent", "percent"),
        '§' => language.pick("paragraphe", "section"),
        '°' => language.pick("degrés", "degrees"),
        'α' => "alpha",
        'β' => language.pick("bêta", "beta"),
        'γ' => "gamma",
        'δ' | 'Δ' => "delta",
        'ε' => "epsilon",
        'θ' => language.pick("thêta", "theta"),
        'λ' => "lambda",
        'μ' | 'µ' => language.pick("mu", "mu"),
        'π' => "pi",
        'σ' | 'Σ' => "sigma",
        'φ' => "phi",
        'ω' | 'Ω' => language.pick("oméga", "omega"),
        _ => return None,
    })
}

/// Letters the voices know: the Latin ones, with their accents.
fn is_latin(c: char) -> bool {
    c.is_ascii_alphabetic()
        || matches!(c, '\u{c0}'..='\u{24f}' | '\u{1e00}'..='\u{1eff}') && c.is_alphabetic()
}

/// Says the signs that have a name and drops the others, with the letters of
/// other alphabets.
fn symbols(text: &str, language: Language) -> String {
    let characters: Vec<char> = text.chars().collect();
    let mut said = String::with_capacity(text.len());
    for (at, &c) in characters.iter().enumerate() {
        // A letter inside a Greek word is not the name of a sign.
        let in_a_word = c.is_alphabetic()
            && [at.wrapping_sub(1), at + 1].iter().any(|&next| {
                characters
                    .get(next)
                    .is_some_and(|&next| next.is_alphabetic() && !is_latin(next))
            });
        match symbol(c, language) {
            Some(name) if !in_a_word => {
                said.push(' ');
                said.push_str(name);
                said.push(' ');
            }
            _ if is_latin(c) || " .,;:!?'\"-–—()[]".contains(c) => said.push(c),
            _ if "|•·→←⇒\\".contains(c) => said.push_str(", "),
            _ => said.push(' '),
        }
    }
    said
}

/// A title all in capitals, which would be spelled letter by letter. "SNCF"
/// is no title.
fn is_shouted(text: &str) -> bool {
    let letters = text.chars().filter(|c| c.is_alphabetic()).count();
    let words = text.split_whitespace().filter(|word| is_sayable(word));
    let enough = if words.count() > 1 { 8 } else { 7 };
    letters >= enough && !text.chars().any(char::is_lowercase)
}

fn quiet(text: &str, language: Language) -> String {
    let text = text.to_lowercase();
    match language {
        French => text,
        English => pattern!(r"\bi\b").replace_all(&text, "I").into_owned(),
    }
}

/// The marks each model learned from. The French one has neither quotes nor
/// brackets: a comma stands for them, for a colon, a semicolon and a dash.
fn punctuation(text: &str, language: Language) -> String {
    let text = pattern!(r"^[\s–—-]+").replace(text, "");
    // "élève(s)", "word(s)".
    let text = pattern!(r"(\pL)\((\pL{1,3})\)").replace_all(&text, "$1$2");
    let text = pattern!(r"\s*[–—]+\s*|\s-+\s|--+").replace_all(&text, ", ");
    match language {
        French => text
            .replace('"', " ")
            .replace(['(', ')', '[', ']', ':', ';'], ", "),
        English => text.replace('[', "(").replace(']', ")"),
    }
}

/// A sentence as the models know them: single spaces, one mark at a time, a
/// capital first and a full stop at the end. Empty when nothing is said.
fn finished(text: &str) -> String {
    if !text.chars().any(char::is_alphabetic) {
        return String::new();
    }
    let text = pattern!(r"\s+").replace_all(text, " ");
    let text = pattern!(r#"\(\s*\)|"\s*""#).replace_all(&text, "");
    let text = pattern!(r"\s+([,.)])").replace_all(&text, "$1");
    // Removed quotes leave "Oui !, dit-il": the first mark is the right one.
    let text = pattern!(r"([.!?])(?:\s*[,;:])+").replace_all(&text, "$1");
    let text = pattern!(r"([,;:])(?:\s*[,;:])+").replace_all(&text, "$1");
    let text = pattern!(r"[,;:]\s*([.!?])").replace_all(&text, "$1");
    let text = pattern!(r"([,;:])(\pL)").replace_all(&text, "$1 $2");
    let text = pattern!(r"\.{4,}").replace_all(&text, "...");
    let text = pattern!(r"([!?])[!?]{2,}").replace_all(&text, "$1");
    let text = text
        .trim_start_matches(|c: char| c.is_whitespace() || ".,;:!?)-–'".contains(c))
        .trim_end();
    with_an_end(&with_a_capital(text))
}

fn with_a_capital(text: &str) -> String {
    let start = text.find(char::is_alphabetic).unwrap_or_default();
    let (before, rest) = text.split_at(start);
    let mut letters = rest.chars();
    match letters.next() {
        Some(first) if !first.is_uppercase() => {
            format!("{before}{}{}", first.to_uppercase(), letters.as_str())
        }
        _ => text.to_string(),
    }
}

/// Without a mark at its end, the last word is badly said, or said twice.
fn with_an_end(text: &str) -> String {
    let core = text.trim_end_matches([' ', '"', '\'', ')']);
    let closing = &text[core.len()..];
    if core.ends_with(['.', '!', '?']) {
        return text.to_string();
    }
    let short = core.trim_end_matches([' ', ',', ';', ':', '-']);
    if short.len() < core.len() {
        return format!("{short}.{}", closing.trim());
    }
    format!("{text}.")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[track_caller]
    fn check(language: Language, table: &[(&str, &str)]) {
        let mut wrong = vec![];
        for (text, expected) in table {
            let said = speakable(text, language);
            if said != *expected {
                wrong.push(format!("{text:?}\n   said {said:?}\n   not  {expected:?}"));
            }
        }
        assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
    }

    #[test]
    fn whole_numbers_in_french() {
        for (value, words) in [
            (0, "zéro"),
            (1, "un"),
            (16, "seize"),
            (17, "dix-sept"),
            (20, "vingt"),
            (21, "vingt et un"),
            (22, "vingt-deux"),
            (69, "soixante-neuf"),
            (70, "soixante-dix"),
            (71, "soixante et onze"),
            (72, "soixante-douze"),
            (77, "soixante-dix-sept"),
            (79, "soixante-dix-neuf"),
            (80, "quatre-vingts"),
            (81, "quatre-vingt-un"),
            (90, "quatre-vingt-dix"),
            (91, "quatre-vingt-onze"),
            (99, "quatre-vingt-dix-neuf"),
            (100, "cent"),
            (101, "cent un"),
            (180, "cent quatre-vingts"),
            (200, "deux cents"),
            (201, "deux cent un"),
            (999, "neuf cent quatre-vingt-dix-neuf"),
            (1_000, "mille"),
            (1_001, "mille un"),
            (1_984, "mille neuf cent quatre-vingt-quatre"),
            (2_000, "deux mille"),
            (2_026, "deux mille vingt-six"),
            (80_000, "quatre-vingt mille"),
            (200_000, "deux cent mille"),
            (300_300, "trois cent mille trois cents"),
            (1_000_000, "un million"),
            (2_500_000, "deux millions cinq cent mille"),
            (80_000_000, "quatre-vingts millions"),
            (1_000_000_000, "un milliard"),
            (7_800_000_001, "sept milliards huit cents millions un"),
            (
                999_999_999_999_999,
                "neuf cent quatre-vingt-dix-neuf billions neuf cent quatre-vingt-dix-neuf milliards neuf cent quatre-vingt-dix-neuf millions neuf cent quatre-vingt-dix-neuf mille neuf cent quatre-vingt-dix-neuf",
            ),
        ] {
            assert_eq!(french_cardinal(value), words, "{value}");
        }
    }

    #[test]
    fn whole_numbers_in_english() {
        for (value, words) in [
            (0, "zero"),
            (13, "thirteen"),
            (17, "seventeen"),
            (18, "eighteen"),
            (19, "nineteen"),
            (20, "twenty"),
            (21, "twenty-one"),
            (40, "forty"),
            (99, "ninety-nine"),
            (100, "one hundred"),
            (105, "one hundred five"),
            (1_000, "one thousand"),
            (12_345, "twelve thousand three hundred forty-five"),
            (1_000_001, "one million one"),
            (3_000_000_000, "three billion"),
            (5_000_000_000_000, "five trillion"),
        ] {
            assert_eq!(english_cardinal(value), words, "{value}");
        }
    }

    #[test]
    fn ordinals_in_both_languages() {
        for (value, french, english) in [
            (1, "premier", "first"),
            (2, "deuxième", "second"),
            (3, "troisième", "third"),
            (4, "quatrième", "fourth"),
            (5, "cinquième", "fifth"),
            (8, "huitième", "eighth"),
            (9, "neuvième", "ninth"),
            (11, "onzième", "eleventh"),
            (12, "douzième", "twelfth"),
            (19, "dix-neuvième", "nineteenth"),
            (20, "vingtième", "twentieth"),
            (21, "vingt et unième", "twenty-first"),
            (30, "trentième", "thirtieth"),
            (80, "quatre-vingtième", "eightieth"),
            (100, "centième", "one hundredth"),
            (200, "deux centième", "two hundredth"),
            (1000, "millième", "one thousandth"),
            (2_000_000, "deux millionième", "two millionth"),
        ] {
            assert_eq!(french_ordinal(value), french, "{value}");
            assert_eq!(english_ordinal(value), english, "{value}");
        }
    }

    #[test]
    fn roman_numerals_are_read_only_when_they_are_well_written() {
        for (numeral, value) in [
            ("I", Some(1)),
            ("IV", Some(4)),
            ("XIV", Some(14)),
            ("XL", Some(40)),
            ("XCIX", Some(99)),
            ("MCMLXXXIV", Some(1984)),
            ("MMXXVI", Some(2026)),
            ("IIII", None),
            ("VV", None),
            ("IC", None),
            ("IVI", None),
            ("", None),
        ] {
            assert_eq!(roman(numeral), value, "{numeral}");
        }
    }

    #[test]
    fn numbers_in_french_sentences() {
        check(
            French,
            &[
                ("Il a 21 ans.", "Il a vingt et un ans."),
                ("Il manque 21 pages.", "Il manque vingt et une pages."),
                ("Il reste 1 personne.", "Il reste une personne."),
                ("1 234 567 habitants", "Un million deux cent trente-quatre mille cinq cent soixante-sept habitants."),
                ("12\u{202f}500 spectateurs", "Douze mille cinq cents spectateurs."),
                ("12.500 spectateurs", "Douze mille cinq cents spectateurs."),
                ("Pi vaut 3,14.", "Pi vaut trois virgule quatorze."),
                ("Il a gagné 0,05 point.", "Il a gagné zéro virgule zéro cinq point."),
                ("3,14159", "Trois virgule un quatre un cinq neuf."),
                ("L'agent 007", "L'agent zéro zéro sept."),
                ("Au 01.23.45.67.89", "Au zéro un, vingt-trois, quarante-cinq, soixante-sept, quatre-vingt-neuf."),
                ("Appelez le 06 12 34 56 78.", "Appelez le zéro six douze trente-quatre cinquante-six soixante-dix-huit."),
                ("La version 1.2.3", "La version un point deux point trois."),
                ("Pages 12-14", "Pages douze à quatorze."),
                ("La guerre de 1914-1918", "La guerre de mille neuf cent quatorze à mille neuf cent dix-huit."),
                ("Il fait -5 °C.", "Il fait moins cinq degrés Celsius."),
                ("Le n° 5", "Le numéro cinq."),
                ("Le MP3 et le H2O", "Le MP trois et le H deux O."),
                ("Le CO₂", "Le CO deux."),
                ("La COVID-19", "La COVID dix-neuf."),
                ("12345678901234567890", "Un deux trois quatre cinq six sept huit neuf zéro un deux trois quatre cinq six sept huit neuf zéro."),
                ("2 + 3 = 5", "Deux plus trois égale cinq."),
                ("5 - 3 = 2", "Cinq moins trois égale deux."),
                ("3 x 4", "Trois fois quatre."),
                ("1) Ouvrir la porte", "Un. Ouvrir la porte."),
                ("٣ pommes", "Trois pommes."),
                ("Il en a 3M.", "Il en a trois millions."),
            ],
        );
    }

    #[test]
    fn numbers_in_english_sentences() {
        check(
            English,
            &[
                ("He is 21.", "He is twenty-one."),
                (
                    "1,234,567 people",
                    "One million two hundred thirty-four thousand five hundred sixty-seven people.",
                ),
                ("Pi is 3.14.", "Pi is three point one four."),
                ("In 1984, it began.", "In nineteen eighty-four, it began."),
                ("In 1905", "In nineteen oh five."),
                ("In 2005", "In two thousand five."),
                ("In 2026", "In twenty twenty-six."),
                ("In 1900", "In nineteen hundred."),
                ("In 1066", "In ten sixty-six."),
                (
                    "From 1914-1918",
                    "From nineteen fourteen to nineteen eighteen.",
                ),
                ("In 1990–95", "In nineteen ninety to ninety-five."),
                ("1500 people", "Fifteen hundred people."),
                ("1,500 people", "One thousand five hundred people."),
                ("1500 m", "One thousand five hundred meters."),
                (
                    "1984.5",
                    "One thousand nine hundred eighty-four point five.",
                ),
                ("10^5", "Ten to the power of five."),
                ("The 1990s", "The nineteen nineties."),
                ("The '80s", "The eighties."),
                ("The 1800s", "The eighteen hundreds."),
                ("The 2000s", "The two thousands."),
                ("In the 90s", "In the nineties."),
                ("It takes 90s", "It takes ninety seconds."),
                ("Agent 007", "Agent zero zero seven."),
                ("Call 555-1234.", "Call five five five, one two three four."),
                (
                    "Or 1-800-555-1234",
                    "Or one, eight zero zero, five five five, one two three four.",
                ),
                (
                    "Call (212) 555-1234.",
                    "Call two one two, five five five, one two three four.",
                ),
                ("Pages 12-14", "Pages twelve to fourteen."),
                ("A 5-year-old child", "A five-year-old child."),
                ("It is -5 °F.", "It is minus five degrees Fahrenheit."),
                ("Version 1.2.3", "Version one point two point three."),
                ("COVID-19", "COVID nineteen."),
                ("3 x 4 = 12", "Three times four equals twelve."),
                ("#1 in the charts", "Number one in the charts."),
                ("5M users", "Five million users."),
            ],
        );
    }

    #[test]
    fn dates_and_times_in_french() {
        check(
            French,
            &[
                (
                    "Le 1er janvier 2020",
                    "Le premier janvier deux mille vingt.",
                ),
                ("Le 12/03/2024", "Le douze mars deux mille vingt-quatre."),
                (
                    "Le 01/01/98",
                    "Le premier janvier mille neuf cent quatre-vingt-dix-huit.",
                ),
                ("Le 2024-03-12", "Le douze mars deux mille vingt-quatre."),
                ("Le 12.03.2024", "Le douze mars deux mille vingt-quatre."),
                ("Le 05 mai", "Le cinq mai."),
                ("Le 3 sept. au soir", "Le trois septembre au soir."),
                ("Ils étaient sept.", "Ils étaient sept."),
                ("À 14h30", "À quatorze heures trente."),
                ("À 14 h 05", "À quatorze heures cinq."),
                ("À 8h", "À huit heures."),
                ("À 1h", "À une heure."),
                ("À 21 h", "À vingt et une heures."),
                ("À 12h00", "À douze heures."),
                ("À 14:30", "À quatorze heures trente."),
                ("Jean 3:16", "Jean trois, seize."),
                ("2 h 5 min", "Deux heures cinq minutes."),
                ("Les années 90", "Les années quatre-vingt-dix."),
                ("En 05/2023", "En mai deux mille vingt-trois."),
            ],
        );
    }

    #[test]
    fn dates_and_times_in_english() {
        check(
            English,
            &[
                ("On March 5, 2024", "On March fifth, twenty twenty-four."),
                ("On March 5th", "On March fifth."),
                (
                    "On 5 March 2024",
                    "On the fifth of March twenty twenty-four.",
                ),
                ("The 5th of March", "The fifth of March."),
                ("On 03/12/2024", "On March twelfth, twenty twenty-four."),
                (
                    "On 25/12/2024",
                    "On December twenty-fifth, twenty twenty-four.",
                ),
                ("On 2024-03-12", "On March twelfth, twenty twenty-four."),
                ("On Dec. 25", "On December twenty-fifth."),
                ("In March 2024", "In March twenty twenty-four."),
                ("In 5/2023", "In May twenty twenty-three."),
                ("In March 10,000 people", "In March ten thousand people."),
                ("You may 5 times", "You may five times."),
                ("At 3:30 pm", "At three thirty p.m."),
                ("At 3:05 PM.", "At three oh five p.m."),
                ("At 3:00", "At three o'clock."),
                ("At 9 a.m. sharp", "At nine a.m. sharp."),
                ("At 15:30", "At fifteen thirty."),
                ("John 3:16", "John three sixteen."),
                ("I am 5 am I not", "I am five a.m. I not."),
            ],
        );
    }

    #[test]
    fn money_in_french() {
        check(
            French,
            &[
                ("12 €", "Douze euros."),
                ("1 €", "Un euro."),
                ("1 £", "Une livre."),
                ("12,50 €", "Douze euros cinquante."),
                ("0,99 €", "Quatre-vingt-dix-neuf centimes."),
                ("12,5 €", "Douze virgule cinq euros."),
                ("$5", "Cinq dollars."),
                ("1 200 000 €", "Un million deux cent mille euros."),
                ("5 millions d'€", "Cinq millions d'euros."),
                ("5 M€", "Cinq millions d'euros."),
                ("1,5 million de $", "Un virgule cinq million de dollars."),
                ("3 Md€", "Trois milliards d'euros."),
                ("5 k€", "Cinq mille euros."),
                ("1,5 k€", "Mille cinq cents euros."),
                ("80 €/mois", "Quatre-vingts euros par mois."),
                ("20 CHF", "Vingt francs suisses."),
                ("3 500 F", "Trois mille cinq cents francs."),
                ("1,85 €/L", "Un euro quatre-vingt-cinq par litre."),
                ("Un prix en €", "Un prix en euros."),
            ],
        );
    }

    #[test]
    fn money_in_english() {
        check(
            English,
            &[
                ("$5", "Five dollars."),
                ("$1", "One dollar."),
                ("$5.50", "Five dollars and fifty cents."),
                ("$0.99", "Ninety-nine cents."),
                ("£3.01", "Three pounds and one penny."),
                ("$1,200", "One thousand two hundred dollars."),
                (
                    "$1,299.99",
                    "One thousand two hundred ninety-nine dollars and ninety-nine cents.",
                ),
                ("£5–£10", "Five pounds to ten pounds."),
                ("$3.2 million", "Three point two million dollars."),
                ("US$5bn", "Five billion dollars."),
                ("$5k", "Five thousand dollars."),
                ("20 €", "Twenty euros."),
                ("50¢", "Fifty cents."),
                ("$20/month", "Twenty dollars per month."),
            ],
        );
    }

    #[test]
    fn percentages_and_units() {
        check(
            French,
            &[
                ("12 %", "Douze pour cent."),
                ("12,5%", "Douze virgule cinq pour cent."),
                ("2 ‰", "Deux pour mille."),
                ("130 km/h", "Cent trente kilomètres heure."),
                ("1 km", "Un kilomètre."),
                ("1,5 km", "Un virgule cinq kilomètre."),
                ("50 m²", "Cinquante mètres carrés."),
                ("50 m2", "Cinquante mètres carrés."),
                ("3 m³", "Trois mètres cubes."),
                ("20 °C", "Vingt degrés Celsius."),
                ("5 kg de pommes", "Cinq kilos de pommes."),
                ("1 t", "Une tonne."),
                ("16 Go", "Seize gigaoctets."),
                ("220 V", "Deux cent vingt volts."),
                ("10-15 %", "Dix à quinze pour cent."),
                ("5 et 6", "Cinq et six."),
            ],
        );
        check(
            English,
            &[
                ("12%", "Twelve percent."),
                ("60 mph", "Sixty miles per hour."),
                ("1 mile", "One mile."),
                ("1 lb", "One pound."),
                ("1.5 kg", "One point five kilograms."),
                ("6 ft", "Six feet."),
                ("50 m²", "Fifty square meters."),
                ("16 GB", "Sixteen gigabytes."),
                ("5 in the morning", "Five in the morning."),
            ],
        );
    }

    #[test]
    fn ordinals_and_fractions_in_a_text() {
        check(
            French,
            &[
                ("Le 1er et la 1re", "Le premier et la première."),
                ("La 1ère fois", "La première fois."),
                ("Les 1ers", "Les premiers."),
                ("La 2nde Guerre", "La seconde Guerre."),
                ("Le 2e, le 3ème", "Le deuxième, le troisième."),
                ("Le 21ᵉ", "Le vingt et unième."),
                ("1/2", "Un demi."),
                ("½ pomme", "Un demi pomme."),
                ("2 ½", "Deux et demi."),
                ("3/4", "Trois quarts."),
                ("2/5", "Deux cinquièmes."),
                ("16/20", "Seize sur vingt."),
                ("x²", "X au carré."),
                ("Ce mot² a une note¹.", "Ce mot a une note."),
            ],
        );
        check(
            English,
            &[
                ("The 1st and the 22nd", "The first and the twenty-second."),
                ("The 3rd", "The third."),
                ("1/2", "One half."),
                ("2½", "Two and a half."),
                ("2/3", "Two thirds."),
                ("16/20", "Sixteen out of twenty."),
                ("24/7", "Twenty-four seven."),
                ("9/11", "Nine eleven."),
            ],
        );
    }

    #[test]
    fn roman_numerals_in_titles_and_names() {
        check(
            French,
            &[
                ("Chapitre IV", "Chapitre quatre."),
                ("CHAPITRE XII", "Chapitre douze."),
                ("Chapitre Ier", "Chapitre premier."),
                ("CHAPITRE DIX", "Chapitre dix."),
                ("CHAPITRE PREMIER", "Chapitre premier."),
                ("Tome I", "Tome un."),
                ("IV", "Quatre."),
                ("XII.", "Douze."),
                ("V. Le retour", "Cinq. Le retour."),
                ("XII — Le départ", "Douze, Le départ."),
                ("V. Hugo est né ici.", "V. Hugo est né ici."),
                ("Louis XIV", "Louis quatorze."),
                ("François Ier", "François premier."),
                ("Charles X", "Charles dix."),
                ("Le XIXe siècle", "Le dix-neuvième siècle."),
                ("Au XVIIIᵉ s.", "Au dix-huitième siècle."),
                ("LE XXE SIÈCLE", "Le vingtième siècle."),
                ("La Ve République", "La cinquième République."),
                ("Ce soir. Les mots. Le DVD.", "Ce soir. Les mots. Le DVD."),
                ("Le CD et le CV", "Le CD et le CV."),
                ("La IIe et la IIIe", "La deuxième et la troisième."),
            ],
        );
        check(
            English,
            &[
                ("Chapter IV", "Chapter four."),
                ("CHAPTER XII", "Chapter twelve."),
                ("Chapter I", "Chapter one."),
                ("The book I read", "The book I read."),
                ("World War II", "World War two."),
                ("Henry VIII", "Henry the eighth."),
                ("Elizabeth II was queen.", "Elizabeth the second was queen."),
                ("James I of England", "James the first of England."),
                ("With John I went home.", "With John I went home."),
                ("I", "One."),
                ("I went home.", "I went home."),
                ("III. The return", "Three. The return."),
            ],
        );
    }

    #[test]
    fn abbreviations_in_both_languages() {
        check(
            French,
            &[
                (
                    "M. Dupont et Mme Durand",
                    "Monsieur Dupont et Madame Durand.",
                ),
                ("MM. Dupond et Dupont", "Messieurs Dupond et Dupont."),
                ("M. et Mme Dupont", "Monsieur et Madame Dupont."),
                ("M. le maire", "Monsieur le maire."),
                (
                    "La loi n° 78-17",
                    "La loi numéro soixante-dix-huit tiret dix-sept.",
                ),
                ("L'art. L. 121-1", "L'art. L. cent vingt et un tiret un."),
                ("1°) d'abord", "Un, d'abord."),
                ("Le Dr Martin", "Le Docteur Martin."),
                ("À St-Denis et Ste-Foy", "À Saint-Denis et Sainte-Foy."),
                ("Des pommes, etc.", "Des pommes, et cetera."),
                ("P. ex. ici", "Par exemple ici."),
                ("C.-à-d. demain", "C'est-à-dire demain."),
                ("En 52 av. J.-C.", "En cinquante-deux avant Jésus-Christ."),
                ("Voir p. 12", "Voir page douze."),
                ("Voir chap. IV", "Voir chapitre quatre."),
                ("La S.N.C.F.", "La SNCF."),
                ("SNCF", "SNCF."),
                ("PRÉFACE DE M. DURAND", "Préface de monsieur durand."),
                ("Mᵉ Lebrun", "Maître Lebrun."),
                ("Me voici", "Me voici."),
                ("Un RDV", "Un rendez-vous."),
            ],
        );
        check(
            English,
            &[
                ("Mr. Smith and Mrs. Jones", "Mister Smith and Missus Jones."),
                ("Dr. Watson", "Doctor Watson."),
                ("St. Paul, 5 Main St.", "Saint Paul, five Main Street."),
                ("On 5th Ave.", "On fifth Avenue."),
                ("He is 6'2\"", "He is six feet two."),
                (
                    "Fruit, e.g. apples, etc.",
                    "Fruit, for example, apples, et cetera.",
                ),
                ("No. 5", "Number five."),
                ("No. I said no.", "No. I said no."),
                ("See p. 12", "See page twelve."),
                ("Good vs. evil", "Good versus evil."),
                ("The U.S. army", "The U.S. army."),
            ],
        );
    }

    #[test]
    fn marks_are_the_ones_each_model_knows() {
        check(
            French,
            &[
                ("« Bonjour », dit-il.", "Bonjour, dit-il."),
                ("« Oui ! », dit-elle", "Oui ! dit-elle."),
                ("— Viens-tu ?", "Viens-tu ?"),
                ("Il vint – enfin – hier", "Il vint, enfin, hier."),
                ("Trois mots : un ; deux", "Trois mots, un, deux."),
                ("Un mot (en français) ici", "Un mot, en français, ici."),
                ("Un mot (en français).", "Un mot, en français."),
                ("Les élève(s)", "Les élèves."),
                ("Attends…", "Attends..."),
                ("Quoi ???", "Quoi ?"),
                ("l’été", "L'été."),
                ("e\u{301}te\u{301}", "Été."),
                ("co\u{ad}pie", "Copie."),
                ("oﬃce", "Office."),
                ("Sommaire ........ 12", "Sommaire, douze."),
            ],
        );
        check(
            English,
            &[
                ("“Hello,” she said.", "\"Hello,\" she said."),
                ("It’s here", "It's here."),
                ("He came — at last — home", "He came, at last, home."),
                ("One thing: this; that", "One thing: this; that."),
                ("A word (in English) here", "A word (in English) here."),
                ("“Stop”", "\"Stop\"."),
                ("WHO AM I TO SAY", "Who am I to say."),
            ],
        );
    }

    #[test]
    fn signs_links_and_other_alphabets() {
        check(
            French,
            &[
                ("Pain & vin", "Pain et vin."),
                (
                    "Écrire à jean.petit@exemple.fr",
                    "Écrire à jean point petit arobase exemple point fr.",
                ),
                (
                    "Voir https://www.exemple.fr/a/b?c=1.",
                    "Voir exemple point fr.",
                ),
                ("L'angle α", "L'angle alpha."),
                ("Un 😀 sourire", "Un sourire."),
                ("Le mot λόγος ici", "Le mot ici."),
                ("Le mot 你好 ici", "Le mot ici."),
                ("A → B", "A, B."),
                ("*Important*", "Important."),
                ("≈ 5", "Environ cinq."),
            ],
        );
        check(
            English,
            &[
                ("Bread & wine", "Bread and wine."),
                ("Go to example.com now", "Go to example dot com now."),
                ("Write to a@b.org", "Write to a at b dot org."),
            ],
        );
    }

    #[test]
    fn nothing_to_say_is_empty() {
        for text in [
            "", " ", "…", "—", "* * *", "•", "« »", "!?", "😀", "()", "你好", "\u{200b}",
        ] {
            assert_eq!(speakable(text, French), "", "{text:?}");
            assert_eq!(speakable(text, English), "", "{text:?}");
        }
        assert!(!is_sayable("* * *"));
        assert!(is_sayable("7"));
        assert!(is_sayable("你"));
    }

    #[test]
    fn no_digit_is_ever_left() {
        // Every pair of signs around figures, and a few long mixtures.
        let signs = [
            "", " ", ",", ".", "-", "–", "/", ":", "€", "$", "%", "°", "h", "e", "x", "m²", "'",
            "(", ")", "#", "=", "²", "M", "\u{a0}", "er", "th", "s",
        ];
        for before in signs {
            for after in signs {
                for figures in ["0", "1", "21", "007", "1984", "123456", "12345678901234567"] {
                    let text = format!("a{before}{figures}{after}{figures}{before}");
                    for language in [French, English] {
                        let said = speakable(&text, language);
                        assert!(
                            !said.chars().any(char::is_numeric),
                            "{text:?} is said {said:?}"
                        );
                    }
                }
            }
        }
        let odd = "①②③ ⅷ Ⅳ 𝟙𝟚 ８ ⁵ ₆ ५ 1⁄2 3°5'7\" 00:00:00 99/99/9999 31/02/2024 1e5 0x1F";
        for language in [French, English] {
            let said = speakable(odd, language);
            assert!(!said.chars().any(char::is_numeric), "{said:?}");
        }
    }

    #[test]
    fn a_text_already_said_does_not_change() {
        for (language, text) in [
            (French, "Il est venu hier, vers midi, sans rien dire."),
            (French, "Où vas-tu ? Nulle part !"),
            (English, "He came yesterday, around noon, without a word."),
            (English, "\"Where to?\" she asked."),
        ] {
            assert_eq!(speakable(text, language), text);
        }
    }

    #[test]
    fn a_long_sentence_is_cut_at_its_marks() {
        let fits = |text: &str| text.split(' ').count() <= 6;
        assert_eq!(parts("Un mot.", &fits), ["Un mot."]);
        assert_eq!(
            parts(
                "Il ouvrit la porte, regarda dehors, puis la referma sans bruit.",
                &fits
            ),
            [
                "Il ouvrit la porte, regarda dehors.",
                "Puis la referma sans bruit."
            ]
        );
        assert_eq!(
            parts("Un deux trois quatre cinq six sept huit", &fits),
            ["Un deux trois quatre.", "Cinq six sept huit."]
        );
        // One word that is too long stays whole, and nothing loops.
        assert_eq!(
            parts("Anticonstitutionnellement.", &|_| false),
            ["Anticonstitutionnellement."]
        );
        assert_eq!(parts("", &fits), Vec::<String>::new());
    }

    #[test]
    fn no_word_is_lost_by_a_cut() {
        let text = speakable(
            "Quand le soleil se leva, la ville entière dormait encore ; seuls quelques marchands, déjà debout, préparaient leurs étals près du port où les bateaux attendaient.",
            French,
        );
        let words = |text: &str| -> Vec<String> {
            text.to_lowercase()
                .split(|c: char| !c.is_alphanumeric())
                .filter(|word| !word.is_empty())
                .map(String::from)
                .collect()
        };
        for longest in 1..30 {
            let cut = parts(&text, &|part| part.split(' ').count() <= longest);
            assert_eq!(words(&cut.join(" ")), words(&text), "{longest}");
            assert!(cut.iter().all(|part| part.ends_with(['.', '!', '?'])));
        }
    }

    #[test]
    fn a_huge_text_is_read_in_no_time() {
        let text = "Le 12/03/2024 à 14h30, 1 234,50 € et 12 % (soit 5 km/h) ".repeat(2_000);
        let start = std::time::Instant::now();
        assert!(speakable(&text, French).len() > text.len());
        assert!(start.elapsed().as_secs() < 20, "{:?}", start.elapsed());
    }
}
