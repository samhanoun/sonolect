//! The earlier states of a note, so that what was written over can be put back.
//!
//! They are in the file of the note itself: they go into the trash and out of
//! it with the note, and a Sonolect that does not know them yet keeps them as
//! it keeps every field of a later one. The newest is there in full, each older
//! one only as far as it differs from the one after it.
use super::*;

/// How many states a note keeps.
const MOST: usize = 20;
/// And how much text at most. The file is written while somebody types.
const MOST_BYTES: usize = 1_000_000;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Stored {
    /// When this text was written.
    at_ms: u64,
    /// When it was written over. The time limit counts from then: a text that
    /// was there until yesterday is not old, however long it stood.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    kept_at_ms: Option<u64>,
    /// How much of the next newer one, in bytes, comes before and after `text`.
    #[serde(default, skip_serializing_if = "is_zero")]
    before: usize,
    #[serde(default, skip_serializing_if = "is_zero")]
    after: usize,
    text: String,
}

fn is_zero(value: &usize) -> bool {
    *value == 0
}

/// A state of a note as it is shown.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Version {
    pub at_ms: u64,
    #[serde(skip)]
    pub kept_at_ms: u64,
    pub text: String,
}

/// How much two texts have in common at their beginning and at their end, in
/// whole characters.
pub(super) fn in_common(one: &str, other: &str) -> (usize, usize) {
    let mut before = one
        .bytes()
        .zip(other.bytes())
        .take_while(|(a, b)| a == b)
        .count();
    while !one.is_char_boundary(before) || !other.is_char_boundary(before) {
        before -= 1;
    }
    let mut after = one[before..]
        .bytes()
        .rev()
        .zip(other[before..].bytes().rev())
        .take_while(|(a, b)| a == b)
        .count();
    while !one.is_char_boundary(one.len() - after) || !other.is_char_boundary(other.len() - after) {
        after -= 1;
    }
    (before, after)
}

/// A state as what differs from the one after it. The newest is there in full.
fn beside(version: &Version, newer: Option<&Version>) -> Stored {
    let text = &version.text;
    let (before, after) = newer.map_or((0, 0), |newer| in_common(text, &newer.text));
    Stored {
        at_ms: version.at_ms,
        kept_at_ms: Some(version.kept_at_ms),
        before,
        after,
        text: text[before..text.len() - after].into(),
    }
}

fn stored(value: &Value) -> Option<Vec<Stored>> {
    if value.is_null() {
        return Some(vec![]);
    }
    serde_json::from_value(value.clone()).ok()
}

/// The states in full, the newest first. One that cannot be read ends them.
fn read(stored: &[Stored]) -> Vec<Version> {
    let mut versions: Vec<Version> = vec![];
    for one in stored {
        let text = match versions.last() {
            None => one.text.clone(),
            Some(Version { text: newer, .. }) => {
                let start = newer.get(..one.before);
                let end = newer
                    .len()
                    .checked_sub(one.after)
                    .and_then(|from| newer.get(from..));
                let (Some(start), Some(end)) = (start, end) else {
                    break;
                };
                format!("{start}{}{end}", one.text)
            }
        };
        versions.push(Version {
            at_ms: one.at_ms,
            kept_at_ms: one.kept_at_ms.unwrap_or(one.at_ms),
            text,
        });
    }
    versions
}

fn write(value: &mut Value, versions: &[Version]) {
    let mut bytes = 0;
    let stored: Vec<Stored> = versions
        .iter()
        .enumerate()
        .map(|(index, version)| {
            let newer = index.checked_sub(1).map(|newer| &versions[newer]);
            beside(version, newer)
        })
        .take(MOST)
        .enumerate()
        .take_while(|(index, one)| {
            bytes += one.text.len();
            *index == 0 || bytes <= MOST_BYTES
        })
        .map(|(_, one)| one)
        .collect();
    *value = if stored.is_empty() {
        Value::Null
    } else {
        serde_json::to_value(stored).unwrap_or_default()
    };
}

pub(super) fn list(value: &Value) -> Vec<Version> {
    read(&stored(value).unwrap_or_default())
}

/// Keeps `text`, written at `at_ms` and written over now, as the newest state.
/// What a later version of Sonolect wrote in another way stays as it is.
pub(super) fn keep(value: &mut Value, at_ms: u64, text: &str, now_ms: u64) {
    let Some(mut versions) = stored(value).map(|stored| read(&stored)) else {
        return;
    };
    if text.trim().is_empty() {
        return;
    }
    match versions.first_mut() {
        // It was put back meanwhile, so it was there until now.
        Some(newest) if newest.text == text => newest.kept_at_ms = now_ms,
        _ => versions.insert(
            0,
            Version {
                at_ms,
                kept_at_ms: now_ms,
                text: text.into(),
            },
        ),
    }
    write(value, &versions);
}

/// Forgets the states that were written over before `cutoff_ms`. Says whether
/// there were any.
pub(super) fn limit(value: &mut Value, cutoff_ms: u64) -> bool {
    let Some(stored) = stored(value) else {
        return false;
    };
    let is_young = |one: &Stored| one.kept_at_ms.unwrap_or(one.at_ms) >= cutoff_ms;
    if stored.iter().all(is_young) {
        return false;
    }
    let mut versions = read(&stored);
    versions.retain(|one| one.kept_at_ms >= cutoff_ms);
    write(value, &versions);
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    fn texts(value: &Value) -> Vec<String> {
        list(value).into_iter().map(|one| one.text).collect()
    }

    #[test]
    fn earlier_states_come_back_as_they_were() {
        let mut value = Value::Null;
        let states = [
            "Milk",
            "Milk\nBread",
            "Milk\nBrød og smør",
            "Milk\nBrød",
            "",
            "Всё новое",
            "Всё старое",
        ];
        for (at, text) in states.iter().enumerate() {
            keep(&mut value, at as u64, text, 100);
        }
        let mut wanted: Vec<&str> = states
            .iter()
            .copied()
            .filter(|text| !text.is_empty())
            .collect();
        wanted.reverse();
        assert_eq!(texts(&value), wanted);
        // The same text twice is one state.
        keep(&mut value, 99, "Всё старое", 100);
        assert_eq!(texts(&value).len(), wanted.len());
    }

    #[test]
    fn there_are_twenty_and_each_takes_only_what_differs() {
        let long = "A line of a long note. ".repeat(4_000);
        let mut value = Value::Null;
        for number in 0..50 {
            keep(&mut value, number, &format!("{long}{number}"), number);
        }
        let kept = texts(&value);
        assert_eq!(kept.len(), MOST);
        assert_eq!(kept[0], format!("{long}49"));
        assert_eq!(kept[19], format!("{long}30"));
        let bytes = serde_json::to_vec(&value).unwrap().len();
        assert!(bytes < long.len() + 2_000, "{bytes}");
    }

    #[test]
    fn large_states_are_fewer() {
        let mut value = Value::Null;
        for number in 0..10_u8 {
            let text = char::from(b'a' + number).to_string().repeat(400_000);
            keep(&mut value, u64::from(number), &text, 10);
        }
        assert_eq!(texts(&value).len(), 2);
        // The newest stays, however long it is.
        keep(&mut value, 11, &"z".repeat(1_900_000), 12);
        assert_eq!(texts(&value).len(), 1);
    }

    #[test]
    fn old_states_are_forgotten_and_the_others_still_read() {
        let mut value = Value::Null;
        for number in 1..=5 {
            let text = format!("State {number} of it");
            // All of them old, and written over one after the other.
            keep(&mut value, 1, &text, number * 10);
        }
        assert!(!limit(&mut value, 10));
        assert!(limit(&mut value, 30));
        assert_eq!(
            texts(&value),
            ["State 5 of it", "State 4 of it", "State 3 of it"]
        );
        // One that was put back was there until now.
        keep(&mut value, 1, "State 5 of it", 70);
        assert!(limit(&mut value, 60));
        assert_eq!(texts(&value), ["State 5 of it"]);
        assert!(limit(&mut value, 1_000));
        assert_eq!(value, Value::Null);
        // Kept by a Sonolect that did not say when: as old as it is.
        let mut before = serde_json::json!([{ "atMs": 7, "text": "Milk" }]);
        assert!(!limit(&mut before, 7) && limit(&mut before, 8));
    }

    #[test]
    fn what_a_later_sonolect_wrote_is_left_alone() {
        let later = serde_json::json!({ "kind": "tree", "root": 7 });
        let mut value = later.clone();
        keep(&mut value, 5, "Text", 6);
        assert!(!limit(&mut value, 100));
        assert_eq!(value, later);
        assert!(list(&value).is_empty());
        // A chain that is broken ends there, and does not take the note along.
        let broken = serde_json::json!([
            { "atMs": 3, "text": "short" },
            { "atMs": 2, "before": 90, "text": "x" },
            { "atMs": 1, "text": "y" },
        ]);
        assert_eq!(texts(&broken), ["short"]);
    }
}
