import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import type { SavedCapture } from "./captureStorage";
import type { SavedSummary } from "./savedSummary";
import type { CaptureVersion } from "./store/appStore";

/**
 * A user who does anything in any order: opens, types, records, translates,
 * undoes, saves, deletes and sums up, while saves are slow and sync writes.
 * Behind the real store is a small library, which knows what must not happen:
 * a text is there once, none is written over another, and a summary is
 * neither lost nor with another text. A fault is shown with all its steps.
 * `RANDOM_USERS=5000` tries more of them than the ones here.
 */
const USERS = Number(process.env.RANDOM_USERS ?? 600);
const STEPS = 30;

type Entry = {
  id: string;
  text: string;
  segments: NonNullable<SavedCapture["segments"]>;
  hlc: CaptureVersion;
  summary?: SavedSummary | undefined;
  /** Who wrote it last: the text with this number, or sync. */
  by: number | "sync" | "recorded";
};
type Args = Record<string, unknown>;

const NOT_THERE = "This recording is no longer in your library.";
let steps: string[] = [];
let faults: string[] = [];
let seed = 1;
let serial = 0;
let library = new Map<string, Entry>();
let trash = new Map<string, Entry>();
/** The texts that the library has, and as which entries. */
let entriesOf = new Map<number, Set<string>>();
/** The text that each summary was made of, and the recording that it was. */
let madeOf = new Map<string, { text: number; id: string | undefined }>();
/** Those that nobody removed or made anew. */
let alive = new Set<string>();
/** Which text is saved now: nothing else asks the library to add or change. */
let saving: number | undefined;
/** Opened when the list was out of date: they are from before a save. */
let openedLate = new Set<number>();

const fault = (what: string) => {
  faults.push(what);
  steps.push(`!! ${what}`);
};
const chance = () => {
  seed = (seed * 1_103_515_245 + 12_345) & 0x7fffffff;
  return ((seed >>> 8) % 100_000) / 100_000;
};
const pick = <T>(list: readonly T[]): T | undefined =>
  list[Math.floor(chance() * list.length)];
const version = (d = "desk"): CaptureVersion => ({
  t: 1_700_000_000_000 + (serial += 1),
  c: 0,
  d,
});
const lineOf = (summary: SavedSummary | null | undefined) =>
  summary?.parts[0]!.lines[0];
const sameVersion = (one: unknown, other: unknown) =>
  JSON.stringify(one) === JSON.stringify(other);

/** The last word of an entry that a text does not have. */
const missing = (entry: Entry, text: string, words: RegExp) =>
  entry.text
    .match(words)
    ?.filter((word) => !text.includes(word))
    .at(-1);

/** The part of the native side that keeps the library. */
const commands: Record<string, (args: Args) => unknown> = {
  list_local_captures: () =>
    [...library.values()].map(({ id, text, segments, hlc, summary }) => ({
      id,
      createdAtMs: 1,
      durationMs: 1000,
      transcript: text,
      segments: structuredClone(segments),
      language: "en",
      error: null,
      hlc,
      ...(summary ? { extra: { summary: structuredClone(summary) } } : {}),
    })),
  save_summary: ({ id, summary }) => {
    const entry = library.get(String(id));
    const made = summary as SavedSummary | null;
    const line = lineOf(made);
    const origin = line && madeOf.get(line);
    if (
      origin &&
      origin.id !== id &&
      !entriesOf.get(origin.text)?.has(String(id))
    )
      fault(`${line} of text ${origin.text} goes to ${String(id)}`);
    if (!entry) throw NOT_THERE;
    if (made && entry.summary && entry.summary.madeAtMs > made.madeAtMs)
      fault(`${line} replaces ${lineOf(entry.summary)}, which is newer`);
    entry.summary = made ? structuredClone(made) : undefined;
    return null;
  },
  update_local_capture: ({ id, transcript, segments, base }) => {
    const entry = library.get(String(id));
    if (!entry) throw NOT_THERE;
    const text = String(transcript);
    const opened = base as { hlc: CaptureVersion | null } | undefined;
    const isCopied = opened && !sameVersion(opened.hlc, entry.hlc);
    if (isCopied) {
      const copy = `copy${(serial += 1)}-1`;
      library.set(copy, { ...structuredClone(entry), id: copy });
      // With the summary that it had.
      const origin = madeOf.get(lineOf(entry.summary) ?? "");
      if (origin) entriesOf.get(origin.text)?.add(copy);
      const isLate = [saving, entry.by].some((by) =>
        openedLate.has(Number(by)),
      );
      if (!isLate && !missing(entry, text, /sync\d+/g))
        fault(`a copy is kept of ${entry.id}, which nobody else wrote`);
    } else if (opened && entry.by !== saving) {
      // What sync wrote, or the user before this text was opened.
      const word =
        entry.by === "sync"
          ? missing(entry, text, /sync\d+/g)
          : openedLate.has(saving!) && missing(entry, text, /word\d+/g);
      if (word) fault(`${word} is written over in ${entry.id}, without a copy`);
    }
    Object.assign(entry, {
      text,
      segments: structuredClone(segments),
      hlc: version(),
      by: saving,
    });
    return { hlc: entry.hlc, ...(isCopied ? { conflictCopy: "a copy" } : {}) };
  },
  add_local_transcripts: ({ transcripts }) => {
    const [{ transcript, segments }] = transcripts as [
      { transcript: string; segments: Entry["segments"] },
    ];
    const id = `own${(serial += 1)}-1`;
    library.set(id, {
      id,
      text: transcript,
      segments: structuredClone(segments),
      hlc: version(),
      by: saving!,
    });
    return [id];
  },
  read_sync_note: ({ id }) => {
    const entry = library.get(String(id));
    return entry ? { hlc: entry.hlc } : null;
  },
};

/** What the native side was asked and has not answered yet. */
let asked: (() => void)[] = [];
let isSlow = false;
const turn = () => new Promise<void>((resolve) => setImmediate(resolve));
function answer(all: boolean): void {
  for (let next = asked.shift(); next; next = all ? asked.shift() : undefined)
    next();
}
const SLOW = Object.keys(commands).filter((name) => name !== "read_sync_note");
const invoke = async (name: string, args: Args = {}): Promise<unknown> => {
  const command = commands[name];
  if (!command) return undefined;
  if (!SLOW.includes(name)) return command(args);
  return new Promise((resolve, reject) => {
    // A list can be read long before it arrives.
    const early =
      name === "list_local_captures" && chance() < 0.5
        ? command(args)
        : undefined;
    asked.push(() => {
      try {
        resolve(early ?? command(args));
      } catch (error) {
        reject(error);
      }
    });
    if (!isSlow) setImmediate(() => answer(true));
  });
};
Object.assign(globalThis, {
  window: { __TAURI_INTERNALS__: { invoke } },
});

const { completeCapture, newestText, useDesktopStore } =
  await import("./store/appStore");
const { homeOf, saveOpenText } = await import("./studioSave");
const { saveTranslation } = await import("./saveTranslation");
const { getT } = await import("./i18n");
const { nativeProviderCall } = await import("./providerSettings");
const { onLibraryChange, reloadLibrary } = await import("./libraryWork");
const { segmentsToText } = await import("./segmentEditor");
const { savedSummary, ticked } = await import("./savedSummary");
const {
  changeSummary,
  heldAt,
  leaveSummaries,
  libraryIsListed,
  placeOf,
  sendWaiting,
  studioText,
  textIsSaved,
  useSummaryDesk,
} = await import("./summaryDesk");
const store = () => useDesktopStore.getState();
type Store = ReturnType<typeof store>;

/** The page: what it lists, and which summary it shows. */
let listed: SavedCapture[] = [];
let hidden = new Set<string>();
let captures: SavedCapture[] = [];
let load = 0;
let shownPlace = "";
let shownNumber = -1;
const homeNow = (state: Store = store()) =>
  state.translated ? state.translated.savedAs : homeOf(state);
const placeNow = () =>
  placeOf(useSummaryDesk.getState(), studioText(store().textNumber), homeNow());
function draw(): void {
  if (store().transcriptNumber !== shownNumber) {
    leaveSummaries();
    shownNumber = store().transcriptNumber;
    shownPlace = "";
  }
  if (placeNow() === shownPlace) return;
  shownPlace = placeNow();
  sendWaiting(shownPlace);
}
function list(): void {
  captures = listed.filter(({ id }) => !hidden.has(id));
  libraryIsListed(captures);
  draw();
}
const summaryShown = () => {
  const { here } = heldAt(useSummaryDesk.getState(), placeNow());
  return here === undefined
    ? savedSummary(captures.find(({ id }) => id === homeNow()))
    : (here ?? undefined);
};

/** As the page saves (`saveToLibrary` in StudioWorkbench.tsx). */
async function save(): Promise<void> {
  const state = store();
  const { translated } = state;
  const id = homeOf(state);
  const newest = newestText();
  hidden.delete(homeNow(state) ?? "");
  list();
  const call = (async (name: string, args: Args) => {
    const [one] = (args.transcripts ?? []) as { title: string }[];
    // Beside a translation, its original comes first, without a title.
    const text =
      translated && one?.title === ""
        ? translated.original!.textNumber!
        : state.textNumber;
    const entries = entriesOf.get(text) ?? new Set<string>();
    entriesOf.set(text, entries);
    const old = library.get(String(args.id));
    if (
      old?.id.startsWith("own") &&
      typeof old.by === "number" &&
      !entries.has(old.id) &&
      id !== undefined &&
      state.openedVersion?.own
    )
      fault(`text ${text} is written over text ${old.by} in ${old.id}`);
    const before = [...entries].filter(
      (entry) =>
        entry.startsWith("own") && library.has(entry) && !hidden.has(entry),
    );
    if (name === "add_local_transcripts" && before.length)
      fault(`text ${text} is added again, it is ${before.join()} already`);
    saving = text;
    const answered = await nativeProviderCall<unknown>(name, args);
    if (name === "update_local_capture") entries.add(String(args.id));
    if (name === "add_local_transcripts")
      entries.add((answered as string[])[0]!);
    return answered;
  }) as typeof nativeProviderCall;
  if (translated)
    await saveTranslation(state, translated, undefined, getT(), call);
  else {
    const saved = await saveOpenText(call, state);
    const from = { ...state, newest };
    state.setOpenedVersion(saved.id, saved.hlc, saved.own, from);
    const text = studioText(state.textNumber);
    textIsSaved(text, id, saved.id, state.transcript);
  }
  draw();
  await reloadLibrary();
}

let running: Promise<void> | undefined;
let cut = "";
const word = (name: string) => `${name}${(serial += 1)}`;
const forget = (summary: SavedSummary | undefined) =>
  alive.delete(lineOf(summary) ?? "");

/** What the user does. Each answers what it did, or nothing. */
const deeds: Record<string, () => string | undefined> = {
  open: () => {
    const capture = pick(captures);
    if (!capture) return;
    store().openCapture(structuredClone(capture));
    const isOld = !sameVersion(capture.hlc, library.get(capture.id)?.hlc);
    if (isOld || running) openedLate.add(store().textNumber);
    // Opened as an entry of the library, it is written over on purpose.
    const entries = entriesOf.get(store().textNumber) ?? new Set();
    entriesOf.set(store().textNumber, entries.add(capture.id));
    return capture.id;
  },
  type: () => {
    const { transcript, setTranscript } = store();
    const next = word("word");
    setTranscript(transcript.trim() ? `${transcript} ${next}` : next);
    return next;
  },
  record: () => {
    const id = `${word("rec")}-1`;
    const text = `said in ${id}`;
    library.set(id, {
      id,
      text,
      segments: [{ startMs: 0, endMs: 1000, text, speaker: null }],
      hlc: version(),
      by: "recorded",
    });
    void completeCapture(
      { status: "completed", captureId: id, transcript: text, message: "" },
      { durationMs: 1000, mimeType: "audio/wav", sizeBytes: 1 },
      "",
    );
    void reloadLibrary();
    return id;
  },
  takeOut: () => {
    const { transcriptSegments, setTranscript } = store();
    const parts = new Set(transcriptSegments.map(({ captureId }) => captureId));
    if (parts.size < 2) return;
    const part = pick([...parts]);
    setTranscript(
      segmentsToText(
        transcriptSegments.filter(({ captureId }) => captureId !== part),
      ),
    );
    return part ?? "what was typed";
  },
  cut: () => {
    if (!store().transcript.trim()) return;
    cut = store().transcript;
    store().setTranscript("");
    return "all";
  },
  putBack: () => {
    if (store().transcript.trim() || !cut) return;
    store().setTranscript(cut);
    return "what was cut";
  },
  begin: () => {
    store().clearActiveSession();
    return "anew";
  },
  undo: () => {
    const times = 1 + Math.floor(chance() * 3);
    for (let at = 0; at < times; at += 1) store().undoTranscriptEdit();
    return `${times} times`;
  },
  redo: () => {
    store().redoTranscriptEdit();
    return "once";
  },
  translate: () => {
    const { transcriptSegments, setTranslation } = store();
    if (!transcriptSegments.length) return;
    const texts = transcriptSegments.map(({ text }) => `${word("tr")} ${text}`);
    setTranslation(transcriptSegments, texts, "fr");
    return "into French";
  },
  backToOriginal: () => {
    if (!store().translated?.original) return;
    store().backToOriginal();
    return "of the translation";
  },
  save: () => {
    // The button waits for the save before.
    if (running || !store().transcript.trim()) return;
    const { textNumber, transcript } = store();
    running = save().finally(() => (running = undefined));
    return `text ${textNumber} "${transcript}" at ${homeNow() ?? "no place"}`;
  },
  sumUp: () => {
    if (!store().transcript.trim()) return;
    const line = word("sum");
    const id = homeNow();
    forget(summaryShown());
    forget(library.get(id ?? "")?.summary);
    madeOf.set(line, { text: store().textNumber, id });
    alive.add(line);
    const made: SavedSummary = {
      template: "meeting",
      language: "",
      model: "llama3.2",
      madeAtMs: serial,
      of: "1",
      parts: [{ key: "summary", lines: [line] }],
      done: [],
    };
    changeSummary(placeNow(), made, true);
    return `${line} of text ${store().textNumber} at ${placeNow()}`;
  },
  tick: () => {
    const summary = summaryShown();
    if (!summary) return;
    changeSummary(placeNow(), ticked(summary, "x"));
    return lineOf(summary);
  },
  remove: () => {
    const summary = summaryShown();
    if (!summary) return;
    forget(summary);
    changeSummary(placeNow(), null);
    return lineOf(summary);
  },
  delete: () => {
    const capture = pick(captures);
    if (!capture || running) return;
    hidden.add(capture.id);
    list();
    return `${capture.id}, for now`;
  },
  undoDeletion: () => {
    if (!hidden.size) return;
    hidden = new Set();
    list();
    return "of all";
  },
  deleteForGood: () => {
    if (!hidden.size || running) return;
    const ids = [...hidden];
    for (const id of ids) {
      const entry = library.get(id);
      if (entry) trash.set(id, entry);
      library.delete(id);
    }
    void reloadLibrary().then(() => {
      ids.forEach((id) => hidden.delete(id));
      list();
    });
    return ids.join();
  },
  restore: () => {
    const id = pick([...trash.keys()]);
    if (!id) return;
    library.set(id, trash.get(id)!);
    trash.delete(id);
    void reloadLibrary();
    return id;
  },
  sync: () => {
    const entry = pick([...library.values()]);
    if (!entry) return;
    const text = `${entry.text} ${word("sync")}`;
    Object.assign(entry, {
      text,
      segments: [{ startMs: 0, endMs: 1000, text, speaker: null }],
      hlc: version("phone"),
      by: "sync",
    });
    void reloadLibrary();
    return entry.id;
  },
};
const OFTEN: Record<string, number> = {
  type: 8,
  save: 8,
  undo: 8,
  open: 5,
  redo: 5,
  sumUp: 5,
  record: 4,
  takeOut: 3,
  translate: 3,
  putBack: 3,
  backToOriginal: 2,
  sync: 2,
};
const DEEDS = Object.keys(deeds).flatMap((name) =>
  Array<string>(OFTEN[name] ?? 1).fill(name),
);

/** Everything is answered, and nothing waits any more. */
async function settle(): Promise<void> {
  isSlow = false;
  for (
    let quiet = 0;
    quiet < 4;
    quiet = asked.length || running ? 0 : quiet + 1
  ) {
    answer(true);
    await turn();
  }
  draw();
}

function checkSummaries(): void {
  const { held } = useSummaryDesk.getState();
  const there = new Set([
    ...Object.values(held).map(({ here }) => lineOf(here)),
    ...[...library.values(), ...trash.values()].map((one) =>
      lineOf(one.summary),
    ),
  ]);
  for (const line of alive) if (!there.has(line)) fault(`${line} is lost`);
}

async function user(number: number): Promise<void> {
  [steps, faults, asked] = [[], [], []];
  [library, trash] = [new Map(), new Map()];
  [entriesOf, madeOf, alive] = [new Map(), new Map(), new Set()];
  openedLate = new Set();
  [seed, serial, cut, hidden] = [number * 7919, 0, "", new Set()];
  for (const id of ["a-1", "b-1"])
    library.set(id, {
      id,
      text: `said in ${id}`,
      segments: [
        { startMs: 0, endMs: 1000, text: `said in ${id}`, speaker: null },
      ],
      hlc: version(),
      by: "recorded",
    });
  // Nothing leads back to the user before.
  store().clearActiveSession();
  for (let step = 0; step < 101; step += 1) store().setTranscript(`${step}`);
  store().clearActiveSession();
  libraryIsListed([]);
  useSummaryDesk.setState({ held: {}, given: new Set(), gone: new Set() });
  void reloadLibrary();
  await settle();
  for (let step = 0; step < STEPS && !faults.length; step += 1) {
    isSlow = chance() < 0.4;
    const wait = isSlow;
    const name = pick(DEEDS)!;
    const did = deeds[name]!();
    if (did) steps.push(`${name}: ${did}${wait ? " (slow)" : ""}`);
    draw();
    if (!wait) {
      await settle();
      checkSummaries();
      continue;
    }
    await turn();
    if (chance() < 0.4) {
      answer(false);
      await turn();
      await turn();
      draw();
    }
  }
  await settle();
  checkSummaries();
}

describe("a random user", () => {
  it("loses no text and no summary, and has each of them once", async () => {
    onLibraryChange(async () => {
      const mine = (load += 1);
      const found = await nativeProviderCall<SavedCapture[]>(
        "list_local_captures",
      );
      // The newest load wins, as in `useSavedCaptures`.
      if (mine !== load) return;
      listed = found;
      list();
    });
    const found = new Map<string, { steps: string[]; times: number }>();
    for (let number = 1; number <= USERS; number += 1) {
      await user(number);
      if (!faults.length) continue;
      const kind = faults[0]!.replace(/\d+/g, "");
      const known = found.get(kind);
      found.set(kind, {
        times: (known?.times ?? 0) + 1,
        steps:
          known && known.steps.length <= steps.length
            ? known.steps
            : [`user ${number}`, ...steps],
      });
    }
    assert.equal(
      [...found.values()]
        .map(({ steps, times }) => `${times} times\n${steps.join("\n")}`)
        .join("\n\n"),
      "",
    );
  });
});
