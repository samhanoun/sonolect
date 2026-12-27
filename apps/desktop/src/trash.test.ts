import assert from "node:assert/strict";
import { test } from "node:test";
import type { NativeCall } from "./privacyControls";
import {
  daysLeft,
  deleteFromTrash,
  goesAtMs,
  listTrash,
  restoreFromTrash,
  type InTrash,
} from "./trash";

const DAY = 86_400_000;
const item = (id: string, change: Partial<InTrash> = {}): InTrash => ({
  id,
  kind: "dictation",
  deletedAtMs: 100 * DAY,
  createdAtMs: 99 * DAY,
  pinned: false,
  durationMs: 1,
  text: "",
  hasAudio: true,
  bytes: 1,
  ...change,
});

test("it goes after seven days, or with the user's own limit", () => {
  assert.equal(goesAtMs(item("a"), 0), 107 * DAY);
  assert.equal(goesAtMs(item("a"), 30), 107 * DAY);
  assert.equal(goesAtMs(item("a"), 7), 106 * DAY);
  // A transcript from a file counts from the day it came in.
  assert.equal(goesAtMs(item("a", { addedAtMs: 98 * DAY }), 7), 105 * DAY);
  // The limit is not about favourites, nor about notes.
  assert.equal(goesAtMs(item("a", { pinned: true }), 7), 107 * DAY);
  assert.equal(goesAtMs(item("a", { kind: "note" }), 7), 107 * DAY);
});

test("the days that are left are counted to the last one", () => {
  assert.equal(daysLeft(item("a"), 100 * DAY, 0), 7);
  assert.equal(daysLeft(item("a"), 106 * DAY + 1, 0), 1);
  // Over, but not tidied away yet.
  assert.equal(daysLeft(item("a"), 120 * DAY, 0), 1);
});

test("recordings and notes are told apart", async () => {
  const asked: unknown[] = [];
  const call = (async (command: string, args: unknown) => {
    asked.push([command, args]);
    return command === "list_trash"
      ? [item("a", { deletedAtMs: 1 }), item("b", { deletedAtMs: 2 })]
      : ["a"];
  }) as NativeCall;
  assert.deepEqual(
    (await listTrash(call)).map(({ id }) => id),
    ["b", "a"],
  );
  const both = [item("a"), item("n", { kind: "note" })];
  assert.deepEqual(await restoreFromTrash(call, both), ["a"]);
  assert.deepEqual(await deleteFromTrash(call, both), ["a"]);
  const chosen = { recordings: ["a"], notes: ["n"] };
  assert.deepEqual(asked.slice(1), [
    ["restore_from_trash", chosen],
    ["delete_from_trash", chosen],
  ]);
});
