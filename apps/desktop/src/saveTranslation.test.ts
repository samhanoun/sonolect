import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import type { SavedCapture } from "./captureStorage";
import type { Translator } from "./i18n";
import { saveTranslation } from "./saveTranslation";

const t = Object.assign(
  (_key: string, values?: Record<string, unknown>) =>
    `${values?.title} (${values?.language})`,
  { locale: "en" },
) as unknown as Translator;

describe("saving a translation", () => {
  const editor = {
    transcript: "Good morning.",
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
      setTranslationSaved: (id: string) => void saved.push(id),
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
});
