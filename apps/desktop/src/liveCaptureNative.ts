/**
 * The browser and desktop halves of a live recording: reading the microphone
 * as raw samples, and the native commands that record them.
 */
import type { CaptureQuality } from "./captureStorage";
import {
  LiveCaptureSession,
  type DictationOptions,
  type LiveCaptureHandlers,
  type LiveCaptureNativeResult,
  type LiveCaptureResult,
  type LiveCaptureSettings,
  type LiveCaptureTransport,
  type LivePartialEvent,
  type LivePreviewEvent,
  type PcmFormat,
} from "./liveCapture";
import { localizeNativeMessage } from "./nativeMessages";
import { interleave } from "./pcmStream";
import { nativeProviderCall } from "./providerSettings";
import type { TranscriptSegment } from "./segmentEditor";

export type PcmSource = {
  sampleRate: number;
  /** Channels in each block, interleaved: 1, or 2 in high quality. */
  channels?: number;
  /** "worklet" on the audio thread, or the older "processor" fallback. */
  kind: "worklet" | "processor";
  /** Hands over the audio that does not fill a block yet. */
  flush?: () => Promise<void>;
  close: () => Promise<void>;
};

const WORKLET_URL = "/pcm-capture.worklet.js";

/**
 * The context the microphone is read in: at 16 kHz for speech, which most
 * webviews resample to themselves when asked, or at 48 kHz in high quality.
 * A webview that refuses the rate gives its own, which the web layer (for
 * speech) or the native side (in high quality) converts.
 */
function createContext(sampleRate: number): AudioContext {
  try {
    return new AudioContext({ sampleRate });
  } catch {
    return new AudioContext();
  }
}

/** A context with the reader of the audio thread in it, ready to be used. */
export type PreparedContext = {
  context: AudioContext;
  /** Without audio worklets, the older script processor reads. */
  worklets: boolean;
  /** It is not needed after all. */
  discard: () => Promise<void>;
};

/** Made while the microphone opens, so that a recording waits for one only. */
export async function prepareContext(
  quality: CaptureQuality = "speech",
): Promise<PreparedContext | undefined> {
  if (typeof AudioContext === "undefined") return undefined;
  const context = createContext(quality === "high" ? 48000 : 16000);
  let worklets = true;
  try {
    // Older webviews do not even have `audioWorklet`.
    await context.audioWorklet.addModule(WORKLET_URL);
  } catch {
    worklets = false;
  }
  return {
    context,
    worklets,
    discard: async () => {
      if (context.state !== "closed") await context.close();
    },
  };
}

/**
 * How many channels to record: two only in high quality, and only from a
 * microphone that reports two. WebKit reports no channel count, so its
 * microphones record mono; a node set to two channels would only copy a
 * mono source, so it cannot tell either.
 */
export function captureChannels(
  stream: MediaStream,
  quality: CaptureQuality = "speech",
): 1 | 2 {
  if (quality !== "high") return 1;
  const track = stream.getAudioTracks?.()[0];
  return track?.getSettings?.().channelCount === 2 ? 2 : 1;
}

/**
 * Reads a microphone stream as blocks of samples: mono, or in high quality
 * the microphone's two channels interleaved when it has them. `onBlock` gets
 * each block with the rate it was captured at and its channel count.
 */
export async function openPcmSource(
  stream: MediaStream,
  onBlock: (block: Float32Array, sampleRate: number, channels?: number) => void,
  quality: CaptureQuality = "speech",
  ready?: PreparedContext,
): Promise<PcmSource> {
  const prepared = ready ?? (await prepareContext(quality));
  if (!prepared) throw new Error("error.micUnavailable");
  const { context, worklets } = prepared;
  const sampleRate = context.sampleRate;
  const channels = captureChannels(stream, quality);
  const source = context.createMediaStreamSource(stream);
  // Silent path to the output, so every webview keeps pulling audio through.
  const sink = context.createGain();
  sink.gain.value = 0;
  sink.connect(context.destination);

  let node: AudioNode;
  let kind: PcmSource["kind"];
  let flush: PcmSource["flush"];
  try {
    if (!worklets) throw new Error("No audio worklets.");
    const worklet = new AudioWorkletNode(context, "pcm-capture", {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      channelCount: channels,
      channelCountMode: "explicit",
      processorOptions: { channels },
    });
    let flushed = () => {};
    worklet.port.onmessage = (
      event: MessageEvent<Float32Array | "flushed">,
    ) => {
      if (event.data === "flushed") flushed();
      else onBlock(event.data, sampleRate, channels);
    };
    flush = () =>
      new Promise<void>((resolve) => {
        flushed = resolve;
        worklet.port.postMessage("flush");
      });
    node = worklet;
    kind = "worklet";
  } catch {
    // Webviews without audio worklets still have the script processor.
    const processor = context.createScriptProcessor(4096, channels, channels);
    processor.onaudioprocess = (event) =>
      onBlock(
        interleave(
          Array.from({ length: channels }, (_, index) =>
            event.inputBuffer.getChannelData(index).slice(),
          ),
        ),
        sampleRate,
        channels,
      );
    node = processor;
    kind = "processor";
  }
  source.connect(node);
  node.connect(sink);
  // Not awaited: started without a click in the window (a global hotkey),
  // a webview may keep the context suspended and never settle this promise.
  // The caller notices that no audio arrives.
  if (context.state === "suspended")
    void context.resume().catch(() => undefined);

  return {
    sampleRate,
    channels,
    kind,
    ...(flush ? { flush } : {}),
    close: async () => {
      source.disconnect();
      node.disconnect();
      sink.disconnect();
      if (node instanceof AudioWorkletNode) node.port.onmessage = null;
      else (node as ScriptProcessorNode).onaudioprocess = null;
      if (context.state !== "closed") await context.close();
    },
  };
}

/**
 * The headers of one piece: the recording it belongs to and, for a
 * high-quality recording, its rate and channels. A piece without them is
 * 16 kHz mono, as the native side has always taken it.
 */
export function captureAppendHeaders(
  captureId: string,
  format?: PcmFormat,
): Record<string, string> {
  return {
    "x-sonolect-capture": captureId,
    ...(format
      ? {
          "x-sonolect-rate": String(format.rate),
          "x-sonolect-channels": String(format.channels),
        }
      : {}),
  };
}

let options: DictationOptions | undefined;
let told: Promise<unknown> = Promise.resolve();

/**
 * Tells the native side how dictations work: when the app starts, and at each
 * change. A recording that begins meanwhile waits for it, so that a dictation
 * the user wants no record of never gets one.
 */
export function sendDictationOptions(
  next: DictationOptions,
  call: typeof nativeProviderCall = nativeProviderCall,
): Promise<unknown> {
  options = next;
  told = told
    .catch(() => undefined)
    .then(() => call("set_dictation_options", { options: next }));
  // Whoever begins a recording hears about a failure.
  void told.catch(() => undefined);
  return told;
}

/** What was told last has arrived. After a failure it is told once more. */
export async function dictationOptionsArrived(
  call: typeof nativeProviderCall = nativeProviderCall,
): Promise<void> {
  try {
    await told;
  } catch {
    if (options) await sendDictationOptions(options, call);
  }
}

/** The desktop app's recorder commands. */
export const nativeLiveCapture: LiveCaptureTransport = {
  begin: async (settings: LiveCaptureSettings) => {
    await dictationOptionsArrived();
    return nativeProviderCall<string>("capture_begin", {
      language: settings.language,
      modelPath: settings.modelPath?.trim() || undefined,
      provider: settings.provider,
      model: settings.model,
      quality: settings.quality,
      dictation: settings.dictation,
      intoApp: settings.intoApp,
      ...(settings.forget ? { forget: true } : {}),
      ...(settings.secret ? { secret: true } : {}),
      ...(settings.spokenStart ? { spokenStart: settings.spokenStart } : {}),
    });
  },
  append: (captureId, pcm, format) =>
    nativeProviderCall<number>(
      "capture_append",
      pcm,
      captureAppendHeaders(captureId, format),
    ),
  finish: (captureId) =>
    nativeProviderCall<LiveCaptureNativeResult>("capture_finish", {
      id: captureId,
    }),
  cancel: (captureId, undo) =>
    nativeProviderCall<boolean>("capture_cancel", {
      id: captureId,
      ...(undo ? { undo } : {}),
    }),
  listen: async (onPartial, onPreview) => {
    const { listen } = await import("@tauri-apps/api/event");
    const unlisteners = [
      await listen<LivePartialEvent>("capture-partial", (event) =>
        onPartial(event.payload),
      ),
      await listen<LivePreviewEvent>("capture-preview", (event) =>
        onPreview(event.payload),
      ),
    ];
    return () => unlisteners.forEach((unlisten) => unlisten());
  },
};

export type LiveRecording = {
  captureId: string;
  /** Stops the microphone feed and resolves with the whole transcript. */
  /** `onHeard`: the last sound is in, and the microphone is let go. */
  finish: (
    onHeard?: () => void,
  ) => Promise<LiveCaptureResult & { durationMs: number }>;
  /**
   * Stops and throws the recording away, or keeps it for an undo. Says
   * whether it was kept.
   */
  cancel: (undo?: boolean) => Promise<boolean | void>;
};

/** How long the first block of microphone audio may take to arrive. */
const FIRST_AUDIO_MS = 1500;
/** How long the last frames may take to arrive when a recording ends. */
const FLUSH_MS = 100;
/** A voice falls this far below its loudest between and after words. */
const QUIET_PART = 0.06;
/** Below this, about -54 dB, nothing is a voice. */
const QUIET_LEVEL = 0.002;
/** Two blocks, 128 ms: longer than the gap before a final "t" or "k". */
const QUIET_BLOCKS = 2;

/**
 * Tells whether somebody is still speaking, from the loudness of the blocks.
 * The key is often let go during the last syllable.
 */
export class LastWord {
  private loudest = 0;
  private quietBlocks = QUIET_BLOCKS;
  private wake = () => {};

  hear(level: number) {
    this.loudest = Math.max(level, this.loudest * 0.995);
    const quiet = level < Math.max(QUIET_LEVEL, this.loudest * QUIET_PART);
    this.quietBlocks = quiet ? this.quietBlocks + 1 : 0;
    if (this.isOver) this.wake();
  }

  get isOver(): boolean {
    return this.quietBlocks >= QUIET_BLOCKS;
  }

  /** Resolves at once when nobody speaks, and after `longestMs` at the latest. */
  async over(longestMs: number): Promise<void> {
    if (this.isOver || longestMs <= 0) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    await new Promise<void>((resolve) => {
      this.wake = resolve;
      timer = setTimeout(resolve, longestMs);
    });
    clearTimeout(timer);
  }
}

/**
 * Records a microphone stream through the native recorder: no length limit
 * short of four hours, and text arrives while the user is still speaking.
 * Resolves with `undefined` when the audio capture cannot start, or when no
 * audio arrives (a webview may refuse to run audio processing for a recording
 * started without a click), so the caller can fall back to the
 * short-recording path. When the recorder itself refuses, no other path would
 * work either: it rejects with the reason. The stream itself stays the
 * caller's to stop.
 *
 * The recorder and the microphone feed start together, so that the first
 * words are not lost while the recorder creates its files.
 */
export async function recordLive(
  stream: MediaStream,
  settings: LiveCaptureSettings,
  handlers: LiveCaptureHandlers = {},
  transport: LiveCaptureTransport = nativeLiveCapture,
  open: typeof openPcmSource = openPcmSource,
  firstAudioMs = FIRST_AUDIO_MS,
): Promise<LiveRecording | undefined> {
  let recorder: LiveCaptureSession | undefined;
  /** What was said before the recorder was ready. */
  const early: Parameters<LiveCaptureSession["push"]>[] = [];
  const lastWord = new LastWord();
  const told: LiveCaptureHandlers = {
    ...handlers,
    onLevel: (level) => {
      lastWord.hear(level);
      handlers.onLevel?.(level);
    },
  };
  let heard = () => {};
  const firstAudio = new Promise<boolean>((resolve) => {
    heard = () => resolve(true);
  });
  const [started, opened] = await Promise.allSettled([
    LiveCaptureSession.start(transport, { ...settings, dictation: true }, told),
    open(
      stream,
      (block, sampleRate, channels) => {
        heard();
        if (recorder) recorder.push(block, sampleRate, channels);
        else early.push([block, sampleRate, channels]);
      },
      settings.quality,
    ),
  ]);
  if (started.status === "rejected" || opened.status === "rejected") {
    if (opened.status === "fulfilled")
      await opened.value.close().catch(() => undefined);
    if (started.status === "fulfilled")
      await started.value.cancel().catch(() => undefined);
    if (started.status === "rejected") throw started.reason;
    return undefined;
  }
  const session = started.value;
  const source = opened.value;
  /** What the microphone has given, but not handed over yet. */
  const lastBlocks = async () => {
    if (source.flush)
      await Promise.race([
        source.flush().catch(() => undefined),
        new Promise<void>((resolve) => setTimeout(resolve, FLUSH_MS)),
      ]);
  };
  recorder = session;
  for (const block of early) session.push(...block);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flowing = await Promise.race([
    firstAudio,
    new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), firstAudioMs);
    }),
  ]);
  clearTimeout(timer);
  if (!flowing) {
    await source.close().catch(() => undefined);
    await session.cancel().catch(() => undefined);
    return undefined;
  }
  return {
    captureId: session.captureId,
    finish: async (onHeard) => {
      await lastWord.over(settings.tailMs ?? 0);
      await lastBlocks();
      onHeard?.();
      // No block arrives from here on. The transcript does not wait for the
      // audio device to close.
      void source.close().catch(() => undefined);
      const result = await session.finish();
      return { ...result, durationMs: session.durationMs };
    },
    cancel: async (undo) => {
      if (undo) await lastBlocks();
      await source.close().catch(() => undefined);
      return await session.cancel(undo);
    },
  };
}

/** Which sound a recording started in the Studio takes. */
export const CAPTURE_SOURCES = ["microphone", "system"] as const;
export type CaptureSource = (typeof CAPTURE_SOURCES)[number];
export const CAPTURE_SOURCE_KEY = "sonolect.captureSource";

function browserStorage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

export function loadCaptureSource(
  storage: Pick<Storage, "getItem"> | undefined = browserStorage(),
): CaptureSource {
  try {
    return storage?.getItem(CAPTURE_SOURCE_KEY) === "system"
      ? "system"
      : "microphone";
  } catch {
    return "microphone";
  }
}

export function saveCaptureSource(
  source: CaptureSource,
  storage:
    Pick<Storage, "setItem" | "removeItem"> | undefined = browserStorage(),
): void {
  try {
    if (source === "system") storage?.setItem(CAPTURE_SOURCE_KEY, source);
    else storage?.removeItem(CAPTURE_SOURCE_KEY);
  } catch {
    // Without storage the choice lasts until the app closes.
  }
}

export type SystemAudioEnded = { id: string; message: string };

/**
 * The desktop app's system-audio feed: what is playing on this computer,
 * recorded natively and added to a live recording without passing through
 * the window. Replaced by a fake in tests.
 */
export type SystemAudioFeed = {
  available: () => Promise<boolean>;
  /** Feeds the recording until `stop`. */
  start: (captureId: string) => Promise<void>;
  /** Resolves once all of the audio is in the recording. */
  stop: () => Promise<void>;
  /** Loudness, and a feed that ended by itself. Resolves with unsubscribe. */
  listen: (handlers: {
    onLevel: (level: number) => void;
    onEnded: (event: SystemAudioEnded) => void;
  }) => Promise<() => void>;
};

export const nativeSystemAudio: SystemAudioFeed = {
  available: () =>
    nativeProviderCall<boolean>("check_system_audio_available").catch(
      () => false,
    ),
  start: (captureId) =>
    nativeProviderCall<void>("start_system_audio_capture", { id: captureId }),
  stop: () => nativeProviderCall<void>("stop_system_audio_capture"),
  listen: async ({ onLevel, onEnded }) => {
    const { listen } = await import("@tauri-apps/api/event");
    const stops = await Promise.all([
      listen<number>("system-audio-level", (event) => onLevel(event.payload)),
      listen<SystemAudioEnded>("system-audio-ended", (event) =>
        onEnded(event.payload),
      ),
    ]);
    return () => stops.forEach((stop) => stop());
  },
};

/**
 * Records what is playing on this computer through the native recorder,
 * with the same limits and live text as a microphone recording. Unlike
 * `recordLive` there is nothing to fall back to, so it rejects with the
 * reason when the recorder or the feed cannot start.
 */
export async function recordSystemAudio(
  settings: LiveCaptureSettings,
  handlers: LiveCaptureHandlers = {},
  transport: LiveCaptureTransport = nativeLiveCapture,
  feed: SystemAudioFeed = nativeSystemAudio,
  now: () => number = Date.now,
): Promise<LiveRecording> {
  const session = await LiveCaptureSession.start(transport, settings, handlers);
  let unlisten = () => {};
  let startedAt = 0;
  let started = false;
  let endedEarly: string | undefined;
  let over = false;
  const close = async () => {
    over = true;
    handlers.onLevel?.(0);
    unlisten();
    await feed.stop().catch(() => undefined);
  };
  try {
    unlisten = await feed.listen({
      onLevel: (level) => {
        if (!over) handlers.onLevel?.(level);
      },
      onEnded: (event) => {
        if (over || event.id !== session.captureId) return;
        const message = localizeNativeMessage(event.message);
        if (started) handlers.onStalled?.(message);
        else endedEarly ??= message;
      },
    });
    await feed.start(session.captureId);
    // A recorder that exits at once (its process can end before the start
    // is acknowledged) never started: say why instead of recording nothing.
    if (endedEarly !== undefined) throw new Error(endedEarly);
    started = true;
    startedAt = now();
  } catch (error) {
    await close();
    await session.cancel().catch(() => undefined);
    throw error;
  }
  return {
    captureId: session.captureId,
    finish: async () => {
      const durationMs = Math.max(0, now() - startedAt);
      await close();
      return { ...(await session.finish()), durationMs };
    },
    cancel: async () => {
      await close();
      await session.cancel();
    },
  };
}
