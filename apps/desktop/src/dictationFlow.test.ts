import { strict as assert } from "node:assert";
import { after, before, beforeEach, describe, it } from "node:test";
import type { DictationSource } from "./dictationBubble";
import { useDesktopStore } from "./store/appStore";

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
let failFinish = false;

const tauri = {
  transformCallback(callback: (value: unknown) => void) {
    callbacks.set(nextId, callback);
    return nextId++;
  },
  unregisterCallback: (id: number) => void callbacks.delete(id),
  async invoke(command: string, args: Record<string, unknown> = {}) {
    if (command === "plugin:event|listen") {
      partialHandler = Number(args.handler);
      return partialHandler;
    }
    if (command.startsWith("plugin:")) return undefined;
    if (command !== "capture_append") commands.push(command);
    if (held.has(command))
      await new Promise<void>((resolve) => held.get(command)!.push(resolve));
    if (command === "capture_begin") return `capture-${++captures}`;
    if (command === "capture_append") return 1000;
    if (command === "capture_finish") {
      if (failFinish) throw new Error("The engine failed.");
      return { text: "Hello there.", segments: [], captureId: args.id };
    }
    if (command === "insert_text_into_active_app")
      return { ok: true, method: "native-insert", status: "Inserted." };
    return undefined;
  },
};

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
class FakeWorkletNode {
  port = {
    onmessage: null as ((event: { data: unknown }) => void) | null,
    postMessage: (message: string) => {
      if (message === "flush") this.port.onmessage?.({ data: "flushed" });
    },
  };
  constructor() {
    setTimeout(
      () => this.port.onmessage?.({ data: new Float32Array(1024).fill(0.1) }),
      0,
    );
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

  before(() => {
    globals.window = globalThis;
    globals.__TAURI_INTERNALS__ = tauri;
    globals.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener: () => undefined,
    };
    globals.AudioContext = FakeAudioContext;
    globals.AudioWorkletNode = FakeWorkletNode;
    globals.MediaRecorder = class {
      static isTypeSupported = () => true;
    };
    Object.defineProperty(globalThis.navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => {
          openMicrophones += 1;
          return {
            getTracks: () => [{ stop: () => void (openMicrophones -= 1) }],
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
    failFinish = false;
    openMicrophones = 0;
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
    state().stopVoiceCapture();
    assert.equal(state().recordingState, "requesting-permission");
    release("capture_begin");
    await pasted();
    assert.equal(count("capture_finish"), 1);
    assert.equal(count("capture_cancel"), 0);
    assert.equal(openMicrophones, 0);
  });

  it("throws away a key that was only touched", async () => {
    hold("capture_begin");
    start();
    await waitFor("the recorder", () => count("capture_begin") === 1);
    state().stopVoiceCapture();
    release("capture_begin");
    await waitFor("the end", () => state().recordingState === "idle");
    assert.equal(count("capture_cancel"), 1);
    assert.equal(count("capture_finish"), 0);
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
    await waitFor("the note to go", () => count("delete_local_capture") === 1);
    assert.equal(count("capture_begin"), 1);
    assert.equal(state().recordingState, "idle");
  });

  it("shows a failure instead of starting the next dictation over it", async () => {
    start();
    await recording();
    hold("capture_finish");
    failFinish = true;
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
