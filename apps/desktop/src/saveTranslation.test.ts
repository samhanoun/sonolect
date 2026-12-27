import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import type { SavedCapture } from "./captureStorage";
import { setLocale, type Translator } from "./i18n";
import { localizeNativeMessage } from "./nativeMessages";
import { saveTranslation } from "./saveTranslation";

const t = Object.assign(
  (_key: string, values?: Record<string, unknown>) =>
    `${values?.title} (${values?.language})`,
  { locale: "en" },
) as unknown as Translator;

describe("saving a translation", () => {
  const editor = {
    transcript: "Good morning.",
    openedVersion: null,
    transcriptSegments: [
      {
        id: "seg-1",
        text: "Good morning.",
        startMs: 0,
        endMs: 1500,
        speaker: "Ada",
        captureId: "17-1",
      },
    ],
  };
  const original = {
    id: "17-1",
    title: "Planning",
    createdAtMs: 1000,
    durationMs: 1500,
  } as SavedCapture;

  it("makes an entry of its own first, and changes that one later", async () => {
    const calls: [string, Record<string, unknown> | undefined][] = [];
    const saved: (string | undefined)[] = [];
    const call = (async (name: string, args?: Record<string, unknown>) => {
      calls.push([name, args]);
      return ["20-1"];
    }) as Parameters<typeof saveTranslation>[4];
    const state = {
      ...editor,
      setTranslationSaved: (id: string | undefined) => void saved.push(id),
    };
    await saveTranslation(state, { to: "en" }, original, t, call);
    assert.deepEqual(saved, ["20-1"]);
    const [name, args] = calls[0]!;
    assert.equal(name, "add_local_transcripts");
    assert.deepEqual(args, {
      transcripts: [
        {
          title: "Planning (English)",
          createdAtMs: 1000,
          durationMs: 1500,
          language: "en",
          transcript: "Good morning.",
          segments: [
            { startMs: 0, endMs: 1500, text: "Good morning.", speaker: "Ada" },
          ],
        },
      ],
    });
    await saveTranslation(
      state,
      { to: "en", savedAs: "20-1" },
      original,
      t,
      call,
    );
    assert.equal(calls[1]![0], "update_local_capture");
    assert.equal(calls[1]![1]!.id, "20-1", "never the recording itself");
  });

  it("puts the parts of several recordings one after the other", async () => {
    let saved: Record<string, unknown> | undefined;
    const call = (async (_: string, args?: Record<string, unknown>) => {
      [saved] = args!.transcripts as Record<string, unknown>[];
      return ["22-1"];
    }) as Parameters<typeof saveTranslation>[4];
    const [first] = editor.transcriptSegments;
    const parts = [
      first!,
      { ...first!, id: "seg-2", captureId: "18-1", startMs: 500 },
    ];
    // Saved as a text of its own before, or not saved yet.
    for (const openedVersion of [
      null,
      { id: "19-1", hlc: null, own: true as const },
    ]) {
      await saveTranslation(
        {
          ...editor,
          openedVersion,
          transcriptSegments: parts,
          setTranslationSaved: () => undefined,
        },
        { to: "en" },
        undefined,
        t,
        call,
      );
      const times = (
        saved!.segments as { startMs: number; endMs: number }[]
      ).map(({ startMs, endMs }) => [startMs, endMs]);
      assert.deepEqual(times, [
        [0, 1500],
        [1500, 2500],
      ]);
      assert.equal(saved!.durationMs, 2500);
    }
  });

  it("makes a new entry when the first one was deleted", async () => {
    const calls: string[] = [];
    const saved: (string | undefined)[] = [];
    let said = "This recording is no longer in your library.";
    const call = (async (name: string) => {
      calls.push(name);
      if (name === "update_local_capture")
        throw new Error(localizeNativeMessage(said));
      return ["21-1"];
    }) as Parameters<typeof saveTranslation>[4];
    const state = {
      ...editor,
      setTranslationSaved: (id: string | undefined) => void saved.push(id),
    };
    const save = () =>
      saveTranslation(state, { to: "en", savedAs: "20-1" }, original, t, call);
    for (const locale of ["en", "fr"] as const) {
      setLocale(locale);
      await save();
      assert.deepEqual(calls.splice(0), [
        "update_local_capture",
        "add_local_transcripts",
      ]);
      assert.deepEqual(saved.splice(0), [undefined, "21-1"]);
    }
    setLocale("en");
    // Anything else is said, and the entry is still the same one.
    said = "The disk is full.";
    await assert.rejects(save(), /disk is full/);
    assert.deepEqual(calls, ["update_local_capture"]);
    assert.deepEqual(saved, []);
  });
});
