import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prepare } from "./findText";
import { firstSections, foundSections, withUsed, type Ranked } from "./palette";

const commands: Ranked[] = [
  { id: "page:library", kind: "page", title: "Library" },
  { id: "page:settings", kind: "page", title: "Settings" },
  { id: "do:dictate", kind: "action", title: "New dictation" },
  { id: "do:copy", kind: "action", title: "Copy last dictation" },
  {
    id: "language:fr",
    kind: "choice",
    title: "Dictation language: French",
    words: "Français",
  },
  {
    id: "set:tools",
    kind: "setting",
    title: "Let AI tools read my library",
  },
];
const words = [{ id: "word:1", title: "Ada Lovelace", words: "ada love lace" }];
const recordings = [{ id: "rec:1", title: "A library of notes" }];

const found = (query: string, last: string[] = [], recorded = recordings) =>
  foundSections({
    commands: prepare(commands),
    words: prepare(words),
    recordings: recorded,
    query,
    last,
  }).map(({ id, items }) => [id, ...items.map((item) => item.id)]);

describe("the command palette", () => {
  it("shows what was used last, then the actions and the pages", () => {
    const shown = firstSections(commands, ["page:settings", "gone", "do:copy"]);
    assert.deepEqual(
      shown.map(({ id, items }) => [id, ...items.map((item) => item.id)]),
      [
        ["last", "page:settings", "do:copy"],
        ["actions", "do:dictate"],
        ["pages", "page:library"],
      ],
    );
    assert.equal(firstSections(commands, [])[0]?.id, "actions");
  });

  it("puts a page with this name first, and recordings below", () => {
    assert.deepEqual(found("library"), [
      ["best", "page:library", "set:tools"],
      ["recordings", "rec:1"],
    ]);
  });

  it("finds a choice by its own words", () => {
    assert.deepEqual(found("francais", [], []), [["best", "language:fr"]]);
  });

  it("puts what was used last first among equals", () => {
    assert.deepEqual(found("dictation", ["do:copy"], [])[0], [
      "best",
      "language:fr",
      "do:copy",
      "do:dictate",
    ]);
  });

  it("forgives a slip only when nothing else is found", () => {
    assert.deepEqual(found("setings", [], []), [["best", "page:settings"]]);
    assert.deepEqual(found("setings"), [["recordings", "rec:1"]]);
    assert.deepEqual(found("lovelcae", [], []), [["words", "word:1"]]);
  });

  it("says when more fits than is shown", () => {
    const of = (length: number) =>
      foundSections({
        commands: [],
        words: [],
        recordings: Array.from({ length }, (_, at) => ({
          id: `rec:${at}`,
          title: "A library",
        })),
        query: "library",
        last: [],
      }).map(({ items, more }) => [items.length, more]);
    assert.deepEqual(of(8), [[8, false]]);
    assert.deepEqual(of(9), [[8, true]]);
  });

  it("remembers each command once, the newest first", () => {
    assert.deepEqual(withUsed(["a", "b", "c"], "b"), ["b", "a", "c"]);
    assert.equal(withUsed(Array.from({ length: 30 }, String), "x").length, 12);
  });
});
