import assert from "node:assert/strict";
import { test } from "node:test";
import type { SavedCapture } from "./captureStorage";
import {
  buildInsights,
  busiest,
  countWords,
  dictationStreak,
  groupDays,
  isDictated,
  speakingMs,
  topWords,
} from "./insights";
import { timeSpan } from "./lib/format";

// A Wednesday afternoon.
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

test("words are counted in every script", () => {
  assert.equal(countWords("Hello, dear Ada!"), 3);
  assert.equal(countWords("  "), 0);
  // The signs that French sets apart are no words.
  assert.equal(countWords("Vraiment ? L’été : oui !"), 3);
  assert.ok(countWords("今日は会議があります") >= 3);
  assert.equal(countWords("안녕하세요 여러분"), 2);
});

test("only what the user dictated here is counted", () => {
  assert.ok(isDictated(dictated()));
  assert.ok(!isDictated(dictated({ kind: "recording" })));
  assert.ok(!isDictated(dictated({ kind: "file" })));
  assert.ok(!isDictated(dictated({ transcript: null })));
  assert.ok(!isDictated(dictated({ conflictOf: "1" })));
  // Dictated here, then changed on the phone: it comes back with an origin.
  assert.ok(isDictated(dictated({ origin: "desktop" })));
  const { kind: _, ...old } = dictated();
  assert.ok(isDictated(old));
  assert.ok(!isDictated({ ...old, origin: "mobile" }));
  assert.ok(!isDictated({ ...old, extra: { dictated: false } }));
  const speaker = (name: string) => ({
    startMs: 0,
    endMs: 1,
    text: "hi",
    speaker: name,
  });
  assert.ok(!isDictated({ ...old, segments: [speaker("A"), speaker("B")] }));
});

test("the silence around the words is no speaking time", () => {
  const segments = [
    { startMs: 1_000, endMs: 3_000, text: "a" },
    { startMs: 5_000, endMs: 6_000, text: "b" },
  ];
  assert.equal(speakingMs(dictated({ durationMs: 9_000, segments })), 3_000);
  assert.equal(speakingMs(dictated({ durationMs: 2_000, segments })), 2_000);
  assert.equal(speakingMs(dictated({ durationMs: 9_000 })), 9_000);
});

test("speed is what was said, and time saved is what was written", () => {
  const insights = buildInsights(
    [
      dictated({
        // 120 words in a minute, of which 80 were left after the clean-up.
        transcript: "word ".repeat(120),
        finalText: "word ".repeat(80),
        words: 80,
        app: "Editor",
      }),
    ],
    { now: NOW, typingSpeed: 40 },
  );
  assert.equal(insights.words, 80);
  assert.equal(insights.wordsPerMinute, 120);
  // Two minutes to type them, one to say them.
  assert.equal(insights.savedMs, 60_000);
  assert.deepEqual(insights.apps, [
    { name: "Editor", words: 80, dictations: 1 },
  ]);
  const fast = buildInsights([dictated()], { now: NOW, typingSpeed: 200 });
  assert.equal(fast.savedMs, 0);
  const short = buildInsights([dictated({ durationMs: 3_000 })], { now: NOW });
  assert.equal(short.wordsPerMinute, undefined);
});

test("a period has all its days, also the quiet ones", () => {
  const captures = [
    dictated(),
    dictated({ createdAtMs: at(6, 0) }),
    dictated({ createdAtMs: at(7, 23) }),
    dictated({ createdAtMs: at(-1) }),
  ];
  const week = buildInsights(captures, { now: NOW, period: 7 });
  assert.equal(week.dictations, 2);
  assert.deepEqual(
    week.days.map(({ dictations }) => dictations),
    [1, 0, 0, 0, 0, 0, 1],
  );
  assert.equal(new Date(week.days[0]!.atMs).getDate(), 11);
  const everything = buildInsights(captures, { now: NOW });
  assert.equal(everything.dictations, 3);
  assert.equal(everything.days.length, 8);
  // Wednesday is the third day of the week, at nine.
  assert.equal(week.weekdays[2], 3);
  assert.equal(busiest(week.hours), 0);
  assert.equal(busiest([0, 0]), undefined);
});

test("a long period is drawn by week, then by month", () => {
  const days = (length: number) =>
    Array.from({ length }, (_, index) => ({
      atMs: at(length - 1 - index, 0),
      words: 1,
      dictations: 1,
    }));
  assert.equal(groupDays(days(30)).length, 30);
  const weeks = groupDays(days(365));
  assert.equal(weeks[0]?.span, "week");
  assert.ok(weeks.length <= 54);
  assert.ok(weeks.every(({ atMs }) => new Date(atMs).getDay() === 1));
  const months = groupDays(days(900));
  assert.equal(months[0]?.span, "month");
  assert.equal(
    months.reduce((total, { words }) => total + words, 0),
    900,
  );
});

test("nothing dictated gives zeros, not an error", () => {
  const nothing = buildInsights([], { now: NOW, period: 30 });
  assert.equal(nothing.words, 0);
  assert.equal(nothing.days.length, 30);
  assert.equal(nothing.longest, undefined);
  assert.deepEqual(dictationStreak([], NOW), { current: 0, longest: 0 });
  assert.deepEqual(topWords([]), []);
});

test("languages are counted, not the request to detect one", () => {
  const { languages } = buildInsights(
    [
      dictated({ language: "fr", transcript: "un deux trois quatre" }),
      dictated(),
      dictated({ language: "auto" }),
      dictated({ language: null }),
    ],
    { now: NOW },
  );
  assert.deepEqual(
    languages.map(({ name, words }) => [name, words]),
    [
      ["fr", 4],
      ["en", 3],
    ],
  );
});

test("a streak goes on until a day without a dictation is over", () => {
  const on = (...days: number[]) =>
    days.map((day) => dictated({ createdAtMs: at(day, 23) }));
  assert.deepEqual(dictationStreak(on(1, 2, 3, 5, 6, 7, 8), NOW), {
    current: 3,
    longest: 4,
  });
  assert.equal(dictationStreak(on(0, 1), NOW).current, 2);
  assert.equal(dictationStreak(on(2, 3), NOW).current, 0);
  // Across the change to summer time and back, wherever this runs.
  const year = Array.from({ length: 400 }, (_, day) => day);
  assert.equal(dictationStreak(on(...year), NOW).longest, 400);
});

test("the own words come without common ones, codes and addresses", () => {
  const said = (transcript: string) => dictated({ transcript });
  const words = topWords(
    [
      said("The Budget is late. This budget, (budget) and that."),
      said("Le budget est prêt. Ada, Ada, Ada."),
      said("ada@example.com ada@example.com ada@example.com"),
      said("A1B2C3 A1B2C3 A1B2C3 example.com example.com example.com"),
      said("l’école l’école l'école"),
    ],
    { now: NOW },
  );
  assert.deepEqual(words, [
    { word: "budget", count: 4 },
    { word: "Ada", count: 3 },
    { word: "l'école", count: 3 },
  ]);
});

test("the numbers of 5,000 dictations are there at once", () => {
  const captures = Array.from({ length: 5_000 }, (_, index) =>
    dictated({
      createdAtMs: at(index % 365),
      transcript: "Some words that somebody said into it. ".repeat(8),
      finalText: "Some words that somebody said into it. ".repeat(8),
    }),
  );
  const start = performance.now();
  buildInsights(captures, { now: NOW });
  dictationStreak(captures, NOW);
  const counted = performance.now() - start;
  topWords(captures, { now: NOW });
  const total = performance.now() - start;
  console.log(
    `insights: ${counted.toFixed(0)} ms, with words ${total.toFixed(0)} ms`,
  );
  assert.ok(total < 5_000);
});

test("a length is written in the unit that suits it", () => {
  const written = [400, 12_000, 59_700, 1_865_000, 3_600_000, 8_100_000].map(
    (ms) => timeSpan(ms, "en"),
  );
  assert.deepEqual(written, [
    "0 sec",
    "12 sec",
    "1 min",
    "31 min",
    "1 hr",
    "2 hr 15 min",
  ]);
});
