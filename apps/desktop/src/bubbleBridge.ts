/**
 * Main-window side of the floating dictation bubble. Runs inside the main
 * window (which owns the microphone and the speech engine), keeps the bubble
 * window in sync and turns bubble button presses into store actions.
 */

import { useEffect } from "react";
import {
  BUBBLE_ACTION_EVENT,
  BUBBLE_LEVEL_EVENT,
  BUBBLE_READY_EVENT,
  BUBBLE_STATE_EVENT,
  BUBBLE_VISIBILITY_KEY,
  BUBBLE_WINDOW_LABEL,
  bubbleDetailFor,
  bubbleLiveDetail,
  bubblePhaseFor,
  bubbleSizeFor,
  canCancel,
  displayAccelerator,
  isBubbleAction,
  isBubbleEdge,
  isDictation,
  lingerMsFor,
  parseBubbleVisibility,
  phaseOfOutcome,
  previewDetail,
  shouldShowBubble,
  type BubbleEdge,
  type BubblePhase,
  type BubbleState,
  type BubbleVisibility,
} from "./dictationBubble";
import {
  DEFAULT_TOGGLE_SHORTCUT,
  isMacPlatform,
  isTauriRuntime,
  registerShortcut,
} from "./desktopNative";
import {
  doMessageAction,
  messageAction,
  messageNow,
  messageText,
  offerQuietVoice,
  unsay,
  useBubbleMessages,
  type BubbleMessage,
} from "./bubbleMessages";
import {
  findBubblePlace,
  showBubbleAgain,
  useBubblePlace,
} from "./bubblePlace";
import { combinationsOf, pasteKeys, shortcutKeyNames } from "./shortcuts";
import {
  doNoticeAction,
  noticeActionLabel,
  noticeText,
  useDictationNotice,
  type DictationNotice,
} from "./dictationNotices";
import {
  callGoesOn,
  dismissNoticed,
  startCall,
  stopCall,
  useCall,
} from "./callStore";
import { sideProblem } from "./calls";
import { useDictationSettings } from "./dictationSettings";
import { getLocale, getT, useI18nStore, type Translator } from "./i18n";
import { liveTextOf } from "./liveText";
import { languageTitle } from "./languageList";
import { cardIsPreparing, useModelNow } from "./modelNow";
import { useLanguageChange } from "./nextLanguage";
import {
  cancelSelectionRewrite,
  closeSelectionRewrite,
  useSelectionRewrite,
} from "./selectionRewrite";
import {
  keepDictating,
  subscribeMicLevel,
  useDesktopStore,
  type ViewId,
} from "./store/appStore";
import { bubbleMenu } from "./trayBridge";
import {
  forgetLearnedWords,
  rememberLearnedWords,
  startWordLearning,
  useLearnedWords,
} from "./wordLearning";

type VisibilityListener = (visibility: BubbleVisibility) => void;
const visibilityListeners = new Set<VisibilityListener>();

export function loadBubbleVisibility(): BubbleVisibility {
  try {
    return parseBubbleVisibility(localStorage.getItem(BUBBLE_VISIBILITY_KEY));
  } catch {
    return parseBubbleVisibility(null);
  }
}

export function saveBubbleVisibility(visibility: BubbleVisibility): void {
  try {
    localStorage.setItem(BUBBLE_VISIBILITY_KEY, visibility);
  } catch {
    // Storage unavailable: still apply for this session.
  }
  // Whoever chooses when to see it does not want it hidden any longer.
  showBubbleAgain();
  visibilityListeners.forEach((listener) => listener(visibility));
}

/** Tells when the user chooses otherwise. Returns what stops it. */
export function onBubbleVisibility(listener: VisibilityListener): () => void {
  visibilityListeners.add(listener);
  return () => visibilityListeners.delete(listener);
}

/** What the bubble shows of a call, while no dictation needs it. */
export function callPhaseNow(): BubblePhase | undefined {
  const { phase, noticed } = useCall.getState();
  if (phase === "recording") return "call";
  if (phase === "finishing") return "callEnding";
  return phase !== "starting" && noticed !== undefined
    ? "callNoticed"
    : undefined;
}

/** The side of the call that is not heard, by its name. */
function silentSide(): string | undefined {
  const { you, others, micProblem, othersProblem } = useCall.getState();
  const t = getT();
  if (micProblem || sideProblem("you", you)) return t("studio.call.you");
  return othersProblem || sideProblem("others", others)
    ? t("studio.call.others")
    : undefined;
}

/** What the bubble says about a call: a question, or who is not heard. */
export function callLine(phase: BubblePhase): {
  detail: string | null;
  action?: string;
} {
  const t = getT();
  const { silence, noticed } = useCall.getState();
  if (phase === "callNoticed")
    return {
      detail: noticed ? t("bubble.callNoticed", { app: noticed }) : null,
      action: t("bubble.callRecord"),
    };
  if (phase !== "call") return { detail: null };
  if (silence === "asking")
    return { detail: t("studio.call.quiet"), action: t("studio.call.goesOn") };
  const name = silentSide();
  return { detail: name ? t("bubble.callSideSilent", { name }) : null };
}

const CALL_PHASES: ReadonlySet<BubblePhase> = new Set([
  "call",
  "callEnding",
  "callNoticed",
]);

const FINISHED: ReadonlySet<BubblePhase> = new Set([
  "inserted",
  "copied",
  "error",
]);
const LEVEL_FRAME_MS = 45;

/**
 * Keeps the bubble window in sync with the store, from the main window.
 * Returns what stops it.
 */
export function startDictationBubbleBridge(): () => void {
  if (!isTauriRuntime()) return () => undefined;
  let disposed = false;
  const cleanups: Array<() => void> = [];

  void (async () => {
    const [{ emitTo, listen }, { invoke }] = await Promise.all([
      import("@tauri-apps/api/event"),
      import("@tauri-apps/api/core"),
    ]);
    if (disposed) return;

    let visibility = loadBubbleVisibility();
    // Each capture gets a generation; a finished state is shown until the
    // linger timer marks that generation as dismissed.
    let generation = 0;
    let dismissedGeneration = -1;
    let dismissedWords = useLearnedWords.getState().words;
    let startedAt: number | null = null;
    let transcribingSince: number | null = null;
    let lingerTimer: ReturnType<typeof setTimeout> | undefined;
    let lastShown: string | undefined;
    /** The message on the screen. One that had to give way is over. */
    let shownMessage: BubbleMessage | undefined;
    /** Where the bubble was put last, as the native side said. */
    let edge: BubbleEdge = "bottom";
    let cancelKeys = "";
    let releaseCancelKeys: Array<() => Promise<unknown>> = [];

    const setCancelShortcut = (shortcuts: string[]) => {
      const wanted = shortcuts.join(" ");
      if (wanted === cancelKeys) return;
      cancelKeys = wanted;
      releaseCancelKeys.forEach((release) => void release());
      releaseCancelKeys = shortcuts.map((shortcut) => {
        const registered = registerShortcut(shortcut, ({ state }) => {
          if (state === "down") cancelDictation();
        });
        // When another app has the key, the settings say so and the ✕ button
        // still cancels.
        void registered.then(({ state }) =>
          useDesktopStore.getState().setShortcutState(shortcut, state),
        );
        return () => registered.then(({ unregister }) => unregister());
      });
    };

    const computePhase = (): BubblePhase => {
      const st = useDesktopStore.getState();
      const phase = bubblePhaseFor(
        st.recordingState,
        st.dictationOutcome,
        st.dictationSource,
      );
      // Behind a dictation in progress, before one that is over.
      const { rewrite } = useSelectionRewrite.getState();
      const { chosen } = useLanguageChange.getState();
      if (rewrite && phase !== "listening" && phase !== "transcribing") {
        if (rewrite.state === "working") return "rewriting";
        if (chosen === undefined) return phaseOfOutcome(rewrite.outcome);
      }
      if (
        chosen !== undefined &&
        phase !== "listening" &&
        phase !== "transcribing"
      )
        return "language";
      if (phase === "idle" && st.cancelled) return "cancelled";
      const over = FINISHED.has(phase) && dismissedGeneration === generation;
      const { words } = useLearnedWords.getState();
      if (
        (over || phase === "idle" || phase === "inserted") &&
        words.length &&
        words !== dismissedWords
      )
        return "learned";
      if (!over && phase !== "idle") return phase;
      return callPhaseNow() ?? (messageNow() ? "message" : "idle");
    };

    /** What is wrong with the dictation the bubble is about, if anything. */
    const noticeNow = (phase: BubblePhase): DictationNotice | undefined => {
      const { notice } = useDictationNotice.getState();
      const { dictationSource, dictationOutcome, liveTranscript, liveOpen } =
        useDesktopStore.getState();
      if (!notice || !isDictation(dictationSource)) return undefined;
      if (useSelectionRewrite.getState().rewrite) return undefined;
      switch (phase) {
        case "listening":
          // Which microphone records matters less than what it hears.
          return notice.tone === "during" &&
            !(notice.code === "micOther" && (liveTranscript || liveOpen))
            ? notice
            : undefined;
        case "transcribing":
          return notice.code === "questionFirst" ? notice : undefined;
        case "inserted":
        case "copied":
          return notice.tone === "after" ? notice : undefined;
        case "error":
          // Nothing was heard, and this is why.
          return notice.tone === "problem" ||
            (dictationOutcome?.kind === "empty" && notice.code !== "micOther")
            ? notice
            : undefined;
        default:
          return undefined;
      }
    };

    // Cancel shortcut and the bubble's ✕. Checked again here: the shortcut is
    // taken and released asynchronously, and the bubble window only sends requests.
    const cancelDictation = () => {
      const st = useDesktopStore.getState();
      const phase = computePhase();
      if (phase === "rewriting") cancelSelectionRewrite();
      else if (canCancel(phase, isDictation(st.dictationSource))) {
        st.cancelVoiceCapture();
      }
    };

    const bubbleText = () => useDictationSettings.getState().bubbleText;

    /** What the bubble says of the language, for who has more than one. */
    const languageNow = (phase: BubblePhase): string | undefined => {
      if (phase === "language") return useLanguageChange.getState().chosen;
      const { languages } = useDictationSettings.getState();
      const { liveLanguage, dictationSource } = useDesktopStore.getState();
      return phase === "listening" &&
        languages.length > 1 &&
        isDictation(dictationSource)
        ? liveLanguage
        : undefined;
    };

    /** A language that was chosen while something else goes on. */
    const languageNext = (t: Translator): string | undefined => {
      const { chosen } = useLanguageChange.getState();
      return chosen === undefined
        ? undefined
        : chosen
          ? t("bubble.language.next", { language: languageTitle(chosen, t) })
          : t("bubble.language.none");
    };

    /** The line under the pill. */
    const computeDetail = (phase: BubblePhase): string | null => {
      if (CALL_PHASES.has(phase)) return callLine(phase).detail;
      const st = useDesktopStore.getState();
      const t = getT();
      const message = messageNow();
      if (phase === "message") return message ? messageText(message, t) : null;
      const notice = noticeNow(phase);
      if (notice) return noticeText(notice, t);
      const { rewrite } = useSelectionRewrite.getState();
      if (phase === "rewriting")
        return (
          languageNext(t) ??
          (rewrite?.state === "working" ? rewrite.name : null)
        );
      if (phase === "language")
        return useLanguageChange.getState().chosen
          ? null
          : t("bubble.language.none");
      if (phase === "listening" || phase === "transcribing") {
        const next = languageNext(t);
        if (next) return next;
        if (phase === "transcribing" && st.queuedCapture) {
          if (!st.queuedAsks) return t("bubble.queued");
          return t(st.queuedEnded ? "bubble.askedNext" : "bubble.ask");
        }
        // Whoever waits this long should know why, and that it is once.
        if (phase === "transcribing" && cardIsPreparing())
          return t("bubble.preparingCard");
        // Only for a dictation: the bubble is above every other window, and a
        // Studio recording can be a meeting on a shared screen.
        if (!isDictation(st.dictationSource)) return null;
        if (st.dictationSecret) return t("bubble.secret");
        return (
          bubbleLiveDetail(liveTextOf(st), bubbleText()) ??
          // The same bubble, and still something else: nothing gets pasted.
          (st.dictationAsks && phase === "listening" ? t("bubble.ask") : null)
        );
      }
      if (phase === "learned")
        return previewDetail(
          useLearnedWords
            .getState()
            .words.map(({ replacement }) => replacement)
            .join(", "),
        );
      return bubbleDetailFor(
        phase,
        rewrite?.state === "over" ? rewrite.outcome : st.dictationOutcome,
        st.voiceError,
        t,
        pasteKeys(t),
      );
    };

    /** The pill is drawn on that side of its window. */
    const sitsOn = (where: unknown) => {
      if (!isBubbleEdge(where) || where === edge) return;
      edge = where;
      push();
    };

    const showAgain = () => {
      lastShown = undefined;
      push();
    };

    const drop = async (keep: boolean) => {
      const still = window.matchMedia?.(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      try {
        sitsOn(await invoke("bubble_drop", { keep, glide: !still }));
      } finally {
        if (keep) await findBubblePlace();
      }
    };

    const push = () => {
      if (disposed) return;
      const st = useDesktopStore.getState();
      const phase = computePhase();
      const message = phase === "message" ? messageNow() : undefined;
      if (shownMessage && shownMessage !== message) {
        const { code } = shownMessage;
        shownMessage = undefined;
        // It calls this function again when there was something to take back.
        if (messageNow()?.code === code && !message) return unsay(code);
      }
      const dictation = isDictation(st.dictationSource);
      // In the interface language as it is now: the bubble follows it.
      const t = getT();
      const mac = isMacPlatform();
      const keyNames = shortcutKeyNames(t);
      const { rewrite } = useSelectionRewrite.getState();
      const inCall = CALL_PHASES.has(phase);
      const dictationNotice = noticeNow(phase);
      const action = inCall
        ? callLine(phase).action
        : message
          ? messageAction(message, t)
          : dictationNotice && noticeActionLabel(dictationNotice, t);
      const notice = inCall || message ? action !== undefined : dictationNotice;
      const live =
        dictation &&
        !notice &&
        !st.dictationSecret &&
        !(phase === "transcribing" && cardIsPreparing()) &&
        useLanguageChange.getState().chosen === undefined &&
        (phase === "listening" ||
          (phase === "transcribing" && !st.queuedCapture));
      const panel = live && bubbleText() === "panel";
      const provisional = live ? st.liveOpen.trim().length : 0;
      const language = languageNow(phase);
      const state: BubbleState = {
        phase,
        starting: st.recordingState === "requesting-permission",
        startedAt:
          phase === "listening"
            ? startedAt
            : phase === "transcribing"
              ? transcribingSince
              : phase === "call"
                ? useCall.getState().startedAt
                : rewrite?.state === "working"
                  ? rewrite.since
                  : null,
        detail: computeDetail(phase),
        hotkey: displayAccelerator(
          st.shortcuts.toggle || DEFAULT_TOGGLE_SHORTCUT,
          mac,
          keyNames,
        ),
        cancelKey: displayAccelerator(st.shortcuts.cancel, mac, keyNames),
        locale: getLocale(),
        dictation,
        rewrite: rewrite?.state === "over" && !rewrite.again,
        ...(phase === "cancelled" ? { until: st.cancelled!.until } : {}),
        // Only the one it speaks of: pasting an older one would surprise.
        ...(phase === "error" &&
        !rewrite &&
        dictation &&
        st.failed &&
        st.failed.captureId === st.errorOf
          ? { retry: true }
          : {}),
        ...(language ? { language } : {}),
        edge,
        movable: useBubblePlace.getState().placement?.movable === true,
        ...(phase === "learned" && useLearnedWords.getState().asks
          ? { asks: true }
          : {}),
        ...(panel ? { panel } : {}),
        ...(provisional ? { provisional } : {}),
        ...(notice ? { notice: action ? { action } : {} } : {}),
      };
      void emitTo(BUBBLE_WINDOW_LABEL, BUBBLE_STATE_EVENT, state).catch(
        () => undefined,
      );

      // The cancel key is taken from every other app while it is registered,
      // and it discards the audio: only for a dictation, never a Studio
      // recording, and never while the user is recording a new shortcut.
      setCancelShortcut(
        canCancel(phase, dictation) && !st.shortcutsSuspended
          ? combinationsOf(st.shortcuts, "cancel")
          : [],
      );

      const size = bubbleSizeFor(phase, Boolean(notice), panel);
      // Who presses the shortcut for the next language wants to see which one
      // it is, wherever the bubble is and whatever it shows.
      const visible =
        useLanguageChange.getState().chosen !== undefined ||
        (shouldShowBubble(visibility, phase) &&
          useBubblePlace.getState().hiddenUntil === undefined);
      if (visible) shownMessage = message;
      const key = visible ? `${size.width}x${size.height}` : "hidden";
      if (key !== lastShown) {
        lastShown = key;
        void (
          visible
            ? invoke("bubble_show", size).then(sitsOn)
            : invoke("bubble_hide")
        ).catch(() => {
          lastShown = undefined;
        });
      }

      clearTimeout(lingerTimer);
      if (message && visible)
        lingerTimer = setTimeout(() => unsay(message.code), lingerMsFor(phase));
      if (FINISHED.has(phase) || phase === "learned") {
        const lingerFor = generation;
        const { words } = useLearnedWords.getState();
        lingerTimer = setTimeout(
          () => {
            dismissedGeneration = lingerFor;
            if (phase === "learned") dismissedWords = words;
            closeSelectionRewrite();
            push();
          },
          lingerMsFor(phase, Boolean(notice)),
        );
      }
    };

    let previousState = useDesktopStore.getState().recordingState;
    cleanups.push(
      useDesktopStore.subscribe((st, prev) => {
        if (
          st.recordingState === previousState &&
          st.dictationOutcome === prev.dictationOutcome &&
          st.dictationSource === prev.dictationSource &&
          st.dictationAsks === prev.dictationAsks &&
          st.dictationSecret === prev.dictationSecret &&
          st.queuedCapture === prev.queuedCapture &&
          st.queuedAsks === prev.queuedAsks &&
          st.queuedEnded === prev.queuedEnded &&
          st.liveTranscript === prev.liveTranscript &&
          st.liveOpen === prev.liveOpen &&
          st.liveLanguage === prev.liveLanguage &&
          st.voiceError === prev.voiceError &&
          st.cancelled === prev.cancelled &&
          st.failed === prev.failed &&
          st.errorOf === prev.errorOf &&
          st.shortcuts === prev.shortcuts &&
          st.shortcutsSuspended === prev.shortcutsSuspended
        ) {
          return;
        }
        if (
          st.recordingState === "requesting-permission" ||
          (st.recordingState === "recording" &&
            previousState !== "requesting-permission") ||
          (st.recordingState === "error" && previousState !== "error") ||
          // One that failed is tried again: what comes of it is news.
          (st.recordingState === "uploading" && previousState === "error")
        ) {
          generation += 1;
          closeSelectionRewrite();
        }
        const { dictationOutcome: outcome } = st;
        if (
          outcome !== prev.dictationOutcome &&
          outcome?.kind === "empty" &&
          outcome.soft &&
          isDictation(st.dictationSource) &&
          offerQuietVoice(globalThis.localStorage)
        )
          // It says itself that nothing was understood.
          dismissedGeneration = generation;
        if (st.recordingState !== previousState) {
          if (st.recordingState === "recording") startedAt = Date.now();
          if (st.recordingState === "uploading") transcribingSince = Date.now();
        }
        previousState = st.recordingState;
        push();
      }),
    );

    cleanups.push(startWordLearning());
    cleanups.push(useLearnedWords.subscribe(() => push()));
    cleanups.push(useDictationNotice.subscribe(() => push()));
    cleanups.push(useBubbleMessages.subscribe(() => push()));
    cleanups.push(useLanguageChange.subscribe(() => push()));
    cleanups.push(useModelNow.subscribe(() => push()));
    cleanups.push(
      useDictationSettings.subscribe((now, before) => {
        if (now.bubbleText !== before.bubbleText) push();
      }),
    );
    cleanups.push(
      useSelectionRewrite.subscribe(({ rewrite }) => {
        // What the bubble still said about the last dictation is over.
        if (rewrite?.state === "working") dismissedGeneration = generation;
        push();
      }),
    );

    // Its levels come five times a second: only what is shown counts.
    let callShown = "";
    cleanups.push(
      useCall.subscribe(({ startedAt: began }) => {
        const phase = callPhaseNow();
        const now = JSON.stringify([phase, began, phase && callLine(phase)]);
        if (now === callShown) return;
        callShown = now;
        push();
      }),
    );

    // A change of interface language reaches the bubble at once.
    cleanups.push(useI18nStore.subscribe(() => push()));

    let lastFrame = 0;
    cleanups.push(
      subscribeMicLevel((level) => {
        const now = Date.now();
        if (level > 0 && now - lastFrame < LEVEL_FRAME_MS) return;
        lastFrame = now;
        void emitTo(BUBBLE_WINDOW_LABEL, BUBBLE_LEVEL_EVENT, level).catch(
          () => undefined,
        );
      }),
    );

    const visibilityListener: VisibilityListener = (next) => {
      visibility = next;
      showAgain();
    };
    cleanups.push(onBubbleVisibility(visibilityListener));
    cleanups.push(
      useBubblePlace.subscribe((place, before) => {
        // Without an edge for all screens it was dragged, and is on its way.
        if (place.placement?.edge || place.hiddenUntil !== before.hiddenUntil)
          showAgain();
        else push();
      }),
    );
    void findBubblePlace().catch(() => undefined);

    const unlistenReady = await listen(BUBBLE_READY_EVENT, () => push());
    const unlistenAction = await listen<unknown>(
      BUBBLE_ACTION_EVENT,
      (event) => {
        const action = event.payload;
        if (!isBubbleAction(action)) return;
        const store = useDesktopStore.getState();
        switch (action) {
          case "toggle": {
            const phase = computePhase();
            if (phase === "listening") store.stopVoiceCapture();
            else if (phase === "transcribing") return;
            else {
              dismissedGeneration = generation;
              closeSelectionRewrite();
              store.toggleRecording("bubble");
            }
            return;
          }
          case "finish":
            store.stopVoiceCapture();
            return;
          case "forget-words":
            forgetLearnedWords();
            return;
          case "remember-words":
            rememberLearnedWords();
            return;
          case "undo-cancel":
            store.undoCancel();
            return;
          case "retry":
            store.retryFailed();
            return;
          case "call-stop":
            void stopCall();
            return;
          case "cancel":
            if (computePhase() === "callNoticed") {
              dismissNoticed();
              return;
            }
            if (computePhase() === "cancelled") {
              store.forgetCancelled();
              return;
            }
            if (computePhase() === "message") {
              const said = messageNow();
              if (said) unsay(said.code);
              return;
            }
            if (FINISHED.has(computePhase()) || computePhase() === "learned") {
              dismissedGeneration = generation;
              dismissedWords = useLearnedWords.getState().words;
              closeSelectionRewrite();
              push();
              return;
            }
            cancelDictation();
            return;
          case "menu":
            void invoke("bubble_menu", { items: bubbleMenu() }).catch(
              () => undefined,
            );
            return;
          case "drag":
            void invoke("bubble_drag").catch(() => undefined);
            return;
          case "drop":
          case "drag-cancel":
            void drop(action === "drop").catch(() => undefined);
            return;
          case "screen-changed":
            showAgain();
            return;
          case "notice": {
            const phase = computePhase();
            if (phase === "call") return callGoesOn();
            if (phase === "callNoticed") return void startCall();
            const open = (page: ViewId) => {
              store.setActiveView(page);
              void invoke("bubble_open_main").catch(() => undefined);
            };
            const said = messageNow();
            if (phase === "message" && said) return doMessageAction(said, open);
            const { notice } = useDictationNotice.getState();
            if (!notice?.action) return;
            if (FINISHED.has(phase)) dismissedGeneration = generation;
            void doNoticeAction(notice.action, {
              open,
              goOn: keepDictating,
            });
            return;
          }
        }
      },
    );
    if (disposed) {
      unlistenReady();
      unlistenAction();
      return;
    }
    cleanups.push(unlistenReady, unlistenAction, () => {
      clearTimeout(lingerTimer);
      setCancelShortcut([]);
    });
    push();
  })();

  return () => {
    disposed = true;
    cleanups.forEach((cleanup) => cleanup());
  };
}

/** Runs the bubble bridge for as long as the main window is mounted. */
export function useDictationBubbleBridge(): void {
  useEffect(() => startDictationBubbleBridge(), []);
}
