import { createAuthHeaders } from "./localDevAuth";
import {
  transcribeWithDesktopWhisper,
  type DesktopWhisperResult,
} from "./desktopWhisper";
import type { TranscriptSegment } from "./segmentEditor";
import type { ModelChoice } from "./providerSettings";
import { isTauriRuntime } from "./desktopNative";
import { getT } from "./i18n";

/** Explains why local transcription could not run, without blaming the model in the browser preview. */
export function localUnavailableMessage(
  inDesktopApp = isTauriRuntime(),
): string {
  return inDesktopApp
    ? getT()("voice.localUnavailableApp")
    : getT()("voice.localUnavailablePreview");
}

/**
 * Whether the browser preview can turn speech into text with these settings.
 * The preview has no speech engine of its own. Only a developer build pointed
 * at a Sonolect API (`VITE_SONOLECT_API_URL`), with Cloud enabled and the
 * local speech choice, sends the audio to that API. An online speech model
 * needs the app's key store, so it fails in the preview and does not fall
 * back to the API.
 */
export function previewCanTranscribe(
  {
    privacyLevel,
    sttProvider,
  }: {
    privacyLevel: "local" | "cloud";
    sttProvider: ModelChoice["provider"];
  },
  apiConfigured = isVoiceApiConfigured(),
): boolean {
  return privacyLevel === "cloud" && sttProvider === "local" && apiConfigured;
}

export type VoiceCaptureMetadata = {
  durationMs: number;
  mimeType: string;
  sizeBytes: number;
};

type AudioJobStatus = "queued" | "processing" | "completed" | "failed";

type AudioJobResponse = {
  id?: string;
  jobId?: string;
  status?: AudioJobStatus;
  transcriptId?: string;
  message?: string;
};

export type TranscriptJobResult = {
  /** Only a part of it could be transcribed. */
  partMissing?: boolean;
  jobId?: string;
  /** The API's id for the transcript a job will write; never text to show. */
  transcriptId?: string;
  transcript?: string;
  segments?: TranscriptSegment[];
  /** The language it was spoken in, when the engine tells. */
  language?: string;
  /** All of its languages, the main one first, when it has more than one. */
  languages?: string[];
  /** The speech model wrote down in English what was said in `language`. */
  inEnglish?: boolean;
  /** The saved recording behind this transcript, for playback in the editor. */
  captureId?: string;
  /** The user keeps no record of dictations: there is none of this one. */
  notKept?: boolean;
  status: "submitted" | "completed" | "offline";
  message?: string;
};

export type SubmitCapturedAudioOptions = {
  processingMode?: "local" | "cloud" | undefined;
  modelPath?: string;
  canUseCloud?: () => boolean;
  signal?: AbortSignal | undefined;
  cloudTranscriber?: (
    audio: Blob,
    metadata: VoiceCaptureMetadata,
  ) => Promise<DesktopWhisperResult>;
  apiUrl?: string;
  fetchImpl?: typeof fetch;
  language?: string;
  desktopTranscriber?: (
    audio: Blob,
    metadata: VoiceCaptureMetadata,
    language?: string,
    modelPath?: string,
  ) => Promise<DesktopWhisperResult | undefined>;
};

const API_URL = import.meta.env?.VITE_SONOLECT_API_URL?.trim();
const AUDIO_JOBS_PATH = "/audio/jobs";

function cloudAllowed(options: SubmitCapturedAudioOptions): boolean {
  return (
    options.processingMode === "cloud" &&
    !options.signal?.aborted &&
    (options.canUseCloud?.() ?? true)
  );
}

/** The parts of `AbortSignal` that older WebKit may lack. */
export type SignalStatics = {
  timeout?: (ms: number) => AbortSignal;
  any?: (signals: AbortSignal[]) => AbortSignal;
};

/**
 * The signal one request is sent with: it aborts after `ms`, or as soon as
 * `signal` does. The WebKit of older macOS versions lacks `AbortSignal.any`,
 * and on macOS 10.15 `AbortSignal.timeout` too, so the same is built there
 * with a controller, a timer and a listener on `signal`. Both go once the
 * time is up or `signal` aborts, or sooner with `settle`.
 */
export function requestSignal(
  signal: AbortSignal | undefined,
  ms: number,
  statics: SignalStatics = AbortSignal as SignalStatics,
): { signal: AbortSignal; settle: () => void } {
  if (statics.timeout && (!signal || statics.any)) {
    const timeout = statics.timeout(ms);
    return {
      signal: signal && statics.any ? statics.any([signal, timeout]) : timeout,
      settle: () => undefined,
    };
  }
  const controller = new AbortController();
  const settle = () => {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  };
  const onAbort = () => {
    settle();
    controller.abort(signal?.reason);
  };
  const timer = setTimeout(() => {
    settle();
    controller.abort(
      new DOMException("The request timed out.", "TimeoutError"),
    );
  }, ms);
  if (signal?.aborted) onAbort();
  else signal?.addEventListener("abort", onAbort);
  return { signal: controller.signal, settle };
}

function guardedFetch(options: SubmitCapturedAudioOptions): typeof fetch {
  const request = options.fetchImpl ?? fetch;
  return (input, init) => {
    if (!cloudAllowed(options)) throw new Error(getT()("voice.localOnly"));
    const { signal, settle } = requestSignal(options.signal, 60_000);
    // An answer still has its body to read, which the time limit covers
    // too, as AbortSignal.timeout's does: only a failed request settles.
    return request(input, { ...init, signal }).catch((error: unknown) => {
      settle();
      throw error;
    });
  };
}

export function isVoiceApiConfigured() {
  return Boolean(API_URL);
}

export function createCapturedAudioJobPayload(
  audio: Blob,
  metadata: VoiceCaptureMetadata,
  language?: string,
) {
  const payload: Record<string, unknown> = {
    fileName: `sonolect-capture.${extensionForMime(metadata.mimeType)}`,
    mimeType: metadata.mimeType,
    sizeBytes: metadata.sizeBytes || audio.size,
    durationMs: Math.max(1, Math.round(metadata.durationMs)),
    source: "desktop" as const,
    transcriptTitle: "Desktop voice capture",
  };
  if (language && language !== "auto") {
    payload.language = language;
  }
  return payload;
}

export async function submitCapturedAudio(
  audio: Blob,
  metadata: VoiceCaptureMetadata,
  options: SubmitCapturedAudioOptions = {},
): Promise<TranscriptJobResult> {
  const desktopResult = await (
    options.desktopTranscriber ?? transcribeWithDesktopWhisper
  )(audio, metadata, options.language, options.modelPath).catch(
    () => undefined,
  );
  if (desktopResult) {
    return {
      status: "completed",
      transcript: desktopResult.text.trim(),
      segments: desktopResult.segments,
      ...(desktopResult.captureId
        ? { captureId: desktopResult.captureId }
        : {}),
      message: getT()("voice.localWhisper"),
    };
  }

  if (!cloudAllowed(options)) {
    return offlineResult(localUnavailableMessage());
  }
  const apiUrl = options.apiUrl ?? API_URL;
  if (!apiUrl) {
    return offlineResult(getT()("voice.notConfigured"));
  }

  const fetchImpl = guardedFetch(options);

  try {
    const endpoint = new URL(AUDIO_JOBS_PATH, apiUrl).toString();
    const headers: Record<string, string> = {
      ...createAuthHeaders(),
      "content-type": "application/json",
    };

    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(
        createCapturedAudioJobPayload(audio, metadata, options.language),
      ),
    });

    if (!response.ok) {
      throw new Error(getT()("voice.jobFailed", { status: response.status }));
    }

    const payload = (await response
      .json()
      .catch(() => ({}))) as AudioJobResponse;
    const jobId = payload.jobId ?? payload.id;
    if (jobId) {
      await uploadCapturedAudioBinary(
        fetchImpl,
        apiUrl,
        jobId,
        audio,
        metadata,
      );
    }

    const result: TranscriptJobResult = {
      status: payload.status === "completed" ? "completed" : "submitted",
      message: jobId
        ? getT()("voice.sentForTranscription")
        : (payload.message ?? getT()("voice.sentForTranscription")),
    };

    if (jobId) result.jobId = jobId;
    if (payload.transcriptId) result.transcriptId = payload.transcriptId;

    return result;
  } catch (error) {
    return offlineResult(
      error instanceof Error
        ? getT()("voice.unreachableBecause", { reason: error.message })
        : getT()("voice.unreachable"),
    );
  }
}

const TRANSCRIBE_PATH = "/v1/transcribe";
const POLISH_PATH = "/v1/polish";

async function cloudTranscribe(
  audio: Blob,
  metadata: VoiceCaptureMetadata,
  apiUrl: string,
  options: SubmitCapturedAudioOptions,
): Promise<string> {
  const fetchImpl = guardedFetch(options);
  const url = new URL(TRANSCRIBE_PATH, apiUrl);
  if (options.language && options.language !== "auto") {
    url.searchParams.set("language", options.language);
  }
  const response = await fetchImpl(url.toString(), {
    method: "POST",
    headers: {
      ...createAuthHeaders(),
      "content-type": metadata.mimeType || audio.type || "audio/webm",
    },
    body: audio,
  });
  if (!response.ok) {
    throw new Error(
      getT()("voice.transcribeFailed", { status: response.status }),
    );
  }
  const payload = (await response.json().catch(() => ({}))) as {
    transcript?: string;
  };
  return (payload.transcript ?? "").trim();
}

async function cloudPolish(
  transcript: string,
  apiUrl: string,
  options: SubmitCapturedAudioOptions,
): Promise<string> {
  const fetchImpl = guardedFetch(options);
  const url = new URL(POLISH_PATH, apiUrl).toString();
  const response = await fetchImpl(url, {
    method: "POST",
    headers: { ...createAuthHeaders(), "content-type": "application/json" },
    body: JSON.stringify({ transcript, locale: options.language }),
  });
  if (!response.ok) {
    throw new Error(getT()("voice.polishFailed", { status: response.status }));
  }
  const payload = (await response.json().catch(() => ({}))) as {
    polished?: string;
  };
  return (payload.polished ?? transcript).trim();
}

/**
 * Cloud-default dictation loop: desktop Whisper first (local-first), then cloud
 * STT (/v1/transcribe) + Gemini polish (/v1/polish), then the existing
 * job-based submission / offline retention as fallback.
 */
export async function submitCapturedAudioCloud(
  audio: Blob,
  metadata: VoiceCaptureMetadata,
  options: SubmitCapturedAudioOptions = {},
): Promise<TranscriptJobResult> {
  if (options.cloudTranscriber && cloudAllowed(options)) {
    try {
      const result = await options.cloudTranscriber(audio, metadata);
      return {
        status: "completed",
        transcript: result.text,
        segments: result.segments,
        ...(result.captureId ? { captureId: result.captureId } : {}),
        message: getT()("voice.onlineModel"),
      };
    } catch (error) {
      return offlineResult(
        error instanceof Error ? error.message : String(error),
      );
    }
  }
  const desktopResult = await (
    options.desktopTranscriber ?? transcribeWithDesktopWhisper
  )(audio, metadata, options.language, options.modelPath).catch(
    () => undefined,
  );
  if (desktopResult) {
    return {
      status: "completed",
      transcript: desktopResult.text.trim(),
      segments: desktopResult.segments,
      ...(desktopResult.captureId
        ? { captureId: desktopResult.captureId }
        : {}),
      message: getT()("voice.localWhisper"),
    };
  }

  if (!cloudAllowed(options)) {
    return offlineResult(localUnavailableMessage());
  }
  const apiUrl = options.apiUrl ?? API_URL;
  if (apiUrl) {
    try {
      const transcript = await cloudTranscribe(
        audio,
        metadata,
        apiUrl,
        options,
      );
      if (transcript) {
        const polished = await cloudPolish(transcript, apiUrl, options).catch(
          () => transcript,
        );
        return {
          status: "completed",
          transcript: polished,
          message: getT()("voice.cloudPolish"),
        };
      }
    } catch {
      // fall through to the job-based / offline path
    }
  }

  return submitCapturedAudio(audio, metadata, {
    ...options,
    desktopTranscriber: async () => undefined,
  });
}

async function uploadCapturedAudioBinary(
  fetchImpl: typeof fetch,
  apiUrl: string,
  jobId: string,
  audio: Blob,
  metadata: VoiceCaptureMetadata,
) {
  const uploadEndpoint = new URL(
    `${AUDIO_JOBS_PATH}/${encodeURIComponent(jobId)}/audio`,
    apiUrl,
  ).toString();
  const uploadHeaders: Record<string, string> = {
    ...createAuthHeaders(),
    "content-type": metadata.mimeType || audio.type || "audio/webm",
  };
  const uploadResponse = await fetchImpl(uploadEndpoint, {
    method: "POST",
    headers: uploadHeaders,
    body: audio,
  });
  if (!uploadResponse.ok) {
    throw new Error(
      getT()("voice.uploadFailed", { status: uploadResponse.status }),
    );
  }
}

function offlineResult(message: string): TranscriptJobResult {
  return { status: "offline", message };
}

function extensionForMime(mimeType: string) {
  if (mimeType.includes("mp4")) return "m4a";
  if (mimeType.includes("ogg")) return "ogg";
  if (mimeType.includes("wav")) return "wav";
  return "webm";
}
