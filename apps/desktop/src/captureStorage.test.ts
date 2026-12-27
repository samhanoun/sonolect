import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CAPTURE_FORMATS,
  CAPTURE_FORMAT_KEY,
  PENDING_DELETES_KEY,
  applyCaptureFormat,
  captureQuality,
  compressCaptures,
  createPendingDeletes,
  keepDictationResult,
  formatSize,
  loadCaptureFormat,
  saveCaptureFormat,
  savedCaptureMetadata,
  type PendingDeletes,
} from "./captureStorage";
import type { NativeCall } from "./privacyControls";
import { captureToNote } from "./sync/desktopNotes";

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

function recordingCall(result: unknown) {
  const calls: string[] = [];
  const call = (async (command: string) => {
    calls.push(command);
    return result;
  }) as NativeCall;
  return { call, calls };
}

test("recordings stay WAV until compressed storage is chosen", () => {
  assert.equal(loadCaptureFormat(memoryStorage()), "wav");
  assert.equal(
    loadCaptureFormat(memoryStorage({ [CAPTURE_FORMAT_KEY]: "flac" })),
    "wav",
  );
  assert.equal(loadCaptureFormat(undefined), "wav");
  const storage = memoryStorage();
  saveCaptureFormat("opus", storage);
  assert.equal(loadCaptureFormat(storage), "opus");
  saveCaptureFormat("wav", storage);
  assert.equal(loadCaptureFormat(storage), "wav");
});

test("high quality is a third choice, kept under the same key", () => {
  assert.deepEqual([...CAPTURE_FORMATS], ["wav", "opus", "hq"]);
  const storage = memoryStorage();
  saveCaptureFormat("hq", storage);
  assert.equal(loadCaptureFormat(storage), "hq");
  assert.equal(
    loadCaptureFormat(memoryStorage({ [CAPTURE_FORMAT_KEY]: "hq" })),
    "hq",
  );
  // Only that choice records in high quality.
  assert.equal(captureQuality("hq"), "high");
  assert.equal(captureQuality("opus"), "speech");
  assert.equal(captureQuality("wav"), "speech");
});

test("a storage that throws falls back to WAV", () => {
  const broken = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("full");
    },
  };
  assert.equal(loadCaptureFormat(broken), "wav");
  assert.doesNotThrow(() => saveCaptureFormat("opus", broken));
});

test("only compressed storage compresses after a recording", async () => {
  const result = { recordings: 2, bytesFreed: 1_800_000, failed: 0 };
  const wav = recordingCall(result);
  assert.equal(await applyCaptureFormat(wav.call, "wav"), undefined);
  assert.deepEqual(wav.calls, []);

  const opus = recordingCall(result);
  assert.deepEqual(await applyCaptureFormat(opus.call, "opus"), result);
  assert.deepEqual(opus.calls, ["compress_local_captures"]);

  // High quality keeps imports and interrupted recordings as Opus too.
  const hq = recordingCall(result);
  assert.deepEqual(await applyCaptureFormat(hq.call, "hq"), result);
  assert.deepEqual(hq.calls, ["compress_local_captures"]);

  const manual = recordingCall(result);
  assert.deepEqual(await compressCaptures(manual.call), result);
  assert.deepEqual(manual.calls, ["compress_local_captures"]);
});

test("a finished recording is described as the file it is saved as", () => {
  assert.deepEqual(savedCaptureMetadata(1000, "wav"), {
    durationMs: 1000,
    mimeType: "audio/wav",
    sizeBytes: 32_044,
  });
  assert.deepEqual(savedCaptureMetadata(1000, "opus"), {
    durationMs: 1000,
    mimeType: "audio/ogg",
    sizeBytes: 3000,
  });
  assert.deepEqual(savedCaptureMetadata(1000.4, "hq"), {
    durationMs: 1000,
    mimeType: "audio/ogg",
    sizeBytes: 12_000,
  });
  assert.equal(savedCaptureMetadata(-5, "wav").sizeBytes, 44);
});

test("sizes read the way each language writes them", () => {
  assert.equal(formatSize(0, "en"), "0 kB");
  assert.equal(formatSize(512_000, "en"), "512 kB");
  assert.equal(formatSize(12_400_000, "en"), "12.4 MB");
  assert.equal(formatSize(460_000_000, "en"), "460 MB");
  assert.equal(formatSize(1_250_000_000, "en"), "1.3 GB");
  // French uses a comma, a no-break space and "Mo".
  assert.match(formatSize(12_400_000, "fr"), /^12,4\sMo$/);
  assert.equal(formatSize(-5, "en"), "0 kB");
});

/** A native side that deletes when it is told to. */
function deleting(storage = memoryStorage()) {
  const asked: string[][] = [];
  const answers: ((kept: string[]) => void)[] = [];
  const failures: (string | undefined)[] = [];
  let reloads = 0;
  const start = () =>
    createPendingDeletes({
      call: ((command: string, args: { ids: string[] }) => {
        assert.equal(command, "delete_local_captures");
        asked.push([...args.ids]);
        return new Promise<string[]>((resolve) => answers.push(resolve));
      }) as unknown as NativeCall,
      changed: () => undefined,
      reload: async () => {
        reloads += 1;
      },
      failed: (message) => void failures.push(message),
      storage,
      delayMs: 1_000,
    });
  const answer = async (kept: string[] = []) => {
    answers.shift()?.(kept);
    await new Promise((resolve) => setImmediate(resolve));
  };
  return {
    storage,
    asked,
    failures,
    start,
    answer,
    reloads: () => reloads,
  };
}

test("a deletion can be taken back until its time is over", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const native = deleting();
  const deletes = native.start();
  deletes.remove(["1", "2"]);
  assert.deepEqual([...deletes.ids()], ["1", "2"]);
  context.mock.timers.tick(900);
  deletes.undo();
  assert.equal(deletes.ids().size, 0);
  context.mock.timers.tick(5_000);
  assert.deepEqual(native.asked, []);

  deletes.remove(["3"]);
  context.mock.timers.tick(1_000);
  assert.deepEqual(native.asked, [["3"]]);
  assert.deepEqual(deletes.waiting(), []);
  // Hidden until it is really gone.
  assert.deepEqual([...deletes.ids()], ["3"]);
  await native.answer();
  assert.equal(deletes.ids().size, 0);
  assert.equal(native.reloads(), 1);
  assert.deepEqual(native.failures, []);
});

test("a second deletion makes the first one final", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const native = deleting();
  const deletes = native.start();
  deletes.remove(["1"]);
  deletes.remove(["2"]);
  assert.deepEqual(native.asked, [["1"]]);
  assert.deepEqual([...deletes.ids()].sort(), ["1", "2"]);
  // Only the second one can still come back.
  deletes.undo();
  assert.deepEqual([...deletes.ids()], ["1"]);
  await native.answer(["1"]);
  assert.deepEqual(native.failures, [undefined]);
  assert.equal(deletes.ids().size, 0);
  context.mock.timers.tick(5_000);
  assert.equal(native.asked.length, 1);
});

test("a deletion the app was closed on is carried out at the next start", async () => {
  const native = deleting(
    memoryStorage({ [PENDING_DELETES_KEY]: '["1",7,"2"]' }),
  );
  const deletes = native.start();
  await Promise.resolve();
  assert.deepEqual(native.asked, [["1", "2"]]);
  assert.deepEqual([...deletes.ids()], ["1", "2"]);
  await native.answer();
  assert.equal(native.storage.getItem(PENDING_DELETES_KEY), "[]");
  const damaged = deleting(memoryStorage({ [PENDING_DELETES_KEY]: "{ half" }));
  assert.equal(damaged.start().ids().size, 0);
});

test("a deletion from last time does not start before the page can follow it", async () => {
  const asked: string[][] = [];
  let hidden: string[] = [];
  const made: PendingDeletes = createPendingDeletes({
    call: (async (_command: string, { ids }: { ids: string[] }) => {
      asked.push(ids);
      return [];
    }) as unknown as NativeCall,
    // As the library page does: it reads what is being made here.
    changed: () => (hidden = [...made.ids()]),
    reload: async () => undefined,
    failed: () => assert.fail("nothing failed"),
    storage: memoryStorage({ [PENDING_DELETES_KEY]: '["1"]' }),
    delayMs: 60_000,
  });
  // The very first thing the user does is another deletion.
  made.remove(["2"]);
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.deepEqual(asked, [["1"]], "the new one can still be undone");
  assert.deepEqual(made.waiting(), ["2"]);
  assert.deepEqual(hidden, ["2"]);
  made.undo();
  assert.deepEqual(hidden, []);
});

test("a recording that is saved again is not deleted with the others", async () => {
  const asked: string[][] = [];
  const storage = memoryStorage();
  const made: PendingDeletes = createPendingDeletes({
    call: (async (_command: string, { ids }: { ids: string[] }) => {
      asked.push(ids);
      return [];
    }) as unknown as NativeCall,
    changed: () => undefined,
    reload: async () => undefined,
    failed: () => assert.fail("nothing failed"),
    storage,
    delayMs: 60_000,
  });
  made.remove(["1", "2"]);
  made.keep("1");
  made.keep("9");
  assert.deepEqual([...made.ids()], ["2"]);
  assert.equal(storage.getItem(PENDING_DELETES_KEY), '["2"]');
  await made.flush();
  assert.deepEqual(asked, [["2"]]);
  made.remove(["3"]);
  made.keep("3");
  await made.flush();
  assert.equal(asked.length, 1);
});

test("what became of a dictation is kept, and never gets in its way", async () => {
  const calls: unknown[] = [];
  const call = (async (command: string, args: unknown) => {
    calls.push([command, args]);
    return null;
  }) as NativeCall;
  const about = { app: "Editor", writing: "rules" };
  assert.ok(
    await keepDictationResult(
      call,
      "1-1",
      { kind: "inserted", text: "Hello Ada. " },
      about,
    ),
  );
  assert.deepEqual(calls.pop(), [
    "save_dictation_result",
    {
      id: "1-1",
      result: {
        finalText: "Hello Ada.",
        outcome: "pasted",
        app: "Editor",
        writing: "rules",
        words: 2,
      },
    },
  ]);
  await keepDictationResult(
    call,
    "1-1",
    { kind: "copied", text: "Hello", reason: "" },
    about,
  );
  assert.equal(
    (calls.pop() as [string, { result: { app?: string } }])[1].result.app,
    undefined,
  );
  for (const outcome of [
    { kind: "empty" },
    { kind: "inserted", text: " " },
    { kind: "error", message: "No." },
  ] as const)
    assert.equal(await keepDictationResult(call, "1-1", outcome, about), false);
  assert.deepEqual(calls, []);
  const deleted = (async () => {
    throw new Error("This recording is no longer in your library.");
  }) as NativeCall;
  assert.equal(
    await keepDictationResult(
      deleted,
      "1-1",
      { kind: "inserted", text: "Hello" },
      about,
    ),
    false,
  );
});

test("what only this computer knows never gets into a synced note", () => {
  const note = captureToNote({
    id: "1-1",
    createdAtMs: 1,
    durationMs: 2,
    transcript: "hello",
    error: null,
    language: "en",
    segments: [],
    // As `read_sync_note` answers it, with all that is in the file.
    ...{
      kind: "dictation",
      finalText: "Hello!",
      finalIsOlder: true,
      app: "Editor",
      outcome: "pasted",
      writing: "rules",
      words: 1,
      previous: { transcript: "yellow" },
    },
  });
  assert.deepEqual(Object.keys(note).sort(), [
    "createdAt",
    "durationMs",
    "language",
    "origin",
    "rawText",
  ]);
});
