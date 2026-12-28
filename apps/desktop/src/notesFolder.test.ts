import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  createNotesFolder,
  noteOf,
  type FileOfFolder,
  type FolderFound,
} from "./notesFolder";
import { createScratchpad, type Note } from "./scratchpad";
import { NotesDesk } from "./testing/notesDesk";

describe("a note of a Markdown file", () => {
  it("is called as the file, once", () => {
    assert.equal(noteOf("Plan", "Buy milk."), "Plan\n\nBuy milk.");
    assert.equal(
      noteOf("Plan", "\r\n# Plan\r\n\r\nx\ry\r\n"),
      "# Plan\n\nx\ny",
    );
    assert.equal(
      noteOf("2026-03 Plan", "2026/03: plan\nx"),
      "2026/03: plan\nx",
    );
  });

  it("begins with its text, and keeps its properties at the end", () => {
    assert.equal(
      noteOf("Plan", "---\ntags: [home]\n---\n\nBuy milk.\n"),
      "Plan\n\nBuy milk.\n\n---\ntags: [home]\n---",
    );
    // A line in the text is no end of properties.
    assert.equal(noteOf("A", "One\n---\nTwo"), "A\n\nOne\n---\nTwo");
  });

  it("is none without a text", () => {
    for (const nothing of ["", " \n\n", "---\ntags: x\n---\n"])
      assert.equal(noteOf("Plan", nothing), undefined);
  });
});

const file = (name: string, folder = ""): FileOfFolder => ({
  id: `folder-${folder}${name}`,
  name,
  path: `${folder}${name}.md`,
  createdAtMs: 1000,
  changedAtMs: 2000,
});

/** The native side, with a folder of these texts. */
function start(texts: Record<string, string>, folder = "") {
  const desk = new NotesDesk();
  const calls: string[] = [];
  /** Notes that are said to be of a file. */
  const copied: string[] = [];
  /** What was deleted, and whether it went to the trash. */
  const deleted: Record<string, unknown>[] = [];
  let found: FolderFound | null = {
    name: "Vault",
    files: Object.keys(texts).map((name) => file(name, folder)),
    leftOut: [{ path: ".obsidian", why: "hidden" }],
    leftOutCount: 1,
    others: 3,
  };
  /** Runs before each file is read. */
  let beforeRead: (id: string) => void = () => undefined;
  /** Runs before each note is deleted. */
  let beforeDelete: (id: string) => Promise<void> | void = () => undefined;
  const call = async <T>(
    command: string,
    args: Record<string, unknown> = {},
  ): Promise<T> => {
    calls.push(command);
    const answer = () => {
      switch (command) {
        case "notes_folder_pick":
          return found;
        case "notes_folder_read": {
          const id = String(args.id);
          beforeRead(id);
          const text = texts[id.replace(`folder-${folder}`, "")];
          if (text === undefined) throw new Error("This file cannot be read.");
          return new TextEncoder().encode(text).buffer;
        }
        case "save_note":
          if (args.copied) copied.push((args.note as Note).id);
          return desk.answer(command, args);
        case "delete_note": {
          const isThere = desk.notes.has(String(args.id));
          const answer = desk.answer(command, args);
          if (isThere && !desk.notes.has(String(args.id))) deleted.push(args);
          return answer;
        }
        case "list_notes":
        case "note_versions":
          return desk.answer(command, args);
      }
      return undefined;
    };
    if (command === "delete_note") await beforeDelete(String(args.id));
    return answer() as T;
  };
  const notes = createScratchpad(call);
  const vault = createNotesFolder(call, notes);
  return {
    desk,
    /** The notes as the native side has them. */
    saved: () => [...desk.notes.values()].map(({ note }) => note),
    calls,
    copied,
    deleted,
    notes,
    vault,
    find: (next: FolderFound | null) => (found = next),
    whenRead: (what: typeof beforeRead) => (beforeRead = what),
    whenDeleted: (what: typeof beforeDelete) => (beforeDelete = what),
  };
}

const over = (vault: ReturnType<typeof createNotesFolder>) => {
  const now = vault.getState();
  assert.ok(now.step === "over", now.step);
  return now;
};

describe("a whole folder of notes", () => {
  it("is copied once, and only what is new the next time", async () => {
    const texts: Record<string, string> = {
      A: "apples",
      B: "bread",
      Empty: " ",
    };
    const { vault, saved, notes, desk } = start(texts);
    await vault.choose();
    const now = vault.getState();
    assert.ok(now.step === "found");
    assert.equal(now.there, 0);
    await vault.add();
    assert.deepEqual(saved()[0], {
      id: "folder-A",
      text: "A\n\napples",
      createdAtMs: 1000,
      updatedAtMs: 2000,
    });
    assert.equal(over(vault).added.length, 2);
    assert.deepEqual(over(vault).leftOut, [
      { path: "Empty.md", why: "empty" },
      { path: ".obsidian", why: "hidden" },
    ]);
    assert.equal(notes.getState().notes.length, 2, "the page lists them");

    // One was changed here, one there: what the user has is left as it is.
    notes.getState().write("folder-A", "Mine");
    texts.B = "newer";
    await vault.choose();
    const again = vault.getState();
    assert.ok(again.step === "found");
    assert.equal(again.there, 2);
    await vault.add();
    assert.equal(over(vault).added.length, 0);
    assert.equal(over(vault).there, 2);
    assert.equal(desk.text("folder-A"), "Mine");
    assert.equal(desk.text("folder-B"), "B\n\nbread");
  });

  it("does not bring the same notes twice from a folder that was moved", async () => {
    const { vault, saved, find } = start({ A: "apples", B: "bread" });
    await vault.choose();
    await vault.add();
    find({
      name: "Moved",
      files: [
        { ...file("A"), id: "folder-B" },
        { ...file("A"), id: "folder-X" },
      ],
      leftOut: [],
      leftOutCount: 0,
      others: 0,
    });
    await vault.choose();
    await vault.add();
    // X cannot be read here, which is said.
    assert.deepEqual(over(vault).leftOut, [{ path: "A.md", why: "failed" }]);

    const moved = start({ A: "apples" }, "moved/");
    await moved.notes.getState().keep("A\n\napples");
    await moved.vault.choose();
    await moved.vault.add();
    assert.equal(over(moved.vault).added.length, 0);
    assert.equal(over(moved.vault).there, 1);
    assert.equal(moved.saved().length, 1);
    assert.equal(saved().length, 2);

    // Copied in by a version that kept the line ends of the file.
    const old = start({ A: "apples\r\nand pears" }, "moved/");
    const text = "A\n\napples\r\nand pears";
    const note = { id: "old", text, createdAtMs: 1, updatedAtMs: 1 };
    old.desk.notes.set("old", { rev: 0, note });
    await old.vault.choose();
    await old.vault.add();
    assert.equal(over(old.vault).there, 1);
    assert.equal(old.saved().length, 1);
  });

  it("stops where it is, and says how many are left", async () => {
    const { vault, saved, whenRead } = start({
      A: "apples",
      B: "bread",
      C: "cream",
    });
    await vault.choose();
    whenRead((id) => id === "folder-B" && vault.stop());
    await vault.add();
    assert.deepEqual(
      saved().map(({ id }) => id),
      ["folder-A"],
    );
    assert.equal(over(vault).left, 2);
  });

  it("is taken back, except for what the user wrote in", async () => {
    const { vault, saved, desk, notes, copied, deleted } = start({
      A: "apples",
      B: "bread",
      C: "cream",
    });
    await notes.getState().keep("Older");
    await vault.choose();
    await vault.add();
    // The native side keeps what the user deleted under one of these ids.
    assert.deepEqual(copied, ["folder-A", "folder-B", "folder-C"]);
    notes.getState().write("folder-A", "Mine now");
    await notes.getState().tag("folder-C", ["food"]);
    await vault.undo();
    // The files are still there: nothing of them fills the trash.
    assert.deepEqual(deleted, [{ id: "folder-B", asItCame: "B\n\nbread" }]);
    assert.equal(desk.trash.size, 0);
    assert.deepEqual(
      notes
        .getState()
        .notes.map(({ text }) => text)
        .sort(),
      ["C\n\ncream", "Mine now", "Older"],
    );
    assert.equal(saved().length, 3);
    assert.equal(vault.getState().step, "none");
  });

  it("leaves what the user deleted of the last time in the trash", async () => {
    const { vault, desk, notes } = start({ A: "apples", B: "bread" });
    await vault.choose();
    await vault.add();
    notes.getState().write("folder-A", "Mine");
    await notes.getState().remove("folder-A");
    await vault.choose();
    await vault.add();
    assert.equal(over(vault).added.length, 1);
    assert.equal(desk.text("folder-A"), "A\n\napples");
    assert.deepEqual(
      [...desk.trash.values()].map(({ note }) => note.text),
      ["Mine"],
    );
    // One that was emptied is in no list: it comes again.
    desk.versions.clear();
    notes.getState().write("folder-B", "");
    await notes.getState().flush();
    desk.versions.clear();
    await vault.choose();
    await vault.add();
    assert.equal(over(vault).added.length, 1);
    assert.equal(desk.text("folder-B"), "B\n\nbread");
  });

  it("is where it belongs in the list of the other window, too", async () => {
    const { vault, desk, notes } = start({ A: "apples", B: "bread" });
    const window = createScratchpad(desk.call);
    desk.join("window", (news) => window.getState().hear(news));
    await window.getState().load();
    await notes.getState().keep("Written today");
    await vault.choose();
    await vault.add();
    const texts = window.getState().notes.map(({ text }) => text);
    assert.equal(texts.length, 3);
    assert.equal(texts[0], "Written today");
    // A new one is still the first.
    await notes.getState().keep("Written later");
    assert.equal(window.getState().notes[0]?.text, "Written later");
  });

  it("leaves a note alone that came back while it was copied", async () => {
    const { vault, desk, whenRead } = start({ A: "apples", B: "bread" });
    await vault.choose();
    await vault.add();
    // The user wrote in one and deleted it.
    const mine = { ...file("A"), text: "Mine", createdAtMs: 1, updatedAtMs: 9 };
    desk.answer("save_note", {
      note: mine,
      base: desk.notes.get(mine.id)?.rev,
    });
    desk.answer("delete_note", { id: mine.id });
    await vault.choose();
    whenRead(() => desk.restore(mine.id));
    await vault.add();
    assert.equal(desk.text(mine.id), "Mine");
    assert.equal(over(vault).added.length, 0);
    assert.equal(over(vault).there, 2);
  });

  it("ends taking back also when everything is deleted meanwhile", async () => {
    const { vault, whenDeleted } = start({ A: "apples", B: "bread" });
    await vault.choose();
    await vault.add();
    whenDeleted(() => vault.stop());
    await vault.undo();
    assert.equal(vault.getState().step, "none");
  });

  it("says that it is still taking back, and cannot be closed then", async () => {
    const { vault, whenDeleted } = start({ A: "apples", B: "bread" });
    await vault.choose();
    await vault.add();
    const steps: string[] = [];
    whenDeleted(() => {
      vault.close();
      steps.push(vault.getState().step);
    });
    await vault.undo();
    assert.deepEqual(steps, ["undoing", "undoing"]);
    assert.equal(vault.getState().step, "none");
  });

  it("keeps what is written while it is taken back", async () => {
    const { vault, saved, desk, notes, whenDeleted } = start({
      A: "apples",
      B: "bread",
      C: "cream",
      D: "dates",
      E: "eggs",
    });
    await vault.choose();
    await vault.add();
    whenDeleted(async (id) => {
      if (id !== "folder-A") return;
      // Saved while the first one is deleted, not saved yet, and with a tag.
      notes.getState().write("folder-B", "Saved");
      await notes.getState().flush();
      notes.getState().write("folder-C", "Just typed");
      await notes.getState().tag("folder-D", ["food"]);
      // From another device: the page does not know of it.
      const { note, rev: base } = desk.notes.get("folder-E")!;
      desk.answer("save_note", { note: { ...note, text: "From afar" }, base });
    });
    await vault.undo();
    await notes.getState().flush();
    assert.deepEqual(
      saved()
        .map(({ text }) => text)
        .sort(),
      ["D\n\ndates", "From afar", "Just typed", "Saved"],
    );
    assert.equal(notes.getState().notes.length, 4);
  });

  it("does nothing when no folder was chosen, and says what failed", async () => {
    const { vault, calls, find } = start({ A: "apples" });
    find(null);
    await vault.choose();
    assert.equal(vault.getState().step, "none");
    await vault.add();
    assert.deepEqual(calls, ["notes_folder_pick"]);
  });
});
