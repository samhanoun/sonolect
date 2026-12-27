import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

/** A translation in the editor always leads back to what was said. */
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

const segment = (text: string) => ({
  id: "capture-50-1-1",
  text,
  startMs: 0,
  endMs: 2000,
  captureId: "50-1",
});
const v1 = { t: 1_700_000_000_000, c: 0, d: "desk" };
const v2 = { t: 1_700_000_000_500, c: 0, d: "desk" };
// The last session left a translation of recording 50-1.
values.set(
  "sonolect.transcriptDraft",
  JSON.stringify({
    activeSessionId: null,
    transcript: "Good morning.",
    transcriptSegments: [segment("Good morning.")],
    selectedSegmentIds: [],
    savedAt: "2026-11-20T10:00:00.000Z",
    openedVersion: { id: "50-1", hlc: v1 },
    translated: {
      to: "en",
      original: {
        transcript: "Bonjour.",
        transcriptSegments: [segment("Bonjour.")],
        openedVersion: { id: "50-1", hlc: v1 },
      },
    },
  }),
);

const { useDesktopStore } = await import("./store/appStore");
const store = () => useDesktopStore.getState();
const edit = (text: string) =>
  store().updateSegmentText(store().transcriptSegments[0]!.id, text);
const translate = (text: string, to: string) =>
  assert.ok(store().setTranslation(store().transcriptSegments, [text], to));

describe("back to the original", () => {
  it("works after a restart", () => {
    assert.equal(store().canUndoTranscript, false);
    store().backToOriginal();
    assert.equal(store().transcript, "Bonjour.");
    assert.equal(store().transcriptSegments[0]!.startMs, 0);
    assert.equal(store().translated, null);
    assert.deepEqual(store().openedVersion, { id: "50-1", hlc: v1 });
    // One step, which can be taken back too.
    store().undoTranscriptEdit();
    assert.equal(store().transcript, "Good morning.");
    assert.equal(store().translated?.to, "en");
    store().redoTranscriptEdit();
    assert.equal(store().transcript, "Bonjour.");
  });

  it("works however much was changed in the translation", () => {
    translate("Good morning.", "en");
    for (let key = 0; key < 150; key += 1) edit(`Good morning ${key}`);
    // Everything that can be undone is still the translation.
    while (store().canUndoTranscript) store().undoTranscriptEdit();
    assert.equal(store().translated?.to, "en");
    store().backToOriginal();
    assert.equal(store().transcript, "Bonjour.");
    assert.equal(store().translated, null);
  });

  it("means what was said, not the translation before", () => {
    edit("Bonjour Ada.");
    translate("Good morning Ada.", "en");
    store().setTranslationSaved({ to: "en" }, "60-1");
    assert.equal(store().translated?.savedAs, "60-1");
    store().setTranslationSaved({ to: "en", savedAs: "60-1" }, undefined);
    assert.ok(!("savedAs" in store().translated!));
    translate("Guten Morgen Ada.", "de");
    // The editor learned of the version of the recording meanwhile.
    store().setOpenedVersion("50-1", v2);
    store().backToOriginal();
    assert.equal(store().transcript, "Bonjour Ada.");
    assert.deepEqual(store().openedVersion, { id: "50-1", hlc: v2 });
    // Nothing is translated now: nothing happens.
    store().backToOriginal();
    assert.equal(store().transcript, "Bonjour Ada.");
  });

  it("knows that a text of several recordings was saved meanwhile", () => {
    store().clearActiveSession();
    useDesktopStore.setState({
      transcript: "Bonjour.\n\nMerci.",
      transcriptSegments: [
        segment("Bonjour."),
        { ...segment("Merci."), id: "capture-51-1-1", captureId: "51-1" },
      ],
    });
    const segments = store().transcriptSegments;
    assert.ok(store().setTranslation(segments, ["Hello.", "Thanks."], "en"));
    store().undoTranscriptEdit();
    assert.equal(store().openedVersion, null);
    store().setOpenedVersion("70-1", v1, true);
    store().redoTranscriptEdit();
    assert.equal(store().translated?.to, "en");
    store().backToOriginal();
    assert.equal(store().transcriptSegments.length, 2);
    const own = { id: "70-1", hlc: v1, own: true };
    assert.deepEqual(store().openedVersion, own, "it is not saved twice");
    // One text all along: a later save reaches all of its steps.
    store().setOpenedVersion("70-1", v2, true);
    store().undoTranscriptEdit();
    store().undoTranscriptEdit();
    assert.equal(store().translated, null);
    assert.equal(store().openedVersion?.id, "70-1");
  });

  it("goes to its own entry, also when another one is open by then", () => {
    store().openCapture({
      id: "50-1",
      durationMs: 2000,
      transcript: "Bonjour.",
      segments: [],
    });
    translate("Good morning.", "en");
    // While that one is saved, the text is translated into German.
    translate("Guten Morgen.", "de");
    store().setTranslationSaved({ to: "en" }, "62-1");
    assert.equal(store().translated?.to, "de");
    assert.equal(store().translated?.savedAs, undefined, "it is not in there");
    store().undoTranscriptEdit();
    assert.equal(store().transcript, "Good morning.");
    assert.equal(store().translated?.savedAs, "62-1", "it is not saved twice");
  });

  it("stays a translation when its only part is written anew", () => {
    store().openCapture({
      id: "50-1",
      durationMs: 2000,
      transcript: "Mes notes.",
      segments: [],
    });
    translate("My nodes.", "en");
    edit("");
    assert.equal(store().translated?.to, "en");
    edit("My notes.");
    assert.equal(store().translated?.to, "en", "or it is saved over the notes");
    store().backToOriginal();
    assert.equal(store().transcript, "Mes notes.");
    // Nothing is left of it: what comes next is another text.
    translate("My notes.", "en");
    store().setTranscript("");
    assert.equal(store().translated, null);
  });

  it("is saved beside its own recording only", () => {
    const open = (id: string, transcript: string) =>
      store().openCapture({ id, durationMs: 2000, transcript, segments: [] });
    open("50-1", "Bonjour.");
    translate("Good morning.", "en");
    open("52-1", "Merci.");
    translate("Thank you.", "en");
    store().setTranslationSaved({ to: "en" }, "61-1");
    assert.equal(store().translated?.savedAs, "61-1");
    // Back in the first text, its translation was never saved.
    while (store().transcript !== "Good morning.") store().undoTranscriptEdit();
    assert.equal(store().translated?.to, "en");
    assert.equal(store().translated?.savedAs, undefined);
  });
});
