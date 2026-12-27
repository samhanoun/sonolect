import { strict as assert } from "node:assert";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  bringBackLast,
  rememberLast,
  repeatLast,
  retryLast,
  type LastDictation,
} from "./lastDictation";
import type { PasteOutcome } from "./pasteTarget";
import { offerNoteField } from "./scratchpad";
import { useSelectionRewrite } from "./selectionRewrite";
import { useDesktopStore } from "./store/appStore";

const globals = globalThis as unknown as Record<string, unknown>;
const shown = () => {
  const { rewrite } = useSelectionRewrite.getState();
  return rewrite?.state === "over" ? rewrite : undefined;
};

describe("the last dictation, once more", () => {
  let front = false;
  let pastes = 0;
  const last = (
    text: string | undefined,
    outcome: PasteOutcome = { kind: "inserted", text: text ?? "" },
  ): LastDictation => ({
    text: () => text,
    paste: async () => {
      pastes += 1;
      return outcome;
    },
    copy: async () => true,
  });

  beforeEach(() => {
    globals.document = { hasFocus: () => front };
    front = false;
    pastes = 0;
    useSelectionRewrite.setState({ rewrite: undefined });
    useDesktopStore.setState({
      recordingState: "idle",
      dictationOutcome: undefined,
    });
  });
  afterEach(() => delete globals.document);

  it("is asked of the library after a restart, once, and only as the older one", async () => {
    let asked = 0;
    let answer: (text: string) => void = () => undefined;
    const call = (() => {
      asked += 1;
      return new Promise((resolve) => (answer = resolve));
    }) as never;
    let changes = 0;
    const tray = rememberLast(() => (changes += 1), call);
    const palette = rememberLast(undefined, call);
    assert.equal(asked, 1);
    answer("From yesterday.");
    await new Promise((resolve) => setTimeout(resolve));
    assert.equal(tray.text(), "From yesterday.");
    assert.equal(palette.text(), "From yesterday.");
    assert.equal(changes, 1);
    useDesktopStore.setState({
      dictationOutcome: { kind: "inserted", text: "From today." },
    });
    assert.equal(palette.text(), "From today.");
    tray.stop();
    palette.stop();
  });

  it("is pasted into the app in front, and the bubble says so", async () => {
    assert.equal(await repeatLast("paste", last("Hello Ada.")), "done");
    assert.equal(pastes, 1);
    assert.deepEqual(shown(), {
      state: "over",
      outcome: { kind: "inserted", text: "Hello Ada." },
      again: true,
    });
  });

  it("is not pasted when it only got to the clipboard", async () => {
    const text = "Hello Ada.";
    const copied = { kind: "copied", text, reason: "No text field." } as const;
    assert.equal(await repeatLast("paste", last(text, copied)), "failed");
    assert.deepEqual(shown()?.outcome, copied, "the bubble says why");
    const lost = { kind: "error", message: "It did not work." } as const;
    assert.equal(await repeatLast("paste", last(text, lost)), "failed");
  });

  it("is copied", async () => {
    assert.equal(await repeatLast("copy", last("Hello Ada.")), "done");
    assert.equal(shown()?.outcome.kind, "copied");
    assert.equal(pastes, 0);
  });

  it("goes into the open note of Sonolect, and nowhere else in it", async () => {
    front = true;
    const noted: string[] = [];
    const stop = offerNoteField({
      hasFocus: () => true,
      cursor: () => ({}) as never,
      insert: (text) => noted.push(text),
    });
    await repeatLast("paste", last("Hello Ada."));
    stop();
    assert.deepEqual(noted, ["Hello Ada."]);
    await repeatLast("paste", last("Hello Ada."));
    assert.equal(shown()?.outcome.kind, "error");
    assert.equal(pastes, 0);
  });

  it("says that there is none, and stays silent while the user speaks", async () => {
    await repeatLast("paste", last(undefined));
    assert.equal(shown()?.outcome.kind, "error");
    useSelectionRewrite.setState({ rewrite: undefined });
    useDesktopStore.setState({ recordingState: "recording" });
    await repeatLast("paste", last("Hello Ada."));
    assert.equal(shown(), undefined);
    assert.equal(pastes, 0);
  });
});

describe("a dictation that failed or was cancelled, by its shortcut", () => {
  const { retryFailed, undoCancel } = useDesktopStore.getState();
  let front = false;
  let tries = 0;
  let back = 0;
  beforeEach(() => {
    globals.document = { hasFocus: () => front };
    front = false;
    tries = 0;
    back = 0;
    useSelectionRewrite.setState({ rewrite: undefined });
    useDesktopStore.setState({
      recordingState: "idle",
      failed: { captureId: "17-1", durationMs: 2000 },
      cancelled: { captureId: "17-2", until: Date.now() + 5000 },
      retryFailed: () => void (tries += 1),
      undoCancel: () => void (back += 1),
    });
  });
  afterEach(() => {
    delete globals.document;
    useSelectionRewrite.setState({ rewrite: undefined });
    useDesktopStore.setState({
      recordingState: "idle",
      failed: undefined,
      cancelled: undefined,
      retryFailed,
      undoCancel,
    });
  });
  const said = () => {
    const outcome = shown()?.outcome;
    return outcome?.kind === "error" ? outcome.message : undefined;
  };

  it("does what the button does", () => {
    retryLast();
    bringBackLast();
    assert.deepEqual([tries, back, said()], [1, 1, undefined]);
  });

  it("says that there is nothing to do", () => {
    useDesktopStore.setState({ failed: undefined, cancelled: undefined });
    retryLast();
    assert.equal(said(), "No dictation has failed.");
    bringBackLast();
    assert.match(String(said()), /no cancelled dictation/);
    assert.deepEqual([tries, back], [0, 0]);
  });

  it("types nothing into Sonolect itself, and waits while one is running", () => {
    front = true;
    retryLast();
    assert.ok(said());
    useSelectionRewrite.setState({ rewrite: undefined });
    front = false;
    useDesktopStore.setState({
      recordingState: "recording",
      dictationSource: "hotkey",
    });
    retryLast();
    assert.equal(said(), undefined);
    assert.equal(tries, 0);
  });
});
