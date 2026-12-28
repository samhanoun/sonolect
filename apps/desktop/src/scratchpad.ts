/**
 * Notes to write or dictate into. They are kept on this computer only and are
 * saved while the user types.
 *
 * The page Notes and the small window for notes each have such a store, and
 * the native side (`local_history/notes.rs`) keeps what they have in common.
 * Every change goes there at once, or a moment later in a text as long as a
 * book, with the number of the last one that was known here. If the other
 * window was faster, both texts are put together (`noteMerge.ts`) and that is
 * sent instead. So neither writes over the other, and a page that is gone a
 * moment later has lost nothing.
 */
import { create } from "zustand";
import { wordsOf } from "./assistantMarkdown";
import type { CursorText } from "./cursorFit";
import { isTauriRuntime } from "./desktopNative";
import { getT } from "./i18n";
import { mergeTags, mergeTexts } from "./noteMerge";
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

/** An earlier state of a note. */
export type NoteVersion = { atMs: number; text: string };

/** What the native side tells about a note that changed. */
export type NoteNews = {
  rev: number;
  /** Null: everything was deleted for good. */
  id: string | null;
  /** Null: it is in the trash. */
  note: Note | null;
  /** What was in a note that was deleted. */
  was: string | null;
};

/** What it answers to a change. Neither `note` nor `was`: it was taken. */
type Answer = {
  rev: number;
  note?: Note;
  was?: string | null;
  gone?: boolean;
  problem?: string;
};

type Listed = { rev: number; notes: (Note & { rev?: number })[] };

/** What the native side has of a note, as far as it is known here. */
type Known = {
  rev: number;
  text: string;
  tags: readonly string[];
  /** In the trash. */
  gone?: boolean;
};

/** A text as long as a book is not sent with each key. */
const LONG = 50_000;
const WAIT_WITH_LONG_MS = 300;
const LIST = "";
const TOO_LONG = "This note is too long to save.";
/** What could not be sent is tried again, also when nobody types on. */
const TRY_AGAIN_MS = 5_000;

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
  /**
   * Saves a note that comes from a file, under the id it has every time. It is
   * in the list after the next `load`. False: there is a note with that id.
   */
  copyIn: (note: Note) => Promise<boolean>;
  select: (id: string) => void;
  write: (id: string, text: string) => void;
  /** Changes its tags. A note stays as old as its text. */
  tag: (id: string, tags: string[]) => Promise<void>;
  remove: (id: string) => Promise<void>;
  undoRemove: () => void;
  forgetRemoved: () => void;
  /** The earlier states of a note, the newest first. */
  versions: (id: string) => Promise<NoteVersion[]>;
  /**
   * What is written next in this note is a step of its own: the state from
   * before it is kept, with all that was written until now.
   */
  beginStep: (id: string) => Promise<void>;
  /** The native side tells of a change in the other window, or of its own. */
  hear: (news: NoteNews) => void;
  hearProblem: (problem: string | null) => void;
  /** Saves at once what is not saved yet. */
  flush: () => Promise<void>;
};

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/**
 * As a text field gives it back: a line ends with one sign. A note that was
 * copied in by an older version can have two, as a text from another app, and
 * what is compared or put together would not be the same.
 */
export const asInField = (text: string) => text.replace(/\r\n?/g, "\n");

export function createScratchpad(
  call: NativeCall,
  {
    now = Date.now,
    newId = () => crypto.randomUUID(),
    lastOpen = () => undefined,
  }: {
    now?: () => number;
    newId?: () => string;
    /** The note that was open last, in whichever window. */
    lastOpen?: () => string | undefined;
  } = {},
) {
  const known = new Map<string, Known>();
  /** One thing at a time for each note. */
  const jobs = new Map<string, Promise<void>>();
  /** News of a note that came while it was being sent. */
  const held = new Map<string, NoteNews>();
  /** Notes on their way into the trash, with what was written last. */
  const leaving = new Map<string, Note>();
  const steps = new Set<string>();
  /** The notes that could not be sent, or the list of them, and why. */
  const failed = new Map<string, string>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  /** Notes changed here, and news, while a list is read. */
  const touched = new Set<string>();
  let waiting: NoteNews[] | undefined;
  /**
   * Up to this change it is known here whether everything was deleted: what
   * is older than that is not taken from this page.
   */
  let seen: number | null = null;
  /** The one with which everything was deleted. */
  let emptied = 0;
  /** The one after which the notes were listed last. */
  let listedAt = 0;
  let loads = 0;
  let loading: Promise<void> | undefined;
  /** What waits for the first list. */
  const beginnings: (() => void)[] = [];

  return create<Scratchpad>((set, get) => {
    const find = (id: string) => get().notes.find((note) => note.id === id);

    const hasNews = (note: Note) => {
      const has = known.get(note.id);
      // Without a text, a note that is new here is not one yet.
      if (!has || has.gone) return Boolean(note.text.trim());
      return (
        note.text !== has.text ||
        (note.tags ?? []).join("\n") !== has.tags.join("\n")
      );
    };

    const learn = (note: Note, rev: number) => {
      // Also if the list could not be read.
      seen ??= rev;
      known.set(note.id, { rev, text: note.text, tags: note.tags ?? [] });
    };

    const replace = (next: Note) => {
      if (leaving.has(next.id)) leaving.set(next.id, next);
      else
        set({
          notes: get().notes.map((note) => (note.id === next.id ? next : note)),
        });
    };

    /** Takes a note out of the list. The one beside it is open then. */
    const drop = (id: string) => {
      const { notes, open } = get();
      const index = notes.findIndex((note) => note.id === id);
      if (index < 0) return;
      const left = notes.filter((note) => note.id !== id);
      set({
        notes: left,
        open: open === id ? (left[index] ?? left[index - 1])?.id : open,
      });
    };

    const clean = ({ rev: _rev, ...note }: Note & { rev?: number }): Note => ({
      ...note,
      text: asInField(note.text),
    });

    /** What the native side has now, put together with what is new here. */
    const receive = (id: string, news: Omit<NoteNews, "id">) => {
      const has = known.get(id);
      if (has && news.rev <= has.rev) return;
      const mine = leaving.get(id) ?? find(id);
      // The list is newer, and it has no such note.
      if (!mine && news.rev <= listedAt) return;
      if (news.note) {
        const theirs = clean(news.note);
        learn(theirs, news.rev);
        if (!mine) {
          const { notes, open, deleted } = get();
          // Where the list has it: one that is copied in may be years old.
          const older = notes.findIndex(
            ({ updatedAtMs }) => updatedAtMs <= theirs.updatedAtMs,
          );
          const at = older < 0 ? notes.length : older;
          set({
            notes: [...notes.slice(0, at), theirs, ...notes.slice(at)],
            open: open ?? id,
            deleted: deleted?.id === id ? undefined : deleted,
          });
          return;
        }
        const text = mergeTexts(has?.text ?? "", mine.text, theirs.text);
        const tags = mergeTags(
          has?.tags ?? [],
          mine.tags ?? [],
          theirs.tags ?? [],
        );
        const { tags: _before, ...rest } = { ...mine, ...theirs };
        replace({
          ...rest,
          text,
          updatedAtMs:
            text === theirs.text
              ? theirs.updatedAtMs
              : Math.max(mine.updatedAtMs, theirs.updatedAtMs),
          ...(tags.length ? { tags } : {}),
        });
        return;
      }
      const was = asInField(news.was ?? has?.text ?? "");
      known.set(id, { rev: news.rev, text: was, tags: [], gone: true });
      if (!mine) return;
      if (has && !has.gone && mine.text === has.text) {
        // What the other window added stays in the trash.
        if (leaving.has(id)) replace({ ...mine, text: was });
        else drop(id);
        return;
      }
      // Something was written here meanwhile: with that, the note comes back.
      replace({ ...mine, text: mergeTexts(has?.text ?? "", mine.text, was) });
    };

    /** What the native side could not write yet. It says so only once. */
    let disk = "";
    const say = () => {
      const [other] = failed.values();
      set({ error: disk || (other ?? "") });
    };
    /** This note is safe. Another one may still not be. */
    const went = (id: string) => {
      failed.delete(id);
      say();
    };

    /**
     * Only a list says what was deleted before this page was there. This waits
     * for any of them: the one that was asked for last may wait for a save.
     */
    const listed = async () => {
      const begins = new Promise<void>((done) => beginnings.push(done));
      if (!loading) void get().load();
      await begins;
    };
    const begin = (state: Partial<Scratchpad>) => {
      set({ ...state, loaded: true });
      for (const done of beginnings.splice(0)) done();
    };

    const later = (id: string, ms: number) => {
      clearTimeout(timers.get(id));
      const timer = setTimeout(() => void go(id), ms);
      timers.set(id, timer);
      return timer;
    };

    const send = async (note: Note) => {
      const { id } = note;
      const step = steps.delete(id);
      const answer = await call<Answer | null>("save_note", {
        note,
        base: known.get(id)?.rev ?? null,
        seen,
        ...(step ? { step } : {}),
      }).catch((error: unknown) => {
        if (step) steps.add(id);
        throw error;
      });
      const isTaken =
        !answer?.gone && !answer?.note && answer?.was === undefined;
      // Only with a change that it took does it say how the disk is.
      if (isTaken) disk = answer?.problem ?? "";
      went(id);
      if (answer?.gone)
        // Everything was deleted, and this with it.
        get().hear({ rev: answer.rev, id: null, note: null, was: null });
      else if (answer?.note || answer?.was !== undefined) {
        if (step) steps.add(id);
        receive(id, {
          rev: answer.rev,
          note: answer.note ?? null,
          was: answer.was ?? null,
        });
      } else {
        const rev = answer?.rev ?? known.get(id)?.rev ?? 0;
        // Everything was deleted right after it.
        if (answer && rev <= emptied) return;
        learn(note, rev);
        // Or right before it, and then it is there although it went here.
        if (!leaving.has(id) && !find(id))
          set({ notes: [note, ...get().notes], open: get().open ?? id });
      }
    };

    /** Brings one note to where it is here, whatever happens meanwhile. */
    const work = async (id: string) => {
      for (;;) {
        const going = leaving.get(id);
        const note = going ?? find(id);
        const has = known.get(id);
        if (!note) return void failed.delete(id);
        if (has?.gone && going ? note.text !== has.text : hasNews(note))
          await send(note).catch((error: unknown) => {
            // One that is too long to be saved can still be deleted.
            if (!going || !has || messageOf(error) !== TOO_LONG) throw error;
            known.set(id, { ...has, text: going.text, tags: going.tags ?? [] });
          });
        else if (!going) {
          // The other window may have done it.
          if (failed.has(id)) went(id);
          return;
        } else {
          if (has && !has.gone) {
            const answer = await call<Answer | null>("delete_note", { id });
            const { rev, was } = answer ?? { ...has, was: note.text };
            const text = was && asInField(was);
            // Brought back before it was gone, and perhaps deleted once more.
            const again = leaving.get(id);
            const back = again === going ? undefined : (again ?? find(id));
            // Without a text it was not there any more, nor is it in the trash.
            if (typeof text !== "string" || rev <= emptied) known.delete(id);
            else {
              known.set(id, { rev, text, tags: [], gone: true });
              if (back)
                replace({
                  ...back,
                  text: mergeTexts(has.text, back.text, text),
                });
            }
            went(id);
          }
          // Unless it was brought back, or deleted once more.
          if (leaving.get(id) === going) leaving.delete(id);
        }
        const news = held.get(id);
        held.delete(id);
        if (news) receive(id, news);
      }
    };

    /** Sends what is new in a note. The next one waits for the last. */
    const go = (id: string): Promise<void> => {
      clearTimeout(timers.get(id));
      timers.delete(id);
      const running = jobs.get(id);
      if (running) return running;
      const job = (async () => {
        // Whatever is written in one go is one change.
        await Promise.resolve();
        if (!get().loaded) await listed();
        try {
          await work(id);
        } catch (error) {
          set({ error: messageOf(error) });
          const back = leaving.get(id);
          if (back) {
            // It could not be deleted, so it is still here.
            leaving.delete(id);
            if (!find(id)) set({ notes: [back, ...get().notes] });
            if (get().deleted?.id === id) set({ deleted: undefined });
          }
          const note = find(id);
          if (note && hasNews(note)) {
            failed.set(id, messageOf(error));
            // Nothing else has to wait for it.
            (later(id, TRY_AGAIN_MS) as { unref?: () => void }).unref?.();
          }
        } finally {
          jobs.delete(id);
        }
        const news = held.get(id);
        held.delete(id);
        if (news) get().hear(news);
      })();
      jobs.set(id, job);
      return job;
    };

    const changed = (id: string) => {
      touched.add(id);
      const { text } = find(id) ?? { text: "" };
      if (text.length < LONG) void go(id);
      // From the first key on: who types without a pause is not waited for.
      else if (!timers.has(id)) later(id, WAIT_WITH_LONG_MS);
    };

    const takeList = ({ rev, notes: theirs }: Listed) => {
      seen ??= rev;
      listedAt = Math.max(listedAt, rev);
      const isMine = (note: Note) =>
        jobs.has(note.id) || touched.has(note.id) || hasNews(note);
      const mine = get().notes.filter(isMine);
      const ids = new Set([...mine.map(({ id }) => id), ...leaving.keys()]);
      const others = theirs.flatMap(({ rev: own = 0, ...listed }) => {
        const note = clean(listed);
        if (ids.has(note.id)) return [];
        const has = known.get(note.id);
        if (!has || has.rev <= own) {
          learn(note, own);
          return [note];
        }
        // News of it was faster than the list.
        return find(note.id) ?? [];
      });
      const notes = [...mine, ...others];
      const { open, deleted } = get();
      const isThere = (id: string | undefined) =>
        notes.some((note) => note.id === id);
      begin({
        notes,
        open: [open, lastOpen()].find(isThere) ?? notes[0]?.id,
        deleted: isThere(deleted?.id) ? undefined : deleted,
      });
      // What is new on both sides.
      for (const { rev: own, ...note } of theirs)
        if (own && ids.has(note.id))
          get().hear({ rev: own, id: note.id, note, was: null });
    };

    return {
      notes: [],
      open: undefined,
      loaded: false,
      error: "",
      deleted: undefined,

      load: () => {
        const mine = ++loads;
        loading = (async () => {
          // What is new here would wait for this list.
          if (get().loaded) await get().flush();
          touched.clear();
          waiting ??= [];
          try {
            const answer = await call<Listed | Note[]>("list_notes");
            const list = Array.isArray(answer)
              ? { rev: 0, notes: answer }
              : answer;
            seen ??= list.rev;
            if (mine !== loads) return loading;
            const news = waiting ?? [];
            waiting = undefined;
            failed.delete(LIST);
            // A list from before everything was deleted says nothing any more.
            takeList(list.rev < emptied ? { rev: emptied, notes: [] } : list);
            news.forEach(get().hear);
            // What could not be saved is still worth saying.
            for (const id of failed.keys()) {
              const note = find(id);
              if (!note || !hasNews(note)) failed.delete(id);
            }
            say();
          } catch (error) {
            if (mine !== loads) return loading;
            waiting = undefined;
            failed.set(LIST, messageOf(error));
            begin({ error: messageOf(error) });
          }
          for (const note of get().notes) if (hasNews(note)) void go(note.id);
        })();
        return loading;
      },

      add: (given = "") => {
        const text = asInField(given);
        // An empty note is there to be written in: one is enough. Not one that
        // had something in it: its earlier states are still there.
        const empty = get().notes.find(
          (note) => !note.text.trim() && !known.has(note.id),
        );
        if (empty && !text) {
          set({ open: empty.id });
          return empty.id;
        }
        const at = now();
        const note = { id: newId(), text, createdAtMs: at, updatedAtMs: at };
        set({ notes: [note, ...get().notes], open: note.id });
        changed(note.id);
        return note.id;
      },

      keep: async (given) => {
        const text = asInField(given);
        if (!get().loaded) await listed();
        const at = now();
        const note = { id: newId(), text, createdAtMs: at, updatedAtMs: at };
        const answer = await call<Answer | null>("save_note", {
          note,
          base: null,
          seen,
          now: true,
        });
        // Everything was deleted while it was on its way.
        if (answer?.gone)
          get().hear({ rev: answer.rev, id: null, note: null, was: null });
        if (answer && answer.rev <= emptied)
          throw new Error(getT()("studio.notes.notKept"));
        // The list may be loading, with this one in it or not.
        touched.add(note.id);
        learn(note, answer?.rev ?? 0);
        set({
          notes: [note, ...get().notes.filter(({ id }) => id !== note.id)],
        });
        return note.id;
      },

      copyIn: async (note) => {
        if (!get().loaded) await listed();
        const answer = await call<Answer | null>("save_note", {
          note,
          base: null,
          seen,
          now: true,
          copied: true,
        });
        // Everything was deleted while it was on its way.
        if (answer?.gone) throw new Error(getT()("studio.notes.notKept"));
        return !answer?.note;
      },

      select: (id) => set({ open: id }),

      write: (id, given) => {
        const text = asInField(given);
        const note = find(id);
        if (!note || note.text === text) return;
        replace({ ...note, text, updatedAtMs: now() });
        changed(id);
      },

      tag: async (id, tags) => {
        const note = find(id);
        if (!note) return;
        const { tags: _before, ...rest } = note;
        replace(tags.length ? { ...rest, tags } : rest);
        touched.add(id);
        await go(id);
      },

      remove: async (id) => {
        const note = find(id);
        if (!note) return;
        touched.add(id);
        leaving.set(id, note);
        drop(id);
        set({ deleted: note.text.trim() ? note : undefined });
        await go(id);
      },

      undoRemove: () => {
        const { deleted: note } = get();
        if (!note) return;
        const { id } = note;
        const has = known.get(id);
        // With what the other window had put in before it was gone.
        const back = leaving.get(id) ?? {
          ...note,
          text: has?.gone ? has.text : note.text,
        };
        leaving.delete(id);
        touched.add(id);
        set({
          notes: find(id) ? get().notes : [back, ...get().notes],
          open: id,
          deleted: undefined,
        });
        void go(id);
      },

      forgetRemoved: () => set({ deleted: undefined }),

      versions: async (id) => {
        await go(id);
        const kept = await call<NoteVersion[] | null>("note_versions", { id });
        return (kept ?? []).map(({ atMs, text }) => ({
          atMs,
          text: asInField(text),
        }));
      },

      beginStep: async (id) => {
        await go(id);
        steps.add(id);
      },

      hear: (news) => {
        const { id, rev } = news;
        if (id === null) {
          // The first list was from after it.
          if (rev <= (seen ?? 0)) return;
          emptied = rev;
          seen = rev;
          for (const timer of timers.values()) clearTimeout(timer);
          for (const map of [leaving, timers, failed]) map.clear();
          // The other window may have begun anew already.
          for (const map of [known, held])
            for (const [one, { rev: own }] of map)
              if (own <= rev) map.delete(one);
          const later = get().notes.filter((note) => known.has(note.id));
          steps.clear();
          disk = "";
          if (waiting) waiting = waiting.filter((one) => one.rev > rev);
          set({
            notes: later,
            open: later.find((note) => note.id === get().open)?.id,
            deleted: undefined,
            error: "",
          });
          return;
        }
        if (rev <= emptied) return;
        if (waiting) waiting.push(news);
        else if (jobs.has(id)) {
          if ((held.get(id)?.rev ?? 0) < rev) held.set(id, news);
        } else if (get().loaded) {
          receive(id, news);
          const note = find(id);
          if (note && hasNews(note)) void go(id);
        }
      },

      hearProblem: (problem) => {
        disk = problem ?? "";
        say();
      },

      flush: async () => {
        for (const note of get().notes) if (hasNews(note)) void go(note.id);
        for (const id of leaving.keys()) void go(id);
        await Promise.all(jobs.values());
      },
    };
  });
}

const LAST_OPEN = "sonolect.openNote";

/** The note that was open last, in the page or in the small window. */
export function lastOpenNote(): string | undefined {
  try {
    return globalThis.localStorage?.getItem(LAST_OPEN) ?? undefined;
  } catch {
    return undefined;
  }
}

export const useScratchpad = createScratchpad(nativeProviderCall, {
  lastOpen: lastOpenNote,
});
useScratchpad.subscribe(({ open }, before) => {
  if (!open || open === before.open) return;
  try {
    globalThis.localStorage?.setItem(LAST_OPEN, open);
  } catch {
    // Another one is open the next time.
  }
});

let following: Promise<void> | undefined;

/** Hears of every change in the other window, for as long as this one is there. */
export function followNotes(): Promise<void> {
  if (!isTauriRuntime()) return Promise.resolve();
  following ??= (async () => {
    const { listen } = await import("@tauri-apps/api/event");
    const { hear, hearProblem } = useScratchpad.getState();
    await listen<NoteNews>("sonolect://notes/changed", ({ payload }) =>
      hear(payload),
    );
    await listen<string | null>("sonolect://notes/problem", ({ payload }) =>
      hearProblem(payload),
    );
  })().catch(() => {
    following = undefined;
  });
  return following;
}

/**
 * The words of a line, without the signs of Markdown. A number stays: it may
 * be the day of a date.
 */
const plainLine = (line: string) =>
  wordsOf(
    line.replace(
      /^\s*(?:#{1,6}\s+|>\s?|[-*+•]\s+(?:\[[ xX]\](?:\s+|$))?|(\d{1,3}[.)]\s+)\[[ xX]\](?:\s+|$))/,
      "$1",
    ),
  )
    .map(({ text }) => text)
    .join("")
    .trim();

/** For a line or two of a note, no more of it is looked at. */
const BEGINNING = 20_000;

/** The first line with something in it is the name of a note. */
export function noteTitle(text: string): string {
  const start = text.trimStart().slice(0, BEGINNING);
  const line = plainLine(start.split(/\r?\n/, 1)[0] ?? "");
  return line.length > 80 ? `${[...line].slice(0, 80).join("")}…` : line;
}

/**
 * What follows the title, for the list: all of it, or its beginning with at
 * least `enough` signs.
 */
export function noteRest(text: string, enough = Infinity): string {
  const all = text.trimStart();
  const read = enough === Infinity ? all : all.slice(0, BEGINNING);
  const lines: string[] = [];
  let had = 0;
  let end = read.indexOf("\n");
  while (end >= 0 && had < enough) {
    const start = end + 1;
    end = read.indexOf("\n", start);
    const line = plainLine(read.slice(start, end < 0 ? undefined : end));
    if (line) lines.push(line.replace(/\s+/g, " "));
    had += line.length;
  }
  return lines.join(" ");
}

type InList = { title: string; start: string; all?: string };
const inList = new WeakMap<Note, InList>();

/**
 * What the list says of a note. It is drawn with each key that somebody types
 * in one of them, so the others are not read again. `all` is for a search.
 */
export function noteInList(note: Note, all: boolean): [string, string] {
  let known = inList.get(note);
  if (!known) {
    const { text } = note;
    known = { title: noteTitle(text), start: noteRest(text, 200) };
    inList.set(note, known);
  }
  if (!all) return [known.title, known.start];
  known.all ??= noteRest(note.text);
  return [known.title, known.all];
}

/** A place in Sonolect itself that takes a dictation. */
export type NoteField = {
  hasFocus: () => boolean;
  cursor: () => CursorText;
  /** With the cursor at `cursorAt` in the text, or else after it. */
  insert: (text: string, cursorAt?: number) => void;
};

const fields = new Set<NoteField>();

/**
 * Registers the text area of the open note, here or in the window for notes.
 * Returns what takes it back.
 */
export function offerNoteField(offered: NoteField): () => void {
  fields.add(offered);
  return () => void fields.delete(offered);
}

/**
 * The note the user is writing in now, if there is one. A dictation goes there
 * directly: Sonolect never pastes into its own windows.
 */
export function noteForDictation(): NoteField | undefined {
  return [...fields].find((field) => field.hasFocus());
}

/**
 * Puts a dictation at the end of a note that is not open any more, or into a
 * new one: deleted while the user spoke, its words are not lost with it.
 */
export async function dictateInto(
  id: string | undefined,
  spoken: string,
): Promise<void> {
  if (!useScratchpad.getState().loaded) await useScratchpad.getState().load();
  const { notes, add, write } = useScratchpad.getState();
  const note = notes.find((one) => one.id === id);
  // Its blanks belong to the place where it began.
  const words = spoken.trim();
  if (!note) return void add(words);
  const gap = !note.text || /\s$/.test(note.text) ? "" : " ";
  write(note.id, `${note.text}${gap}${words}`);
}
