import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

/**
 * The version of the saved recording the editor works on decides whether a
 * save keeps what sync wrote meanwhile (as a conflict copy). These tests
 * check that the store knows it after a restart and after undo or redo.
 */
const values = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => void values.set(key, value),
  removeItem: (key: string) => void values.delete(key),
  clear: () => values.clear(),
  key: (index: number) => [...values.keys()][index] ?? null,
  get length() {
    return values.size;
  },
};

const v1 = { t: 1_700_000_000_000, c: 0, d: "desk" };
// The last session left an edit of recording 50-1, opened at v1, unsaved.
values.set(
  "sonolect.transcriptDraft",
  JSON.stringify({
    activeSessionId: null,
    transcript: "Edited before the restart.",
    transcriptSegments: [
      {
        id: "capture-50-1-1",
        text: "Edited before the restart.",
        startMs: 0,
        endMs: 2000,
        captureId: "50-1",
      },
    ],
    selectedSegmentIds: [],
    savedAt: "2026-11-20T10:00:00.000Z",
    openedVersion: { id: "50-1", hlc: v1 },
  }),
);

const { newestText, useDesktopStore } = await import("./store/appStore");
const { singleCaptureId } = await import("./segmentEditor");
const { homeOf } = await import("./studioSave");
const store = () => useDesktopStore.getState();

function open(id: string, text: string, hlc: typeof v1 | null) {
  store().openCapture({
    id,
    durationMs: 2000,
    transcript: null,
    segments: [{ startMs: 0, endMs: 2000, text, speaker: null }],
    hlc,
  });
}

function edit(text: string) {
  store().updateSegmentText(store().transcriptSegments[0]!.id, text);
}

describe("the version the editor opened", () => {
  it("comes back with a restored draft, as it was when the draft was made", () => {
    assert.equal(store().draftRestored, true);
    assert.equal(singleCaptureId(store().transcriptSegments), "50-1");
    assert.deepEqual(store().openedVersion, { id: "50-1", hlc: v1 });
  });

  it("follows undo and redo past opening another recording", () => {
    const a1 = { t: 1_700_000_000_100, c: 0, d: "desk" };
    const b1 = { t: 1_700_000_000_200, c: 0, d: "desk" };
    open("60-1", "First recording.", a1);
    edit("First recording, edited.");
    open("61-1", "Second recording.", b1);
    assert.deepEqual(store().openedVersion, { id: "61-1", hlc: b1 });

    store().undoTranscriptEdit();
    assert.equal(store().transcript, "First recording, edited.");
    assert.deepEqual(store().openedVersion, { id: "60-1", hlc: a1 });

    store().redoTranscriptEdit();
    assert.equal(store().transcript, "Second recording.");
    assert.deepEqual(store().openedVersion, { id: "61-1", hlc: b1 });
  });

  it("is the version last saved, and none for a recording never synced", () => {
    const a1 = { t: 1_700_000_000_300, c: 0, d: "desk" };
    const a2 = { t: 1_700_000_000_400, c: 0, d: "desk" };
    open("70-1", "Third recording.", a1);
    edit("Third recording, saved.");
    store().setOpenedVersion("70-1", a2);
    open("71-1", "Fourth recording.", null);
    assert.deepEqual(store().openedVersion, { id: "71-1", hlc: null });

    store().undoTranscriptEdit();
    assert.equal(store().transcript, "Third recording, saved.");
    assert.deepEqual(store().openedVersion, { id: "70-1", hlc: a2 });
    store().redoTranscriptEdit();
    assert.deepEqual(store().openedVersion, { id: "71-1", hlc: null });
  });

  it("goes back to the version an edit came from, past opening that recording again", () => {
    const v1 = { t: 1_700_000_000_500, c: 0, d: "desk" };
    const v2 = { t: 1_700_000_000_600, c: 0, d: "phon" };
    open("80-1", "Before the phone.", v1);
    edit("Edited here.");
    // Sync wrote the phone's version, and the editor opened it.
    open("80-1", "Edited on the phone.", v2);
    assert.deepEqual(store().openedVersion, { id: "80-1", hlc: v2 });

    // The edit came from v1: a save then keeps v2 as a conflict copy.
    store().undoTranscriptEdit();
    assert.equal(store().transcript, "Edited here.");
    assert.deepEqual(store().openedVersion, { id: "80-1", hlc: v1 });
    store().redoTranscriptEdit();
    assert.equal(store().transcript, "Edited on the phone.");
    assert.deepEqual(store().openedVersion, { id: "80-1", hlc: v2 });
  });

  it("moves on with a save, for the text before and after it", () => {
    const v1 = { t: 1_700_000_000_700, c: 0, d: "desk" };
    const saved = { t: 1_700_000_000_800, c: 0, d: "desk" };
    open("90-1", "As recorded.", v1);
    edit("Edited and saved.");
    store().setOpenedVersion("90-1", saved);

    // Only this editor's own save came after v1: no conflict copy is due.
    store().undoTranscriptEdit();
    assert.equal(store().transcript, "As recorded.");
    assert.deepEqual(store().openedVersion, { id: "90-1", hlc: saved });
    store().redoTranscriptEdit();
    assert.deepEqual(store().openedVersion, { id: "90-1", hlc: saved });
  });

  it("keeps a version learned after the recording was opened", () => {
    const learned = { t: 1_700_000_000_900, c: 0, d: "desk" };
    store().openCapture({
      id: "91-1",
      durationMs: 2000,
      transcript: null,
      segments: [{ startMs: 0, endMs: 2000, text: "Just in.", speaker: null }],
    });
    assert.equal(store().openedVersion, null);
    edit("Just in, edited.");
    store().setOpenedVersion("91-1", learned);
    store().undoTranscriptEdit();
    assert.equal(store().transcript, "Just in.");
    assert.deepEqual(store().openedVersion, { id: "91-1", hlc: learned });
  });

  it("stays with a text of several recordings that was saved as its own", () => {
    open("92-1", "The first.", v1);
    const [first] = store().transcriptSegments;
    const second = {
      ...first!,
      id: "93",
      captureId: "93-1",
      text: "And more.",
    };
    useDesktopStore.setState({
      transcriptSegments: [first!, second],
      transcript: "The first.\n\nAnd more.",
    });
    store().updateSegmentText("93", "And the second.");
    store().setOpenedVersion("94-1", v1, true);
    const own = { id: "94-1", hlc: v1, own: true };
    assert.deepEqual(store().openedVersion, own);
    edit("The very first.");
    assert.deepEqual(store().openedVersion, own);
    store().undoTranscriptEdit();
    assert.deepEqual(store().openedVersion, own, "as it was saved");
    // The same text from before it was saved goes there too: saved again, it
    // would be in the library twice.
    store().undoTranscriptEdit();
    assert.equal(store().transcript, "The first.\n\nAnd more.");
    assert.deepEqual(store().openedVersion, own);
    // It is never written over the recording it began with.
    store().undoTranscriptEdit();
    assert.equal(store().transcript, "The first.");
    assert.deepEqual(store().openedVersion, { id: "92-1", hlc: v1 });
    assert.equal(homeOf(store()), "92-1");
    store().clearActiveSession();
    assert.equal(store().openedVersion, null);
  });

  it("stays its own when it is opened from the library and saved there", () => {
    open("98-1", "The first.", v1);
    const [first] = store().transcriptSegments;
    const both = "The first.\n\nAnd more.";
    const more = { ...first!, id: "99", captureId: "99-1", text: "And more." };
    useDesktopStore.setState({
      transcriptSegments: [first!, more],
      transcript: both,
    });
    store().setOpenedVersion("94-2", v1, true);
    open("94-2", both, v1);
    edit("Changed in the library's own entry.");
    const v2 = { ...v1, c: 1 };
    store().setOpenedVersion("94-2", v2);
    store().undoTranscriptEdit();
    store().undoTranscriptEdit();
    assert.equal(store().transcriptSegments.length, 2);
    // Saved again, it would be in the library twice otherwise.
    assert.equal(homeOf(store()), "94-2");
    assert.deepEqual(store().openedVersion, { id: "94-2", hlc: v2, own: true });
    store().clearActiveSession();
  });

  it("takes along what redo brings back, but no other text", () => {
    store().clearActiveSession();
    store().setTranscript("Another text.");
    store().clearActiveSession();
    store().setTranscript("Typed.");
    store().setTranscript("Typed, and more.");
    store().undoTranscriptEdit();
    store().setOpenedVersion("95-1", null, true);
    const own = { id: "95-1", hlc: null, own: true };
    store().redoTranscriptEdit();
    assert.equal(store().transcript, "Typed, and more.");
    assert.deepEqual(store().openedVersion, own);
    // Back past "New".
    for (const text of ["Typed.", "", "Another text."]) {
      store().undoTranscriptEdit();
      assert.equal(store().transcript, text);
    }
    assert.equal(homeOf(store()), undefined);
    for (let step = 0; step < 3; step += 1) store().redoTranscriptEdit();
    store().clearActiveSession();
  });

  it("goes when a text of its own is emptied, and comes back with it", () => {
    store().clearActiveSession();
    store().setTranscript("Keep this one.");
    store().setOpenedVersion("96-1", null, true);
    store().setTranscript("");
    assert.equal(homeOf(store()), undefined, "the next text is another one");
    store().setTranscript("Something else.");
    assert.equal(homeOf(store()), undefined);
    // Saved, it does not take the first one along.
    store().setOpenedVersion("97-1", null, true);
    store().undoTranscriptEdit();
    store().undoTranscriptEdit();
    assert.equal(store().transcript, "Keep this one.");
    assert.equal(homeOf(store()), "96-1");
    store().clearActiveSession();
  });

  describe("after a save, while the editor went on", () => {
    const v2 = { ...v1, c: 2 };
    const saved = { id: "60-2", hlc: v2 };

    it("goes to the steps of the saved text, not to an empty editor", () => {
      open("60-2", "The garden.", v1);
      edit("The garden in April.");
      const from = store();
      store().setTranscript("");
      store().setOpenedVersion("60-2", v2, undefined, from);
      store().undoTranscriptEdit();
      assert.equal(store().transcript, "The garden in April.");
      assert.deepEqual(store().openedVersion, saved, "no copy is due");
      // The same with a typed text: the next one is not written over it.
      store().clearActiveSession();
      store().setTranscript("Keep this one.");
      const typed = store();
      store().setTranscript("");
      store().setOpenedVersion("96-2", v1, true, typed);
      assert.equal(homeOf(store()), undefined);
      store().setTranscript("A second text.");
      assert.equal(homeOf(store()), undefined);
      store().undoTranscriptEdit();
      store().undoTranscriptEdit();
      assert.equal(store().transcript, "Keep this one.");
      assert.equal(homeOf(store()), "96-2");
    });

    it("leaves another recording alone, and is there after a redo", () => {
      open("61-2", "The budget.", v1);
      open("60-2", "The garden.", v1);
      const from = store();
      store().undoTranscriptEdit();
      store().setOpenedVersion("60-2", v2, undefined, from);
      assert.deepEqual(store().openedVersion, { id: "61-2", hlc: v1 });
      store().redoTranscriptEdit();
      assert.deepEqual(store().openedVersion, saved);
    });

    it("is there again behind a translation that came meanwhile", () => {
      const translate = (text: string) =>
        assert.ok(
          store().setTranslation(store().transcriptSegments, [text], "en"),
        );
      open("60-2", "Le jardin.", v1);
      const from = store();
      translate("The garden.");
      store().setOpenedVersion("60-2", v2, undefined, from);
      store().backToOriginal();
      assert.deepEqual(store().openedVersion, saved);
      store().clearActiveSession();
      store().setTranscript("Le budget.");
      const typed = store();
      translate("The budget.");
      store().setOpenedVersion("97-2", v1, true, typed);
      store().backToOriginal();
      assert.equal(store().transcript, "Le budget.");
      assert.equal(homeOf(store()), "97-2", "it is not saved twice");
    });

    it("leaves alone what was opened from before it meanwhile", () => {
      open("60-2", "The garden.", v1);
      edit("The garden, and a long edit.");
      const from = { ...store(), newest: newestText() };
      // Edits go on, also over another recording: they come from there.
      edit("The garden, and a long edit, and more.");
      const goesOn = store().openedVersion;
      open("60-2", "The garden.", v1);
      store().setOpenedVersion("60-2", v2, undefined, from);
      assert.deepEqual(store().openedVersion, { id: "60-2", hlc: v1 });
      store().undoTranscriptEdit();
      assert.deepEqual(goesOn, { id: "60-2", hlc: v1 });
      assert.deepEqual(store().openedVersion, saved);
    });

    it("is not that of another text without a place", () => {
      const both = (id: string) => {
        const [first] = store().transcriptSegments;
        useDesktopStore.setState({
          transcriptSegments: [
            { ...first!, captureId: "60-2" },
            { ...first!, id, captureId: id, text: `Said in ${id}.` },
          ],
          transcript: `The garden.\n\nSaid in ${id}.`,
          textNumber: store().textNumber + 1000,
        });
        store().updateSegmentText(id, `Said in ${id}, too.`);
      };
      open("60-2", "The garden.", v1);
      both("61-2");
      const first = store().transcript;
      both("62-2");
      store().setOpenedVersion("98-2", v1, true, store());
      assert.equal(homeOf(store()), "98-2");
      while (store().transcript !== first) store().undoTranscriptEdit();
      assert.equal(homeOf(store()), undefined, "or it is saved over it");
    });

    it("stays with a translation that lost a part", () => {
      store().clearActiveSession();
      store().setTranscript("Le jardin.\n\nLe budget.");
      const [one] = store().transcriptSegments;
      useDesktopStore.setState({
        transcriptSegments: [
          { ...one!, id: "p1", captureId: "60-2", text: "Le jardin." },
          { ...one!, id: "p2", captureId: "61-2", text: "Le budget." },
        ],
      });
      assert.ok(
        store().setTranslation(
          store().transcriptSegments,
          ["The garden.", "The budget."],
          "en",
        ),
      );
      const { original } = store().translated!;
      store().setTranscript("The garden.");
      assert.equal(homeOf(store()), "60-2", "one recording is left");
      const from = { ...original!, openedVersion: null };
      store().setOpenedVersion("99-2", v1, true, from);
      // The next save finds the original there, and adds it no second time.
      assert.equal(store().openedVersion?.id, "99-2");
      store().backToOriginal();
      assert.equal(homeOf(store()), "99-2");
    });

    it("follows one that was read during the save", () => {
      open("60-2", "The garden.", null);
      useDesktopStore.setState({ openedVersion: null });
      const from = store();
      store().setOpenedVersion("60-2", v1);
      store().setOpenedVersion("60-2", v2, undefined, from);
      assert.deepEqual(store().openedVersion, saved);
    });
  });

  it("is unknown for text that is not one saved recording", () => {
    store().clearActiveSession();
    store().setTranscript("Typed by hand.");
    store().undoTranscriptEdit();
    store().redoTranscriptEdit();
    assert.equal(store().transcript, "Typed by hand.");
    assert.equal(singleCaptureId(store().transcriptSegments), undefined);
    assert.equal(store().openedVersion, null);
  });
});
