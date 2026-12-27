import { strict as assert } from "node:assert";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { LocaleKeys, Translator } from "./i18n";
import {
  addAppRule,
  copyText,
  lastApp,
  parseAppRules,
  pasteDictation,
  pasteOutcome,
  readSelection,
  rememberTarget,
  type AppRule,
  type PasteResult,
} from "./pasteTarget";

/** Shows the key instead of the text, so that the texts can change. */
const t = ((key: LocaleKeys, values?: Record<string, unknown>) =>
  values?.key ? `${key} ${String(values.key)}` : key) as Translator;

const calls: Array<[string, Record<string, unknown> | undefined]> = [];
let answers: Record<string, unknown> = {};
let copied: string[] = [];
const page = globalThis as { window?: unknown };

/** A command answers with what the test put there, or fails with an Error. */
async function invoke(command: string, args?: Record<string, unknown>) {
  calls.push([command, args]);
  const answer = answers[command];
  if (answer instanceof Error) throw answer;
  return answer;
}

const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");

function stubClipboard(works: boolean) {
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      platform: "Win32",
      clipboard: {
        async writeText(text: string) {
          if (!works) throw new Error("Document is not focused.");
          copied.push(text);
        },
      },
    },
  });
}

beforeEach(() => {
  calls.length = 0;
  answers = {};
  copied = [];
  page.window = { __TAURI_INTERNALS__: { invoke } };
  stubClipboard(false);
});

afterEach(() => {
  delete page.window;
  if (oldNavigator)
    Object.defineProperty(globalThis, "navigator", oldNavigator);
});

const pasted: PasteResult = { ok: true, method: "native-insert", status: "" };
const onlyCopied: PasteResult = {
  ok: false,
  method: "clipboard-only",
  status: "Copied to the clipboard.",
};
const nothingDone: PasteResult = {
  ok: false,
  method: "clipboard-fallback",
  status: "Native insertion unavailable.",
};

describe("rules by app", () => {
  it("reads saved rules one by one", () => {
    const rules = parseAppRules([
      { exe: " slack.exe ", name: "Slack", method: "ctrl-v", enter: "enter" },
      { exe: "SLACK.EXE", name: "Again", method: "type", enter: "none" },
      { exe: "notes.exe", method: "teleport", enter: 7 },
      { exe: "" },
      null,
      "slack.exe",
    ]);
    assert.deepEqual(rules, [
      { exe: "slack.exe", name: "Slack", method: "ctrl-v", enter: "enter" },
      { exe: "notes.exe", name: "notes.exe", method: "auto", enter: "none" },
    ]);
    assert.deepEqual(parseAppRules(undefined), []);
    assert.deepEqual(parseAppRules({ exe: "slack.exe" }), []);
  });

  it("adds an app once", () => {
    const rules = addAppRule([], { exe: "Slack.exe", name: "Slack" });
    assert.equal(rules.length, 1);
    assert.equal(addAppRule(rules, { exe: "slack.EXE", name: "x" }), rules);
  });
});

describe("what became of a dictation", () => {
  const outcome = (result: Partial<PasteResult>, text = "hello") =>
    pasteOutcome({ ...onlyCopied, ...result }, text, false, t, "Ctrl+V");

  it("says nothing more about an ordinary paste", () => {
    assert.deepEqual(outcome(pasted), { kind: "inserted", text: "hello" });
    assert.deepEqual(outcome({ ...pasted, enter: "pressed" }), {
      kind: "inserted",
      text: "hello",
    });
  });

  it("tells when the paste is not quite what was said", () => {
    const note = (result: Partial<PasteResult>) =>
      outcome({ ...pasted, ...result }).note;
    assert.equal(note({ enter: "missed" }), "bubble.paste.enterMissed");
    assert.equal(note({ enter: "held-back" }), "bubble.paste.enterHeldBack");
    assert.equal(note({ linesJoined: true }), "bubble.paste.linesJoined");
    // What the user has to do comes first.
    assert.equal(
      note({ linesJoined: true, enter: "missed" }),
      "bubble.paste.enterMissed",
    );
  });

  it("says why a text is only copied", () => {
    assert.deepEqual(outcome({ reason: "elevated" }), {
      kind: "copied",
      text: "hello",
      reason: "Copied to the clipboard.",
      note: "bubble.paste.elevated Ctrl+V",
    });
    assert.equal(
      outcome({ reason: "not-allowed" }).note,
      "bubble.paste.notAllowed Ctrl+V",
    );
    // Asked for, from an older shell, or from a newer one.
    assert.equal(outcome({ reason: "copy-only" }).note, undefined);
    assert.equal(outcome({}).note, undefined);
    assert.equal(outcome({ reason: "unheard-of" as never }).note, undefined);
  });

  it("does not call a text copied that is nowhere", () => {
    assert.equal(outcome(nothingDone).kind, "error");
    assert.deepEqual(outcome({ ...nothingDone, reason: "keys-refused" }, ""), {
      kind: "error",
      message: "bubble.paste.enterFailed",
    });
    assert.deepEqual(outcome({ ...nothingDone, reason: "line-break" }, "\n"), {
      kind: "error",
      message: "bubble.paste.lineBreak",
    });
  });
});

describe("pasting", () => {
  const rules: AppRule[] = [
    { exe: "slack.exe", name: "Slack", method: "auto", enter: "ctrl-enter" },
    { exe: "notes.exe", name: "Notes", method: "type", enter: "none" },
    { exe: "mail.exe", name: "Mail", method: "auto", enter: "none" },
  ];

  it("sends the window, the options and the rules that say something", async () => {
    answers.insert_text_into_active_app = pasted;
    const outcome = await pasteDictation(
      { text: "hello", pressEnter: true },
      { target: 7, keepOnClipboard: true, rules },
    );
    assert.equal(outcome.kind, "inserted");
    assert.deepEqual(calls, [
      [
        "insert_text_into_active_app",
        {
          text: "hello",
          pressEnter: true,
          options: {
            target: 7,
            autoPaste: true,
            keepOnClipboard: true,
            rules: [
              { exe: "slack.exe", enter: "ctrl-enter" },
              { exe: "notes.exe", method: "type" },
            ],
          },
        },
      ],
    ]);
  });

  it("does nothing for silence", async () => {
    const outcome = await pasteDictation({ text: "", pressEnter: false }, {});
    assert.deepEqual(outcome, { kind: "empty" });
    assert.deepEqual(calls, []);
  });

  it("copies what the native side could not paste", async () => {
    answers.insert_text_into_active_app = nothingDone;
    answers.copy_text = null;
    const spoken = { text: "hello", pressEnter: false };
    assert.equal((await pasteDictation(spoken, {})).kind, "copied");
    assert.deepEqual(calls[1], ["copy_text", { text: "hello" }]);

    // Neither way works, and the web view may not either.
    answers.insert_text_into_active_app = new Error("gone");
    answers.copy_text = new Error("busy");
    assert.equal((await pasteDictation(spoken, {})).kind, "error");
    stubClipboard(true);
    assert.equal((await pasteDictation(spoken, {})).kind, "copied");
    assert.deepEqual(copied, ["hello"]);
  });

  it("leaves the clipboard alone when only a line break was said", async () => {
    answers.insert_text_into_active_app = {
      ...nothingDone,
      reason: "line-break",
    };
    const spoken = { text: "\n", pressEnter: false };
    assert.equal((await pasteDictation(spoken, {})).kind, "error");
    assert.equal(calls.length, 1);
  });
});

describe("the other commands", () => {
  it("remembers a window, and does without one", async () => {
    answers.dictation_target_remember = { id: 3, app: null };
    assert.equal((await rememberTarget())?.id, 3);
    answers.dictation_target_remember = null;
    assert.equal(await rememberTarget(), undefined);
    answers.dictation_target_remember = new Error("unknown command");
    assert.equal(await rememberTarget(), undefined);
    answers.dictation_last_app = null;
    assert.equal(await lastApp(), undefined);
  });

  it("asks nothing of a browser", async () => {
    delete page.window;
    assert.equal(await rememberTarget(), undefined);
    assert.equal(await lastApp(), undefined);
    assert.equal(await copyText("hello"), false);
    assert.equal(await copyText(""), false);
    assert.deepEqual(calls, []);
  });

  it("passes on why a selection cannot be read", async () => {
    answers.read_selection = new Error("No app is in front.");
    await assert.rejects(readSelection(), /No app is in front/);
  });
});
