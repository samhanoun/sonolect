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
    store().setTranslationSaved("60-1");
    assert.equal(store().translated?.savedAs, "60-1");
    store().setTranslationSaved(undefined);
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
});
