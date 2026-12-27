//! The summary of a recording. The page makes it and knows what is in it; here
//! it is kept with the recording, among the fields that note/1 does not name.
//! So it goes wherever the recording goes: into the trash, to the other
//! devices, and away with it.
use super::*;

const FIELD: &str = "summary";
/// Far more than the summary of the longest call.
const MAX_BYTES: usize = 400_000;

fn keep(record: &mut Capture, summary: Option<Value>) {
    match summary {
        Some(summary) => record.extra.insert(FIELD.into(), summary),
        None => record.extra.remove(FIELD),
    };
}

pub(super) fn is_kept(record: &Capture) -> bool {
    record.extra.contains_key(FIELD)
}

fn checked(summary: Value) -> Result<Value, String> {
    if !summary.is_object() {
        return Err("This is no summary.".into());
    }
    if summary.to_string().len() > MAX_BYTES {
        return Err("This summary is too long to save.".into());
    }
    Ok(summary)
}

/// Saves the summary of a recording, or removes it when there is none.
#[tauri::command(async)]
pub fn save_summary(
    app: tauri::AppHandle,
    id: String,
    summary: Option<Value>,
) -> Result<(), String> {
    valid_id(&id)?;
    let summary = summary.map(checked).transpose()?;
    let library = Library::open(&app)?;
    let (_, changed) = library
        .change(&id, || None, |record| keep(record, summary))?
        .ok_or(NOT_IN_LIBRARY)?;
    if changed {
        changed_here(&app, &library);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_summary_stays_when_the_text_changes_and_goes_when_asked() {
        let folder = tempfile::tempdir().unwrap();
        let library = Library::at(folder.path());
        let mut record = Capture {
            id: "1-1".into(),
            transcript: Some("We ship on Monday.".into()),
            ..Default::default()
        };
        store(folder.path(), &record).unwrap();
        let summary = json!({ "template": "meeting", "sections": { "tasks": ["Ship it"] } });
        library
            .change("1-1", || None, |record| keep(record, Some(summary.clone())))
            .unwrap();
        record = read_record(folder.path(), "1-1").unwrap();
        assert_eq!(record.extra["summary"], summary);

        update_record(&library, "1-1", "We ship on Friday.".into(), vec![], None).unwrap();
        record = read_record(folder.path(), "1-1").unwrap();
        assert_eq!(record.extra["summary"], summary);

        library
            .change("1-1", || None, |record| keep(record, None))
            .unwrap();
        record = read_record(folder.path(), "1-1").unwrap();
        assert!(record.extra.is_empty());
    }

    #[test]
    fn only_a_summary_of_some_size_is_saved() {
        assert!(checked(json!({ "madeAtMs": 1 })).is_ok());
        assert!(checked(json!("text")).is_err());
        assert!(checked(json!({ "text": "a".repeat(MAX_BYTES) })).is_err());
    }
}
