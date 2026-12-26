/**
 * The call that is being recorded, for its page, the bubble and the tray. It
 * is apart from dictation: one can be made while a call goes on.
 */
import { create } from "zustand";
import {
  SILENT_SIDE,
  isQuiet,
  silenceQuestion,
  stillOpen,
  withHeard,
  type CallMicProblem,
  type CallStateEvent,
  type OpenWords,
  type SideState,
} from "./calls";
import { startCallMicrophone, type CallMicrophone } from "./callMicrophone";
import { nativeCall, type CallNative } from "./callNative";
import type { SavedCapture } from "./captureStorage";
import { isTauriRuntime } from "./desktopNative";
import { speaksToSonolect } from "./dictationBusy";
import type { NoticeCode } from "./dictationNotices";
import {
  changeDictationSettings,
  useDictationSettings,
} from "./dictationSettings";
import { getT } from "./i18n";
import { dictationOptionsArrived } from "./liveCaptureNative";
import { localizeNativeMessage } from "./nativeMessages";
import { useNotesChanged } from "./notesChanged";
import { checkBeforehand } from "./preflight";
import { beforeDeletingAll } from "./privacyControls";
import {
  nativeProviderCall,
  setProviderMode,
  useProviderStore,
  usesSpeechService,
  type ProviderId,
} from "./providerSettings";
import { useReaderStore } from "./reader/readerStore";
import { isCallTrack, type TranscriptSegment } from "./segmentEditor";
import { useDesktopStore } from "./store/appStore";
import { findEventOfCall, forgetEvent } from "./callCalendar";
import { forgetVoices, voicesOfCall } from "./callVoices";

export type CallPhase =
  | "idle"
  /** Before the first one: the others may have to agree. */
  | "agreeing"
  | "starting"
  | "recording"
  /** Its last words are being written down. */
  | "finishing"
  | "done";

/** What the page says about a call besides its text. */
export type CallMessage =
  | { kind: "notice"; code: NoticeCode }
  /** The call was as long as it may be. */
  | { kind: "full" }
  /** A sentence of the native side, in the language of the page. */
  | { kind: "text"; text: string };

type CallData = {
  phase: CallPhase;
  captureId: string;
  /** Epoch ms at which the call would have begun without any pause. */
  startedAt: number;
  elapsedMs: number;
  /** After so many minutes the call ends. */
  longestMinutes: number;
  you: SideState;
  others: SideState;
  micProblem: CallMicProblem | undefined;
  /** The microphone that listens, as the system names it. */
  microphone: string;
  /** Why the sound of the computer is not recorded right now. */
  othersProblem: string | undefined;
  /** The online speech service both sides go to, if they do. */
  service: ProviderId | undefined;
  segments: TranscriptSegment[];
  open: OpenWords;
  /** What the user writes down meanwhile. */
  notes: string;
  /** Whether to ask if the call is over. */
  silence: "no" | "asking" | "goesOn";
  /** The app that began to use the microphone, while Sonolect asks. */
  noticed: string | undefined;
  message: CallMessage | undefined;
  /** Whether the wait for the last words can be ended by now. */
  canStopWaiting: boolean;
  /** More was said than was written down: the library can try again. */
  incomplete: boolean;
  /** Whether the library has the call, once it is over. */
  library: "awaited" | "listed" | "deleted";
};

const NOTHING: Omit<CallData, "phase" | "noticed" | "message"> = {
  captureId: "",
  startedAt: 0,
  elapsedMs: 0,
  longestMinutes: 0,
  you: SILENT_SIDE,
  others: SILENT_SIDE,
  micProblem: undefined,
  microphone: "",
  othersProblem: undefined,
  service: undefined,
  segments: [],
  open: {},
  notes: "",
  silence: "no",
  canStopWaiting: false,
  incomplete: false,
  library: "awaited",
};

export const useCall = create<CallData>(() => ({
  ...NOTHING,
  phase: "idle",
  noticed: undefined,
  message: undefined,
}));

const get = useCall.getState;
const set = useCall.setState;

/** From its first moment until its last words are written down. */
export const callIsBusy = (): boolean =>
  ["starting", "recording", "finishing"].includes(get().phase);

let native: CallNative = nativeCall;
let openMicrophone = startCallMicrophone;
let microphone: CallMicrophone | undefined;

/** For tests. */
export function replaceCallNative(
  fake: CallNative,
  fakeMicrophone: typeof startCallMicrophone,
): () => void {
  [native, openMicrophone] = [fake, fakeMicrophone];
  return () => {
    [native, openMicrophone] = [nativeCall, startCallMicrophone];
    microphone = undefined;
    set({ ...NOTHING, phase: "idle", noticed: undefined, message: undefined });
  };
}

const inWords = (error: unknown): CallMessage => ({
  kind: "text",
  text: localizeNativeMessage(
    error instanceof Error ? error.message : String(error),
    getT(),
  ),
});

/** Shows the page of the call, and the window with it. */
export function openCallPage(): void {
  useDesktopStore.getState().setActiveView("meeting");
  if (isTauriRuntime())
    void nativeProviderCall("bubble_open_main").catch(() => undefined);
}

function listenToMicrophone(captureId: string) {
  microphone = openMicrophone({
    send: (pcm) => native.append(captureId, pcm),
    onProblem: (micProblem) => {
      if (get().captureId === captureId) set({ micProblem });
    },
    onOpened: (label) => {
      if (get().captureId === captureId) set({ microphone: label });
    },
    isAside: () => speaksToSonolect(useDesktopStore.getState()),
    // The time limit, or a disk that is full: what is there is kept.
    onRefused: (message) => {
      if (get().captureId !== captureId || get().phase !== "recording") return;
      void stopCall(inWords(message));
    },
  });
}

/**
 * Starts to record a call. The first time it only shows the page, which says
 * that the others may have to agree, and is called again with `agreed`.
 */
export async function startCall(agreed = false): Promise<void> {
  if (callIsBusy() || !isTauriRuntime()) return;
  set({ noticed: undefined });
  const { callAgreementRead, longestCall } = useDictationSettings.getState();
  if (!callAgreementRead && !agreed) {
    set({ ...NOTHING, phase: "agreeing", message: undefined });
    // Also when it asks already: the page or the window may be hidden, and
    // the shortcut, the tray and the bubble show nothing themselves.
    openCallPage();
    return;
  }
  if (!callAgreementRead) changeDictationSettings({ callAgreementRead: true });
  await keepNotes();
  forgetVoices();
  forgetEvent();
  const { privacyLevel, whisperConfig, sttLanguage } =
    useDesktopStore.getState();
  const cloud = privacyLevel === "cloud";
  const online = usesSpeechService(cloud);
  const speech = useProviderStore.getState().preferences.stt;
  set({
    ...NOTHING,
    phase: "starting",
    longestMinutes: longestCall,
    service:
      online && speech.provider !== "local" ? speech.provider : undefined,
    message: undefined,
  });
  // What Sonolect reads aloud would be taken for the others.
  useReaderStore.getState().pause();
  try {
    const answer = await checkBeforehand(
      {
        online,
        speech,
        spoken: {
          language: sttLanguage,
          mine: useDictationSettings.getState().languages,
        },
      },
      whisperConfig.modelPath,
    );
    // Without the microphone, the others can still be recorded.
    if (!answer.ready && answer.problem !== "micBlocked") {
      set({
        phase: "idle",
        message: { kind: "notice", code: answer.problem },
      });
      openCallPage();
      return;
    }
    await setProviderMode(cloud);
    await dictationOptionsArrived();
    const t = getT();
    const captureId = await native.begin({
      language: sttLanguage,
      modelPath: whisperConfig.modelPath.trim() || undefined,
      ...(online ? { provider: speech.provider, model: speech.model } : {}),
      you: t("studio.call.you"),
      others: t("studio.call.others"),
      longestMinutes: longestCall,
    });
    // All data was deleted while it began.
    if (get().phase !== "starting") {
      await native.discard(captureId).catch(() => undefined);
      return;
    }
    const startedAt = Date.now();
    set({ phase: "recording", captureId, startedAt });
    listenToMicrophone(captureId);
    void findEventOfCall(captureId, startedAt);
    // Changed while it began.
    if (useDictationSettings.getState().longestCall !== longestCall)
      void followLongestCall();
  } catch (error) {
    if (get().phase !== "starting") return;
    set({ phase: "idle", message: inWords(error) });
    openCallPage();
  }
}

/** The user does not want to record after all. */
export function leaveAgreement(): void {
  if (get().phase === "agreeing") set({ phase: "idle" });
}

/** Changes the limit of the call that goes on to the one in the settings. */
async function followLongestCall(): Promise<void> {
  const { phase, captureId } = get();
  if (phase !== "recording") return;
  const { longestCall } = useDictationSettings.getState();
  const longestMinutes = await native
    .mayLast(captureId, longestCall)
    .catch(() => undefined);
  if (longestMinutes !== undefined && get().captureId === captureId)
    set({ longestMinutes });
}

/**
 * For so long the wait for the last words cannot be ended: the second click
 * of a double click on "Stop recording" would cut them off.
 */
export const WAIT_AT_LEAST_MS = 1_500;
let waiting: ReturnType<typeof setTimeout> | undefined;

/** Ends the call and waits for its last words. */
export async function stopCall(why?: CallMessage): Promise<void> {
  const { phase, captureId } = get();
  if (phase !== "recording") return;
  set({
    phase: "finishing",
    silence: "no",
    open: {},
    micProblem: undefined,
    othersProblem: undefined,
    message: why,
  });
  clearTimeout(waiting);
  waiting = setTimeout(() => set({ canStopWaiting: true }), WAIT_AT_LEAST_MS);
  const listening = microphone;
  microphone = undefined;
  await listening?.stop().catch(() => undefined);
  await keepNotes();
  // All data can be deleted while the last words are written down.
  const stillShown = () => get().captureId === captureId;
  try {
    const result = await native.finish(captureId);
    if (!stillShown()) return;
    const segments = withHeard([], result.segments ?? [], captureId);
    // Deleted meanwhile: there is nothing to show.
    if (!result.captureId) {
      forgetEvent();
      set({ ...NOTHING, phase: "idle" });
      return;
    }
    set((state) => ({
      phase: "done",
      segments,
      incomplete: Boolean(result.problem),
      message: result.problem ? inWords(result.problem) : state.message,
    }));
    void voicesOfCall(captureId);
  } catch (error) {
    // Its sound is on the disk: the library offers to try again.
    if (stillShown())
      set({ phase: "done", incomplete: true, message: inWords(error) });
  } finally {
    clearTimeout(waiting);
    useNotesChanged.getState().bump();
  }
}

/** The user does not want to wait: the library can write down the rest. */
export async function stopWaiting(): Promise<void> {
  const { phase, captureId, canStopWaiting } = get();
  if (phase === "finishing" && canStopWaiting)
    await native.stopWaiting(captureId).catch(() => undefined);
}

/** Nothing of a call stays here, and the microphone is let go of. */
async function forgetCall(): Promise<void> {
  const listening = microphone;
  microphone = undefined;
  clearTimeout(writing);
  clearTimeout(waiting);
  unwritten = undefined;
  forgetVoices();
  forgetEvent();
  set({ ...NOTHING, phase: "idle", noticed: undefined, message: undefined });
  await listening?.stop().catch(() => undefined);
}

// The native side ends the call by itself then.
beforeDeletingAll(() => void forgetCall());

/** Throws the call away, with everything it has. */
export async function discardCall(): Promise<void> {
  const { phase, captureId } = get();
  if (phase !== "recording") return;
  await forgetCall();
  try {
    await native.discard(captureId);
  } catch (error) {
    set({ message: inWords(error) });
  }
}

/** Starts or stops, for the shortcut and the tray. */
export function toggleCall(): void {
  if (get().phase === "recording") void stopCall();
  else void startCall();
}

/** The page begins anew. The call before is in the library. */
export function closeCall(): void {
  if (get().phase !== "done") return;
  void keepNotes();
  forgetVoices();
  forgetEvent();
  set({ ...NOTHING, phase: "idle", message: undefined });
}

/**
 * After a call, its page shows what the library has of it. There the text can
 * be edited or transcribed again, and the call deleted and brought back.
 */
export function followLibrary(captures: readonly SavedCapture[]): void {
  const { phase, captureId, library, segments, incomplete } = get();
  if (phase !== "done") return;
  const saved = captures.find(({ id }) => id === captureId);
  if (!saved) {
    // Before it was listed once, the library has not looked yet.
    if (library === "listed") set({ library: "deleted" });
    return;
  }
  const listed = withHeard([], saved.segments ?? [], captureId);
  const changed =
    listed.length > 0 && JSON.stringify(listed) !== JSON.stringify(segments);
  set({
    library: "listed",
    ...(changed ? { segments: listed } : {}),
    ...(incomplete && !saved.error
      ? { incomplete: false, message: undefined }
      : {}),
  });
}

/** The notes of a call were changed in the library. */
export function notesChangedInLibrary(captureId: string, notes: string): void {
  if (get().captureId !== captureId) return;
  // What the page held is older, whether it was saved or not.
  if (unwritten?.captureId === captureId) {
    clearTimeout(writing);
    unwritten = undefined;
  }
  set({ notes });
}

export const retryMicrophone = (): void => microphone?.retry();

/** It goes on, although nobody speaks. */
export const callGoesOn = (): void => set({ silence: "goesOn" });

export const dismissNoticed = (): void => set({ noticed: undefined });

// ── The notes of the user ─────────────────────────────────────────────

/** Notes are saved once the user pauses, and when the call ends. */
const WRITE_AFTER_MS = 700;
let writing: ReturnType<typeof setTimeout> | undefined;
let unwritten: { captureId: string; notes: string } | undefined;

export function writeCallNotes(notes: string): void {
  const { captureId } = get();
  set({ notes });
  if (!captureId) return;
  unwritten = { captureId, notes };
  clearTimeout(writing);
  writing = setTimeout(() => void keepNotes(), WRITE_AFTER_MS);
}

/** Saves what was not saved yet. */
export async function keepNotes(): Promise<void> {
  clearTimeout(writing);
  const last = unwritten;
  if (!last) return;
  unwritten = undefined;
  try {
    await native.notes(last.captureId, last.notes);
    // The library shows them as well.
    if (get().phase === "done") useNotesChanged.getState().bump();
  } catch (error) {
    if (get().captureId === last.captureId) set({ message: inWords(error) });
  }
}

// ── What the native side tells ────────────────────────────────────────

/** A clock that is off by less stays: the bubble need not be drawn again. */
const CLOCK_MAY_BE_OFF_MS = 1_000;

/** When the user last spoke to Sonolect, and not to the others. */
let asideAt = 0;

/**
 * The side of the user. It is silent while they speak to Sonolect, which says
 * neither that the call is over nor that the microphone is dead.
 */
function withoutAside(you: SideState): SideState {
  const now = Date.now();
  if (speaksToSonolect(useDesktopStore.getState())) asideAt = now;
  const since = now - asideAt;
  return {
    ...you,
    quietMs: Math.min(you.quietMs, since),
    deadMs: Math.min(you.deadMs, since),
  };
}

function hear(event: CallStateEvent) {
  const { phase, captureId, startedAt, silence } = get();
  if (phase !== "recording" || event.captureId !== captureId) return;
  const began = Date.now() - event.elapsedMs;
  const you = withoutAside(event.you);
  set({
    elapsedMs: event.elapsedMs,
    ...(Math.abs(began - startedAt) > CLOCK_MAY_BE_OFF_MS
      ? { startedAt: began }
      : {}),
    you,
    others: event.others,
    othersProblem: event.othersProblem,
    silence: silenceQuestion(silence, isQuiet({ you, others: event.others })),
  });
  if (event.full) void stopCall({ kind: "full" });
}

/** How long Sonolect asks whether to record a call that has begun. */
export const NOTICED_MS = 45_000;

/**
 * Runs in the main window for as long as the app does. Returns what stops it.
 */
export function startCalls(): () => void {
  if (!isTauriRuntime()) return () => undefined;
  let disposed = false;
  const cleanups: Array<() => void> = [];
  let asking: ReturnType<typeof setTimeout> | undefined;

  const watch = () =>
    void native
      .watchForCalls(useDictationSettings.getState().callReminder)
      .catch(() => undefined);

  void (async () => {
    const stop = await native.listen({
      onState: hear,
      onHeard: ({ captureId, segments: heard }) => {
        const { segments, open } = get();
        if (captureId !== get().captureId || get().phase === "done") return;
        const next = withHeard(segments, heard, captureId);
        set({ segments: next, open: stillOpen(open, next) });
      },
      onPreview: ({ captureId, startMs, text, track }) => {
        const { phase, segments, open } = get();
        if (captureId !== get().captureId || phase !== "recording") return;
        if (!isCallTrack(track)) return;
        set({
          open: stillOpen({ ...open, [track]: { startMs, text } }, segments),
        });
      },
      onNoticed: (noticed) => {
        if (callIsBusy() || !useDictationSettings.getState().callReminder)
          return;
        set({ noticed });
        clearTimeout(asking);
        asking = setTimeout(dismissNoticed, NOTICED_MS);
      },
    });
    if (disposed) return stop();
    cleanups.push(stop, () => clearTimeout(asking));
    watch();
    cleanups.push(
      useDictationSettings.subscribe((now, before) => {
        if (now.longestCall !== before.longestCall) void followLongestCall();
        if (now.callReminder === before.callReminder) return;
        watch();
        if (!now.callReminder) dismissNoticed();
      }),
    );
    // The page was loaded anew in the middle of a call, or of a dictation the
    // call would wait for.
    await native.leaveBehind().catch(() => undefined);
    const running = await native.inProgress().catch(() => null);
    if (!running || disposed || callIsBusy()) return;
    const { captureId, elapsedMs, segments, ownNotes, longestMinutes } =
      running;
    const startedAt = Date.now() - elapsedMs;
    set({
      ...NOTHING,
      phase: "recording",
      captureId,
      elapsedMs,
      startedAt,
      longestMinutes,
      service: (running.provider ?? undefined) as ProviderId | undefined,
      segments: withHeard([], segments, captureId),
      notes: ownNotes ?? "",
      message: undefined,
    });
    listenToMicrophone(captureId);
    void findEventOfCall(captureId, startedAt, {
      event: running.event ?? undefined,
    });
  })().catch(() => undefined);

  return () => {
    disposed = true;
    cleanups.forEach((cleanup) => cleanup());
  };
}
