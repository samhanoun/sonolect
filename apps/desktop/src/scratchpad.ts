/**
 * Notes to write or dictate into. They are kept on this computer only and are
 * saved while the user types.
 */
import { create } from "zustand";
import type { CursorText } from "./cursorFit";
import type { NativeCall } from "./privacyControls";
import { nativeProviderCall } from "./providerSettings";

export type Note = {
  id: string;
  text: string;
  createdAtMs: number;
  updatedAtMs: number;
  /** The user's own words to find it by. */
  tags?: string[];
};

/** How long nothing is typed before a note is saved. */
const SAVE_AFTER_MS = 500;

export type Scratchpad = {
  /** In the order they were found; a new one comes first. */
  notes: Note[];
  /** The one that is open. */
  open: string | undefined;
  loaded: boolean;
  /** What went wrong with the last load, save or deletion. */
  error: string;
  /** The note that was just deleted, to bring it back. */
  deleted: Note | undefined;
  load: () => Promise<void>;
  add: (text?: string) => string;
  /**
   * Adds a note that is in the list only once it is saved, and leaves the
   * open one open. Gives its id, or fails and leaves nothing behind.
   */
  keep: (text: string) => Promise<string>;
  select: (id: string) => void;
  write: (id: string, text: string) => void;
  /** Changes its tags. A note stays as old as its text. */
  tag: (id: string, tags: string[]) => Promise<void>;
  remove: (id: string) => Promise<void>;
  undoRemove: () => void;
  forgetRemoved: () => void;
  /** Saves at once what is not saved yet. */
  flush: () => Promise<void>;
};

export function createScratchpad(
  call: NativeCall,
  {
    now = Date.now,
    newId = () => crypto.randomUUID(),
  }: { now?: () => number; newId?: () => string } = {},
) {
  /** What still has to be saved, and the notes changed while a list loads. */
  const unsaved = new Set<string>();
  const touched = new Set<string>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  /** One thing at a time for each note: the last text has to be written last. */
  const queues = new Map<string, Promise<void>>();
  let loads = 0;

  return create<Scratchpad>((set, get) => {
    const find = (id: string) => get().notes.find((note) => note.id === id);

    const enqueue = (id: string, job: () => Promise<unknown>) => {
      const next = (queues.get(id) ?? Promise.resolve()).then(async () => {
        try {
          await job();
          set({ error: "" });
        } catch (error) {
          set({
            error: error instanceof Error ? error.message : String(error),
          });
        }
      });
      queues.set(id, next);
      return next;
    };

    const save = (id: string) => {
      clearTimeout(timers.get(id));
      timers.delete(id);
      return enqueue(id, async () => {
        const note = find(id);
        if (!note || !unsaved.delete(id)) return;
        try {
          // Nothing in it: no file for it either.
          await (note.text.trim()
            ? call("save_note", { note })
            : call("delete_note", { id }));
        } catch (error) {
          // Tried again with the next letter, or when the page is left.
          unsaved.add(id);
          throw error;
        }
      });
    };

    const changed = (id: string) => {
      touched.add(id);
      unsaved.add(id);
      clearTimeout(timers.get(id));
      timers.set(
        id,
        setTimeout(() => void save(id), SAVE_AFTER_MS),
      );
    };

    return {
      notes: [],
      open: undefined,
      loaded: false,
      error: "",
      deleted: undefined,

      load: async () => {
        const mine = ++loads;
        await get().flush();
        touched.clear();
        try {
          const saved = await call<Note[]>("list_notes");
          if (mine !== loads) return;
          const isNewer = ({ id }: Note) => touched.has(id) || unsaved.has(id);
          const notes = [
            ...get().notes.filter(isNewer),
            ...saved.filter((note) => !isNewer(note)),
          ];
          const { open } = get();
          set({
            notes,
            loaded: true,
            // What could not be saved is still worth saying.
            ...(unsaved.size ? {} : { error: "" }),
            open: notes.some(({ id }) => id === open) ? open : notes[0]?.id,
          });
        } catch (error) {
          if (mine === loads)
            set({
              loaded: true,
              error: error instanceof Error ? error.message : String(error),
            });
        }
      },

      add: (text = "") => {
        // An empty note is there to be written in: one is enough.
        const empty = get().notes.find((note) => !note.text.trim());
        if (empty && !text) {
          set({ open: empty.id });
          return empty.id;
        }
        const at = now();
        const note = { id: newId(), text, createdAtMs: at, updatedAtMs: at };
        set({ notes: [note, ...get().notes], open: note.id });
        touched.add(note.id);
        if (text) changed(note.id);
        return note.id;
      },

      keep: async (text) => {
        const at = now();
        const note = { id: newId(), text, createdAtMs: at, updatedAtMs: at };
        await call("save_note", { note });
        // The list may be loading, with this one in it or not.
        touched.add(note.id);
        set({
          notes: [note, ...get().notes.filter(({ id }) => id !== note.id)],
        });
        return note.id;
      },

      select: (id) => set({ open: id }),

      write: (id, text) => {
        if (find(id)?.text === text || !find(id)) return;
        set({
          notes: get().notes.map((note) =>
            note.id === id ? { ...note, text, updatedAtMs: now() } : note,
          ),
        });
        changed(id);
      },

      tag: async (id, tags) => {
        if (!find(id)) return;
        set({
          notes: get().notes.map((note) => {
            if (note.id !== id) return note;
            const { tags: _before, ...rest } = note;
            return tags.length ? { ...rest, tags } : rest;
          }),
        });
        touched.add(id);
        // One without a text is not saved before it has one.
        if (!find(id)?.text.trim()) return;
        unsaved.add(id);
        await save(id);
      },

      remove: async (id) => {
        const { notes, open } = get();
        const index = notes.findIndex((note) => note.id === id);
        const note = notes[index];
        if (!note) return;
        clearTimeout(timers.get(id));
        timers.delete(id);
        // What was typed a moment ago goes into the trash with the rest.
        const typed = unsaved.delete(id) && note.text.trim() !== "";
        touched.add(id);
        const left = notes.filter((one) => one !== note);
        set({
          notes: left,
          open: open === id ? (left[index] ?? left[index - 1])?.id : open,
          deleted: note.text.trim() ? note : undefined,
        });
        await enqueue(id, async () => {
          // Brought back before it was gone.
          if (find(id)) return;
          if (typed) await call("save_note", { note });
          await call("delete_note", { id });
        });
      },

      undoRemove: () => {
        const note = get().deleted;
        if (!note) return;
        set({
          notes: [note, ...get().notes],
          open: note.id,
          deleted: undefined,
        });
        touched.add(note.id);
        unsaved.add(note.id);
        void save(note.id);
      },

      forgetRemoved: () => set({ deleted: undefined }),

      flush: async () => {
        for (const id of [...unsaved]) void save(id);
        await Promise.all(queues.values());
      },
    };
  });
}

export const useScratchpad = createScratchpad(nativeProviderCall);

/** The first line with something in it is the name of a note. */
export function noteTitle(text: string): string {
  const line = text.trimStart().split(/\r?\n/, 1)[0]?.trim() ?? "";
  return line.length > 80 ? `${[...line].slice(0, 80).join("")}…` : line;
}

/** What follows the title, for the list. */
export function notePreview(text: string): string {
  return text
    .trimStart()
    .split(/\r?\n/)
    .slice(1)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

/** A place in Sonolect itself that takes a dictation. */
export type NoteField = {
  hasFocus: () => boolean;
  cursor: () => CursorText;
  /** With the cursor at `cursorAt` in the text, or else after it. */
  insert: (text: string, cursorAt?: number) => void;
};

let field: NoteField | undefined;

/** Registers the text area of the open note. Returns what takes it back. */
export function offerNoteField(offered: NoteField): () => void {
  field = offered;
  return () => {
    if (field === offered) field = undefined;
  };
}

/**
 * The note the user is writing in now, if there is one. A dictation goes there
 * directly: Sonolect never pastes into its own windows.
 */
export function noteForDictation(): NoteField | undefined {
  return field?.hasFocus() ? field : undefined;
}
