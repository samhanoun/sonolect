import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import {
  AlertCircle,
  BookPlus,
  Check,
  ClipboardCheck,
  Info,
  Languages,
  Mic,
  Phone,
  Square,
  Trash2,
  X,
} from "lucide-react";
import {
  BUBBLE_ACTION_EVENT,
  BUBBLE_LEVEL_EVENT,
  BUBBLE_READY_EVENT,
  BUBBLE_STATE_EVENT,
  MAIN_WINDOW_LABEL,
  TRANSCRIBING_TIMER_DELAY_MS,
  canCancel,
  formatElapsed,
  pushLevel,
  type BubbleAction,
  type BubblePhase,
  type BubbleState,
} from "../dictationBubble";
import {
  getLocale,
  isSupportedLocale,
  setLocale,
  useT,
  type LocaleKeys,
} from "../i18n";
import { watchDrag } from "../bubbleDrag";
import { languageTitle } from "../languageList";
import { formatTimestamp } from "../segmentEditor";
import { LiveWords } from "./LiveWords";
import "../dictation-bubble.css";

const BAR_COUNT = 18;
/** Several things change when a screen comes or goes. One look is enough. */
const SCREENS_SETTLE_MS = 300;
const INITIAL_STATE: BubbleState = {
  phase: "idle",
  startedAt: null,
  detail: null,
  hotkey: "",
  locale: getLocale(),
  dictation: false,
};

const PHASE_LABELS: Record<BubblePhase, LocaleKeys> = {
  idle: "bubble.phase.idle",
  listening: "bubble.phase.listening",
  transcribing: "bubble.phase.transcribing",
  rewriting: "bubble.phase.rewriting",
  inserted: "bubble.phase.inserted",
  copied: "bubble.phase.copied",
  error: "bubble.phase.error",
  cancelled: "bubble.phase.cancelled",
  learned: "bubble.phase.learned",
  language: "bubble.phase.language",
  call: "bubble.phase.call",
  callEnding: "bubble.phase.callEnding",
  callNoticed: "bubble.phase.callNoticed",
  message: "bubble.phase.message",
};

async function send(action: BubbleAction) {
  try {
    const { emitTo } = await import("@tauri-apps/api/event");
    await emitTo(MAIN_WINDOW_LABEL, BUBBLE_ACTION_EVENT, action);
  } catch {
    // Main window is gone; nothing to do.
  }
}

const openMenu = (event: MouseEvent) => {
  event.preventDefault();
  void send("menu");
};

/** A line that gets shorter while a cancelled dictation can come back. */
function TimeLeft({ until }: { until: number }) {
  const left = useMemo(() => Math.max(0, until - Date.now()), [until]);
  return (
    <span
      className="bubble__left"
      style={{ animationDuration: `${left}ms` }}
      aria-hidden="true"
    />
  );
}

/** Rendered inside the always-on-top "recorder" window. */
export default function DictationBubble() {
  const t = useT();
  const [state, setState] = useState<BubbleState>(INITIAL_STATE);
  const [levels, setLevels] = useState<number[]>(() =>
    Array.from({ length: BAR_COUNT }, () => 0),
  );
  const [now, setNow] = useState(() => Date.now());
  // False until real mic levels arrive; until then the wave breathes on its own.
  const [hasLevels, setHasLevels] = useState(false);
  const levelsRef = useRef(levels);

  useEffect(() => {
    document.documentElement.classList.add("bubble-window");
    let disposed = false;
    const unlisteners: Array<() => void> = [];
    void (async () => {
      const { listen, emitTo } = await import("@tauri-apps/api/event");
      const offState = await listen<BubbleState>(
        BUBBLE_STATE_EVENT,
        ({ payload }) => {
          // This window has its own i18n store: it follows the main window's
          // interface language.
          if (isSupportedLocale(payload.locale)) setLocale(payload.locale);
          // Before the pill is drawn: it is drawn once, on the right side.
          document.documentElement.dataset.edge = payload.edge ?? "bottom";
          // Anything but a clear yes is read as a Studio recording, which
          // the bubble never offers to discard.
          setState({ ...payload, dictation: payload.dictation === true });
        },
      );
      const offLevel = await listen<number>(BUBBLE_LEVEL_EVENT, (event) => {
        const level = Number(event.payload) || 0;
        levelsRef.current = pushLevel(levelsRef.current, level, BAR_COUNT);
        setLevels(levelsRef.current);
        if (level > 0.03) setHasLevels(true);
      });
      if (disposed) {
        offState();
        offLevel();
        return;
      }
      unlisteners.push(offState, offLevel);
      await emitTo(MAIN_WINDOW_LABEL, BUBBLE_READY_EVENT).catch(
        () => undefined,
      );
    })();
    return () => {
      disposed = true;
      unlisteners.forEach((off) => off());
    };
  }, []);

  useEffect(() => {
    if (state.phase === "listening") return;
    levelsRef.current = Array.from({ length: BAR_COUNT }, () => 0);
    setLevels(levelsRef.current);
    setHasLevels(false);
  }, [state.phase]);

  useEffect(() => {
    if (state.startedAt === null) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [state.startedAt]);

  const movable = state.movable === true;
  useEffect(() => {
    if (movable) return watchDrag(window, (action) => void send(action));
  }, [movable]);

  useEffect(() => {
    const screens = window.screen as unknown as Partial<EventTarget>;
    let settled: ReturnType<typeof setTimeout> | undefined;
    const changed = () => {
      clearTimeout(settled);
      settled = setTimeout(
        () => void send("screen-changed"),
        SCREENS_SETTLE_MS,
      );
    };
    screens.addEventListener?.("change", changed);
    return () => {
      clearTimeout(settled);
      screens.removeEventListener?.("change", changed);
    };
  }, []);

  const { phase, language } = state;

  if (phase === "idle") {
    return (
      <button
        type="button"
        className="bubble bubble--idle"
        onClick={() => void send("toggle")}
        onContextMenu={openMenu}
        aria-label={t("bubble.start", { hotkey: state.hotkey })}
        title={t("bubble.idleTitle", { hotkey: state.hotkey })}
      >
        <span className="bubble__orb" aria-hidden="true">
          <Mic size={13} strokeWidth={2} />
        </span>
        <span className="bubble__hint">
          {state.hotkey || t("bubble.dictate")}
        </span>
      </button>
    );
  }

  const elapsedMs =
    state.startedAt !== null ? Math.max(0, now - state.startedAt) : 0;
  const starting = phase === "listening" && state.starting === true;
  const label: LocaleKeys =
    phase === "error" && state.rewrite
      ? "bubble.phase.notRewritten"
      : state.asks
        ? "bubble.phase.newWord"
        : PHASE_LABELS[phase];
  const inCall = phase === "call" || phase === "callEnding";
  const thinking = phase === "transcribing" || phase === "rewriting";
  const inProgress = phase === "listening" || thinking;
  // Only a dictation is cancelled from here, with ✕ or Esc. A recording made
  // in the Studio can be stopped from the bubble, never thrown away.
  const cancellable = canCancel(phase, state.dictation);
  const stopLabel = state.dictation
    ? t("bubble.stop")
    : t("studio.transcribe.stopRecording");

  return (
    <div
      className={`bubble-stack ${state.panel ? "bubble-stack--panel" : ""}`}
      onContextMenu={openMenu}
    >
      <div
        className={`bubble bubble--active bubble--${phase} ${
          state.notice ? "bubble--notice" : ""
        }`}
        role="status"
        aria-live="polite"
        aria-label={t(starting ? "studio.dock.starting" : label)}
      >
        {(inProgress || inCall || phase === "language") && !cancellable ? (
          <span className="bubble__spacer" />
        ) : (
          <button
            type="button"
            className="bubble__icon-btn"
            onClick={() => void send("cancel")}
            aria-label={cancellable ? t("bubble.cancel") : t("bubble.dismiss")}
            title={
              cancellable
                ? t("bubble.cancelTitle", {
                    key: state.cancelKey || t("studio.keys.esc"),
                  })
                : t("bubble.dismiss")
            }
          >
            <X size={15} strokeWidth={2} />
          </button>
        )}

        <div className="bubble__center">
          {inProgress && !starting && (
            // What this status region announces: the clock changes every
            // second, and is hidden from it.
            <span className="bubble__announced">
              {t(label)}
              {language && `, ${languageTitle(language, t)}`}
            </span>
          )}
          {starting ? (
            <span className="bubble__starting">
              {t("studio.dock.starting")}
            </span>
          ) : inProgress ? (
            <div
              className={`bubble__wave ${
                thinking ? "is-thinking" : hasLevels ? "" : "is-ambient"
              }`}
              aria-hidden="true"
            >
              {levels.map((level, index) => (
                <span
                  key={index}
                  style={{
                    transform: `scaleY(${thinking ? 0.35 : 0.12 + level * 0.88})`,
                    animationDelay: `${index * 55}ms`,
                  }}
                />
              ))}
            </div>
          ) : (
            <span className="bubble__result">
              {phase === "inserted" && <Check size={15} strokeWidth={2.4} />}
              {phase === "copied" && (
                <ClipboardCheck size={15} strokeWidth={2.2} />
              )}
              {phase === "error" && <AlertCircle size={15} strokeWidth={2.2} />}
              {phase === "message" && <Info size={15} strokeWidth={2.2} />}
              {phase === "learned" && <BookPlus size={15} strokeWidth={2.2} />}
              {phase === "cancelled" && <Trash2 size={14} strokeWidth={2.2} />}
              {phase === "language" && <Languages size={15} strokeWidth={2} />}
              {phase === "call" && (
                <i className="bubble__recording" aria-hidden="true" />
              )}
              {(phase === "callNoticed" || phase === "callEnding") && (
                <Phone size={14} strokeWidth={2.2} />
              )}
              {phase === "language" && language
                ? languageTitle(language, t)
                : t(label)}
            </span>
          )}
        </div>

        {phase === "listening" && !starting ? (
          <>
            {language && (
              <span className="bubble__language" aria-hidden="true">
                {language.slice(0, 3).toUpperCase()}
              </span>
            )}
            <span className="bubble__timer" aria-hidden="true">
              {formatElapsed(elapsedMs)}
            </span>
            <button
              type="button"
              className="bubble__stop"
              onClick={() => void send("finish")}
              aria-label={stopLabel}
              title={stopLabel}
            >
              <Square size={11} strokeWidth={0} fill="currentColor" />
            </button>
          </>
        ) : phase === "call" ? (
          <>
            <span className="bubble__timer" aria-hidden="true">
              {formatTimestamp(elapsedMs)}
            </span>
            <button
              type="button"
              className="bubble__stop"
              onClick={() => void send("call-stop")}
              aria-label={t("studio.call.stop")}
              title={t("studio.call.stop")}
            >
              <Square size={11} strokeWidth={0} fill="currentColor" />
            </button>
          </>
        ) : thinking ? (
          <span className="bubble__timer" aria-hidden="true">
            {elapsedMs < TRANSCRIBING_TIMER_DELAY_MS
              ? "…"
              : formatElapsed(elapsedMs)}
          </span>
        ) : phase === "learned" ? (
          <button
            type="button"
            className="bubble__undo"
            onClick={() =>
              void send(state.asks ? "remember-words" : "forget-words")
            }
          >
            {t(state.asks ? "bubble.remember" : "studio.common.undo")}
          </button>
        ) : phase === "cancelled" ? (
          <button
            type="button"
            className="bubble__undo"
            onClick={() => void send("undo-cancel")}
          >
            {t("bubble.bringBack")}
          </button>
        ) : phase === "error" && state.retry ? (
          <button
            type="button"
            className="bubble__undo"
            onClick={() => void send("retry")}
          >
            {t("bubble.tryAgain")}
          </button>
        ) : (
          <span className="bubble__spacer" />
        )}
        {phase === "cancelled" && <TimeLeft until={state.until ?? 0} />}
      </div>
      {state.detail && (
        <p
          className={`bubble__detail ${state.panel ? "bubble__detail--panel" : ""}`}
        >
          <span>
            <LiveWords
              text={state.detail}
              provisional={state.provisional ?? 0}
            />
          </span>
        </p>
      )}
      {state.notice?.action && (
        <button
          type="button"
          className="bubble__undo bubble__help"
          onClick={() => void send("notice")}
        >
          {state.notice.action}
        </button>
      )}
    </div>
  );
}
