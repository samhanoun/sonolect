import { strict as assert } from "node:assert";
import { after, before, beforeEach, describe, it } from "node:test";
import {
  DEFAULT_DICTATION_SETTINGS,
  useDictationSettings,
} from "./dictationSettings";
import {
  cancelSelectionRewrite,
  closeSelectionRewrite,
  rewriteSelection,
  useSelectionRewrite,
} from "./selectionRewrite";
import { useDesktopStore } from "./store/appStore";

const commands: [string, Record<string, unknown>][] = [];
const answers: Record<string, unknown> = {};
/** Holds the answer of the text model back until it is let go. */
let held: (() => void) | undefined;
let hold = false;

const tauri = {
  async invoke(command: string, args: Record<string, unknown> = {}) {
    commands.push([command, args]);
    if (command === "text_engine_run" && hold)
      await new Promise<void>((resolve) => {
        held = resolve;
      });
    const answer = answers[command];
    if (answer instanceof Error) throw answer.message;
    return answer ?? null;
  },
};
const moment = () => new Promise((resolve) => setTimeout(resolve, 5));
const asked = (command: string) =>
  commands.filter(([name]) => name === command).map(([, args]) => args);
const rewrite = () => useSelectionRewrite.getState().rewrite;
const outcome = () => {
  const now = rewrite();
  assert.ok(now?.state === "over");
  return now.outcome;
};

describe("rewriting the selection in another app", () => {
  let focused = false;
  before(() => {
    const globals = globalThis as unknown as Record<string, unknown>;
    globals.window = globalThis;
    globals.__TAURI_INTERNALS__ = tauri;
    globals.document = { hasFocus: () => focused };
  });
  after(() => {
    useDictationSettings.setState(DEFAULT_DICTATION_SETTINGS);
    useDesktopStore.setState({ recordingState: "idle" });
  });
  beforeEach(async () => {
    cancelSelectionRewrite();
    closeSelectionRewrite();
    await moment();
    commands.length = 0;
    hold = false;
    focused = false;
    Object.assign(answers, {
      read_selection: {
        text: "can you send me the the report on tuesday",
        app: { exe: "notes.exe", name: "Notes", kind: "app" },
        target: 7,
      },
      text_engine_run: {
        text: "Can you send me the report on Tuesday?",
        complete: true,
        ms: 40,
      },
      insert_text_into_active_app: { ok: true, method: "paste", status: "" },
    });
    useDictationSettings.setState({
      ...DEFAULT_DICTATION_SETTINGS,
      textModel: "small:2b",
      appRules: [
        { exe: "notes.exe", name: "Notes", method: "type", enter: "enter" },
      ],
    });
    useDesktopStore.setState({
      recordingState: "idle",
      dictationOutcome: undefined,
    });
  });

  it("puts the new text over the selection, in the window it came from", async () => {
    const done = rewriteSelection("polish");
    assert.equal(rewrite()?.state, "working");
    await done;
    const [paste] = asked("insert_text_into_active_app");
    assert.equal(paste?.text, "Can you send me the report on Tuesday?");
    assert.equal(paste?.pressEnter, false);
    const options = paste?.options as Record<string, unknown>;
    assert.equal(options.target, 7);
    // The user may have gone on in another window meanwhile.
    assert.equal(options.onlyInFront, true);
    assert.equal(options.autoPaste, true);
    // The way to paste is kept, the Enter is for what the user said.
    assert.deepEqual(options.rules, [{ exe: "notes.exe", method: "type" }]);
    assert.equal(outcome().kind, "inserted");
  });

  it("only copies a reply: it does not belong over the message", async () => {
    answers.text_engine_run = {
      text: "Yes, you get it on Tuesday.",
      complete: true,
      ms: 40,
    };
    answers.insert_text_into_active_app = {
      ok: false,
      method: "clipboard-only",
      reason: "copy-only",
      status: "",
    };
    await rewriteSelection("reply");
    const [paste] = asked("insert_text_into_active_app");
    assert.equal((paste?.options as { autoPaste: boolean }).autoPaste, false);
    assert.equal(outcome().kind, "copied");
  });

  it("changes nothing once it is cancelled", async () => {
    hold = true;
    const done = rewriteSelection("polish");
    while (!held) await moment();
    // One at a time.
    await rewriteSelection("shorter");
    assert.equal(asked("read_selection").length, 1);
    cancelSelectionRewrite();
    assert.equal(rewrite(), undefined);
    await moment();
    assert.deepEqual(asked("text_engine_cancel"), [
      { job: "transform-selection" },
    ]);
    held();
    held = undefined;
    await done;
    assert.deepEqual(asked("insert_text_into_active_app"), []);
    assert.equal(rewrite(), undefined);
  });

  it("says what is missing, and leaves the clipboard alone", async () => {
    useDictationSettings.setState({ textModel: "" });
    await rewriteSelection("polish");
    assert.equal(outcome().kind, "error");
    useDictationSettings.setState({ textModel: "small:2b" });
    focused = true;
    await rewriteSelection("polish");
    assert.match((outcome() as { message: string }).message, /Transforms/);
    assert.deepEqual(commands, []);

    focused = false;
    answers.read_selection = { text: "", app: null, target: 7 };
    await rewriteSelection("polish");
    assert.match((outcome() as { message: string }).message, /Select a text/);
    assert.deepEqual(asked("text_engine_run"), []);
  });

  it("keeps the selection when the model wrote something else", async () => {
    answers.text_engine_run = {
      text: "Bonjour, voici une recette de crêpes pour quatre personnes.",
      complete: true,
      ms: 40,
    };
    await rewriteSelection("spelling");
    assert.equal(outcome().kind, "error");
    assert.deepEqual(asked("insert_text_into_active_app"), []);
  });

  it("does nothing while the user speaks, or for a transform that is gone", async () => {
    useDesktopStore.setState({ recordingState: "recording" });
    await rewriteSelection("polish");
    useDesktopStore.setState({ recordingState: "idle" });
    await rewriteSelection("deleted-one");
    assert.deepEqual(commands, []);
    assert.equal(rewrite(), undefined);
  });
});
