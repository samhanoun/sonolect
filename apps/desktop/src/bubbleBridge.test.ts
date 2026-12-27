import { strict as assert } from "node:assert";
import { after, before, beforeEach, describe, it } from "node:test";
import {
  saveBubbleVisibility,
  startDictationBubbleBridge,
} from "./bubbleBridge";
import { sayInBubble, useBubbleMessages } from "./bubbleMessages";
import {
  hideBubbleForAnHour,
  putBubble,
  showBubbleAgain,
  useBubblePlace,
} from "./bubblePlace";
import { useCall } from "./callStore";
import { SILENT_SIDE } from "./calls";
import {
  BUBBLE_ACTION_EVENT,
  BUBBLE_NOTICE_SIZE,
  BUBBLE_STATE_EVENT,
  type BubbleAction,
  type BubbleState,
  type BubbleText,
  type DictationSource,
} from "./dictationBubble";
import { clearNotice, showNotice } from "./dictationNotices";
import { useDictationSettings } from "./dictationSettings";
import { useModelNow } from "./modelNow";
import { useLanguageChange } from "./nextLanguage";
import { useSelectionRewrite } from "./selectionRewrite";
import { useDesktopStore, type RecordingState } from "./store/appStore";
import { useLearnedWords } from "./wordLearning";

/**
 * The bridge runs in the main window and talks to Tauri. Here Tauri is a
 * recording stand-in: every command is noted, events can be delivered to the
 * main window, and the Esc shortcut can be "pressed".
 */
type Invocation = { cmd: string; args: Record<string, unknown> };
type ShortcutEvent = { shortcut: string; id: number; state: string };

const invocations: Invocation[] = [];
const callbacks = new Map<number, (value: unknown) => void>();
const listeners = new Map<string, number>();
/** Every handler ever registered for Escape, including released ones. */
const escapeHandlers: Array<(event: ShortcutEvent) => void> = [];
let escapeHeld = false;
let nextId = 1;
/** Where the native side has the bubble. */
let nativeEdge: string | null = "bottom";

const tauri = {
  transformCallback(callback: (value: unknown) => void) {
    const id = nextId++;
    callbacks.set(id, callback);
    return id;
  },
  unregisterCallback(id: number) {
    callbacks.delete(id);
  },
  async invoke(cmd: string, args: Record<string, unknown> = {}) {
    invocations.push({ cmd, args });
    if (cmd === "plugin:event|listen") {
      listeners.set(String(args.event), Number(args.handler));
      return Number(args.handler);
    }
    if (cmd === "plugin:global-shortcut|register") {
      const channel = args.handler as {
        onmessage: (event: ShortcutEvent) => void;
      };
      escapeHandlers.push(channel.onmessage);
      escapeHeld = true;
    }
    if (cmd === "plugin:global-shortcut|unregister") escapeHeld = false;
    if (cmd === "bubble_show") return nativeEdge ?? "left";
    if (cmd === "bubble_drop") {
      if (args.keep) nativeEdge = null;
      return "left";
    }
    if (cmd === "bubble_put") nativeEdge = String(args.edge);
    if (cmd === "bubble_place" || cmd === "bubble_put")
      return { movable: true, edge: nativeEdge };
    return undefined;
  },
};

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

async function waitFor(what: string, check: () => boolean) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (check()) return;
    await tick();
  }
  assert.fail(`timed out waiting for ${what}`);
}

/** Lets the bridge finish what it started: imports, then commands. */
async function settle() {
  for (let round = 0; round < 6; round += 1) await tick();
}

function bubbleSends(action: BubbleAction) {
  const id = listeners.get(BUBBLE_ACTION_EVENT);
  assert.ok(id !== undefined, "the bridge listens for bubble actions");
  callbacks.get(id)?.({ event: BUBBLE_ACTION_EVENT, id, payload: action });
}

function pressEscape(handler = escapeHandlers.at(-1)) {
  handler?.({ shortcut: "Escape", id: 1, state: "Pressed" });
}

function lastBubbleState(): BubbleState {
  const sent = invocations.filter(
    ({ cmd, args }) =>
      cmd === "plugin:event|emit_to" && args.event === BUBBLE_STATE_EVENT,
  );
  const last = sent.at(-1);
  assert.ok(last, "the bridge sent a state to the bubble");
  return last.args.payload as BubbleState;
}

function lastShownSize() {
  const last = invocations.filter(({ cmd }) => cmd === "bubble_show").at(-1);
  assert.ok(last, "the bubble was shown");
  return last.args as { width: number; height: number };
}

const registrations = () =>
  invocations.filter(({ cmd }) => cmd === "plugin:global-shortcut|register")
    .length;

/** What the store was asked to do, instead of a real microphone. */
const asked = { cancel: 0, stop: 0 };
const original = {
  cancelVoiceCapture: useDesktopStore.getState().cancelVoiceCapture,
  stopVoiceCapture: useDesktopStore.getState().stopVoiceCapture,
};

function capture(source: DictationSource, recordingState: RecordingState) {
  useDesktopStore.setState({
    dictationSource: source,
    dictationOutcome: undefined,
    voiceError: undefined,
    recordingState,
  });
}

describe("bubble bridge: cancelling", () => {
  let stop: () => void = () => undefined;

  before(async () => {
    const globals = globalThis as unknown as Record<string, unknown>;
    globals.window = globalThis;
    globals.__TAURI_INTERNALS__ = tauri;
    globals.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener: () => undefined,
    };
    useDesktopStore.setState({
      cancelVoiceCapture: () => {
        asked.cancel += 1;
      },
      stopVoiceCapture: () => {
        asked.stop += 1;
      },
    });
    stop = startDictationBubbleBridge();
    await waitFor("the bridge to listen for bubble actions", () =>
      listeners.has(BUBBLE_ACTION_EVENT),
    );
    await settle();
  });

  after(async () => {
    stop();
    useDesktopStore.setState(original);
    await settle();
  });

  beforeEach(async () => {
    capture("app", "idle");
    await settle();
    invocations.length = 0;
    asked.cancel = 0;
    asked.stop = 0;
  });

  it("says that the graphics card is prepared, only while a dictation waits", async () => {
    const prepared = (state: "preparing" | "onCard") =>
      useModelNow.setState({ now: { path: "a.bin", state } });
    prepared("preparing");
    capture("hotkey", "recording");
    await settle();
    assert.equal(lastBubbleState().detail, null, "it listens all the same");
    capture("hotkey", "uploading");
    await settle();
    assert.match(lastBubbleState().detail ?? "", /graphics card.*only once/);
    prepared("onCard");
    await settle();
    assert.equal(lastBubbleState().phase, "transcribing");
    assert.equal(lastBubbleState().detail, null);
  });

  it("offers the quiet voice in the place of the error, once", async () => {
    const kept = new Map<string, string>();
    const had = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => kept.get(key) ?? null,
        setItem: (key: string, value: string) => void kept.set(key, value),
      },
    });
    const whisper = async (source: DictationSource) => {
      capture(source, "recording");
      capture(source, "uploading");
      useDesktopStore.setState({
        recordingState: "completed",
        dictationOutcome: { kind: "empty", soft: true },
      });
      await settle();
      return lastBubbleState();
    };
    try {
      assert.equal((await whisper("app")).phase, "idle", "not in the Studio");
      const offer = await whisper("hotkey");
      assert.equal(offer.phase, "message");
      assert.match(offer.detail ?? "", /whisper/);
      assert.deepEqual(offer.notice, { action: "Turn it on" });
      bubbleSends("notice");
      await settle();
      assert.equal(useDictationSettings.getState().quietVoice, true);
      useDictationSettings.setState({ quietVoice: false });
      assert.equal((await whisper("hotkey")).phase, "error");
    } finally {
      if (had) Object.defineProperty(globalThis, "localStorage", had);
      else Reflect.deleteProperty(globalThis, "localStorage");
    }
  });

  it("says something once, also when the bubble is off", async () => {
    saveBubbleVisibility("off");
    await settle();
    sayInBubble("shortcutTaken", { keys: "F9" });
    await settle();
    const state = lastBubbleState();
    assert.equal(state.phase, "message");
    assert.match(state.detail ?? "", /F9/);
    assert.deepEqual(state.notice, { action: "Change shortcut" });
    assert.deepEqual(lastShownSize(), BUBBLE_NOTICE_SIZE);
    assert.equal(escapeHeld, false, "Esc stays with the other apps");
    bubbleSends("cancel");
    await settle();
    assert.equal(lastBubbleState().phase, "idle");
    assert.equal(useBubbleMessages.getState().waiting.length, 0);
    saveBubbleVisibility("always");
  });

  it("does not come back to a message that had to give way", async () => {
    sayInBubble("staysInTray");
    await settle();
    assert.equal(lastBubbleState().phase, "message");
    capture("hotkey", "recording");
    await settle();
    assert.equal(lastBubbleState().phase, "listening");
    capture("hotkey", "idle");
    await settle();
    assert.equal(lastBubbleState().phase, "idle");
  });

  it("keeps a message for later while a dictation or the hour lasts", async () => {
    capture("hotkey", "recording");
    await settle();
    sayInBubble("pageLoaded");
    await settle();
    assert.equal(lastBubbleState().phase, "listening");
    hideBubbleForAnHour();
    capture("hotkey", "idle");
    await settle();
    assert.equal(useBubbleMessages.getState().waiting.length, 1);
    showBubbleAgain();
    await settle();
    assert.equal(lastBubbleState().phase, "message");
    bubbleSends("cancel");
    await settle();
  });

  it("leaves Esc alone during a recording made in the Studio", async () => {
    capture("app", "requesting-permission");
    capture("app", "recording");
    await settle();
    assert.equal(lastBubbleState().phase, "listening");
    assert.equal(lastBubbleState().dictation, false);
    assert.equal(registrations(), 0);
    assert.equal(escapeHeld, false);

    capture("app", "uploading");
    await settle();
    assert.equal(lastBubbleState().phase, "transcribing");
    assert.equal(registrations(), 0);
    assert.equal(escapeHeld, false);
  });

  it("never discards a Studio recording from the bubble", async () => {
    capture("app", "recording");
    await settle();
    bubbleSends("cancel");
    assert.equal(asked.cancel, 0);

    capture("app", "uploading");
    await settle();
    bubbleSends("cancel");
    assert.equal(asked.cancel, 0);
  });

  it("still stops a Studio recording from the bubble", async () => {
    capture("app", "recording");
    await settle();
    bubbleSends("finish");
    assert.equal(asked.stop, 1);
    assert.equal(asked.cancel, 0);
  });

  it("shows a call with its time, never its text, and stops it", async () => {
    const startedAt = Date.now() - 65_000;
    useCall.setState({
      phase: "recording",
      captureId: "9-1",
      startedAt,
      you: { ...SILENT_SIDE, heard: true },
      others: { ...SILENT_SIDE, heard: true },
      segments: [{ id: "1", text: "A secret plan.", startMs: 0, endMs: 900 }],
    });
    await settle();
    let shown = lastBubbleState();
    assert.equal(shown.phase, "call");
    assert.equal(shown.startedAt, startedAt);
    assert.equal(shown.detail, null);
    assert.ok(!JSON.stringify(shown).includes("secret"));
    // Levels come five times a second: the bubble has no use for them.
    const sent = invocations.length;
    useCall.setState({ elapsedMs: 66_000 });
    await settle();
    assert.equal(invocations.length, sent);

    // One side is silent.
    useCall.setState({ you: { ...SILENT_SIDE, deadMs: 20_000 } });
    await settle();
    assert.equal(lastBubbleState().detail, "You: nothing is heard");

    // A dictation comes first, and the call is back after it.
    capture("hotkey", "recording");
    await settle();
    assert.equal(lastBubbleState().phase, "listening");
    assert.equal(escapeHeld, true);
    capture("hotkey", "idle");
    await settle();
    assert.equal(lastBubbleState().phase, "call");
    assert.equal(escapeHeld, false);

    useCall.setState({ silence: "asking" });
    await settle();
    shown = lastBubbleState();
    assert.deepEqual(shown.notice, { action: "Keep recording" });
    bubbleSends("notice");
    assert.equal(useCall.getState().silence, "goesOn");
    // Neither ✕ nor Esc ends a call.
    bubbleSends("cancel");
    assert.equal(useCall.getState().phase, "recording");
    bubbleSends("call-stop");
    await settle();
    assert.ok(invocations.some(({ cmd }) => cmd === "call_finish"));
    useCall.setState({ phase: "idle", silence: "no" });
  });

  it("asks whether to record a call, and lets it be", async () => {
    useCall.setState({ phase: "idle", noticed: "Meetings" });
    await settle();
    const shown = lastBubbleState();
    assert.equal(shown.phase, "callNoticed");
    assert.equal(shown.detail, "Meetings uses the microphone.");
    assert.deepEqual(shown.notice, { action: "Record it" });
    bubbleSends("cancel");
    await settle();
    assert.equal(useCall.getState().noticed, undefined);
    assert.equal(useCall.getState().phase, "idle");
    assert.equal(lastBubbleState().phase, "idle");
  });

  it("takes Esc for a dictation, and Esc cancels it", async () => {
    for (const source of ["bubble", "hotkey"] as const) {
      capture(source, "recording");
      await waitFor(
        `Esc to be registered for a ${source} dictation`,
        () => escapeHeld,
      );
      assert.equal(lastBubbleState().dictation, true);
      const before = asked.cancel;
      pressEscape();
      assert.equal(asked.cancel, before + 1, source);

      capture(source, "uploading");
      await settle();
      assert.equal(escapeHeld, true, "kept while transcribing");
      pressEscape();
      assert.equal(asked.cancel, before + 2, source);

      capture(source, "idle");
      await waitFor("Esc to be released", () => !escapeHeld);
    }
  });

  it("shows a rewrite, which Esc cancels, and what became of it", async () => {
    const show = (
      rewrite: ReturnType<typeof useSelectionRewrite.getState>["rewrite"],
    ) => useSelectionRewrite.setState({ rewrite });
    show({ state: "working", name: "Polish", since: 5 });
    await waitFor("Esc to be registered for a rewrite", () => escapeHeld);
    assert.equal(lastBubbleState().phase, "rewriting");
    assert.equal(lastBubbleState().detail, "Polish");
    assert.equal(lastBubbleState().startedAt, 5);
    pressEscape();
    assert.equal(useSelectionRewrite.getState().rewrite, undefined);
    assert.equal(asked.cancel, 0, "no dictation was thrown away");
    await waitFor("Esc to be released", () => !escapeHeld);
    assert.equal(lastBubbleState().phase, "idle");

    show({ state: "over", outcome: { kind: "error", message: "No text." } });
    await settle();
    assert.equal(lastBubbleState().phase, "error");
    assert.equal(lastBubbleState().rewrite, true);
    assert.equal(lastBubbleState().detail, "No text.");
    // The next dictation has the bubble for itself, also once it is over.
    capture("bubble", "recording");
    await settle();
    assert.equal(lastBubbleState().phase, "listening");
    assert.equal(useSelectionRewrite.getState().rewrite, undefined);
  });

  it("offers to bring a cancelled dictation back, without taking Esc", async () => {
    let back = 0;
    let gone = 0;
    const { undoCancel, forgetCancelled } = useDesktopStore.getState();
    useDesktopStore.setState({
      undoCancel: () => void (back += 1),
      forgetCancelled: () => void (gone += 1),
    });
    capture("hotkey", "idle");
    const until = Date.now() + 5000;
    useDesktopStore.setState({ cancelled: { captureId: "17-1", until } });
    await settle();
    assert.equal(lastBubbleState().phase, "cancelled");
    assert.equal(lastBubbleState().until, until);
    assert.equal(escapeHeld, false);
    bubbleSends("undo-cancel");
    assert.deepEqual([back, gone], [1, 0]);
    // The ✕ has nothing left to cancel: it ends the offer.
    bubbleSends("cancel");
    assert.deepEqual([back, gone], [1, 1]);
    assert.equal(asked.cancel, 0);
    useDesktopStore.setState({
      cancelled: undefined,
      undoCancel,
      forgetCancelled,
    });
    await settle();
    assert.equal(lastBubbleState().phase, "idle");
  });

  it("offers to try a dictation that failed again", async () => {
    let tries = 0;
    const { retryFailed } = useDesktopStore.getState();
    useDesktopStore.setState({ retryFailed: () => void (tries += 1) });
    capture("hotkey", "uploading");
    useDesktopStore.setState({
      recordingState: "error",
      voiceError: "The speech engine stopped.",
      failed: { captureId: "17-1", durationMs: 2000 },
      errorOf: "17-1",
    });
    await settle();
    assert.equal(lastBubbleState().phase, "error");
    assert.equal(lastBubbleState().retry, true);
    bubbleSends("retry");
    assert.equal(tries, 1);
    // What went wrong elsewhere is not what would be tried again.
    useSelectionRewrite.setState({
      rewrite: {
        state: "over",
        outcome: { kind: "error", message: "No text." },
      },
    });
    await settle();
    assert.ok(!lastBubbleState().retry);
    useSelectionRewrite.setState({ rewrite: undefined });
    await settle();
    assert.equal(lastBubbleState().retry, true);
    // Nor is an older one, when the next dictation has another problem.
    useDesktopStore.setState({
      errorOf: undefined,
      voiceError: "The microphone is blocked.",
    });
    await settle();
    assert.equal(lastBubbleState().phase, "error");
    assert.ok(!lastBubbleState().retry);
    useDesktopStore.setState({
      failed: undefined,
      voiceError: undefined,
      recordingState: "idle",
      retryFailed,
    });
    await settle();
  });

  it("does not call a paste that failed a rewrite", async () => {
    useSelectionRewrite.setState({
      rewrite: {
        state: "over",
        outcome: { kind: "error", message: "No dictation yet." },
        again: true,
      },
    });
    await settle();
    assert.equal(lastBubbleState().phase, "error");
    assert.equal(lastBubbleState().rewrite, false);
    useSelectionRewrite.setState({ rewrite: undefined });
  });

  it("cancels a dictation from the bubble's ✕", async () => {
    capture("bubble", "recording");
    await settle();
    bubbleSends("cancel");
    assert.equal(asked.cancel, 1);
  });

  it("says that the next dictation waits for this one", async () => {
    capture("hotkey", "uploading");
    await settle();
    assert.equal(lastBubbleState().detail, null);
    useDesktopStore.getState().toggleRecording("hotkey");
    await settle();
    assert.match(lastBubbleState().detail ?? "", /next dictation/);
    useDesktopStore.getState().toggleRecording("hotkey");
    await settle();
    assert.equal(lastBubbleState().detail, null);
  });

  it("says that a question waits, and what comes before a dictation", async () => {
    capture("hotkey", "uploading");
    useDesktopStore.setState({ queuedCapture: "hotkey", queuedAsks: true });
    await settle();
    assert.equal(lastBubbleState().detail, "Ask your question.");
    useDesktopStore.setState({ queuedEnded: true });
    await settle();
    assert.equal(
      lastBubbleState().detail,
      "Your question comes right after this dictation.",
    );
    // A dictation was wanted now.
    showNotice("questionFirst");
    await settle();
    assert.equal(
      lastBubbleState().detail,
      "Your question comes first. Dictate again after it.",
    );
    clearNotice();
    useDesktopStore.setState({
      queuedCapture: undefined,
      queuedAsks: false,
      queuedEnded: false,
    });
  });

  it("shows the words as they are heard, for a dictation only", async () => {
    for (const source of ["hotkey", "app"] as const) {
      capture(source, "recording");
      useDesktopStore.setState({ liveTranscript: "Hello there." });
      await settle();
      const words = source === "hotkey" ? "Hello there." : null;
      assert.equal(lastBubbleState().detail, words, source);
      capture(source, "uploading");
      await settle();
      assert.equal(lastBubbleState().detail, words, source);
      useDesktopStore.setState({ liveTranscript: "" });
    }
  });

  it("shows nothing of what goes into a password field, and says so", async () => {
    capture("hotkey", "recording");
    useDesktopStore.setState({ dictationSecret: true, liveOpen: "horse" });
    await settle();
    const state = lastBubbleState();
    assert.equal(state.detail, "Password field: nothing is kept.");
    assert.equal(state.panel, undefined);
    assert.equal(state.provisional, undefined);
    useDesktopStore.setState({ dictationSecret: false, liveOpen: "" });
  });

  it("says the language that is heard to who has more than one", async () => {
    capture("hotkey", "recording");
    useDesktopStore.setState({ liveLanguage: "fr" });
    await settle();
    assert.equal(lastBubbleState().language, undefined);
    useDictationSettings.setState({ languages: ["fr", "en"] });
    useDesktopStore.setState({ liveLanguage: "en" });
    await settle();
    assert.equal(lastBubbleState().language, "en");
    // Not of a recording made in the Studio, nor once it is over.
    capture("hotkey", "uploading");
    await settle();
    assert.equal(lastBubbleState().language, undefined);
    capture("app", "recording");
    await settle();
    assert.equal(lastBubbleState().language, undefined);
    useDesktopStore.setState({ liveLanguage: undefined });
    useDictationSettings.setState({ languages: [] });
  });

  it("shows the language that a shortcut chose", async () => {
    useDictationSettings.setState({ languages: ["fr", "en"] });
    useLanguageChange.setState({ chosen: "fr" });
    await settle();
    assert.equal(lastBubbleState().phase, "language");
    assert.equal(lastBubbleState().language, "fr");
    assert.equal(lastShownSize().width, 300);
    // During a dictation it is about the next one, and Esc still cancels.
    capture("hotkey", "recording");
    useDesktopStore.setState({ liveTranscript: "Hello there." });
    await settle();
    assert.equal(lastBubbleState().phase, "listening");
    assert.match(lastBubbleState().detail ?? "", /next dictation.*French/);
    assert.equal(lastBubbleState().provisional, undefined);
    useLanguageChange.setState({ chosen: undefined });
    await settle();
    assert.equal(lastBubbleState().detail, "Hello there.");
    useDesktopStore.setState({ liveTranscript: "" });
    capture("app", "idle");
    useLanguageChange.setState({ chosen: "" });
    await settle();
    assert.match(lastBubbleState().detail ?? "", /settings/);
    useLanguageChange.setState({ chosen: undefined });
    useDictationSettings.setState({ languages: [] });
    await settle();
    assert.equal(lastBubbleState().phase, "idle");
  });

  it("shows the next language also where nobody sees the bubble", async () => {
    useDictationSettings.setState({ languages: ["fr", "en"] });
    const choose = async (chosen: string | undefined) => {
      invocations.length = 0;
      useLanguageChange.setState({ chosen });
      await settle();
      const moves = invocations.filter(({ cmd }) =>
        /^bubble_(show|hide)$/.test(cmd),
      );
      return moves.at(-1)?.cmd;
    };
    try {
      saveBubbleVisibility("off");
      await settle();
      assert.equal(await choose("fr"), "bubble_show");
      assert.equal(lastBubbleState().phase, "language");
      assert.equal(await choose(undefined), "bubble_hide");
      saveBubbleVisibility("dictating");
      hideBubbleForAnHour();
      capture("hotkey", "recording");
      await settle();
      assert.equal(await choose("en"), "bubble_show");
      assert.match(lastBubbleState().detail ?? "", /next dictation.*English/);
      assert.equal(await choose(undefined), "bubble_hide", "still hidden");
      capture("app", "idle");
      showBubbleAgain();
      // A rewrite goes on: Esc still ends it.
      const rewrite = (state: object) =>
        useSelectionRewrite.setState({
          rewrite: { name: "Shorter", ...state } as never,
        });
      rewrite({ state: "working", since: 1 });
      await settle();
      assert.equal(lastBubbleState().detail, "Shorter");
      await choose("fr");
      assert.equal(lastBubbleState().phase, "rewriting");
      assert.match(lastBubbleState().detail ?? "", /next dictation.*French/);
      // Before what became of it, which comes after.
      rewrite({ state: "over", outcome: { kind: "copied" } });
      await settle();
      assert.equal(lastBubbleState().phase, "language");
      await choose(undefined);
      assert.equal(lastBubbleState().phase, "copied");
    } finally {
      useSelectionRewrite.setState({ rewrite: undefined });
      useLanguageChange.setState({ chosen: undefined });
      useDictationSettings.setState({ languages: [] });
      saveBubbleVisibility("dictating");
      await settle();
    }
  });

  it("shows as much of the words as the user asked for", async () => {
    const shown = async (bubbleText: BubbleText) => {
      useDictationSettings.setState({ bubbleText });
      capture("hotkey", "recording");
      useDesktopStore.setState({
        liveTranscript: "The train leaves.",
        liveOpen: "We should be there",
      });
      await settle();
      const { detail, panel, provisional } = lastBubbleState();
      const { width } = lastShownSize();
      return { detail, panel, provisional, width };
    };
    const words = "The train leaves. We should be there";
    try {
      const line = await shown("line");
      assert.deepEqual(line, {
        detail: words,
        panel: undefined,
        provisional: 18,
        width: 300,
      });
      const panel = await shown("panel");
      assert.deepEqual(panel, { ...line, panel: true, width: 380 });
      const off = await shown("off");
      assert.equal(off.detail, null);
      assert.equal(off.width, 300);
    } finally {
      useDictationSettings.setState({ bubbleText: "line" });
      useDesktopStore.setState({ liveTranscript: "", liveOpen: "" });
    }
  });

  it("counts from the first sound, then from the end of the recording", async () => {
    const before = Date.now();
    capture("hotkey", "requesting-permission");
    await settle();
    assert.equal(lastBubbleState().starting, true);

    capture("hotkey", "recording");
    await settle();
    const listening = lastBubbleState();
    assert.equal(listening.starting, false);
    assert.ok((listening.startedAt ?? 0) > before, "not the key press");

    capture("hotkey", "uploading");
    await settle();
    const transcribing = lastBubbleState().startedAt ?? 0;
    assert.ok(transcribing > (listening.startedAt ?? 0));

    // Transcribed, and being pasted: the same wait goes on.
    capture("hotkey", "completed");
    await settle();
    assert.equal(lastBubbleState().phase, "transcribing");
    assert.equal(lastBubbleState().startedAt, transcribing);
  });

  it("gives Esc back as soon as the dictation is over", async () => {
    capture("hotkey", "recording");
    await waitFor("Esc to be registered", () => escapeHeld);
    useDesktopStore.setState({
      recordingState: "completed",
      dictationOutcome: { kind: "inserted", text: "Hello" },
    });
    await waitFor("Esc to be released", () => !escapeHeld);
    assert.equal(lastBubbleState().phase, "inserted");
  });

  it("ignores a late Esc once a Studio recording has taken over", async () => {
    capture("bubble", "recording");
    await waitFor("Esc to be registered", () => escapeHeld);
    const stale = escapeHandlers.at(-1);

    capture("bubble", "idle");
    capture("app", "recording");
    // The key press that was already on its way when Esc was released.
    pressEscape(stale);
    assert.equal(asked.cancel, 0);
    await waitFor("Esc to be released", () => !escapeHeld);
  });

  it("shows a learned word, and takes it back when asked", async () => {
    const entry = { id: "s", spoken: "Sonolect", replacement: "Sonolect" };
    useDesktopStore.setState({ dictionaryEntries: [entry] });
    useDesktopStore.setState({
      dictationSource: "hotkey",
      recordingState: "completed",
      dictationOutcome: { kind: "inserted", text: "Hello" },
    });
    useLearnedWords.setState({ words: [entry] });
    await settle();
    assert.equal(lastBubbleState().phase, "learned");
    assert.equal(lastBubbleState().detail, "Sonolect");

    bubbleSends("forget-words");
    await settle();
    assert.notEqual(lastBubbleState().phase, "learned");
    assert.deepEqual(useDesktopStore.getState().dictionaryEntries, []);

    // For who is asked first, it is a question.
    useLearnedWords.setState({ words: [entry], asks: true });
    await settle();
    assert.equal(lastBubbleState().phase, "learned");
    assert.equal(lastBubbleState().asks, true);
    bubbleSends("remember-words");
    await settle();
    assert.equal(lastBubbleState().phase, "learned");
    assert.equal(lastBubbleState().asks, undefined);
    assert.equal(useDesktopStore.getState().dictionaryEntries.length, 1);

    // Dismissed: the word stays, the bubble goes.
    useLearnedWords.setState({ words: [entry] });
    await settle();
    bubbleSends("cancel");
    await settle();
    assert.equal(lastBubbleState().phase, "idle");
    useLearnedWords.setState({ words: [] });
  });

  /** The commands that show, hide or move the bubble, in their order. */
  const moves = () =>
    invocations
      .filter(({ cmd }) => /^bubble_(show|hide|drag|drop|put)$/.test(cmd))
      .map(({ cmd, args }) =>
        [cmd.slice(7), args.height, args.keep, args.edge]
          .filter((part) => part !== undefined)
          .join(" "),
      );

  it("follows the hand, and says where the bubble went", async () => {
    capture("hotkey", "recording");
    await settle();
    assert.equal(lastBubbleState().movable, true);
    assert.equal(lastBubbleState().edge, "bottom");
    invocations.length = 0;

    bubbleSends("drag");
    bubbleSends("drop");
    await settle();
    // Not shown again: it is on its way to the edge.
    assert.deepEqual(moves(), ["drag", "drop true"]);
    assert.equal(lastBubbleState().edge, "left");
    assert.equal(useBubblePlace.getState().placement?.edge, null);

    invocations.length = 0;
    bubbleSends("drag");
    bubbleSends("drag-cancel");
    await settle();
    assert.deepEqual(moves(), ["drag", "drop false"]);

    invocations.length = 0;
    await putBubble({ edge: "top" });
    await settle();
    assert.deepEqual(moves(), ["put top", "show 92"]);
    assert.equal(lastBubbleState().edge, "top");
  });

  it("puts the bubble back in place when the screens change", async () => {
    capture("hotkey", "recording");
    await settle();
    invocations.length = 0;
    bubbleSends("screen-changed");
    await settle();
    assert.deepEqual(moves(), ["show 92"]);
  });

  it("opens a menu, not the app, on a right click", async () => {
    bubbleSends("menu");
    await settle();
    const opened = invocations.filter(({ cmd }) => /menu|open/.test(cmd));
    assert.deepEqual(
      opened.map(({ cmd }) => cmd),
      ["bubble_menu"],
    );
    assert.ok(Array.isArray(opened[0]?.args.items));
  });

  it("stays away for an hour, dictation or not", async () => {
    hideBubbleForAnHour();
    capture("hotkey", "recording");
    await settle();
    capture("hotkey", "uploading");
    await settle();
    assert.ok(!moves().some((move) => move.startsWith("show")), "hidden");
    assert.equal(lastBubbleState().phase, "transcribing");
    showBubbleAgain();
    await settle();
    assert.equal(moves().at(-1), "show 92");

    // Choosing when it is shown is asking to see it.
    hideBubbleForAnHour();
    await settle();
    assert.equal(moves().at(-1), "hide");
    saveBubbleVisibility("always");
    await settle();
    assert.equal(moves().at(-1), "show 92");
    assert.equal(useBubblePlace.getState().hiddenUntil, undefined);
    saveBubbleVisibility("dictating");
  });
});
