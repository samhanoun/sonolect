/**
 * What the user is told about a dictation, or a recording of the Studio: one
 * thing at a time, with the one step that helps. The bubble and the recording
 * bar of the window show the same.
 */
import { create } from "zustand";
import type { WatchdogReport } from "./captureWatchdog";
import { getT, type LocaleKeys, type Translator } from "./i18n";
import { localizeNativeMessage } from "./nativeMessages";
import { nativeProviderCall } from "./providerSettings";
import { askForSetting } from "./settingsPage";
import type { RecordingState } from "./store/appStore";

const TEXTS = {
  noModel: "notice.noModel",
  noOnlineModel: "notice.noOnlineModel",
  otherLanguage: "notice.otherLanguage",
  micBlocked: "notice.micBlocked",
  micMissing: "notice.micMissing",
  micBusy: "notice.micBusy",
  micAsks: "notice.micAsks",
  micOther: "notice.micOther",
  muted: "notice.muted",
  silent: "notice.silent",
  unplugged: "notice.unplugged",
  slept: "notice.slept",
  sleptRecording: "notice.sleptRecording",
  endsSoon: "notice.endsSoon",
  stoppedSilence: "notice.stoppedSilence",
  stoppedLength: "notice.stoppedLength",
  partMissing: "notice.partMissing",
  tookOver: "notice.tookOver",
  keyRefused: "notice.keyRefused",
  questionFirst: "notice.questionFirst",
} satisfies Record<string, LocaleKeys>;

export type NoticeCode = keyof typeof TEXTS;

const ACTIONS = {
  getModel: "notice.action.getModel",
  chooseOnlineModel: "notice.action.chooseOnlineModel",
  chooseLocalModel: "notice.action.chooseOnlineModel",
  openMicSettings: "notice.action.openMicSettings",
  chooseMicrophone: "notice.action.chooseMicrophone",
  goOn: "notice.action.goOn",
  openLibrary: "notice.action.openLibrary",
  checkKey: "notice.action.checkKey",
} satisfies Record<string, LocaleKeys>;

export type NoticeAction = keyof typeof ACTIONS;

const ACTION_OF: Partial<Record<NoticeCode, NoticeAction>> = {
  noModel: "getModel",
  noOnlineModel: "chooseOnlineModel",
  otherLanguage: "chooseLocalModel",
  micBlocked: "openMicSettings",
  micMissing: "chooseMicrophone",
  micBusy: "chooseMicrophone",
  muted: "chooseMicrophone",
  silent: "chooseMicrophone",
  endsSoon: "goOn",
  partMissing: "openLibrary",
  keyRefused: "checkKey",
};

/**
 * Whether the dictation goes on, is over with its text, or did not work. The
 * first kind goes away with the dictation.
 */
const TONES: Record<NoticeCode, "during" | "after" | "problem"> = {
  noModel: "problem",
  noOnlineModel: "problem",
  otherLanguage: "problem",
  micBlocked: "problem",
  micMissing: "problem",
  micBusy: "problem",
  micAsks: "during",
  micOther: "during",
  muted: "during",
  silent: "during",
  endsSoon: "during",
  unplugged: "after",
  slept: "after",
  sleptRecording: "after",
  stoppedSilence: "after",
  stoppedLength: "after",
  partMissing: "after",
  tookOver: "after",
  keyRefused: "problem",
  questionFirst: "during",
};

export type DictationNotice = {
  code: NoticeCode;
  tone: "during" | "after" | "problem";
  action?: NoticeAction;
  /** What the text names: a microphone, a number of minutes. */
  values?: Record<string, string | number>;
};

export const useDictationNotice = create<{
  notice: DictationNotice | undefined;
}>(() => ({ notice: undefined }));

/** The notice with its step, not shown yet. */
export function noticeOf(
  code: NoticeCode,
  values?: DictationNotice["values"],
): DictationNotice {
  const action = ACTION_OF[code];
  return {
    code,
    tone: TONES[code],
    ...(action ? { action } : {}),
    ...(values ? { values } : {}),
  };
}

export function showNotice(
  code: NoticeCode,
  values?: DictationNotice["values"],
): DictationNotice {
  const notice = noticeOf(code, values);
  useDictationNotice.setState({ notice });
  return notice;
}

/** Without a code, whatever is shown goes. */
export function clearNotice(...codes: NoticeCode[]): void {
  const { notice } = useDictationNotice.getState();
  if (notice && (!codes.length || codes.includes(notice.code)))
    useDictationNotice.setState({ notice: undefined });
}

export const noticeText = (
  { code, values }: DictationNotice,
  t: Translator = getT(),
): string => t(TEXTS[code], values);

export const noticeActionLabel = (
  { action }: DictationNotice,
  t: Translator = getT(),
): string | undefined => (action ? t(ACTIONS[action]) : undefined);

const NOTICE_OF: Record<WatchdogReport, NoticeCode | undefined> = {
  muted: "muted",
  silent: "silent",
  heard: undefined,
  endsSoon: "endsSoon",
  stopSilence: "stoppedSilence",
  stopLength: "stoppedLength",
  stopPause: undefined,
  stopNothing: undefined,
  gone: "unplugged",
  slept: "slept",
};

/** The dictation cannot go on, or should not. */
const ENDS: ReadonlySet<WatchdogReport> = new Set([
  "stopSilence",
  "stopLength",
  "stopPause",
  "stopNothing",
  "gone",
  "slept",
]);

/**
 * Shows what the watchdog noticed. Returns whether the recording ends.
 * `dictation`: it goes into an app, and is no recording of the Studio.
 */
export function noticeFromWatchdog(
  report: WatchdogReport,
  dictation = true,
): boolean {
  const code =
    report === "slept" && !dictation ? "sleptRecording" : NOTICE_OF[report];
  if (code) showNotice(code);
  else clearNotice("muted", "silent");
  return ENDS.has(report);
}

/** Said by a toast already, which comes also when another page is open. */
const TOLD_APART: ReadonlySet<NoticeCode> = new Set([
  "micOther",
  "partMissing",
  "tookOver",
]);

/** What the recording bar says beside its state. A problem is its error. */
export function noticeInBar(
  notice: DictationNotice | undefined,
  state: RecordingState,
): DictationNotice | undefined {
  if (!notice || TOLD_APART.has(notice.code)) return undefined;
  const now =
    state === "recording"
      ? notice.tone === "during"
      : // Nothing was understood, and a silent microphone is why.
        state === "completed" && notice.tone !== "problem";
  return now ? notice : undefined;
}

/** Whether a recording failed because the speech service refused the key. */
export const isKeyRefusal = (message: string): boolean =>
  message.startsWith(
    localizeNativeMessage(
      "The provider rejected this API key or model permission.",
    ),
  );

export type NoticeSteps = {
  /** Shows a page of the window, and the window with it. */
  open: (page: "models" | "settings" | "library") => void;
  /** The dictation goes on past its limit. */
  goOn: () => void;
};

/** Does the step that the notice offers. */
export async function doNoticeAction(
  action: NoticeAction,
  steps: NoticeSteps,
  call: typeof nativeProviderCall = nativeProviderCall,
): Promise<void> {
  switch (action) {
    case "getModel":
    case "chooseOnlineModel":
    case "checkKey":
      steps.open("models");
      break;
    case "chooseLocalModel":
      askForSetting("model");
      steps.open("settings");
      break;
    case "chooseMicrophone":
      askForSetting("microphone");
      steps.open("settings");
      break;
    case "openLibrary":
      steps.open("library");
      break;
    case "goOn":
      steps.goOn();
      break;
    case "openMicSettings":
      // Where the system has no such page to open, the settings of the app
      // say what to look for.
      await call("open_microphone_settings").catch(() => {
        askForSetting("microphone");
        steps.open("settings");
      });
  }
  clearNotice();
}
