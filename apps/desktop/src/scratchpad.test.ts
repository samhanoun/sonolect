import assert from "node:assert/strict";
import { test } from "node:test";
import type { NativeCall } from "./privacyControls";
import {
  createScratchpad,
  notePreview,
  noteForDictation,
  noteTitle,
  offerNoteField,
  type Note,
} from "./scratchpad";

/** A folder of notes that answers when it is told to. */
function folder(saved: Note[] = [], { held = false } = {}) {
  const files = new Map(saved.map((note) => [note.id, note]));
  const calls: string[] = [];
  const waiting: (() => void)[] = [];
  let failing = false;
  let made = 0;
  let clock = 100;
  const answer = (command: string, args?: Record<string, unknown>) => {
    if (failing) throw new Error("The disk is full.");
    if (command === "list_notes") return [...files.values()];
    if (command === "save_note") {
      const note = args?.["note"] as Note;
      files.set(note.id, note);
    } else files.delete(args?.["id"] as string);
    return null;
  };
  const pad = createScratchpad(
    (async (command: string, args?: Record<string, unknown>) => {
      const note = args?.["note"] as Note | undefined;
      calls.push(
        [command, note?.text ?? args?.["id"]].filter(Boolean).join(" "),
      );
      if (held && command !== "list_notes")
        await new Promise<void>((resolve) => waiting.push(resolve));
      return answer(command, args);
    }) as NativeCall,
    { now: () => (clock += 1), newId: () => `new-${(made += 1)}` },
  );
  return {
    pad,
    files,
    calls,
    fail: (value: boolean) => void (failing = value),
    release: async () => {
      waiting.shift()?.();
      await settled();
    },
  };
}

const settled = () => new Promise((resolve) => setImmediate(resolve));
const note = (id: string, text: string): Note => ({
  id,
  text,
  createdAtMs: 1,
  updatedAtMs: 1,
});

test("a note is saved once the user stops typing", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { pad, files, calls } = folder();
  const id = pad.getState().add();
  assert.deepEqual(calls, []);
  pad.getState().write(id, "H");
  context.mock.timers.tick(400);
  pad.getState().write(id, "Hello");
  context.mock.timers.tick(400);
  await settled();
  assert.deepEqual(calls, []);
  context.mock.timers.tick(200);
  await settled();
  assert.deepEqual(calls, ["save_note Hello"]);
  assert.equal(files.get(id)?.text, "Hello");
});

test("the last text is written last, also when saving is slow", async () => {
  const { pad, files, calls, release } = folder([], { held: true });
  const id = pad.getState().add("first");
  void pad.getState().flush();
  await settled();
  pad.getState().write(id, "second");
  void pad.getState().flush();
  pad.getState().write(id, "third");
  void pad.getState().flush();
  await settled();
  assert.deepEqual(calls, ["save_note first"]);
  await release();
  await release();
  assert.deepEqual(calls, ["save_note first", "save_note third"]);
  assert.equal(files.get(id)?.text, "third");
});

test("a deleted note can be brought back, whatever came first", async () => {
  const { pad, files, release } = folder([note("a", "Shopping")], {
    held: true,
  });
  await pad.getState().load();
  void pad.getState().remove("a");
  await settled();
  // The deletion is under way: the note is written again after it.
  pad.getState().undoRemove();
  await release();
  await release();
  assert.equal(files.get("a")?.text, "Shopping");
  assert.deepEqual(
    pad.getState().notes.map(({ id }) => id),
    ["a"],
  );
  assert.equal(pad.getState().open, "a");
});

test("deleting the open note opens the one beside it", async () => {
  const { pad, files } = folder([note("a", "1"), note("b", "2")]);
  await pad.getState().load();
  assert.equal(pad.getState().open, "a");
  await pad.getState().remove("a");
  assert.equal(pad.getState().open, "b");
  await pad.getState().remove("b");
  assert.equal(pad.getState().open, undefined);
  assert.equal(files.size, 0);
});

test("a save that failed is said, and tried again", async () => {
  const { pad, files, fail } = folder();
  fail(true);
  const id = pad.getState().add("Keep me");
  await pad.getState().flush();
  assert.equal(pad.getState().error, "The disk is full.");
  // Reading the list again does not lose what is only here.
  fail(false);
  await pad.getState().load();
  assert.equal(pad.getState().error, "");
  assert.equal(files.get(id)?.text, "Keep me");
  assert.equal(pad.getState().notes.length, 1);
});

test("what is typed while the list loads stays", async () => {
  const { pad, files } = folder([note("a", "Old")]);
  await pad.getState().load();
  const loading = pad.getState().load();
  await Promise.resolve();
  pad.getState().write("a", "New");
  await loading;
  assert.equal(pad.getState().notes[0]?.text, "New");
  await pad.getState().flush();
  assert.equal(files.get("a")?.text, "New");
  // All data was deleted meanwhile: the list is empty when it is read again.
  files.clear();
  await pad.getState().load();
  assert.deepEqual(pad.getState().notes, []);
});

test("an empty note leaves no file, and there is only one", async () => {
  const { pad, files } = folder([note("a", "Text")]);
  await pad.getState().load();
  const empty = pad.getState().add();
  assert.equal(pad.getState().add(), empty);
  pad.getState().write("a", "  ");
  await pad.getState().flush();
  assert.equal(files.size, 0);
});

test("a note is named after its first line", () => {
  assert.equal(noteTitle("\n  Shopping \nMilk"), "Shopping");
  assert.equal(notePreview("\n  Shopping \nMilk\n\n  Bread"), "Milk Bread");
  assert.equal(noteTitle("  \n "), "");
  assert.equal(noteTitle("x".repeat(100)).length, 81);
});

test("a dictation goes into the note only while it has the focus", () => {
  let focus = false;
  const field = {
    hasFocus: () => focus,
    cursor: () => ({ before: "", after: "", selected: "", oneLine: false }),
    insert: () => undefined,
  };
  const takeBack = offerNoteField(field);
  assert.equal(noteForDictation(), undefined);
  focus = true;
  assert.equal(noteForDictation(), field);
  const next = { ...field };
  const takeNextBack = offerNoteField(next);
  // The page of the first one closes late.
  takeBack();
  assert.equal(noteForDictation(), next);
  takeNextBack();
  assert.equal(noteForDictation(), undefined);
});

test("a note to keep is in the list once it is saved, and not before", async () => {
  const { pad, files, fail, release } = folder([note("a", "Open")], {
    held: true,
  });
  await pad.getState().load();
  const { open } = pad.getState();
  fail(true);
  const failed = assert.rejects(pad.getState().keep("Four."), /disk is full/);
  await release();
  await failed;
  assert.equal(pad.getState().notes.length, 1, "nothing is left of it");
  assert.equal(pad.getState().error, "");
  fail(false);
  const kept = pad.getState().keep("Four.");
  assert.equal(pad.getState().notes.length, 1);
  await release();
  const id = await kept;
  assert.equal(files.get(id)?.text, "Four.");
  assert.deepEqual(
    pad.getState().notes.map(({ text }) => text),
    ["Four.", "Open"],
  );
  assert.equal(pad.getState().open, open);
  // A list that is read meanwhile has it already: it is there once.
  await pad.getState().load();
  assert.equal(pad.getState().notes.length, 2);
});

test("a tag is saved with the note, and does not make it a newer one", async () => {
  const { pad, files } = folder([note("a", "Milk"), note("b", "Bread")]);
  await pad.getState().load();
  pad.getState().tag("a", ["Shopping"]);
  await pad.getState().flush();
  await settled();
  assert.deepEqual(files.get("a")?.tags, ["Shopping"]);
  // It stays where it was in the list.
  assert.equal(files.get("a")?.updatedAtMs, 1);
  assert.equal(files.get("a")?.text, "Milk");
  assert.equal(files.get("b")?.tags, undefined);
  // Writing on keeps them.
  pad.getState().write("a", "Milk and eggs");
  await pad.getState().flush();
  await settled();
  assert.deepEqual(files.get("a")?.tags, ["Shopping"]);
});

test("a note deleted while it is written goes into the trash as it was", async () => {
  const { pad, calls } = folder([note("1", "Plan"), note("2", "Milk")]);
  await pad.getState().load();
  pad.getState().write("1", "Plan, and an hour of work");
  await pad.getState().remove("1");
  await pad.getState().remove("2");
  assert.deepEqual(calls.slice(1), [
    "save_note Plan, and an hour of work",
    "delete_note 1",
    // Nothing was typed there.
    "delete_note 2",
  ]);
});
