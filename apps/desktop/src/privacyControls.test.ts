import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  CAPTURE_RETENTION_KEY,
  applyCaptureRetention,
  beforeDeletingAll,
  SOUND_RETENTION_SETTING,
  countExpiredCaptures,
  countExpiredSounds,
  deleteAllLocalData,
  loadCaptureRetentionDays,
  loadSoundRetentionDays,
  retentionLabel,
  saveCaptureRetentionDays,
  saveSoundRetentionDays,
  soundChoices,
  type NativeCall,
} from "./privacyControls";

function memoryStorage(entries: Record<string, string> = {}) {
  const data = new Map(Object.entries(entries));
  return {
    get length() {
      return data.size;
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    data,
  };
}

function recordingCalls(results: Record<string, unknown> = {}) {
  const calls: { command: string; args?: Record<string, unknown> }[] = [];
  const call: NativeCall = async <T>(
    command: string,
    args?: Record<string, unknown>,
  ) => {
    calls.push({ command, ...(args ? { args } : {}) });
    const result = results[command];
    if (result instanceof Error) throw result;
    return result as T;
  };
  return { call, calls };
}

describe("capture retention", () => {
  it("keeps recordings by default and ignores unknown values", () => {
    assert.equal(loadCaptureRetentionDays(memoryStorage()), 0);
    assert.equal(
      loadCaptureRetentionDays(memoryStorage({ [CAPTURE_RETENTION_KEY]: "5" })),
      0,
    );
    const storage = memoryStorage();
    saveCaptureRetentionDays(30, storage);
    assert.equal(loadCaptureRetentionDays(storage), 30);
    assert.equal(retentionLabel(0), "Until I delete them");
    assert.equal(retentionLabel(1), "1 day");
    assert.equal(retentionLabel(90), "90 days");
  });

  it("only asks the native side to purge when a limit is set", async () => {
    const keep = recordingCalls();
    assert.equal(await applyCaptureRetention(keep.call, 0), 0);
    assert.deepEqual(keep.calls, []);

    const week = recordingCalls({ purge_local_captures: 3 });
    assert.equal(await applyCaptureRetention(week.call, 7), 3);
    assert.deepEqual(week.calls, [
      { command: "purge_local_captures", args: { olderThanDays: 7 } },
    ]);
  });

  it("counts what a shorter period deletes now, as the native purge does", () => {
    const now = Date.UTC(2026, 10, 22, 12);
    const day = 86_400_000;
    const captures = [
      { createdAtMs: now - 10 * day },
      { createdAtMs: now - 2 * day },
      { createdAtMs: now - 3 * day, pinned: true },
      // From a file of another app: kept from the day it came in.
      { createdAtMs: now - 300 * day, addedAtMs: now - 60_000 },
      { createdAtMs: now - day + 1 },
      { createdAtMs: now - 60_000 },
    ];
    assert.equal(countExpiredCaptures(captures, 0, now), 0);
    assert.equal(countExpiredCaptures(captures, 1, now), 2);
    assert.equal(countExpiredCaptures(captures, 7, now), 1);
    assert.equal(countExpiredCaptures(captures, 30, now), 0);
    assert.equal(countExpiredCaptures([], 1, now), 0);
  });
});

describe("delete all my data", () => {
  it("removes recordings, saved keys and every Sonolect setting", async () => {
    const storage = memoryStorage({
      "sonolect.dictionaryEntries": "[]",
      "sonolect.providers.v1": "{}",
      "sonolect.transcriptDraft": "{}",
      "other-app.setting": "keep",
    });
    const { call, calls } = recordingCalls({ purge_local_captures: 4 });

    const result = await deleteAllLocalData(call, storage);

    assert.equal(result.recordingsRemoved, 4);
    assert.equal(result.settingsRemoved, 3);
    assert.deepEqual(result.problems, []);
    assert.deepEqual([...storage.data.keys()], ["other-app.setting"]);
    assert.deepEqual(calls, [
      { command: "purge_local_captures", args: { olderThanDays: null } },
      { command: "reader_purge_books" },
      ...["openrouter", "opencode", "openai", "groq", "deepgram", "server"].map(
        (provider) => ({ command: "delete_provider_key", args: { provider } }),
      ),
      { command: "forget_ai_tools" },
      { command: "own_program_forget" },
      { command: "calendar_forget" },
      { command: "diagnostics_clear" },
      { command: "bubble_put", args: { edge: "bottom", follows: "window" } },
      { command: "assistant_forget" },
      { command: "notes_window_forget" },
    ]);
  });

  it("still clears settings and reports when recordings cannot be deleted", async () => {
    const storage = memoryStorage({ "sonolect.snippets": "[]" });
    const { call } = recordingCalls({
      purge_local_captures: new Error("disk is read-only"),
      delete_provider_key: new Error("Secure key storage requires Windows."),
    });

    const result = await deleteAllLocalData(call, storage);

    assert.equal(result.recordingsRemoved, 0);
    assert.equal(result.settingsRemoved, 1);
    assert.deepEqual(result.problems, ["Recordings: disk is read-only"]);
    assert.equal(storage.data.size, 0);
  });

  it("deletes the rest when the reader's documents cannot be deleted, and says so", async () => {
    const storage = memoryStorage({ "sonolect.reader.v1": "{}" });
    const problem =
      "Some documents of your library could not be deleted. (permission denied)";
    const { call, calls } = recordingCalls({
      purge_local_captures: 2,
      reader_purge_books: new Error(problem),
    });

    const result = await deleteAllLocalData(call, storage);

    assert.equal(result.recordingsRemoved, 2);
    assert.deepEqual(result.problems, [problem]);
    // What comes after the documents is deleted all the same.
    assert.equal(calls.at(-1)?.command, "notes_window_forget");
    assert.ok(
      calls.some(({ command }) => command === "delete_provider_key"),
      "the keys are deleted",
    );
    assert.equal(storage.data.size, 0);
  });

  it("first stops what still works with the documents", async () => {
    const order: string[] = [];
    const { call } = recordingCalls();
    const leave = [
      beforeDeletingAll(() => {
        order.push("reader stops");
        throw new Error("already gone");
      }),
      beforeDeletingAll(() => void order.push("another stops")),
    ];
    const deleteAll = () =>
      deleteAllLocalData(
        async <T>(command: string, args?: Record<string, unknown>) => {
          order.push(command);
          return call<T>(command, args);
        },
        memoryStorage(),
      );
    const { problems } = await deleteAll();
    assert.deepEqual(problems, [], "the native side stops it all the same");
    assert.deepEqual(order.slice(0, 2), ["reader stops", "another stops"]);
    assert.ok(order.includes("reader_purge_books"));
    for (const stop of leave) stop();
    order.length = 0;
    await deleteAll();
    assert.equal(order[0], "purge_local_captures");
  });

  it("forgets the sync key and state first, in a build with sync", async () => {
    const storage = memoryStorage({ "sonolect.sync.newerSchema": "1" });
    const order: string[] = [];
    const { call, calls } = recordingCalls({ purge_local_captures: 2 });
    const result = await deleteAllLocalData(
      async <T>(command: string, args?: Record<string, unknown>) => {
        order.push(command);
        return call<T>(command, args);
      },
      storage,
      {
        forgetSync: async () => {
          order.push("forget sync");
        },
      },
    );
    assert.deepEqual(result.problems, []);
    assert.equal(order[0], "forget sync");
    assert.deepEqual(
      [...new Set(calls.map(({ command }) => command))],
      [
        "purge_local_captures",
        "reader_purge_books",
        "delete_provider_key",
        "forget_ai_tools",
        "own_program_forget",
        "calendar_forget",
        "diagnostics_clear",
        "bubble_put",
        "assistant_forget",
        "notes_window_forget",
      ],
    );
    assert.equal(storage.data.size, 0);
  });

  it("deletes the rest when sync cannot be forgotten, and says so", async () => {
    const { call } = recordingCalls({ purge_local_captures: 1 });
    const result = await deleteAllLocalData(call, memoryStorage(), {
      forgetSync: async () => {
        throw new Error("the keychain is locked");
      },
    });
    assert.equal(result.recordingsRemoved, 1);
    assert.deepEqual(result.problems, ["Sync: the keychain is locked"]);
  });

  it("reports genuine keychain deletion errors when deleting provider keys", async () => {
    const { call } = recordingCalls({
      purge_local_captures: 0,
      delete_provider_key: new Error("Could not delete the saved key."),
    });
    const result = await deleteAllLocalData(call, memoryStorage());
    assert.deepEqual(
      result.problems,
      ["openrouter", "opencode", "openai", "groq", "deepgram", "server"].map(
        (provider) => `API key (${provider}): Could not delete the saved key.`,
      ),
    );
  });
});

describe("how long the sound stays", () => {
  it("is as long as the text, unless the user chooses less", () => {
    assert.equal(loadSoundRetentionDays(0, memoryStorage()), 0);
    const storage = memoryStorage();
    saveSoundRetentionDays(7, storage);
    assert.equal(loadSoundRetentionDays(0, storage), 7);
    assert.equal(loadSoundRetentionDays(30, storage), 7);
    // The text goes sooner now, and the sound goes with it.
    assert.equal(loadSoundRetentionDays(7, storage), 0);
    assert.equal(
      loadSoundRetentionDays(
        0,
        memoryStorage({ [SOUND_RETENTION_SETTING]: "5" }),
      ),
      0,
    );
    // The setting of the recordings is another one, and stays as it was.
    assert.equal(loadCaptureRetentionDays(storage), 0);
    assert.ok(soundChoices(30).every((days) => days < 30));
  });

  it("asks for the sound only when it goes sooner", async () => {
    const both = recordingCalls({ purge_local_captures: 2 });
    assert.equal(await applyCaptureRetention(both.call, 30, 7), 2);
    assert.deepEqual(both.calls, [
      { command: "purge_local_captures", args: { olderThanDays: 30 } },
      { command: "purge_local_sounds", args: { olderThanDays: 7 } },
    ]);
    const forEver = recordingCalls();
    assert.equal(await applyCaptureRetention(forEver.call, 0, 7), 0);
    assert.deepEqual(
      forEver.calls.map(({ command }) => command),
      ["purge_local_sounds"],
    );
    const before = recordingCalls({ purge_local_captures: 1 });
    await applyCaptureRetention(before.call, 30, 0);
    assert.deepEqual(
      before.calls.map(({ command }) => command),
      ["purge_local_captures"],
    );
  });

  it("counts only recordings that have a sound to lose", () => {
    const day = 24 * 60 * 60 * 1000;
    const old = { createdAtMs: 0 };
    const recordings = [
      old,
      { ...old, hasAudio: false },
      { ...old, pinned: true },
      { createdAtMs: 9 * day },
    ];
    assert.equal(countExpiredSounds(recordings, 7, 10 * day), 1);
    assert.equal(countExpiredSounds(recordings, 0, 10 * day), 0);
  });
});
