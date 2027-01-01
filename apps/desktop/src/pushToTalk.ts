import { askByVoice } from "./assistantBridge";
import {
  isMacPlatform,
  isModifiersOnly,
  isTauriRuntime,
  registerShortcut,
  type RegisteredShortcut,
  type ShortcutPress,
} from "./desktopNative";
import { toggleCall } from "./callStore";
import { displayAccelerator, type DictationSource } from "./dictationBubble";
import { useDictationSettings } from "./dictationSettings";
import { createHoldOrTap } from "./holdOrTap";
import { getT } from "./i18n";
import { bringBackLast, repeatLast, retryLast } from "./lastDictation";
import { chooseNextLanguage } from "./nextLanguage";
import { toggleNotes } from "./notesWindowBridge";
import { practiceField } from "./practice";
import { rewriteSelection } from "./selectionRewrite";
import { shortcutIsFine, shortcutIsTaken } from "./shortcutTrouble";
import {
  combinationsOf,
  matchesShortcutEvent,
  matchesShortcutKeyUp,
  shortcutKeyNames,
  type ShortcutConfig,
} from "./shortcuts";
import { takeBackNext, useDesktopStore } from "./store/appStore";

/** The push-to-talk key went down. */
export function startPushToTalk(source: DictationSource): void {
  const store = useDesktopStore.getState();
  useDesktopStore.setState({ goesOnWithoutKey: false });
  if (store.recordingState === "uploading" || store.queuedCapture) {
    // The last phrase is still being transcribed, or pasted: this one starts
    // right after it. The microphone listens already.
    store.queueCapture(source, { byHold: true });
    return;
  }
  if (
    store.recordingState === "completed" ||
    store.recordingState === "error"
  ) {
    store.resetVoiceCapture();
  }
  void store.startVoiceCapture(source, true);
}

/** Whether the dictation the push-to-talk key started still runs, or waits. */
function pushToTalkRuns(): boolean {
  const { startedByHold, queuedCapture, recordingState } =
    useDesktopStore.getState();
  return (
    startedByHold &&
    (queuedCapture !== undefined ||
      recordingState === "recording" ||
      recordingState === "requesting-permission")
  );
}

/** The push-to-talk key was let go. A dictation it did not start goes on. */
export function stopPushToTalk(): void {
  if (!pushToTalkRuns()) return;
  const { queuedCapture, finishQueuedCapture, stopVoiceCapture } =
    useDesktopStore.getState();
  if (queuedCapture) finishQueuedCapture();
  else stopVoiceCapture();
}

/** The dictation goes on, or waits, without the key. */
function keepPushToTalk(): void {
  const { queuedCapture, queueCapture } = useDesktopStore.getState();
  if (queuedCapture)
    queueCapture(queuedCapture, { byHold: true, expires: true, goesOn: true });
  useDesktopStore.setState({ goesOnWithoutKey: true });
}

/** The key was not meant to dictate: nothing of it is kept. */
function discardPushToTalk(heldMs: number): void {
  const { dictationSource, queuedCapture, queueCapture, cancelVoiceCapture } =
    useDesktopStore.getState();
  // Waiting for the last dictation or question, which goes on.
  if (queuedCapture) queueCapture(undefined);
  else if (takeBackNext()) return;
  // A recording of the Studio is never thrown away once it is under way.
  else if (dictationSource === "app" && heldMs >= 1000) stopPushToTalk();
  else cancelVoiceCapture({ undo: false });
}

/**
 * Hotkey captures paste into the focused app, unless Sonolect itself has
 * focus. A field to practise in is like another app.
 */
export function hotkeySource(): "app" | "hotkey" {
  return document.hasFocus() && !practiceField() ? "app" : "hotkey";
}

/** The combinations the user was told about: once each, not at every try. */
const reported = new Set<string>();

function reportShortcut({ state }: RegisteredShortcut, accelerator: string) {
  const { setShortcutState, addToast } = useDesktopStore.getState();
  setShortcutState(accelerator, state);
  const inFront = document.hasFocus();
  if (state === "taken") shortcutIsTaken(accelerator, inFront);
  else shortcutIsFine(accelerator, state === "works");
  if (state === "works") reported.delete(accelerator);
  else if (!reported.has(accelerator)) {
    reported.add(accelerator);
    // Nobody would see the toast: the bubble and the tray say it.
    if (state === "taken" && !inFront) return;
    const t = getT();
    addToast(
      t(state === "taken" ? "toast.shortcutTaken" : "toast.shortcutFails", {
        keys: displayAccelerator(
          accelerator,
          isMacPlatform(),
          shortcutKeyNames(t),
        ),
      }),
    );
  }
}

/**
 * Takes the shortcuts that start and end a dictation or rewrite a selection,
 * each by itself: one that another app has does not cost the others. Returns
 * what lets them go.
 */
export function bindDictationShortcuts(config: ShortcutConfig): () => void {
  const hold = createHoldOrTap({
    start: () => startPushToTalk(hotkeySource()),
    running: pushToTalkRuns,
    keep: keepPushToTalk,
    stop: stopPushToTalk,
    discard: discardPushToTalk,
    tapToLock: () => useDictationSettings.getState().tapToLock,
    holdMs: () => useDictationSettings.getState().holdMs,
    now: () => performance.now(),
    later: (job, ms) => {
      const timer = setTimeout(job, ms);
      return () => clearTimeout(timer);
    },
  });
  /** Modifiers alone may turn into another shortcut until they are let go. */
  const pressed = (accelerator: string, { state }: ShortcutPress) =>
    state === (isModifiersOnly(accelerator) ? "up" : "down");
  const toggle = (accelerator: string, press: ShortcutPress) => {
    if (!pressed(accelerator, press)) return;
    hold.interrupt();
    useDesktopStore.getState().toggleRecording(hotkeySource());
  };
  const wanted = [
    ...combinationsOf(config, "toggle").map((accelerator) => ({
      accelerator,
      onPress: (press: ShortcutPress) => toggle(accelerator, press),
    })),
    ...combinationsOf(config, "pushToTalk").map((accelerator) => ({
      accelerator,
      onPress: (press: ShortcutPress) => hold.press(accelerator, press),
    })),
    ...(isTauriRuntime()
      ? [
          { accelerator: config.pasteLast, run: () => repeatLast("paste") },
          { accelerator: config.copyLast, run: () => repeatLast("copy") },
          { accelerator: config.retryFailed, run: retryLast },
          { accelerator: config.undoCancel, run: bringBackLast },
          { accelerator: config.recordCall, run: toggleCall },
          { accelerator: config.nextLanguage, run: chooseNextLanguage },
          {
            accelerator: config.assistant,
            run: () => {
              hold.interrupt();
              return askByVoice();
            },
          },
          { accelerator: config.notesWindow, run: toggleNotes },
        ]
      : []
    ).flatMap(({ accelerator, run }) =>
      accelerator
        ? [
            {
              accelerator,
              onPress: (press: ShortcutPress) => {
                if (pressed(accelerator, press)) void run();
              },
            },
          ]
        : [],
    ),
    // The preview in a browser sees no other app.
    ...(isTauriRuntime() ? Object.entries(config.transforms ?? {}) : []).map(
      ([id, accelerator]) => ({
        accelerator,
        onPress: (press: ShortcutPress) => {
          if (pressed(accelerator, press)) void rewriteSelection(id);
        },
      }),
    ),
  ];
  return isTauriRuntime() ? bindNative(wanted) : bindPreview(wanted);
}

/** How often a shortcut that another app has is tried again. */
const TRY_AGAIN_MS = 30_000;

type WantedShortcut = {
  accelerator: string;
  onPress: (press: ShortcutPress) => void;
};

function bindNative(wanted: readonly WantedShortcut[]): () => void {
  const taken = new Map<string, RegisteredShortcut>();
  let released = false;
  let busy = false;
  let later: ReturnType<typeof setTimeout> | undefined;
  const take = async () => {
    if (busy) return;
    busy = true;
    clearTimeout(later);
    let missing = false;
    for (const { accelerator, onPress } of wanted) {
      if (released) break;
      if (taken.has(accelerator)) continue;
      const shortcut = await registerShortcut(accelerator, onPress);
      if (released) {
        void shortcut.unregister();
        break;
      }
      if (shortcut.state === "works") taken.set(accelerator, shortcut);
      missing ||= shortcut.state === "taken";
      reportShortcut(shortcut, accelerator);
    }
    busy = false;
    // Nobody may open the window for days.
    if (missing && !released) later = setTimeout(again, TRY_AGAIN_MS);
  };
  // The app that had a shortcut may have been closed since.
  const again = () => void take();
  window.addEventListener("focus", again);
  void take();
  return () => {
    released = true;
    clearTimeout(later);
    window.removeEventListener("focus", again);
    for (const { accelerator } of wanted) shortcutIsFine(accelerator, false);
    taken.forEach((shortcut) => void shortcut.unregister());
  };
}

/** The browser preview has the keys of its own page only. */
function bindPreview(wanted: readonly WantedShortcut[]): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    for (const { accelerator, onPress } of wanted) {
      if (!matchesShortcutEvent(event, accelerator)) continue;
      event.preventDefault();
      if (!event.repeat) onPress({ state: "down", atMs: event.timeStamp });
    }
  };
  const onKeyUp = (event: KeyboardEvent) => {
    for (const { accelerator, onPress } of wanted)
      if (matchesShortcutKeyUp(event, accelerator))
        onPress({ state: "up", atMs: event.timeStamp });
  };
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  return () => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
  };
}
