import { strict as assert } from "node:assert";
import { after, before, beforeEach, describe, it } from "node:test";
import { setLocale } from "./i18n";
import type { SavedCaptureSegment, SpeakerTurn } from "./segmentEditor";
import {
  getSpeakerModel,
  speakerModelPercent,
  useSpeakerModel,
} from "./speakerModel";
import { useSpeakerDetection } from "./speakerDetection";
import { useDesktopStore } from "./store/appStore";

/**
 * The desktop app's side, as a stand-in: the speaker model can be missing,
 * detection reports progress and can be held, as a long recording would
 * hold it, until it finishes or is cancelled. Like the app, it clears a
 * cancel when a run begins.
 */
type Invocation = { cmd: string; args: Record<string, unknown> };
const invocations: Invocation[] = [];
const callbacks = new Map<number, (message: unknown) => void>();
const listeners = new Map<number, { event: string; handler: number }>();
let nextId = 1;

type Hold = { promise: Promise<void>; release: () => void };

function held(): Hold {
  let release = () => {};
  const promise = new Promise<void>((resolve) => (release = resolve));
  return { promise, release };
}

const native = {
  modelReady: true,
  turns: [] as SpeakerTurn[],
  /** Set to hold the download halfway until it is released. */
  downloading: undefined as Hold | undefined,
  /** Set to hold detection before its run begins. */
  starting: undefined as Hold | undefined,
  /** Set to hold detection halfway until it is released or cancelled. */
  hold: undefined as Hold | undefined,
  cancelled: false,
  /** The run is past its last check, so a cancel no longer stops it. */
  pastLastCheck: false,
  /** What the next detection fails with, if anything. */
  failure: undefined as string | undefined,
  /** What a stopped download has left. */
  partialBytes: 0,
  /** The download that runs was told to stop. */
  stopped: false,
  /** What the download fails with once it is released, if anything. */
  downloadFails: undefined as string | undefined,
};

const MODEL_BYTES = 28_281_166;

function holdDetection() {
  native.hold = held();
}

function emit(event: string, payload: unknown) {
  for (const [id, listener] of listeners)
    if (listener.event === event)
      callbacks.get(listener.handler)?.({ event, id, payload });
}

const tauri = {
  transformCallback(callback: (message: unknown) => void) {
    const id = nextId++;
    callbacks.set(id, callback);
    return id;
  },
  unregisterCallback(id: number) {
    callbacks.delete(id);
  },
  async invoke(cmd: string, args: Record<string, unknown> = {}) {
    invocations.push({ cmd, args });
    switch (cmd) {
      case "plugin:event|listen": {
        const id = nextId++;
        listeners.set(id, {
          event: String(args.event),
          handler: Number(args.handler),
        });
        return id;
      }
      case "plugin:event|unlisten":
        listeners.delete(Number(args.eventId));
        return null;
      case "speaker_model_status":
        return {
          ready: native.modelReady,
          sizeBytes: MODEL_BYTES,
          partialBytes: native.partialBytes,
        };
      case "download_speaker_model": {
        const tell = (doneBytes: number) =>
          emit("speaker-model-progress", {
            doneBytes,
            totalBytes: MODEL_BYTES,
          });
        native.stopped = false;
        native.partialBytes = MODEL_BYTES / 2;
        tell(native.partialBytes);
        await native.downloading?.promise;
        if (native.stopped) return null;
        if (native.downloadFails) throw native.downloadFails;
        tell(MODEL_BYTES);
        native.partialBytes = 0;
        native.modelReady = true;
        return { ready: true, sizeBytes: MODEL_BYTES, partialBytes: 0 };
      }
      case "stop_speaker_model_download":
        native.stopped = true;
        native.downloading?.release();
        return null;
      case "discard_speaker_model_download":
        native.partialBytes = 0;
        return null;
      case "detect_speakers": {
        await native.starting?.promise;
        native.cancelled = false;
        emit("speaker-progress", 0);
        emit("speaker-progress", 40);
        await native.hold?.promise;
        if (native.cancelled && !native.pastLastCheck)
          throw "Speaker detection was cancelled.";
        if (native.failure) throw native.failure;
        emit("speaker-progress", 100);
        return native.turns;
      }
      case "cancel_speaker_detection":
        native.cancelled = true;
        native.hold?.release();
        return null;
      default:
        return null;
    }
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

const store = () => useDesktopStore.getState();
const flow = () => useSpeakerDetection.getState();
const speakers = () =>
  store().transcriptSegments.map((segment) => segment.speaker);
const called = (cmd: string) =>
  invocations.filter((invocation) => invocation.cmd === cmd);

/** Four sentences of a two-person conversation, saved in the library. */
function open(names: (string | undefined)[] = [], id = "40-1") {
  const texts = ["Hello there.", "How are you?", "Fine, thanks.", "Good."];
  const segments: SavedCaptureSegment[] = texts.map((text, index) => ({
    startMs: index * 2000,
    endMs: index * 2000 + 2000,
    text,
    speaker: names[index] ?? null,
  }));
  store().openCapture({ id, durationMs: 8000, transcript: null, segments });
}

/** Speaker 1 says the first two sentences, speaker 2 the others. */
const twoVoices: SpeakerTurn[] = [
  { startMs: 0, endMs: 3900, speaker: 1 },
  { startMs: 4100, endMs: 8000, speaker: 2 },
];

describe("speaker detection", () => {
  before(() => {
    const globals = globalThis as unknown as Record<string, unknown>;
    globals.window = globalThis;
    globals.__TAURI_INTERNALS__ = tauri;
    globals.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener: () => undefined,
    };
  });

  after(() => setLocale("en"));

  beforeEach(() => {
    invocations.length = 0;
    Object.assign(native, {
      modelReady: true,
      turns: twoVoices,
      downloading: undefined,
      starting: undefined,
      hold: undefined,
      cancelled: false,
      pastLastCheck: false,
      failure: undefined,
      partialBytes: 0,
      stopped: false,
      downloadFails: undefined,
    });
    useSpeakerDetection.setState({
      current: { step: "idle" },
      outcome: undefined,
      speakers: undefined,
    });
    open();
  });

  it("labels the transcript in one undo step", async () => {
    const result = await store().detectSpeakers({ speakers: 2 });
    assert.deepEqual(result, { status: "labelled", speakers: 2 });
    assert.deepEqual(called("detect_speakers")[0]?.args, {
      id: "40-1",
      speakers: 2,
    });
    assert.deepEqual(speakers(), [
      "Speaker 1",
      "Speaker 1",
      "Speaker 2",
      "Speaker 2",
    ]);
    // The text itself is untouched.
    assert.equal(
      store().transcript,
      "Hello there.\n\nHow are you?\n\nFine, thanks.\n\nGood.",
    );
    store().undoTranscriptEdit();
    assert.deepEqual(speakers(), [undefined, undefined, undefined, undefined]);
    store().redoTranscriptEdit();
    assert.equal(speakers()[2], "Speaker 2");
  });

  it("renames a speaker everywhere in one undo step", async () => {
    await store().detectSpeakers();
    assert.equal(called("detect_speakers")[0]?.args.speakers, null);
    store().renameSpeakerEverywhere("Speaker 2", "Ben");
    assert.deepEqual(speakers(), ["Speaker 1", "Speaker 1", "Ben", "Ben"]);
    store().undoTranscriptEdit();
    assert.deepEqual(speakers(), [
      "Speaker 1",
      "Speaker 1",
      "Speaker 2",
      "Speaker 2",
    ]);
  });

  it("changes nothing when another recording was opened meanwhile", async () => {
    holdDetection();
    const running = store().detectSpeakers();
    await waitFor(
      "detection to start",
      () => called("detect_speakers").length > 0,
    );
    open([], "41-1");
    native.hold?.release();
    assert.deepEqual(await running, { status: "stale" });
    assert.deepEqual(speakers(), [undefined, undefined, undefined, undefined]);
    assert.equal(store().transcriptSegments[0]?.captureId, "41-1");
    // Asked for a recording that is not open, it does not even start.
    assert.deepEqual(await store().detectSpeakers({ captureId: "40-1" }), {
      status: "stale",
    });
    assert.equal(called("detect_speakers").length, 1);
  });

  it("changes nothing when the turns come back cancelled", async () => {
    const result = await store().detectSpeakers({ cancelled: () => true });
    assert.deepEqual(result, { status: "cancelled" });
    assert.deepEqual(speakers(), [undefined, undefined, undefined, undefined]);
  });

  it("asks before the first download, then detects with progress", async () => {
    native.modelReady = false;
    const steps: string[] = [];
    const stop = useSpeakerDetection.subscribe(({ current }) => {
      const step =
        "progress" in current
          ? `${current.step} ${current.progress}`
          : current.step;
      if (steps.at(-1) !== step) steps.push(step);
    });
    await flow().start();
    assert.deepEqual(flow().current, {
      step: "consent",
      sizeBytes: MODEL_BYTES,
    });
    assert.equal(called("download_speaker_model").length, 0);
    await flow().download();
    stop();
    assert.deepEqual(steps, [
      "checking",
      "consent",
      "downloading 0",
      "downloading 50",
      "downloading 100",
      "detecting 0",
      "detecting 40",
      "detecting 100",
      "idle",
    ]);
    assert.equal(called("download_speaker_model").length, 1);
    assert.deepEqual(flow().outcome, {
      captureId: "40-1",
      message: "2 speakers found.",
    });
    assert.equal(speakers()[3], "Speaker 2");
  });

  it("does not download when the answer is not now", async () => {
    native.modelReady = false;
    await flow().start();
    await flow().cancel();
    assert.deepEqual(flow().current, { step: "idle" });
    assert.equal(called("download_speaker_model").length, 0);
    assert.equal(called("detect_speakers").length, 0);
  });

  it("pauses the download and goes on where it was", async () => {
    native.modelReady = false;
    native.downloading = held();
    await flow().start();
    const first = flow().download();
    await waitFor("half of the model", () => speakerModelPercent() === 50);
    // The settings show the same download, and a second one does not begin.
    const inSettings = getSpeakerModel();
    await flow().pause();
    await first;
    assert.equal(await inSettings, false);
    assert.equal(called("download_speaker_model").length, 1);
    assert.deepEqual(
      called("stop_speaker_model_download")[0]?.args.attempt,
      called("download_speaker_model")[0]?.args.attempt,
    );
    assert.equal(called("discard_speaker_model_download").length, 0);
    assert.deepEqual(flow().current, {
      step: "consent",
      sizeBytes: MODEL_BYTES,
      partialBytes: MODEL_BYTES / 2,
    });

    native.downloading = undefined;
    await flow().download();
    assert.equal(flow().outcome?.message, "2 speakers found.");
    const attempts = called("download_speaker_model").map(({ args }) =>
      Number(args.attempt),
    );
    assert.ok(attempts[1]! > attempts[0]!);
  });

  it("throws away what came of a download that is given up", async () => {
    native.modelReady = false;
    native.downloading = held();
    await flow().start();
    const running = flow().download();
    await waitFor("half of the model", () => speakerModelPercent() === 50);
    await flow().cancel();
    await running;
    assert.equal(called("discard_speaker_model_download").length, 1);
    assert.deepEqual(flow().current, { step: "idle" });
    assert.equal(flow().outcome, undefined);
    assert.equal(useSpeakerModel.getState().running, false);
  });

  it("offers to go on after the connection was lost", async () => {
    native.modelReady = false;
    native.downloadFails = "The download was interrupted.";
    await flow().start();
    await flow().download();
    assert.deepEqual(flow().current, {
      step: "consent",
      sizeBytes: MODEL_BYTES,
      partialBytes: MODEL_BYTES / 2,
    });
    assert.equal(flow().outcome?.message, "The download was interrupted.");
  });

  it("keeps typed names unless asked to replace them", async () => {
    open([undefined, undefined, undefined, "Ana"]);
    useSpeakerDetection.setState({ speakers: 2 });
    await flow().start();
    assert.deepEqual(flow().current, { step: "choose" });
    assert.equal(called("detect_speakers").length, 0);
    await flow().choose(false);
    assert.equal(called("detect_speakers")[0]?.args.speakers, 2);
    // Ana's speaker is called Ana everywhere.
    assert.deepEqual(speakers(), ["Speaker 1", "Speaker 1", "Ana", "Ana"]);

    open([undefined, undefined, undefined, "Ana"]);
    await flow().start();
    await flow().choose(true);
    assert.deepEqual(speakers(), [
      "Speaker 1",
      "Speaker 1",
      "Speaker 2",
      "Speaker 2",
    ]);
  });

  it("does not ask again about labels it gave itself", async () => {
    await flow().start();
    assert.equal(speakers()[0], "Speaker 1");
    native.turns = [{ startMs: 0, endMs: 8000, speaker: 1 }];
    await flow().start();
    assert.deepEqual(flow().current, { step: "idle" });
    assert.deepEqual(speakers(), [
      "Speaker 1",
      "Speaker 1",
      "Speaker 1",
      "Speaker 1",
    ]);
    assert.equal(flow().outcome?.message, "1 speaker found.");
  });

  it("cancels a detection that is running", async () => {
    holdDetection();
    const running = flow().start();
    await waitFor(
      "detection to start",
      () => flow().current.step === "detecting",
    );
    await flow().cancel();
    await running;
    assert.equal(called("cancel_speaker_detection").length, 1);
    assert.deepEqual(flow().current, { step: "idle" });
    assert.equal(flow().outcome?.message, "Speaker detection was cancelled.");
    assert.deepEqual(speakers(), [undefined, undefined, undefined, undefined]);
  });

  it("changes nothing when Cancel comes after the last window", async () => {
    // Grouping the voice prints of a long recording takes a while: Cancel
    // can come once the app has read the last of the audio.
    holdDetection();
    native.pastLastCheck = true;
    const segments = store().transcriptSegments;
    const running = flow().start();
    await waitFor(
      "detection to start",
      () => flow().current.step === "detecting",
    );
    await flow().cancel();
    await running;
    assert.deepEqual(flow().current, { step: "idle" });
    assert.deepEqual(flow().outcome, {
      captureId: "40-1",
      message: "Speaker detection was cancelled.",
    });
    assert.equal(store().transcriptSegments, segments);
  });

  it("sends Cancel again when the run began after it", async () => {
    const starting = held();
    native.starting = starting;
    const running = flow().start();
    await waitFor("detection to be asked for", () =>
      Boolean(called("detect_speakers").length),
    );
    await flow().cancel();
    // The run begins after the cancel, and clears it...
    holdDetection();
    starting.release();
    // ...so the next progress event sends it again.
    try {
      await waitFor(
        "Cancel to be sent again",
        () => called("cancel_speaker_detection").length > 1,
      );
    } finally {
      native.hold?.release();
    }
    await running;
    assert.equal(flow().outcome?.message, "Speaker detection was cancelled.");
    assert.deepEqual(speakers(), [undefined, undefined, undefined, undefined]);
  });

  it("drops its question when another recording is opened", async () => {
    open(["Ana", undefined, undefined, undefined], "40-1");
    await flow().start();
    assert.deepEqual(flow().current, { step: "choose" });
    open(["Zoe", "Zoe", "Max", "Max"], "41-1");
    assert.deepEqual(flow().current, { step: "idle" });
    await flow().choose(true);
    assert.equal(called("detect_speakers").length, 0);
    assert.deepEqual(speakers(), ["Zoe", "Zoe", "Max", "Max"]);

    // So does the question about the download.
    native.modelReady = false;
    await flow().start();
    assert.equal(flow().current.step, "consent");
    open([], "40-1");
    assert.deepEqual(flow().current, { step: "idle" });
    await flow().download();
    assert.equal(called("download_speaker_model").length, 0);

    // The same recording opened again keeps the question.
    await flow().start();
    open([], "40-1");
    assert.equal(flow().current.step, "consent");
  });

  it("does not detect in a recording opened during the download", async () => {
    native.modelReady = false;
    const downloading = held();
    native.downloading = downloading;
    await flow().start();
    const download = flow().download();
    await waitFor("the download to start", () =>
      Boolean(called("download_speaker_model").length),
    );
    open(["Zoe", "Zoe", "Max", "Max"], "41-1");
    downloading.release();
    await download;
    assert.equal(called("detect_speakers").length, 0);
    assert.deepEqual(flow().current, { step: "idle" });
    assert.deepEqual(flow().outcome, {
      captureId: "40-1",
      message: "Another transcript was opened, so no names were changed.",
    });
    assert.deepEqual(speakers(), ["Zoe", "Zoe", "Max", "Max"]);
  });

  it("reports in the interface language", async () => {
    setLocale("fr");
    try {
      holdDetection();
      const running = flow().start();
      await waitFor(
        "detection to start",
        () => flow().current.step === "detecting",
      );
      await flow().cancel();
      await running;
      assert.equal(
        flow().outcome?.message,
        "La détection des intervenants a été annulée.",
      );
      native.hold = undefined;
      await flow().start();
      assert.equal(flow().outcome?.message, "2 intervenants trouvés.");
      assert.equal(speakers()[0], "Intervenant 1");
    } finally {
      setLocale("en");
    }
  });

  it("offers the download again when the model was damaged", async () => {
    native.failure =
      "The speaker model was damaged and has been removed. Download it again.";
    // The app removes a damaged model, so it is missing afterwards.
    const invoke = tauri.invoke;
    tauri.invoke = async (cmd, args) => {
      if (cmd === "detect_speakers") native.modelReady = false;
      return invoke(cmd, args);
    };
    try {
      await flow().start();
    } finally {
      tauri.invoke = invoke;
    }
    assert.deepEqual(flow().current, {
      step: "consent",
      sizeBytes: MODEL_BYTES,
    });
    assert.equal(flow().outcome?.message, native.failure);
  });

  it("says so when there is no speech, and changes nothing", async () => {
    native.turns = [];
    const segments = store().transcriptSegments;
    await flow().start();
    assert.equal(
      flow().outcome?.message,
      "No speech was found in this recording.",
    );
    assert.equal(store().transcriptSegments, segments);
  });
});
