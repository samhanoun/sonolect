import assert from "node:assert/strict";
import { test } from "node:test";
import type { NativeCall } from "./privacyControls";
import { NotesDesk } from "./testing/notesDesk";
import {
  createScratchpad,
  noteInList,
  noteRest,
  noteForDictation,
  noteTitle,
  offerNoteField,
  type Note,
} from "./scratchpad";

/** A desk with notes that answers when it is told to. */
function folder(saved: Note[] = [], { held = false } = {}) {
  const desk = new NotesDesk(saved);
  const calls: string[] = [];
  const waiting: (() => void)[] = [];
  let failing = false;
  let made = 0;
  let clock = 100;
  const pad = createScratchpad(
    (async (command: string, args?: Record<string, unknown>) => {
      const note = args?.["note"] as Note | undefined;
      calls.push(
        [command, note?.text ?? args?.["id"]].filter(Boolean).join(" "),
      );
      if (held && command !== "list_notes")
        await new Promise<void>((resolve) => waiting.push(resolve));
      if (failing) throw new Error("The disk is full.");
      return desk.answer(command, args);
    }) as NativeCall,
    { now: () => (clock += 1), newId: () => `new-${(made += 1)}` },
  );
  desk.join("page", (news) => pad.getState().hear(news));
  return {
    pad,
    desk,
    files: {
      get: (id: string) => desk.notes.get(id)?.note,
      get size() {
        return [...desk.notes.values()].filter(({ note }) => note.text.trim())
          .length;
      },
      clear: () => desk.notes.clear(),
    },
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

test("what is typed goes to the native side at once, one change at a time", async () => {
  const { pad, files, calls, release } = folder([], { held: true });
  const id = pad.getState().add();
  await settled();
  // Nothing is sent before the page knows what is there.
  assert.deepEqual(calls.splice(0), ["list_notes"]);
  for (const text of ["H", "He", "Hello"]) {
    pad.getState().write(id, text);
    await settled();
  }
  // The others wait for the first, and only the last of them is needed.
  assert.deepEqual(calls, ["save_note H"]);
  await release();
  await release();
  assert.deepEqual(calls, ["save_note H", "save_note Hello"]);
  assert.equal(files.get(id)?.text, "Hello");
});

test("a text as long as a book is not sent with each key", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { pad, files, calls } = folder();
  await pad.getState().load();
  calls.length = 0;
  const long = "word ".repeat(12_000);
  const id = pad.getState().add(long);
  pad.getState().write(id, `${long}a`);
  await settled();
  assert.deepEqual(calls, []);
  context.mock.timers.tick(300);
  await settled();
  assert.equal(calls.length, 1);
  assert.equal(files.get(id)?.text, `${long}a`);
  // When the page is left, nothing waits.
  pad.getState().write(id, `${long}ab`);
  await pad.getState().flush();
  assert.equal(files.get(id)?.text, `${long}ab`);
  // Who never pauses is not waited for either.
  calls.length = 0;
  for (let key = 1; key <= 10; key += 1) {
    pad.getState().write(id, long + "c".repeat(key));
    context.mock.timers.tick(100);
    await settled();
  }
  assert.equal(calls.length, 3);
});

test("a note with the line ends of Windows is the same text as in the field", async () => {
  const { pad, desk, calls } = folder([note("a", "z\r\na\r\nb")]);
  await pad.getState().load();
  const text = () => pad.getState().notes[0]?.text;
  assert.equal(text(), "z\na\nb");
  await pad.getState().flush();
  assert.deepEqual(calls, ["list_notes"]);
  // Both write in it before one has heard of the other.
  pad.getState().write("a", "z\na\nb!");
  desk.answer("save_note", {
    note: note("a", "z?\r\na\r\nb"),
    base: 0,
    seen: 0,
  });
  await settled();
  await pad.getState().flush();
  assert.equal(text(), "z?\na\nb!");
  assert.equal(desk.text("a"), "z?\na\nb!");
  desk.versions.set("a", [{ atMs: 1, text: "z\r\na" }]);
  assert.deepEqual(await pad.getState().versions("a"), [
    { atMs: 1, text: "z\na" },
  ]);
});

test("what the disk cannot take stays said until it can", async () => {
  const { pad, desk, fail } = folder([note("a", "Milk"), note("b", "Tea")]);
  await pad.getState().load();
  const error = () => pad.getState().error;
  desk.problem = "The disk is full.";
  pad.getState().write("a", "Milk, eggs");
  await settled();
  assert.equal(error(), "The disk is full.");
  // It is said only once by the native side: neither a new list nor another
  // note makes it better.
  await pad.getState().load();
  await settled();
  assert.equal(error(), "The disk is full.");
  await pad.getState().remove("b");
  await settled();
  assert.equal(error(), "The disk is full.");
  // One that did not get there at all is said after it.
  pad.getState().hearProblem(null);
  assert.equal(error(), "");
  fail(true);
  pad.getState().write("a", "Milk, eggs, tea");
  await settled();
  pad.getState().hearProblem("No room.");
  assert.equal(error(), "No room.");
  pad.getState().hearProblem(null);
  assert.equal(error(), "The disk is full.");
  fail(false);
  desk.problem = undefined;
  await pad.getState().flush();
  assert.equal(error(), "");
});

test("the last text is written last, also when saving is slow", async () => {
  const { pad, files, calls, release } = folder([], { held: true });
  await pad.getState().load();
  calls.length = 0;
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

test("a list asked for again does not hold back what is new here", async () => {
  const desk = new NotesDesk([note("a", "Milk")]);
  const lists: (() => void)[] = [];
  const pad = createScratchpad((async (command, args) => {
    if (command === "list_notes")
      await new Promise<void>((resolve) => lists.push(resolve));
    return desk.answer(command, args);
  }) as NativeCall);
  void pad.getState().load();
  const id = pad.getState().add("Tea");
  await settled();
  void pad.getState().load();
  await settled();
  // The later one is there first; the page asks once more.
  lists.pop()?.();
  await settled();
  void pad.getState().load();
  await settled();
  lists.shift()?.();
  await settled();
  assert.equal(desk.text(id), "Tea");
});

test("a note deleted here keeps in the trash what the other window added", async () => {
  const desk = new NotesDesk([note("a", "Milk")]);
  let answer = () => {};
  const pad = createScratchpad((async (command, args) => {
    const given = desk.answer(command, args);
    // It is saved, and this page hears of it late.
    if (command === "save_note")
      await new Promise<void>((resolve) => (answer = resolve));
    return given;
  }) as NativeCall);
  await pad.getState().load();
  desk.join("page", (news) => pad.getState().hear(news));
  pad.getState().write("a", "Milk, tea");
  await settled();
  desk.answer("save_note", {
    note: note("a", "Milk, tea and bread"),
    base: 1,
    seen: 0,
  });
  desk.answer("delete_note", { id: "a" });
  void pad.getState().remove("a");
  answer();
  await settled();
  answer();
  await pad.getState().flush();
  assert.equal(desk.text("a"), undefined);
  assert.equal(desk.trash.get("a")?.note.text, "Milk, tea and bread");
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
  assert.equal(noteRest("\n  Shopping \nMilk\n\n  Bread"), "Milk Bread");
  assert.equal(noteTitle("  \n "), "");
  // Not with the signs of Markdown.
  assert.equal(noteTitle("## **Shopping**\n- [ ] Milk"), "Shopping");
  assert.equal(noteRest("## Shopping\n- [ ] Milk\n- [x] *Tea*"), "Milk Tea");
  assert.equal(noteTitle("#hash is no heading"), "#hash is no heading");
  assert.equal(noteTitle("x".repeat(100)).length, 81);
  assert.equal(noteTitle("🌊".repeat(100)), `${"🌊".repeat(80)}…`);
  // The number may be the day of a date, or the point somebody means.
  assert.equal(noteTitle("24. Dezember: Anna"), "24. Dezember: Anna");
  assert.equal(noteRest("Plan\n1. Tea\n2) [ ] Milk"), "1. Tea 2) Milk");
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

/** The page Notes and the small window, on the same desk. */
function both(saved: Note[] = []) {
  const desk = new NotesDesk(saved);
  let clock = 100;
  const page = (name: string) => {
    let made = 0;
    let answers = Promise.resolve();
    const pad = createScratchpad(
      (async (command: string, args?: Record<string, unknown>) => {
        await answers;
        return desk.answer(command, args);
      }) as NativeCall,
      { now: () => (clock += 1), newId: () => `${name}-${(made += 1)}` },
    );
    desk.join(name, (news) => pad.getState().hear(news));
    return {
      pad: pad.getState,
      text: (id = "a") =>
        pad.getState().notes.find((one) => one.id === id)?.text,
      /** Nothing is answered until what this gives is called. */
      hold: () => {
        let go = () => {};
        answers = new Promise<void>((resolve) => (go = resolve));
        return go;
      },
    };
  };
  return { desk, page: page("page"), small: page("small") };
}

test("a change in one window shows in the other", async () => {
  const { page, small, desk } = both([note("a", "Milk")]);
  await page.pad().load();
  await small.pad().load();
  page.pad().write("a", "Milk, eggs");
  await settled();
  assert.equal(small.text(), "Milk, eggs");
  const id = small.pad().add("Tea");
  await small.pad().tag(id, ["shopping"]);
  await settled();
  assert.deepEqual(
    page.pad().notes.map(({ text, tags }) => [text, tags]),
    [
      ["Tea", ["shopping"]],
      ["Milk, eggs", undefined],
    ],
  );
  // What this window has open stays open.
  assert.equal(page.pad().open, "a");
  assert.equal(desk.text(id), "Tea");
});

test("both write in the same note, and nothing is lost", async () => {
  const { page, small, desk } = both([note("a", "Milk\nBread")]);
  await page.pad().load();
  await small.pad().load();
  const [first, second] = [page.hold(), small.hold()];
  page.pad().write("a", "Milk, eggs\nBread");
  small.pad().write("a", "Milk\nBread\nTea");
  await settled();
  first();
  await settled();
  second();
  // And one of them types on.
  page.pad().write("a", "Milk, eggs, flour\nBread");
  await settled();
  await settled();
  const all = "Milk, eggs, flour\nBread\nTea";
  assert.deepEqual(
    [page.text(), small.text(), desk.text("a")],
    [all, all, all],
  );
});

test("a note deleted in one window comes back with what the other writes", async () => {
  const { page, small, desk } = both([note("a", "Milk"), note("b", "Tea")]);
  await page.pad().load();
  await small.pad().load();
  // Nobody writes in it there: it is gone there too.
  await page.pad().remove("b");
  await settled();
  assert.equal(small.text("b"), undefined);
  const go = small.hold();
  small.pad().write("a", "Milk, eggs");
  await page.pad().remove("a");
  await settled();
  assert.equal(small.text(), "Milk, eggs");
  go();
  await settled();
  assert.equal(desk.text("a"), "Milk, eggs");
  assert.equal(page.text(), "Milk, eggs");
});

test("what is written last goes into the trash with the note", async () => {
  const { page, desk } = both([note("a", "Milk")]);
  await page.pad().load();
  const go = page.hold();
  page.pad().write("a", "Milk, eggs");
  page.pad().write("a", "Milk, eggs, tea");
  const removed = page.pad().remove("a");
  go();
  await removed;
  assert.equal(desk.trash.get("a")?.note.text, "Milk, eggs, tea");
  desk.restore("a");
  assert.equal(page.text(), "Milk, eggs, tea");
});

test("nothing comes back once everything was deleted", async () => {
  const { page, small, desk } = both([note("a", "Milk")]);
  await page.pad().load();
  await small.pad().load();
  const go = small.hold();
  small.pad().write("a", "Milk, eggs");
  const added = small.pad().add("Tea");
  desk.empty();
  go();
  await settled();
  for (const { pad } of [page, small]) assert.deepEqual(pad().notes, []);
  assert.equal(desk.notes.size, 0);
  assert.equal(small.text(added), undefined);
  const id = small.pad().add("New");
  await settled();
  assert.equal(page.text(id), "New");
});

test("a page that was loaded again finds the last letter", async () => {
  const { page, small, desk } = both([note("a", "Milk")]);
  await page.pad().load();
  page.pad().write("a", "Milk, eggs");
  await Promise.resolve();
  // The first page is gone without a word; this one is there afterwards.
  await small.pad().load();
  assert.equal(small.text(), "Milk, eggs");
  assert.equal(desk.text("a"), "Milk, eggs");
});

test("the next state is a step only once all before it was sent", async () => {
  const sent: unknown[] = [];
  const pad = createScratchpad((async (_: string, args?: object) => {
    sent.push(args);
    return { rev: sent.length };
  }) as NativeCall);
  await pad.getState().load();
  sent.length = 0;
  const id = pad.getState().add("One");
  pad.getState().write(id, "One and more");
  await pad.getState().beginStep(id);
  assert.equal(sent.length, 1);
  pad.getState().write(id, "Two");
  await pad.getState().flush();
  pad.getState().write(id, "Three");
  await pad.getState().flush();
  assert.deepEqual(
    sent.map((args) => "step" in (args as object)),
    [false, true, false],
  );
});

test("the list reads a note once, however often it is drawn", () => {
  let reads = 0;
  const note = {
    id: "a",
    createdAtMs: 1,
    updatedAtMs: 1,
    get text() {
      reads += 1;
      return "# Plan\nFor *Friday*\n\nMore";
    },
  };
  const drawn = [note, note, note].map((one) => noteInList(one, false));
  assert.deepEqual(drawn[2], ["Plan", "For Friday More"]);
  assert.equal(reads, 1);
  // All of it only for a search, and once as well.
  noteInList(note, true);
  noteInList(note, true);
  assert.equal(reads, 2);
});

test("the list takes no more of a long note than it shows", () => {
  const long = `Plan\n${"some *more* words\n".repeat(50_000)}`;
  const all = noteRest(long);
  const start = noteRest(long, 200);
  assert.ok(all.length > 700_000);
  assert.ok(start.length >= 200 && start.length < 300, `${start.length}`);
  assert.ok(all.startsWith(start));
  // Neither if all of it is one line.
  const line = noteRest(`Plan\n${"word ".repeat(200_000)}`, 200);
  assert.ok(line.length >= 200 && line.length <= 20_000, `${line.length}`);
  // Nor of the title.
  assert.equal(noteTitle("word ".repeat(200_000)).length, 81);
});

test("a note that cannot be deleted stays, and is not said to be gone", async () => {
  const { pad, desk, fail } = folder([note("a", "Plan"), note("b", "Milk")]);
  await pad.getState().load();
  fail(true);
  await pad.getState().remove("a");
  const { notes, deleted, error } = pad.getState();
  assert.deepEqual(notes.map(({ id }) => id).sort(), ["a", "b"]);
  assert.equal(deleted, undefined);
  assert.equal(error, "The disk is full.");
  fail(false);
  await pad.getState().remove("a");
  assert.equal(pad.getState().error, "");
  assert.equal(pad.getState().deleted?.id, "a");
  assert.equal(desk.text("a"), undefined);
});
