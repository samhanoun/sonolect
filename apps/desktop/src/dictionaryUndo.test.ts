import assert from "node:assert/strict";
import { test } from "node:test";
import { withWord } from "./dictionaryForms";
import { withoutChange } from "./dictionaryUndo";
import type { DictionaryEntry } from "./wisprWorkflow";

const word = (
  id: string,
  spoken: string,
  replacement: string,
  heard?: string[],
): DictionaryEntry => ({
  id,
  spoken,
  replacement,
  ...(heard ? { heard } : {}),
});
const LIST = [
  word("1", "sono lect", "Sonolect", ["so no lect"]),
  word("2", "ada", "Ada"),
];

test("a new word goes again", () => {
  const after = withWord(LIST, word("3", "Lovelace", "Lovelace"));
  assert.equal(after.length, 3);
  assert.deepEqual(withoutChange(after, LIST, after), LIST);
});

test("a form that the new word took comes back", () => {
  const after = withWord(LIST, word("3", "so no lect", "Solo act"));
  assert.equal(after[0]!.heard, undefined);
  assert.deepEqual(withoutChange(after, LIST, after), LIST);
});

test("an entry that the new word replaced comes back in its place", () => {
  // Its only form: the entry is written anew, under the same id.
  const written = withWord(LIST, word("3", "ada", "ADA"));
  assert.deepEqual(
    written.map(({ replacement }) => replacement),
    ["Sonolect", "ADA"],
  );
  assert.deepEqual(withoutChange(written, LIST, written), LIST);
  // The word has an entry of its own: the other one is gone altogether.
  const both = [...LIST, word("4", "a.d.a.", "ADA")];
  const gone = withWord(both, word("5", "ada", "ADA"));
  assert.deepEqual(
    gone.map(({ id }) => id),
    ["1", "4"],
  );
  assert.deepEqual(withoutChange(gone, both, gone), both);
});

test("what happened since then stays", () => {
  const after = withWord(LIST, word("3", "so no lect", "Solo act"));
  const later = withWord(after, word("4", "Grace", "Grace"));
  assert.deepEqual(withoutChange(later, LIST, after), [
    ...LIST,
    word("4", "Grace", "Grace"),
  ]);
});

test("nothing is taken back once an entry of it was changed", () => {
  const after = withWord(LIST, word("3", "so no lect", "Solo act"));
  const changes: DictionaryEntry[][] = [
    // The new word, or the one it took from, is written otherwise.
    after.map((one) => (one.id === "3" ? { ...one, starred: true } : one)),
    after.map((one) => (one.id === "1" ? { ...one, spoken: "sonolekt" } : one)),
    // Either of them was deleted.
    after.filter(({ id }) => id !== "3"),
    after.filter(({ id }) => id !== "1"),
  ];
  for (const now of changes)
    assert.equal(withoutChange(now, LIST, after), undefined);
});

test("what would come back twice does not come back", () => {
  const both = [...LIST, word("4", "a.d.a.", "ADA")];
  const gone = withWord(both, word("5", "ada", "ADA"));
  const anew = [...gone, word("6", "ayda", "Ada")];
  assert.equal(withoutChange(anew, both, gone), undefined);
});
