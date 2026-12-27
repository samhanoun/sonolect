import assert from "node:assert/strict";
import { test } from "node:test";
import {
  afterDeleting,
  between,
  listAction,
  type ListKey,
} from "./libraryKeys";

const press = (key: string, change: Partial<ListKey> = {}) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...change,
});
const move = (to: number, extend = false) => ({ kind: "move", to, extend });

test("the arrows go through the list and stay in it", () => {
  assert.deepEqual(listAction(press("ArrowDown"), 0, 3), move(1));
  assert.deepEqual(listAction(press("ArrowDown"), 2, 3), move(2));
  assert.deepEqual(listAction(press("ArrowUp"), 2, 3), move(1));
  assert.deepEqual(listAction(press("ArrowUp"), 0, 3), { kind: "leave" });
  assert.deepEqual(listAction(press("Home"), 2, 3), move(0));
  assert.deepEqual(listAction(press("End"), 0, 3), move(2));
  assert.deepEqual(listAction(press("PageDown"), 1, 40), move(9));
  assert.deepEqual(
    listAction(press("ArrowDown", { shiftKey: true }), 0, 3),
    move(1, true),
  );
});

test("each key does one thing, and the others stay what they are", () => {
  const kind = (key: string, change?: Partial<ListKey>) =>
    listAction(press(key, change), 0, 3)?.kind;
  assert.equal(kind("Enter"), "open");
  assert.equal(kind(" "), "select");
  assert.equal(kind("Delete"), "delete");
  // Held down, it does not go on with the next one. The arrows do.
  assert.equal(kind("Delete", { repeat: true }), undefined);
  assert.equal(kind("ArrowDown", { repeat: true }), "move");
  assert.equal(kind("Escape"), "clear");
  assert.equal(kind("c", { ctrlKey: true }), "copy");
  assert.equal(kind("A", { ctrlKey: true }), "selectAll");
  assert.equal(kind("z", { ctrlKey: true }), "undo");
  assert.equal(kind("c"), undefined);
  assert.equal(kind("k", { ctrlKey: true }), undefined);
  assert.equal(kind("c", { ctrlKey: true, shiftKey: true }), undefined);
  assert.equal(kind("ArrowDown", { altKey: true }), undefined);
  assert.equal(kind("Tab"), undefined);
});

test("a row is selected from where it began, in both directions", () => {
  const ids = ["a", "b", "c", "d"];
  assert.deepEqual(between(ids, "b", "d"), ["b", "c", "d"]);
  assert.deepEqual(between(ids, "c", "a"), ["a", "b", "c"]);
  assert.deepEqual(between(ids, undefined, "b"), ["b"]);
  assert.deepEqual(between(ids, "gone", "b"), ["b"]);
});

test("the next recording has the focus after one was deleted", () => {
  const ids = ["a", "b", "c", "d"];
  assert.equal(afterDeleting(ids, "b", ["b"]), "c");
  assert.equal(afterDeleting(ids, "d", ["d"]), "c");
  assert.equal(afterDeleting(ids, "b", ["b", "c", "d"]), "a");
  assert.equal(afterDeleting(ids, "b", ids), undefined);
});
