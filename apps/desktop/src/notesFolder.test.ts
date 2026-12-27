import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  createNotesFolder,
  noteOf,
  type FileOfFolder,
  type FolderFound,
} from "./notesFolder";
import { createScratchpad, type Note } from "./scratchpad";

describe("a note of a Markdown file", () => {
  it("is called as the file, once", () => {
    assert.equal(noteOf("Plan", "Buy milk."), "Plan\n\nBuy milk.");
    assert.equal(noteOf("Plan", "\r\n# Plan\r\n\r\nx\r\n"), "# Plan\r\n\r\nx");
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
  const saved = new Map<string, Note>();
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
        case "list_notes":
          return [...saved.values()];
        case "save_note": {
          const note = args.note as Note;
          if (args.copied) copied.push(note.id);
          return void saved.set(note.id, note);
        }
        case "delete_note": {
          const id = String(args.id);
          const note = saved.get(id);
          // As local_history.rs: only one that nobody wrote in.
          if (
            args.asItCame !== undefined &&
            (note?.text !== args.asItCame || note?.tags?.length)
          )
            return undefined;
          deleted.push(args);
          return void saved.delete(id);
        }
      }
      return undefined;
    };
    if (command === "delete_note") await beforeDelete(String(args.id));
    return answer() as T;
  };
  const notes = createScratchpad(call);
  const vault = createNotesFolder(call, notes);
  return {
    saved,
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
    const { vault, saved, notes } = start(texts);
    await vault.choose();
    const now = vault.getState();
    assert.ok(now.step === "found");
    assert.equal(now.there, 0);
    await vault.add();
    assert.deepEqual([...saved.values()][0], {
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
    assert.equal(saved.get("folder-A")?.text, "Mine");
    assert.equal(saved.get("folder-B")?.text, "B\n\nbread");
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
    assert.equal(moved.saved.size, 1);
    assert.equal(saved.size, 2);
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
    assert.deepEqual([...saved.keys()], ["folder-A"]);
    assert.equal(over(vault).left, 2);
  });

  it("is taken back, except for what the user wrote in", async () => {
    const { vault, saved, notes, copied, deleted } = start({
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
    assert.deepEqual(
      notes
        .getState()
        .notes.map(({ text }) => text)
        .sort(),
      ["C\n\ncream", "Mine now", "Older"],
    );
    assert.equal(saved.size, 3);
    assert.equal(vault.getState().step, "none");
  });

  it("keeps what is written while it is taken back", async () => {
    const { vault, saved, notes, whenDeleted } = start({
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
      saved.set("folder-E", { ...saved.get("folder-E")!, text: "From afar" });
    });
    await vault.undo();
    assert.deepEqual([...saved.values()].map(({ text }) => text).sort(), [
      "D\n\ndates",
      "From afar",
      "Just typed",
      "Saved",
    ]);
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
