import { strict as assert } from "node:assert";
import { after, before, beforeEach, describe, it } from "node:test";
import type { SavedCapture } from "./captureStorage";
import { changeDictationSettings } from "./dictationSettings";
import { onLibraryChange } from "./libraryWork";
import { textMark, ticked, type SavedSummary } from "./savedSummary";
import {
  changeSummary,
  holdFor,
  isInLibrary,
  leaveSummaries,
  libraryIsListed,
  placeOf,
  sendWaiting,
  stopSummary,
  studioText,
  sumUp,
  textIsSaved,
  useSummaryDesk,
} from "./summaryDesk";

/** What the native side is asked to keep: the recording, and the summary. */
const saved: [string, SavedSummary | null][] = [];
/** Why the next saves fail. */
const problems: string[] = [];
/** The text model answers when the test lets it. */
const asked: { job: string; answer: (text: string) => void }[] = [];
const cancelled: unknown[] = [];

const tauri = {
  async invoke(command: string, args: Record<string, unknown> = {}) {
    if (command === "save_summary") {
      const problem = problems.shift();
      if (problem) throw problem;
      const kept = args.summary as SavedSummary | null;
      saved.push([String(args.id), kept]);
      entries = entries.map((entry) =>
        entry.id === args.id ? recording(entry.id, kept ?? undefined) : entry,
      );
      return null;
    }
    if (command === "text_engine_cancel") cancelled.push(args.job);
    if (command === "text_engine_run")
      return new Promise((resolve) =>
        asked.push({
          job: String(args.job),
          answer: (text) => resolve({ text, complete: true, ms: 1 }),
        }),
      );
    return undefined;
  },
};

const GONE = "This recording is no longer in your library.";
const TEXT =
  "Let us start with the budget. The printer costs more than we planned, and Grace will ask for a second offer until Friday. The workshop moves to March, and Ada books the room for it.";
const summary = (line: string): SavedSummary => ({
  template: "meeting",
  language: "",
  model: "llama3.2",
  madeAtMs: 1,
  of: textMark(TEXT),
  parts: [{ key: "summary", lines: [line] }],
  done: [],
});
const settle = async () => {
  for (let turn = 0; turn < 20; turn += 1)
    await new Promise((resolve) => setImmediate(resolve));
};
const until = async (is: () => boolean) => {
  for (let turn = 0; !is(); turn += 1) {
    assert.ok(turn < 200, "it never happened");
    await new Promise((resolve) => setImmediate(resolve));
  }
};
const held = (text: string) => useSummaryDesk.getState().held[text] ?? {};
const lines = () => saved.map(([id, made]) => [id, made?.parts[0]!.lines[0]]);
const start = (text: string) =>
  sumUp(text, {
    title: undefined,
    transcript: TEXT,
    said: TEXT,
    template: "meeting",
    language: "",
  });

/** Two texts of the Studio, and recordings as the library lists them. */
const [A, B] = [studioText(1), studioText(2)];
let entries: SavedCapture[] = [];
/** Whether the list can be read. */
let isReadable = true;
/** What the page got last. */
let listed: SavedCapture[] = [];
const list = (captures: SavedCapture[]) => {
  entries = listed = captures;
  libraryIsListed(captures);
};
const recording = (id: string, kept?: SavedSummary): SavedCapture => ({
  id,
  createdAtMs: 1,
  durationMs: 1000,
  transcript: TEXT,
  language: "en",
  error: null,
  ...(kept ? { extra: { summary: kept } } : {}),
});
/** Where the page of a text that is this recording finds its summary. */
const place = (text: string, id?: string) =>
  placeOf(useSummaryDesk.getState(), text, id);

describe("the summaries of the open texts", () => {
  before(() => {
    Object.assign(globalThis, { window: { __TAURI_INTERNALS__: tauri } });
    changeDictationSettings({ textModel: "llama3.2" });
  });
  after(() => {
    delete (globalThis as { window?: unknown }).window;
  });
  beforeEach(() => {
    for (const list of [saved, problems, asked, cancelled]) list.length = 0;
    isReadable = true;
    onLibraryChange(async () => {
      if (isReadable) libraryIsListed(entries);
    });
    list([]);
    useSummaryDesk.setState({ held: {}, given: new Set(), gone: new Set() });
    list([recording("1-1"), recording("3-1")]);
  });

  it("go to their own recording, whatever is open", async () => {
    const made = start(place(A, "1-1"));
    await until(() => asked.length === 1);
    asked[0]!.answer("# Summary\nThe printer costs more.");
    await made;
    await settle();
    assert.deepEqual(lines(), [["1-1", "The printer costs more."]]);
    assert.equal(held("1-1").here, undefined, "the library has it");
  });

  it("wait until their text is saved, and are sent once", async () => {
    changeSummary(A, summary("Kept"), true);
    await settle();
    assert.deepEqual(saved, []);
    textIsSaved(A, undefined, "3-1", TEXT);
    sendWaiting(place(A, "3-1"));
    // The list of the library shows it a moment later.
    list([recording("3-1")]);
    await settle();
    sendWaiting(place(A, "3-1"));
    await settle();
    assert.deepEqual(lines(), [["3-1", "Kept"]]);
  });

  it("are shown and saved with what is recorded into their text", async () => {
    changeSummary(A, summary("Typed"), true);
    // The text is one with the recording now, but not in the library yet.
    assert.equal(place(A, "1-1"), A);
    await settle();
    assert.deepEqual(saved, [], "what was recorded does not say that");
    textIsSaved(A, "1-1", "1-1", TEXT);
    await settle();
    assert.deepEqual(lines(), [["1-1", "Typed"]]);
    assert.equal(place(A, "1-1"), "1-1");
    changeSummary(place(A, "1-1"), summary("Later"), true);
    await settle();
    // Undo takes the recording out again.
    assert.equal(held(place(A)).here?.parts[0]!.lines[0], "Typed");
    assert.equal(place(A, "1-1"), "1-1", "and redo shows that of both");
  });

  it("are made for the text also when it is saved meanwhile", async () => {
    const made = start(A);
    await until(() => asked.length === 1);
    textIsSaved(A, undefined, "3-1", TEXT);
    assert.ok(held("3-1").progress, "the page goes on showing it");
    asked[0]!.answer("# Summary\nThe printer costs more.");
    await made;
    await settle();
    assert.deepEqual(lines(), [["3-1", "The printer costs more."]]);
    assert.equal(held("3-1").progress, undefined);
    assert.equal(held(A).progress, undefined);
  });

  it("are one for a recording that is open twice", async () => {
    problems.push("The disk is full.");
    changeSummary(place(A, "1-1"), summary("Older"), true);
    await settle();
    assert.equal(held(place(B, "1-1")).here?.parts[0]!.lines[0], "Older");
    changeSummary(place(B, "1-1"), summary("Newer"), true);
    await settle();
    // Back in the first one: nothing older is left there to be sent.
    sendWaiting(place(A, "1-1"));
    await settle();
    assert.deepEqual(lines(), [["1-1", "Newer"]]);
  });

  it("are removed again when the first try failed", async () => {
    list([recording("1-1", summary("Kept"))]);
    problems.push("The disk is full.");
    changeSummary("1-1", null);
    await settle();
    assert.equal(held("1-1").here, undefined, "it is still there");
    assert.equal(held("1-1").problem, "The disk is full.");
    changeSummary("1-1", null);
    assert.equal(held("1-1").problem, undefined, "it is tried again");
    await settle();
    assert.deepEqual(saved, [["1-1", null]]);
  });

  it("leave nothing behind when they were never saved", async () => {
    changeSummary(A, summary("Never"), true);
    changeSummary(A, null);
    textIsSaved(A, undefined, "1-1", TEXT);
    await settle();
    assert.deepEqual(saved, [], "that recording may have one of its own");
  });

  it("are not lost when they cannot be saved", async () => {
    problems.push("The disk is full.");
    const made = summary("New");
    changeSummary("1-1", made, true);
    await settle();
    assert.equal(held("1-1").here, made, "minutes of work of the model");
    assert.equal(held("1-1").problem, "The disk is full.");
    // The next change takes it along, and nothing is wrong any more.
    changeSummary("1-1", ticked(made, "Ship it"));
    await settle();
    assert.deepEqual(saved, [["1-1", ticked(made, "Ship it")]]);
    assert.equal(held("1-1").problem, undefined);
    // Shown again, it is tried again as it is.
    problems.push("The disk is full.");
    changeSummary("1-1", made, true);
    await settle();
    sendWaiting("1-1");
    await settle();
    assert.deepEqual(saved[1], ["1-1", made]);
    assert.equal(held("1-1").problem, undefined);
    // What the library has is shown again when only a tick failed.
    problems.push("The disk is full.");
    changeSummary("1-1", made);
    await settle();
    assert.equal(held("1-1").here, undefined);
    assert.equal(held("1-1").problem, "The disk is full.");
    changeSummary("1-1", made);
    await settle();
    assert.equal(held("1-1").problem, undefined, "it has it now");
  });

  it("are shown until the list has them", async () => {
    isReadable = false;
    const made = summary("New");
    changeSummary("1-1", made, true);
    await settle();
    assert.equal(held("1-1").here, made, "the old list has none");
    sendWaiting("1-1");
    await settle();
    assert.equal(saved.length, 1, "the library has it");
    libraryIsListed(entries);
    assert.equal(held("1-1").here, undefined);
  });

  it("are not tried again and again", async () => {
    // The library lists the recording, but cannot save to it.
    problems.push(...Array<string>(20).fill(GONE));
    changeSummary("1-1", summary("New"), true);
    await settle();
    assert.equal(problems.length, 19);
    assert.equal(isInLibrary(useSummaryDesk.getState(), "1-1"), false);
  });

  it("do not replace one that was made later", async () => {
    changeSummary(A, summary("Typed"), true);
    list([recording("1-1", { ...summary("Later"), madeAtMs: 2 })]);
    textIsSaved(A, "1-1", "1-1", TEXT);
    await settle();
    assert.deepEqual(saved, []);
    assert.equal(held(place(A, "1-1")).here, undefined);
    assert.equal(held(place(A)).here?.parts[0]!.lines[0], "Typed");
  });

  it("of a part do not replace that of the whole text", async () => {
    list([recording("1-1", { ...summary("Whole"), madeAtMs: 2 })]);
    // The recording was taken out with an undo, and is back with a redo.
    changeSummary(A, { ...summary("Part"), madeAtMs: 3 }, true);
    assert.equal(place(A, "1-1"), "1-1");
    textIsSaved(A, "1-1", "1-1", TEXT);
    await settle();
    assert.deepEqual(saved, []);
    assert.equal(held(place(A)).here?.parts[0]!.lines[0], "Part");
  });

  it("give way to one that another device made meanwhile", async () => {
    problems.push("The disk is full.");
    changeSummary("1-1", { ...summary("Mine"), madeAtMs: 2 }, true);
    await settle();
    assert.ok(held("1-1").problem);
    list([recording("1-1", { ...summary("Phone"), madeAtMs: 3 })]);
    assert.equal(held("1-1").here, undefined, "the page shows the later one");
    sendWaiting("1-1");
    await settle();
    assert.deepEqual(saved, []);
    assert.equal(held("1-1").here, undefined);
    assert.equal(held("1-1").problem, undefined);
    // Also when it waits for the save before it.
    changeSummary("1-1", { ...summary("First"), madeAtMs: 4 }, true);
    changeSummary("1-1", { ...summary("Second"), madeAtMs: 5 }, true);
    list([recording("1-1", { ...summary("Phone again"), madeAtMs: 6 })]);
    await settle();
    assert.ok(!lines().some(([, line]) => line === "Second"));
    assert.equal(held("1-1").here, undefined);
  });

  it("are sent when they come from their text during another save", async () => {
    changeSummary(A, { ...summary("Of the text"), madeAtMs: 3 }, true);
    changeSummary("1-1", { ...summary("First"), madeAtMs: 2 }, true);
    // Removed again, but that is on its way as well.
    changeSummary("1-1", null);
    textIsSaved(A, "1-1", "1-1", TEXT);
    await settle();
    assert.equal(lines().at(-1)![1], "Of the text");
    assert.equal(held("1-1").here, undefined, "the library has it");
  });

  it("stay shown while the list cannot be read", async () => {
    list([recording("1-1", summary("Old")), recording("3-1")]);
    isReadable = false;
    changeSummary("1-1", { ...summary("New"), madeAtMs: 2 }, true);
    await settle();
    // Another recording is about to be deleted: that is the same old list.
    const shown = () => held("1-1").here?.parts[0]!.lines[0];
    libraryIsListed(listed, new Set(["3-1"]));
    assert.equal(shown(), "New");
    libraryIsListed(listed, new Set(["1-1"]));
    libraryIsListed(listed);
    assert.equal(shown(), "New");
    // A tick that cannot be saved leaves what the library has.
    problems.push("The disk is full.");
    changeSummary("1-1", ticked(held("1-1").here!, "New"));
    await settle();
    assert.equal(shown(), "New");
    assert.deepEqual(held("1-1").here!.done, []);
    assert.ok(held("1-1").problem);
    isReadable = true;
    list(entries);
    assert.equal(held("1-1").here, undefined);
  });

  it("are saved in their order, also when the first one fails late", async () => {
    problems.push("The disk is full.");
    changeSummary("1-1", summary("First"), true);
    changeSummary("1-1", summary("Second"), true);
    await settle();
    assert.deepEqual(lines(), [["1-1", "Second"]]);
    assert.equal(held("1-1").here, undefined);
    assert.equal(held("1-1").problem, undefined, "it has the last one");
  });

  it("go on to the new entry when their recording was deleted", async () => {
    problems.push(GONE);
    changeSummary("1-1", summary("New"), true);
    await settle();
    assert.equal(held("1-1").here?.parts[0]!.lines[0], "New");
    assert.equal(held("1-1").problem, undefined, "the page says what to do");
    assert.equal(isInLibrary(useSummaryDesk.getState(), "1-1"), false);
    textIsSaved(A, "1-1", "4-1", TEXT);
    await settle();
    assert.deepEqual(lines(), [["4-1", "New"]]);
    // Restored from the trash, the first one is as it was.
    list([recording("1-1"), recording("4-1")]);
    await settle();
    assert.equal(saved.length, 1);
  });

  it("go on with their ticks when their recording was deleted", async () => {
    problems.push(GONE);
    changeSummary("1-1", ticked(summary("Kept"), "Ship it"));
    await settle();
    textIsSaved(A, "1-1", "4-1", TEXT);
    await settle();
    assert.deepEqual(saved[0]![1]!.done, ["Ship it"]);
  });

  it("go on also when the text is saved before the deletion is noticed", async () => {
    problems.push(GONE);
    changeSummary("1-1", summary("New"), true);
    textIsSaved(A, "1-1", "4-1", TEXT);
    await settle();
    assert.deepEqual(lines(), [["4-1", "New"]]);
  });

  it("wait while their recording is about to be deleted", async () => {
    list([recording("1-1"), recording("2-1")]);
    list([recording("2-1")]);
    changeSummary("1-1", summary("New"), true);
    // One that was saved just now is not in the list yet: that is no deletion.
    changeSummary("5-1", summary("Just saved"), true);
    await settle();
    assert.deepEqual(lines(), [["5-1", "Just saved"]]);
    // The deletion is undone.
    list([recording("1-1"), recording("2-1")]);
    await settle();
    assert.deepEqual(lines()[1], ["1-1", "New"]);
  });

  it("are of the text that has them in it", async () => {
    const withIt = `## Summary\n\nKept\n\n${TEXT}`;
    changeSummary(A, summary("Kept"), true);
    holdFor(A, { withIt: textMark(withIt) });
    textIsSaved(A, undefined, "1-1", withIt);
    await settle();
    assert.deepEqual(
      saved.map(([id, made]) => [id, made?.of]),
      [["1-1", textMark(withIt)]],
    );
    // Once the library has it, too. Another text changes nothing.
    list([recording("2-1", summary("Kept"))]);
    holdFor("2-1", { withIt: textMark(withIt) });
    textIsSaved(B, "2-1", "2-1", TEXT);
    await settle();
    assert.equal(saved.length, 1);
    textIsSaved(B, "2-1", "2-1", withIt);
    await settle();
    assert.equal(saved[1]![1]!.of, textMark(withIt));
  });

  it("keep the ticks of the one before, also when not shown", async () => {
    const before = {
      ...summary("Old"),
      parts: [{ key: "tasks", lines: ["Ada books the room"] }],
    };
    list([recording("1-1", before)]);
    const made = start("1-1");
    await until(() => asked.length === 1);
    // Ticked while the new one is made, and not listed again since.
    changeSummary("1-1", ticked(before, "Ada books the room"));
    await settle();
    asked[0]!.answer(
      "# Summary\nThe printer costs more.\n# Tasks\n- Ada books the room",
    );
    await made;
    await settle();
    assert.deepEqual(saved[1]![1]!.done, ["Ada books the room"]);
  });

  it("are stopped one by one, and all when the page is left", async () => {
    const both = [start(A), start("1-1")];
    await until(() => asked.length === 2);
    assert.notEqual(asked[0]!.job, asked[1]!.job);
    stopSummary(A);
    await settle();
    assert.deepEqual(cancelled, [asked[0]!.job]);
    assert.equal(held(A).progress, undefined);
    assert.ok(held("1-1").progress);
    leaveSummaries();
    await settle();
    assert.deepEqual(cancelled, [asked[0]!.job, asked[1]!.job]);
    // Answers that come all the same change nothing.
    for (const { answer } of asked) answer("# Summary\nToo late.");
    await Promise.all(both);
    await settle();
    assert.equal(held(A).here, undefined);
    assert.equal(held("1-1").here, undefined);
    assert.deepEqual(saved, []);
  });
});
