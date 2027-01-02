import { setAside } from "../damagedLists";
import { create } from "zustand";
import { kindOfApp } from "../appStyles";
import { withSpokenNames } from "../codeNames";
import {
  previewCanTranscribe,
  submitCapturedAudioCloud,
  type TranscriptJobResult,
  type VoiceCaptureMetadata,
} from "../voiceApi";
import {
  getT,
  inEveryLocale,
  isSupportedLocale,
  useI18nStore,
  type SupportedLocale,
} from "../i18n";
import {
  saveSettings,
  loadSettings,
  SETTINGS_KEYS,
  loadTranscriptDraft,
  clearTranscriptDraft,
} from "../persistence";
import {
  defaultShortcuts,
  withDefaultShortcuts,
  keepShortcuts,
  loadShortcuts,
  serializeShortcuts,
  withCombinations,
  withExtraShortcut,
  withTransformShortcut,
  type ExtraAction,
  type ShortcutAction,
  type ShortcutConfig,
} from "../shortcuts";
import {
  loadMicDeviceId,
  microphoneProblem,
  openMicrophone,
  saveMicDeviceId,
  useMicOrder,
} from "../microphone";
import {
  microphoneKeeper,
  type Ear,
  type MicrophoneWish,
} from "../warmMicrophone";
import {
  limitsFor,
  watchCapture,
  type HandsFree,
  type RunningWatchdog,
} from "../captureWatchdog";
import {
  clearNotice,
  isKeyRefusal,
  noticeFromWatchdog,
  showNotice,
} from "../dictationNotices";
import { checkBeforehand, localModelReady } from "../preflight";
import {
  captureQuality,
  keepDictationResult,
  loadCaptureFormat,
  savedCaptureMetadata,
  type CaptureFormat,
  type CaptureQuality,
} from "../captureStorage";
import {
  applySpeakerTurns,
  assignSpeakerLabel,
  mergeSegmentRun,
  moveTranscriptSegment,
  renameSpeaker,
  resyncSegments,
  segmentsFromCapture,
  segmentsToText,
  singleCaptureId,
  splitTranscriptSegment,
  textToSegments,
  type SavedCaptureSegment,
  type SpeakerTurn,
  type TranscriptSegment,
} from "../segmentEditor";
import { withWord } from "../dictionaryForms";
import { detectSpeakerTurns } from "../speakersNative";
import {
  parseWhisperConfig,
  serializeWhisperConfig,
  type WhisperConfig,
} from "../whisperSetup";
import {
  createTranscriptUndoStack,
  type TranscriptUndoSnapshot,
} from "../transcriptUndo";
import type { Translated } from "../translation";
import {
  composeDictation,
  meant,
  normalizeDictionaryEntry,
  normalizeSnippet,
  polishDictation,
  type DictionaryEntry,
  type Snippet,
} from "../wisprWorkflow";
import { asksForClipboard, type SnippetValues } from "../snippetVariables";
import { holdSnippets, type SpokenText } from "../dictationText";
import {
  clipboardText,
  lastApp,
  pasteDictation,
  rememberTarget,
} from "../pasteTarget";
import { practiceField } from "../practice";
import { questionPlace } from "../questionField";
import { cursorAt, readCursorText, type DictationPlace } from "../appText";
import { commandBefore, wroteCommand, writesCommands } from "../commandText";
import { beganInSecret, isSecret, withoutText } from "../secretField";
import {
  cancelSpeaking,
  cancelWriting,
  UNDO_CANCEL_MS,
  type CancelledDictation,
} from "../cancelledDictation";
import { useDictationSettings } from "../dictationSettings";
import {
  CLEANUP_JOB,
  asksSpeechModel,
  cleanUpDictation,
  cleanupFrom,
  cleanupNote,
  languageOf,
  warmCleanup,
  type CleanedDictation,
} from "../cleanup";
import { cancelTextTask } from "../textEngine";
import { isTauriRuntime, type ShortcutState } from "../desktopNative";
import { formatDuration } from "../lib/format";
import {
  isDictation,
  levelFromSamples,
  type DictationOutcome,
  type DictationSource,
} from "../dictationBubble";
import { languagesHeard } from "../desktopWhisper";
import { useLocalModel } from "../localModel";
import {
  nativeProviderCall,
  useProviderStore,
  transcribeUsingProvider,
  setProviderMode,
  usesSpeechService,
} from "../providerSettings";
import {
  asLiveResult,
  type LiveCaptureNativeResult,
  type StartWords,
} from "../liveCapture";
import {
  loadCaptureSource,
  recordLive,
  recordSystemAudio,
  saveCaptureSource,
  type CaptureSource,
  type LiveRecording,
} from "../liveCaptureNative";
import { joinPieces } from "../liveText";
import { localizeNativeMessage } from "../nativeMessages";
import { useNotesChanged } from "../notesChanged";
import { OWN_PROBLEMS, throughOwnProgram } from "../ownProgram";
import { beginSteps, stepDone, takeSteps } from "../dictationSteps";
import { noteForDictation } from "../scratchpad";
import { homeOf } from "../studioSave";
import { countDictation } from "../usage";

export type PrivacyLevel = "local" | "cloud";
export type RecordingState =
  | "idle"
  | "requesting-permission"
  | "recording"
  | "uploading"
  | "completed"
  | "error";
export type ViewId =
  | "models"
  | "speech"
  | "transcribe"
  | "library"
  | "insights"
  | "notes"
  | "home"
  | "settings"
  | "dictionary"
  | "snippets"
  | "transforms"
  | "onboarding"
  | "meeting"
  | "reader";

export type VoiceCaptureResult = VoiceCaptureMetadata & {
  objectUrl: string;
  completedAt: string;
  api: TranscriptJobResult;
};

export type Toast = { id: string; message: string };

/** A saved recording's version for sync (sync-core's `Hlc`). */
export type CaptureVersion = { t: number; c: number; d: string };
export type OpenedVersion = {
  id: string;
  hlc: CaptureVersion | null;
  /**
   * The text was made of several recordings, or typed, and was saved as a
   * text of its own: none of its parts belongs to it.
   */
  own?: true;
};

/** As much of a text as says where it is in the library. */
type SavedFrom = {
  transcriptSegments: TranscriptSegment[];
  openedVersion?: OpenedVersion | null;
  textNumber?: number | undefined;
  /** The newest text when its save began (`newestText`). */
  newest?: number;
};

type FailedDictation = { captureId: string; durationMs: number };

/** A recording that was started by words. */
export type SpokenStart = HandsFree & {
  /** The words, when it begins with them. */
  words?: StartWords | undefined;
};
/** The parts of a recording that was added to the open text. */
type AddedToText = { captureId: string | undefined; ids: string[] };

export type SpeakerDetectionResult =
  /** The segments are labelled; `speakers` voices were found. */
  | { status: "labelled"; speakers: number }
  /** The recording has no speech in it, so nothing changed. */
  | { status: "silent" }
  /** Cancelled before the turns were used; nothing changed. */
  | { status: "cancelled" }
  /** The transcript open is not of that recording; nothing changed. */
  | { status: "stale" };

export type DesktopState = {
  commandOpen: boolean;
  recordingState: RecordingState;
  activeView: ViewId;
  privacyLevel: PrivacyLevel;
  activeSessionId: string | null;
  /** Counts the transcripts put in the editor: what belongs to one ends there. */
  transcriptNumber: number;
  /**
   * Which text is open. A translation is another one than what was said, and
   * so is a text that an edit takes to another place in the library. Undo and
   * redo bring the number back: what was made of a text belongs to it alone.
   */
  textNumber: number;
  /**
   * The number it had when it was opened or begun: edits and translations of
   * it come from there.
   */
  openedAs: number;
  transcript: string;
  transcriptSegments: TranscriptSegment[];
  /**
   * The version (sync HLC, or null for none) of the saved recording the
   * editor opened, when known: a save then keeps a version that sync wrote
   * meanwhile instead of overwriting it.
   */
  openedVersion: OpenedVersion | null;
  /** What the last recording added to a text that was open, if it did. */
  added: AddedToText | undefined;
  /** The transcript is a translation. Saving it leaves the original alone. */
  translated: Translated | null;
  selectedSegmentIds: string[];
  canUndoTranscript: boolean;
  canRedoTranscript: boolean;
  draftRestored: boolean;
  toasts: Toast[];
  voiceCapture: VoiceCaptureResult | undefined;
  voiceError: string | undefined;
  /**
   * What the recording in progress has understood so far. Only the desktop
   * app's recorder reports it; empty otherwise.
   */
  liveTranscript: string;
  /** The words after it that are still being spoken. They can change. */
  liveOpen: string;
  /** The language of this recording, or of what was said last, if known. */
  liveLanguage: string | undefined;
  dictionaryEntries: DictionaryEntry[];
  snippets: Snippet[];
  locale: SupportedLocale;
  setLocale: (locale: SupportedLocale) => void;
  sttLanguage: string;
  setSttLanguage: (lang: string) => void;
  whisperConfig: WhisperConfig;
  setWhisperConfig: (config: WhisperConfig) => void;
  shortcuts: ShortcutConfig;
  shortcutsSuspended: boolean;
  /** Whether each combination works, by accelerator. Empty until tried. */
  shortcutStates: Readonly<Record<string, ShortcutState>>;
  setShortcutState: (accelerator: string, state: ShortcutState) => void;
  /** The combinations that do `action`, the main one first. */
  setShortcut: (
    action: ShortcutAction,
    combinations: readonly string[],
  ) => void;
  /** One combination for a transform, by its id, or none. */
  setTransformShortcut: (id: string, accelerator?: string) => void;
  /** One combination for an extra action, or none. */
  setExtraShortcut: (action: ExtraAction, accelerator?: string) => void;
  /** Puts all of them in the place of those there are. */
  setShortcuts: (config: ShortcutConfig) => void;
  /** Those of dictation only. */
  resetShortcuts: () => void;
  setShortcutsSuspended: (suspended: boolean) => void;
  /** The list of shortcuts, over the whole window. */
  shortcutSheetOpen: boolean;
  setShortcutSheetOpen: (open: boolean) => void;
  /** The microphone that records; empty for the system default. */
  micDeviceId: string;
  /** What the Studio's record button records. Dictation uses the microphone. */
  captureSource: CaptureSource;
  setCaptureSource: (source: CaptureSource) => void;
  setMicDeviceId: (deviceId: string) => void;
  setCommandOpen: (open: boolean) => void;
  /** Where the current/last capture was started from. Bubble and hotkey
   * captures are pasted into the focused app when transcription finishes. */
  dictationSource: DictationSource;
  /**
   * A dictation asked for while the last one is still being transcribed. It
   * starts as soon as that one is done.
   */
  queuedCapture?: DictationSource | undefined;
  /** The capture is a question to the assistant, and the one that waits. */
  dictationAsks: boolean;
  /** It goes into a password field: nothing of it is shown, or kept. */
  dictationSecret: boolean;
  queuedAsks?: boolean;
  /** The one that waits was stopped: it listens no more. */
  queuedEnded?: boolean;
  /** A start that was cancelled, and ends once the microphone has answered. */
  startCancelled?: boolean;
  /** A start that was stopped: it ends as soon as it has begun. */
  startStopped?: boolean;
  /** Stopped in the middle of a word, it listens to the end of it. */
  hearsLastWords?: boolean;
  /**
   * Whether the hold key started the capture that runs or waits: letting it
   * go ends no other one.
   */
  startedByHold: boolean;
  /** A tap of that key let it go on without the key. */
  goesOnWithoutKey?: boolean;
  /** `expires`: nobody holds a key for it, so it does not wait for long. */
  queueCapture: (
    source: DictationSource | undefined,
    options?: {
      byHold?: boolean;
      expires?: boolean;
      /** Where it goes, when that was asked before. */
      place?: DictationPlace;
      /** The one that waits is meant, whatever it is. */
      goesOn?: boolean;
    },
  ) => void;
  /** Result of the last bubble/hotkey dictation, shown on the bubble. */
  dictationOutcome: DictationOutcome | undefined;
  /** The dictation that waits was stopped: what was said so far is kept. */
  finishQueuedCapture: () => void;
  toggleRecording: (source?: DictationSource) => void;
  startVoiceCapture: (
    source?: DictationSource,
    byHold?: boolean,
    /** Where it goes, when that was asked before. */
    remembered?: DictationPlace,
    /** Words have started it, and not a key. */
    spoken?: SpokenStart,
  ) => Promise<void>;
  stopVoiceCapture: () => void;
  /**
   * Stop listening and throw the audio away (bubble ✕ / Esc). A dictation can
   * be brought back for some seconds, unless `undo` is false.
   */
  cancelVoiceCapture: (options?: { undo?: boolean }) => void;
  /** The dictation that was just cancelled, as long as it can come back. */
  cancelled?: { captureId: string; until: number } | undefined;
  /** Brings it back: its text is made and pasted as usual. */
  undoCancel: () => void;
  /** The last dictation that failed. Its recording waits in the library. */
  failed?: FailedDictation | undefined;
  /**
   * The recording that the error on the screen is about, when it can be tried
   * again. An older one may be `failed` while something else goes wrong.
   */
  errorOf?: string | undefined;
  /**
   * Transcribes it again, as the library does, and pastes it as a dictation
   * into the app in front.
   */
  retryFailed: () => void;
  /** These were deleted or transcribed in the library. */
  forgetFailed: (captureIds: readonly string[]) => void;
  /** Removes it at once. */
  forgetCancelled: () => void;
  resetVoiceCapture: () => void;
  setActiveView: (view: ViewId) => void;
  setPrivacyLevel: (level: PrivacyLevel) => void;
  /** Starts an empty transcript. Undo brings the last one back. */
  clearActiveSession: () => void;
  /** Makes what the last recording added a new text, without the one before. */
  startTextWithAdded: () => void;
  setTranscript: (value: string) => void;
  applyPolishedPreview: () => void;
  /** Adds an entry, or changes the one with this `id`. */
  addDictionaryEntry: (
    spoken: string,
    replacement: string,
    id?: string,
    /** What else is heard in its place. */
    heard?: string[],
  ) => void;
  /** Puts a whole list in the place of the one there is. */
  setDictionaryEntries: (entries: DictionaryEntry[]) => void;
  /** Adds a snippet, or changes the one with this `id`. */
  addSnippet: (trigger: string, body: string, id?: string) => void;
  setSnippets: (snippets: Snippet[]) => void;
  undoTranscriptEdit: () => void;
  redoTranscriptEdit: () => void;
  toggleSegmentSelection: (segmentId: string) => void;
  updateSegmentText: (segmentId: string, text: string) => void;
  updateSegmentSpeaker: (segmentId: string, speaker: string) => void;
  mergeSelectedSegments: () => void;
  /** Splits a segment at `splitIndex`, or at a readable midpoint. */
  splitSegment: (segmentId: string, splitIndex?: number) => void;
  moveSegment: (segmentId: string, direction: "up" | "down") => void;
  /** Labels every selected segment with one speaker; empty clears the label. */
  setSpeakerForSelection: (speaker: string) => void;
  /**
   * Finds who speaks when in the recording the transcript belongs to, on
   * this device, and labels its segments as one undo step. Typed names are
   * kept unless `replaceTyped` is set; see applySpeakerTurns.
   */
  detectSpeakers: (options?: {
    /**
     * The recording to detect in. Nothing is done unless its transcript is
     * the one open; by default, it is the open transcript's recording.
     */
    captureId?: string;
    /** How many people speak, 2 to 8; counted when left out. */
    speakers?: number | undefined;
    replaceTyped?: boolean;
    onProgress?: (percent: number) => void;
    /** Asked when the turns come back: true leaves the segments as they are. */
    cancelled?: () => boolean;
  }) => Promise<SpeakerDetectionResult>;
  /** Writes who speaks when into the open transcript, as one undo step. */
  labelSpeakers: (turns: SpeakerTurn[], replaceTyped?: boolean) => void;
  /** Renames a speaker on every segment, as one undo step. */
  renameSpeakerEverywhere: (from: string, to: string) => void;
  clearSegmentSelection: () => void;
  /**
   * Opens one saved recording in the editor, with its timings and audio.
   * `hlc`: its version, when the caller knows it (null: it has none).
   */
  openCapture: (capture: {
    id: string;
    durationMs: number;
    transcript: string | null;
    segments?: SavedCaptureSegment[] | null;
    hlc?: CaptureVersion | null;
  }) => void;
  /**
   * Puts translated texts in the segments they were made from, as one undo
   * step. Whether it did: not when the transcript has changed since.
   */
  setTranslation: (
    from: readonly TranscriptSegment[],
    texts: readonly string[],
    to: string,
  ) => boolean;
  /**
   * The translation with this `textNumber` is this entry of the library now,
   * at this version, when that is known.
   */
  setTranslationSaved: (
    textNumber: number,
    id: string,
    version?: CaptureVersion | null,
  ) => void;
  /** Puts what was said in the place of its translation, as one undo step. */
  backToOriginal: () => void;
  /**
   * The saved recording `id` now has this version. After a save, `from` is the
   * text that was saved: another one can be open by then.
   */
  setOpenedVersion: (
    id: string,
    hlc: CaptureVersion | null,
    own?: true,
    from?: SavedFrom,
  ) => void;
  addToast: (message: string) => void;
};

export const API_URL = import.meta.env?.VITE_SONOLECT_API_URL?.trim();

let activeRecorder: MediaRecorder | undefined;
/** The desktop app's recorder, when it is the one recording. */
let activeLive: LiveRecording | undefined;
/** Whether that recorder transcribes with an online model. */
let activeLiveOnline = false;
/** How that recording is saved, as chosen when it started. */
let activeLiveFormat: CaptureFormat = "wav";
let activeStream: MediaStream | undefined;
let activeChunks: BlobPart[] = [];
let activeStartedAt = 0;
let captureTimer: ReturnType<typeof setTimeout> | undefined;
let cloudAbort: AbortController | undefined;
let permissionCancelled = false;
/** Whether the recording that is starting takes the sound of the computer. */
let openingSystemSound = false;
/**
 * Asked for while a start that is thrown away, or that is about something
 * else, was still going on.
 */
let startNext:
  | {
      source: DictationSource;
      byHold: boolean;
      place: DictationPlace | undefined;
    }
  | undefined;
/** When a recording that was still starting was stopped: it ends once it has. */
let stoppedAt: number | undefined;
/** The microphone of a recording that is still starting. */
let openingStream: MediaStream | undefined;
/**
 * Between the stop and the moment such a recording can end, the microphone
 * gives silence: nothing said after the key was let go is kept.
 */
const muteOpeningStream = (muted: boolean) =>
  openingStream?.getTracks().forEach((track) => {
    track.enabled = !muted;
  });
/** Less audio than this is a key pressed by accident, not a phrase. */
const SHORTEST_CAPTURE_MS = 300;
/**
 * How long a dictation asked for with the toggle waits for the last one.
 * There is no key to let go of: forgotten, it must not open the microphone
 * long after.
 */
const QUEUE_EXPIRES_MS = 60_000;
let queueTimer: ReturnType<typeof setTimeout> | undefined;
/**
 * The microphone of the dictation that waits. It listens already: what is
 * said while the last dictation is transcribed belongs to the next one.
 */
let queuedEar: Promise<Ear> | undefined;
let queuedAt = 0;
/** When that dictation was stopped, if it was: it ends once it has started. */
let queuedStoppedAt: number | undefined;
/** That microphone, for the dictation that starts now. */
let earlyEar: Promise<Ear> | undefined;
/** And while that one is starting: it may have been paused. */
let openingEar: Promise<Ear> | undefined;
/** Notices a muted microphone, and a dictation that was forgotten. */
let watchdog: RunningWatchdog | undefined;
/** The last recording held a whisper at best. */
let spokeSoftly = false;
/** Why the recorder stopped by itself (the four-hour limit, say). */
let stallNotice: string | undefined;
let discardCapture = false;
/** Bumped when a capture is cancelled mid-transcription so its result is dropped. */
let captureGeneration = 0;
/** How many recordings were started, to tell one from the next. */
let capturesStarted = 0;
/** The window the last dictation was started for. */
let dictationPlace: DictationPlace | undefined;
/** Resolves once the text model of the last dictation is in memory. */
let cleanupReady: ReturnType<typeof warmDictationModel> | undefined;
/** The same for the dictation that waits: the paste before it changes windows. */
let queuedPlace: DictationPlace | undefined;
/** The app's own recording that was stopped last. */
let finishingCapture: string | undefined;
/** What it will give, and how long it is. */
let finishingWork: ReturnType<LiveRecording["finish"]> | undefined;
let finishingMs = 0;
/** The dictation that `cancelled` offers to bring back. */
let undoable:
  | {
      dictation: CancelledDictation;
      source: DictationSource;
      place: DictationPlace | undefined;
      ready: typeof cleanupReady;
      format: CaptureFormat;
      timer: ReturnType<typeof setTimeout>;
    }
  | undefined;
/** After these there is no recording to try again. */
const NOTHING_KEPT = [
  "No audio was recorded.",
  "This recording is no longer in your library.",
  // Its time was over, or it was removed in some other way.
  "The audio of this recording is no longer on this device.",
];
/** Those offered once: whoever offers them removes them too. */
const offeredBack = new Set<string>();
/** Transcribed again: cancelled, they stay in the library as they were. */
const triedAgain = new Set<string>();
/** The last of these tries, until the native side is done with it. */
let lastTry: { captureId: string; done: Promise<unknown> } | undefined;
let meterContext: AudioContext | undefined;

/**
 * A dictation cancelled while it was being transcribed. The native side
 * saves the recording all the same once it is done, so it is deleted then,
 * as the Library deletes one. A note that never reached the sync server
 * leaves nothing there; one that did goes from the other devices too.
 */
function discardCancelledCapture(captureId: string | undefined) {
  if (captureId && !offeredBack.has(captureId) && !triedAgain.has(captureId))
    deleteCapture(captureId);
}

function deleteCapture(captureId: string) {
  void nativeProviderCall("delete_local_capture", { id: captureId })
    .catch(() => undefined)
    // The library may have listed it meanwhile, as one to retry.
    .finally(() => useNotesChanged.getState().bump());
}

/** Offers to bring a dictation back that was just cancelled. */
function offerBack(dictation: CancelledDictation, format: CaptureFormat) {
  const { captureId } = dictation;
  offeredBack.add(captureId);
  const { forgetCancelled, dictationSource } = useDesktopStore.getState();
  undoable = {
    dictation,
    source: dictationSource,
    place: dictationPlace,
    ready: cleanupReady,
    format,
    timer: setTimeout(forgetCancelled, UNDO_CANCEL_MS),
  };
  useDesktopStore.setState({
    cancelled: { captureId, until: Date.now() + UNDO_CANCEL_MS },
  });
  void dictation.kept.then((kept) => {
    if (!kept && undoable?.dictation === dictation) forgetCancelled();
  });
}

/** Takes the offer back. What was offered is left to the caller. */
function takeOffer() {
  const offer = undoable;
  undoable = undefined;
  clearTimeout(offer?.timer);
  if (offer) useDesktopStore.setState({ cancelled: undefined });
  return offer;
}

/** Only what is spoken into an app comes back, and not a try of the first steps. */
const canComeBack = () =>
  isDictation(useDesktopStore.getState().dictationSource) &&
  !useDesktopStore.getState().dictationSecret &&
  !dictationPlace?.practice;

/**
 * Starts the dictation asked for while the last one was still being
 * transcribed. Not after a failure, when the text could not be pasted or when
 * the recorder stopped by itself: the user has to see that first.
 */
function startQueuedCapture() {
  const {
    queuedCapture,
    startedByHold,
    recordingState,
    dictationOutcome,
    queueCapture,
    resetVoiceCapture,
    startVoiceCapture,
    stopVoiceCapture,
  } = useDesktopStore.getState();
  if (!queuedCapture) return;
  const place = queuedPlace;
  const ear = queuedEar;
  const endedAt = queuedStoppedAt;
  queuedEar = undefined;
  queueCapture(undefined);
  if (
    recordingState !== "completed" ||
    stallNotice ||
    dictationOutcome?.kind === "error" ||
    dictationOutcome?.kind === "copied"
  ) {
    letEarGo(ear);
    return;
  }
  resetVoiceCapture();
  earlyEar = ear;
  void startVoiceCapture(queuedCapture, startedByHold, place);
  if (endedAt === undefined) return;
  // The key was let go while it waited: it ends as soon as it has started.
  stopVoiceCapture();
  stoppedAt = endedAt;
}

/** The microphone the next recording wants, as the settings say. */
export const microphoneWish = (
  quality: CaptureQuality = captureQuality(),
): MicrophoneWish => ({
  order: useMicOrder.getState().order,
  quality,
  quietVoice: useDictationSettings.getState().quietVoice,
});

/** Without a local model, the server of the app may take short recordings. */
function recordsOnServer(): boolean {
  const { privacyLevel, whisperConfig } = useDesktopStore.getState();
  return (
    privacyLevel === "cloud" &&
    useProviderStore.getState().preferences.stt.provider === "local" &&
    Boolean(API_URL) &&
    localModelReady(whisperConfig.modelPath) === false
  );
}

function letEarGo(ear: Promise<Ear> | undefined) {
  void ear?.then((open) => open.release()).catch(() => undefined);
}

/** Listens along with who speaks, and ends what cannot go on. */
function watchSpeaker(
  dictation: boolean,
  stream: MediaStream,
  handsFree?: HandsFree,
) {
  stopWatching();
  spokeSoftly = false;
  watchdog = watchCapture(
    limitsFor(dictation, useDictationSettings.getState(), handsFree),
    (report) => {
      if (!noticeFromWatchdog(report, dictation)) return;
      const { stopVoiceCapture, cancelVoiceCapture } =
        useDesktopStore.getState();
      // Nothing was said that could be written, or brought back.
      if (report === "stopNothing") cancelVoiceCapture({ undo: false });
      else stopVoiceCapture();
    },
  );
  watchdog.follow(stream.getAudioTracks?.()[0]);
}

function stopWatching() {
  if (watchdog) spokeSoftly = watchdog.spokeSoftly();
  watchdog?.stop();
  watchdog = undefined;
}

/** The dictation goes on past the time it may last. */
export const keepDictating = () => watchdog?.goOn();

/**
 * The window the user is in, and what stands around the cursor there. Nobody
 * waits for the answer: the microphone opens meanwhile.
 */
function rememberPlace(): DictationPlace {
  const practice = practiceField();
  if (practice)
    return {
      target: Promise.resolve(undefined),
      atStart: Promise.resolve(undefined),
      practice,
    };
  const question = questionPlace();
  if (question) return question;
  return {
    target: rememberTarget(),
    atStart: askCursor(),
    note: noteForDictation(),
  };
}

/** Whether what starts now is a question to the assistant. */
const asksNow = (place: DictationPlace | undefined) =>
  Boolean((place ?? questionPlace())?.ask);

function askCursor() {
  const { autoPaste, fitCursor } = useDictationSettings.getState();
  // Whether it is a password field is asked in any case.
  return readCursorText(autoPaste && fitCursor);
}

/** When it stops: the user may have moved the cursor, or typed. */
function askCursorAgain() {
  if (dictationPlace && !dictationPlace.practice && !dictationPlace.ask)
    dictationPlace = { ...dictationPlace, atStop: askCursor() };
}

/** A start ended without a recording. */
function endStart() {
  const next = startNext;
  startNext = undefined;
  stopWatching();
  const { startVoiceCapture } = useDesktopStore.getState();
  useDesktopStore.setState({ recordingState: "idle" });
  if (next) void startVoiceCapture(next.source, next.byHold, next.place);
}

/**
 * Takes back only what was asked for while something else was ending. Says
 * whether there was any.
 */
export function takeBackNext(): boolean {
  if (!startNext || permissionCancelled) return false;
  startNext = undefined;
  useDesktopStore.setState({ startedByHold: false, startStopped: true });
  return true;
}

/** The start before it was no mistake: what was asked for next waits for it. */
function queueStartNext() {
  const next = startNext;
  startNext = undefined;
  if (!next) return;
  const { source, byHold, place } = next;
  useDesktopStore.getState().queueCapture(source, {
    byHold,
    expires: !byHold,
    ...(place && { place }),
  });
}

type LevelListener = (level: number) => void;
const levelListeners = new Set<LevelListener>();

/** Live microphone level (0..1) while recording, for the dictation bubble. */
export function subscribeMicLevel(listener: LevelListener): () => void {
  levelListeners.add(listener);
  // A meter that appears mid-recording (a page opened while dictating)
  // still gets levels: the metering only runs while someone listens.
  if (!meterContext && activeStream) startLevelMeter(activeStream);
  return () => levelListeners.delete(listener);
}

/**
 * Meter the stream with a ScriptProcessor: unlike requestAnimationFrame or
 * timers, audio callbacks keep firing while the main window is minimised,
 * which is exactly when the floating bubble needs them.
 */
function startLevelMeter(stream: MediaStream) {
  stopLevelMeter();
  if (levelListeners.size === 0) return;
  const Ctx =
    globalThis.AudioContext ??
    (globalThis as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return;
  try {
    const ctx = new Ctx();
    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(2048, 1, 1);
    const mute = ctx.createGain();
    mute.gain.value = 0;
    processor.onaudioprocess = (event) => {
      const level = levelFromSamples(
        event.inputBuffer.getChannelData(0),
        useDictationSettings.getState().quietVoice,
      );
      levelListeners.forEach((listener) => listener(level));
    };
    source.connect(processor);
    processor.connect(mute);
    mute.connect(ctx.destination);
    // Created outside a user gesture (global hotkey) the context may start
    // suspended; the bubble falls back to an ambient wave if it stays so.
    if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
    meterContext = ctx;
  } catch {
    meterContext = undefined;
  }
}

function stopLevelMeter() {
  const ctx = meterContext;
  meterContext = undefined;
  if (ctx) void ctx.close().catch(() => undefined);
  levelListeners.forEach((listener) => listener(0));
}

const cloudAllowed = () => useDesktopStore.getState().privacyLevel === "cloud";

/** Whether dictations come in English from the speech model on this computer. */
const speechModelTranslates = () =>
  asksSpeechModel(useDictationSettings.getState()) &&
  !usesSpeechService(cloudAllowed()) &&
  useLocalModel.getState().model?.translates === true;

/**
 * The language of a dictation that starts, when it is one to begin with: the
 * chosen one, or the only one the user speaks. Undefined as well for a model
 * that is not told which.
 */
function languageToldNow(): string | undefined {
  const { sttLanguage } = useDesktopStore.getState();
  const { languages } = useDictationSettings.getState();
  const told =
    usesSpeechService(cloudAllowed()) ||
    useLocalModel.getState().model?.takesHints !== false;
  if (!told) return undefined;
  if (sttLanguage !== "auto") return sttLanguage;
  return languages.length === 1 ? languages[0] : undefined;
}

/** Loads the text model while the user speaks. Nothing when it is not used. */
async function warmDictationModel({
  target,
  ask,
  warm,
}: DictationPlace): Promise<string | undefined> {
  // The assistant has its own words for the model.
  if (ask) {
    warm?.();
    return undefined;
  }
  const app = (await target)?.app;
  return await warmCleanup(
    { dictionary: useDesktopStore.getState().dictionaryEntries },
    cleanupFrom(useDictationSettings.getState(), app, cloudAllowed, {
      inEnglish: speechModelTranslates(),
    }),
  );
}

/** The window a dictation goes into: the one it began in, or that in front. */
const pasteWhereOf = (place: DictationPlace | undefined) =>
  place?.broughtBack ? "start" : useDictationSettings.getState().pasteWhere;

/** The note in Sonolect a dictation goes into, instead of another app. */
function noteOf(place: DictationPlace | undefined, where: "start" | "current") {
  return where === "start" ? place?.note : noteForDictation();
}

/**
 * Pastes one bubble or hotkey dictation into the window it was started for, or
 * into the one in front if the user prefers that.
 */
async function deliverDictation(
  spoken: SpokenText,
  place: DictationPlace | undefined,
  secret: boolean,
): Promise<DictationOutcome> {
  if (place?.practice) {
    if (!spoken.text.trim()) return { kind: "empty" };
    place.practice(spoken.text);
    return { kind: "inserted", text: spoken.text };
  }
  const { autoPaste, keepOnClipboard, appRules } =
    useDictationSettings.getState();
  const pasteWhere = pasteWhereOf(place);
  const note = noteOf(place, pasteWhere);
  if (note && spoken.text) {
    note.insert(spoken.text, spoken.cursorAt);
    return { kind: "inserted", text: spoken.text };
  }
  return await pasteDictation(spoken, {
    target: pasteWhere === "start" ? (await place?.target)?.id : undefined,
    autoPaste,
    keepOnClipboard: keepOnClipboard && !secret,
    rules: appRules,
  });
}

/**
 * Keeps in the library what became of a dictation, and where it went. What a
 * snippet took from the clipboard is not the user's to keep: only its place is.
 */
async function keepResult(
  captureId: string,
  said: string,
  { by, kept: text }: CleanedDictation,
  pasted: DictationOutcome,
  place: DictationPlace | undefined,
  { byProgram = false, asCommand }: { byProgram?: boolean; asCommand: boolean },
) {
  const outcome =
    text !== undefined && "text" in pasted ? { ...pasted, text } : pasted;
  const { cleanupLevel } = useDictationSettings.getState();
  const pasteWhere = pasteWhereOf(place);
  const app = noteOf(place, pasteWhere)
    ? "Sonolect"
    : (pasteWhere === "start" ? (await place?.target)?.app : await lastApp())
        ?.name;
  const kept = await keepDictationResult(
    nativeProviderCall,
    captureId,
    outcome,
    {
      app,
      writing: by === "model" ? cleanupLevel : "rules",
      // What is kept instead of the clipboard is from before the program.
      byProgram: byProgram && text === undefined,
      asCommand,
    },
  );
  // The numbers stay when the recording goes. They are no reason to fail.
  await countDictation(nativeProviderCall, captureId, {
    said,
    written: kept && "text" in outcome ? outcome.text : undefined,
    app: outcome.kind === "inserted" ? app : undefined,
  }).catch(() => undefined);
  // The library was read when the recording ended: once more, with the text.
  if (kept) useNotesChanged.getState().bump();
}

/**
 * Puts a finished recording into the transcript, or pastes the polished text
 * of a bubble or hotkey dictation into the app in front. A dictation is in the
 * Library then, and leaves the text open in the Studio alone; only one that
 * could not be saved goes there, so that it is not lost. Exported for its
 * tests.
 */
export async function completeCapture(
  api: TranscriptJobResult,
  metadata: VoiceCaptureMetadata,
  objectUrl: string,
) {
  const completedAt = new Date().toISOString();
  const started = capturesStarted;
  // Before anything is waited for: the next dictation has its own.
  const place = dictationPlace;
  const ready = cleanupReady;
  const softly = spokeSoftly;
  const steps = takeSteps();
  const { dictationSource } = useDesktopStore.getState();
  const secret = place ? await isSecret(place, pasteWhereOf(place)) : false;
  const capture: VoiceCaptureResult | undefined = secret
    ? undefined
    : { ...metadata, objectUrl, completedAt, api };
  // The native side was told too. This is for a recorder that did not know.
  if (secret && api.captureId) deleteCapture(api.captureId);
  // One that is not to be kept leaves nothing in the Studio either.
  const apart =
    dictationSource !== "app" &&
    (Boolean(api.captureId) ||
      api.notKept === true ||
      Boolean(place?.ask) ||
      secret);
  // Sent to a transcription job: no text yet, only the message saying so.
  const pending = api.status === "submitted";
  useDesktopStore.setState((state) => {
    const nextBaseState = {
      recordingState:
        api.status === "offline" ? ("error" as const) : ("completed" as const),
      voiceCapture: capture,
      liveTranscript: "",
      // A recording that stopped by itself is kept: its note says why.
      voiceError:
        api.status === "offline" || pending ? api.message : stallNotice,
    };
    if (pending || apart) return nextBaseState;
    // In an empty editor it is a text of its own, whatever was there before.
    const another = state.transcript.trim() ? undefined : null;
    const savedSegments = api.captureId
      ? segmentsFromCapture({
          id: api.captureId,
          durationMs: metadata.durationMs,
          transcript: api.transcript ?? "",
          segments: api.segments ?? [],
        })
      : [];
    if (savedSegments.length || api.segments?.length) {
      const captureSegments = savedSegments.length
        ? savedSegments
        : (api.segments ?? []).map((segment, index) => ({
            ...segment,
            id: `capture-${completedAt}-${index + 1}-${segment.id}`,
          }));
      const next = syncSegments(
        [...state.transcriptSegments, ...captureSegments],
        [],
      );
      return {
        ...nextBaseState,
        ...withUndoSnapshot(state, next, another),
        added: state.transcript.trim()
          ? {
              captureId: api.captureId,
              ids: captureSegments.map(({ id }) => id),
            }
          : undefined,
      };
    }
    const next = syncTranscriptText(
      `${state.transcript}${api.transcript ? `\n\n${api.transcript}` : ""}`,
      state.transcriptSegments,
    );
    return {
      ...nextBaseState,
      ...withUndoSnapshot(state, next, another),
    };
  });
  if (api.captureId && !pending && !apart) learnOpenedVersion(api.captureId);
  if (dictationSource === "app" && api.transcript?.trim())
    clearNotice("muted", "silent");
  if (dictationSource === "app" || api.status === "offline") return;
  if (pending) {
    // Nothing to paste: the bubble says why instead.
    useDesktopStore.setState({
      dictationOutcome: {
        kind: "error",
        message: api.message || getT()("voice.sentForTranscription"),
      },
    });
    return;
  }
  if (secret && api.inEnglish) {
    // The user went into the field while they spoke, and the speech model has
    // translated already. A password is what was said.
    useDesktopStore.setState({
      dictationOutcome: {
        kind: "error",
        message: getT()("bubble.secret.translated"),
      },
    });
    return;
  }
  const spoken =
    api.transcript?.trim() ||
    (api.segments ?? []).map((segment) => segment.text).join(" ");
  const { dictionaryEntries, snippets, sttLanguage } =
    useDesktopStore.getState();
  const settings = useDictationSettings.getState();
  // Not every engine tells which language it heard.
  const language = api.inEnglish
    ? "en"
    : (api.language ??
      (sttLanguage === "auto" ? languageOf(spoken) : undefined) ??
      sttLanguage);
  // What is right in one language can be wrong in the other one: the rules
  // look at the words then, as with a language that is not known.
  const written = api.languages && !api.inEnglish ? "auto" : language;
  if (place?.ask) {
    // Only the rules and the dictionary: it is read by a text model next. A
    // snippet stays as it was said, for its text may be private.
    const options = {
      dictionary: dictionaryEntries,
      language: written,
      rules: settings.rules,
    };
    const question = composeDictation(
      spoken,
      withSpokenNames(spoken, options, false),
    ).text.trim();
    if (api.captureId) deleteCapture(api.captureId);
    if (question) place.ask(question, api.partMissing === true);
    if (started === capturesStarted)
      useDesktopStore.setState({
        dictationOutcome: { kind: question ? "asked" : "empty" },
      });
    return;
  }
  const target = await place?.target;
  const app = target?.app;
  const { rules } = settings;
  const values = snippetValues(language);
  // Read before the paste, which goes through the clipboard itself.
  const wanted = asksForClipboard(
    holdSnippets(meant(spoken, { language: written, rules }), snippets).bodies,
  );
  const copied = wanted ? await clipboardText() : undefined;
  const how = cleanupFrom(settings, app, cloudAllowed, {
    languages: api.languages,
    inEnglish: api.inEnglish || speechModelTranslates(),
  });
  const pasteWhere = pasteWhereOf(place);
  const inNote = noteOf(place, pasteWhere);
  const goal = pasteWhere === "start" ? app : await lastApp();
  const goalId = pasteWhere === "start" ? target?.window : goal?.exe;
  const command = !inNote && !place?.practice && writesCommands(goal, settings);
  const cursor = command
    ? commandBefore(goalId)
    : (inNote?.cursor() ?? (place && (await cursorAt(place, pasteWhere))));
  const cleaned = await cleanUpDictation(
    spoken,
    withSpokenNames(
      spoken,
      {
        dictionary: dictionaryEntries,
        snippets,
        language: written,
        spokenEnter: settings.spokenEnter,
        spaceAfter: settings.spaceAfter,
        values: wanted ? { ...values, clipboard: copied ?? "" } : values,
        rules,
        cursor,
        command,
      },
      kindOfApp(app, settings.appStyles.apps) === "code",
    ),
    // No model and no program gets to see a password.
    secret ? { ...how, level: "off", translateTo: "" } : { ...how, ready },
  );
  steps?.done(cleaned.by === "model" || cleaned.ms ? "textModel" : "rules");
  const {
    spoken: changed,
    problem,
    ran,
    changed: byProgram,
  } = place?.practice || secret
    ? { spoken: cleaned }
    : await throughOwnProgram(cleaned, { language, app: app?.exe });
  if (ran) steps?.done("program");
  const outcome = await deliverDictation(changed, place, secret);
  // The log gets no line of it either.
  if (outcome.kind !== "asked" && !secret) {
    if (outcome.kind !== "empty") steps?.done("paste");
    steps?.over(outcome.kind);
  }
  if (command)
    wroteCommand(
      goalId,
      outcome.kind === "inserted" && !changed.pressEnter && !secret
        ? changed.text
        : undefined,
    );
  if (api.captureId && !secret)
    void keepResult(api.captureId, spoken, cleaned, outcome, place, {
      ...(byProgram ? { byProgram } : {}),
      asCommand: command,
    });
  // Without a word, they still say why.
  if (outcome.kind !== "empty") clearNotice("muted", "silent");
  // How the paste went matters more than why the text is as it was said.
  const note = problem
    ? getT()(OWN_PROBLEMS[problem.how])
    : wanted && !copied
      ? getT()("bubble.snippet.nothingCopied")
      : cleanupNote(cleaned, how.translateTo ?? "", getT());
  const shown = secret
    ? withoutText(outcome, api.partMissing === true, getT())
    : note && outcome.kind === "inserted"
      ? { note, ...outcome }
      : outcome;
  // Not when the next recording has started meanwhile: that one would show
  // what became of this one.
  if (started === capturesStarted)
    useDesktopStore.setState({
      dictationOutcome:
        shown.kind === "empty" && softly && !place?.fromLibrary
          ? { ...shown, soft: true }
          : shown,
    });
}

const preferredAudioMimeTypes = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

function supportedAudioMimeType() {
  return preferredAudioMimeTypes.find((mimeType) =>
    MediaRecorder.isTypeSupported(mimeType),
  );
}

function splitAtReadableMidpoint(text: string) {
  const trimmed = text.trim();
  if (trimmed.length < 2) return 0;
  const midpoint = Math.floor(trimmed.length / 2);
  const after = trimmed.indexOf(" ", midpoint);
  const before = trimmed.lastIndexOf(" ", midpoint);
  if (after > 0 && after < trimmed.length - 1) return after;
  if (before > 0 && before < trimmed.length - 1) return before;
  return midpoint;
}

/**
 * The segments for a transcript edited as text. With `previous`, timings,
 * speakers and audio links survive for every paragraph that did not change.
 */
function syncTranscriptText(
  transcript: string,
  previous?: TranscriptSegment[],
) {
  return {
    transcript,
    transcriptSegments: previous
      ? resyncSegments(previous, transcript)
      : textToSegments(transcript),
    selectedSegmentIds: [],
  };
}

function syncSegments(
  transcriptSegments: TranscriptSegment[],
  selectedSegmentIds: string[],
) {
  return {
    transcriptSegments,
    transcript: segmentsToText(transcriptSegments),
    selectedSegmentIds: selectedSegmentIds.filter((id) =>
      transcriptSegments.some((segment) => segment.id === id),
    ),
  };
}

/** What the variables of a snippet stand for now, in the language spoken. */
export function snippetValues(
  spoken: string | undefined,
  now = new Date(),
): SnippetValues {
  const { name, email } = useDictationSettings.getState();
  const { locale } = useI18nStore.getState();
  return {
    now,
    language: spoken && spoken !== "auto" ? spoken : locale,
    name,
    email,
  };
}

function polishedForState(
  state: Pick<
    DesktopState,
    "transcript" | "dictionaryEntries" | "snippets" | "sttLanguage"
  >,
) {
  return polishDictation(state.transcript, {
    dictionary: state.dictionaryEntries,
    snippets: state.snippets,
    language: state.sttLanguage,
    // Not what was copied: this text is kept.
    values: snippetValues(state.sttLanguage),
    rules: useDictationSettings.getState().rules,
  });
}

/**
 * `list` with `item` in it: in the place of the one it changes, or last. What
 * is said the same way can only mean one thing, so an older one goes.
 */
function saved<Item extends { id: string }>(
  list: readonly Item[],
  item: Item,
  saidAs: (item: Item) => string,
): Item[] {
  const said = saidAs(item).toLowerCase();
  const others = list.filter(
    (other) => other.id === item.id || saidAs(other).toLowerCase() !== said,
  );
  return others.some((other) => other.id === item.id)
    ? others.map((other) => (other.id === item.id ? item : other))
    : [...others, item];
}

/** Whether `a` is the recording `b` names, at the same version. */
function sameVersion(
  a: OpenedVersion | null | undefined,
  b: OpenedVersion,
): boolean {
  if (a?.id !== b.id) return false;
  if (a.hlc === null || b.hlc === null) return a.hlc === b.hlc;
  return a.hlc.t === b.hlc.t && a.hlc.c === b.hlc.c && a.hlc.d === b.hlc.d;
}

let lastText = 0;
const newText = () => (lastText += 1);
/** Every text that is opened from now on has a higher `textNumber`. */
export const newestText = () => lastText;

/**
 * The versions of what the editor has that may be needed without a step that
 * holds them: of the recordings that were added, and of texts of their own.
 */
const learned = new Map<string, CaptureVersion | null>();
/** Which text (`textNumber`) was saved as which text of its own. */
const savedTexts = new Map<number, string>();

/**
 * A recording came into the editor right after it was transcribed: reads the
 * version it was saved with, so that a save keeps what sync wrote meanwhile
 * as a conflict copy. Until then, and when it cannot be read, a save
 * overwrites.
 */
export function learnOpenedVersion(id: string): void {
  const from = { transcriptSegments: [], newest: newestText() };
  void nativeProviderCall<{ hlc?: CaptureVersion } | null>("read_sync_note", {
    id,
  })
    .then((note) => {
      if (!note) return;
      const version = note.hlc ?? null;
      learned.set(id, version);
      useDesktopStore.getState().setOpenedVersion(id, version, undefined, from);
    })
    .catch(() => undefined);
}

const restoredDraft = loadTranscriptDraft();
// The version the draft's recording was opened at, kept as it was then: a
// version sync wrote since is then kept as a conflict copy by a save.
const restoredVersion: OpenedVersion | null =
  restoredDraft?.openedVersion &&
  (restoredDraft.openedVersion.own ||
    restoredDraft.openedVersion.id ===
      singleCaptureId(restoredDraft.transcriptSegments))
    ? restoredDraft.openedVersion
    : null;
const restoredTranslation: Translated | null = restoredDraft?.translated
  ? {
      ...restoredDraft.translated,
      ...(restoredDraft.translated.original
        ? {
            original: {
              ...restoredDraft.translated.original,
              textNumber: newText(),
            },
          }
        : {}),
    }
  : null;
const initialTranscriptSnapshot: TranscriptUndoSnapshot & {
  textNumber: number;
} = restoredDraft
  ? {
      textNumber: newText(),
      transcript: restoredDraft.transcript,
      transcriptSegments: restoredDraft.transcriptSegments,
      selectedSegmentIds: restoredDraft.selectedSegmentIds,
      openedVersion: restoredVersion,
      translated: restoredTranslation,
    }
  : {
      textNumber: newText(),
      transcript: "",
      transcriptSegments: [],
      selectedSegmentIds: [],
    };
const transcriptUndoStack = createTranscriptUndoStack(
  initialTranscriptSnapshot,
);

/** Reads a saved list. An entry that is damaged does not take others along. */
function loadJsonArray<T>(
  key: string,
  normalize: (value: Partial<T>) => T | null,
): T[] {
  const raw = loadSettings(key);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) throw new Error("Not a list.");
    let damaged = false;
    const list = parsed.flatMap((item) => {
      try {
        if (!item || typeof item !== "object") throw new Error("No entry.");
        // An empty entry is left out too, but nothing is lost with it.
        const normalized = normalize(item as Partial<T>);
        return normalized ? [normalized] : [];
      } catch {
        damaged = true;
        return [];
      }
    });
    if (damaged) setAside(key, raw, JSON.stringify(list));
    return list;
  } catch {
    // The next entry overwrites it: what is left of it is kept aside.
    setAside(key, raw, "[]");
    return [];
  }
}

function saveJsonSetting(key: string, value: unknown) {
  saveSettings(key, JSON.stringify(value));
}

function undoFlags() {
  return {
    canUndoTranscript: transcriptUndoStack.canUndo(),
    canRedoTranscript: transcriptUndoStack.canRedo(),
  };
}

type UndoableState = Pick<
  DesktopState,
  | "transcript"
  | "transcriptSegments"
  | "selectedSegmentIds"
  | "openedVersion"
  | "translated"
  | "textNumber"
  | "openedAs"
>;

function snapshotFromState(state: UndoableState): TranscriptUndoSnapshot {
  return {
    transcript: state.transcript,
    transcriptSegments: state.transcriptSegments,
    selectedSegmentIds: state.selectedSegmentIds,
    openedVersion: state.openedVersion,
    translated: state.translated,
    textNumber: state.textNumber,
    openedAs: state.openedAs,
  };
}

/**
 * Where a save of this text goes, as far as an edit can change that. Parts of
 * a second recording come in, or go: then it is another text than before.
 */
const placeOf = ({
  transcriptSegments,
  openedVersion,
  translated,
}: Pick<
  UndoableState,
  "transcriptSegments" | "openedVersion" | "translated"
>) =>
  translated
    ? "translation"
    : `home ${homeOf({ transcriptSegments, openedVersion })}`;

type TextStep = Pick<
  TranscriptUndoSnapshot,
  "transcript" | "transcriptSegments"
>;
const isEmpty = ({ transcript, transcriptSegments }: TextStep) =>
  !transcriptSegments.length && !transcript.trim();

/** Nothing of it is in the library, and nothing in it was recorded. */
const isTyped = ({
  transcriptSegments,
  openedVersion,
  translated,
}: Pick<
  UndoableState,
  "transcriptSegments" | "openedVersion" | "translated"
>) =>
  !translated &&
  !openedVersion?.own &&
  !transcriptSegments.some(({ captureId }) => captureId);

/**
 * The version the editor has open after an edit. Nothing is left of a text
 * that was emptied: what comes next is not written over it in the library.
 * When others are taken out, a recording that was added is what is left.
 */
function versionAfterEdit(
  { openedVersion }: UndoableState,
  { transcriptSegments }: Pick<TranscriptUndoSnapshot, "transcriptSegments">,
): OpenedVersion | null {
  if (openedVersion?.own)
    return transcriptSegments.length ? openedVersion : null;
  const id = singleCaptureId(transcriptSegments);
  const hlc = id === openedVersion?.id ? undefined : learned.get(id ?? "");
  return id && hlc !== undefined ? { id, hlc } : openedVersion;
}

/**
 * Makes `next` an undo step after `previous`. It keeps the version the
 * editor had opened, unless another text begins with it (`another`): undo
 * and redo bring that version back with the text.
 */
function withUndoSnapshot(
  previous: UndoableState,
  next: Pick<
    TranscriptUndoSnapshot,
    "transcript" | "transcriptSegments" | "selectedSegmentIds"
  >,
  another?: OpenedVersion | null,
  // Another text is no translation, and neither is what comes into an empty
  // editor. As long as a part is left, a save knows the recording it is of.
  translation: Translated | null = another === undefined
    ? previous.translated
    : null,
  /** Known when a text comes back, or when a translation begins. */
  text?: number,
) {
  let openedVersion =
    another === undefined ? versionAfterEdit(previous, next) : another;
  const translated = isEmpty(next) ? null : translation;
  transcriptUndoStack.push(snapshotFromState(previous));
  const place = placeOf({
    transcriptSegments: next.transcriptSegments,
    openedVersion,
    translated,
  });
  // What comes into an empty editor is another text (but see `wasCut`). What
  // is recorded into a typed one is added to it, and can be taken out again.
  const isTypedNow =
    !isEmpty(next) && isTyped({ ...next, openedVersion, translated });
  const isSame =
    another === undefined &&
    !isEmpty(previous) &&
    (placeOf(previous) === place || isTyped(previous) || isTypedNow);
  // With two recordings it was another text. What is left is the typed one.
  const typed =
    isSame && isTypedNow && !isTyped(previous)
      ? transcriptUndoStack.last(
          (step) =>
            !isEmpty(step) &&
            step.openedAs === previous.openedAs &&
            isTyped({
              transcriptSegments: step.transcriptSegments,
              openedVersion: null,
              translated: step.translated ?? null,
            }),
        )
      : undefined;
  const textNumber =
    text ?? (isSame ? (typed ?? previous).textNumber : undefined) ?? newText();
  // Without the recording it can have been saved before, and undone since.
  const id = isSame && isTypedNow && savedTexts.get(textNumber);
  if (id) openedVersion = { id, hlc: learned.get(id) ?? null, own: true };
  const openedAs =
    another === undefined || text !== undefined
      ? previous.openedAs
      : textNumber;
  transcriptUndoStack.push({
    ...next,
    openedVersion,
    translated,
    textNumber,
    openedAs,
  });
  return {
    ...next,
    openedVersion,
    translated,
    textNumber,
    openedAs,
    ...undoFlags(),
  };
}

/**
 * The text that `value` puts back into the editor that it was cut from. It is
 * what it was then, with its times, its speakers and its place in the
 * library. One letter is no text: somebody begins to write another one.
 */
function wasCut(
  state: UndoableState,
  value: string,
): TranscriptUndoSnapshot | undefined {
  if (!isEmpty(state) || value.trim().length < 2) return undefined;
  const last = transcriptUndoStack.last((step) => !isEmpty(step));
  return last?.transcript === value && last.openedAs === state.openedAs
    ? last
    : undefined;
}

/** What undo or redo brought back. */
const fromSnapshot = ({
  transcript,
  transcriptSegments,
  selectedSegmentIds,
  openedVersion,
  translated,
  textNumber = newText(),
  openedAs = textNumber,
}: TranscriptUndoSnapshot) => ({
  transcript,
  transcriptSegments,
  selectedSegmentIds,
  // It can go back past opening a recording, or another version of it.
  openedVersion: openedVersion ?? null,
  translated: translated ?? null,
  textNumber,
  openedAs,
  ...undoFlags(),
});

/**
 * What the last recording added to the open text, as far as it is still a part
 * of it: undo takes it out, and redo puts it back.
 */
export function addedNow({
  added,
  transcriptSegments,
}: Pick<DesktopState, "added" | "transcriptSegments">): TranscriptSegment[] {
  if (!added) return [];
  const segments = transcriptSegments.filter(
    ({ id, captureId }) =>
      added.ids.includes(id) ||
      (captureId !== undefined && captureId === added.captureId),
  );
  return segments.length < transcriptSegments.length ? segments : [];
}

/** What was said, for a text that is now translated, perhaps once more. */
function originalOf(state: UndoableState): Pick<Translated, "original"> {
  if (state.translated) {
    const { original } = state.translated;
    return original ? { original } : {};
  }
  const { transcript, transcriptSegments, openedVersion, textNumber } = state;
  return {
    original: { transcript, transcriptSegments, openedVersion, textNumber },
  };
}

function stopActiveStream() {
  clearTimeout(captureTimer);
  stopLevelMeter();
  activeStream?.getTracks().forEach((track) => track.stop());
  activeStream = undefined;
}

/**
 * The saved interface language wins over the detected one, and the i18n store
 * has to learn it before the first render.
 */
function initialLocale(): SupportedLocale {
  const saved = loadSettings(SETTINGS_KEYS.locale);
  if (isSupportedLocale(saved)) {
    useI18nStore.getState().setLocale(saved);
    return saved;
  }
  return useI18nStore.getState().locale;
}

export const useDesktopStore = create<DesktopState>((set, get) => ({
  commandOpen: false,
  recordingState: "idle",
  dictationSource: "app",
  dictationAsks: false,
  dictationSecret: false,
  dictationOutcome: undefined,
  activeView: "home",
  privacyLevel:
    (loadSettings(SETTINGS_KEYS.privacyLevel) as PrivacyLevel) || "local",
  activeSessionId: restoredDraft?.activeSessionId ?? null,
  transcriptNumber: 0,
  textNumber: initialTranscriptSnapshot.textNumber,
  openedAs: initialTranscriptSnapshot.textNumber,
  transcript: initialTranscriptSnapshot.transcript,
  transcriptSegments: initialTranscriptSnapshot.transcriptSegments,
  openedVersion: restoredVersion,
  added: undefined,
  translated: restoredTranslation,
  selectedSegmentIds: initialTranscriptSnapshot.selectedSegmentIds,
  canUndoTranscript: false,
  canRedoTranscript: false,
  draftRestored: Boolean(restoredDraft),
  voiceCapture: undefined,
  voiceError: undefined,
  liveTranscript: "",
  liveOpen: "",
  liveLanguage: undefined,
  dictionaryEntries: loadJsonArray<DictionaryEntry>(
    SETTINGS_KEYS.dictionaryEntries,
    normalizeDictionaryEntry,
  ),
  snippets: loadJsonArray<Snippet>(SETTINGS_KEYS.snippets, normalizeSnippet),
  toasts: [],
  locale: initialLocale(),
  setLocale: (locale) => {
    useI18nStore.getState().setLocale(locale);
    saveSettings(SETTINGS_KEYS.locale, locale);
    set({ locale });
  },
  sttLanguage: loadSettings(SETTINGS_KEYS.sttLanguage) || "auto",
  setSttLanguage: (lang) => {
    saveSettings(SETTINGS_KEYS.sttLanguage, lang);
    set({ sttLanguage: lang });
  },
  whisperConfig: parseWhisperConfig(loadSettings(SETTINGS_KEYS.whisperConfig)),
  setWhisperConfig: (config) => {
    saveSettings(SETTINGS_KEYS.whisperConfig, serializeWhisperConfig(config));
    set({ whisperConfig: config });
  },
  shortcuts: loadShortcuts(),
  shortcutsSuspended: false,
  shortcutStates: {},
  setShortcutState: (accelerator, state) =>
    set({ shortcutStates: { ...get().shortcutStates, [accelerator]: state } }),
  shortcutSheetOpen: false,
  setShortcutSheetOpen: (open) => set({ shortcutSheetOpen: open }),
  setShortcut: (action, combinations) => {
    const next = withCombinations(get().shortcuts, action, combinations);
    saveSettings(SETTINGS_KEYS.shortcuts, serializeShortcuts(next));
    set({ shortcuts: next });
  },
  setTransformShortcut: (id, accelerator) => {
    const next = withTransformShortcut(get().shortcuts, id, accelerator);
    saveSettings(SETTINGS_KEYS.shortcuts, serializeShortcuts(next));
    set({ shortcuts: next });
  },
  setExtraShortcut: (action, accelerator) =>
    get().setShortcuts(withExtraShortcut(get().shortcuts, action, accelerator)),
  setShortcuts: (config) => {
    saveSettings(SETTINGS_KEYS.shortcuts, serializeShortcuts(config));
    set({ shortcuts: config });
  },
  resetShortcuts: () =>
    get().setShortcuts(withDefaultShortcuts(get().shortcuts)),
  setShortcutsSuspended: (suspended) => set({ shortcutsSuspended: suspended }),
  micDeviceId: loadMicDeviceId(),
  captureSource: loadCaptureSource(),
  setCaptureSource: (source) => {
    saveCaptureSource(source);
    set({ captureSource: source });
  },
  setMicDeviceId: (deviceId) => {
    saveMicDeviceId(deviceId);
    set({ micDeviceId: deviceId });
  },
  setCommandOpen: (open) => set({ commandOpen: open }),
  toggleRecording: (source = "app") => {
    const {
      recordingState,
      startVoiceCapture,
      stopVoiceCapture,
      resetVoiceCapture,
    } = get();
    if (
      recordingState === "requesting-permission" &&
      ((stoppedAt !== undefined && !startNext) || get().startCancelled)
    ) {
      // Stopped, and pressed again before it had started.
      void startVoiceCapture(source);
      return;
    }
    if (
      recordingState === "recording" ||
      recordingState === "requesting-permission"
    ) {
      stopVoiceCapture();
      return;
    }
    // A second press stops the dictation that waits, also while the last one
    // is being pasted. A third one goes on with it.
    const waiting = get().queuedCapture;
    if (waiting) {
      if (queuedStoppedAt === undefined) get().finishQueuedCapture();
      else get().queueCapture(waiting, { expires: true });
      return;
    }
    if (recordingState === "uploading") {
      get().queueCapture(source, { expires: true });
      return;
    }
    if (recordingState === "completed" || recordingState === "error") {
      resetVoiceCapture();
    }
    void startVoiceCapture(source);
  },
  startedByHold: false,
  queueCapture: (
    source,
    { byHold = false, expires = false, place, goesOn = false } = {},
  ) => {
    // A question and a dictation are two things: the one that waits is left
    // alone, and whoever asked for the other is told.
    if (
      source &&
      get().queuedCapture &&
      !goesOn &&
      asksNow(place) !== Boolean(get().queuedAsks)
    ) {
      if (get().queuedAsks && get().queuedEnded) showNotice("questionFirst");
      return;
    }
    clearTimeout(queueTimer);
    // Only a dictation waits, only behind another dictation, and not when that
    // one stopped by itself: the press was meant to stop it.
    const waits =
      source !== "app" && get().dictationSource !== "app" && !stallNotice;
    if (!waits || !source) {
      queuedPlace = undefined;
      letEarGo(queuedEar);
      queuedEar = undefined;
    } else if (!get().queuedCapture) {
      queuedPlace = place ?? rememberPlace();
      queuedAt = Date.now();
      if (isTauriRuntime() && !recordsOnServer()) {
        queuedEar = microphoneKeeper.take(
          microphoneWish(captureQuality(loadCaptureFormat())),
        );
        // What goes wrong is said when the dictation starts.
        void queuedEar.catch(() => undefined);
      }
    }
    // Asked for again after it was stopped, it goes on.
    else if (queuedStoppedAt !== undefined)
      void queuedEar?.then((ear) => ear.resume()).catch(() => undefined);
    queuedStoppedAt = undefined;
    set({
      queuedCapture: waits ? source : undefined,
      queuedAsks: Boolean(queuedPlace?.ask),
      queuedEnded: false,
      ...(source ? { startedByHold: byHold } : {}),
    });
    if (expires)
      queueTimer = setTimeout(
        () => get().queueCapture(undefined),
        QUEUE_EXPIRES_MS,
      );
  },
  finishQueuedCapture: () => {
    if (!get().queuedCapture || queuedStoppedAt !== undefined) return;
    // Without a microphone that listens already, nothing was recorded either.
    if (!queuedEar || Date.now() - queuedAt < SHORTEST_CAPTURE_MS) {
      get().queueCapture(undefined);
      return;
    }
    clearTimeout(queueTimer);
    queuedStoppedAt = Date.now();
    void queuedEar?.then((ear) => ear.pause()).catch(() => undefined);
    set({ startedByHold: false, queuedEnded: true });
  },
  startVoiceCapture: async (
    source = "app",
    byHold = false,
    remembered,
    spoken,
  ) => {
    const placeNow = () =>
      source === "app" ? undefined : (remembered ?? rememberPlace());
    keepShortcuts(get().shortcuts);
    if (get().recordingState === "requesting-permission") {
      const cancelled = get().startCancelled || permissionCancelled;
      if (stoppedAt === undefined && !cancelled) return;
      const place = placeNow();
      if (!cancelled && Boolean(place?.ask) !== get().dictationAsks) {
        // Something else than what is starting: that one ends as it was meant
        // to, and this one follows.
        startNext = { source, byHold, place };
        set({ startedByHold: byHold, startStopped: false });
        return;
      }
      if (cancelled || (openingSystemSound && source !== "app")) {
        // What was cancelled does not come back, and the sound of the computer
        // is no dictation: a new start follows once this one has ended.
        permissionCancelled = true;
        startNext = { source, byHold, place };
      } else {
        // Asked for again before it had stopped: the same start goes on, with
        // the sound it already has.
        stoppedAt = undefined;
        muteOpeningStream(false);
        void openingEar?.then((ear) => ear.resume()).catch(() => undefined);
        dictationPlace = place;
        cleanupReady = place && warmDictationModel(place);
      }
      set({
        dictationSource: source,
        dictationAsks: Boolean(place?.ask),
        startedByHold: byHold,
        startCancelled: false,
        startStopped: false,
      });
      return;
    }
    if (!["idle", "completed", "error"].includes(get().recordingState)) return;
    // The next one is there: the last one is not missed.
    get().forgetCancelled();
    finishingCapture = undefined;
    capturesStarted += 1;
    if (source === "app") takeSteps();
    else beginSteps();
    startNext = undefined;
    dictationPlace = placeNow();
    cleanupReady = dictationPlace && warmDictationModel(dictationPlace);
    set({
      dictationSource: source,
      dictationAsks: Boolean(dictationPlace?.ask),
      dictationSecret: false,
      added: undefined,
      errorOf: undefined,
      dictationOutcome: undefined,
      queuedCapture: undefined,
      queuedAsks: false,
      startCancelled: false,
      startStopped: false,
      hearsLastWords: false,
      startedByHold: byHold,
      liveOpen: "",
      liveLanguage: languageToldNow(),
    });
    // Live text that arrives after this recording was cancelled is dropped.
    const generation = captureGeneration;
    const onPartial = (
      segments: TranscriptSegment[],
      liveOpen: string,
      liveLanguage = get().liveLanguage,
    ) => {
      if (generation !== captureGeneration || get().dictationSecret) return;
      set({ liveTranscript: joinPieces(segments), liveOpen, liveLanguage });
    };

    // The browser preview has no speech engine. Every way to start a
    // recording (buttons, keys, the bubble) comes here, so it says so before
    // the microphone opens instead of recording for nothing.
    if (
      !isTauriRuntime() &&
      !previewCanTranscribe({
        privacyLevel: get().privacyLevel,
        sttProvider: useProviderStore.getState().preferences.stt.provider,
      })
    ) {
      set({
        recordingState: "error",
        voiceError: "voice.previewCannotTranscribe",
        voiceCapture: undefined,
        liveTranscript: "",
      });
      return;
    }

    // What was wrong with the last recording is not wrong with this one.
    clearNotice();

    // A recording started in the Studio can take what is playing on this
    // computer instead of the microphone. A dictation is always spoken, and
    // so is what begins with words.
    if (
      source === "app" &&
      !spoken &&
      get().captureSource === "system" &&
      isTauriRuntime()
    ) {
      permissionCancelled = false;
      stoppedAt = undefined;
      openingSystemSound = true;
      openingStream = undefined;
      stallNotice = undefined;
      discardCapture = false;
      cloudAbort = new AbortController();
      set({
        recordingState: "requesting-permission",
        voiceError: undefined,
        voiceCapture: undefined,
        liveTranscript: "",
      });
      try {
        const stt = { ...useProviderStore.getState().preferences.stt };
        const cloud = get().privacyLevel === "cloud";
        const online = usesSpeechService(cloud);
        if (online) await setProviderMode(cloud);
        const format = loadCaptureFormat();
        const live = await recordSystemAudio(
          {
            language: get().sttLanguage,
            modelPath: get().whisperConfig.modelPath,
            quality: captureQuality(format),
            intoApp: false,
            ...(online ? { provider: stt.provider, model: stt.model } : {}),
          },
          {
            onPartial,
            onLevel: (level) =>
              levelListeners.forEach((listener) => listener(level)),
            // The feed ended by itself or the recorder is full: keep what
            // was recorded and say why it stopped.
            onStalled: (message) => {
              stallNotice = message;
              get().stopVoiceCapture();
            },
          },
        );
        if (permissionCancelled || stoppedAt !== undefined) {
          await live.cancel().catch(() => undefined);
          endStart();
          return;
        }
        activeLive = live;
        activeLiveOnline = online;
        activeLiveFormat = format;
        activeStartedAt = Date.now();
        set({ recordingState: "recording" });
      } catch (error) {
        set({
          recordingState: "error",
          voiceError: error instanceof Error ? error.message : String(error),
        });
      }
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      set({
        recordingState: "error",
        voiceError: "error.micUnavailable",
      });
      return;
    }

    if (typeof MediaRecorder === "undefined") {
      set({
        recordingState: "error",
        voiceError: "error.mediaRecorderUnsupported",
      });
      return;
    }

    const captureSettings = {
      processingMode: get().privacyLevel,
      language: get().sttLanguage,
      modelPath: get().whisperConfig.modelPath,
    };
    const onlineChoice = { ...useProviderStore.getState().preferences.stt };
    const online = usesSpeechService(
      captureSettings.processingMode === "cloud",
    );
    const native = isTauriRuntime() && !recordsOnServer();
    // The other way opens the microphone by itself.
    const early = native ? earlyEar : undefined;
    if (!native) letEarGo(earlyEar);
    earlyEar = undefined;
    openingEar = early;
    permissionCancelled = false;
    stoppedAt = undefined;
    openingSystemSound = false;
    openingStream = undefined;
    stallNotice = undefined;
    discardCapture = false;
    cloudAbort = new AbortController();
    set({
      recordingState: "requesting-permission",
      voiceError: undefined,
      voiceCapture: undefined,
      liveTranscript: "",
    });

    // Only the app's own recorder keeps a high-quality copy; the browser
    // preview records what MediaRecorder gives.
    const liveFormat = isTauriRuntime() ? loadCaptureFormat() : "wav";
    const quality = captureQuality(liveFormat);
    let ear: Ear | undefined;
    try {
      if (native) {
        // Said now, not once the user has spoken for nothing.
        const answer = await checkBeforehand(
          {
            online,
            speech: onlineChoice,
            spoken: {
              language: get().sttLanguage,
              mine: useDictationSettings.getState().languages,
            },
          },
          captureSettings.modelPath,
        );
        if (!answer.ready) {
          letEarGo(early);
          showNotice(answer.problem);
          set({
            recordingState: "error",
            voiceError: `notice.${answer.problem}`,
          });
          return;
        }
        if (answer.asks && isDictation(source)) {
          // The question appears in the window, which may be hidden. The
          // dictation still goes where the user was.
          await dictationPlace?.target;
          showNotice("micAsks");
          await nativeProviderCall("bubble_open_main").catch(() => undefined);
        }
        ear = await (early ??
          microphoneKeeper.take(microphoneWish(quality), Boolean(spoken)));
        clearNotice("micAsks");
      }
      const opened =
        ear ??
        (await openMicrophone(
          useMicOrder.getState().order,
          undefined,
          quality,
        ));
      const { stream } = opened;
      const letGo = () => {
        if (ear) ear.release();
        else stream.getTracks().forEach((track) => track.stop());
      };
      if (opened.fellBack) {
        get().addToast("toast.micFellBack");
        if (isDictation(source))
          showNotice("micOther", {
            name: opened.label || getT()("studio.mic.systemDefault"),
          });
      }
      // Stopped before the microphone opened, nothing was recorded.
      if (permissionCancelled || (stoppedAt !== undefined && !early)) {
        letGo();
        endStart();
        return;
      }
      openingStream = stream;
      const openedAt = early ? queuedAt : Date.now();
      // Asked when the dictation began: the answer is there by now, or is
      // given up in a moment.
      const secret = await beganInSecret(dictationPlace);
      if (secret) set({ dictationSecret: true });
      if (secret && !ear) {
        // The server of the app would keep the sound.
        letGo();
        showNotice("noModel");
        set({ recordingState: "error", voiceError: "notice.noModel" });
        return;
      }
      if (ear) {
        // The app's own recorder: no length limit short of four hours, the
        // audio goes to disk as it is spoken, and text arrives at each pause.
        if (online) await setProviderMode(get().privacyLevel === "cloud");
        watchSpeaker(isDictation(source), stream, spoken);
        const live = await recordLive(
          stream,
          {
            language: captureSettings.language,
            modelPath: captureSettings.modelPath,
            quality: secret ? "speech" : quality,
            tailMs: useDictationSettings.getState().tailMs,
            intoApp: isDictation(source),
            ...(get().dictationAsks ? { forget: true } : {}),
            ...(secret ? { secret } : {}),
            ...(spoken?.words ? { spokenStart: spoken.words } : {}),
            ...(online
              ? { provider: onlineChoice.provider, model: onlineChoice.model }
              : {}),
          },
          {
            onPartial,
            onLevel: (level) => {
              watchdog?.hear(level);
              // The last syllable still comes after the stop.
              if (get().recordingState === "recording")
                levelListeners.forEach((listener) =>
                  listener(
                    levelFromSamples(
                      [level],
                      useDictationSettings.getState().quietVoice,
                    ),
                  ),
                );
            },
            // The recorder takes no more audio (four hours, say): keep what
            // was recorded and say why it stopped.
            onStalled: (message) => {
              stallNotice = message;
              get().stopVoiceCapture();
            },
          },
          undefined,
          ear.read,
        );
        if (
          permissionCancelled ||
          (stoppedAt !== undefined &&
            stoppedAt - openedAt < SHORTEST_CAPTURE_MS)
        ) {
          await live?.cancel().catch(() => undefined);
          letGo();
          endStart();
          return;
        }
        if (live) {
          activeLive = live;
          activeLiveOnline = online;
          activeLiveFormat = liveFormat;
          activeStartedAt = openedAt;
          stepDone("microphone");
          set({ recordingState: "recording" });
          // The key was let go meanwhile: what was said until then counts.
          if (stoppedAt !== undefined) {
            get().stopVoiceCapture();
            queueStartNext();
          }
          return;
        }
        // The webview gives no samples: it can still record by itself. What
        // it records goes through a file, so not for a password field.
        stopWatching();
        if (secret) {
          letGo();
          set({
            recordingState: "error",
            voiceError: "error.recordingError",
          });
          return;
        }
      }
      const mimeType = supportedAudioMimeType();
      activeStream = stream;
      activeChunks = [];
      activeStartedAt = Date.now();
      activeRecorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined,
      );

      activeRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) activeChunks.push(event.data);
      };

      activeRecorder.onerror = () => {
        stopActiveStream();
        set({
          recordingState: "error",
          voiceError: "error.recordingError",
        });
      };

      activeRecorder.onstop = () => {
        if (discardCapture) {
          discardCapture = false;
          stopActiveStream();
          activeRecorder = undefined;
          activeChunks = [];
          set({ recordingState: "idle" });
          return;
        }
        // It ends by itself when the microphone is unplugged.
        if (stream.getAudioTracks?.()[0]?.readyState === "ended")
          showNotice("unplugged");
        const recorderMimeType =
          activeRecorder?.mimeType || mimeType || "audio/webm";
        const durationMs = Date.now() - activeStartedAt;
        const blob = new Blob(activeChunks, { type: recorderMimeType });
        const metadata: VoiceCaptureMetadata = {
          durationMs,
          mimeType: blob.type || recorderMimeType,
          sizeBytes: blob.size,
        };

        stopActiveStream();
        activeRecorder = undefined;
        activeChunks = [];
        const generation = captureGeneration;
        const signal = cloudAbort?.signal;
        // It can end by itself too: then nobody has asked yet.
        if (!dictationPlace?.atStop) askCursorAgain();
        const place = dictationPlace;
        stepDone("speaking");
        set({ recordingState: "uploading" });

        void isSecret(place, pasteWhereOf(place))
          .then((secret) => {
            // The user went into a password field while they spoke.
            if (secret) {
              takeSteps();
              if (generation === captureGeneration)
                set({ dictationSecret: true });
              throw new Error("error.recordingError");
            }
            return submitCapturedAudioCloud(blob, metadata, {
              ...captureSettings,
              canUseCloud: () => get().privacyLevel === "cloud",
              signal,
              ...(onlineChoice.provider !== "local"
                ? {
                    cloudTranscriber: (
                      audio: Blob,
                      metadata: VoiceCaptureMetadata,
                    ) =>
                      transcribeUsingProvider(
                        audio,
                        metadata,
                        onlineChoice,
                        captureSettings.language,
                        () => get().privacyLevel === "cloud",
                      ),
                  }
                : {}),
            });
          })
          .then(async (api) => {
            if (generation !== captureGeneration) {
              discardCancelledCapture(api.captureId);
              return;
            }
            stepDone("speechModel");
            await completeCapture(api, metadata, URL.createObjectURL(blob));
            startQueuedCapture();
          })
          .catch((error: unknown) => {
            if (generation !== captureGeneration) return;
            takeSteps()?.over("error");
            get().queueCapture(undefined);
            set({
              recordingState: "error",
              voiceError:
                error instanceof Error ? error.message : "error.sendFailed",
            });
          });
      };

      startLevelMeter(stream);
      activeRecorder.start();
      stepDone("microphone");
      captureTimer = setTimeout(() => {
        stallNotice = "audio.tooLong";
        get().stopVoiceCapture();
      }, 179_000);
      set({ recordingState: "recording" });
      if (stoppedAt !== undefined) {
        get().stopVoiceCapture();
        queueStartNext();
      }
    } catch (error) {
      stopWatching();
      ear?.release();
      stopActiveStream();
      activeRecorder = undefined;
      const problem = microphoneProblem(error);
      if (problem) showNotice(problem);
      set({
        recordingState: "error",
        voiceError: problem
          ? `notice.${problem}`
          : error instanceof Error
            ? error.message
            : "error.micPermissionDenied",
      });
    }
  },
  stopVoiceCapture: () => {
    clearTimeout(captureTimer);
    if (get().recordingState === "requesting-permission") {
      stoppedAt ??= Date.now();
      askCursorAgain();
      startNext = undefined;
      muteOpeningStream(true);
      set({ startedByHold: false, startStopped: true });
      return;
    }
    stopWatching();
    clearNotice("micAsks", "micOther", "endsSoon");
    if (activeLive) {
      const live = activeLive;
      activeLive = undefined;
      stepDone("speaking");
      askCursorAgain();
      const elapsedMs = Date.now() - activeStartedAt;
      const generation = captureGeneration;
      const online = activeLiveOnline;
      const format = activeLiveFormat;
      const asks = get().dictationAsks;
      const place = dictationPlace;
      const secret = isSecret(place, pasteWhereOf(place));
      void secret.then((yes) => {
        if (!yes || get().dictationSecret) return;
        // The user went into such a field while they spoke.
        if (generation === captureGeneration)
          set({ dictationSecret: true, liveTranscript: "", liveOpen: "" });
        void nativeProviderCall("capture_secret", { id: live.captureId }).catch(
          () => undefined,
        );
      });
      // Closing the audio feed comes first, then the microphone itself.
      const finishing = live.finish(() => {
        if (generation !== captureGeneration) return;
        stepDone("lastWord");
        set({ hearsLastWords: false });
      });
      stopActiveStream();
      // One that was stopped while it started listens no more.
      set({
        recordingState: "uploading",
        hearsLastWords: stoppedAt === undefined,
      });
      finishingCapture = live.captureId;
      finishingWork = finishing;
      finishingMs = elapsedMs;
      void finishing
        .then(async (result) => {
          if (generation !== captureGeneration) {
            discardCancelledCapture(result.captureId ?? live.captureId);
            return;
          }
          // Tried again and nothing was heard, it waits on in the library.
          if (result.text.trim() || !triedAgain.has(live.captureId))
            get().forgetFailed([live.captureId]);
          const durationMs = result.durationMs || elapsedMs;
          stepDone("speechModel");
          await completeCapture(
            {
              status: "completed",
              transcript: result.text,
              segments: result.segments,
              ...languagesHeard(result),
              ...(result.captureId ? { captureId: result.captureId } : {}),
              ...(result.notKept ? { notKept: true } : {}),
              ...(result.problem ? { partMissing: true } : {}),
              message: getT()(
                online && !result.tookOver
                  ? "voice.onlineModel"
                  : "voice.localWhisper",
              ),
            },
            savedCaptureMetadata(durationMs, format),
            "",
          );
          // Of a question no recording is left to look at: its window says it.
          // Nor of one into a password field: the bubble says it.
          if (result.problem && (asks || (await secret)))
            return startQueuedCapture();
          if (result.problem) {
            showNotice("partMissing");
            get().addToast("notice.partMissing");
          } else if (result.tookOver) {
            showNotice("tookOver");
            get().addToast("notice.tookOver");
          }
          startQueuedCapture();
        })
        .catch(async (error: unknown) => {
          const hidden = await secret;
          const keepsNothing = asks || hidden;
          // A recording that could not be transcribed is kept for a retry,
          // unless the dictation was cancelled.
          if (generation !== captureGeneration) {
            discardCancelledCapture(live.captureId);
            return;
          }
          const message =
            error instanceof Error ? error.message : String(error);
          const steps = takeSteps();
          if (!hidden) steps?.over("error");
          get().queueCapture(undefined);
          if (isKeyRefusal(message)) showNotice("keyRefused");
          // Of a question nothing is kept: it is asked once more.
          if (keepsNothing) deleteCapture(live.captureId);
          // Unless nothing was recorded, the audio is saved and can be
          // transcribed again, from here or from the Library.
          const kept =
            !keepsNothing &&
            !NOTHING_KEPT.some(
              (reason) => message === localizeNativeMessage(reason),
            );
          get().forgetFailed([live.captureId]);
          set({
            recordingState: "error",
            liveTranscript: "",
            voiceError: kept
              ? getT()("capture.keptForRetry", { error: message })
              : message,
            ...(kept && isDictation(get().dictationSource) && !place?.practice
              ? {
                  failed: {
                    captureId: live.captureId,
                    durationMs: elapsedMs,
                  },
                  errorOf: live.captureId,
                }
              : {}),
          });
        });
      return;
    }
    if (activeRecorder?.state === "recording") {
      askCursorAgain();
      activeRecorder.stop();
      return;
    }
    stopActiveStream();
    activeRecorder = undefined;
    set({ recordingState: "idle" });
  },
  undoCancel: () => {
    const offer = takeOffer();
    if (!offer) return;
    const { dictation, source, place, ready, format } = offer;
    const { sttLanguage, whisperConfig, privacyLevel } = get();
    if (isDictation(source)) beginSteps();
    // As the settings are now: "Local only" may have been chosen meanwhile.
    const cloud = privacyLevel === "cloud";
    const online = usesSpeechService(cloud);
    const { provider, model } = useProviderStore.getState().preferences.stt;
    dictationPlace = place && { ...place, broughtBack: true };
    cleanupReady = ready;
    activeLive = {
      captureId: dictation.captureId,
      finish: async () => {
        if (online) await setProviderMode(cloud);
        return await dictation.finish({
          language: sttLanguage,
          modelPath: whisperConfig.modelPath,
          ...(online ? { provider, model } : {}),
        });
      },
      cancel: async () => undefined,
    };
    activeLiveOnline = online;
    activeLiveFormat = format;
    stallNotice = undefined;
    set({
      dictationSource: source,
      dictationAsks: Boolean(place?.ask),
      dictationOutcome: undefined,
      errorOf: undefined,
      voiceError: undefined,
      voiceCapture: undefined,
    });
    get().stopVoiceCapture();
    // All of it was said long ago.
    set({ hearsLastWords: false });
  },
  forgetCancelled: () => takeOffer()?.dictation.forget(),
  retryFailed: () => {
    const { failed, recordingState } = get();
    if (!failed || !["idle", "completed", "error"].includes(recordingState))
      return;
    const { captureId, durationMs } = failed;
    // As a new dictation: the one that was just cancelled is not missed.
    get().forgetCancelled();
    beginSteps();
    const mayGoOnline = () => get().privacyLevel === "cloud";
    const note = noteForDictation();
    dictationPlace = {
      target: rememberTarget(),
      atStart: Promise.resolve(undefined),
      note,
      broughtBack: true,
      fromLibrary: true,
    };
    cleanupReady = warmDictationModel(dictationPlace);
    triedAgain.add(captureId);
    activeStartedAt = Date.now();
    activeLive = {
      captureId,
      finish: async () => {
        const generation = captureGeneration;
        // One that was given up ends first. Sent before that, this one would
        // wait on the native side, where nothing could stop it.
        if (lastTry?.captureId === captureId) await lastTry.done;
        // Only now: the user may have chosen "Local only" while it waited.
        const cloud = mayGoOnline();
        let online = usesSpeechService(cloud);
        if (online) {
          await setProviderMode(cloud);
          if (mayGoOnline() !== cloud) {
            await setProviderMode(mayGoOnline());
            online = usesSpeechService(mayGoOnline());
          }
        }
        // Given up before it began: nothing was sent that could be stopped.
        if (generation !== captureGeneration) throw new Error("Cancelled");
        const { sttLanguage, whisperConfig } = get();
        const { provider, model } = useProviderStore.getState().preferences.stt;
        const trying = nativeProviderCall<LiveCaptureNativeResult>(
          "retry_local_capture",
          {
            id: captureId,
            modelPath: online ? null : whisperConfig.modelPath.trim() || null,
            language: sttLanguage,
            ...(online ? { provider, model } : {}),
            // It ends like a dictation, also in what stays of it.
            dictation: true,
          },
        );
        lastTry = { captureId, done: trying.catch(() => undefined) };
        const result = await trying;
        if (result.notKept) {
          // It was in the library, which may be open.
          useNotesChanged.getState().bump();
          return { ...asLiveResult(result), durationMs };
        }
        return { ...asLiveResult({ ...result, captureId }), durationMs };
      },
      cancel: async () => undefined,
    };
    activeLiveOnline = usesSpeechService(mayGoOnline());
    stallNotice = undefined;
    clearNotice();
    set({
      dictationSource: "hotkey",
      dictationAsks: false,
      dictationSecret: false,
      dictationOutcome: undefined,
      errorOf: undefined,
      voiceError: undefined,
      voiceCapture: undefined,
    });
    get().stopVoiceCapture();
    // All of it was said long ago.
    set({ hearsLastWords: false });
  },
  forgetFailed: (captureIds) => {
    const { failed } = get();
    if (failed && captureIds.includes(failed.captureId))
      set({ failed: undefined });
  },
  cancelVoiceCapture: ({ undo = true } = {}) => {
    const { recordingState } = get();
    // Waiting for the clean-up: the text is pasted at once, without it.
    if (recordingState === "completed" && !get().dictationOutcome)
      void cancelTextTask(CLEANUP_JOB);
    takeSteps();
    get().queueCapture(undefined);
    stopWatching();
    clearNotice();
    if (recordingState === "requesting-permission") {
      permissionCancelled = true;
      startNext = undefined;
      muteOpeningStream(true);
      set({ startCancelled: true, startedByHold: false });
      return;
    }
    if (recordingState === "recording" && activeLive) {
      const live = activeLive;
      activeLive = undefined;
      const elapsedMs = Date.now() - activeStartedAt;
      if (undo && canComeBack() && elapsedMs >= SHORTEST_CAPTURE_MS)
        offerBack(
          cancelSpeaking(live, elapsedMs, nativeProviderCall),
          activeLiveFormat,
        );
      // Deletes the recording on the native side too.
      else void live.cancel().catch(() => undefined);
      stopActiveStream();
      set({ recordingState: "idle", liveTranscript: "" });
      return;
    }
    if (
      recordingState === "recording" &&
      activeRecorder?.state === "recording"
    ) {
      discardCapture = true;
      clearTimeout(captureTimer);
      activeRecorder.stop();
      return;
    }
    if (recordingState === "uploading") {
      // The result is dropped, and the recording deleted once it is saved.
      captureGeneration += 1;
      cloudAbort?.abort();
      // What is still to be transcribed is skipped: the next dictation does
      // not wait for it.
      if (finishingCapture && triedAgain.has(finishingCapture)) {
        // It stays in the library, and can be tried once more. Tried to its
        // end, it would go as a dictation goes, without a text for anybody.
        void nativeProviderCall("capture_cancel", {
          id: finishingCapture,
        }).catch(() => undefined);
      } else if (finishingCapture && finishingWork && undo && canComeBack())
        offerBack(
          cancelWriting(
            finishingCapture,
            finishingWork,
            finishingMs,
            nativeProviderCall,
            (id) => {
              offeredBack.delete(id);
              discardCancelledCapture(id);
            },
          ),
          activeLiveFormat,
        );
      else if (finishingCapture) {
        offeredBack.delete(finishingCapture);
        void nativeProviderCall("capture_cancel", {
          id: finishingCapture,
        }).catch(() => undefined);
      }
      set({
        recordingState: "idle",
        liveTranscript: "",
      });
      return;
    }
    get().stopVoiceCapture();
  },
  resetVoiceCapture: () =>
    set((state) => {
      if (state.voiceCapture?.objectUrl)
        URL.revokeObjectURL(state.voiceCapture.objectUrl);
      return {
        recordingState: "idle",
        voiceError: undefined,
        voiceCapture: undefined,
        liveTranscript: "",
      };
    }),
  setActiveView: (view) => set({ activeView: view }),
  setPrivacyLevel: (level) => {
    void setProviderMode(level === "cloud").catch(() => undefined);
    if (level === "local") cloudAbort?.abort();
    saveSettings(SETTINGS_KEYS.privacyLevel, level);
    set({ privacyLevel: level });
  },
  clearActiveSession: () => {
    clearTranscriptDraft();
    set((state) => ({
      transcriptNumber: state.transcriptNumber + 1,
      activeSessionId: null,
      ...withUndoSnapshot(
        state,
        { transcript: "", transcriptSegments: [], selectedSegmentIds: [] },
        null,
      ),
      draftRestored: false,
      added: undefined,
    }));
  },
  startTextWithAdded: () => {
    const segments = addedNow(get());
    if (!segments.length) return set({ added: undefined });
    set((state) => ({
      transcriptNumber: state.transcriptNumber + 1,
      activeSessionId: null,
      // As with "New": undo brings back the text it was added to.
      ...withUndoSnapshot(state, syncSegments(segments, []), null),
      draftRestored: false,
      added: undefined,
    }));
  },
  setTranscript: (value) =>
    set((state) => {
      const cut = wasCut(state, value);
      if (!cut)
        return withUndoSnapshot(
          state,
          syncTranscriptText(value, state.transcriptSegments),
        );
      const { transcript, transcriptSegments } = cut;
      return withUndoSnapshot(
        state,
        { transcript, transcriptSegments, selectedSegmentIds: [] },
        cut.openedVersion ?? null,
        cut.translated ?? null,
        cut.textNumber,
      );
    }),
  applyPolishedPreview: () =>
    set((state) => {
      const polished = polishedForState(state);
      if (!polished.trim()) return state;
      return withUndoSnapshot(
        state,
        syncTranscriptText(polished, state.transcriptSegments),
      );
    }),
  addDictionaryEntry: (spoken, replacement, id, heard) => {
    const entry = normalizeDictionaryEntry({
      spoken,
      replacement,
      ...(heard ? { heard } : {}),
      ...(id ? { id } : {}),
    });
    if (!entry) return;
    set((state) => {
      const dictionaryEntries = withWord(state.dictionaryEntries, entry);
      saveJsonSetting(SETTINGS_KEYS.dictionaryEntries, dictionaryEntries);
      return {
        dictionaryEntries,
      };
    });
  },
  setDictionaryEntries: (dictionaryEntries) => {
    saveJsonSetting(SETTINGS_KEYS.dictionaryEntries, dictionaryEntries);
    set({ dictionaryEntries });
  },
  addSnippet: (trigger, body, id) => {
    const snippet = normalizeSnippet({ trigger, body, ...(id ? { id } : {}) });
    if (!snippet) return;
    set((state) => {
      const snippets = saved(
        state.snippets,
        snippet,
        ({ trigger: called }) => called,
      );
      saveJsonSetting(SETTINGS_KEYS.snippets, snippets);
      return {
        snippets,
      };
    });
  },
  setSnippets: (snippets) => {
    saveJsonSetting(SETTINGS_KEYS.snippets, snippets);
    set({ snippets });
  },
  undoTranscriptEdit: () => {
    const snapshot = transcriptUndoStack.undo();
    if (snapshot) set(fromSnapshot(snapshot));
  },
  redoTranscriptEdit: () => {
    const snapshot = transcriptUndoStack.redo();
    if (snapshot) set(fromSnapshot(snapshot));
  },
  toggleSegmentSelection: (segmentId) =>
    set((state) => ({
      selectedSegmentIds: state.selectedSegmentIds.includes(segmentId)
        ? state.selectedSegmentIds.filter((id) => id !== segmentId)
        : [...state.selectedSegmentIds, segmentId],
    })),
  updateSegmentText: (segmentId, text) =>
    set((state) => {
      const next = syncSegments(
        state.transcriptSegments.map((segment) =>
          segment.id === segmentId ? { ...segment, text } : segment,
        ),
        state.selectedSegmentIds,
      );
      return withUndoSnapshot(state, next);
    }),
  updateSegmentSpeaker: (segmentId, speaker) =>
    set((state) => {
      const next = syncSegments(
        state.transcriptSegments.map((segment) =>
          segment.id === segmentId
            ? assignSpeakerLabel(segment, speaker)
            : segment,
        ),
        state.selectedSegmentIds,
      );
      return withUndoSnapshot(state, next);
    }),
  mergeSelectedSegments: () => {
    const { transcriptSegments, selectedSegmentIds } = get();
    const merged = mergeSegmentRun(transcriptSegments, selectedSegmentIds);
    if (merged === transcriptSegments) return;
    set((state) => {
      const next = syncSegments(merged, []);
      return withUndoSnapshot(state, next);
    });
  },
  splitSegment: (segmentId, splitIndex) => {
    const { transcriptSegments } = get();
    const segment = transcriptSegments.find((item) => item.id === segmentId);
    if (!segment) return;
    const usable =
      splitIndex !== undefined &&
      segment.text.slice(0, splitIndex).trim() &&
      segment.text.slice(splitIndex).trim();
    const split = splitTranscriptSegment(
      transcriptSegments,
      segment.id,
      usable ? splitIndex : splitAtReadableMidpoint(segment.text),
    );
    if (split === transcriptSegments) return;
    set((state) => {
      const next = syncSegments(split, []);
      return withUndoSnapshot(state, next);
    });
  },
  moveSegment: (segmentId, direction) => {
    const moved = moveTranscriptSegment(
      get().transcriptSegments,
      segmentId,
      direction,
    );
    if (moved === get().transcriptSegments) return;
    set((state) => {
      const next = syncSegments(moved, state.selectedSegmentIds);
      return withUndoSnapshot(state, next);
    });
  },
  setSpeakerForSelection: (speaker) =>
    set((state) => {
      if (!state.selectedSegmentIds.length) return state;
      const next = syncSegments(
        state.transcriptSegments.map((segment) =>
          state.selectedSegmentIds.includes(segment.id)
            ? assignSpeakerLabel(segment, speaker)
            : segment,
        ),
        state.selectedSegmentIds,
      );
      return withUndoSnapshot(state, next);
    }),
  detectSpeakers: async ({
    captureId,
    speakers,
    replaceTyped = false,
    onProgress,
    cancelled,
  } = {}) => {
    const open = () => singleCaptureId(get().transcriptSegments);
    const id = captureId ?? open();
    if (!id || open() !== id) return { status: "stale" };
    const turns = await detectSpeakerTurns(id, speakers, onProgress);
    // Cancel can come after the last of the audio was read.
    if (cancelled?.()) return { status: "cancelled" };
    if (!turns.length) return { status: "silent" };
    // Another recording may have been opened while the audio was read.
    if (open() !== id) return { status: "stale" };
    get().labelSpeakers(turns, replaceTyped);
    return {
      status: "labelled",
      speakers: new Set(turns.map((turn) => turn.speaker)).size,
    };
  },
  labelSpeakers: (turns, replaceTyped = false) => {
    const t = getT();
    set((state) => {
      const labelled = applySpeakerTurns(
        state.transcriptSegments,
        turns,
        (number) => t("studio.speakers.label", { number }),
        {
          replaceTyped,
          // A detection run before the language changed gave these.
          otherLabels: (number) =>
            inEveryLocale("studio.speakers.label", { number }),
          everybody: inEveryLocale("studio.call.others"),
        },
      );
      if (
        labelled.every(
          (segment, index) => segment === state.transcriptSegments[index],
        )
      )
        return state;
      return withUndoSnapshot(
        state,
        syncSegments(labelled, state.selectedSegmentIds),
      );
    });
  },
  renameSpeakerEverywhere: (from, to) =>
    set((state) => {
      const renamed = renameSpeaker(state.transcriptSegments, from, to);
      if (renamed === state.transcriptSegments) return state;
      return withUndoSnapshot(
        state,
        syncSegments(renamed, state.selectedSegmentIds),
      );
    }),
  clearSegmentSelection: () => set({ selectedSegmentIds: [] }),
  setTranslation: (from, texts, to) => {
    if (get().transcriptSegments !== from) return false;
    set((state) => ({
      ...withUndoSnapshot(
        state,
        syncSegments(
          from.map((segment, index) => ({ ...segment, text: texts[index]! })),
          state.selectedSegmentIds,
        ),
        undefined,
        { to, ...originalOf(state) },
        newText(),
      ),
      // A new text with it would be saved over the words of its recording.
      added: undefined,
    }));
    return true;
  },
  backToOriginal: () =>
    set((state) => {
      const original = state.translated?.original;
      if (!original) return state;
      const { transcript, transcriptSegments, openedVersion } = original;
      const next = {
        ...syncSegments(transcriptSegments, state.selectedSegmentIds),
        transcript,
      };
      // A place in the library that the editor came to know since is where it
      // belongs: with its version, or as the text of its own it was saved as.
      const now = state.openedVersion;
      const known = now
        ? now.id === openedVersion?.id ||
          now.id === homeOf({ transcriptSegments, openedVersion: now })
        : !openedVersion;
      return withUndoSnapshot(
        state,
        next,
        known ? undefined : (openedVersion ?? null),
        null,
        original.textNumber,
      );
    }),
  setTranslationSaved: (textNumber, savedAs, savedVersion) =>
    set((state) => {
      const saved = (
        one: Pick<TranscriptUndoSnapshot, "translated" | "textNumber">,
      ): Translated | null => {
        if (one.textNumber !== textNumber || !one.translated)
          return one.translated ?? null;
        const { savedVersion: _, ...translated } = one.translated;
        return {
          ...translated,
          savedAs,
          ...(savedVersion !== undefined ? { savedVersion } : {}),
        };
      };
      // Every step within this translation leads to the same entry, also when
      // another text is open by now. Another translation has its own.
      transcriptUndoStack.rewrite((snapshot) => ({
        ...snapshot,
        translated: saved(snapshot),
      }));
      return { translated: saved(state) };
    }),
  setOpenedVersion: (id, hlc, own, from) => {
    if (own || learned.has(id)) learned.set(id, hlc);
    set((state) => {
      const opened = { id, hlc, ...(own ? { own } : {}) };
      const saved: SavedFrom = from ?? state;
      if (own && saved.textNumber !== undefined)
        savedTexts.set(saved.textNumber, id);
      if (own && saved.openedVersion?.id !== id) {
        // All steps of this text go there from now on: one that undo brings
        // back would be saved as a second text otherwise. So do those of its
        // translations, whatever is left of them, and what was typed before a
        // recording came in. Another text of this chain of edits, or a step
        // with a place of its own, would be saved over it.
        const homeIn = ({ transcriptSegments, openedVersion }: SavedFrom) =>
          homeOf({ transcriptSegments, openedVersion: openedVersion ?? null });
        const home = homeIn(saved);
        const isOfIt = (one: TranscriptUndoSnapshot) => {
          const { openedVersion } = one;
          const { original } = one.translated ?? {};
          const said = !one.translated
            ? one
            : original && {
                ...original,
                ...(openedVersion?.own ? { openedVersion } : {}),
              };
          return (
            said !== undefined &&
            !isEmpty(one) &&
            said.textNumber === saved.textNumber &&
            [home, undefined].includes(homeIn(said))
          );
        };
        transcriptUndoStack.rewrite((snapshot) =>
          isOfIt(snapshot) ? { ...snapshot, openedVersion: opened } : snapshot,
        );
        return isOfIt(state) ? { openedVersion: opened } : state;
      }
      // The version can have been read while the text was being saved. After
      // an undo, the text can also be back before it was in the library.
      const now =
        state.textNumber === saved.textNumber && state.openedVersion?.id === id
          ? state.openedVersion
          : saved.openedVersion;
      const was = now?.id === id ? now : null;
      // The editor itself took the recording from `was` to this version: it
      // saved it, or read the version of one it did not know. The text that
      // undo and redo bring back from `was` is based on this version now.
      // A version that sync wrote and the editor opened is not: a save of
      // text from before it still keeps it as a conflict copy.
      // Neither is one that was opened while the save was on its way.
      const isBasedOnIt = ({
        transcriptSegments,
        openedVersion,
        openedAs = 0,
      }: TranscriptUndoSnapshot) =>
        openedAs <= (saved.newest ?? openedAs) &&
        (was
          ? sameVersion(openedVersion, was)
          : openedVersion?.id !== id &&
            !openedVersion?.own &&
            singleCaptureId(transcriptSegments) === id);
      // A text of its own stays one: it has no other place to go. The same
      // entry opened from the library is none, or what is recorded into it
      // would be saved over it.
      const moved = ({ openedVersion }: SavedFrom) =>
        openedVersion?.own ? { id, hlc, own: true as const } : { id, hlc };
      // A translation that is this entry was changed as a text of its own.
      const movedIn = ({ translated, openedAs = 0 }: TranscriptUndoSnapshot) =>
        was &&
        translated?.savedAs === id &&
        openedAs <= (saved.newest ?? openedAs) &&
        translated.savedVersion !== undefined &&
        sameVersion({ id, hlc: translated.savedVersion }, was)
          ? { ...translated, savedVersion: hlc }
          : (translated ?? null);
      transcriptUndoStack.rewrite((snapshot) => ({
        ...snapshot,
        ...(isBasedOnIt(snapshot) ? { openedVersion: moved(snapshot) } : {}),
        translated: movedIn(snapshot),
      }));
      if (!from) return { openedVersion: opened };
      return {
        ...(isBasedOnIt(state) ? { openedVersion: moved(state) } : {}),
        translated: movedIn(state),
      };
    });
  },
  openCapture: (capture) =>
    set((state) => {
      const next = syncSegments(segmentsFromCapture(capture), []);
      return {
        ...withUndoSnapshot(
          state,
          next,
          capture.hlc === undefined
            ? null
            : { id: capture.id, hlc: capture.hlc },
        ),
        transcriptNumber: state.transcriptNumber + 1,
        activeSessionId: null,
        added: undefined,
      };
    }),
  addToast: (message) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({ toasts: [...state.toasts, { id, message }] }));
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, 6000);
  },
}));
