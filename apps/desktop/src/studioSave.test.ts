import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  homeOf,
  oneAfterTheOther,
  sameWords,
  saveOpenText,
} from "./studioSave";
import type { TranscriptSegment } from "./segmentEditor";

const part = (
  captureId: string | undefined,
  text: string,
  startMs = 0,
  endMs = 1000,
): TranscriptSegment => ({
  id: `${captureId}-${text}`,
  text,
  startMs,
  endMs,
  ...(captureId ? { captureId } : {}),
});

const v1 = { t: 1, c: 0, d: "desk" };
const v2 = { t: 2, c: 0, d: "desk" };

/** Answers the commands and notes them. */
function library(answers: Record<string, unknown>) {
  const calls: [string, Record<string, unknown>][] = [];
  const call = async <T>(command: string, args?: unknown): Promise<T> => {
    calls.push([command, args as Record<string, unknown>]);
    const answer = answers[command];
    if (answer instanceof Error) throw answer;
    return answer as T;
  };
  return { call, calls };
}

const two = [part("1-1", "One.", 500, 2500), part("2-1", "Two.", 0, 1000)];

describe("saving the open text", () => {
  it("goes back to the one recording it comes from", async () => {
    const open = {
      transcript: "One.",
      transcriptSegments: [part("1-1", "One."), part(undefined, "Typed.")],
      openedVersion: { id: "1-1", hlc: v1 },
    };
    assert.equal(homeOf(open), "1-1");
    const { call, calls } = library({ update_local_capture: { hlc: v2 } });
    assert.deepEqual(await saveOpenText(call, open), { id: "1-1", hlc: v2 });
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0]![1].base, { hlc: v1 });
  });

  it("of several recordings becomes a text of its own, saved there next time", async () => {
    const open = {
      transcript: "One.\n\nTwo.",
      transcriptSegments: two,
      // The first of them was opened from the library.
      openedVersion: { id: "1-1", hlc: v1 },
    };
    assert.equal(homeOf(open), undefined, "no recording is overwritten");
    const { call, calls } = library({
      add_local_transcripts: ["9-1"],
      read_sync_note: { hlc: v1 },
      update_local_capture: { hlc: v2, conflictCopy: "9-1-c" },
    });
    const saved = await saveOpenText(call, open);
    assert.deepEqual(saved, { id: "9-1", hlc: v1, own: true });
    const [text] = calls[0]![1].transcripts as Record<string, unknown>[];
    assert.equal(text!.composed, true);
    assert.equal(text!.transcript, "One.\n\nTwo.");
    // One after the other: 2 seconds, then 1.
    assert.equal(text!.durationMs, 3000);

    calls.length = 0;
    const again = { ...open, openedVersion: saved };
    assert.equal(homeOf(again), "9-1");
    assert.deepEqual(await saveOpenText(call, again), {
      id: "9-1",
      hlc: v2,
      own: true,
      conflictCopy: "9-1-c",
    });
    assert.deepEqual(
      calls.map(([command]) => command),
      ["update_local_capture"],
    );
    // The editor still has the times of the two recordings.
    assert.deepEqual(calls[0]![1].segments, text!.segments);

    // Opened from the library, it has its own, and pauses between them.
    calls.length = 0;
    const listed = [
      { ...two[0]!, id: "a", captureId: "9-1", startMs: 100, endMs: 900 },
      { ...two[1]!, id: "b", captureId: "9-1", startMs: 1500, endMs: 1900 },
    ];
    await saveOpenText(call, {
      ...open,
      transcriptSegments: listed,
      openedVersion: { id: "9-1", hlc: v2 },
    });
    const parts = calls[0]![1].segments as { startMs: number }[];
    assert.deepEqual(
      parts.map(({ startMs }) => startMs),
      [100, 1500],
    );
  });

  it("is not lost when its recording was deleted meanwhile", async () => {
    const open = {
      transcript: "One.",
      transcriptSegments: [part("1-1", "One.")],
      openedVersion: null,
    };
    const { call } = library({
      update_local_capture: new Error(
        "This recording is no longer in your library.",
      ),
      add_local_transcripts: ["9-1"],
      read_sync_note: new Error("no sync"),
    });
    assert.deepEqual(await saveOpenText(call, open), {
      id: "9-1",
      hlc: null,
      own: true,
    });
    const full = library({ update_local_capture: new Error("Disk full.") });
    await assert.rejects(saveOpenText(full.call, open), /Disk full/);
    assert.equal(full.calls.length, 1);
  });

  it("compares words as the native side does", () => {
    assert.ok(sameWords("a b. C", " a b.\n\nC"));
    assert.ok(!sameWords("a b", "a c"));
    assert.ok(sameWords(null, " "));
  });

  it("says that the times of joined recordings are only about right", () => {
    assert.deepEqual(
      oneAfterTheOther(
        two.map(({ startMs, endMs, text }) => ({ startMs, endMs, text })),
      ),
      [
        { startMs: 0, endMs: 2000, text: "One.", approx: true },
        { startMs: 2000, endMs: 3000, text: "Two.", approx: true },
      ],
    );
  });
});
