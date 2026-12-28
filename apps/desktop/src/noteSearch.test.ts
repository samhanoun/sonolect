import assert from "node:assert/strict";
import test from "node:test";
import { findNotes } from "./noteSearch";
import type { Note } from "./scratchpad";

let at = 0;
const note = (text: string, ...tags: string[]): Note => ({
  id: text,
  text,
  createdAtMs: ++at,
  updatedAtMs: at,
  ...(tags.length ? { tags } : {}),
});
const firstLines = (found: Note[]) =>
  found.map(({ text }) => text.split("\n")[0]);

test("the note that is about it comes first", () => {
  const notes = [
    note("Garden\nThe budget for the plants."),
    note("Shopping\nMilk, and ask about the budget of the budget."),
    note("Budget 2027\nPlants and tools."),
    note("Letter\nNothing of the kind."),
  ];
  assert.deepEqual(firstLines(findNotes(notes, "budget")), [
    "Budget 2027",
    "Shopping",
    "Garden",
  ]);
  // Every word has to be there, whatever its accents and capitals are.
  assert.deepEqual(firstLines(findNotes(notes, "PLÄNTS búdget")), [
    "Budget 2027",
    "Garden",
  ]);
  assert.deepEqual(findNotes(notes, "budget trains"), []);
});

test("tags find a note, and narrow the search down", () => {
  const notes = [
    note("Milk", "Home"),
    note("Home is where the milk is"),
    note("Printer", "Work", "Home"),
  ];
  assert.deepEqual(firstLines(findNotes(notes, "#home")), ["Printer", "Milk"]);
  assert.deepEqual(firstLines(findNotes(notes, "milk", "home")), ["Milk"]);
  assert.deepEqual(firstLines(findNotes(notes, "", "home")), [
    "Milk",
    "Printer",
  ]);
  assert.equal(findNotes(notes, "home").length, 3);
});

test("without a search, the notes stay in their order", () => {
  const notes = [note("b"), note("a"), note("c")];
  assert.deepEqual(firstLines(findNotes(notes, "  ")), ["b", "a", "c"]);
  assert.deepEqual(firstLines(notes), ["b", "a", "c"]);
});
