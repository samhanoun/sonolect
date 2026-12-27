import { strict as assert } from "node:assert";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import type { DictationSource } from "./dictationBubble";
import { rememberLast } from "./lastDictation";
import { practiseIn } from "./practice";
import { askIn } from "./questionField";
import { speaksToSonolect } from "./dictationBusy";
import { startPushToTalk, stopPushToTalk } from "./pushToTalk";
import { useNotesChanged } from "./notesChanged";
import { homeOf } from "./studioSave";
import {
  addedNow,
  completeCapture,
  takeBackNext,
  useDesktopStore,
} from "./store/appStore";
import { useDictationSettings } from "./dictationSettings";
import { useDictationNotice } from "./dictationNotices";
import { useLastDictation } from "./dictationSteps";
import { useLastNotices, watchNotices } from "./lastNotices";
import { useProviderStore } from "./providerSettings";
import { startWordLearning } from "./wordLearning";

/**
 * A dictation from the key press to the paste, with stand-ins for the
 * microphone, the audio context and the native commands. A command waits for
 * the test when it is held.
 */
const commands: string[] = [];
const held = new Map<string, Array<() => void>>();
let nextId = 1;
const callbacks = new Map<number, (value: unknown) => void>();
let partialHandler = 0;
let captures = 0;
/** What the speech engine hears in the next dictations. */
let heard = "Hello there.";
/** What the last paste was asked for. */
let pastedArgs: Record<string, unknown> = {};
/** The window the user is in. */
let front = 7;
/** What stands before the cursor there. */
let beforeCursor: string | undefined;
/** What the recorder says beside the text. */
let finishedWith: Record<string, unknown> = {};
/** How many samples each recording got. */
const recorded = new Map<string, number>();
let modelReady = true;
/** Whether a cancelled dictation is kept for an undo. */
let keepsCancelled = false;
/** What it was brought back with. */
let broughtBackWith: Record<string, unknown> = {};
/** What a failed one was tried again with. */
let retriedWith: Record<string, unknown> = {};
/** What the library was told of the last dictation. */
let keptResult: Record<string, unknown> = {};
/** What the program of the user's own answers. */
let programSays: unknown = null;
/** The last recording that was deleted. */
let deleted = "";
/** What the clipboard holds that may be read. */
let copied: string | null = null;
/** The commands that fail, and what they say. */
const failing = new Set<string>();
let failWith = "The recorder failed.";

const tauri = {
  transformCallback(callback: (value: unknown) => void) {
    callbacks.set(nextId, callback);
    return nextId++;
  },
  unregisterCallback: (id: number) => void callbacks.delete(id),
  async invoke(
    command: string,
    args: Record<string, unknown> = {},
    options?: { headers?: Record<string, string> },
  ) {
    if (command === "plugin:event|listen") {
      const handler = Number(args.handler);
      if (args.event === "capture-partial") partialHandler = handler;
      return handler;
    }
    if (command.startsWith("plugin:")) return undefined;
    if (command !== "capture_append") commands.push(command);
    if (/horse/.test(JSON.stringify(args))) toldTo.push(command);
    if (held.has(command))
      await new Promise<void>((resolve) => held.get(command)!.push(resolve));
    if (failing.has(command)) throw new Error(failWith);
    if (command === "capture_begin") {
      begunArgs = args;
      return `capture-${++captures}`;
    }
    if (command === "capture_append") {
      const id = options?.headers?.["x-sonolect-capture"] ?? "";
      const { byteLength } = args as unknown as ArrayBufferView;
      recorded.set(id, (recorded.get(id) ?? 0) + byteLength / 2);
      return 1000;
    }
    if (command === "local_model_status") return { ready: modelReady };
    if (command === "capture_finish") {
      return {
        text: heard,
        segments: [],
        captureId: args.id,
        ...finishedWith,
      };
    }
    if (command === "retry_local_capture") {
      retriedWith = args;
      return { text: heard, segments: [], ...finishedWith };
    }
    if (command === "clipboard_text") return copied;
    if (command === "delete_local_capture") deleted = String(args.id);
    if (command === "own_program_run") return programSays;
    if (command === "save_dictation_result")
      keptResult = args.result as Record<string, unknown>;
    if (command === "capture_cancel") return keepsCancelled && args.undo;
    if (command === "capture_cancel_undo") {
      broughtBackWith = args;
      return { text: heard, segments: [], captureId: args.id };
    }
    if (command === "dictation_target_remember")
      return { id: front, window: front, app: appInFront };
    // Without a wish for the text, only a password field is named.
    if (command === "cursor_text" && (passwordField || args.text === false))
      return {
        before: "",
        after: "",
        selected: "",
        oneLine: false,
        password: true,
        secret: passwordField,
        window: front,
      };
    if (command === "cursor_text" && beforeCursor !== undefined)
      return {
        before: beforeCursor,
        after: "",
        selected: "",
        oneLine: false,
        password: false,
        window: front,
      };
    if (command === "insert_text_into_active_app") {
      pastedArgs = args;
      return { ok: true, method: "native-insert", status: "Inserted." };
    }
    return undefined;
  },
};

let begunArgs: Record<string, unknown> = {};
let passwordField = false;
/** The commands that got to know the password. */
const toldTo: string[] = [];

let appInFront: object | null = null;

const hold = (command: string) => held.set(command, []);
function release(command: string) {
  const waiting = held.get(command) ?? [];
  held.delete(command);
  waiting.forEach((resume) => resume());
}

const node = () => ({ connect() {}, disconnect() {} });
/** An audio context whose worklet sends a block as soon as it is connected. */
class FakeAudioContext {
  sampleRate = 16000;
  state = "running";
  destination = node();
  audioWorklet = { addModule: async () => undefined };
  createMediaStreamSource = node;
  createGain = () => ({ ...node(), gain: { value: 1 } });
  createScriptProcessor = () => ({ ...node(), onaudioprocess: null });
  resume = async () => undefined;
  async close() {
    this.state = "closed";
  }
}
/** How loud whoever speaks is. */
let loudness = 0.1;
let speak: () => void = () => undefined;
class FakeWorkletNode {
  port = {
    onmessage: null as ((event: { data: unknown }) => void) | null,
    postMessage: (message: string) => {
      if (message === "flush") this.port.onmessage?.({ data: "flushed" });
    },
  };
  constructor() {
    speak = () =>
      this.port.onmessage?.({ data: new Float32Array(1024).fill(loudness) });
    setTimeout(speak, 0);
  }
  connect() {}
  disconnect() {}
}

const pause = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(what: string, check: () => boolean) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (check()) return;
    await pause();
  }
  assert.fail(`timed out waiting for ${what}`);
}
const state = () => useDesktopStore.getState();
const recording = () =>
  waitFor("the recording", () => state().recordingState === "recording");
const count = (command: string) =>
  commands.filter((name) => name === command).length;

describe("a dictation from the key press to the paste", () => {
  const globals = globalThis as unknown as Record<string, unknown>;
  let openMicrophones = 0;
  /** What the browser was asked for. */
  let askedFor: MediaTrackConstraints = {};
  /** The microphone opened last. */
  let microphone = { enabled: true, stop: () => undefined as void };
  /** The recorder of the web view ends by itself. */
  let endRecorder = () => undefined as void;

  before(() => {
    // The stand-in never falls silent: nothing is waited for at the end.
    useDictationSettings.setState({ tailMs: 0 });
    globals.window = globalThis;
    globals.__TAURI_INTERNALS__ = tauri;
    globals.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener: () => undefined,
    };
    globals.AudioContext = FakeAudioContext;
    globals.AudioWorkletNode = FakeWorkletNode;
    globals.MediaRecorder = class {
      static isTypeSupported = () => true;
      state = "inactive";
      onstop: () => void = () => undefined;
      start() {
        this.state = "recording";
        endRecorder = () => this.stop();
      }
      stop() {
        this.state = "inactive";
        setTimeout(() => this.onstop(), 0);
      }
    };
    Object.defineProperty(globalThis.navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async ({ audio }: MediaStreamConstraints) => {
          askedFor = typeof audio === "object" ? audio : {};
          openMicrophones += 1;
          const track = {
            enabled: true,
            stop: () => void (openMicrophones -= 1),
          };
          microphone = track;
          return {
            getTracks: () => [track],
            getAudioTracks: () => [],
          };
        },
      },
    });
  });

  after(() => {
    for (const name of [
      "window",
      "__TAURI_INTERNALS__",
      "__TAURI_EVENT_PLUGIN_INTERNALS__",
      "AudioContext",
      "AudioWorkletNode",
      "MediaRecorder",
    ])
      delete globals[name];
  });

  beforeEach(() => {
    commands.length = 0;
    held.clear();
    failing.clear();
    openMicrophones = 0;
    keepsCancelled = false;
    state().forgetCancelled();
    state().forgetFailed([state().failed?.captureId ?? ""]);
    useDesktopStore.setState({
      recordingState: "idle",
      transcript: "",
      transcriptSegments: [],
      liveTranscript: "",
      voiceError: undefined,
      dictationOutcome: undefined,
      queuedCapture: undefined,
    });
  });

  const start = (source: DictationSource = "hotkey") =>
    void state().startVoiceCapture(source);
  const pasted = () =>
    waitFor("the paste", () => state().dictationOutcome?.kind === "inserted");

  it("transcribes a phrase whose key was let go while the recorder was starting", async () => {
    hold("capture_begin");
    start();
    await waitFor("the recorder", () => count("capture_begin") === 1);
    await pause(320);
    assert.ok(speaksToSonolect(state()));
    state().stopVoiceCapture();
    assert.equal(state().recordingState, "requesting-permission");
    // A call that is recorded hears the user again from here on.
    const heardByCall: boolean[] = [];
    const watch = useDesktopStore.subscribe((now) => {
      // For a moment it is "recording", and stopped in the same breath.
      if (now.recordingState !== "recording")
        heardByCall.push(!speaksToSonolect(now));
    });
    release("capture_begin");
    await pasted();
    watch();
    assert.ok(heardByCall.length > 0 && heardByCall.every(Boolean));
    assert.equal(count("capture_finish"), 1);
    assert.equal(count("capture_cancel"), 0);
    assert.equal(openMicrophones, 0);
  });

  it("listens to the end of the last word, and tells a call so", async () => {
    useDictationSettings.setState({ tailMs: 80 });
    try {
      start();
      await recording();
      state().stopVoiceCapture();
      assert.equal(state().recordingState, "uploading");
      assert.ok(speaksToSonolect(state()));
      hold("capture_finish");
      await waitFor("the last word", () => !speaksToSonolect(state()));
      // The text is still to come.
      assert.equal(state().recordingState, "uploading");
      await waitFor("the end", () => count("capture_finish") === 1);
      release("capture_finish");
      await pasted();
    } finally {
      useDictationSettings.setState({ tailMs: 0 });
    }
  });

  it("knows afterwards how long each step took, and tells the log no word", async () => {
    let logged: unknown;
    const { invoke } = tauri;
    tauri.invoke = async (command, args, options) => {
      if (command === "diagnostics_steps") logged = args;
      return await invoke(command, args, options);
    };
    try {
      start();
      await recording();
      await pause(30);
      hold("capture_finish");
      state().stopVoiceCapture();
      await waitFor("the end", () => count("capture_finish") === 1);
      await pause(40);
      release("capture_finish");
      await pasted();
      const { last } = useLastDictation.getState();
      assert.equal(last?.ended, "inserted");
      assert.deepEqual(
        last.steps.map(({ step }) => step),
        ["microphone", "speaking", "lastWord", "speechModel", "rules", "paste"],
      );
      const took = Object.fromEntries(
        last.steps.map(({ step, ms }) => [step, ms]),
      );
      assert.ok(took.speaking! >= 25, JSON.stringify(took));
      assert.ok(took.speechModel! >= 30, JSON.stringify(took));
      await waitFor("the log", () => logged !== undefined);
      assert.deepEqual(logged, {
        ended: "inserted",
        steps: last.steps.map(({ step, ms }) => [step, ms]),
      });
      assert.ok(!/hello/i.test(JSON.stringify(logged)));
    } finally {
      tauri.invoke = invoke;
    }
  });

  it("gives the text to a field to practise in, and pastes nothing", async () => {
    globals.document = { hasFocus: () => true };
    const said: string[] = [];
    const stop = practiseIn((text) => said.push(text));
    start();
    await recording();
    // The dictation belongs to the field it was started in.
    stop();
    state().stopVoiceCapture();
    await pasted();
    delete globals.document;
    // With the space after it, as in another app.
    assert.deepEqual(said, ["Hello there. "]);
    assert.equal(count("dictation_target_remember"), 0);
    assert.equal(count("cursor_text"), 0);
    assert.equal(count("insert_text_into_active_app"), 0);
  });

  describe("into a password field", () => {
    const { cleanupLevel, textModel, translateTo, keepOnClipboard } =
      useDictationSettings.getState();
    let stopNotices = () => {};
    afterEach(() => stopNotices());
    beforeEach(() => {
      passwordField = true;
      heard = "Correct horse battery staple.";
      pastedArgs = {};
      toldTo.length = 0;
      useLastDictation.setState({ last: undefined });
      useLastNotices.setState({ notices: [] });
      stopNotices = watchNotices();
      useDictationSettings.setState({
        cleanupLevel: "light",
        textModel: "writer.gguf",
        translateTo: "fr",
        keepOnClipboard: true,
      });
    });
    after(() => {
      passwordField = false;
      heard = "Hello there.";
      finishedWith = {};
      useDictationSettings.setState({
        cleanupLevel,
        textModel,
        translateTo,
        keepOnClipboard,
      });
    });
    /** Neither a time in the log, nor a notice to look up later. */
    const isNowhere = () => {
      assert.equal(useLastDictation.getState().last, undefined);
      assert.deepEqual(useLastNotices.getState().notices, []);
      assert.equal(count("diagnostics_steps"), 0);
    };
    const leavesNothing = () => {
      isNowhere();
      assert.match(String(pastedArgs.text), /^Correct horse battery staple/);
      // No text model, no program and no library.
      assert.deepEqual(toldTo, ["insert_text_into_active_app"]);
      const { transcript, voiceCapture, liveTranscript, dictationOutcome } =
        state();
      assert.ok(
        !/horse/.test(
          JSON.stringify([
            transcript,
            voiceCapture,
            liveTranscript,
            dictationOutcome,
          ]),
        ),
      );
    };

    it("is pasted, and leaves nothing behind", async () => {
      const last = rememberLast();
      const before = last.text();
      const stopLearning = startWordLearning();
      // As the native side answers for such a recording.
      finishedWith = { captureId: undefined, notKept: true };
      start();
      await recording();
      assert.equal(state().dictationSecret, true);
      assert.equal(begunArgs.secret, true);
      callbacks.get(partialHandler)?.({
        payload: {
          captureId: `capture-${captures}`,
          segments: [{ startMs: 0, endMs: 900, text: "Correct horse" }],
        },
      });
      assert.equal(state().liveTranscript, "", "not shown either");
      state().stopVoiceCapture();
      await pasted();
      leavesNothing();
      assert.deepEqual(state().dictationOutcome, {
        kind: "inserted",
        text: "",
        secret: true,
        note: "Nothing of it was kept.",
      });
      assert.equal(last.text(), before, "it is not the last dictation");
      last.stop();
      stopLearning();

      // The next one is a dictation again.
      passwordField = false;
      finishedWith = {};
      state().resetVoiceCapture();
      start();
      await recording();
      assert.equal(state().dictationSecret, false);
      assert.equal("secret" in begunArgs, false);
      state().stopVoiceCapture();
      await pasted();
    });

    it("is one too when the user goes there while they speak", async () => {
      const { pasteWhere } = useDictationSettings.getState();
      useDictationSettings.setState({ pasteWhere: "current" });
      passwordField = false;
      finishedWith = {};
      hold("capture_finish");
      start();
      await recording();
      assert.equal("secret" in begunArgs, false);
      passwordField = true;
      state().stopVoiceCapture();
      await waitFor("the end", () => count("capture_secret") === 1);
      assert.equal(state().dictationSecret, true);
      release("capture_finish");
      await pasted();
      leavesNothing();
      // Should it have been saved in that moment, it goes again.
      assert.equal(deleted, `capture-${captures}`);
      useDictationSettings.setState({ pasteWhere });
    });

    it("gets nothing that was translated before the user went there", async () => {
      const { pasteWhere } = useDictationSettings.getState();
      useDictationSettings.setState({ pasteWhere: "current" });
      passwordField = false;
      finishedWith = { inEnglish: true };
      start();
      await recording();
      passwordField = true;
      const before = count("insert_text_into_active_app");
      state().stopVoiceCapture();
      await waitFor("the end", () => state().dictationOutcome !== undefined);
      const { dictationOutcome: outcome } = state();
      assert.equal(outcome?.kind, "error");
      assert.match(
        outcome?.kind === "error" ? outcome.message : "",
        /translated/,
      );
      assert.equal(count("insert_text_into_active_app"), before);
      assert.equal(state().voiceCapture, undefined);
      isNowhere();
      useDictationSettings.setState({ pasteWhere });
    });

    it("is refused where its sound would go through a file", async () => {
      // The page gets no samples: the recorder of the web view would be next.
      const { AudioContext } = globals;
      globals.AudioContext = class {
        constructor() {
          throw new Error("no samples");
        }
      };
      const refused = async () => {
        await waitFor("the error", () => state().recordingState === "error");
        assert.equal(state().voiceError, "error.recordingError");
        assert.equal(count("transcribe_audio"), 0);
        assert.equal(openMicrophones, 0);
        isNowhere();
        state().resetVoiceCapture();
      };
      start();
      await refused();
      // The user goes into such a field while they speak.
      const { pasteWhere } = useDictationSettings.getState();
      useDictationSettings.setState({ pasteWhere: "current" });
      passwordField = false;
      start();
      await recording();
      passwordField = true;
      state().stopVoiceCapture();
      await refused();
      // The microphone is unplugged there: nobody stopped the recording.
      passwordField = false;
      start();
      await recording();
      passwordField = true;
      endRecorder();
      await refused();
      useDictationSettings.setState({ pasteWhere });
      globals.AudioContext = AudioContext;
    });

    it("is not kept for a retry, or to be brought back", async () => {
      failing.add("capture_finish");
      failWith = "The speech engine stopped.";
      start();
      await recording();
      state().stopVoiceCapture();
      await waitFor("the error", () => state().recordingState === "error");
      assert.equal(state().voiceError, "The speech engine stopped.");
      failing.clear();

      state().resetVoiceCapture();
      keepsCancelled = true;
      start();
      await recording();
      await pause(320);
      state().cancelVoiceCapture();
      assert.equal(state().cancelled, undefined);
    });
  });

  describe("that failed", () => {
    /** Speaks, and the speech engine stops. */
    const failed = async () => {
      failing.add("capture_finish");
      failWith = "The speech engine stopped.";
      start();
      await recording();
      state().stopVoiceCapture();
      await waitFor("the error", () => state().recordingState === "error");
      failing.clear();
      assert.equal(state().failed?.captureId, `capture-${captures}`);
    };

    it("is tried again, and pasted into the app in front", async () => {
      await failed();
      front = 9;
      state().retryFailed();
      assert.equal(state().recordingState, "uploading");
      // There are no last words to wait for.
      assert.equal(state().hearsLastWords, false);
      await pasted();
      assert.equal(retriedWith.id, `capture-${captures}`);
      assert.equal((pastedArgs.options as { target: number }).target, 9);
      assert.equal(count("save_dictation_result"), 1);
      assert.equal(count("delete_local_capture"), 0);
      assert.equal(state().failed, undefined);
      assert.equal(state().voiceError, undefined);
      front = 7;
    });

    it("can fail again, and waits on", async () => {
      await failed();
      failing.add("retry_local_capture");
      state().retryFailed();
      await waitFor("the error", () => state().recordingState === "error");
      assert.equal(state().failed?.captureId, `capture-${captures}`);
      assert.equal(count("insert_text_into_active_app"), 0);
      // Deleted in the library meanwhile, it is not offered any more.
      failWith = "This recording is no longer in your library.";
      state().retryFailed();
      await waitFor("the error", () => state().recordingState === "error");
      assert.equal(state().failed, undefined);
      assert.match(String(state().voiceError), /no longer in your library/);
    });

    it("waits on when nothing was heard in it", async () => {
      await failed();
      const said = heard;
      heard = "";
      state().retryFailed();
      await waitFor("the end", () => Boolean(state().dictationOutcome));
      heard = said;
      assert.equal(state().dictationOutcome?.kind, "empty");
      assert.equal(count("insert_text_into_active_app"), 0);
      assert.equal(state().failed?.captureId, `capture-${captures}`);
      state().retryFailed();
      await pasted();
      assert.equal(state().failed, undefined);
    });

    it("is not offered any more once its time was over", async () => {
      await failed();
      failing.add("retry_local_capture");
      failWith = "The audio of this recording is no longer on this device.";
      state().retryFailed();
      await waitFor("the error", () => state().recordingState === "error");
      assert.equal(state().failed, undefined);
      assert.match(String(state().voiceError), /no longer on this device/);
      assert.doesNotMatch(String(state().voiceError), /in your Library/);
    });

    it("goes nowhere online once the user has chosen Local only", async () => {
      const { preferences } = useProviderStore.getState();
      const stt = { provider: "openai", model: "small" } as const;
      useProviderStore.setState({ preferences: { ...preferences, stt } });
      useDesktopStore.setState({ privacyLevel: "cloud" });
      await failed();
      hold("retry_local_capture");
      state().retryFailed();
      await waitFor("the try", () => count("retry_local_capture") === 1);
      assert.ok(count("set_online_enabled"), "the first one may");
      state().cancelVoiceCapture();
      // The next one waits for the end of this one, and the user changes
      // their mind meanwhile.
      state().retryFailed();
      useDesktopStore.setState({ privacyLevel: "local" });
      const asked = count("set_online_enabled");
      release("retry_local_capture");
      await pasted();
      assert.equal(count("retry_local_capture"), 2);
      assert.equal(retriedWith.provider, undefined);
      assert.equal(count("set_online_enabled"), asked);
      useProviderStore.setState({ preferences });
    });

    it("can be given up again while the try before it still ends", async () => {
      await failed();
      hold("retry_local_capture");
      state().retryFailed();
      await waitFor("the try", () => count("retry_local_capture") === 1);
      state().cancelVoiceCapture();
      state().retryFailed();
      assert.equal(state().recordingState, "uploading");
      await pause(20);
      // Sent now, it would wait where nothing could stop it.
      assert.equal(count("retry_local_capture"), 1);
      state().cancelVoiceCapture();
      release("retry_local_capture");
      await pause(20);
      assert.equal(count("retry_local_capture"), 1);
      assert.equal(count("insert_text_into_active_app"), 0);
      assert.equal(state().recordingState, "idle");
    });

    it("is told from what goes wrong after it", async () => {
      await failed();
      const older = `capture-${captures}`;
      assert.equal(state().errorOf, older);
      // Another one does not even begin. The older one still waits.
      failing.add("capture_begin");
      failWith = "The recorder failed.";
      start();
      await waitFor("the start", () => count("capture_begin") === 2);
      await waitFor("the error", () => state().recordingState === "error");
      failing.clear();
      assert.equal(state().failed?.captureId, older);
      assert.equal(state().errorOf, undefined);
    });

    it("stays in the library when the second try is cancelled", async () => {
      await failed();
      keepsCancelled = true;
      hold("retry_local_capture");
      state().retryFailed();
      await waitFor("the try", () => count("retry_local_capture") === 1);
      state().cancelVoiceCapture();
      assert.equal(state().recordingState, "idle");
      release("retry_local_capture");
      await pause(20);
      assert.equal(count("insert_text_into_active_app"), 0);
      assert.equal(count("delete_local_capture"), 0);
      // Told to stop: at its end, it would go as a dictation goes.
      assert.equal(count("capture_cancel"), 1);
      // The recording is there, and nothing says that it was thrown away.
      assert.equal(state().cancelled, undefined);
    });

    it("leaves the library too, where nothing of a dictation stays", async () => {
      await failed();
      finishedWith = { notKept: true };
      const { version } = useNotesChanged.getState();
      state().retryFailed();
      await pasted();
      finishedWith = {};
      assert.equal(retriedWith.dictation, true);
      assert.equal(count("insert_text_into_active_app"), 1);
      // The native side removed it: nothing is written to it any more.
      assert.equal(count("save_dictation_result"), 0);
      assert.equal(count("delete_local_capture"), 0);
      assert.equal(useNotesChanged.getState().version, version + 1);
      assert.equal(state().failed, undefined);
    });

    it("is not deleted for the password field that is in front now", async () => {
      await failed();
      passwordField = true;
      state().retryFailed();
      await pasted();
      passwordField = false;
      assert.equal(count("delete_local_capture"), 0);
      assert.equal(count("save_dictation_result"), 1);
    });

    it("is not offered when it holds nothing, or was deleted", async () => {
      failing.add("capture_finish");
      failWith = "No audio was recorded.";
      start();
      await recording();
      state().stopVoiceCapture();
      await waitFor("the error", () => state().recordingState === "error");
      failing.clear();
      assert.equal(state().failed, undefined);
      commands.length = 0;
      await failed();
      state().forgetFailed(["another"]);
      assert.ok(state().failed);
      state().forgetFailed([`capture-${captures}`]);
      state().retryFailed();
      assert.equal(count("retry_local_capture"), 0);
    });
  });

  describe("that was cancelled", () => {
    /** Speaks long enough for a dictation, and cancels it. */
    const cancelled = async () => {
      keepsCancelled = true;
      start();
      await recording();
      await pause(320);
      state().cancelVoiceCapture();
      assert.equal(state().recordingState, "idle");
      assert.ok(state().cancelled);
      await waitFor("the cancel", () => count("capture_cancel") === 1);
      await waitFor("the microphone", () => openMicrophones === 0);
    };

    it("comes back with its text, in the window it was started for", async () => {
      useDictationSettings.setState({ pasteWhere: "current" });
      front = 7;
      await cancelled();
      // The click on Undo led elsewhere.
      front = 9;
      state().undoCancel();
      assert.equal(state().cancelled, undefined);
      assert.equal(state().recordingState, "uploading");
      assert.ok(!speaksToSonolect(state()));
      await pasted();
      assert.match(String(broughtBackWith.id), /^capture-/);
      assert.equal((pastedArgs.options as { target: number }).target, 7);
      assert.equal(count("save_dictation_result"), 1);
      assert.equal(count("capture_cancel_over"), 0);
      assert.equal(count("delete_local_capture"), 0);
      front = 7;
      useDictationSettings.setState({ pasteWhere: "start" });
    });

    it("goes for good once nobody wants it back, or at the next one", async () => {
      await cancelled();
      state().forgetCancelled();
      assert.equal(state().cancelled, undefined);
      await waitFor("the end", () => count("capture_cancel_over") === 1);
      state().undoCancel();
      assert.equal(state().recordingState, "idle", "it is too late");

      commands.length = 0;
      await cancelled();
      start();
      assert.equal(state().cancelled, undefined);
      await waitFor("the end", () => count("capture_cancel_over") === 1);
      await recording();
      state().cancelVoiceCapture({ undo: false });
      assert.equal(state().cancelled, undefined);
      assert.equal(count("capture_cancel_undo"), 0);
    });

    it("comes back too when its text was being made", async () => {
      keepsCancelled = true;
      start();
      await recording();
      hold("capture_finish");
      state().stopVoiceCapture();
      state().cancelVoiceCapture();
      assert.ok(state().cancelled);
      state().undoCancel();
      await pasted();
      assert.equal(count("capture_cancel_undo"), 1);
      // What was still going on ends without a text, and takes nothing along.
      failing.add("capture_finish");
      release("capture_finish");
      await pause();
      assert.equal(count("delete_local_capture"), 0);
      assert.equal(state().dictationOutcome?.kind, "inserted");
    });

    it("shows the text again that was as good as made", async () => {
      start();
      await recording();
      hold("capture_finish");
      state().stopVoiceCapture();
      state().cancelVoiceCapture();
      state().undoCancel();
      release("capture_finish");
      await pasted();
      assert.equal(count("capture_cancel_undo"), 0);
      assert.equal(count("delete_local_capture"), 0);
    });

    it("can be cancelled and brought back again", async () => {
      await cancelled();
      hold("capture_cancel_undo");
      state().undoCancel();
      await waitFor("the work", () => count("capture_cancel_undo") === 1);
      state().cancelVoiceCapture();
      assert.ok(state().cancelled);
      release("capture_cancel_undo");
      await waitFor("the cancel", () => count("capture_cancel") === 2);
      state().undoCancel();
      await pasted();
      assert.equal(count("capture_cancel_undo"), 2);
      assert.equal(count("insert_text_into_active_app"), 1);
    });

    it("is not offered back when it was not kept", async () => {
      start();
      await recording();
      await pause(320);
      state().cancelVoiceCapture();
      await waitFor("the answer", () => state().cancelled === undefined);
      assert.equal(count("capture_cancel_over"), 0);
    });

    it("leaves nothing of a try of the first steps", async () => {
      globals.document = { hasFocus: () => true };
      const stop = practiseIn(() => undefined);
      start();
      await recording();
      await pause(320);
      state().cancelVoiceCapture();
      stop();
      delete globals.document;
      assert.equal(state().cancelled, undefined);
    });
  });

  describe("a question to the assistant", () => {
    const questions: string[] = [];
    let partly: boolean | undefined;
    let warmed = 0;
    const place = {
      target: Promise.resolve(undefined),
      atStart: Promise.resolve(undefined),
      ask: (question: string, partMissing?: boolean) => {
        questions.push(question);
        partly = partMissing;
      },
      warm: () => void (warmed += 1),
    };
    const ask = () => state().startVoiceCapture("hotkey", false, place);
    const leftNothing = async (captureId: string) => {
      await waitFor("the end", () => count("delete_local_capture") === 1);
      assert.equal(deleted, captureId);
      assert.equal(count("insert_text_into_active_app"), 0);
      assert.equal(count("save_dictation_result"), 0);
    };
    beforeEach(() => {
      questions.length = warmed = 0;
      heard = "How far is love lace from here?";
    });
    after(() => {
      heard = "Hello there.";
    });

    it("goes to the assistant, and nowhere else", async () => {
      useDesktopStore.setState({
        dictionaryEntries: [
          { id: "1", spoken: "love lace", replacement: "Lovelace" },
        ],
      });
      void ask();
      await recording();
      assert.equal(state().dictationAsks, true);
      assert.equal(begunArgs.forget, true);
      state().stopVoiceCapture();
      await waitFor("the outcome", () => Boolean(state().dictationOutcome));
      // By the rules of the user, but by no program of theirs and no model.
      assert.deepEqual(questions, ["How far is Lovelace from here?"]);
      assert.equal(state().dictationOutcome?.kind, "asked");
      assert.equal(count("own_program_run"), 0);
      assert.equal(count("text_engine_run"), 0);
      assert.equal(state().transcript, "");
      await leftNothing(String(begunArgs.id ?? `capture-${captures}`));
      useDesktopStore.setState({ dictionaryEntries: [] });
      // The next dictation is one again.
      state().resetVoiceCapture();
      start();
      await recording();
      assert.equal(state().dictationAsks, false);
      assert.equal("forget" in begunArgs, false);
      state().stopVoiceCapture();
      await pasted();
      assert.equal(questions.length, 1);
    });

    it("is spared what is only for dictations", async () => {
      const { spokenEnter, learnWords, appRules } =
        useDictationSettings.getState();
      useDictationSettings.setState({
        spokenEnter: true,
        learnWords: "learn",
        appRules: [
          { exe: "editor.exe", name: "Editor", method: "auto", enter: "enter" },
        ],
      });
      state().addSnippet("my address", "1 Main Street, {clipboard}");
      const last = rememberLast();
      last.stop();
      const stopLearning = startWordLearning();
      heard = "What does my address say about me? Press enter.";
      void ask();
      await recording();
      state().stopVoiceCapture();
      await waitFor("the outcome", () => Boolean(state().dictationOutcome));
      assert.deepEqual(questions, [heard]);
      await leftNothing(`capture-${captures}`);
      assert.equal(count("clipboard_text"), 0);
      assert.equal(count("own_program_run"), 0);
      // It is not the last dictation, and nobody follows what becomes of it.
      const after = rememberLast();
      assert.equal(after.text(), last.text());
      assert.notEqual(after.text(), heard);
      assert.equal(count("cursor_text"), 0);
      after.stop();
      stopLearning();
      state().setSnippets([]);
      useDictationSettings.setState({ spokenEnter, learnWords, appRules });
    });

    it("is not asked when nothing was said", async () => {
      heard = " ";
      void ask();
      await recording();
      state().stopVoiceCapture();
      await waitFor("the outcome", () => Boolean(state().dictationOutcome));
      assert.equal(state().dictationOutcome?.kind, "empty");
      assert.deepEqual(questions, []);
    });

    it("leaves no recording behind when it could not be understood", async () => {
      failing.add("capture_finish");
      void ask();
      await recording();
      state().stopVoiceCapture();
      await waitFor("the failure", () => state().recordingState === "error");
      assert.equal(state().voiceError, failWith);
      await leftNothing(`capture-${captures}`);
    });

    it("can be cancelled, and brought back", async () => {
      keepsCancelled = true;
      void ask();
      await recording();
      await pause(320);
      state().cancelVoiceCapture();
      assert.ok(state().cancelled);
      state().undoCancel();
      assert.equal(state().dictationAsks, true);
      await waitFor("the question", () => questions.length === 1);
      await leftNothing(`capture-${captures}`);
    });

    it("can be brought back from its transcription too", async () => {
      keepsCancelled = true;
      void ask();
      await recording();
      await pause(320);
      hold("capture_finish");
      state().stopVoiceCapture();
      await waitFor("the end", () => count("capture_finish") === 1);
      state().cancelVoiceCapture();
      assert.deepEqual(questions, []);
      state().undoCancel();
      await waitFor("the question", () => questions.length === 1);
      // What the first try still says is not asked a second time.
      release("capture_finish");
      await leftNothing(`capture-${captures}`);
      assert.equal(questions.length, 1);
    });

    it("waits for the dictation before it", async () => {
      start();
      await recording();
      hold("capture_finish");
      state().stopVoiceCapture();
      state().queueCapture("hotkey", { expires: true, place });
      assert.equal(state().queuedAsks, true);
      assert.equal(state().dictationAsks, false);
      // The model for it would push out the one that cleans up this text.
      await pause(20);
      assert.equal(warmed, 0);
      release("capture_finish");
      await waitFor("the next recording", () => count("capture_begin") === 2);
      assert.equal(count("insert_text_into_active_app"), 1);
      await recording();
      assert.equal(warmed, 1);
      assert.equal(state().dictationAsks, true);
      assert.equal(state().queuedAsks, false);
      state().stopVoiceCapture();
      await waitFor("the question", () => questions.length === 1);
    });

    /** The two ways to begin a normal dictation. */
    const presses = [
      () => state().toggleRecording("hotkey"),
      () => startPushToTalk("hotkey"),
    ];

    it("is not taken for the dictation that is wanted while it waits", async () => {
      for (const press of presses) {
        commands.length = questions.length = 0;
        state().resetVoiceCapture();
        start();
        await recording();
        hold("capture_finish");
        state().stopVoiceCapture();
        state().queueCapture("hotkey", { expires: true, place });
        await pause(320);
        state().finishQueuedCapture();
        await pause();
        assert.equal(state().queuedEnded, true);
        press();
        await pause();
        speak();
        // It is said, and what is spoken now does not go into the question.
        assert.equal(
          useDictationNotice.getState().notice?.code,
          "questionFirst",
        );
        assert.equal(state().queuedEnded, true);
        stopPushToTalk();
        release("capture_finish");
        await waitFor("the question", () => questions.length === 1);
        assert.equal(count("capture_begin"), 2);
        assert.equal(count("insert_text_into_active_app"), 1);
        await waitFor("the end", () => count("delete_local_capture") === 1);
        assert.equal(recorded.get(`capture-${captures}`), 1024);
      }
    });

    it("does not take over the dictation that waits", async () => {
      start();
      await recording();
      hold("capture_finish");
      state().stopVoiceCapture();
      state().toggleRecording("hotkey");
      await pause(320);
      state().finishQueuedCapture();
      state().queueCapture("hotkey", { expires: true, place });
      assert.equal(state().queuedAsks, false);
      assert.equal(state().queuedEnded, true);
      release("capture_finish");
      await waitFor(
        "both texts",
        () => count("insert_text_into_active_app") === 2,
      );
      assert.deepEqual(questions, []);
    });

    it("ends by itself when a dictation is wanted before it has started", async () => {
      for (const press of presses) {
        commands.length = questions.length = 0;
        state().resetVoiceCapture();
        hold("capture_begin");
        void ask();
        await waitFor("the recorder", () => count("capture_begin") === 1);
        await pause(320);
        state().stopVoiceCapture();
        press();
        assert.equal(state().dictationAsks, true, "it is still a question");
        assert.equal(microphone.enabled, false, "that hears nothing more");
        release("capture_begin");
        await waitFor("the question", () => questions.length === 1);
        await recording();
        assert.equal(state().dictationAsks, false);
        assert.equal(count("capture_begin"), 2);
        await pause(320);
        state().stopVoiceCapture();
        await pasted();
        assert.equal(questions.length, 1);
        assert.equal(count("insert_text_into_active_app"), 1);
      }
    });

    it("follows a dictation that has not started, and leaves it alone", async () => {
      hold("capture_begin");
      start();
      await waitFor("the recorder", () => count("capture_begin") === 1);
      await pause(320);
      state().stopVoiceCapture();
      assert.ok(!speaksToSonolect(state()));
      void ask();
      assert.ok(speaksToSonolect(state()), "the question is spoken already");
      assert.equal(state().dictationAsks, false);
      release("capture_begin");
      await waitFor("the next one", () => count("capture_begin") === 2);
      assert.equal(count("insert_text_into_active_app"), 1);
      await recording();
      assert.equal(state().dictationAsks, true);
      await pause(320);
      state().stopVoiceCapture();
      await waitFor("the question", () => questions.length === 1);
    });

    it("goes on when the key after it was not meant to dictate", async () => {
      hold("capture_begin");
      void ask();
      await waitFor("the recorder", () => count("capture_begin") === 1);
      await pause(320);
      state().stopVoiceCapture();
      startPushToTalk("hotkey");
      assert.ok(speaksToSonolect(state()));
      assert.equal(takeBackNext(), true);
      assert.ok(!speaksToSonolect(state()));
      assert.equal(takeBackNext(), false);
      release("capture_begin");
      await waitFor("the question", () => questions.length === 1);
      await leftNothing(`capture-${captures}`);
      assert.equal(count("capture_begin"), 1);
      assert.equal(state().queuedCapture, undefined);
    });

    it("is what is dictated while the cursor is in its field", async () => {
      const leave = askIn(() => place);
      start();
      await recording();
      assert.equal(state().dictationAsks, true);
      leave();
      state().stopVoiceCapture();
      await waitFor("the question", () => questions.length === 1);
      await leftNothing(`capture-${captures}`);
      assert.equal(count("dictation_target_remember"), 0);
    });

    it("tells its window when a part of it is missing", async () => {
      finishedWith = { problem: "The disk is slow." };
      const { toasts } = state();
      useDictationNotice.setState({ notice: undefined });
      void ask();
      await recording();
      state().stopVoiceCapture();
      await waitFor("the question", () => questions.length === 1);
      await leftNothing(`capture-${captures}`);
      finishedWith = {};
      assert.equal(partly, true);
      // There is no recording in the library to look at.
      assert.equal(useDictationNotice.getState().notice, undefined);
      assert.deepEqual(state().toasts, toasts);
    });
  });

  it("reads the clipboard only for a snippet that asks for it", async () => {
    useDesktopStore.setState({
      snippets: [
        { id: "1", trigger: "my quote", body: "“{{clipboard}}” {{cursor}}!" },
        { id: "2", trigger: "goodbye", body: "Yours, Ada" },
      ],
    });
    const dictated = async (said: string) => {
      heard = said;
      commands.length = 0;
      state().resetVoiceCapture();
      start();
      await recording();
      state().stopVoiceCapture();
      await pasted();
    };
    copied = "Well said.";
    keptResult = {};
    await dictated("My quote.");
    assert.equal(count("clipboard_text"), 1);
    assert.equal(pastedArgs.text, "“Well said.” !");
    assert.equal((pastedArgs.options as { cursorBack?: number }).cursorBack, 1);
    // It is pasted, and not kept.
    await waitFor("the library", () => Boolean(keptResult.finalText));
    assert.equal(keptResult.finalText, "“{{clipboard}}” !");
    assert.equal(state().transcript.includes("Well said."), false);
    await dictated("Goodbye.");
    assert.equal(count("clipboard_text"), 0);
    assert.equal(pastedArgs.text, "Yours, Ada");
    assert.equal("cursorBack" in (pastedArgs.options as object), false);
    // A program of the user's own got it as it was pasted: the library keeps
    // the text from before it, and says nothing of a program.
    copied = "Well said.";
    programSays = { how: "text", what: "WELL SAID." };
    keptResult = {};
    await dictated("My quote.");
    assert.equal(pastedArgs.text, "WELL SAID.");
    await waitFor("the library", () => Boolean(keptResult.finalText));
    assert.equal(keptResult.finalText, "“{{clipboard}}” !");
    assert.equal("byProgram" in keptResult, false);
    // Any other text is kept as it was pasted, with who changed it.
    programSays = { how: "text", what: "SEE YOU." };
    keptResult = {};
    await dictated("See you.");
    await waitFor("the library", () => Boolean(keptResult.finalText));
    assert.equal(keptResult.finalText, "SEE YOU.");
    assert.equal(keptResult.byProgram, true);
    programSays = null;
    keptResult = {};
    await dictated("See you.");
    await waitFor("the library", () => Boolean(keptResult.finalText));
    assert.equal("byProgram" in keptResult, false);
    // Empty, or marked as private: said, and nothing is made up.
    copied = null;
    await dictated("My quote.");
    assert.equal(pastedArgs.text, "“” !");
    assert.match(
      (state().dictationOutcome as { note?: string }).note ?? "",
      /Nothing copied/,
    );
    // Nor does it go into the text of the Studio.
    commands.length = 0;
    state().setTranscript("My quote.");
    state().applyPolishedPreview();
    assert.equal(state().transcript, "“{{clipboard}}” !");
    assert.equal(count("clipboard_text"), 0);
    state().setTranscript("");
    heard = "Hello there.";
    useDesktopStore.setState({ snippets: [] });
  });

  it("tells the recorder whether the words go into another app", async () => {
    for (const [source, intoApp] of [
      ["hotkey", true],
      ["app", false],
    ] as const) {
      commands.length = 0;
      start(source);
      await recording();
      assert.equal(begunArgs.intoApp, intoApp);
      state().cancelVoiceCapture();
      await waitFor("the end", () => count("capture_cancel") === 1);
    }
  });

  it("throws away a key that was only touched", async () => {
    hold("capture_begin");
    start();
    await waitFor("the recorder", () => count("capture_begin") === 1);
    state().stopVoiceCapture();
    // However long the recorder then takes to start.
    await pause(320);
    release("capture_begin");
    await waitFor("the end", () => state().recordingState === "idle");
    assert.equal(count("capture_cancel"), 1);
    assert.equal(count("capture_finish"), 0);
    assert.equal(openMicrophones, 0);
  });

  it("goes on when the key is pressed again before it had stopped", async () => {
    for (const press of [
      () => startPushToTalk("hotkey"),
      () => state().toggleRecording("hotkey"),
    ]) {
      commands.length = 0;
      hold("capture_begin");
      start();
      await waitFor("the recorder", () => count("capture_begin") === 1);
      state().stopVoiceCapture();
      assert.equal(microphone.enabled, false, "silent once let go");
      press();
      assert.equal(microphone.enabled, true);
      release("capture_begin");
      await recording();
      assert.equal(count("capture_begin"), 1);
      assert.equal(openMicrophones, 1);
      state().cancelVoiceCapture();
      await waitFor("the end", () => count("capture_cancel") === 1);
    }
  });

  it("starts anew when the key is pressed again after a cancel", async () => {
    hold("capture_begin");
    start();
    await waitFor("the recorder", () => count("capture_begin") === 1);
    const first = microphone;
    state().cancelVoiceCapture();
    assert.equal(first.enabled, false, "silent once cancelled");
    startPushToTalk("hotkey");
    release("capture_begin");
    await waitFor("the next one", () => count("capture_begin") === 2);
    await recording();
    assert.equal(count("capture_cancel"), 1, "the first one is thrown away");
    assert.notEqual(microphone, first);
    assert.equal(openMicrophones, 1);
    state().cancelVoiceCapture();
    await waitFor("the end", () => count("capture_cancel") === 2);
  });

  it("starts anew when the key is let go and pressed again meanwhile", async () => {
    hold("capture_begin");
    start();
    await waitFor("the recorder", () => count("capture_begin") === 1);
    state().cancelVoiceCapture();
    startPushToTalk("hotkey");
    stopPushToTalk();
    startPushToTalk("hotkey");
    release("capture_begin");
    await waitFor("the next one", () => count("capture_begin") === 2);
    await recording();
    state().cancelVoiceCapture();
    await waitFor("the end", () => count("capture_cancel") === 2);
  });

  it("forgets the next one when it is cancelled too", async () => {
    hold("capture_begin");
    start();
    await waitFor("the recorder", () => count("capture_begin") === 1);
    state().cancelVoiceCapture();
    startPushToTalk("hotkey");
    state().cancelVoiceCapture();
    release("capture_begin");
    await waitFor("the end", () => state().recordingState === "idle");
    await pause(50);
    assert.equal(count("capture_begin"), 1);
    assert.equal(openMicrophones, 0);
  });

  it("says what is wrong when the recorder cannot start for a phrase", async () => {
    hold("capture_begin");
    failing.add("capture_begin");
    start();
    await waitFor("the recorder", () => count("capture_begin") === 1);
    await pause(320);
    state().stopVoiceCapture();
    release("capture_begin");
    await waitFor("the reason", () => Boolean(state().voiceError));
    assert.equal(openMicrophones, 0);
  });

  it("cancelling while the recorder starts pastes nothing", async () => {
    hold("capture_begin");
    start();
    await waitFor("the recorder", () => count("capture_begin") === 1);
    await pause(320);
    state().cancelVoiceCapture();
    release("capture_begin");
    await waitFor("the end", () => state().recordingState === "idle");
    assert.equal(count("capture_cancel"), 1);
    assert.equal(count("insert_text_into_active_app"), 0);
    assert.equal(openMicrophones, 0);
  });

  it("a second press of the toggle while it starts stops it", async () => {
    hold("capture_begin");
    state().toggleRecording("hotkey");
    await waitFor("the recorder", () => count("capture_begin") === 1);
    await pause(320);
    state().toggleRecording("hotkey");
    release("capture_begin");
    await pasted();
  });

  it("carries out what a dictation says about itself", async () => {
    state().addSnippet("my address", "1 Main Street,\nLyon");
    useDictationSettings.setState({ spokenEnter: true });
    for (const [words, text, pressEnter] of [
      [
        "Send it to my address, new line, thank you. Press enter.",
        "Send it to 1 Main Street,\nLyon,\nThank you.",
        true,
      ],
      // Nothing to paste, and still something to do.
      ["Press enter.", "", true],
      ["New line.", "\n", false],
      ["Hello there.", "Hello there. ", false],
      // Alone in a form, an address takes no space.
      ["My address.", "1 Main Street,\nLyon", false],
    ] as const) {
      heard = words;
      const before = count("insert_text_into_active_app");
      start();
      await recording();
      state().stopVoiceCapture();
      await waitFor(
        "the paste",
        () => count("insert_text_into_active_app") > before,
      );
      assert.deepEqual(pastedArgs, {
        text,
        pressEnter,
        // Into the window it was started for.
        options: {
          target: 7,
          autoPaste: true,
          keepOnClipboard: false,
          rules: [],
        },
      });
      await waitFor(
        "the outcome",
        () => state().dictationOutcome?.kind === "inserted",
      );
      state().resetVoiceCapture();
    }
    state().setSnippets([]);
    useDictationSettings.setState({ spokenEnter: false });
  });

  it("leaves the text open in the Studio alone", async () => {
    heard = "Hello there.";
    state().setTranscript("A letter I am writing.");
    start();
    await recording();
    state().stopVoiceCapture();
    await waitFor(
      "the outcome",
      () => state().dictationOutcome?.kind === "inserted",
    );
    assert.equal(state().transcript, "A letter I am writing.");
    state().resetVoiceCapture();

    // A recording made in the Studio does go there.
    start("app");
    await recording();
    state().stopVoiceCapture();
    await waitFor("the end", () => state().recordingState === "completed");
    assert.match(
      state().transcript,
      /^A letter I am writing\.\s+Hello there\./,
    );
    state().resetVoiceCapture();

    // A new transcript, and the old one back.
    const before = state().transcript;
    state().clearActiveSession();
    assert.equal(state().transcript, "");
    state().undoTranscriptEdit();
    assert.equal(state().transcript, before);
    state().clearActiveSession();
  });

  it("offers a text of its own only while what was added is there", async () => {
    const record = async () => {
      finishedWith = {
        segments: [{ startMs: 0, endMs: 900, text: "Hello there." }],
      };
      start("app");
      await recording();
      state().stopVoiceCapture();
      await waitFor("the end", () => state().recordingState === "completed");
      finishedWith = {};
    };
    state().setTranscript("A letter I am writing.");
    await record();
    assert.equal(addedNow(state()).length, 1);
    state().undoTranscriptEdit();
    assert.equal(state().transcript, "A letter I am writing.");
    assert.deepEqual(addedNow(state()), []);
    state().redoTranscriptEdit();
    assert.equal(addedNow(state()).length, 1);
    state().startTextWithAdded();
    assert.equal(state().transcript, "Hello there.");
    assert.deepEqual(addedNow(state()), []);
    state().clearActiveSession();

    // Translated, it is no longer what was said: a text of its own with it
    // would be saved over the recording.
    state().setTranscript("A letter I am writing.");
    await record();
    const said = state().transcriptSegments;
    const texts = said.map(({ text }) => `${text} (translated)`);
    assert.ok(state().setTranslation(said, texts, "fr"));
    assert.deepEqual(addedNow(state()), []);
    state().startTextWithAdded();
    assert.equal(state().translated?.to, "fr");
    assert.equal(state().transcriptSegments.length, said.length);
    state().clearActiveSession();
  });

  it("writes no recording over a text of the library that was emptied", async () => {
    state().setTranscript("My notes.");
    state().setOpenedVersion("own-1", null, true);
    const [first] = state().transcriptSegments;
    // Emptied paragraph by paragraph, or all at once.
    for (const empty of [
      () => state().updateSegmentText(first!.id, ""),
      () => state().setTranscript(""),
    ]) {
      empty();
      start("app");
      await recording();
      state().stopVoiceCapture();
      await waitFor("the end", () => state().recordingState === "completed");
      assert.equal(state().transcript.trim(), "Hello there.");
      assert.notEqual(homeOf(state()), "own-1");
      state().undoTranscriptEdit();
      state().undoTranscriptEdit();
      assert.equal(state().transcript, "My notes.");
      assert.equal(homeOf(state()), "own-1");
    }
    state().clearActiveSession();
    state().resetVoiceCapture();
  });

  it("tells a whisper that was not understood from silence", async () => {
    const outcomeOf = async (blocks: number[]) => {
      loudness = 0.0003;
      heard = "";
      start();
      await recording();
      for (loudness of blocks) speak();
      loudness = 0.1;
      state().stopVoiceCapture();
      await waitFor(
        "the end",
        () => state().dictationOutcome?.kind === "empty",
      );
      const outcome = state().dictationOutcome;
      useDesktopStore.setState({ dictationOutcome: undefined });
      return outcome;
    };
    const before = heard;
    const whisper = Array.from({ length: 20 }, (_, at) =>
      at % 3 ? 0.003 : 0.0004,
    );
    try {
      assert.deepEqual(await outcomeOf(whisper), { kind: "empty", soft: true });
      // The next one is judged by itself.
      const room = Array.from({ length: 20 }, () => 0.0004);
      assert.deepEqual(await outcomeOf(room), { kind: "empty" });
      const loud = Array.from({ length: 20 }, () => 0.08);
      assert.deepEqual(await outcomeOf([...whisper, ...loud]), {
        kind: "empty",
      });
    } finally {
      heard = before;
      loudness = 0.1;
    }
  });

  it("listens for a quiet voice in the Studio too", async () => {
    useDictationSettings.setState({ quietVoice: true });
    try {
      start("app");
      await recording();
      assert.equal(askedFor.noiseSuppression, false);
      state().cancelVoiceCapture();
    } finally {
      useDictationSettings.setState({ quietVoice: false });
    }
  });

  it("keeps the text of a dictation that could not be saved", async () => {
    useDesktopStore.setState({ dictationSource: "hotkey" });
    await completeCapture(
      { status: "completed", transcript: "Not in the Library.", message: "" },
      { durationMs: 1000, mimeType: "audio/wav", sizeBytes: 1 },
      "",
    );
    assert.equal(state().transcript.trim(), "Not in the Library.");
    state().clearActiveSession();
    state().resetVoiceCapture();
  });

  it("starts the next dictation once the last one is pasted", async () => {
    start();
    await recording();
    hold("capture_finish");
    state().stopVoiceCapture();
    state().toggleRecording("hotkey");
    assert.equal(state().queuedCapture, "hotkey");
    assert.equal(count("capture_begin"), 1);
    release("capture_finish");
    await waitFor("the next recording", () => count("capture_begin") === 2);
    assert.equal(count("insert_text_into_active_app"), 1);
    assert.equal(state().queuedCapture, undefined);
    await recording();
    state().cancelVoiceCapture();
  });

  it("goes on from the text at the cursor, unless that is switched off", async () => {
    heard = "We should go.";
    beforeCursor = "I think";
    for (const [fitCursor, pasted] of [
      [true, " we should go. "],
      [false, "We should go. "],
    ] as const) {
      useDictationSettings.setState({ fitCursor });
      const pastes = count("insert_text_into_active_app");
      start();
      await recording();
      state().stopVoiceCapture();
      await waitFor(
        "the paste",
        () => count("insert_text_into_active_app") > pastes,
      );
      assert.equal(pastedArgs.text, pasted);
      await waitFor("the outcome", () => Boolean(state().dictationOutcome));
    }
    beforeCursor = undefined;
    heard = "Hello there.";
  });

  it("writes names for code, and tags files where code is written", async () => {
    heard = "Look at tag main dot tsx.";
    for (const [app, pasted] of [
      [null, "Look at tag main.tsx. "],
      [
        { exe: "code.exe", name: "Code", kind: "editor" },
        "Look at @main.tsx. ",
      ],
    ] as const) {
      appInFront = app;
      const pastes = count("insert_text_into_active_app");
      start();
      await recording();
      state().stopVoiceCapture();
      await waitFor(
        "the paste",
        () => count("insert_text_into_active_app") > pastes,
      );
      assert.equal(pastedArgs.text, pasted);
      await waitFor("the outcome", () => Boolean(state().dictationOutcome));
    }
    appInFront = null;
    heard = "Hello there.";
  });

  it("writes commands in a terminal, where two in a row do not touch", async (test) => {
    const terminal = { exe: "wt.exe", name: "Terminal", kind: "terminal" };
    const editor = { exe: "code.exe", name: "Code", kind: "editor" };
    let later = 0;
    const clock = Date.now;
    test.mock.method(Date, "now", () => clock() + later);
    for (const [app, said, change, pasted] of [
      [terminal, "Git status.", {}, "git status"],
      [terminal, "Then show me the log.", {}, " then show me the log"],
      [
        terminal,
        "Look at the parser. Then fix it.",
        {},
        " Look at the parser. Then fix it. ",
      ],
      [terminal, "Run the tests.", {}, "run the tests"],
      [
        terminal,
        "Read the log. Then fix it.",
        { commandsInTerminals: false },
        "Read the log. Then fix it. ",
      ],
      [editor, "Git status.", {}, "Git status. "],
      [editor, "Git status.", { commandsInEditors: true }, "git status"],
    ] as const) {
      // The user thinks for a minute before each of them.
      later += 60_000;
      appInFront = app;
      front = app === terminal ? 7 : 8;
      heard = said;
      const { commandsInTerminals, commandsInEditors } =
        useDictationSettings.getInitialState();
      useDictationSettings.setState({
        commandsInTerminals,
        commandsInEditors,
        ...change,
      });
      const pastes = count("insert_text_into_active_app");
      keptResult = {};
      start();
      await recording();
      state().stopVoiceCapture();
      await waitFor(
        "the paste",
        () => count("insert_text_into_active_app") > pastes,
      );
      assert.equal(pastedArgs.text, pasted);
      await waitFor("the outcome", () => Boolean(state().dictationOutcome));
      // Transcribed again from the library, it is written the same way.
      await waitFor("the library", () => Boolean(keptResult.finalText));
      const asCommand =
        app === terminal
          ? !("commandsInTerminals" in change)
          : "commandsInEditors" in change;
      assert.equal("asCommand" in keptResult, asCommand, said);
    }
    useDictationSettings.setState({ commandsInEditors: false });
    appInFront = null;
    front = 7;
    heard = "Hello there.";
  });

  it("pastes the next dictation into the window it was asked for in", async () => {
    start();
    await recording();
    hold("capture_finish");
    state().stopVoiceCapture();
    front = 8;
    state().toggleRecording("hotkey");
    await waitFor("the window", () => count("dictation_target_remember") === 2);
    // The first paste brings its own window back to the front.
    front = 7;
    release("capture_finish");
    await waitFor("the next recording", () => count("capture_begin") === 2);
    assert.deepEqual((pastedArgs.options as { target: number }).target, 7);
    await recording();
    state().stopVoiceCapture();
    await waitFor(
      "the next paste",
      () => count("insert_text_into_active_app") === 2,
    );
    assert.deepEqual((pastedArgs.options as { target: number }).target, 8);
  });

  it("starts the next dictation after the paste, not during it", async () => {
    start();
    await recording();
    hold("capture_finish");
    hold("insert_text_into_active_app");
    state().stopVoiceCapture();
    state().toggleRecording("hotkey");
    release("capture_finish");
    await waitFor(
      "the paste to begin",
      () => count("insert_text_into_active_app") === 1,
    );
    await pause();
    assert.equal(count("capture_begin"), 1);
    release("insert_text_into_active_app");
    await recording();
    assert.equal(count("capture_begin"), 2);
    state().cancelVoiceCapture();
  });

  it("takes a waiting dictation back while the last one is being pasted", async () => {
    for (const takeBack of [
      () => state().toggleRecording("hotkey"),
      // The shortcut pressed while Sonolect itself is in front.
      () => state().toggleRecording("app"),
      () => state().cancelVoiceCapture(),
    ]) {
      commands.length = 0;
      start();
      await recording();
      hold("insert_text_into_active_app");
      hold("capture_finish");
      state().stopVoiceCapture();
      state().toggleRecording("hotkey");
      release("capture_finish");
      await waitFor(
        "the paste to begin",
        () => count("insert_text_into_active_app") === 1,
      );
      takeBack();
      assert.equal(state().queuedCapture, undefined);
      release("insert_text_into_active_app");
      await pause(20);
      assert.equal(count("capture_begin"), 1);
      state().resetVoiceCapture();
    }
  });

  it("starts the next push-to-talk only if the key is still held", async () => {
    for (const held of [true, false]) {
      commands.length = 0;
      startPushToTalk("hotkey");
      await recording();
      hold("capture_finish");
      stopPushToTalk();
      startPushToTalk("hotkey");
      assert.equal(state().queuedCapture, "hotkey");
      if (!held) stopPushToTalk();
      release("capture_finish");
      await waitFor(
        "the paste",
        () => count("insert_text_into_active_app") === 1,
      );
      await pause(30);
      assert.equal(count("capture_begin"), held ? 2 : 1);
      if (held) state().cancelVoiceCapture();
      else state().resetVoiceCapture();
    }
  });

  it("waits behind no Studio recording, and no recorder that stopped by itself", async () => {
    start("app");
    await recording();
    hold("capture_finish");
    state().stopVoiceCapture();
    state().toggleRecording("hotkey");
    assert.equal(state().queuedCapture, undefined);
    startPushToTalk("hotkey");
    assert.equal(state().queuedCapture, undefined, "nor with the key held");
    release("capture_finish");
    await waitFor("the note", () => state().recordingState === "completed");
    state().resetVoiceCapture();

    hold("capture_finish");
    start();
    await recording();
    failing.add("capture_append");
    // Sent half a second at a time.
    for (let block = 0; block < 10; block += 1) speak();
    await waitFor(
      "the recorder to stop by itself",
      () => state().recordingState === "uploading",
    );
    // Meant to stop it, a moment too late.
    state().toggleRecording("hotkey");
    assert.equal(state().queuedCapture, undefined);
    release("capture_finish");
    await pasted();
    assert.ok(state().voiceError, "and the reason is still there");
  });

  it("takes a waiting dictation back when it is asked for again, or cancelled", async () => {
    start();
    await recording();
    hold("capture_finish");
    state().stopVoiceCapture();
    state().toggleRecording("hotkey");
    state().toggleRecording("hotkey");
    assert.equal(state().queuedCapture, undefined);
    state().toggleRecording("hotkey");
    state().cancelVoiceCapture();
    assert.equal(state().queuedCapture, undefined);
    release("capture_finish");
    // As long as it can be brought back, it stays.
    await pause();
    assert.equal(count("delete_local_capture"), 0);
    state().forgetCancelled();
    await waitFor("the note to go", () => count("delete_local_capture") === 1);
    assert.equal(count("capture_begin"), 1);
    assert.equal(state().recordingState, "idle");
  });

  it("keeps what is said while the last dictation is transcribed", async () => {
    start();
    await recording();
    hold("capture_finish");
    state().stopVoiceCapture();
    startPushToTalk("hotkey");
    await waitFor("the microphone", () => openMicrophones === 1);
    await pause(320);
    for (let block = 0; block < 10; block += 1) speak();
    // Let go before the last one is done, which was the end of it.
    stopPushToTalk();
    await pause();
    speak();
    assert.equal(state().queuedCapture, "hotkey");
    release("capture_finish");
    await waitFor(
      "the second paste",
      () => count("insert_text_into_active_app") === 2,
    );
    // The first block came with the microphone.
    assert.equal(recorded.get(`capture-${captures}`), 11 * 1024);
    assert.equal(openMicrophones, 0);
  });

  it("says that there is no speech model before anything is said", async () => {
    const { lookForLocalModel } = await import("./preflight");
    const { modelPath } = state().whisperConfig;
    modelReady = false;
    await lookForLocalModel(modelPath);
    start();
    await waitFor("the notice", () => state().recordingState === "error");
    assert.equal(useDictationNotice.getState().notice?.code, "noModel");
    assert.equal(count("capture_begin"), 0);
    // It was downloaded meanwhile.
    modelReady = true;
    start();
    await recording();
    assert.equal(useDictationNotice.getState().notice, undefined);
    state().cancelVoiceCapture();
  });

  it("pastes what was understood when a part is missing, and says so", async () => {
    finishedWith = { problem: "The engine failed." };
    start();
    await recording();
    state().stopVoiceCapture();
    await pasted();
    await waitFor(
      "the notice",
      () => useDictationNotice.getState().notice?.code === "partMissing",
    );
    finishedWith = {};
  });

  it("says that the local model took over from a speech service", async () => {
    finishedWith = { tookOver: true };
    start();
    await recording();
    state().stopVoiceCapture();
    await pasted();
    await waitFor(
      "the notice",
      () => useDictationNotice.getState().notice?.code === "tookOver",
    );
    finishedWith = {};
  });

  it("shows a refused key as such, with the way to it", async () => {
    failWith = "The provider rejected this API key or model permission.";
    failing.add("capture_finish");
    start();
    await recording();
    state().stopVoiceCapture();
    await waitFor("the error", () => state().recordingState === "error");
    const { notice } = useDictationNotice.getState();
    assert.equal(notice?.code, "keyRefused");
    assert.equal(notice?.action, "checkKey");
    assert.match(state().voiceError ?? "", /rejected this API key/);
    failing.delete("capture_finish");
    failWith = "The recorder failed.";
    state().resetVoiceCapture();
  });

  it("asks a server on this computer with Local only on, and no other", async () => {
    const { preferences } = useProviderStore.getState();
    const choose = (provider: "server" | "openai", speechServer: string) =>
      useProviderStore.setState({
        preferences: {
          ...preferences,
          stt: { provider, model: "small" },
          speechServer,
        },
      });
    const asked = async () => {
      start();
      await recording();
      state().cancelVoiceCapture();
      return begunArgs.provider;
    };
    choose("server", "http://127.0.0.1:8000");
    assert.equal(await asked(), "server");
    choose("server", "http://10.0.0.5:8000");
    assert.equal(await asked(), undefined);
    choose("openai", "http://127.0.0.1:8000");
    assert.equal(await asked(), undefined);
    useProviderStore.setState({ preferences });
  });

  it("leaves no text in the Studio when nothing is kept", async () => {
    finishedWith = { captureId: undefined, notKept: true };
    start();
    await recording();
    state().stopVoiceCapture();
    await pasted();
    assert.equal(state().transcript, "");
    finishedWith = {};
  });

  it("shows a failure instead of starting the next dictation over it", async () => {
    start();
    await recording();
    hold("capture_finish");
    failing.add("capture_finish");
    state().stopVoiceCapture();
    state().toggleRecording("hotkey");
    release("capture_finish");
    await waitFor("the failure", () => state().recordingState === "error");
    await pause();
    assert.equal(count("capture_begin"), 1);
    assert.equal(state().queuedCapture, undefined);
  });

  it("drops live text of a dictation that was cancelled", async () => {
    start();
    await recording();
    const say = (text: string) =>
      callbacks.get(partialHandler)!({
        event: "capture-partial",
        id: partialHandler,
        payload: {
          captureId: `capture-${captures}`,
          segments: [{ startMs: 0, endMs: 900, text }],
        },
      });
    say("The first words");
    assert.equal(state().liveTranscript, "The first words");
    hold("capture_finish");
    state().stopVoiceCapture();
    state().cancelVoiceCapture();
    say("too late");
    assert.equal(state().liveTranscript, "");
    release("capture_finish");
    await pause();
  });
});
