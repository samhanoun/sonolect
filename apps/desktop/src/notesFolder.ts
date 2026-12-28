/**
 * Copies a folder of Markdown files, as from Obsidian, into the notes. The
 * native side finds the files and reads them; here each becomes a note.
 */
import { create } from "zustand";
import { beforeDeletingAll, type NativeCall } from "./privacyControls";
import { nativeProviderCall } from "./providerSettings";
import { asInField, useScratchpad, type Note } from "./scratchpad";
import { decodeText } from "./vocabularyFile";

export type FileOfFolder = {
  /** Of the file, and of the note that is made of it. */
  id: string;
  name: string;
  /** Where it is in the folder. */
  path: string;
  createdAtMs: number;
  changedAtMs: number;
};

export type LeftOut = {
  path: string;
  why:
    | "link"
    | "hidden"
    | "tooLong"
    | "unreadable"
    | "tooMany"
    | "empty"
    | "failed";
};

export type FolderFound = {
  name: string;
  files: FileOfFolder[];
  leftOut: LeftOut[];
  leftOutCount: number;
  others: number;
};

type State =
  | { step: "none" }
  | { step: "looking" }
  | { step: "found"; found: FolderFound; there: number }
  | { step: "adding"; found: FolderFound; done: number; of: number }
  /** What was added is taken back. */
  | { step: "undoing" }
  | {
      step: "over";
      /** The notes that were made, while that can be undone. */
      added: Note[];
      there: number;
      leftOut: LeftOut[];
      leftOutCount: number;
      /** How many were not looked at, because the user stopped it. */
      left: number;
    }
  | { step: "failed"; message: string };

const FRONT_MATTER = /^---[ \t]*\n([^]*?)\n---[ \t]*(?:\n|$)/;
const COMPARED = /[^\p{L}\p{N}]+/gu;

/**
 * The text of the note. A note is called by its first line, and an Obsidian
 * note by its file: that name goes on top, unless it is there already. The
 * properties between two lines of --- would hide the text, so they go to its
 * end. Its lines end as those of a text field do. Nothing for a file without
 * text.
 */
export function noteOf(name: string, content: string): string | undefined {
  const text = asInField(content);
  const [whole, properties = ""] = FRONT_MATTER.exec(text) ?? [""];
  const body = text
    .slice(whole.length)
    .replace(/^(?:[ \t]*\n)+/, "")
    .trimEnd();
  if (!body.trim()) return undefined;
  const plain = (line: string) => line.toLowerCase().replace(COMPARED, "");
  const [first = ""] = body.split("\n", 1);
  return [
    plain(first) === plain(name) ? "" : `${name}\n\n`,
    body,
    properties.trim() && `\n\n---\n${properties.trim()}\n---`,
  ].join("");
}

export function createNotesFolder(
  call: NativeCall,
  notes: Pick<typeof useScratchpad, "getState">,
) {
  const store = create<State>(() => ({ step: "none" }));
  const set = (state: State) => store.setState(state, true);
  /** Counts what is begun: something stopped does not go on. */
  let turn = 0;

  const message = (error: unknown) =>
    error instanceof Error ? error.message : String(error);

  return Object.assign(store, {
    /** Asks for the folder, and shows what is in it. */
    choose: async (): Promise<void> => {
      const mine = ++turn;
      set({ step: "looking" });
      try {
        const found = await call<FolderFound | null>("notes_folder_pick");
        if (mine !== turn) return;
        if (!found) return set({ step: "none" });
        // Those written meanwhile are saved, and the list is as it is now.
        await notes.getState().load();
        if (mine !== turn) return;
        const known = new Set(notes.getState().notes.map(({ id }) => id));
        const there = found.files.filter(({ id }) => known.has(id)).length;
        set({ step: "found", found, there });
      } catch (error) {
        if (mine === turn) set({ step: "failed", message: message(error) });
      }
    },

    /** Copies those that are not there yet, one after the other. */
    add: async (): Promise<void> => {
      const now = store.getState();
      if (now.step !== "found") return;
      const mine = ++turn;
      const { found } = now;
      const { notes: before } = notes.getState();
      const known = new Set(before.map(({ id }) => id));
      // A folder that was moved has other ids for the same notes.
      const texts = new Set(before.map(({ text }) => text));
      const files = found.files.filter(({ id }) => !known.has(id));
      const added: Note[] = [];
      const leftOut: LeftOut[] = [];
      let there = found.files.length - files.length;
      let done = 0;
      for (const { id, name, path, createdAtMs, changedAtMs } of files) {
        if (mine !== turn) break;
        set({ step: "adding", found, done, of: files.length });
        done += 1;
        try {
          const bytes = await call<ArrayBuffer | number[]>(
            "notes_folder_read",
            { id },
          );
          const text = noteOf(name, decodeText(new Uint8Array(bytes)));
          if (text === undefined) {
            leftOut.push({ path, why: "empty" });
            continue;
          }
          if (texts.has(text)) {
            there += 1;
            continue;
          }
          // Stopped while it was read.
          if (mine !== turn) {
            done -= 1;
            break;
          }
          const note = { id, text, createdAtMs, updatedAtMs: changedAtMs };
          // The id is that of the last time: what the user deleted under it
          // stays in the trash. One that was brought back from there meanwhile
          // stays as it is.
          if (!(await notes.getState().copyIn(note))) {
            there += 1;
            continue;
          }
          texts.add(text);
          added.push(note);
        } catch {
          leftOut.push({ path, why: "failed" });
        }
      }
      void call("notes_folder_close").catch(() => undefined);
      await notes.getState().load();
      set({
        step: "over",
        added,
        there,
        leftOut: [...leftOut, ...found.leftOut],
        leftOutCount: leftOut.length + found.leftOutCount,
        left: files.length - done,
      });
    },

    /** Stops looking or copying. What was copied stays, and can be undone. */
    stop: (): void => {
      const { step } = store.getState();
      turn += 1;
      if (step !== "looking") return;
      void call("notes_folder_close").catch(() => undefined);
      set({ step: "none" });
    },

    /** Takes back the notes that came with the folder, as they came. */
    undo: async (): Promise<void> => {
      const now = store.getState();
      if (now.step !== "over") return;
      turn += 1;
      let problem = "";
      set({ step: "undoing" });
      try {
        // Saves what was typed first: a note somebody wrote in is theirs now.
        await notes.getState().load();
        for (const { id, text } of now.added) {
          // Looked at anew each time: it can be written in while the others
          // are deleted. One with a tag is theirs too.
          const note = notes.getState().notes.find((one) => one.id === id);
          if (note?.text === text && !note.tags?.length)
            // Its file is still there: it does not have to go to the trash.
            // The native side looks again at what is saved.
            await call("delete_note", { id, asItCame: text });
        }
      } catch (error) {
        problem = message(error);
      }
      await notes.getState().load();
      // Whatever happened meanwhile: nothing else begins before this.
      set(problem ? { step: "failed", message: problem } : { step: "none" });
    },

    close: (): void => {
      if (["adding", "undoing"].includes(store.getState().step)) return;
      turn += 1;
      void call("notes_folder_close").catch(() => undefined);
      set({ step: "none" });
    },
  });
}

export const useNotesFolder = createNotesFolder(
  nativeProviderCall,
  useScratchpad,
);

// What is still copied would bring back something of the user.
beforeDeletingAll(() => useNotesFolder.stop());
