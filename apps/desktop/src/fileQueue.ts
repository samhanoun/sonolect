/**
 * Audio and video files the user dropped or picked, transcribed one after the
 * other while the rest of the app goes on. The native side
 * (`src-tauri/src/file_import.rs`) keeps their paths and reads them; this is
 * the list, and the order.
 */
import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import type { DesktopWhisperResult } from "./desktopWhisper";
import { useNotesChanged } from "./notesChanged";
import {
  nativeProviderCall,
  setProviderMode,
  usesSpeechService,
  useProviderStore,
} from "./providerSettings";
import {
  singleCaptureId,
  type SavedCaptureSegment,
  type TranscriptSegment,
} from "./segmentEditor";
import { useDesktopStore, type CaptureVersion } from "./store/appStore";

/** A file as the native side names it. */
export type FileOfUser = { id: string; name: string; sizeBytes: number };

export type QueuedFile = FileOfUser & {
  state: "waiting" | "working" | "done" | "failed";
  /** Its recording in the library, once there is one. */
  captureId?: string | undefined;
  /** Not every file says how long it is. */
  durationMs?: number | undefined;
  /** How far into the file the text has got. */
  transcribedMs: number;
  /** The words heard last, while it is transcribed. */
  heard?: string | undefined;
  error?: string | undefined;
  /** The finished text; empty when nobody speaks. */
  result?: { text: string; segments: TranscriptSegment[] };
  /** Only the first four hours were taken. */
  cut?: boolean;
};

/** A recording as the library keeps it. */
type SavedNote = {
  id: string;
  durationMs: number;
  transcript: string | null;
  segments?: SavedCaptureSegment[] | null;
  hlc?: CaptureVersion;
};

type FileTranscript = DesktopWhisperResult & {
  durationMs: number;
  cut: boolean;
};

export type FileWishes = {
  language: string;
  modelPath: string;
  provider?: string;
  model?: string;
};

type FileQueue = {
  files: QueuedFile[];
  /** Files are being dragged over the window. */
  over: boolean;
};

export const useFileQueue = create<FileQueue>(() => ({
  files: [],
  over: false,
}));

const files = () => useFileQueue.getState().files;
const update = (id: string, change: Partial<QueuedFile>) =>
  useFileQueue.setState((queue) => ({
    files: queue.files.map((file) =>
      file.id === id ? { ...file, ...change } : file,
    ),
  }));

/** What the editor held when the files came: only then may one open there. */
let editorBefore: string | undefined;
let running = false;

/** The settings of this moment, as for a recording that starts now. */
async function wishes(): Promise<FileWishes> {
  const { sttLanguage, whisperConfig, privacyLevel } =
    useDesktopStore.getState();
  const { provider, model } = useProviderStore.getState().preferences.stt;
  const cloud = privacyLevel === "cloud";
  const online = usesSpeechService(cloud);
  if (online) await setProviderMode(cloud);
  return {
    language: sttLanguage,
    modelPath: whisperConfig.modelPath,
    ...(online ? { provider, model } : {}),
  };
}

/**
 * A single file opens in the editor when it is done, unless the user went on
 * to something else there. One of several is opened from the list.
 */
function openIfExpected(id: string) {
  const { transcript, recordingState } = useDesktopStore.getState();
  if (
    files().length === 1 &&
    transcript === editorBefore &&
    ["idle", "completed", "error"].includes(recordingState)
  )
    openResult(files()[0]);
}

/**
 * Opens a finished file in the editor, as the library has it now: it may have
 * been edited, here or on another device, since it was transcribed.
 */
export async function openFile(id: string) {
  const file = files().find((file) => file.id === id);
  if (!file?.captureId) return;
  const saved = await nativeProviderCall<SavedNote | null>("read_sync_note", {
    id: file.captureId,
  }).catch(() => null);
  if (saved)
    useDesktopStore
      .getState()
      .openCapture({ ...saved, hlc: saved.hlc ?? null });
  else openResult(file);
}

/** Opens the text as it was transcribed. */
function openResult(file: QueuedFile | undefined) {
  if (!file?.result || !file.captureId) return;
  const { openCapture } = useDesktopStore.getState();
  openCapture({
    id: file.captureId,
    durationMs: file.durationMs ?? 0,
    transcript: file.result.text,
    segments: file.result.segments,
  });
  learnOpenedVersion(file.captureId);
}

/**
 * A recording just transcribed into the editor: reads the version it was
 * saved with, so that a later save keeps a version that sync wrote
 * meanwhile. Unknown until then (and when it cannot be read): the first
 * save then overwrites as before.
 */
export function learnOpenedVersion(id: string) {
  void nativeProviderCall<{ hlc?: CaptureVersion } | null>("read_sync_note", {
    id,
  })
    .then((note) => {
      const { openedVersion, transcriptSegments, setOpenedVersion } =
        useDesktopStore.getState();
      if (
        note &&
        openedVersion === null &&
        singleCaptureId(transcriptSegments) === id
      )
        setOpenedVersion(id, note.hlc ?? null);
    })
    .catch(() => undefined);
}

async function transcribe(id: string) {
  update(id, { state: "working", transcribedMs: 0 });
  try {
    const { text, segments, captureId, durationMs, cut } =
      await nativeProviderCall<FileTranscript>("audio_file_transcribe", {
        id,
        wishes: await wishes(),
      });
    update(id, {
      state: "done",
      durationMs,
      transcribedMs: durationMs,
      cut,
      heard: undefined,
      result: { text, segments },
      captureId,
    });
    openIfExpected(id);
  } catch (error) {
    // Taken off the list meanwhile: there is nothing to say.
    update(id, {
      state: "failed",
      heard: undefined,
      captureId: undefined,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  // The library lists it, and compresses it if the user wants that.
  useNotesChanged.getState().bump();
}

/** Works through the list, one file at a time. */
async function run() {
  if (running) return;
  running = true;
  try {
    for (;;) {
      const next = files().find((file) => file.state === "waiting");
      if (!next) return;
      await transcribe(next.id);
    }
  } finally {
    running = false;
  }
}

export function addFiles(added: FileOfUser[]) {
  if (!added.length) return;
  // A new batch: what was finished before has had its time.
  if (files().every((file) => file.state === "done")) forget(files());
  editorBefore = useDesktopStore.getState().transcript;
  useFileQueue.setState((queue) => ({
    files: [
      ...queue.files,
      ...added.map((file) => ({
        ...file,
        state: "waiting" as const,
        transcribedMs: 0,
      })),
    ],
  }));
  void run();
}

/** Takes files off the list; one that is being transcribed is cancelled. */
function forget(gone: QueuedFile[]) {
  if (!gone.length) return;
  const ids = gone.map((file) => file.id);
  useFileQueue.setState((queue) => ({
    files: queue.files.filter((file) => !ids.includes(file.id)),
  }));
  for (const file of gone)
    if (file.state === "working")
      void nativeProviderCall("audio_file_cancel", { id: file.id }).catch(
        () => undefined,
      );
  void nativeProviderCall("audio_files_forget", { ids }).catch(() => undefined);
}

export const removeFile = (id: string) =>
  forget(files().filter((file) => file.id === id));

export const clearFinishedFiles = () =>
  forget(files().filter(({ state }) => state === "done" || state === "failed"));

/** Every trace of the list, as "Delete all my data" asks. */
export const clearFiles = () => forget(files());

export function retryFile(id: string) {
  update(id, { state: "waiting", error: undefined, transcribedMs: 0 });
  void run();
}

/** Lets the user pick files. `kind` is what the dialog calls them. */
export async function pickFiles(kind: string) {
  addFiles(
    await nativeProviderCall<FileOfUser[]>("audio_files_pick", { kind }),
  );
}

/**
 * Hears of files dropped on the window, and of how far the current one is.
 * `onDrop` learns how many were taken, and how many are no audio or video.
 */
export function followFiles(
  onDrop: (taken: number, others: number) => void,
): () => void {
  const listening = [
    listen<boolean>("audio-files-over", ({ payload }) =>
      useFileQueue.setState({ over: payload }),
    ),
    listen<{ files: FileOfUser[]; others: number }>(
      "audio-files-dropped",
      ({ payload }) => {
        addFiles(payload.files);
        onDrop(payload.files.length, payload.others);
      },
    ),
    listen<{ id: string; captureId: string; durationMs: number | null }>(
      "audio-file-started",
      ({ payload: { id, captureId, durationMs } }) =>
        update(id, { captureId, durationMs: durationMs ?? undefined }),
    ),
    listen<{ captureId: string; segments: TranscriptSegment[] }>(
      "capture-partial",
      ({ payload: { captureId, segments } }) => {
        const last = segments.at(-1);
        const file = files().find(
          (file) => file.state === "working" && file.captureId === captureId,
        );
        if (file && last)
          update(file.id, { transcribedMs: last.endMs, heard: last.text });
      },
    ),
  ];
  return () => {
    for (const each of listening) void each.then((stop) => stop());
  };
}
