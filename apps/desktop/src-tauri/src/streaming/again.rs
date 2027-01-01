//! A dictation that could not be transcribed is tried once more, for whoever
//! waits for its text. It ends like any other: what stays of it is what the
//! user keeps of a dictation. Until its text is there it is in the library, and
//! it stays there as it was when the user gives up, or when nothing is heard.

use super::*;

/// Makes the text of the recording `id`, which failed, as it would have been
/// made at once.
pub fn try_again(
    app: &tauri::AppHandle,
    id: &str,
    language: Option<String>,
    model_path: Option<String>,
    provider: Option<String>,
    model: Option<String>,
) -> Result<Finished, String> {
    cancelled::wait_for_end(id);
    let keep = options().keep;
    let abandoned = Arc::new(AtomicBool::new(false));
    FINISHING
        .lock()
        .map_err(|_| "Speech engine unavailable")?
        .push(Finishing {
            again: true,
            ..Finishing::new(id, Source::Dictation, keep, &abandoned)
        });
    let result = transcribe(
        app, id, keep, language, model_path, provider, model, abandoned,
    );
    has_ended(app, id);
    result
}

#[allow(clippy::too_many_arguments)] // They are the choices of the user.
fn transcribe(
    app: &tauri::AppHandle,
    id: &str,
    keep: Keep,
    language: Option<String>,
    model_path: Option<String>,
    provider: Option<String>,
    model: Option<String>,
    abandoned: Arc<AtomicBool>,
) -> Result<Finished, String> {
    let directory = local_history::directory(app)?;
    let _hold = compact_audio::hold(id);
    let sound = compact_audio::audio_file(&directory, id).ok_or(compact_audio::GONE)?;
    // Its time begins anew: it must not be over in the middle of this.
    forget_after(app, id, keep.wait_for_retry());
    let start_words =
        local_history::read_record(&directory, id).and_then(|record| record.local.start_words);
    let asked = Instant::now();
    // Like the language and the model, as the user wants it now.
    let in_english = is_translated(Some(true), None, false) && options().in_english;
    let made = transcriber(
        app,
        language,
        model_path,
        provider,
        model,
        Utterance::Dictation,
        in_english,
    )
    .and_then(|(transcribe, took_over)| {
        transcribe_saved(
            &sound,
            silence_of_dictations(),
            cancelled::until_abandoned(spoken_start::without(start_words, transcribe), abandoned),
            partial_sink(app, id),
        )
        .map(|outcome| (outcome, took_over.happened()))
    });
    if !cancelled::can_be_saved(id) {
        return Err(INTERRUPTED.into());
    }
    let (keep, page_gone) = keep_by_now(id, keep);
    let (outcome, took_over) = match made {
        Ok(made) => made,
        Err(error) if keep == Keep::Secret => {
            remove_all_of(app, id)?;
            return Err(error);
        }
        Err(error) => {
            return local_history::change_record(
                app,
                id,
                || None,
                |record| record.error = Some(error.clone()),
            )?
            .map_or_else(
                || Err(local_history::NOT_IN_LIBRARY.into()),
                |()| Err(error),
            );
        }
    };
    note_end(Source::Dictation, &outcome, asked.elapsed());
    let stays = stays_after(&outcome, keep, page_gone);
    if stays == Stays::Nothing {
        remove_all_of(app, id)?;
        let mut forgotten = local_history::Capture::default();
        return finished_with_gaps(&mut forgotten, outcome).map(|done| Finished {
            result: WhisperResult {
                capture_id: None,
                ..done.result
            },
            not_kept: true,
            took_over,
            ..done
        });
    }
    // Read again now: a change that came through sync while this ran stays,
    // and one that the user deleted meanwhile stays deleted.
    let result = local_history::change_record(
        app,
        id,
        || None,
        |record| {
            let done = note(record, outcome, keep, stays);
            record.local.took_over = took_over.then_some(true);
            done
        },
    )?
    .unwrap_or_else(|| Err(local_history::NOT_IN_LIBRARY.into()));
    if stays == Stays::Text {
        remove_sound(&directory, id);
    }
    let waits = stays == Stays::Waits;
    forget_after(app, id, keep.wait_for_retry().filter(|_| waits));
    result.map(|done| Finished { took_over, ..done })
}

/// The user no longer waits for it: it stays in the library as it was. Once its
/// text is there, it ends as it would have.
pub(super) fn give_up(one: &mut Finishing) {
    if one.stage == Stage::Transcribing {
        one.stage = Stage::Cancelled;
        one.abandoned.store(true, Ordering::SeqCst);
    }
}

/// Silence is no text: perhaps it was not heard well, so it waits on.
fn stays_after(outcome: &Outcome, keep: Keep, page_gone: bool) -> Stays {
    let understood = outcome.error.is_none() && !outcome.text.trim().is_empty();
    what_stays(keep, understood, page_gone)
}

/// Writes down what came of the try.
fn note(
    record: &mut local_history::Capture,
    outcome: Outcome,
    keep: Keep,
    stays: Stays,
) -> Result<Finished, String> {
    let before = record.error.take();
    let result = finished_with_gaps(record, outcome);
    if stays == Stays::Waits {
        record.error = record
            .error
            .take()
            .or(before)
            .or_else(|| Some(INTERRUPTED.into()));
        if keep == Keep::Nothing {
            // Without its text, it is not sent to the other devices either.
            record.transcript = None;
            record.segments.clear();
        }
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    fn outcome(text: &str, error: Option<&str>) -> Outcome {
        Outcome {
            text: text.into(),
            segments: vec![],
            language: Some("en".into()),
            languages: vec![],
            in_english: false,
            error: error.map(Into::into),
            duration_ms: 2_000,
        }
    }

    fn failed() -> local_history::Capture {
        local_history::Capture {
            error: Some("The model is missing.".into()),
            ..begun("17-1", 17, None, None, Some(true))
        }
    }

    #[test]
    fn it_ends_as_the_user_keeps_dictations() {
        let ends = |keep| stays_after(&outcome("Hello.", None), keep, false);
        assert_eq!(ends(Keep::All), Stays::Everything);
        assert_eq!(ends(Keep::Text), Stays::Text);
        assert_eq!(ends(Keep::Nothing), Stays::Nothing);
        assert_eq!(ends(Keep::Secret), Stays::Nothing);
        for keep in [Keep::All, Keep::Text, Keep::Nothing] {
            for outcome in [
                outcome("", None),
                outcome(" ", None),
                outcome("Hel", Some("Out of memory.")),
            ] {
                assert_eq!(stays_after(&outcome, keep, false), Stays::Waits);
            }
        }
        // Nobody is left who got the text.
        assert_eq!(
            stays_after(&outcome("Hello.", None), Keep::Nothing, true),
            Stays::Waits
        );
    }

    #[test]
    fn given_up_it_stays_as_it_was() {
        let abandoned = Arc::new(AtomicBool::new(false));
        let entry = |id: &str| Finishing {
            again: true,
            ..Finishing::new(id, Source::Dictation, Keep::Nothing, &abandoned)
        };
        let mut late = entry("test-again-late");
        late.stage = Stage::Saving;
        give_up(&mut late);
        assert_eq!(late.stage, Stage::Saving);
        assert!(!abandoned.load(Ordering::SeqCst));

        let mut one = entry("test-again");
        give_up(&mut one);
        assert!(abandoned.load(Ordering::SeqCst));
        FINISHING.lock().unwrap().push(one);
        // Neither its record nor its sound is touched then.
        assert!(!cancelled::can_be_saved("test-again"));
        FINISHING
            .lock()
            .unwrap()
            .retain(|one| one.id != "test-again");
    }

    #[test]
    fn it_is_done_once_it_has_a_text() {
        let mut record = failed();
        let done = note(
            &mut record,
            outcome("Hello.", None),
            Keep::Text,
            Stays::Text,
        );
        assert_eq!(done.unwrap().result.text, "Hello.");
        assert_eq!(record.error, None);
        assert_eq!(record.transcript.as_deref(), Some("Hello."));
        assert_eq!(record.duration_ms, 2_000);
    }

    #[test]
    fn it_keeps_its_error_when_nothing_is_heard() {
        let mut record = failed();
        let done = note(&mut record, outcome("", None), Keep::All, Stays::Waits);
        assert_eq!(done.unwrap().result.text, "");
        assert_eq!(record.error.as_deref(), Some("The model is missing."));
    }

    #[test]
    fn a_part_of_its_text_is_kept_only_where_a_text_is() {
        for (keep, kept) in [(Keep::Text, Some("Hel")), (Keep::Nothing, None)] {
            let mut record = failed();
            let part = outcome("Hel", Some("Out of memory."));
            let done = note(&mut record, part, keep, Stays::Waits).unwrap();
            assert_eq!(done.problem.as_deref(), Some("Out of memory."));
            assert_eq!(record.transcript.as_deref(), kept, "{keep:?}");
            assert_eq!(record.error.as_deref(), Some("Out of memory."));
        }
    }
}
