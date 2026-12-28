/**
 * Two windows with notes, and somebody who does anything at any time: types in
 * both, dictates, deletes, brings back, puts earlier versions back, and lets
 * pages crash and Sonolect end. The pages are the real ones, the native side is
 * a small one with slow answers; the real one has a random user of its own
 * (`local_history/notes.rs`).
 *
 * `RANDOM_USERS=20000 pnpm exec tsx --test src/notesRandomUser.test.ts` lets
 * more of them try, `RANDOM_USER=17` only that one.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { moveCursor } from "./noteMerge";
import type { NativeCall } from "./privacyControls";
import {
  asInField,
  createScratchpad,
  type Note,
  type NoteNews,
} from "./scratchpad";
import { NotesDesk } from "./testing/notesDesk";

const USERS = Number(process.env["RANDOM_USERS"] ?? 300);
const ONLY = process.env["RANDOM_USER"];
const STEPS = 160;

const settled = () => new Promise((resolve) => setImmediate(resolve));

/** The same numbers for the same user. */
function chances(seed: number) {
  let state = (seed + 1) * 0x9e3779b1;
  const next = () => {
    state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d);
    state = Math.imul(state ^ (state >>> 12), 0x297a2d39);
    state ^= state >>> 15;
    return (state >>> 0) / 2 ** 32;
  };
  return {
    under: (most: number) => Math.floor(next() * most),
    happens: (chance: number) => next() < chance,
  };
}

/** Where a word is that somebody wrote. */
type Fate =
  /** In a note, or in the trash, and only once. */
  | "there"
  /** Taken out of its note. The trash may have the note as it was before. */
  | "gone"
  /** Deleted for good, with everything. */
  | "erased"
  /** Written in the moment a page was lost. */
  | "either";

async function live(seed: number) {
  const { under, happens } = chances(seed);
  const log: string[] = [];
  const fates = new Map<string, Fate>();
  /**
   * Notes in which an earlier version was just put back, and what it wrote
   * over: that has to be a version now. And what it brought.
   */
  const putBack = new Map<
    string,
    { by: string; words: Set<string>; brought: Set<string> }
  >();
  const take = (word: string, inWindow: string) => {
    // What the other window put back comes back if that was not known here: it
    // is written again after it was taken out.
    const crosses = [...putBack.values()].some(
      ({ by, brought }) => by !== inWindow && brought.has(word),
    );
    if (fates.has(word)) fates.set(word, crosses ? "either" : "gone");
    // It may be gone before the version is kept.
    for (const { words } of putBack.values()) words.delete(word);
  };
  /** What the assistant is adding right now, and in which window. */
  const keeping = new Map<string, string>();
  let clock = 1_000;
  let words = 0;
  /** No two begin with the same letter: half a word is not half of another. */
  const newWord = () => {
    words += 1;
    return `${String.fromCodePoint(0x4e00 + words)}${words}`;
  };
  const desk = new NotesDesk([
    { id: "a", text: "Milk\nBread", createdAtMs: 1, updatedAtMs: 1 },
    { id: "b", text: "Tea", createdAtMs: 2, updatedAtMs: 2 },
  ]);

  class Window {
    pages = 0;
    pad = this.make();
    /** Calls that were sent and have no answer yet. */
    calls: { run: () => void; id?: string; text?: string }[] = [];
    news: NoteNews[] = [];
    open: string | undefined;
    value = "";
    cursor = 0;
    /** The word that is being typed, and how much of it is there. */
    word = "";
    typed = 0;
    ready = false;
    /** Notes on their way into the trash, perhaps with a last word. */
    removed = new Map<string, Note>();
    /** An answer said already that everything was deleted then. */
    told = -1;

    constructor(readonly name: string) {
      desk.join(name, (news) => void this.news.push(news));
    }

    private make() {
      const page = (this.pages = (this.pages ?? 0) + 1);
      let made = 0;
      const call = ((command: string, args?: Record<string, unknown>) =>
        new Promise((resolve, reject) => {
          const about = args?.["note"] ?? args ?? {};
          const run = () => {
            // Refused by a native side that is about to end, say.
            if (happens(0.03)) return reject(new Error("Not now."));
            const id = args?.["id"] as string | undefined;
            const isEmptied = desk.text(id ?? "")?.trim() === "";
            const answer = desk.answer(command, args) as {
              rev?: number;
              gone?: boolean;
            };
            // It goes into the trash with what it had before, and has that
            // again if somebody writes in it right now.
            if (command === "delete_note" && isEmptied) comesBack(id);
            // The page may be gone when the answer comes.
            if (page !== this.pages) return;
            const first = command === "list_notes" && this.told < 0;
            if (answer.gone || first) this.told = answer.rev ?? 0;
            resolve(structuredClone(answer) as never);
          };
          this.calls.push({ ...(about as Partial<Note>), run });
        })) as NativeCall;
      return createScratchpad(call, {
        now: () => (clock += 1),
        newId: () => `${this.name}-${page}-${(made += 1)}`,
      });
    }

    get state() {
      return this.pad.getState();
    }
    get note(): Note | undefined {
      return this.state.notes.find(({ id }) => id === this.state.open);
    }

    /** What the text area does when the text is another one (NoteEditor). */
    look() {
      const { note } = this;
      if (this.open !== note?.id) {
        this.open = note?.id;
        this.value = note?.text ?? "";
        this.cursor = this.value.length;
        this.word = "";
      } else if (note && note.text !== this.value) {
        this.cursor = moveCursor(this.value, note.text, this.cursor);
        this.value = note.text;
      }
    }

    /** Nobody writes into the middle of a word of somebody else. */
    leaveWord() {
      this.look();
      if (this.word || !/\S$/.test(this.value.slice(0, this.cursor))) return;
      this.cursor += /^\S*/.exec(this.value.slice(this.cursor))![0].length;
    }

    put(text: string) {
      this.look();
      if (!this.open) return;
      const { value, cursor } = this;
      this.value = value.slice(0, cursor) + text + value.slice(cursor);
      this.cursor += text.length;
      this.state.write(this.open, this.value);
    }

    /** What is written before a page hears that all was deleted goes with it. */
    private wrote(word: string) {
      const late = this.news.some(
        ({ id, rev }) => id === null && rev > this.told,
      );
      // Or not, if the list is faster than the news.
      const unlisted = this.told < 0 ? "either" : "erased";
      fates.set(word, late ? unlisted : "there");
    }

    /** One key. Each word is written once in the life of a user. */
    type() {
      this.look();
      // The other window took out what was there of it.
      const typed = this.word.slice(0, this.typed);
      if (!this.value.slice(0, this.cursor).endsWith(typed)) this.word = "";
      this.leaveWord();
      if (!this.word) {
        if (/\S$/.test(this.value.slice(0, this.cursor)))
          return this.put(happens(0.2) ? "\n" : " ");
        this.word = newWord();
        this.typed = 0;
        if (/^\S/.test(this.value.slice(this.cursor))) {
          this.put(" ");
          this.cursor -= 1;
        }
      }
      this.put(this.word[this.typed]!);
      this.typed += 1;
      if (this.typed < this.word.length) return;
      const until = this.value.slice(0, this.cursor);
      // Unless somebody deleted the first half of it in the other window.
      if (new RegExp(`(^|\\s)${this.word}$`).test(until)) this.wrote(this.word);
      this.word = "";
    }

    dictate() {
      this.word = "";
      this.leaveWord();
      if (!this.open) return;
      const word = newWord();
      this.put(` ${word} `);
      this.wrote(word);
    }

    /** Ctrl+Backspace. */
    deleteWord() {
      this.word = "";
      this.leaveWord();
      if (!this.open) return;
      const until = this.value.slice(0, this.cursor);
      const left = until.replace(/\S+\s*$/, "");
      for (const word of until.slice(left.length).match(/\S+/g) ?? [])
        take(word, this.name);
      this.word = "";
      this.value = left + this.value.slice(this.cursor);
      this.cursor = left.length;
      this.state.write(this.open, this.value);
    }

    /** A change of this note is on its way, and the word is not in it. */
    sendsWithout(id: string, word: string) {
      const note = this.state.notes.find((one) => one.id === id);
      const waits = this.calls.some((call) => call.id === id);
      return (
        (waits || Boolean(this.state.error)) &&
        note?.text.split(/\s+/).includes(word) === false
      );
    }

    /** All of it is selected, and one key. */
    empty() {
      this.look();
      if (!this.open) return;
      for (const word of this.value.match(/\S+/g) ?? []) take(word, this.name);
      this.word = "";
      this.value = "";
      this.cursor = 0;
      this.state.write(this.open, "");
    }

    /** An earlier version, as its button does it (StudioScratchpad). */
    async putBack(which: number) {
      this.look();
      const { open: id, pad } = this;
      // One at a time: put back twice, words would be there twice.
      if (!id || putBack.has(id) || !desk.versions.has(id)) return;
      const brought = new Set<string>();
      putBack.set(id, { by: this.name, words: new Set(), brought });
      const [versions] = await Promise.allSettled([
        pad.getState().versions(id),
      ]);
      if (versions.status === "rejected" || !versions.value.length)
        return void putBack.delete(id);
      const { text } = versions.value[which % versions.value.length]!;
      await pad.getState().beginStep(id);
      // The page is gone, or it shows another note by now.
      if (pad !== this.pad) return;
      this.look();
      if (this.open !== id) return void putBack.delete(id);
      const [before, after] = [this.value, text].map(
        (all) => new Set(all.match(/\S+/g)),
      ) as [Set<string>, Set<string>];
      const isSafe = !this.state.error;
      const words = [...before].filter(
        (word) => !after.has(word) && fates.get(word) === "there",
      );
      for (const word of words) fates.set(word, "gone");
      for (const word of after) {
        if (before.has(word) || fates.get(word) !== "gone") continue;
        this.wrote(word);
        brought.add(word);
        // The other window may take it out in this moment, and does not know
        // that it is put back. Then it stays out.
        if (windows.some((one) => one !== this && one.sendsWithout(id, word)))
          fates.set(word, "either");
      }
      if (isSafe)
        putBack.set(id, { by: this.name, words: new Set(words), brought });
      this.word = "";
      this.value = text;
      this.cursor = 0;
      this.state.write(id, text);
    }

    moveTo(place: number) {
      this.look();
      const ends = [...this.value.matchAll(/\s|$/g)].map(({ index }) => index);
      this.cursor = ends[place % ends.length] ?? 0;
      this.word = "";
    }

    /** The page is gone without a word, and another one takes its place. */
    crash() {
      for (const { id, text } of [
        ...this.state.notes,
        ...this.removed.values(),
      ]) {
        const safe = desk.text(id) ?? desk.trash.get(id)?.note.text ?? "";
        const missing = (text.match(/\S+/g) ?? []).filter(
          (word) =>
            fates.get(word) === "there" && !safe.split(/\s+/).includes(word),
        );
        const extra = (safe.match(/\S+/g) ?? []).filter(
          // Not one that somebody took out in the other window.
          (word) => fates.get(word) === "gone" && !text.includes(word),
        );
        if (!missing.length && !extra.length) continue;
        // Everything was on its way: only what waits for an answer can go.
        const waits =
          this.calls.some((call) => call.id === id) ||
          this.news.length > 0 ||
          Boolean(this.state.error) ||
          !this.ready;
        assert.ok(waits || !missing.length, `${missing.join()} was not sent`);
        for (const word of [...missing, ...extra]) fates.set(word, "either");
      }
      // A word that was taken out again is still in what was sent before.
      for (const { text = "" } of this.calls)
        for (const word of text.split(/\s+/))
          if (fates.get(word) === "gone") fates.set(word, "either");
      for (const [id, { by }] of putBack)
        if (by === this.name) putBack.delete(id);
      for (const [word, by] of keeping)
        if (by === this.name) keeping.delete(word);
      this.news = [];
      this.removed.clear();
      this.told = -1;
      this.pad = this.make();
      this.open = undefined;
      this.word = "";
      this.ready = false;
      void this.state.load().then(() => (this.ready = true));
    }

    answer() {
      this.calls
        .splice(happens(0.7) ? 0 : under(this.calls.length), 1)[0]
        ?.run();
    }
    hear() {
      // Two threads can overtake each other.
      const at = happens(0.1) && this.news.length > 1 ? 1 : 0;
      const [news] = this.news.splice(at, 1);
      if (news) this.state.hear(news);
      this.look();
    }
  }

  const windows = [new Window("page"), new Window("small")] as const;

  /** A note comes out of the trash with all that it had. */
  const comesBack = (id: string | undefined) => {
    const { note } = desk.trash.get(id ?? "") ?? desk.notes.get(id ?? "") ?? {};
    for (const word of note?.text.split(/\s+/) ?? [])
      if (fates.get(word) === "gone") fates.set(word, "either");
  };

  const everything = () => {
    // Nothing that was written before is anywhere afterwards.
    for (const word of fates.keys())
      if (!keeping.has(word)) fates.set(word, "erased");
    for (const { told, state, removed } of windows)
      // A page that is not there yet cannot know it, nor can what it deletes.
      if (told < 0)
        for (const { text } of [...state.notes, ...removed.values()])
          for (const word of text.split(/\s+/))
            if (fates.has(word)) fates.set(word, "either");
    for (const window of windows) window.word = "";
    putBack.clear();
    desk.empty();
  };

  const steps: [number, string, (window: Window) => unknown][] = [
    [46, "type", (window) => window.type()],
    [4, "dictate", (window) => window.dictate()],
    [4, "delete word", (window) => window.deleteWord()],
    [1, "empty", (window) => window.empty()],
    [3, "put back", (window) => void window.putBack(under(5))],
    [5, "move", (window) => window.moveTo(under(50))],
    [3, "new note", ({ state }) => state.add()],
    [
      5,
      "open",
      ({ state }) => {
        const note = state.notes[under(state.notes.length || 1)];
        if (note) state.select(note.id);
      },
    ],
    [
      2,
      "delete",
      ({ state, note, removed }) => {
        if (!note) return;
        removed.set(note.id, note);
        void state.remove(note.id);
      },
    ],
    [
      2,
      "undo",
      ({ state }) => {
        comesBack(state.deleted?.id);
        state.undoRemove();
      },
    ],
    [
      1,
      "assistant",
      ({ name, state }) => {
        const word = newWord();
        fates.set(word, "either");
        keeping.set(word, name);
        const done = (fate: Fate) => {
          keeping.delete(word);
          fates.set(word, fate);
        };
        // A page that is gone meanwhile gets no answer (see `crash`).
        void state.keep(word).then(
          () => done("there"),
          () => done("erased"),
        );
      },
    ],
    [
      1,
      "tag",
      ({ state }) => state.open && void state.tag(state.open, [`t${under(3)}`]),
    ],
    [
      1,
      "restore",
      () => {
        const id = [...desk.trash.keys()][under(desk.trash.size || 1)];
        comesBack(id);
        if (id) desk.restore(id);
      },
    ],
    [1, "crash", (window) => window.crash()],
    [
      0.5,
      "end Sonolect",
      () => {
        for (const window of windows) {
          window.crash();
          // What was on its way ends with it. The new page asks for the list.
          window.calls.splice(0, window.calls.length - 1);
        }
        desk.restart();
      },
    ],
    [0.3, "delete all", everything],
    [1, "list", ({ state }) => void state.load()],
    [30, "answer", (window) => window.answer()],
    [30, "hear", (window) => window.hear()],
  ];
  const total = steps.reduce((sum, [weight]) => sum + weight, 0);

  /** Everything is answered and heard, as when nobody does anything. */
  const rest = async () => {
    for (let round = 0; round < 400; round += 1) {
      await settled();
      if (!windows.some(({ calls, news }) => calls.length || news.length)) {
        if (!windows.some(({ state }) => state.error)) {
          for (const { removed } of windows) removed.clear();
          return;
        }
        // Somebody who sees that something went wrong opens the page again.
        for (const { state } of windows) if (state.error) void state.load();
        await settled();
      }
      for (const window of windows) {
        while (window.calls.length) window.answer();
        while (window.news.length) window.hear();
      }
    }
    const left = windows.map(({ name, calls, news, state }) => ({
      name,
      calls: calls.map(({ id }) => id),
      news: news.length,
      error: state.error,
      notes: state.notes.map(({ id, text }) => `${id}: ${text}`),
    }));
    assert.fail(`It never comes to rest: ${JSON.stringify(left, null, 1)}`);
  };

  const check = () => {
    for (const [id, { words }] of putBack) {
      const kept = [
        ...(desk.versions.get(id) ?? []).map(({ text }) => text),
        desk.text(id) ?? desk.trash.get(id)?.note.text ?? "",
      ].flatMap((text) => text.split(/\s+/));
      for (const word of words)
        assert.ok(kept.includes(word), `${word} cannot be put back`);
    }
    putBack.clear();
    const notes = [...desk.notes.values()].filter(({ note }) =>
      note.text.trim(),
    );
    const wanted = notes.map(({ note }) => `${note.id}: ${note.text}`).sort();
    for (const { name, state } of windows)
      assert.deepEqual(
        state.notes
          .filter(({ text }) => text.trim())
          .map(({ id, text }) => `${id}: ${text}`)
          .sort(),
        wanted,
        `${name} shows something else`,
      );
    const living = new Set(notes.flatMap(({ note }) => note.text.split(/\s+/)));
    const all = [...desk.notes.values(), ...desk.trash.values()]
      .flatMap(({ note }) => note.text.split(/\s+/))
      .filter(Boolean);
    const counts = new Map<string, number>();
    for (const word of all) counts.set(word, (counts.get(word) ?? 0) + 1);
    for (const [word, fate] of fates) {
      const count = counts.get(word) ?? 0;
      if (fate === "there")
        assert.equal(count, 1, `${word} is there ${count}x`);
      if (fate === "erased" || (fate === "gone" && living.has(word)))
        assert.equal(count, 0, `${word} came back`);
      assert.ok(count <= 1, `${word} is there ${count}x`);
    }
  };

  /** What there is, for whoever looks at one user. */
  const show = (what: string) => {
    const notes = (list: Iterable<{ rev: number; note: Note }>) =>
      [...list].map(({ rev, note }) => `${note.id}@${rev}: ${note.text}`);
    const pages = windows.map(
      ({ name, state, open, value, cursor, calls }) => ({
        [name]: state.notes.map(({ id, text }) => `${id}: ${text}`),
        open: `${open}: ${value.slice(0, cursor)}|${value.slice(cursor)}`,
        waits: calls.map(({ id }) => id),
      }),
    );
    console.log(
      what,
      JSON.stringify([
        ...pages,
        { desk: notes(desk.notes.values()), trash: notes(desk.trash.values()) },
      ]),
    );
  };

  try {
    for (const window of windows)
      void window.state.load().then(() => (window.ready = true));
    await rest();
    for (let step = 0; step < STEPS; step += 1) {
      const window = windows[under(2)]!;
      let at = under(total * 10) / 10;
      const [, name, run] = steps.find(([weight]) => (at -= weight) < 0)!;
      log.push(`${window.name} ${name}`);
      run(window);
      window.look();
      if (ONLY) show(log.at(-1)!);
      // As in a browser: what a key does is done before the next thing.
      await settled();
      if (happens(0.04)) {
        log.push("rest");
        await rest();
        check();
      }
    }
    await rest();
    check();
  } catch (error) {
    const last = log.slice(-60).join("\n");
    const what = error instanceof Error ? (error.stack ?? error.message) : "";
    throw new Error(
      `User ${seed}, after ${log.length} steps:\n${last}\n${what}`,
      { cause: error },
    );
  }
}

test("two windows never lose a word, and show the same", async () => {
  if (ONLY) return live(Number(ONLY));
  for (let user = 0; user < USERS; user += 1) await live(user);
});

/**
 * Somebody writes above a line, somebody else below it, at the same time. So
 * it is known to the last sign what the note has to be: with blank lines,
 * blanks at the ends, and words that are there many times.
 */
async function beside(seed: number) {
  const { under, happens } = chances(seed);
  const pick = <T>(all: readonly T[]) => all[under(all.length)]!;
  const LINE = "\n~~~\n";
  const PIECES = [
    ..."abc",
    ..."  \n\n\n\t",
    ...["tea", "tea", "milk ", "- [ ] ", "\n1. ", "\n\n", "é", "🌊", "\r\n"],
  ];
  const first = { id: "a", createdAtMs: 1, updatedAtMs: 1 };
  const desk = new NotesDesk([{ ...first, text: `tea\nmilk${LINE}tea` }]);
  let clock = 1_000;

  class Writer {
    value = "";
    cursor = 0;
    /** What only this one writes, and the place of the cursor in it. */
    at: number;
    calls: (() => void)[] = [];
    news: NoteNews[] = [];
    pad = this.make();

    constructor(
      readonly name: string,
      readonly isAbove: boolean,
      public own: string,
    ) {
      this.at = own.length;
      desk.join(name, (news) => void this.news.push(news));
    }

    private make() {
      const call = ((command: string, args?: Record<string, unknown>) =>
        new Promise((resolve, reject) =>
          this.calls.push(() => {
            if (happens(0.03)) reject(new Error("Not now."));
            else resolve(structuredClone(desk.answer(command, args)) as never);
          }),
        )) as NativeCall;
      return createScratchpad(call, { now: () => (clock += 1) });
    }

    get state() {
      return this.pad.getState();
    }
    get isStill() {
      return !this.calls.length && !this.news.length && !this.state.error;
    }

    begin() {
      this.calls = [];
      this.news = [];
      this.pad = this.make();
      this.value = "";
      void this.state.load();
    }

    /** What the text area does when the text is another one. */
    look() {
      const text = this.state.notes[0]?.text;
      if (text === undefined || text === this.value) return;
      const start = this.isAbove ? 0 : text.indexOf(LINE) + LINE.length;
      this.cursor = this.value
        ? moveCursor(this.value, text, this.cursor)
        : start + this.at;
      this.value = text;
      const [above = "", below = ""] = text.split(LINE);
      assert.equal(this.isAbove ? above : below, this.own, this.name);
      assert.equal(this.cursor - start, this.at, `${this.name}: the cursor`);
    }

    edit(from: number, to: number, given: string) {
      // The field does that with a text from another app.
      const put = asInField(given);
      this.look();
      if (!this.value) return;
      const start = this.cursor - this.at;
      const change = (text: string, by: number) =>
        text.slice(0, from + by) + put + text.slice(to + by);
      this.own = change(this.own, 0);
      this.value = change(this.value, start);
      this.at = from + put.length;
      this.cursor = start + this.at;
      this.state.write("a", this.value);
    }

    act() {
      const { own, at } = this;
      const what = under(20);
      if (what < 14) this.edit(at, at, pick(PIECES));
      else if (what < 16) {
        this.look();
        const to = under(own.length + 1);
        this.cursor += to - at;
        this.at = to;
      } else if (what < 19) this.edit(Math.max(0, at - 1 - under(4)), at, "");
      else {
        const [from, to] = [under(own.length + 1), under(own.length + 1)];
        this.edit(Math.min(from, to), Math.max(from, to), pick(PIECES));
      }
    }
  }

  const writers = [
    new Writer("page", true, "tea\nmilk"),
    new Writer("small", false, "tea"),
  ] as const;
  const listen = (writer: Writer) => {
    writer.calls.shift()?.();
    const news = writer.news.shift();
    if (news) writer.state.hear(news);
  };
  const rest = async () => {
    for (let round = 0; round < 400; round += 1) {
      await settled();
      if (writers.every(({ isStill }) => isStill)) break;
      for (const writer of writers) {
        if (writer.state.error && !writer.calls.length)
          void writer.state.load();
        listen(writer);
      }
    }
    const all = writers.map(({ own }) => own).join(LINE);
    for (const writer of writers) {
      writer.look();
      assert.equal(writer.value, all, writer.name);
    }
    assert.equal(desk.text("a"), all);
  };

  for (const writer of writers) void writer.state.load();
  await rest();
  for (let step = 0; step < STEPS; step += 1) {
    const writer = pick(writers);
    if (happens(0.5)) writer.act();
    else listen(writer);
    writer.look();
    await settled();
    if (!happens(0.03)) continue;
    await rest();
    // And the same is there the next time.
    if (happens(0.3)) {
      desk.restart();
      for (const one of writers) one.begin();
      await rest();
    }
  }
  await rest();
}

test("two who write in one note leave exactly what they wrote", async () => {
  for (let user = 0; user < USERS; user += 1)
    if (!ONLY || Number(ONLY) === user)
      await beside(user).catch((cause: unknown) => {
        const what = cause instanceof Error ? cause.message : String(cause);
        throw new Error(`User ${user}: ${what}`, { cause });
      });
});
