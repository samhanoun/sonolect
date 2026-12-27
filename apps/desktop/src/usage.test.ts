import assert from "node:assert/strict";
import { test } from "node:test";
import type { SavedCapture } from "./captureStorage";
import {
  buildInsights,
  countDays,
  dayKey,
  dictationStreak,
  type Usage,
} from "./insights";
import type { NativeCall } from "./privacyControls";
import { countDictation, forgetUsage, readUsage, useUsage } from "./usage";

const NOW = new Date(2026, 5, 17, 15, 30);
const at = (daysAgo: number, hour = 9) =>
  new Date(2026, 5, 17 - daysAgo, hour).getTime();
let made = 0;
const dictated = (change: Partial<SavedCapture> = {}): SavedCapture => ({
  id: String((made += 1)),
  createdAtMs: at(0),
  durationMs: 60_000,
  transcript: "one two three",
  error: null,
  language: "en",
  kind: "dictation",
  ...change,
});

/** As the native side keeps the numbers. */
function file(usage?: Usage, joins = 0) {
  let kept: Usage | undefined = usage;
  let left = joins;
  const asked: { command: string; args?: Record<string, unknown> }[] = [];
  const call = (async (command: string, args?: Record<string, unknown>) => {
    asked.push(args ? { command, args } : { command });
    if (command === "usage_counts") return kept ?? null;
    if (command === "usage_forget") kept = { sinceMs: 1, days: {} };
    if (command !== "usage_begin") return undefined;
    if (left > 0) {
      left -= 1;
      return false;
    }
    kept = { days: args!.days as Usage["days"] };
    return true;
  }) as NativeCall;
  return { call, asked };
}

test("the numbers begin with what is in the library, once", async () => {
  const captures = [
    dictated({ id: "1", createdAtMs: at(3), app: "Mail", title: "Private" }),
    dictated({ id: "2" }),
    dictated({ id: "3", kind: "recording" }),
  ];
  const { call, asked } = file(undefined, 1);
  let lists = 0;
  const list = async () => {
    lists += 1;
    return captures;
  };
  const usage = await readUsage(call, list);
  // One had joined the library meanwhile: it was read again.
  assert.equal(lists, 2);
  assert.deepEqual(asked.at(-2)?.args?.seen, ["2", "1"]);
  assert.deepEqual(Object.keys(usage!.days).sort(), [
    "2026-06-14",
    "2026-06-17",
  ]);
  assert.equal(useUsage.getState().usage, usage);
  await readUsage(call, list);
  assert.equal(lists, 2);
  // Never a text or a title.
  assert.doesNotMatch(JSON.stringify(asked), /Private|one two/);
});

test("the numbers are the same from the file and from the library", () => {
  const captures = Array.from({ length: 60 }, (_, index) =>
    dictated({
      createdAtMs: at(index % 40, index % 24),
      app: index % 3 ? "Mail" : null!,
      language: index % 5 ? "en" : "fr",
      transcript: "word ".repeat(index + 1),
    }),
  );
  const usage: Usage = {
    days: JSON.parse(JSON.stringify(countDays(captures))) as Usage["days"],
  };
  for (const period of [7, 30, 0] as const) {
    const { longest: _, ...kept } = buildInsights([], {
      period,
      now: NOW,
      usage,
    });
    const { longest, ...counted } = buildInsights(captures, {
      period,
      now: NOW,
    });
    assert.ok(longest);
    assert.deepEqual(kept, counted);
  }
  assert.deepEqual(
    dictationStreak([], NOW, usage),
    dictationStreak(captures, NOW),
  );
});

test("a week is held against the one before it", () => {
  const captures = [
    dictated(),
    dictated({ createdAtMs: at(6) }),
    dictated({ createdAtMs: at(7) }),
    dictated({ createdAtMs: at(13) }),
    dictated({ createdAtMs: at(14) }),
  ];
  const { before, dictations } = buildInsights(captures, {
    period: 7,
    now: NOW,
  });
  assert.equal(dictations, 2);
  assert.deepEqual(before, { dictations: 2, words: 6 });
  // Nothing to compare: a rise from nothing says nothing.
  const first = buildInsights([dictated()], { period: 7, now: NOW });
  assert.equal(first.before, undefined);
  assert.equal(buildInsights(captures, { now: NOW }).before, undefined);
});

test("a dictation is told in counts, on the day of the user", async () => {
  const { call, asked } = file({ days: {} });
  await countDictation(call, "9-1", {
    said: "um hello there Ada",
    written: "Hello there, Ada.",
    app: "Mail",
    now: NOW,
  });
  assert.deepEqual(asked, [
    {
      command: "count_dictation",
      args: {
        id: "9-1",
        ended: {
          day: "2026-06-17",
          hour: 15,
          words: 3,
          said: 4,
          app: "Mail",
        },
      },
    },
  ]);
  assert.equal(dayKey(new Date(2026, 0, 5)), "2026-01-05");
});

test("a dictation in which nothing was said is not counted yet", async () => {
  const { call, asked } = file({ days: {} });
  await countDictation(call, "9-1", { said: " ", written: "", now: NOW });
  assert.deepEqual(asked, []);
});

test("removed numbers go on from nothing", async () => {
  const { call } = file({ days: countDays([dictated()]) });
  await forgetUsage(call);
  assert.deepEqual(useUsage.getState().usage, { sinceMs: 1, days: {} });
  // The library is not counted again.
  const listed = await readUsage(call, () => Promise.reject(new Error("no")));
  assert.deepEqual(listed?.days, {});
});
