import assert from "node:assert/strict";
import { test } from "node:test";
import type { SavedCapture } from "./captureStorage";
import {
  appChoices,
  languageChoices,
  libraryView,
  searchTerms,
  type LibraryNarrow,
} from "./libraryView";
import { suggestTags, tagCounts, tagsOf, tidyTag, withNewName } from "./tags";

test("a tag is read from a recording and from a note", () => {
  assert.deepEqual(tagsOf({ extra: { tags: ["Work", 3, "Ada"] } }), [
    "Work",
    "Ada",
  ]);
  assert.deepEqual(tagsOf({ tags: ["Work"] }), ["Work"]);
  // What another version may write there is no reason to fail.
  assert.deepEqual(tagsOf({ extra: { tags: "Work" } }), []);
  assert.deepEqual(tagsOf({}), []);
});

test("a tag is one short line without its sign", () => {
  assert.equal(tidyTag("  #To   do \n"), "To do");
  assert.equal(tidyTag("#"), "");
  assert.equal([...tidyTag("😀".repeat(60))].length, 40);
});

test("tags are counted together, however they are written", () => {
  assert.deepEqual(
    tagCounts(
      [{ extra: { tags: ["Work"] } }, { extra: { tags: ["work", "Ada"] } }],
      [{ tags: ["Ada"] }, { tags: ["Ada"] }],
    ),
    [
      { tag: "Ada", count: 3 },
      { tag: "Work", count: 2 },
    ],
  );
});

test("what begins with the letters is suggested first, and nothing twice", () => {
  const all = ["Homework", "Work", "Workshop", "Ada"].map((tag) => ({
    tag,
    count: 1,
  }));
  assert.deepEqual(suggestTags(all, "wor", []), [
    "Work",
    "Workshop",
    "Homework",
  ]);
  assert.deepEqual(suggestTags(all, "wor", ["work"]), ["Workshop", "Homework"]);
  assert.deepEqual(suggestTags(all, "", [], 2), ["Homework", "Work"]);
});

// A Wednesday afternoon.
const NOW = new Date(2026, 5, 17, 15, 30);
const at = (daysAgo: number, hour = 9) =>
  new Date(2026, 5, 17 - daysAgo, hour).getTime();
const capture = (
  id: string,
  daysAgo: number,
  tags: string[],
  change: Partial<SavedCapture> = {},
): SavedCapture => ({
  id,
  createdAtMs: at(daysAgo),
  durationMs: 5_000,
  transcript: `Text ${id}`,
  error: null,
  language: "en",
  extra: { tags },
  ...change,
});
const CAPTURES = [
  capture("a", 0, ["Work", "Ada"], { app: "Mail" }),
  capture("b", 6, ["work"], { app: "Mail", language: "de-DE", pinned: true }),
  capture("c", 7, ["Ada"], { language: "de", app: "Editor" }),
  capture("d", 30, [], { language: null }),
];
const found = (narrow: LibraryNarrow, query = "") =>
  libraryView(CAPTURES, { narrow, query, now: NOW })
    .map(({ id }) => id)
    .join("");

test("every filter narrows what the others leave", () => {
  assert.equal(found({}), "abcd");
  assert.equal(found({ tags: ["work"] }), "ab");
  assert.equal(found({ tags: ["work", "ada"] }), "a");
  assert.equal(found({ app: "Mail", language: "de" }), "b");
  assert.equal(found({ language: "de" }), "bc");
  assert.equal(found({ tags: ["Ada"], time: "week" }), "a");
  assert.equal(found({ tags: ["Ada"] }, "text c"), "c");
  assert.equal(
    libraryView(CAPTURES, {
      filter: "favourites",
      narrow: { tags: ["work"] },
      now: NOW,
    }).length,
    1,
  );
  // A tag is found by the search too.
  assert.equal(found({}, "work"), "ab");
});

test("written as it is shown, only the tag is looked for", () => {
  const captures = [
    { ...CAPTURES[0]!, id: "a", transcript: "We work.", extra: {} },
    { ...CAPTURES[0]!, id: "b", extra: { tags: ["Work", "Summer 2027"] } },
    { ...CAPTURES[0]!, id: "c", extra: { tags: ["Homework"] } },
  ];
  const ids = (query: string) =>
    libraryView(captures, { query })
      .map(({ id }) => id)
      .join("");
  assert.equal(ids("work"), "abc");
  assert.equal(ids("#Work"), "b");
  // While it is typed, too, and with the rest of its name.
  assert.equal(ids("#"), "abc");
  assert.equal(ids("#wo"), "b");
  assert.equal(ids("#summer 2027"), "b");
  assert.equal(ids("#2027"), "b");
  assert.equal(ids("work #work"), "b");
  assert.deepEqual(searchTerms("C# #Work work #"), ["c#", "work"]);
});

test("a filter goes on with the new name of a tag, once", () => {
  assert.deepEqual(withNewName(["Work", "Ada"], "work", "Job"), ["Job", "Ada"]);
  assert.deepEqual(withNewName(["Work", "Ada"], "Work"), ["Ada"]);
  // Both of the two that are one now were in it.
  assert.deepEqual(withNewName(["Work", "Job"], "Work", "Job"), ["Job"]);
  assert.deepEqual(withNewName(["Job", "Ada", "Work"], "Work", "job"), [
    "Job",
    "Ada",
  ]);
});

test("a time is whole days of the user's own", () => {
  assert.equal(found({ time: "today" }), "a");
  assert.equal(found({ time: "week" }), "ab");
  assert.equal(found({ time: "month" }), "abc");
  assert.equal(
    found({ time: "days", from: "2026-06-10", to: "2026-06-11" }),
    "bc",
  );
  assert.equal(found({ time: "days", from: "2026-06-11" }), "ab");
  assert.equal(found({ time: "days", to: "2026-06-10" }), "cd");
  // Half a date narrows nothing.
  assert.equal(found({ time: "days", from: "2026" }), "abcd");
});

test("only what is there can be chosen", () => {
  assert.deepEqual(appChoices(CAPTURES), [
    { value: "Mail", count: 2 },
    { value: "Editor", count: 1 },
  ]);
  assert.deepEqual(languageChoices(CAPTURES), [
    { value: "de", count: 2 },
    { value: "en", count: 1 },
  ]);
});
