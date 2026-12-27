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
    textNumber: 1,
    setOpenedVersion: () => assert.fail("the recording is there already"),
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
    const saved: string[] = [];
    const call = (async (name: string, args?: Record<string, unknown>) => {
      calls.push([name, args]);
      return ["20-1"];
    }) as Parameters<typeof saveTranslation>[4];
    const state = {
      ...editor,
      setTranslationSaved: (_: number, id: string) => void saved.push(id),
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
          // Made in the Studio, and not from a file.
          composed: true,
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
    const [last, change] = calls.at(-1)!;
    assert.equal(last, "update_local_capture");
    assert.equal(change!.id, "20-1", "never the recording itself");
    assert.ok(!("base" in change!), "its version is not known");
  });

  it("keeps what another device made of it meanwhile", async () => {
    const [v1, v2] = [1, 2].map((c) => ({
      t: 1_700_000_000_000,
      c,
      d: "desk",
    }));
    const bases: unknown[] = [];
    const versions: unknown[] = [];
    const call = (async (name: string, args?: Record<string, unknown>) => {
      if (name === "read_sync_note") return { hlc: v1 };
      if (name === "add_local_transcripts") return ["20-1"];
      bases.push(args!.base);
      return { hlc: v2, conflictCopy: "20-1-copy" };
    }) as Parameters<typeof saveTranslation>[4];
    const state = {
      ...editor,
      setOpenedVersion: () => undefined,
      setTranslationSaved: (_: number, __: string, version: unknown) =>
        void versions.push(version),
    };
    assert.deepEqual(
      await saveTranslation(state, { to: "en" }, original, t, call),
      {},
    );
    const answer = await saveTranslation(
      state,
      { to: "en", savedAs: "20-1", savedVersion: v1! },
      original,
      t,
      call,
    );
    assert.deepEqual(bases, [{ hlc: v1 }]);
    assert.deepEqual(versions, [v1, v2]);
    assert.deepEqual(answer, { conflictCopy: "20-1-copy" });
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

  it("saves the original too when it is not in the library yet", async () => {
    const calls: [string, Record<string, unknown>][] = [];
    const call = (async (name: string, args: Record<string, unknown>) => {
      calls.push([name, args]);
      return name === "add_local_transcripts" ? [`30-${calls.length}`] : null;
    }) as Parameters<typeof saveTranslation>[4];
    const [first] = editor.transcriptSegments;
    const parts = [first!, { ...first!, id: "seg-2", captureId: "18-1" }];
    const said = {
      transcript: "Bonjour.\n\nMerci.",
      transcriptSegments: parts.map((part, index) => ({
        ...part,
        text: ["Bonjour.", "Merci."][index]!,
      })),
      openedVersion: null,
    };
    const places: unknown[][] = [];
    const save = (openedVersion: { id: string; hlc: null; own: true } | null) =>
      saveTranslation(
        {
          ...editor,
          transcriptSegments: parts,
          openedVersion,
          setOpenedVersion: (...place) => void places.push(place),
          setTranslationSaved: () => undefined,
        },
        { to: "en", original: said },
        undefined,
        t,
        call,
      );
    await save(null);
    const texts = () =>
      calls
        .splice(0)
        .filter(([name]) => name === "add_local_transcripts")
        .map(
          ([, args]) =>
            (args.transcripts as { transcript: string }[])[0]!.transcript,
        );
    assert.deepEqual(texts(), ["Bonjour.\n\nMerci.", "Good morning."]);
    // With the text that was saved: another one can be open by then.
    assert.deepEqual(places.splice(0), [
      ["30-1", null, true, { ...said, openedVersion: null }],
    ]);
    // It has its place now.
    await save({ id: "30-1", hlc: null, own: true });
    assert.deepEqual(texts(), ["Good morning."]);
    assert.deepEqual(places, []);
  });

  it("makes a new entry when the first one was deleted", async () => {
    const calls: string[] = [];
    const saved: string[] = [];
    let said = "This recording is no longer in your library.";
    const call = (async (name: string) => {
      if (name === "read_sync_note") return null;
      calls.push(name);
      if (name === "update_local_capture")
        throw new Error(localizeNativeMessage(said));
      return ["21-1"];
    }) as Parameters<typeof saveTranslation>[4];
    const state = {
      ...editor,
      setTranslationSaved: (_: number, id: string) => void saved.push(id),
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
      assert.deepEqual(saved.splice(0), ["21-1"]);
    }
    setLocale("en");
    // Anything else is said, and the entry is still the same one.
    said = "The disk is full.";
    await assert.rejects(save(), /disk is full/);
    assert.deepEqual(calls, ["update_local_capture"]);
    assert.deepEqual(saved, []);
  });
});
