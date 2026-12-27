/**
 * Main-window side of the tray icon. Describes what the icon, its tooltip and
 * its menu say, and does what is chosen there or asked for from outside, as
 * with `sonolect_desktop.exe --toggle`.
 */
import { askByVoice } from "./assistantBridge";
import {
  hideBubbleForAnHour,
  showBubbleAgain,
  useBubblePlace,
} from "./bubblePlace";
import { unsay, wentToTray } from "./bubbleMessages";
import { callIsBusy, toggleCall, useCall } from "./callStore";
import { CLEANUP_LEVELS, type CleanupLevel } from "./cleanup";
import { isTauriRuntime } from "./desktopNative";
import {
  bubbleDetailFor,
  bubblePhaseFor,
  canCancel,
  isDictation,
  type DictationSource,
} from "./dictationBubble";
import {
  changeDictationSettings,
  useDictationSettings,
} from "./dictationSettings";
import { dictationEnd } from "./dictationSounds";
import { useFileQueue } from "./fileQueue";
import { getT, useI18nStore, type Translator } from "./i18n";
import { rememberLast, type LastDictation } from "./lastDictation";
import { listMicrophones, microphoneName, type Microphone } from "./microphone";
import { nativeProviderCall } from "./providerSettings";
import { pasteKeys } from "./shortcuts";
import { askForSetting } from "./settingsPage";
import {
  shortcutTrouble,
  shortcutTroubleSeen,
  useShortcutTrouble,
} from "./shortcutTrouble";
import {
  COMMON_LANGUAGES,
  STT_LANGUAGES,
  type STTLanguage,
} from "./sttLanguages";
import { useDesktopStore } from "./store/appStore";
import { mayRestartNow, restartForUpdate, useUpdates } from "./updates";

export { rememberLast, type LastDictation };

const TRAY_ACTION_EVENT = "sonolect://tray/action";
/** How long the icon shows that a dictation went wrong. */
const PROBLEM_MS = 30_000;

export type TrayState = "idle" | "listening" | "working" | "problem";

export type TrayItem =
  | { kind: "line" }
  | { kind: "action"; id: string; label: string; enabled: boolean }
  | { kind: "choice"; id: string; label: string; checked: boolean }
  | { kind: "menu"; id: string; label: string; items: TrayItem[] };

export type TrayView = {
  state: TrayState;
  tooltip: string;
  items: TrayItem[];
  /** The tooltip should the window crash for good. */
  stopped: string;
};

/** Everything the tray says something about. */
export type TrayFacts = {
  state: TrayState;
  /** Whether it is a dictation, and not a recording made in the Studio. */
  dictation: boolean;
  /** What went wrong, for the state "problem". */
  problem?: string | undefined;
  cancellable: boolean;
  /** One was just cancelled, and can still be brought back. */
  undoable?: boolean;
  /** One that failed waits in the library, and can be tried again. */
  failed?: boolean;
  /** Whether there is a dictation to paste or copy again. */
  hasLast: boolean;
  microphones: Microphone[];
  /** Empty: the one Windows uses. */
  micDeviceId: string;
  languages: readonly STTLanguage[];
  language: string;
  cleanupLevel: CleanupLevel;
  /** Whether the bubble was put away for an hour. */
  bubbleHidden: boolean;
  /** Whether a call is recorded, or on its way from or to that. */
  call?: "recording" | "busy" | undefined;
  /** Keys that another app has. `mark`: the user has not looked at it yet. */
  shortcut?: { keys: string; mark: boolean } | undefined;
  /** The version that waits to be installed, and whether it may be now. */
  update?: { version: string; free: boolean } | undefined;
};

function tooltipFor(
  { state, dictation, problem, call, shortcut }: TrayFacts,
  t: Translator,
) {
  if (state === "idle" && call === "recording") return t("studio.tray.inCall");
  if (state === "idle" && shortcut)
    return t("studio.tray.shortcutTaken", { keys: shortcut.keys });
  switch (state) {
    case "listening":
      return t(dictation ? "studio.tray.listening" : "studio.tray.recording");
    case "working":
      return t("studio.tray.working");
    case "problem":
      return t("studio.tray.problem", {
        detail: problem ?? t("bubble.error.generic"),
      });
    default:
      return "Sonolect";
  }
}

function toggleLabel({ state, dictation }: TrayFacts, t: Translator) {
  if (state !== "listening") return t("studio.tray.start");
  return t(dictation ? "studio.tray.stop" : "studio.tray.stopRecording");
}

const action = (id: string, label: string, enabled = true): TrayItem => ({
  kind: "action",
  id,
  label,
  enabled,
});
const line: TrayItem = { kind: "line" };

/** The icon: a call that is recorded looks like a dictation. */
const iconFor = ({ state, call, shortcut }: TrayFacts): TrayState => {
  if (state !== "idle") return state;
  if (call) return call === "recording" ? "listening" : "working";
  return shortcut?.mark ? "problem" : "idle";
};

/** What the menus of the tray and of the bubble have in common. */
function sharedItems(facts: TrayFacts, t: Translator) {
  const microphone = (deviceId: string, label: string): TrayItem => ({
    kind: "choice",
    id: `microphone:${deviceId}`,
    label,
    checked: facts.micDeviceId === deviceId,
  });
  return {
    last: [
      action("paste-last", t("studio.tray.pasteLast"), facts.hasLast),
      action("copy-last", t("studio.tray.copyLast"), facts.hasLast),
    ],
    microphones: {
      kind: "menu",
      id: "microphones",
      label: t("studio.tray.microphone"),
      items: [
        microphone("", t("studio.mic.systemDefault")),
        ...facts.microphones.map((found, index) =>
          microphone(
            found.deviceId,
            microphoneName(found, index, (position) =>
              t("studio.mic.numbered", { position }),
            ),
          ),
        ),
      ],
    },
    languages: {
      kind: "menu",
      id: "languages",
      label: t("studio.tray.language"),
      items: facts.languages.map(({ code, nativeName }) => ({
        kind: "choice",
        id: `language:${code}`,
        label: code === "auto" ? t("studio.settings.languageAuto") : nativeName,
        checked: facts.language === code,
      })),
    },
    call: action(
      "call",
      t(
        facts.call === "recording"
          ? "studio.tray.stopCall"
          : "studio.tray.recordCall",
      ),
      facts.call !== "busy",
    ),
    open: action("open", t("studio.tray.open")),
    settings: action("settings", t("studio.tray.settings")),
  } satisfies Record<string, TrayItem | TrayItem[]>;
}

/** What a right click on the bubble offers. */
export function bubbleItems(facts: TrayFacts, t: Translator): TrayItem[] {
  const shared = sharedItems(facts, t);
  return [
    ...shared.last,
    shared.call,
    line,
    shared.languages,
    shared.microphones,
    {
      kind: "menu",
      id: "cleanup",
      label: t("studio.tray.cleanup"),
      items: CLEANUP_LEVELS.map((level) => ({
        kind: "choice",
        id: `cleanup:${level}`,
        label: t(`studio.cleanup.${level}`),
        checked: facts.cleanupLevel === level,
      })),
    },
    line,
    action("hide-bubble", t("studio.tray.hideBubble")),
    shared.settings,
    shared.open,
  ];
}

/** What the tray is to show. "open" and "quit" are done by the native side. */
export function trayView(facts: TrayFacts, t: Translator): TrayView {
  const shared = sharedItems(facts, t);
  return {
    state: iconFor(facts),
    tooltip: tooltipFor(facts, t),
    stopped: t("studio.tray.stopped"),
    items: [
      ...(facts.shortcut
        ? [
            action(
              "shortcut",
              t("studio.tray.changeShortcut", { keys: facts.shortcut.keys }),
            ),
            line,
          ]
        : []),
      action("toggle", toggleLabel(facts, t)),
      facts.undoable
        ? action("undo-cancel", t("studio.tray.undoCancel"))
        : action("cancel", t("studio.tray.cancel"), facts.cancellable),
      ...(facts.failed
        ? [
            action(
              "retry-failed",
              t("studio.tray.retryFailed"),
              facts.state !== "listening" && facts.state !== "working",
            ),
          ]
        : []),
      shared.call,
      action("ask", t("studio.tray.ask")),
      line,
      ...shared.last,
      line,
      shared.microphones,
      shared.languages,
      line,
      ...(facts.bubbleHidden
        ? [action("show-bubble", t("studio.settings.bubbleShow"))]
        : []),
      ...(facts.update
        ? [
            action(
              "update",
              t("studio.tray.update", { version: facts.update.version }),
              facts.update.free,
            ),
          ]
        : []),
      shared.open,
      shared.settings,
      action("quit", t("studio.tray.quit")),
    ],
  };
}

function sourceNow(): DictationSource {
  return typeof document !== "undefined" && document.hasFocus()
    ? "app"
    : "hotkey";
}

const store = () => useDesktopStore.getState();

/** Unlike "toggle", each of these does nothing when it is already so. */
function startDictation() {
  const { recordingState, queuedCapture, queuedAsks } = store();
  // It is told that the question comes first.
  if (queuedCapture && queuedAsks)
    return store().queueCapture(sourceNow(), { expires: true });
  if (recordingState === "recording" || queuedCapture) return;
  // One that is only starting is kept, also when it was to be stopped again.
  if (recordingState === "requesting-permission")
    void store().startVoiceCapture(sourceNow());
  else store().toggleRecording(sourceNow());
}

function stopDictation() {
  const { recordingState, queuedCapture } = store();
  if (queuedCapture) store().queueCapture(undefined);
  if (
    recordingState === "recording" ||
    recordingState === "requesting-permission"
  )
    store().stopVoiceCapture();
}

function phaseNow() {
  const { recordingState, dictationOutcome, dictationSource } = store();
  return bubblePhaseFor(recordingState, dictationOutcome, dictationSource);
}

/** Whether there is a dictation that can still be thrown away. */
export function cancellable() {
  return canCancel(phaseNow(), isDictation(store().dictationSource));
}

function stateNow(): TrayState {
  if (dictationEnd(store()) === "problem") return "problem";
  switch (phaseNow()) {
    case "listening":
      return "listening";
    case "transcribing":
      return "working";
    default:
      return "idle";
  }
}

/** A menu with a hundred languages would be of no use. */
const isCommon = (code: string) =>
  COMMON_LANGUAGES.some((common) => common.code === code);

let itemsNow: (() => TrayItem[]) | undefined;

/** The menu of the bubble as things are now, while the tray bridge runs. */
export const bubbleMenu = (): TrayItem[] => itemsNow?.() ?? [];

/**
 * Keeps the tray in sync, from the main window. `last` can be given by
 * whoever keeps the dictations; `languages` are those there are.
 * Returns what stops it.
 */
export function startTrayBridge({
  last: given,
  languages = STT_LANGUAGES,
}: {
  last?: LastDictation;
  languages?: readonly STTLanguage[];
} = {}): () => void {
  if (!isTauriRuntime()) return () => undefined;
  let disposed = false;
  const cleanups: Array<() => void> = [];

  void (async () => {
    const [{ listen }, { invoke }] = await Promise.all([
      import("@tauri-apps/api/event"),
      import("@tauri-apps/api/core"),
    ]);
    if (disposed) return;

    let last = given;
    if (!last) {
      const remembered = rememberLast(() => push());
      cleanups.push(remembered.stop);
      last = remembered;
    }
    const lastDictation = last;
    let microphones: Microphone[] = [];
    let sent = "";
    let fade: ReturnType<typeof setTimeout> | undefined;
    let faded = false;
    /** A paste from the tray that did not work: no dictation says so. */
    let notice: string | undefined;

    const problemDetail = (t: Translator) => {
      const { dictationOutcome, voiceError } = store();
      return (
        notice ??
        bubbleDetailFor(
          phaseNow(),
          dictationOutcome,
          voiceError,
          t,
          pasteKeys(t),
        ) ??
        undefined
      );
    };

    const factsNow = (t: Translator): TrayFacts => {
      let state = stateNow();
      if (state === "idle" && notice) state = "problem";
      if (state === "problem" && faded) state = "idle";
      const { dictationSource, micDeviceId, sttLanguage } = store();
      // Those the user speaks, when they are known: one click instead of a search.
      const { languages: mine, cleanupLevel } = useDictationSettings.getState();
      const { ready: waiting } = useUpdates.getState();
      const { phase: call } = useCall.getState();
      return {
        state,
        dictation: isDictation(dictationSource),
        problem: state === "problem" ? problemDetail(t) : undefined,
        cancellable: cancellable(),
        undoable: store().cancelled !== undefined,
        failed: store().failed !== undefined,
        hasLast: Boolean(lastDictation.text()),
        microphones,
        micDeviceId,
        languages: languages.filter(
          ({ code }) =>
            code === "auto" ||
            code === sttLanguage ||
            (mine.length ? mine.includes(code) : isCommon(code)),
        ),
        language: sttLanguage,
        cleanupLevel,
        bubbleHidden: useBubblePlace.getState().hiddenUntil !== undefined,
        call: call === "recording" ? call : callIsBusy() ? "busy" : undefined,
        shortcut: shortcutTrouble(t),
        update: waiting && {
          version: waiting.version,
          free: mayRestartNow(),
        },
      };
    };

    const push = () => {
      if (disposed) return;
      const t = getT();
      const view = trayView(factsNow(t), t);
      const now = JSON.stringify(view);
      if (now === sent) return;
      sent = now;
      void invoke("tray_update", { view }).catch(() => {
        sent = "";
      });
    };

    /** Something happened: a problem is shown from now on, for a while. */
    const news = (what?: string) => {
      notice = what;
      faded = false;
      clearTimeout(fade);
      if (notice || stateNow() === "problem")
        fade = setTimeout(() => {
          faded = true;
          push();
        }, PROBLEM_MS);
      push();
    };

    const pasteLast = async () => {
      if (!lastDictation.text()) return;
      const outcome = await lastDictation.paste();
      if (disposed) return;
      if (outcome.kind === "error") news(outcome.message);
      else if (outcome.kind === "copied")
        news(outcome.note ?? getT()("studio.tray.copied"));
    };

    const copyLast = async () => {
      if (!(await lastDictation.copy()) && !disposed)
        news(getT()("studio.tray.notCopied"));
    };

    const openSettings = () => {
      store().setActiveView("settings");
      void invoke("bubble_open_main").catch(() => undefined);
    };

    const run = (action: string) => {
      const [kind, ...rest] = action.split(":");
      const value = rest.join(":");
      switch (kind) {
        case "toggle":
          return store().toggleRecording(sourceNow());
        case "start":
          return startDictation();
        case "stop":
          return stopDictation();
        case "cancel":
          if (cancellable()) store().cancelVoiceCapture();
          return;
        case "undo-cancel":
          return store().undoCancel();
        case "retry-failed":
          return store().retryFailed();
        case "call":
          return toggleCall();
        case "ask":
          return void askByVoice();
        case "paste-last":
          return void pasteLast().catch(() => undefined);
        case "copy-last":
          return void copyLast().catch(() => undefined);
        case "microphone":
          if (!value || microphones.some(({ deviceId }) => deviceId === value))
            store().setMicDeviceId(value);
          return;
        case "language":
          if (languages.some(({ code }) => code === value))
            store().setSttLanguage(value);
          return;
        case "cleanup": {
          const level = CLEANUP_LEVELS.find((each) => each === value);
          if (!level) return;
          changeDictationSettings({ cleanupLevel: level });
          // The settings say that a text model is missing, and get one.
          if (level === "off" || useDictationSettings.getState().textModel)
            return;
          return openSettings();
        }
        case "hide-bubble":
          return hideBubbleForAnHour();
        case "show-bubble":
          return showBubbleAgain();
        case "settings":
          return openSettings();
        case "shortcut":
          shortcutTroubleSeen();
          askForSetting("shortcuts");
          return openSettings();
        // The window was closed, and went to the tray.
        case "in-tray":
          return wentToTray(globalThis.localStorage);
        case "update":
          return void restartForUpdate();
      }
    };

    let round = 0;
    const findMicrophones = async () => {
      const mine = ++round;
      const found = await listMicrophones().catch(() => []);
      if (disposed || mine !== round) return;
      microphones = found;
      push();
    };

    const stopListening = await listen<unknown>(
      TRAY_ACTION_EVENT,
      ({ payload }) => {
        if (typeof payload === "string") run(payload);
      },
    );
    if (disposed) {
      stopListening();
      return;
    }
    cleanups.push(stopListening, () => clearTimeout(fade));

    cleanups.push(
      useDesktopStore.subscribe((now, before) => {
        if (
          now.recordingState !== before.recordingState ||
          now.dictationOutcome !== before.dictationOutcome ||
          now.voiceError !== before.voiceError
        )
          news();
        else push();
        // The names are only told once the microphone was allowed.
        if (
          now.recordingState === "recording" &&
          before.recordingState !== "recording"
        )
          void findMicrophones();
      }),
      useI18nStore.subscribe(push),
      // Other languages may be offered now.
      useDictationSettings.subscribe(push),
      useBubblePlace.subscribe(push),
      useShortcutTrouble.subscribe(push),
      useUpdates.subscribe(push),
      useCall.subscribe((now, before) => {
        if (now.phase !== before.phase) push();
      }),
      // Files that are being transcribed keep an update waiting.
      useFileQueue.subscribe(push),
    );
    const items = () => {
      const t = getT();
      return bubbleItems(factsNow(t), t);
    };
    itemsNow = items;
    cleanups.push(() => {
      if (itemsNow === items) itemsNow = undefined;
    });
    // It is open again: where it went is old news.
    const opened = () => unsay("staysInTray");
    globalThis.window?.addEventListener?.("focus", opened);
    cleanups.push(() =>
      globalThis.window?.removeEventListener?.("focus", opened),
    );
    const devices = globalThis.navigator?.mediaDevices;
    if (devices?.addEventListener) {
      const changed = () => void findMicrophones();
      devices.addEventListener("devicechange", changed);
      cleanups.push(() => devices.removeEventListener("devicechange", changed));
    }
    // The first description also tells the native side that somebody listens.
    news();
    void findMicrophones();
  })().catch(() => undefined);

  return () => {
    disposed = true;
    cleanups.forEach((cleanup) => cleanup());
  };
}

/**
 * Keeps the bubble out of screen sharing, or shows it there again. The choice
 * is only kept when it was carried out.
 */
export async function hideBubbleFromSharing(on: boolean): Promise<void> {
  const set = (value: boolean) =>
    nativeProviderCall<null>("bubble_hide_from_sharing", { on: value });
  try {
    await set(on);
  } catch (error) {
    // The switch stays off, and so does the bubble's own note of it.
    if (on) await set(false).catch(() => undefined);
    throw error;
  }
  changeDictationSettings({ hideBubbleFromSharing: on });
}

/** At the start: the window does not remember the choice, the settings do. */
export async function restoreBubbleSharing(): Promise<void> {
  if (!isTauriRuntime()) return;
  if (!useDictationSettings.getState().hideBubbleFromSharing) return;
  try {
    await nativeProviderCall<null>("bubble_hide_from_sharing", { on: true });
  } catch (error) {
    // The choice stays: the bubble is not shown while others would see it.
    store().addToast(error instanceof Error ? error.message : String(error));
  }
}
