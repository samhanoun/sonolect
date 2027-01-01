/**
 * A recording that is sent to the native recorder while it is being made.
 *
 * The audio never sits in the web layer: every half second goes to disk on
 * the native side, which transcribes it at pauses and reports the text as
 * `capture-partial` events. That is what lifts the old three-minute limit
 * and shows text while the user is still speaking. On a graphics card,
 * `capture-preview` events show the words before the pause too; they are
 * provisional and never part of the result. A speech-quality
 * recording sends 16 kHz mono, as the native side has always taken it; a
 * high-quality one sends its source's rate and channels as they are, with
 * headers that say so, and the native side converts them.
 */
import {
  languagesHeard,
  normalizeWhisperSegments,
  type DesktopWhisperResult,
  type DesktopWhisperSegmentPayload,
} from "./desktopWhisper";
import type { CaptureQuality } from "./captureStorage";
import {
  PcmBatcher,
  PcmResampler,
  capturePieceSamples,
  floatToPcm16,
  mixToMono,
  pcmBytes,
  pcmLevel,
} from "./pcmStream";
import { getT } from "./i18n";
import type { TranscriptSegment } from "./segmentEditor";

/** The words that start a dictation. */
export type StartWords = {
  words: string;
  /** How the speech model writes them when this user says them. */
  learned: string[];
};

export type LiveCaptureSettings = {
  language?: string;
  modelPath?: string;
  /** An online speech model; the local engine when absent or "local". */
  provider?: string;
  model?: string;
  /** Somebody at the microphone, not a file or the computer's sound. */
  dictation?: boolean;
  /** Whether what is said goes into another app. It stays with the record. */
  intoApp?: boolean;
  /** Nothing of it is kept, whatever the user keeps of a dictation. */
  forget?: boolean;
  /** It goes into a password field: not even a file of its sound is made. */
  secret?: boolean;
  /** How long to go on when it ends in the middle of a word. */
  tailMs?: number;
  /** It begins with the words that started it. They are left out of the text. */
  spokenStart?: StartWords;
  /** "high" keeps a 48 kHz copy of a live recording; speech when absent. */
  quality?: CaptureQuality;
};

export const KEEP_DICTATIONS = ["all", "text", "nothing"] as const;
/** What stays of a dictation into another app once its text is there. */
export type KeepDictation = (typeof KEEP_DICTATIONS)[number];

/** How dictations work, as the native side is told. */
export type DictationOptions = {
  /** The languages the user speaks; any when there are none. */
  languages: string[];
  /** Whispered or very soft speech. */
  quietVoice: boolean;
  /** The speech model writes down in English what is said, if it can. */
  inEnglish?: boolean;
  keep: KeepDictation;
  /** Minutes without use after which the model is freed; 0 for never. */
  freeModelAfter: number;
  /** The words of a dictation into another app are not shown meanwhile. */
  hidesWords?: boolean;
};

/** The rate and channels of the pieces a high-quality recording sends. */
export type PcmFormat = { rate: number; channels: number };

export type LivePartialEvent = {
  captureId: string;
  segments: DesktopWhisperSegmentPayload[];
  /** The language of these, when the speech model tells it. */
  language?: string;
};

/** What the piece that is still being spoken says so far. */
export type LivePreviewEvent = {
  captureId: string;
  /** Where that piece starts. */
  startMs: number;
  text: string;
};

export type LiveCaptureNativeResult = {
  text: string;
  segments?: DesktopWhisperSegmentPayload[];
  language?: string;
  languages?: string[];
  inEnglish?: boolean;
  captureId?: string;
  /** Why a part of it is missing: that part could not be transcribed. */
  problem?: string;
  /** The user wants no record of it, and there is none. */
  notKept?: boolean;
  /** The speech service did not answer, and the local model did the rest. */
  tookOver?: boolean;
};

/** What a finished recording gives. */
export type LiveCaptureResult = DesktopWhisperResult &
  Pick<LiveCaptureNativeResult, "problem" | "notKept" | "tookOver">;

/** The native side of a live recording. Replaced by a fake in tests. */
export type LiveCaptureTransport = {
  begin: (settings: LiveCaptureSettings) => Promise<string>;
  /**
   * Sends one piece; resolves with the length recorded so far. Without a
   * format the piece is 16 kHz mono.
   */
  append: (
    captureId: string,
    pcm: Uint8Array,
    format?: PcmFormat,
  ) => Promise<number>;
  finish: (captureId: string) => Promise<LiveCaptureNativeResult>;
  /**
   * Throws it away or, with `undo`, keeps it for some seconds. Says whether it
   * was kept.
   */
  cancel: (captureId: string, undo?: boolean) => Promise<boolean | void>;
  /** Subscribes to live text; resolves with the unsubscribe function. */
  listen: (
    onPartial: (event: LivePartialEvent) => void,
    onPreview: (event: LivePreviewEvent) => void,
  ) => Promise<() => void>;
};

export type LiveCaptureHandlers = {
  /**
   * Everything understood so far, each time a new stretch is transcribed, and
   * the words after it that are still being spoken. The language is that of
   * the last stretch, when it is known.
   */
  onPartial?: (
    segments: TranscriptSegment[],
    open: string,
    language?: string,
  ) => void;
  /** Loudness from 0 to 1, about fifteen times a second. */
  onLevel?: (level: number) => void;
  /**
   * The recorder refused more audio (the four-hour limit, or the recording is
   * gone). Called once; the caller should stop recording.
   */
  onStalled?: (message: string) => void;
};

/** What the native side answers, as the web layer uses it. */
export function asLiveResult(
  result: LiveCaptureNativeResult,
): LiveCaptureResult {
  return {
    text: result.text.trim(),
    segments: normalizeWhisperSegments(result.segments ?? []),
    ...languagesHeard(result),
    // The native side leaves the id out when the user deleted the note
    // while its last words were transcribed: there is nothing to open.
    ...(result.captureId ? { captureId: result.captureId } : {}),
    ...(result.problem ? { problem: result.problem } : {}),
    ...(result.notKept ? { notKept: true } : {}),
    ...(result.tookOver ? { tookOver: true } : {}),
  };
}

/** Pieces that may wait to be sent before the recording is given up. */
const MAX_WAITING_PIECES = 240;

export class LiveCaptureSession {
  private resampler: PcmResampler | undefined;
  private batcher = new PcmBatcher();
  /** A high-quality recording's format, fixed by its first block. */
  private format: PcmFormat | undefined;
  private readonly heard: DesktopWhisperSegmentPayload[] = [];
  private open: LivePreviewEvent | undefined;
  private queue: Promise<void> = Promise.resolve();
  private waiting = 0;
  private stalled: string | undefined;
  /** The language heard last. */
  private language: string | undefined;
  /** No more audio is taken. */
  private closed = false;
  /** The recording is over; late events are ignored. */
  private ended = false;
  private recordedMs = 0;

  private constructor(
    readonly captureId: string,
    private readonly transport: LiveCaptureTransport,
    private readonly handlers: LiveCaptureHandlers,
    private unlisten: () => void,
    private readonly highQuality: boolean,
  ) {}

  static async start(
    transport: LiveCaptureTransport,
    settings: LiveCaptureSettings,
    handlers: LiveCaptureHandlers = {},
  ): Promise<LiveCaptureSession> {
    // Listen first: the ID is only known once the recording exists.
    const pending: LivePartialEvent[] = [];
    let session: LiveCaptureSession | undefined;
    const unlisten = await transport.listen(
      (event) => {
        if (session) session.receive(event);
        else pending.push(event);
      },
      (event) => session?.preview(event),
    );
    try {
      const captureId = await transport.begin(settings);
      session = new LiveCaptureSession(
        captureId,
        transport,
        handlers,
        unlisten,
        settings.quality === "high",
      );
      pending.forEach((event) => session!.receive(event));
      return session;
    } catch (error) {
      unlisten();
      throw error;
    }
  }

  /** How much audio the native side has confirmed, in milliseconds. */
  get durationMs() {
    return this.recordedMs;
  }

  /** Why the recorder stopped taking audio, if it did. */
  get stalledBy() {
    return this.stalled;
  }

  /** Resolves once everything pushed so far has reached the recorder. */
  async sent(): Promise<void> {
    await this.queue;
  }

  /** The text understood so far. */
  get partialSegments(): TranscriptSegment[] {
    return normalizeWhisperSegments(this.heard).map((segment, index) => ({
      ...segment,
      id: `live-${index + 1}`,
    }));
  }

  private receive(event: LivePartialEvent) {
    if (this.ended || event.captureId !== this.captureId) return;
    this.heard.push(...event.segments);
    if (this.open && this.isFinal(this.open)) this.open = undefined;
    this.language = event.language ?? this.language;
    this.tell();
  }

  private preview(event: LivePreviewEvent) {
    if (this.ended || event.captureId !== this.captureId) return;
    // It can come after the final text of its piece, which wins.
    if (this.isFinal(event)) return;
    this.open = event;
    this.tell();
  }

  /** Whether a piece that starts there has been transcribed. */
  private isFinal({ startMs }: LivePreviewEvent) {
    const last = this.heard.at(-1);
    return last !== undefined && startMs <= last.startMs;
  }

  private tell() {
    this.handlers.onPartial?.(
      this.partialSegments,
      this.open?.text ?? "",
      this.language,
    );
  }

  /**
   * Adds a block of microphone audio at the given sample rate, with
   * `channels` interleaved. A speech-quality recording mixes it to mono and
   * brings it to 16 kHz; a high-quality one sends it as it is, in pieces of
   * half a second, and every block must keep the first one's format.
   */
  push(block: Float32Array, sampleRate: number, channels = 1) {
    if (this.closed || this.stalled) return;
    if (this.highQuality) {
      if (!this.format) {
        this.format = { rate: sampleRate, channels };
        this.batcher = new PcmBatcher(
          capturePieceSamples(sampleRate, channels),
        );
      } else if (
        this.format.rate !== sampleRate ||
        this.format.channels !== channels
      ) {
        this.stall(getT()("native.pcmFormatChanged"));
        return;
      }
      this.handlers.onLevel?.(pcmLevel(block));
      for (const piece of this.batcher.push(floatToPcm16(block)))
        this.send(piece);
      return;
    }
    const mono = mixToMono(block, channels);
    if (this.resampler?.sourceRate !== sampleRate)
      this.resampler = new PcmResampler(sampleRate);
    this.handlers.onLevel?.(pcmLevel(mono));
    for (const piece of this.batcher.push(
      floatToPcm16(this.resampler.push(mono)),
    ))
      this.send(piece);
  }

  private send(piece: Int16Array) {
    if (this.stalled) return;
    if (this.waiting >= MAX_WAITING_PIECES) {
      this.stall(getT()("capture.recorderBehind"));
      return;
    }
    this.waiting += 1;
    this.queue = this.queue.then(async () => {
      if (this.stalled) return;
      try {
        this.recordedMs = await this.transport.append(
          this.captureId,
          pcmBytes(piece),
          this.format,
        );
      } catch (error) {
        this.stall(error instanceof Error ? error.message : String(error));
      } finally {
        this.waiting -= 1;
      }
    });
  }

  private stall(message: string) {
    if (this.stalled) return;
    this.stalled = message;
    if (!this.closed) this.handlers.onStalled?.(message);
  }

  /**
   * Ends the recording and returns its transcript. Audio recorded before the
   * recorder stalled is still transcribed and kept.
   */
  async finish(): Promise<LiveCaptureResult> {
    if (this.closed) throw new Error("This recording has already ended.");
    const rest = this.batcher.flush();
    if (rest) this.send(rest);
    this.closed = true;
    await this.queue;
    try {
      return asLiveResult(await this.transport.finish(this.captureId));
    } finally {
      this.ended = true;
      this.unlisten();
    }
  }

  /**
   * Stops and throws the recording away. With `undo` the native side keeps it
   * for some seconds, with everything said so far; the answer is whether it
   * does.
   */
  async cancel(undo = false): Promise<boolean> {
    if (this.closed) return false;
    const rest = undo && this.batcher.flush();
    if (rest) this.send(rest);
    this.closed = true;
    this.ended = true;
    if (!undo) this.stalled ??= "cancelled";
    await this.queue;
    try {
      const kept = await (undo
        ? this.transport.cancel(this.captureId, true)
        : this.transport.cancel(this.captureId));
      return kept === true;
    } finally {
      this.unlisten();
    }
  }
}

/** More than this, and telling them apart is a guess again. */
export const MOST_LANGUAGES = 6;

/** The languages of the user as they were saved: known ones, each once. */
export function parseMyLanguages(
  saved: unknown,
  known: readonly string[],
): string[] {
  if (!Array.isArray(saved)) return [];
  return [...new Set(saved)]
    .filter(
      (code): code is string =>
        typeof code === "string" && code !== "auto" && known.includes(code),
    )
    .slice(0, MOST_LANGUAGES);
}
