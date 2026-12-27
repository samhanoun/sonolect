import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import type { SavedCapture } from "./captureStorage";
import type { NativeCall } from "./privacyControls";
import {
  OWN_LANGUAGE,
  STOPPED,
  retryProgress,
  retrySeen,
  startRetries,
  stopRetries,
  useRetries,
  type RetryTools,
} from "./retries";

const capture = (
  id: string,
  change: Partial<SavedCapture> = {},
): SavedCapture => ({
  id,
  createdAtMs: 1,
  durationMs: 5_000,
  transcript: "old words",
  error: null,
  language: "de-DE",
  kind: "recording",
  ...change,
});

type Asked = { command: string; args: Record<string, unknown> };

function tools(
  answer: (id: string) => unknown,
  change: Partial<RetryTools> = {},
) {
  const asked: Asked[] = [];
  const told: Parameters<RetryTools["finished"]>[0][number][] = [];
  const heard: unknown[] = [];
  const call = (async (command: string, args: Record<string, unknown> = {}) => {
    asked.push({ command, args });
    return command === "retry_local_capture"
      ? await answer(String(args.id))
      : undefined;
  }) as NativeCall;
  const made: RetryTools = {
    call,
    cleanUp: async (_, { text }) => ({ text: `${text}.`, writing: "light" }),
    stopCleaning: () => undefined,
    refresh: async () => undefined,
    finished: (ends) => void told.push(...ends),
    heard: (...one) => void heard.push(one),
    ...change,
  };
  return { made, asked, told, heard };
}

const CHOICE = { modelPath: null, language: OWN_LANGUAGE };

beforeEach(() => useRetries.setState({ ends: {} }));

test("they come one after the other, each in its own language", async () => {
  let running = 0;
  const { made, asked, told } = tools(async (id) => {
    running += 1;
    assert.equal(running, 1);
    const { waiting, done, all } = useRetries.getState();
    assert.equal(waiting.length + done, all - 1);
    await new Promise((resolve) => setTimeout(resolve, 1));
    running -= 1;
    return { text: id === "b" ? "old words" : "new words" };
  });
  await startRetries(
    [
      capture("a"),
      capture("b", { language: null }),
      capture("c", { transcript: null }),
    ],
    CHOICE,
    made,
  );
  assert.deepEqual(
    asked.map(({ args }) => [args.id, args.language]),
    [
      ["a", "de"],
      ["b", "auto"],
      ["c", "de"],
    ],
  );
  assert.deepEqual(told, [
    { id: "a", end: "new" },
    { id: "b", end: "same" },
    { id: "c", end: "first" },
  ]);
  const { running: after, all, ends } = useRetries.getState();
  assert.deepEqual([after, all], [undefined, 0]);
  assert.deepEqual(ends, { a: "new", b: "same", c: "first" });
  retrySeen("a");
  assert.deepEqual(Object.keys(useRetries.getState().ends), ["b", "c"]);
});

test("a dictation is cleaned up again, and a recording is not", async () => {
  const { made, asked, heard } = tools(() => ({ text: "new words" }));
  const choice = { ...CHOICE, cleanup: "light" as const };
  await startRetries(
    [
      capture("a", { kind: "dictation" }),
      capture("b"),
      capture("c", { kind: "dictation", transcript: null }),
    ],
    choice,
    made,
  );
  assert.deepEqual(
    asked.map(({ command, args }) => [command, args.id]),
    [
      ["retry_local_capture", "a"],
      ["save_text_again", "a"],
      ["retry_local_capture", "b"],
      ["retry_local_capture", "c"],
      ["save_text_again", "c"],
    ],
  );
  assert.deepEqual(asked[1]!.args, {
    id: "a",
    text: "new words.",
    writing: "light",
    words: 2,
  });
  // The native side is not told what is done here.
  assert.equal("cleanup" in asked[0]!.args, false);
  // The one without a text was never counted.
  assert.equal(heard.length, 1);
});

test("the same words written in another way are a new text", async () => {
  const dictation = capture("a", {
    kind: "dictation",
    finalText: "Old words!",
  });
  const { made, told } = tools(() => ({ text: "old words" }));
  await startRetries([dictation], { ...CHOICE, cleanup: "off" }, made);
  assert.equal(told[0]?.end, "new");
});

test("stopping leaves the text as it was, also of those that wait", async () => {
  const { made, asked, told } = tools(async () => {
    retryProgress({ captureId: "a", percent: 40, waits: true });
    assert.deepEqual(useRetries.getState().running, {
      id: "a",
      percent: 40,
      waits: true,
      cleaning: false,
    });
    // News about another one is not about this one.
    retryProgress({ captureId: "x", percent: 90, waits: false });
    assert.equal(useRetries.getState().running?.percent, 40);
    stopRetries(made);
    throw new Error(STOPPED);
  });
  await startRetries([capture("a"), capture("b")], CHOICE, made);
  assert.deepEqual(
    asked.map(({ command, args }) => [command, args.id]),
    [
      ["retry_local_capture", "a"],
      ["stop_attempt", "a"],
    ],
  );
  assert.deepEqual(told, [{ id: "a" }]);
  assert.deepEqual(useRetries.getState().ends, {});
});

test("one with two languages is heard and cleaned up in both", async () => {
  const cleaned: unknown[] = [];
  const { made, asked } = tools(
    () => ({ text: "bonjour hello", language: "fr", languages: ["fr", "en"] }),
    {
      cleanUp: async (_, said) => {
        cleaned.push(said);
        return { text: said.text, writing: "light" };
      },
    },
  );
  const mixed = { language: "fr", languages: ["fr", "en"] };
  await startRetries(
    [capture("a", { kind: "dictation", ...mixed })],
    { ...CHOICE, cleanup: "light" },
    made,
  );
  assert.equal(asked[0]!.args.language, "auto", "one of them would be wrong");
  assert.deepEqual(cleaned, [{ text: "bonjour hello", ...mixed }]);
});

test("stopped while it is cleaned up, the old text comes back", async () => {
  const stopping = (change: Partial<RetryTools> = {}) =>
    tools(() => ({ text: "new words" }), {
      cleanUp: async (_, { text }) => {
        assert.equal(useRetries.getState().running?.cleaning, true);
        stopRetries(tools(() => undefined).made);
        return { text: `${text}.`, writing: "rules" };
      },
      ...change,
    });
  const dictation = (id: string, change: Partial<SavedCapture> = {}) =>
    capture(id, { kind: "dictation", ...change });
  const choice = { ...CHOICE, cleanup: "light" as const };
  const commands = (asked: Asked[]) => asked.map(({ command }) => command);

  const one = stopping();
  await startRetries([dictation("a"), dictation("b")], choice, one.made);
  assert.deepEqual(commands(one.asked), [
    "retry_local_capture",
    "restore_previous_text",
  ]);
  assert.deepEqual(one.told, [{ id: "a" }]);
  assert.deepEqual(useRetries.getState().ends, {});

  // The same words: nothing took the place of anything.
  const same = stopping();
  await startRetries(
    [dictation("a", { transcript: "new  words" })],
    choice,
    same.made,
  );
  assert.deepEqual(commands(same.asked), ["retry_local_capture"]);
  assert.deepEqual(same.told, [{ id: "a" }]);

  // A first text is worth more than none.
  const first = stopping();
  await startRetries(
    [dictation("a", { transcript: null })],
    choice,
    first.made,
  );
  assert.deepEqual(commands(first.asked), [
    "retry_local_capture",
    "save_text_again",
  ]);
  assert.deepEqual(first.told, [{ id: "a", end: "first" }]);

  // What could not be put back is said.
  const broken = stopping({
    call: (async (command: string) => {
      if (command === "restore_previous_text") throw new Error("Disk full.");
      return { text: "new words" };
    }) as NativeCall,
  });
  await startRetries([dictation("a")], choice, broken.made);
  assert.deepEqual(broken.told, [{ id: "a", problem: "Disk full." }]);
});

test("one that fails does not keep the next from its turn", async () => {
  const { made, told } = tools((id) => {
    if (id === "a") throw new Error("Broken.");
    return { text: "new words" };
  });
  await startRetries([capture("a"), capture("b")], CHOICE, made);
  assert.deepEqual(told, [
    { id: "a", problem: "Broken." },
    { id: "b", end: "new" },
  ]);
});
