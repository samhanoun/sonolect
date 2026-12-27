import assert from "node:assert/strict";
import { test } from "node:test";
import { bestOf } from "./assistantPrompt";
import type { SavedCapture } from "./captureStorage";
import { libraryView } from "./libraryView";
import { bestFirst, matchScore, rarity } from "./ranking";

const score = (words: Record<string, number>, text: string, title = "") =>
  matchScore(
    Object.entries(words).map(([word, weight]) => ({ word, weight })),
    { title, text },
  );

test("a word that few texts have counts more", () => {
  assert.ok(rarity(1, 1_000) > rarity(100, 1_000));
  assert.ok(rarity(1_000, 1_000) > 0);
  assert.ok(rarity(0, 0) > 0);
});

test("a title counts more than a text, and a word more than a part of one", () => {
  const ada = { ada: 1 };
  assert.ok(score(ada, "", "ada") > score(ada, "ada ada ada ada ada ada"));
  assert.ok(score(ada, "ask ada") > score(ada, "in canada"));
  assert.ok(score(ada, "ada and ada") > score(ada, "ada and bob"));
  assert.equal(score(ada, "nobody"), 0);
});

test("words near each other count more, wherever they are", () => {
  const both = { plan: 1, harbour: 1 };
  const far = `plan ${"and so on ".repeat(50)} harbour`;
  assert.ok(score(both, "the harbour plan") > score(both, far));
  // Said together once is enough, also when each is said elsewhere too.
  assert.ok(score(both, `${far} harbour plan`) > score(both, `${far} harbour`));
});

test("what answers equally well stays in its order", () => {
  const items = ["one word", "two word", "word", "none"];
  assert.deepEqual(
    bestFirst(items, [{ word: "word", weight: 1 }], (text) => ({
      title: "",
      text,
    })),
    items,
  );
});

const capture = (
  id: string,
  transcript: string,
  change: Partial<SavedCapture> = {},
): SavedCapture => ({
  id,
  createdAtMs: 1_000 - Number(id),
  durationMs: 5_000,
  transcript,
  error: null,
  language: "en",
  ...change,
});

test("the library and the assistant have one order", () => {
  const captures = [
    capture("1", `The plan. ${"Something else was said. ".repeat(20)} Harbour`),
    capture("2", "The harbour plan is late."),
    capture("3", "Nothing about it", { title: "Harbour plan" }),
    capture("4", "The plan for the harbour, the harbour plan."),
    capture("5", "Only the plan."),
  ];
  const ids = (found: readonly { id?: unknown }[]) => found.map(({ id }) => id);
  const query = "harbour plan";
  const inLibrary = ids(libraryView(captures, { query, sort: "best" }));
  assert.deepEqual(inLibrary, ["3", "4", "2", "1"]);
  // Newest first stays the order that is not asked for.
  assert.deepEqual(ids(libraryView(captures, { query })), ["1", "2", "3", "4"]);
  const entries = captures.map(({ id, title, transcript }) => ({
    id,
    title,
    excerpt: transcript,
  }));
  const having = (word: string) => {
    const recordings = entries.filter(({ title = "", excerpt }) =>
      `${title} ${excerpt}`.toLowerCase().includes(word),
    );
    return { found: recordings.length, recordings };
  };
  const words = query.split(" ");
  assert.deepEqual(ids(bestOf(words.map(having), words)), [
    ...inLibrary,
    // The assistant also takes a text that has only one of the words.
    "5",
  ]);
});

test("20,000 recordings are put in order while somebody types", () => {
  const words = "plan harbour budget meeting late early number paper".split(
    " ",
  );
  const captures = Array.from({ length: 20_000 }, (_, index) =>
    capture(
      String(index),
      Array.from(
        { length: 80 },
        (_, at) => words[(index * 7 + at * 3) % words.length],
      ).join(" ") + ` text ${index}`,
      { createdAtMs: index, ...(index % 9 ? {} : { title: `The ${index}` }) },
    ),
  );
  const timed = (query: string) => {
    const start = performance.now();
    const found = libraryView(captures, { query, sort: "best" });
    return { found, ms: performance.now() - start };
  };
  const first = timed("budget");
  const next = timed("budget harbour late");
  const rare = timed("text 19999");
  console.log(
    `best of 20,000: ${first.ms.toFixed(0)} ms the first time, then ${next.ms.toFixed(0)} ms for three words and ${rare.ms.toFixed(0)} ms for a rare one`,
  );
  assert.equal(next.found.length, 20_000);
  assert.equal(rare.found[0]?.id, "19999");
  assert.ok(next.ms < 1_500 && rare.ms < 1_500);
});
