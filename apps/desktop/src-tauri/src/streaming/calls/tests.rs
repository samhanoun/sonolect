//! Calls made of two voices that never were: each side is a list of sounds
//! with the time at which they came in.

use super::{
    echo::tests::{voice, yes},
    sides::{side_file, Ear},
    *,
};
use std::sync::atomic::AtomicUsize;

const RATE: usize = SAMPLE_RATE as usize;
const HALF: usize = RATE / 2;

fn silence(seconds: f32) -> Vec<i16> {
    vec![0; (seconds * RATE as f32) as usize]
}

fn names() -> Sides {
    Sides {
        you: "You".into(),
        others: "Others".into(),
    }
}

/// Answers each piece with one segment, numbered as they come.
fn engine(name: &'static str, pieces: &Arc<AtomicUsize>) -> Transcriber {
    let pieces = Arc::clone(pieces);
    Box::new(move |samples| {
        let number = pieces.fetch_add(1, Ordering::SeqCst) + 1;
        Ok(WhisperResult {
            text: format!("{name} {number}"),
            segments: vec![WhisperSegment {
                start_ms: 0,
                end_ms: samples.len() as u64 * 1000 / SAMPLE_RATE,
                text: format!("{name} {number}"),
                ..Default::default()
            }],
            language: Some("en".into()),
            ..Default::default()
        })
    })
}

fn ear(transcribe: Transcriber) -> Ear {
    Ear {
        transcribe,
        on_partial: Box::new(|_, _| {}),
    }
}

fn listener(transcribe: Transcriber) -> Listener {
    Listener {
        ear: ear(transcribe),
        preview: None,
    }
}

/// The pieces each engine got: of the user and of the others.
type Counts = [Arc<AtomicUsize>; 2];

fn begin(folder: &Path, id: &str, longest: Duration) -> (TwoSides, Counts) {
    let counts = Counts::default();
    let sides = TwoSides::begin(
        folder,
        id,
        listener(engine("mine", &counts[0])),
        listener(engine("theirs", &counts[1])),
        0,
        longest,
        &Arc::default(),
    )
    .unwrap();
    (sides, counts)
}

const LONG: Duration = Duration::from_secs(4 * 3600);

/// Plays two sounds of the same length into a call, half a second at a time.
/// `None` is a side that gives nothing at all.
fn play(sides: &mut TwoSides, from: f32, you: Option<&[i16]>, others: Option<&[i16]>) -> Duration {
    let length = you.or(others).map_or(0, <[i16]>::len);
    let mut now = Duration::from_secs_f32(from);
    for at in (0..length).step_by(HALF) {
        now += Duration::from_millis(500);
        let piece = |sound: &[i16]| sound[at..(at + HALF).min(sound.len())].to_vec();
        for (side, sound) in [(Side::Others, others), (Side::You, you)] {
            if let Some(sound) = sound {
                sides
                    .add_at(now, side, PcmFormat::SPEECH, &piece(sound))
                    .unwrap();
            }
        }
        sides.keep_up(now).unwrap();
    }
    now
}

fn sound_of(folder: &Path, name: &str) -> Vec<i16> {
    hound::WavReader::open(folder.join(name))
        .unwrap()
        .samples::<i16>()
        .map(Result::unwrap)
        .collect()
}

fn said(outcome: &Outcome) -> Vec<(u64, &str, &str)> {
    outcome
        .segments
        .iter()
        .map(|segment| {
            (
                segment.start_ms / 1000,
                segment.speaker.as_deref().unwrap_or("nobody"),
                segment.extra["track"].as_str().unwrap(),
            )
        })
        .collect()
}

/// Who spoke, one after the other. How many pieces it took is not looked at.
fn turns(outcome: &Outcome) -> Vec<&str> {
    let mut names: Vec<_> = said(outcome).iter().map(|(_, name, _)| *name).collect();
    names.dedup();
    names
}

/// The others from 0 to 4 s and from 10 to 14 s, the user from 5 to 9 s.
fn taking_turns() -> (Vec<i16>, Vec<i16>) {
    let others = [voice(4.0, 1), silence(6.0), voice(4.0, 3), silence(1.0)].concat();
    let you = [silence(5.0), voice(4.0, 2), silence(6.0)].concat();
    (you, others)
}

#[test]
fn both_sides_are_one_text_in_the_order_it_was_said() {
    let folder = tempfile::tempdir().unwrap();
    let (mut sides, _) = begin(folder.path(), "1-1", LONG);
    let (you, others) = taking_turns();
    let end = play(&mut sides, 0.0, Some(&you), Some(&others));
    let outcome = sides.finish_at(end, &names()).unwrap();
    assert_eq!(outcome.error, None);
    assert_eq!(outcome.duration_ms, 15_000);
    let said = said(&outcome);
    assert_eq!(turns(&outcome), ["Others", "You", "Others"], "{said:?}");
    // The silence before a sentence is no part of it.
    let mine = said.iter().find(|(_, name, _)| *name == "You").unwrap();
    assert_eq!((mine.0, mine.2), (5, "you"));
    assert!(outcome.text.contains('\n'));
    // Both sides are as long as the call, sample for sample.
    for (side, sound) in [("you", &you), ("others", &others)] {
        assert_eq!(&sound_of(folder.path(), &format!("1-1.{side}.wav")), sound);
    }
}

#[test]
fn one_side_that_gives_nothing_does_not_stop_the_other() {
    let folder = tempfile::tempdir().unwrap();
    // No sound plays on the computer, not even silence.
    let (mut sides, counts) = begin(folder.path(), "2-1", LONG);
    let you = [voice(4.0, 2), silence(1.0)].concat();
    let end = play(&mut sides, 0.0, Some(&you), None);
    let others = sides.others.state(end);
    assert!(!others.heard);
    assert_eq!(others.dead_ms, 5_000);
    assert!(sides.you.state(end).heard);
    let outcome = sides.finish_at(end, &names()).unwrap();
    assert!(said(&outcome).iter().all(|(_, _, track)| *track == "you"));
    assert_eq!(counts[1].load(Ordering::SeqCst), 0);
    assert_eq!(
        sound_of(folder.path(), "2-1.others.wav"),
        vec![0; 5 * RATE],
        "silent, and as long as the call"
    );
}

#[test]
fn a_side_that_comes_back_is_at_the_right_time() {
    let folder = tempfile::tempdir().unwrap();
    let (mut sides, _) = begin(folder.path(), "3-1", LONG);
    let first = voice(3.0, 2);
    let end = play(&mut sides, 0.0, Some(&first), Some(&silence(3.0)));
    // The microphone is unplugged for four seconds.
    let end = play(&mut sides, end.as_secs_f32(), None, Some(&silence(4.0)));
    // And comes back as another one, at another rate.
    let format = PcmFormat::new(48_000, 1).unwrap();
    let loud: Vec<i16> = voice(1.5, 4);
    let end = end + Duration::from_millis(500);
    sides.add_at(end, Side::You, format, &loud).unwrap();
    let end = end + Duration::from_millis(500);
    sides.finish_at(end, &names()).unwrap();
    let you = sound_of(folder.path(), "3-1.you.wav");
    assert_eq!(you.len(), 8 * RATE);
    assert_eq!(you[..3 * RATE], first);
    assert!(you[3 * RATE..7 * RATE].iter().all(|sample| *sample == 0));
    assert!(you[7 * RATE..7 * RATE + HALF]
        .iter()
        .any(|sample| *sample != 0));
}

#[test]
fn the_others_in_the_loudspeaker_are_written_down_once() {
    let folder = tempfile::tempdir().unwrap();
    let (mut sides, counts) = begin(folder.path(), "4-1", LONG);
    let (you, others) = taking_turns();
    // A third as loud, an eighth of a second later.
    let mic: Vec<i16> = (0..you.len())
        .map(|at| {
            let echo = at.checked_sub(RATE / 8).map_or(0, |at| others[at] / 3);
            you[at].saturating_add(echo)
        })
        .collect();
    let end = play(&mut sides, 0.0, Some(&mic), Some(&others));
    let outcome = sides.finish_at(end, &names()).unwrap();
    assert_eq!(turns(&outcome), ["Others", "You", "Others"]);
    // The engine was spared the echo.
    assert_eq!(counts[0].load(Ordering::SeqCst), 1);
}

/// A saved call: the others speak for so many seconds, and the microphone
/// hears them, `ahead` of their own line, with what the user says over them.
fn saved_with_loudspeakers(folder: &Path, id: &str, ahead: usize, user: &[i16]) {
    let others = voice(user.len() as f32 / RATE as f32, 41);
    let mic: Vec<i16> = (0..user.len())
        .map(|at| {
            let echo = others.get(at + ahead).copied().unwrap_or(0) / 3;
            user[at].saturating_add(echo)
        })
        .collect();
    fs::write(folder.join(format!("{id}.you.wav")), wav_bytes(&mic)).unwrap();
    fs::write(folder.join(format!("{id}.others.wav")), wav_bytes(&others)).unwrap();
}

/// Transcribes it again. Returns what came of it, and how many pieces of the
/// microphone the engine got.
fn again(folder: &Path, id: &str) -> (Outcome, usize) {
    let counts = Counts::default();
    let outcome = sides::transcribe_saved_sides(
        folder,
        id,
        ear(engine("mine", &counts[0])),
        ear(engine("theirs", &counts[1])),
        &names(),
        &mut |_| Ok(()),
    )
    .unwrap();
    (outcome, counts[0].load(Ordering::SeqCst))
}

#[test]
fn a_yes_over_the_loudspeakers_is_heard_when_a_call_is_transcribed_again() {
    let folder = tempfile::tempdir().unwrap();
    let user = [silence(20.0), yes(0.3), silence(19.7)].concat();
    saved_with_loudspeakers(folder.path(), "4-2", 0, &user);
    let (outcome, pieces) = again(folder.path(), "4-2");
    assert_eq!(pieces, 1, "the engine gets the piece with the word only");
    assert!(turns(&outcome).contains(&"You"), "{:?}", said(&outcome));
}

#[test]
fn a_microphone_ahead_of_the_loudspeakers_is_still_their_echo() {
    let folder = tempfile::tempdir().unwrap();
    for (id, ahead) in [("4-3", 0.4), ("4-4", 0.6), ("4-5", 0.9)] {
        let ahead = (ahead * RATE as f32) as usize;
        saved_with_loudspeakers(folder.path(), id, ahead, &silence(40.0));
        let (outcome, pieces) = again(folder.path(), id);
        // Their last second of all is in the microphone only.
        assert!(pieces <= 1, "{pieces} pieces, {ahead} samples ahead");
        let mine = said(&outcome)
            .iter()
            .filter(|(_, name, _)| *name == "You")
            .count();
        assert!(mine <= 1, "{:?}", said(&outcome));
    }
}

#[test]
fn the_sound_right_after_a_piece_is_waited_for() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("4-6.others.wav");
    let sound = voice(2.0, 5);
    fs::write(&path, wav_bytes(&sound[..RATE])).unwrap();
    let complete = Arc::<AtomicBool>::default();
    let mut others = sides::others_so_far(&path, Some(Arc::clone(&complete))).unwrap();
    let writes = thread::spawn({
        let (path, rest) = (path.clone(), sound[RATE..].to_vec());
        move || {
            thread::sleep(2 * WAY_CHECK);
            let bytes: Vec<u8> = rest.iter().flat_map(|s| s.to_le_bytes()).collect();
            let mut file = File::options().append(true).open(path).unwrap();
            file.write_all(&bytes).unwrap();
        }
    });
    assert_eq!(others(0, 2 * RATE), sound);
    writes.join().unwrap();
    // Nothing more comes once the call has ended.
    complete.store(true, Ordering::SeqCst);
    let asked = Instant::now();
    assert_eq!(others(RATE as i64, 2 * RATE)[..RATE], sound[RATE..]);
    assert!(asked.elapsed() < Duration::from_secs(1));
}

#[test]
fn after_a_crash_both_sides_are_there_and_can_be_transcribed_again() {
    let folder = tempfile::tempdir().unwrap();
    let folder = folder.path();
    let (you, others) = taking_turns();
    {
        let (mut sides, _) = begin(folder, "5-1", LONG);
        play(&mut sides, 0.0, Some(&you), Some(&others));
        // Sonolect ends by force: nothing is finished, and the headers are
        // some seconds behind.
        std::mem::forget(sides);
    }
    assert!(has_sides(folder, "5-1"));
    assert_eq!(without_mix(folder), ["5-1"]);
    mix_if_missing(folder, "5-1").unwrap();
    assert_eq!(without_mix(folder), Vec::<String>::new());
    let both = sound_of(folder, "5-1.wav");
    assert_eq!(both.len(), 15 * RATE);
    assert_eq!(both[..4 * RATE], others[..4 * RATE]);
    assert_eq!(both[5 * RATE..9 * RATE], you[5 * RATE..9 * RATE]);
    assert_eq!(
        compact_audio::audio_file(folder, "5-1"),
        Some(folder.join("5-1.wav"))
    );

    let again = || {
        let counts = Counts::default();
        sides::transcribe_saved_sides(
            folder,
            "5-1",
            ear(engine("mine", &counts[0])),
            ear(engine("theirs", &counts[1])),
            &names(),
            &mut |_| Ok(()),
        )
        .unwrap()
    };
    let outcome = again();
    assert_eq!(outcome.duration_ms, 15_000);
    let first = said(&outcome).len();
    assert!(said(&outcome).iter().any(|(_, name, _)| *name == "You"));
    assert!(said(&outcome).iter().any(|(_, name, _)| *name == "Others"));

    // The same once its sides are compressed: only the sound to play is not.
    let done = compact_audio::compress_sides(folder).unwrap();
    assert_eq!((done.recordings, done.failed), (0, 0));
    assert!(done.bytes_freed > 0);
    for side in [Side::You, Side::Others] {
        assert!(compact_audio::is_compressed(
            &side_file(folder, "5-1", side).unwrap()
        ));
    }
    assert!(folder.join("5-1.wav").is_file());
    let outcome = again();
    assert_eq!(said(&outcome).len(), first);
    assert_eq!(outcome.duration_ms, 15_000);
}

#[test]
fn a_call_with_one_side_left_can_be_played_and_transcribed() {
    let folder = tempfile::tempdir().unwrap();
    let folder = folder.path();
    let sound = voice(4.0, 8);
    fs::write(folder.join("6-1.others.wav"), wav_bytes(&sound)).unwrap();
    mix_if_missing(folder, "6-1").unwrap();
    assert_eq!(sound_of(folder, "6-1.wav"), sound);
    let counts = Counts::default();
    let outcome = sides::transcribe_saved_sides(
        folder,
        "6-1",
        ear(engine("mine", &counts[0])),
        ear(engine("theirs", &counts[1])),
        &names(),
        &mut |_| Ok(()),
    )
    .unwrap();
    assert!(!outcome.segments.is_empty());
    assert_eq!(counts[0].load(Ordering::SeqCst), 0);
    // A recording that is no call is left alone.
    mix_if_missing(folder, "7-1").unwrap();
    assert!(!folder.join("7-1.wav").exists());
}

#[test]
fn stops_at_the_length_the_user_chose() {
    let folder = tempfile::tempdir().unwrap();
    let (mut sides, _) = begin(folder.path(), "8-1", Duration::from_secs(3));
    play(&mut sides, 0.0, Some(&voice(2.5, 1)), Some(&voice(2.5, 2)));
    let full = Duration::from_secs(3);
    for side in [Side::You, Side::Others] {
        assert_eq!(
            sides
                .add_at(full, side, PcmFormat::SPEECH, &voice(0.5, 3))
                .unwrap_err(),
            FULL
        );
    }
    let outcome = sides.finish_at(full, &names()).unwrap();
    assert_eq!(outcome.duration_ms, 3_000);
    assert!(!outcome.segments.is_empty());
}

#[test]
fn a_dictation_meanwhile_comes_first_in_the_engine() {
    // The others wait while somebody dictates, and lose nothing.
    let folder = tempfile::tempdir().unwrap();
    let counts = Counts::default();
    let dictation = Finishing::new("a-dictation", Source::Dictation, Keep::All, &Arc::default());
    FINISHING.lock().unwrap().push(dictation);
    let mut sides = TwoSides::begin(
        folder.path(),
        "9-1",
        listener(engine("mine", &counts[0])),
        listener(engine("theirs", &counts[1])),
        0,
        LONG,
        &Arc::default(),
    )
    .unwrap();
    let (you, others) = taking_turns();
    let end = play(&mut sides, 0.0, Some(&you), Some(&others));
    thread::sleep(4 * WAY_CHECK);
    assert_eq!(counts[0].load(Ordering::SeqCst), 0);
    assert_eq!(counts[1].load(Ordering::SeqCst), 0);
    FINISHING
        .lock()
        .unwrap()
        .retain(|one| one.id != "a-dictation");
    let outcome = sides.finish_at(end, &names()).unwrap();
    assert_eq!(turns(&outcome), ["Others", "You", "Others"]);
}

#[test]
fn a_call_nobody_waits_for_does_not_wait_for_a_dictation() {
    let folder = tempfile::tempdir().unwrap();
    let counts = Counts::default();
    FINISHING.lock().unwrap().push(Finishing::new(
        "a-long-dictation",
        Source::Dictation,
        Keep::All,
        &Arc::default(),
    ));
    let stopped = Arc::<AtomicBool>::default();
    let mut sides = TwoSides::begin(
        folder.path(),
        "9-2",
        listener(engine("mine", &counts[0])),
        listener(engine("theirs", &counts[1])),
        0,
        LONG,
        &stopped,
    )
    .unwrap();
    let (you, others) = taking_turns();
    let end = play(&mut sides, 0.0, Some(&you), Some(&others));
    let (done, is_done) = mpsc::channel();
    thread::spawn(move || {
        let _ = done.send(sides.finish_at(end, &names()));
    });
    assert!(is_done.recv_timeout(4 * WAY_CHECK).is_err());

    stopped.store(true, Ordering::SeqCst);
    let outcome = is_done.recv_timeout(Duration::from_secs(5));
    FINISHING
        .lock()
        .unwrap()
        .retain(|one| one.id != "a-long-dictation");
    let outcome = outcome.expect("it still waits").unwrap();
    assert_eq!(outcome.error.as_deref(), Some(INTERRUPTED));
    assert!(outcome.segments.is_empty());
}

#[test]
fn a_side_that_fails_keeps_the_text_of_the_other() {
    let folder = tempfile::tempdir().unwrap();
    let counts = Counts::default();
    let mut sides = TwoSides::begin(
        folder.path(),
        "10-1",
        listener(Box::new(|_| Err("no engine".into()))),
        listener(engine("theirs", &counts[1])),
        0,
        LONG,
        &Arc::default(),
    )
    .unwrap();
    let (you, others) = taking_turns();
    let end = play(&mut sides, 0.0, Some(&you), Some(&others));
    let outcome = sides.finish_at(end, &names()).unwrap();
    assert_eq!(outcome.error.as_deref(), Some("no engine"));
    assert!(said(&outcome)
        .iter()
        .all(|(_, _, track)| *track == "others"));
    let mut record = call_record("10-1", 1, None, &names());
    let done = finished_with_gaps(&mut record, outcome).unwrap();
    assert_eq!(done.problem.as_deref(), Some("no engine"));
    assert_eq!(record.error.as_deref(), Some("no engine"));
    assert_eq!(record.local.kind.as_deref(), Some("call"));
    assert_eq!(record.local.sides, Some(names()));
}

/// An hour on both sides, as fast as the disk takes it: what is held in
/// memory does not grow with it.
#[test]
fn an_hour_is_held_on_the_disk_and_not_in_memory() {
    let folder = tempfile::tempdir().unwrap();
    let (mut sides, _) = begin(folder.path(), "11-1", LONG);
    let minute = [voice(20.0, 6), silence(40.0)].concat();
    let mut end = Duration::ZERO;
    for count in 0..60 {
        end = play(
            &mut sides,
            count as f32 * 60.0,
            Some(&silence(60.0)),
            Some(&minute),
        );
        assert!(sides.others.pending() <= MAX_CHUNK);
        assert!(sides.you.pending() <= MAX_CHUNK);
    }
    let outcome = sides.finish_at(end, &names()).unwrap();
    assert_eq!(outcome.duration_ms, 3_600_000);
    assert!(mix(folder.path(), "11-1").unwrap());
    let length = fs::metadata(folder.path().join("11-1.wav")).unwrap().len();
    assert_eq!(length, 44 + 3_600 * 2 * RATE as u64);
}

#[test]
fn segments_go_where_they_were_said() {
    let heard = Text::default();
    let segment = |start_ms: u64, text: &str| WhisperSegment {
        start_ms,
        text: text.into(),
        ..Default::default()
    };
    insert(&heard, &[segment(5_000, "c")]);
    insert(&heard, &[segment(1_000, "a"), segment(9_000, "d")]);
    insert(&heard, &[segment(5_000, "e"), segment(2_000, "b")]);
    let texts: Vec<_> = heard
        .lock()
        .unwrap()
        .iter()
        .map(|segment| segment.text.clone())
        .collect();
    assert_eq!(texts, ["a", "b", "c", "e", "d"]);
}

/// Those that put a call where the app keeps the one it records, one at a
/// time.
fn alone() -> std::sync::MutexGuard<'static, ()> {
    static ALONE: Mutex<()> = Mutex::new(());
    ALONE
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// A call that is recorded, with its note on the disk.
fn recorded(folder: &Path, id: &str) -> Text {
    let (mut sides, _) = begin(folder, id, LONG);
    play(&mut sides, 0.0, Some(&voice(1.0, 1)), Some(&voice(1.0, 2)));
    let heard = Text::default();
    insert(
        &heard,
        &[WhisperSegment {
            text: "A secret.".into(),
            ..Default::default()
        }],
    );
    let running = Call {
        record: call_record(id, 1, None, &names()),
        sides,
        names: names(),
        provider: None,
        hold: compact_audio::hold(id),
        took_over: Default::default(),
        heard: Arc::clone(&heard),
        people: People::default(),
        others_problem: None,
        feed: Feed::none(),
        stopped: Arc::default(),
    };
    fs::write(
        folder.join(format!("{id}.json")),
        serde_json::to_vec(&running.so_far()).unwrap(),
    )
    .unwrap();
    *call() = Some(running);
    heard
}

fn files_in(folder: &Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().into_string().unwrap())
        .collect();
    names.sort();
    names
}

#[test]
fn notes_do_not_bring_back_a_call_that_was_deleted() {
    let _alone = alone();
    let folder = tempfile::tempdir().unwrap();
    let folder = folder.path();
    let library = local_history::Library::at(folder);
    recorded(folder, "12-1");
    keep_notes(&library, "12-1", "Ask Ada.").unwrap();
    let written = || local_history::read_record(folder, "12-1").unwrap().local;
    assert_eq!(written().own_notes.as_deref(), Some("Ask Ada."));
    assert!(written().is_in_progress(), "it still goes on");
    let of_the_call = |call: &mut Call| call.record.local.own_notes.clone();
    assert_eq!(
        with_call("12-1", of_the_call).flatten().as_deref(),
        Some("Ask Ada.")
    );
    // Deleted at the moment the next words arrive.
    fs::remove_file(folder.join("12-1.json")).unwrap();
    assert_eq!(
        keep_notes(&library, "12-1", "Ask Ada again.").unwrap_err(),
        local_history::NOT_IN_LIBRARY
    );
    assert!(!folder.join("12-1.json").exists());
    take_call("12-1", |_| ()).unwrap().forget();
    // And also once the call itself is gone.
    assert!(keep_notes(&library, "12-1", "Too late.").is_err());
    assert!(!folder.join("12-1.json").exists());
}

fn event(title: &str, people: &[&str]) -> local_history::Event {
    local_history::Event {
        title: title.into(),
        start_ms: 1_000,
        end_ms: 2_000,
        people: people.iter().map(|name| (*name).to_owned()).collect(),
    }
}

/// As the page does it.
fn choose(folder: &Path, id: &str, event: Option<local_history::Event>) -> Result<(), String> {
    let library = local_history::Library::at(folder);
    keep_event(id, event, |event| {
        library.save_event(id, event).map(|(capture, _)| capture)
    })
}

#[test]
fn a_call_has_the_title_of_its_event_until_the_user_gives_one() {
    let _alone = alone();
    let folder = tempfile::tempdir().unwrap();
    let folder = folder.path();
    recorded(folder, "81-1");
    let record = || local_history::read_record(folder, "81-1").unwrap();
    let title = || record().title;
    let plan = event(
        "  Plan of\nthe week ",
        &["Ada Lovelace", " ", "Ada Lovelace"],
    );
    choose(folder, "81-1", Some(plan)).unwrap();
    assert_eq!(title().as_deref(), Some("Plan of the week"));
    assert!(record().local.is_in_progress(), "it still goes on");
    // It outlasts the saves of the call, and with them a crash.
    save_all(folder);
    let kept = Some(event("Plan of the week", &["Ada Lovelace"]));
    assert_eq!(title().as_deref(), Some("Plan of the week"));
    assert_eq!(record().local.event, kept);
    assert_eq!(record().transcript.as_deref(), Some("A secret."));
    // A page that is loaded again gets it back.
    assert_eq!(call_in_progress().unwrap().event, kept);
    let library = local_history::Library::at(folder);
    assert_eq!(library.end_calls(&["81-1".into()], |_| false), 1);
    assert_eq!(title().as_deref(), Some("Plan of the week"));

    // Another one, and none.
    choose(folder, "81-1", Some(event("Lunch", &[]))).unwrap();
    assert_eq!(title().as_deref(), Some("Lunch"));
    choose(folder, "81-1", None).unwrap();
    assert_eq!((title(), record().local.event), (None, None));
    assert_eq!(call_in_progress().unwrap().event, None);
    // One without a title gives none.
    choose(folder, "81-1", Some(event(" \0 ", &["Ada Lovelace"]))).unwrap();
    assert_eq!((title(), record().local.event), (None, None));

    // The title that the user gives stays, whatever the calendar says.
    choose(folder, "81-1", Some(event("Lunch", &[]))).unwrap();
    let mut named = record();
    named.title = Some("With Ada".into());
    let json = serde_json::to_vec(&named).unwrap();
    fs::write(folder.join("81-1.json"), json).unwrap();
    save_all(folder);
    assert_eq!(title().as_deref(), Some("With Ada"));
    choose(folder, "81-1", Some(event("Tea", &["Ada Lovelace"]))).unwrap();
    assert_eq!(title().as_deref(), Some("With Ada"));
    assert_eq!(record().local.event.unwrap().title, "Tea");
    choose(folder, "81-1", None).unwrap();
    assert_eq!(title().as_deref(), Some("With Ada"));
    take_call("81-1", |_| ()).unwrap().forget();
}

#[test]
fn an_event_does_not_bring_back_a_call_that_was_deleted() {
    let _alone = alone();
    let folder = tempfile::tempdir().unwrap();
    let folder = folder.path();
    recorded(folder, "82-1");
    // Everything is deleted while the calendar is read.
    local_history::purge(folder, None, 5).unwrap();
    assert_eq!(
        choose(folder, "82-1", Some(event("Lunch", &["Ada Lovelace"]))).unwrap_err(),
        local_history::NOT_IN_LIBRARY
    );
    assert_eq!(files_in(folder), Vec::<String>::new());
}

#[test]
fn the_engine_expects_the_people_of_the_event_and_only_in_this_call() {
    let _alone = alone();
    let folder = tempfile::tempdir().unwrap();
    let folder = folder.path();
    recorded(folder, "83-1");
    let people = with_call("83-1", |call| Arc::clone(&call.people)).unwrap();
    let expected = Arc::new(Mutex::new(vec![]));
    let mut engine = with_people(
        {
            let expected = Arc::clone(&expected);
            Box::new(move |_| {
                expected.lock().unwrap().push(NAMES.take());
                Err("nothing to hear".into())
            })
        },
        &people,
    );
    let mut heard_with = || {
        let _ = engine(&[]);
        expected.lock().unwrap().pop().unwrap()
    };
    assert_eq!(heard_with(), Vec::<String>::new());
    // The calendar was read while the call went on already.
    let plan = event("Plan", &["Ada Lovelace", "Grace Hopper"]);
    choose(folder, "83-1", Some(plan)).unwrap();
    assert_eq!(heard_with(), ["Ada Lovelace", "Grace Hopper"]);
    // An online service is not told, nor does the next recording hear of it.
    let mut online = with_people(Box::new(|_| Err("nothing to hear".into())), &people);
    let _ = online(&[]);
    assert_eq!(NAMES.take(), Vec::<String>::new(), "nothing is left over");
    choose(folder, "83-1", None).unwrap();
    assert_eq!(heard_with(), Vec::<String>::new());
    take_call("83-1", |_| ()).unwrap().forget();
}

#[test]
fn deleting_everything_ends_the_call_and_forgets_it() {
    let _alone = alone();
    let folder = tempfile::tempdir().unwrap();
    let folder = folder.path();
    let heard = recorded(folder, "13-1");
    // The one before it still writes down its last words.
    let last_words = Arc::new(AtomicBool::new(false));
    FINISHING
        .lock()
        .unwrap()
        .push(Finishing::new("12-9", Source::Call, Keep::All, &last_words));
    // The time limit of the library leaves a call alone.
    local_history::purge(folder, Some(30), 5).unwrap();
    assert_eq!(id_now().as_deref(), Some("13-1"));
    assert!(!last_words.load(Ordering::SeqCst));

    assert_eq!(local_history::purge(folder, None, 5), Ok(1));
    FINISHING.lock().unwrap().retain(|one| one.id != "12-9");
    assert_eq!(id_now(), None);
    assert!(last_words.load(Ordering::SeqCst));
    assert!(heard.lock().unwrap().is_empty());
    assert_eq!(files_in(folder), Vec::<String>::new());
    // Nothing that is still on its way makes a file again.
    assert_eq!(
        add("13-1", Side::You, PcmFormat::SPEECH, &voice(0.5, 1)).unwrap_err(),
        NOT_IN_PROGRESS
    );
    assert_eq!(
        hand_over("13-1", Feed::none()).unwrap_err(),
        NOT_IN_PROGRESS
    );
    let library = local_history::Library::at(folder);
    assert!(keep_notes(&library, "13-1", "Ask Ada.").is_err());
    assert_eq!(files_in(folder), Vec::<String>::new());
}

/// Saves as the app does.
fn save_all(folder: &Path) {
    let library = local_history::Library::at(folder);
    save_everything(&mut |record| {
        library.save_if_kept(record).unwrap();
    });
}

fn sentence(start_ms: u64, text: &str) -> WhisperSegment {
    WhisperSegment {
        start_ms,
        text: text.into(),
        ..Default::default()
    }
}

#[test]
fn a_call_that_the_end_of_the_app_cuts_short_keeps_its_length() {
    let _alone = alone();
    let folder = tempfile::tempdir().unwrap();
    let folder = folder.path();
    recorded(folder, "18-1");
    let record = || local_history::read_record(folder, "18-1").unwrap();
    with_call("18-1", |call| {
        play(&mut call.sides, 1.0, Some(&voice(2.0, 1)), None)
    });
    save_all(folder);
    assert_eq!(record().duration_ms, 3_000);
    take_call("18-1", |_| ()).unwrap().forget();

    // A crash before it was saved the first time.
    let mut lost = record();
    lost.duration_ms = 0;
    let json = serde_json::to_vec(&lost).unwrap();
    fs::write(folder.join("18-1.json"), json).unwrap();
    let library = local_history::Library::at(folder);
    assert_eq!(library.end_calls(&with_sides(folder), |_| false), 1);
    assert_eq!(record().duration_ms, 3_000);
}

#[test]
fn a_call_does_not_end_while_its_text_so_far_is_saved() {
    let _alone = alone();
    let folder = tempfile::tempdir().unwrap();
    recorded(folder.path(), "19-3");
    let (ended, ends) = mpsc::channel();
    let mut stop = None;
    save_everything(&mut |_| {
        let ended = ended.clone();
        stop = Some(thread::spawn(move || {
            let ending = Ending::begin("19-3").unwrap();
            ended.send(()).unwrap();
            drop(ending);
        }));
        // Otherwise the finished note could be there before this one.
        assert!(ends.recv_timeout(Duration::from_millis(200)).is_err());
    });
    assert!(ends.recv_timeout(Duration::from_secs(5)).is_ok());
    stop.unwrap().join().unwrap();
    take_call("19-3", |_| ()).unwrap().forget();
}

#[test]
fn what_is_understood_after_stop_is_saved_until_the_note_is_finished() {
    let _alone = alone();
    let folder = tempfile::tempdir().unwrap();
    let folder = folder.path();
    let heard = recorded(folder, "19-1");
    let record = || local_history::read_record(folder, "19-1").unwrap();
    let (call, ending) = stop("19-1").unwrap();
    // Another can begin, and nobody can stop this one twice.
    assert!(!is_on() && stop("19-1").is_err());
    assert!(ids().iter().any(|id| id == "19-1"));
    // The next pieces are understood while the user waits.
    insert(&heard, &[sentence(2_000, "And one more.")]);
    assert!(is_ending("19-1"));
    save_all(folder);
    assert_eq!(
        record().transcript.as_deref(),
        Some("A secret. And one more.")
    );
    assert_eq!(record().duration_ms, 1_000);
    assert!(record().local.is_in_progress());

    // Then only the finished note is written.
    drop(ending);
    assert!(!is_ending("19-1"));
    insert(&heard, &[sentence(3_000, "Too late.")]);
    save_all(folder);
    assert_eq!(
        record().transcript.as_deref(),
        Some("A secret. And one more.")
    );
    FINISHING.lock().unwrap().retain(|one| one.id != "19-1");
    call.forget();

    // Everything is deleted while the last words are written down.
    let heard = recorded(folder, "19-2");
    let ending = Ending::begin("19-2").unwrap();
    let call = take_call("19-2", |_| ()).unwrap();
    local_history::purge(folder, None, 5).unwrap();
    assert!(heard.lock().unwrap().is_empty());
    save_all(folder);
    assert_eq!(files_in(folder), Vec::<String>::new());
    drop(ending);
    call.forget();
    assert!(Ending::begin("19-2").is_err());
}

#[test]
fn the_longest_length_can_be_changed_while_a_call_goes_on() {
    let _alone = alone();
    let folder = tempfile::tempdir().unwrap();
    recorded(folder.path(), "20-1");
    let longest = |minutes: u32| call_may_last("20-1".into(), minutes);
    assert_eq!(call_in_progress().unwrap().longest_minutes, 240);
    assert_eq!(longest(30), Ok(30));
    assert_eq!(longest(120), Ok(120));
    assert_eq!(longest(10_000), Ok(240), "no recording is longer");
    assert_eq!(call_in_progress().unwrap().longest_minutes, 240);
    // A call that is longer already is not cut off by a click.
    let kept = with_call("20-1", |call| call.sides.may_last(Duration::ZERO));
    assert_eq!(kept, Some(LONG));
    take_call("20-1", |_| ()).unwrap().forget();
    assert_eq!(longest(30).unwrap_err(), NOT_IN_PROGRESS);
}

fn id_now() -> Option<String> {
    call().as_ref().map(|call| call.record.id.clone())
}

#[test]
fn the_library_knows_a_call_once_its_last_words_are_there() {
    let _alone = alone();
    let folder = tempfile::tempdir().unwrap();
    recorded(folder.path(), "14-1");
    assert!(is_live("14-1"));
    let ending = take_call("14-1", is_finishing).unwrap();
    assert_eq!(id_now(), None);
    // Not recorded any more, and not finished either.
    assert!(is_live("14-1"));
    FINISHING.lock().unwrap().retain(|one| one.id != "14-1");
    assert!(!is_live("14-1"));
    ending.forget();
}

#[test]
fn a_call_is_marked_until_it_has_ended() {
    let mut record = call_record("15-1", 1, None, &names());
    assert!(record.local.is_in_progress());
    assert_eq!(serde_json::to_value(&record).unwrap()["inProgress"], true);
    let outcome = |error: Option<&str>| Outcome {
        text: "Hello.".into(),
        segments: vec![],
        language: None,
        languages: vec![],
        in_english: false,
        error: error.map(str::to_owned),
        duration_ms: 1_000,
    };
    finished_with_gaps(&mut record, outcome(None)).unwrap();
    assert!(!record.local.is_in_progress());
    assert!(serde_json::to_value(&record)
        .unwrap()
        .get("inProgress")
        .is_none());
    // A part of its text is missing, or nobody waited for it: it is over.
    let mut record = call_record("15-1", 1, None, &names());
    assert!(finished_with_gaps(&mut record, outcome(Some(INTERRUPTED))).is_err());
    assert!(!record.local.is_in_progress());
}

#[test]
fn calls_that_a_crash_cut_short_are_ended_and_the_one_that_goes_on_is_not() {
    let folder = tempfile::tempdir().unwrap();
    let folder = folder.path();
    let save = |id: &str, in_progress: Option<bool>| {
        let mut record = call_record(id, 1, None, &names());
        record.transcript = Some("Hello.".into());
        record.local.in_progress = in_progress;
        fs::write(
            folder.join(format!("{id}.json")),
            serde_json::to_vec(&record).unwrap(),
        )
        .unwrap();
        fs::write(
            folder.join(format!("{id}.you.wav")),
            wav_bytes(&voice(0.5, 1)),
        )
        .unwrap();
    };
    save("16-1", Some(true));
    save("16-2", Some(true));
    save("16-3", None);
    // Its record is gone: nothing makes a new one.
    fs::write(folder.join("16-4.you.wav"), wav_bytes(&voice(0.5, 1))).unwrap();
    let library = local_history::Library::at(folder);
    let ids = with_sides(folder);
    assert_eq!(ids, ["16-1", "16-2", "16-3", "16-4"]);
    assert_eq!(library.end_calls(&ids, |id| id == "16-2"), 1);
    let record = |id: &str| local_history::read_record(folder, id).unwrap();
    assert!(!record("16-1").local.is_in_progress());
    assert!(record("16-2").local.is_in_progress());
    // It can be transcribed again, and its text so far is there.
    assert_eq!(record("16-1").error.as_deref(), Some(INTERRUPTED));
    assert_eq!(record("16-1").transcript.as_deref(), Some("Hello."));
    assert!(!folder.join("16-4.json").exists());
    assert_eq!(library.end_calls(&ids, |id| id == "16-2"), 0);
}

#[test]
fn the_sound_of_a_call_deleted_meanwhile_does_not_come_back() {
    let folder = tempfile::tempdir().unwrap();
    let folder = folder.path();
    let temp = folder.join("17-1.mix.tmp");
    let half_way = || fs::write(&temp, wav_bytes(&voice(0.5, 1))).unwrap();
    fs::write(folder.join("17-1.you.wav"), wav_bytes(&voice(0.5, 1))).unwrap();
    half_way();
    assert!(sides::put_in_place(folder, "17-1", &temp).unwrap());
    assert!(folder.join("17-1.wav").is_file());
    // The user deletes it while the next sound is made.
    fs::remove_file(folder.join("17-1.wav")).unwrap();
    fs::remove_file(folder.join("17-1.you.wav")).unwrap();
    half_way();
    assert!(!sides::put_in_place(folder, "17-1", &temp).unwrap());
    assert!(!folder.join("17-1.wav").exists());
}

/// A call of two recordings, first the others and then the user, with the real
/// engine. `LAB_MODEL` is a model, `LAB_OTHERS` and `LAB_CLIP` are WAV files of
/// 16 kHz, and `SONOLECT_GRAPHICS_CARD` a card.
#[test]
#[ignore = "needs a model and two recordings"]
fn a_call_with_the_real_engine() {
    let var = |name: &str| std::env::var(name).unwrap();
    let sound = |name: &str| -> Vec<i16> {
        let file = hound::WavReader::open(var(name)).unwrap();
        file.into_samples().map(Result::unwrap).collect()
    };
    let (others, user) = (sound("LAB_OTHERS"), sound("LAB_CLIP"));
    let folder = tempfile::tempdir().unwrap();
    let write = |side: &str, sound: &[i16]| {
        let path = folder.path().join(format!("9-1.{side}.wav"));
        fs::write(path, wav_bytes(sound)).unwrap();
    };
    write("you", &[vec![0; others.len()], user.clone()].concat());
    write("others", &[others, vec![0; user.len()]].concat());
    let model = PathBuf::from(var("LAB_MODEL"));
    let hears = || {
        ear(local_transcriber(
            None,
            model.clone(),
            Utterance::Recording,
            false,
        ))
    };
    let outcome = sides::transcribe_saved_sides(
        folder.path(),
        "9-1",
        hears(),
        hears(),
        &names(),
        &mut |_| Ok(()),
    )
    .unwrap();
    for segment in &outcome.segments {
        let who = segment.speaker.as_deref().unwrap_or("nobody");
        let (from, to) = (segment.start_ms, segment.end_ms);
        println!("{from:6} to {to:6} {who:6} {}", segment.text);
    }
    assert_eq!(turns(&outcome), ["Others", "You"]);
}
