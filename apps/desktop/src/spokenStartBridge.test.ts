import { strict as assert } from "node:assert";
import { after, before, beforeEach, describe, it } from "node:test";
import { useCall } from "./callStore";
import { useDictationNotice } from "./dictationNotices";
import {
  changeDictationSettings,
  DEFAULT_DICTATION_SETTINGS,
  useDictationSettings,
} from "./dictationSettings";
import { useLocalModel } from "./localModel";
import {
  startSpokenStart,
  trySpokenStart,
  useSpokenStart,
  type HeardStart,
} from "./spokenStartBridge";
import { useDesktopStore } from "./store/appStore";
import { microphoneKeeper } from "./warmMicrophone";

/**
 * From the words to the dictation they start, with stand-ins for the
 * microphone, the audio context and the native commands.
 */
type Call = {
  command: string;
  args: Record<string, unknown>;
  headers: Record<string, string>;
};
const calls: Call[] = [];
const NOTHING: HeardStart = {
  text: "",
  starts: false,
  goesOn: false,
  far: 1,
  alone: false,
  said: "",
  tookMs: 120,
};
/** Why the speech model hears nothing. */
let fails = "";
/** What the speech model hears next, and after that. */
let answers: Partial<HeardStart>[] = [];
let answer = NOTHING;
/** The loudest sample that each recording got, and how many. */
let recorded = { samples: 0, loudest: 0 };

const tauri = {
  transformCallback: () => 1,
  unregisterCallback: () => undefined,
  async invoke(
    command: string,
    args: Record<string, unknown> = {},
    options?: { headers?: Record<string, string> },
  ) {
    if (command.startsWith("plugin:")) return 1;
    if (command === "capture_append") {
      const pcm = new Int16Array(
        (args as unknown as Uint8Array).slice().buffer,
      );
      recorded.samples += pcm.length;
      for (const sample of pcm)
        recorded.loudest = Math.max(recorded.loudest, sample / 32767);
      return 1000;
    }
    calls.push({ command, args, headers: options?.headers ?? {} });
    if (command === "spoken_start_hear" && fails) throw fails;
    if (command === "spoken_start_hear")
      return (answer = { ...answer, ...answers.shift() });
    if (command === "capture_begin") return "capture-1";
    if (command === "local_model_status") return { ready: true };
    if (command === "capture_finish")
      return { text: "Write to Ada.", segments: [], captureId: args.id };
    if (command === "dictation_target_remember")
      return { id: 7, window: 7, app: null };
    if (command === "insert_text_into_active_app")
      return { ok: true, method: "native-insert", status: "Inserted." };
    return undefined;
  },
};
const named = (command: string) =>
  calls.filter((call) => call.command === command);

const node = () => ({ connect() {}, disconnect() {} });
class FakeAudioContext {
  sampleRate = 16000;
  state = "running";
  destination = node();
  audioWorklet = { addModule: async () => undefined };
  createMediaStreamSource = node;
  createGain = () => ({ ...node(), gain: { value: 1 } });
  resume = async () => undefined;
  async close() {
    this.state = "closed";
  }
}
const open = new Set<FakeWorkletNode>();
class FakeWorkletNode {
  port = {
    onmessage: null as ((event: { data: unknown }) => void) | null,
    postMessage: (message: string) => {
      if (message === "flush") this.port.onmessage?.({ data: "flushed" });
    },
  };
  constructor() {
    open.add(this);
  }
  connect() {}
  disconnect() {
    open.delete(this);
  }
}
/** Somebody speaks so loudly for so long, or is silent. */
function say(ms: number, level = 0.1) {
  for (let gone = 0; gone < ms; gone += 64)
    for (const one of open)
      one.port.onmessage?.({ data: new Float32Array(1024).fill(level) });
}
const still = (ms: number) => say(ms, 0.0003);

const pause = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(what: string, check: () => boolean) {
  for (let attempt = 0; attempt < 400; attempt += 1) {
    if (check()) return;
    await pause();
  }
  assert.fail(`timed out waiting for ${what}`);
}
const state = () => useDesktopStore.getState();
const listening = (what = "listening") =>
  waitFor(what, () => {
    still(64);
    return useSpokenStart.getState().state === what;
  });
/** The microphone goes on meanwhile. */
const recording = () =>
  waitFor("the recording", () => {
    still(64);
    return state().recordingState === "recording";
  });

const WORDS = { text: "Hey, son elect.", starts: true, far: 0.05 };

describe("words that start a dictation", () => {
  const globals = globalThis as unknown as Record<string, unknown>;
  const platform = Object.getOwnPropertyDescriptor(
    globalThis.navigator,
    "platform",
  );
  const { now } = Date;
  /** The clock goes ahead of the real one. */
  let ahead = 0;
  let stop = () => {};
  /** The microphones that are open. */
  let microphones = 0;
  let focused = false;

  before(() => {
    globals.window = globalThis;
    globals.document = { hasFocus: () => focused, hidden: false };
    globals.__TAURI_INTERNALS__ = tauri;
    globals.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener: () => undefined,
    };
    globals.AudioContext = FakeAudioContext;
    globals.AudioWorkletNode = FakeWorkletNode;
    globals.MediaRecorder = class {
      static isTypeSupported = () => true;
    };
    Object.defineProperty(globalThis.navigator, "platform", {
      configurable: true,
      value: "Win32",
    });
    Object.defineProperty(globalThis.navigator, "mediaDevices", {
      configurable: true,
      value: {
        enumerateDevices: async () => [],
        getUserMedia: async () => {
          microphones += 1;
          const track = {
            enabled: true,
            readyState: "live",
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
            stop: () => {
              if (track.readyState === "live") microphones -= 1;
              track.readyState = "ended";
            },
          };
          return { getTracks: () => [track], getAudioTracks: () => [track] };
        },
      },
    });
    Date.now = () => now() + ahead;
  });
  after(() => {
    Date.now = now;
    for (const name of [
      "window",
      "document",
      "__TAURI_INTERNALS__",
      "__TAURI_EVENT_PLUGIN_INTERNALS__",
      "AudioContext",
      "AudioWorkletNode",
      "MediaRecorder",
    ])
      delete globals[name];
    if (platform)
      Object.defineProperty(globalThis.navigator, "platform", platform);
  });

  beforeEach(async () => {
    stop();
    // What the last test has started is over before the next one begins.
    await waitFor("the end", () => {
      still(64);
      const { recordingState, cancelVoiceCapture } = state();
      if (["recording", "requesting-permission"].includes(recordingState))
        cancelVoiceCapture({ undo: false });
      return ["idle", "completed", "error"].includes(recordingState);
    });
    microphoneKeeper.drop();
    await pause();
    calls.length = 0;
    answers = [];
    answer = { ...NOTHING };
    fails = "";
    recorded = { samples: 0, loudest: 0 };
    focused = false;
    useDesktopStore.setState({
      recordingState: "idle",
      dictationOutcome: undefined,
      queuedCapture: undefined,
      voiceError: undefined,
    });
    useCall.setState({ phase: "idle" });
    useDictationSettings.setState({
      ...DEFAULT_DICTATION_SETTINGS,
      spokenStart: true,
      tailMs: 0,
      sounds: false,
    });
    useLocalModel.setState({
      model: {
        path: state().whisperConfig.modelPath,
        ready: true,
        languages: null,
        takesHints: true,
      },
    });
    stop = startSpokenStart();
  });
  after(() => stop());

  it("listens only when it is wanted, possible and nothing is in its way", async () => {
    await listening();
    assert.equal(microphones, 1);
    useCall.setState({ phase: "recording" });
    await listening("inCall");
    assert.equal(microphones, 0);
    useCall.setState({ phase: "idle" });
    await listening();
    useLocalModel.setState({ model: undefined });
    await listening("noModel");
    assert.equal(microphones, 0);
    changeDictationSettings({ spokenStart: false });
    await listening("off");
  });

  it("starts a dictation with what follows the words, which ends after a pause", async () => {
    await listening();
    answers = [{ ...WORDS, alone: true }];
    still(1000);
    say(900, 0.5);
    still(384);
    await waitFor("the question", () => named("spoken_start_hear").length > 0);
    const [asked] = named("spoken_start_hear");
    assert.deepEqual(
      JSON.parse(decodeURIComponent(asked!.headers["x-sonolect-words"]!)),
      { words: "Hey Sonolect", learned: [] },
    );
    const { byteLength } = asked!.args as unknown as Uint8Array;
    assert.ok(byteLength > 1400 * 32 && byteLength < 1800 * 32);
    await recording();
    assert.equal(state().dictationSource, "hotkey");
    assert.equal(named("capture_begin")[0]!.args.spokenStart, undefined);
    say(1500, 0.1);
    still(500);
    ahead += 3_500;
    still(64);
    await waitFor(
      "the paste",
      () => state().dictationOutcome?.kind === "inserted",
    );
    assert.ok(recorded.samples > 1500 * 16);
    assert.ok(recorded.loudest < 0.2, "the words themselves are not in it");
    assert.equal(useDictationNotice.getState().notice, undefined);
    // It listens again, with the same microphone.
    still(1000);
    say(900);
    still(384);
    await waitFor("the next", () => named("spoken_start_hear").length === 2);
  });

  it("leaves the words out where the sentence went on", async () => {
    await listening();
    changeDictationSettings({ spokenStartLearned: ["Hey, son elect."] });
    answers = [
      {
        ...WORDS,
        text: "Hey, son a leg. Write",
        said: "Hey, son a leg",
        alone: false,
      },
    ];
    still(1000);
    say(2300, 0.5);
    await recording();
    assert.deepEqual(named("capture_begin")[0]!.args.spokenStart, {
      words: "Hey Sonolect",
      // With how the model wrote them this time.
      learned: ["Hey, son elect.", "Hey, son a leg"],
    });
    say(500, 0.1);
    await waitFor("the sound", () => recorded.loudest > 0.4);
  });

  it("goes away without a word when nothing is said", async () => {
    await listening();
    answers = [{ ...WORDS, alone: true }];
    still(1000);
    say(900);
    still(384);
    await recording();
    still(500);
    ahead += 6_500;
    still(64);
    await waitFor("the end", () => named("capture_cancel").length === 1);
    assert.equal(state().recordingState, "idle");
    assert.equal(named("capture_finish").length, 0);
    assert.equal(state().cancelled, undefined);
    assert.equal(useDictationNotice.getState().notice, undefined);
  });

  it("starts nothing else, and nothing beside something else", async () => {
    await listening();
    answers = [{ text: "Good morning.", starts: false }];
    still(1000);
    say(900);
    still(600);
    await waitFor("the question", () => named("spoken_start_hear").length > 0);
    await pause(20);
    assert.equal(named("capture_begin").length, 0);

    // While a key starts something, nobody listens for the words.
    void state().startVoiceCapture("hotkey");
    await recording();
    still(1000);
    say(900);
    still(600);
    await pause(20);
    assert.equal(named("spoken_start_hear").length, 1);
    assert.equal(named("capture_begin").length, 1);
  });

  it("asks the assistant, if that is what the words are for", async () => {
    await listening();
    changeDictationSettings({
      spokenStartOpens: "question",
      textModel: "gemma4:12b",
    });
    answers = [{ ...WORDS, alone: true }];
    still(1000);
    say(900);
    still(384);
    await recording();
    assert.equal(state().dictationAsks, true);
    assert.equal(named("capture_begin")[0]!.args.forget, true);
  });

  it("writes into the Studio when Sonolect is in front", async () => {
    await listening();
    focused = true;
    answers = [{ ...WORDS, alone: true }];
    still(1000);
    say(900);
    still(384);
    await recording();
    assert.equal(state().dictationSource, "app");
    say(600);
    still(500);
    ahead += 3_500;
    still(64);
    await waitFor("the end", () => named("capture_finish").length === 1);
  });

  it("records the voice also when the Studio records the sound of the computer", async () => {
    await listening();
    focused = true;
    state().setCaptureSource("system");
    answers = [{ ...WORDS, alone: true }];
    still(1000);
    say(900);
    still(384);
    await recording();
    state().setCaptureSource("microphone");
    assert.equal(named("capture_begin").length, 1);
    assert.equal(named("system_audio_start").length, 0);
    still(500);
    ahead += 6_500;
    still(64);
    await waitFor("the end", () => named("capture_cancel").length === 1);
  });

  it("says why the speech model hears nothing, until it does", async () => {
    await listening();
    fails = "The speech model is damaged.";
    still(1000);
    say(900);
    still(384);
    await waitFor(
      "the problem",
      () => useSpokenStart.getState().problem === fails,
    );
    assert.equal(named("capture_begin").length, 0);
    fails = "";
    still(1000);
    say(900);
    still(384);
    await waitFor(
      "the next answer",
      () => useSpokenStart.getState().problem === undefined,
    );
  });

  it("does not join what was said before and after an interruption", async () => {
    await listening();
    still(1000);
    say(600);
    // Another microphone, in the middle of a sentence.
    microphoneKeeper.drop();
    useSpokenStart.setState({ state: "opens" });
    await listening();
    say(600);
    still(384);
    await pause(20);
    assert.equal(named("spoken_start_hear").length, 0);
  });

  it("shows what was heard while the words are tried, and starts nothing", async () => {
    await listening();
    trySpokenStart(true);
    answers = [
      { text: "Hey.", goesOn: true, starts: false },
      { ...WORDS, goesOn: false, alone: true },
    ];
    still(1000);
    say(400);
    still(384);
    await pause(20);
    assert.equal(useSpokenStart.getState().heard, undefined);
    say(600);
    still(384);
    await waitFor("the answer", () =>
      Boolean(useSpokenStart.getState().heard?.starts),
    );
    await pause(20);
    assert.equal(named("capture_begin").length, 0);
    trySpokenStart(false);
    assert.equal(useSpokenStart.getState().heard, undefined);
  });

  it("says when this computer is slow, and not after one slow answer", async () => {
    await listening();
    const other = { text: "Good morning.", starts: false, alone: false };
    for (const [tookMs, slow] of [
      [4000, false],
      [4000, false],
      [4000, true],
      [300, false],
    ] as const) {
      answers = [{ ...other, tookMs }];
      const before = named("spoken_start_hear").length;
      still(1000);
      say(900);
      still(384);
      await waitFor(
        "the answer",
        () => named("spoken_start_hear").length > before,
      );
      await pause(10);
      assert.equal(useSpokenStart.getState().slow, slow);
    }
  });

  it("does not listen where nothing says whether the computer is locked", () => {
    stop();
    Object.defineProperty(globalThis.navigator, "platform", {
      configurable: true,
      value: "MacIntel",
    });
    stop = startSpokenStart();
    assert.equal(useSpokenStart.getState().state, "off");
    Object.defineProperty(globalThis.navigator, "platform", {
      configurable: true,
      value: "Win32",
    });
  });
});
