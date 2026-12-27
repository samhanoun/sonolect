import { strict as assert } from "node:assert";
import { after, before, beforeEach, describe, it } from "node:test";
import { changeDictationSettings } from "./dictationSettings";
import { textMark, ticked, type SavedSummary } from "./savedSummary";
import {
  changeSummary,
  holdFor,
  leaveSummaries,
  stopSummary,
  sumUp,
  summaryIsKnown,
  textIsListed,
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
      saved.push([String(args.id), args.summary as SavedSummary | null]);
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
    useSummaryDesk.setState({ held: {}, places: {} });
  });

  it("go to the recording of their own text, whatever is open", async () => {
    textIsListed("a", "1-1");
    const made = start("a");
    await until(() => asked.length === 1);
    // Undo, or a second recording: another text is shown now.
    textIsListed("b", "2-1");
    asked[0]!.answer("# Summary\nThe printer costs more.");
    await made;
    await settle();
    assert.deepEqual(lines(), [["1-1", "The printer costs more."]]);
    assert.equal(held("a").here, undefined, "the library has it");
    assert.equal(held("b").here, undefined);
  });

  it("wait until their text is saved, and are sent once", async () => {
    changeSummary("a", summary("Kept"), true);
    textIsListed("b", "2-1");
    await settle();
    assert.deepEqual(saved, []);
    textIsSaved("a", "3-1", TEXT);
    // The list of the library shows it a moment later.
    textIsListed("a", "3-1");
    await settle();
    textIsListed("a", "3-1");
    await settle();
    assert.deepEqual(lines(), [["3-1", "Kept"]]);
  });

  it("are removed again when the first try failed", async () => {
    textIsListed("a", "1-1");
    summaryIsKnown("a", summary("Kept"));
    problems.push("The disk is full.");
    changeSummary("a", null);
    await settle();
    assert.equal(held("a").here, undefined, "it is still there");
    assert.equal(held("a").message, "The disk is full.");
    changeSummary("a", null);
    await settle();
    assert.deepEqual(saved, [["1-1", null]]);
  });

  it("leave nothing behind when they were never saved", async () => {
    changeSummary("a", summary("Never"), true);
    changeSummary("a", null);
    textIsSaved("a", "1-1");
    await settle();
    assert.deepEqual(saved, [], "that recording may have one of its own");
  });

  it("are not lost when they cannot be saved", async () => {
    textIsListed("a", "1-1");
    problems.push("The disk is full.");
    const made = summary("New");
    changeSummary("a", made, true);
    await settle();
    assert.equal(held("a").here, made, "minutes of work of the model");
    assert.equal(held("a").message, "The disk is full.");
    // The next change takes it along.
    changeSummary("a", ticked(made, "Ship it"));
    await settle();
    assert.deepEqual(saved, [["1-1", ticked(made, "Ship it")]]);
    // What the library has is shown again when only a tick failed.
    problems.push("The disk is full.");
    changeSummary("a", made);
    await settle();
    assert.equal(held("a").here, undefined);
  });

  it("wait for the next save when their recording was deleted", async () => {
    textIsListed("a", "1-1");
    problems.push(GONE);
    changeSummary("a", summary("New"), true);
    await settle();
    assert.equal(held("a").here?.parts[0]!.lines[0], "New");
    assert.equal(held("a").message ?? "", "", "the page says what to do");
    assert.equal(useSummaryDesk.getState().places.a, undefined);
    textIsSaved("a", "4-1", TEXT);
    await settle();
    assert.deepEqual(lines(), [["4-1", "New"]]);
    // About to be deleted, it is not in the list any more.
    textIsListed("a", "4-1");
    textIsListed("a", undefined);
    changeSummary("a", summary("Newer"), true);
    await settle();
    assert.equal(saved.length, 1);
    // One that was saved just now is not in the list yet: that is no deletion.
    textIsSaved("a", "5-1", TEXT);
    textIsListed("a", undefined);
    await settle();
    assert.deepEqual(lines()[1], ["5-1", "Newer"]);
    assert.equal(useSummaryDesk.getState().places.a, "5-1");
  });

  it("are of the text that has them in it", async () => {
    const withIt = `## Summary\n\nKept\n\n${TEXT}`;
    changeSummary("a", summary("Kept"), true);
    holdFor("a", { withIt: textMark(withIt) });
    textIsSaved("a", "1-1", withIt);
    await settle();
    assert.deepEqual(
      saved.map(([id, made]) => [id, made?.of]),
      [["1-1", textMark(withIt)]],
    );
    // Once the library has it, too. Another text changes nothing.
    summaryIsKnown("a", summary("Kept"));
    holdFor("a", { withIt: textMark(withIt) });
    textIsSaved("a", "1-1", TEXT);
    await settle();
    assert.equal(saved.length, 1);
    textIsSaved("a", "1-1", withIt);
    await settle();
    assert.equal(saved[1]![1]!.of, textMark(withIt));
  });

  it("keep the ticks of the one before, also when not shown", async () => {
    const before = {
      ...summary("Old"),
      parts: [{ key: "tasks", lines: ["Ada books the room"] }],
      done: ["Ada books the room"],
    };
    textIsListed("a", "1-1");
    summaryIsKnown("a", before);
    const made = start("a");
    await until(() => asked.length === 1);
    textIsListed("b", "2-1");
    summaryIsKnown("b", undefined);
    asked[0]!.answer(
      "# Summary\nThe printer costs more.\n# Tasks\n- Ada books the room",
    );
    await made;
    await settle();
    assert.deepEqual(saved[0]![1]!.done, ["Ada books the room"]);
  });

  it("are stopped one by one, and all when the page is left", async () => {
    const both = [start("a"), start("b")];
    await until(() => asked.length === 2);
    assert.notEqual(asked[0]!.job, asked[1]!.job);
    stopSummary("a");
    await settle();
    assert.deepEqual(cancelled, [asked[0]!.job]);
    assert.equal(held("a").progress, undefined);
    assert.ok(held("b").progress);
    leaveSummaries();
    await settle();
    assert.deepEqual(cancelled, [asked[0]!.job, asked[1]!.job]);
    // Answers that come all the same change nothing.
    for (const { answer } of asked) answer("# Summary\nToo late.");
    await Promise.all(both);
    await settle();
    assert.equal(held("a").here, undefined);
    assert.equal(held("b").here, undefined);
  });
});
