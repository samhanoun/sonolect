import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeTags, mergeTexts, moveCursor } from "./noteMerge";

test("what both wrote is there, once", () => {
  const base = "Milk\nBread\n";
  assert.equal(
    mergeTexts(base, "Milk and eggs\nBread\n", "Milk\nBread\nTea\n"),
    "Milk and eggs\nBread\nTea\n",
  );
  // At the same place: one after the other.
  assert.equal(
    mergeTexts("Milk ", "Milk eggs", "Milk bread"),
    "Milk bread eggs",
  );
  assert.equal(mergeTexts("", "one", "two"), "two one");
  assert.equal(mergeTexts("", "same", "same"), "same");
  assert.equal(mergeTexts("a", "a b b", "a b"), "a b b b");
});

test("what one took away is gone, and what the other wrote there stays", () => {
  assert.equal(
    mergeTexts("one two three", "one three", "one two three four"),
    "one three four",
  );
  assert.equal(
    mergeTexts("one two three", "", "one two four three").trim(),
    "four",
  );
  assert.equal(mergeTexts("one two", "", ""), "");
  // The word is found again, however many blanks are around it.
  assert.deepEqual(
    mergeTexts("a b gone  c", "a b d e  f g gone   cd", "a b   c").split(/\s+/),
    ["a", "b", "d", "e", "f", "g", "cd"],
  );
});

test("a word that grows stays whole beside the words of another", () => {
  assert.equal(mergeTexts("hel", "hello", "hel there"), "hello there");
  assert.equal(
    mergeTexts("say hel", "say hello", "oh say hel"),
    "oh say hello",
  );
});

test("a box ticked in both windows is ticked once", () => {
  assert.equal(
    mergeTexts("- [ ] Milk", "- [x] Milk", "- [x] Milk"),
    "- [x] Milk",
  );
  assert.equal(
    mergeTexts(
      "- [ ] Milk\n- [ ] Tea",
      "- [x] Milk\n- [ ] Tea",
      "- [x] Milk\n- [x] Tea",
    ),
    "- [x] Milk\n- [x] Tea",
  );
});

test("a long text that changed all over is still merged at once", () => {
  const words = (seed: number) =>
    Array.from({ length: 60_000 }, (_, at) => `w${(at * seed) % 7919}`).join(
      " ",
    );
  const [base, mine] = [words(3), `${words(3)} mine`];
  const before = performance.now();
  const merged = mergeTexts(base, mine, words(5));
  assert.ok(performance.now() - before < 3_000);
  assert.ok(merged.includes("mine"));
});

test("the cursor stays behind the same letter", () => {
  const at = (before: string, after: string) => {
    const [left = "", right = ""] = before.split("|");
    const moved = moveCursor(left + right, after, left.length);
    return `${after.slice(0, moved)}|${after.slice(moved)}`;
  };
  assert.equal(at("one two|", "zero one two"), "zero one two|");
  assert.equal(at("one two|", "one two three"), "one two| three");
  assert.equal(at("one t|wo", "one more two"), "one more t|wo");
  assert.equal(at("|one", "zero one"), "|zero one");
  assert.equal(at("one tw|o three", "one three"), "one |three");
  assert.equal(at("one two| three", "one twofold three"), "one two|fold three");
  assert.equal(at("one two|", ""), "|");
  // Of two equal words one is gone, and it is not the one with the cursor.
  assert.equal(at("one w| w", "one  w"), "one  w|");
});

test("tags of both are kept, and a removed one is gone", () => {
  assert.deepEqual(mergeTags(["a", "b"], ["a", "c"], ["a", "b", "d"]), [
    "a",
    "d",
    "c",
  ]);
  assert.deepEqual(mergeTags([], ["Work"], ["work"]), ["work"]);
});
