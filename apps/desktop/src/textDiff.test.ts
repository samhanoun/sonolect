import assert from "node:assert/strict";
import { test } from "node:test";
import { diffTexts, type DiffPart } from "./textDiff";

const shown = (parts: readonly DiffPart[]) =>
  parts.map(({ text, changed }) => (changed ? `[${text}]` : text)).join("");
const both = (before: string, after: string) => {
  const diff = diffTexts(before, after);
  return [shown(diff.before), shown(diff.after), diff.words];
};

test("the words that changed are marked on both sides", () => {
  assert.deepEqual(both("We meet Aida at noon.", "We meet Ada at noon."), [
    "We meet [Aida ]at noon.",
    "We meet [Ada ]at noon.",
    1,
  ]);
  assert.deepEqual(both("the plan is late", "the new plan is very late"), [
    "the plan is late",
    "the [new ]plan is [very ]late",
    2,
  ]);
});

test("spaces and the shape of an apostrophe are no change", () => {
  assert.deepEqual(both("l'été  est là", "l’été est là"), [
    "l'été  est là",
    "l’été est là",
    0,
  ]);
  assert.equal(diffTexts("", "").words, 0);
  assert.deepEqual(both("", "Hello Ada"), ["", "[Hello Ada]", 2]);
  assert.deepEqual(both("Hello Ada", ""), ["[Hello Ada]", "", 2]);
});

test("the pieces make up the texts again, whatever changed", () => {
  // Always the same texts, so that a failure can be looked at.
  let seed = 7;
  const next = (below: number) =>
    (seed = (seed * 48_271) % 2_147_483_647) % below;
  const text = () =>
    Array.from({ length: next(40) }, () => "abcdef"[next(6)]).join(" ");
  for (let round = 0; round < 300; round += 1) {
    const [before, after] = [text(), text()];
    const diff = diffTexts(before, after);
    const joined = (parts: readonly DiffPart[]) =>
      parts.map((part) => part.text).join("");
    assert.equal(joined(diff.before), before);
    assert.equal(joined(diff.after), after);
    const same = (parts: readonly DiffPart[]) =>
      parts
        .filter(({ changed }) => !changed)
        .flatMap((part) => part.text.trim().split(/\s+/))
        .filter(Boolean);
    assert.deepEqual(same(diff.before), same(diff.after));
  }
});

test("an hour of talking is compared at once", () => {
  const words = Array.from(
    { length: 9_000 },
    (_, index) => `word${index % 700}`,
  );
  const other = words.map((word, index) => (index % 12 ? word : `${word}s`));
  const start = performance.now();
  const diff = diffTexts(words.join(" "), other.join(" "));
  const took = performance.now() - start;
  assert.equal(diff.words, 750);
  assert.ok(took < 2_000, `${took.toFixed(0)} ms`);
  const apart = diffTexts("a ".repeat(3_000), "b ".repeat(3_000));
  assert.equal(apart.compared, false);
  assert.equal(apart.words, 0);
});
