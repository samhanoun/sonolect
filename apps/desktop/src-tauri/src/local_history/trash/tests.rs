use super::*;

const DAY: u64 = 86_400_000;
const NOW: u64 = 1_800_000_000_000;

fn at(t: u64) -> Hlc {
    Hlc {
        t,
        c: 0,
        d: "desk".into(),
    }
}

/// A library with sync turned on.
fn synced(folder: &Path) -> Library {
    let library = Library {
        captures: folder.join("captures"),
        trash: folder.join("trash"),
        sync: Some(folder.join("sync")),
    };
    fs::create_dir_all(&library.captures).unwrap();
    fs::create_dir_all(folder.join("sync/state")).unwrap();
    fs::write(
        folder.join("sync/state/meta.json"),
        r#"{"deviceId":"desk","clock":{"t":5,"c":0,"d":"desk"}}"#,
    )
    .unwrap();
    library
}

fn recording(library: &Library, id: &str) -> Capture {
    let mut capture = Capture {
        id: id.into(),
        created_at_ms: NOW - DAY,
        duration_ms: 1_000,
        transcript: Some("Meet Ada at noon.".into()),
        hlc: library.sync.is_some().then(|| at(20)),
        ..Default::default()
    };
    capture.local.app = Some("Mail".into());
    store(&library.captures, &capture).unwrap();
    fs::write(library.captures.join(format!("{id}.opus")), b"sound").unwrap();
    capture
}

fn names(directory: &Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(directory)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| entry.path().is_file())
        .map(|entry| entry.file_name().into_string().unwrap())
        .collect();
    names.sort();
    names
}

fn deletes(folder: &Path) -> Value {
    fs::read(folder.join("sync/deletes.json"))
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

#[test]
fn a_deleted_recording_comes_back_whole_with_its_sound() {
    let folder = tempfile::tempdir().unwrap();
    let library = Library::at(folder.path());
    let before = recording(&library, "1-1");
    fs::write(folder.path().join("1-1.you.opus"), b"mine").unwrap();
    fs::write(folder.path().join("1-1.opus.tmp"), b"half").unwrap();

    library.throw_away("1-1", NOW).unwrap();
    assert!(names(folder.path()).is_empty());
    assert_eq!(
        names(&library.trash),
        ["1-1.json", "1-1.opus", "1-1.you.opus"]
    );
    // Neither the list nor the search finds it.
    let listed = list_directory(folder.path(), &[], &mut Shelf::default()).unwrap();
    assert!(listed.is_empty());

    library.restore("1-1", NOW + 5).unwrap();
    assert!(names(&library.trash).is_empty());
    assert_eq!(
        names(folder.path()),
        ["1-1.json", "1-1.opus", "1-1.you.opus"]
    );
    let after = read_record(folder.path(), "1-1").unwrap();
    assert_eq!(
        after,
        Capture {
            updated_at_ms: Some(NOW + 5),
            ..before
        }
    );
    assert_eq!(library.restore("1-1", NOW), Err(NOT_IN_TRASH.into()));
}

#[test]
fn after_seven_days_it_is_gone_for_good() {
    let folder = tempfile::tempdir().unwrap();
    let library = Library::at(folder.path());
    recording(&library, "1-1");
    library.throw_away("1-1", NOW).unwrap();
    library.tidy_trash(NOW + DAYS * DAY - 1);
    assert_eq!(list(&library.trash).len(), 1);
    library.tidy_trash(NOW + DAYS * DAY);
    assert!(names(&library.trash).is_empty());
}

#[test]
fn the_seven_days_end_while_the_app_goes_on_running() {
    let folder = tempfile::tempdir().unwrap();
    let library = Library::at(folder.path());
    recording(&library, "1-1");
    library.throw_away("1-1", NOW).unwrap();
    // Once a day here, for ten days in which nobody opens the trash.
    let mut left = vec![];
    keep_looking(Duration::ZERO, || {
        library.tidy_trash(NOW + left.len() as u64 * DAY);
        left.push(names(&library.trash).len());
        left.len() < 10
    });
    assert_eq!(left, [[2; 7].as_slice(), &[0; 3]].concat());
}

#[test]
fn a_text_that_can_be_put_back_or_a_summary_is_worth_keeping() {
    let folder = tempfile::tempdir().unwrap();
    let library = Library::at(folder.path());
    let change = |id: &str, change: fn(&mut Capture)| {
        let mut capture = recording(&library, id);
        capture.transcript = Some(String::new());
        change(&mut capture);
        store(folder.path(), &capture).unwrap();
    };
    let before = |text: &str| Previous {
        transcript: text.into(),
        ..Default::default()
    };
    let nothing = before(" ");
    assert!(nothing.says_nothing());
    // Transcribed again, and not a word was heard then.
    change("1-1", |capture| {
        capture.local.previous = Some(Previous {
            older: Some(Box::new(Previous {
                refined_text: Some("Meet Ada.".into()),
                ..Default::default()
            })),
            ..Default::default()
        });
    });
    change("2-1", |capture| {
        capture.extra.insert("summary".into(), Value::Null);
    });
    change("3-1", |capture| capture.refined_text = Some("Hi.".into()));
    change("4-1", |capture| {
        capture.local.previous = Some(Previous::default());
    });
    assert_eq!(library.purge_sounds(0, NOW + DAY, &[]), Ok(4));
    assert_eq!(names(folder.path()), ["1-1.json", "2-1.json", "3-1.json"]);
    library.throw_away("1-1", NOW).unwrap();
    assert_eq!(names(&library.trash), ["1-1.json"]);
    library.limit_trashed_sounds(cutoff(0, NOW + DAY)).unwrap();
    assert_eq!(names(&library.trash), ["1-1.json"]);
}

#[test]
fn a_failed_dictation_that_has_a_text_since_goes_there_without_its_sound() {
    let folder = tempfile::tempdir().unwrap();
    let library = Library::at(folder.path());
    let mut failed = recording(&library, "2-1");
    failed.transcript = None;
    failed.error = Some("The model is missing.".into());
    store(folder.path(), &failed).unwrap();
    for id in ["1-1", "3-1"] {
        recording(&library, id);
    }
    let stays = |record: Option<&Capture>| match record {
        Some(record) if record.id == "3-1" => Stays::Everything,
        Some(record) if record.error.is_none() => Stays::Text,
        _ => Stays::Nothing,
    };
    for id in ["1-1", "2-1", "3-1"] {
        library.delete_waiting(id, stays, NOW).unwrap();
    }
    assert!(names(folder.path()).is_empty());
    assert_eq!(names(&library.trash), ["1-1.json", "3-1.json", "3-1.opus"]);
}

#[test]
fn the_users_own_limits_hold_in_the_trash() {
    let folder = tempfile::tempdir().unwrap();
    let library = Library::at(folder.path());
    recording(&library, "1-1");
    let mut favourite = recording(&library, "2-1");
    favourite.pinned = Some(true);
    store(folder.path(), &favourite).unwrap();
    let mut unheard = recording(&library, "3-1");
    unheard.transcript = None;
    store(folder.path(), &unheard).unwrap();
    for id in ["1-1", "2-1", "3-1"] {
        library.throw_away(id, NOW).unwrap();
    }
    // The sound goes first; what was never understood goes with it.
    library.limit_trashed_sounds(cutoff(2, NOW)).unwrap();
    assert_eq!(names(&library.trash).len(), 6);
    library.limit_trashed_sounds(cutoff(0, NOW)).unwrap();
    assert_eq!(names(&library.trash), ["1-1.json", "2-1.json", "2-1.opus"]);
    library.limit_trash(2, NOW).unwrap();
    assert_eq!(list(&library.trash).len(), 2);
    library.limit_trash(1, NOW + 1).unwrap();
    let left = list(&library.trash);
    assert_eq!(left.len(), 1);
    assert_eq!(left[0].id, "2-1");
}

#[test]
fn what_says_nothing_does_not_go_there() {
    let folder = tempfile::tempdir().unwrap();
    let library = Library::at(folder.path());
    let empty = Capture {
        id: "1-1".into(),
        ..Default::default()
    };
    store(folder.path(), &empty).unwrap();
    library.throw_away("1-1", NOW).unwrap();
    assert!(names(folder.path()).is_empty() && names(&library.trash).is_empty());
}

#[test]
fn a_crash_between_two_steps_loses_nothing() {
    let folder = tempfile::tempdir().unwrap();
    let library = Library::at(folder.path());
    let record = recording(&library, "1-1");
    let begun = |restoring| Trashed {
        deleted_at_ms: NOW,
        version: None,
        restoring,
        capture: record.clone(),
    };
    // Deleting: the note is in the trash already, its sound is not.
    write(&library.trash, "1-1", &begun(false)).unwrap();
    library.tidy_trash(NOW);
    assert!(names(folder.path()).is_empty());
    assert_eq!(names(&library.trash), ["1-1.json", "1-1.opus"]);

    // Restoring: the sound is back already, the record is not.
    write(&library.trash, "1-1", &begun(true)).unwrap();
    move_sound(&library.trash, folder.path(), "1-1").unwrap();
    library.tidy_trash(NOW + 9 * DAY);
    assert_eq!(names(folder.path()), ["1-1.json", "1-1.opus"]);
    assert!(names(&library.trash).is_empty());

    // Restoring: everything is back, and the trash still has its note.
    write(&library.trash, "1-1", &begun(true)).unwrap();
    library.tidy_trash(NOW);
    assert_eq!(names(folder.path()), ["1-1.json", "1-1.opus"]);
    assert!(names(&library.trash).is_empty());
}

#[test]
fn the_other_devices_are_told_at_once_and_told_again_when_it_is_restored() {
    let folder = tempfile::tempdir().unwrap();
    let library = synced(folder.path());
    recording(&library, "1-1");
    library.throw_away("1-1", NOW).unwrap();
    let told: Hlc = serde_json::from_value(deletes(folder.path())["1-1"]["deletedAt"].clone())
        .expect("the delete waits for the sync");
    assert!(told.order(&at(20)).is_gt());

    library.restore("1-1", NOW).unwrap();
    assert!(deletes(folder.path()).get("1-1").is_none());
    let restored = read_record(&library.captures, "1-1").unwrap();
    assert!(restored.hlc.unwrap().order(&told).is_gt());
}

fn came(id: &str, text: &str, hlc: Hlc) -> Capture {
    Capture {
        id: id.into(),
        created_at_ms: NOW - DAY,
        duration_ms: 1_000,
        transcript: Some(text.into()),
        hlc: Some(hlc),
        ..Default::default()
    }
}

#[test]
fn what_is_in_the_trash_does_not_come_back_through_sync_by_itself() {
    let folder = tempfile::tempdir().unwrap();
    let library = synced(folder.path());
    recording(&library, "1-1");
    library.throw_away("1-1", NOW).unwrap();
    let absent = Expected {
        exists: false,
        hlc: None,
    };
    let old = came("1-1", "Meet Ada at noon.", at(20));
    assert_eq!(
        library.upsert_synced(old, Some(&absent), &[]),
        Ok(Applied::Skipped)
    );
    assert!(read_record(&library.captures, "1-1").is_none());

    // Somebody wrote in it on the phone after that: it wins, with its sound.
    let new = came("1-1", "Meet Ada at one.", at(NOW + 60_000));
    assert_eq!(
        library.upsert_synced(new, Some(&absent), &[]),
        Ok(Applied::Written)
    );
    assert!(names(&library.trash).is_empty());
    assert_eq!(names(&library.captures), ["1-1.json", "1-1.opus"]);
    let back = read_record(&library.captures, "1-1").unwrap();
    assert_eq!(back.transcript.as_deref(), Some("Meet Ada at one."));
    // What only this device knows is there again as well.
    assert_eq!(back.local.app.as_deref(), Some("Mail"));
}

#[test]
fn a_delete_from_another_device_can_be_taken_back_here() {
    let folder = tempfile::tempdir().unwrap();
    let library = synced(folder.path());
    recording(&library, "1-1");
    let there = Expected {
        exists: true,
        hlc: Some(at(20)),
    };
    let deleted = at(NOW + 90_000);
    assert_eq!(
        library.delete_synced("1-1", &there, Some(deleted.clone()), &[]),
        Ok(Applied::Written)
    );
    // They know it already.
    assert!(deletes(folder.path()).get("1-1").is_none());
    assert_eq!(names(&library.trash), ["1-1.json", "1-1.opus"]);
    library.restore("1-1", NOW).unwrap();
    let restored = read_record(&library.captures, "1-1").unwrap();
    assert!(restored.hlc.unwrap().order(&deleted).is_gt());
}

#[test]
fn a_recording_deleted_while_sync_was_off_stays_deleted_when_it_is_turned_on() {
    let folder = tempfile::tempdir().unwrap();
    let library = Library::at(folder.path());
    recording(&library, "1-1");
    library.throw_away("1-1", NOW).unwrap();
    let absent = Expected {
        exists: false,
        hlc: None,
    };
    let upsert = |t| library.upsert_synced(came("1-1", "Hi.", at(t)), Some(&absent), &[]);
    assert_eq!(upsert(NOW - 5), Ok(Applied::Skipped));
    assert_eq!(upsert(NOW + 5), Ok(Applied::Written));
}

#[test]
fn emptying_it_takes_everything_and_leaves_the_library() {
    let folder = tempfile::tempdir().unwrap();
    let library = Library::at(folder.path());
    recording(&library, "1-1");
    recording(&library, "2-1");
    library.throw_away("1-1", NOW).unwrap();
    fs::write(library.trash.join("9-1.json"), b"not to be read").unwrap();
    write(
        &notes_in(&library.trash),
        "n1",
        &TrashedNote {
            deleted_at_ms: NOW,
            note: Note::default(),
        },
    )
    .unwrap();
    library.empty_trash().unwrap();
    assert!(names(&library.trash).is_empty());
    assert!(names(&notes_in(&library.trash)).is_empty());
    assert_eq!(names(folder.path()), ["2-1.json", "2-1.opus"]);
}

#[cfg(target_os = "windows")]
#[test]
fn what_cannot_be_deleted_does_not_keep_the_rest() {
    use windows_sys::Win32::Storage::FileSystem::FILE_SHARE_READ;
    let folder = tempfile::tempdir().unwrap();
    let library = Library::at(folder.path());
    for id in ["1-1", "2-1", "3-1"] {
        recording(&library, id);
        library.throw_away(id, NOW).unwrap();
    }
    let open = super::super::tests::held(library.trash.join("2-1.opus"), FILE_SHARE_READ);
    assert!(library.limit_trash(0, NOW + DAY).is_err());
    assert!(names(&library.trash)
        .iter()
        .all(|name| name.starts_with("2-1")));
    recording(&library, "4-1");
    library.throw_away("4-1", NOW).unwrap();
    assert!(library.empty_trash().is_err());
    // It is still listed, and goes with the next try.
    assert_eq!(names(&library.trash), ["2-1.json", "2-1.opus"]);
    drop(open);
    library.empty_trash().unwrap();
    assert!(names(&library.trash).is_empty());
}

#[test]
fn a_note_goes_there_too_and_comes_back() {
    let folder = tempfile::tempdir().unwrap();
    let (notes, trash) = (folder.path().join("notes"), folder.path().join("trash"));
    fs::create_dir(&notes).unwrap();
    let note = |id: &str, text: &str| Note {
        id: id.into(),
        text: text.into(),
        created_at_ms: 1,
        updated_at_ms: 2,
        ..Default::default()
    };
    write_note(&notes, &note("n1", "Milk")).unwrap();
    write_note(&notes, &note("n2", " ")).unwrap();
    for id in ["n1", "n2", "gone"] {
        throw_note_away(&notes, &trash, id, NOW).unwrap();
    }
    assert!(names(&notes).is_empty());
    let shown = list(&trash);
    assert_eq!(shown.len(), 1);
    assert_eq!(shown[0].kind.as_deref(), Some("note"));
    assert_eq!(shown[0].text, "Milk");

    restore_note(&notes, &trash, "n1").unwrap();
    assert_eq!(read_notes(&notes).unwrap(), [note("n1", "Milk")]);
    assert!(list(&trash).is_empty());
}

#[test]
fn a_note_that_is_copied_in_again_leaves_the_one_the_user_changed_in_the_trash() {
    let folder = tempfile::tempdir().unwrap();
    let (notes, trash) = (folder.path().join("notes"), folder.path().join("trash"));
    fs::create_dir(&notes).unwrap();
    let file = format!("folder-{}", "a".repeat(32));
    let note = |text: &str, tags: &[&str]| Note {
        id: file.clone(),
        text: text.into(),
        tags: tags.iter().map(ToString::to_string).collect(),
        ..Default::default()
    };
    let copied_in_after = |deleted: &Note| {
        write_note(&notes, deleted).unwrap();
        throw_note_away(&notes, &trash, &file, NOW).unwrap();
        keep_beside(&trash, &note("Plan", &[])).unwrap();
        write_note(&notes, &note("Plan", &[])).unwrap();
        forget_note(&trash, &file);
        list(&trash)
    };
    let kept = copied_in_after(&note("Plan, and an hour of work", &["work"]));
    assert_eq!(kept.len(), 1);
    assert_eq!(kept[0].text, "Plan, and an hour of work");
    assert_eq!(kept[0].deleted_at_ms, NOW);

    // Both can be there, and what is the user's is as it was.
    restore_note(&notes, &trash, &kept[0].id).unwrap();
    assert!(list(&trash).is_empty());
    let mut both = read_notes(&notes).unwrap();
    both.sort_by_key(|note| note.text.len());
    assert_eq!(both[0], note("Plan", &[]));
    assert_eq!(both[1].text, "Plan, and an hour of work");
    assert_eq!(both[1].tags, ["work"]);

    // A tag is the user's as well. A copy as it came is not kept twice.
    let tagged = copied_in_after(&note("Plan", &["work"]));
    assert_eq!(tagged.len(), 1);
    assert_eq!(copied_in_after(&note("Plan", &[])), tagged);
}

#[test]
fn what_is_shown_is_only_the_beginning() {
    let folder = tempfile::tempdir().unwrap();
    let library = Library::at(folder.path());
    let mut long = recording(&library, "1-1");
    long.transcript = Some("word ".repeat(9_000));
    store(folder.path(), &long).unwrap();
    library.throw_away("1-1", NOW).unwrap();
    let shown = &list(&library.trash)[0];
    assert_eq!(shown.text.chars().count(), OPENING_CHARS);
    assert_eq!(shown.app.as_deref(), Some("Mail"));
    assert!(shown.has_audio && shown.bytes > 45_000);
}
