import {
  memo,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowDown,
  Cloud,
  MonitorSpeaker,
  Mic,
  Phone,
  Square,
  TriangleAlert,
} from "lucide-react";
import type { StoreApi } from "zustand";
import { useShallow } from "zustand/react/shallow";
import {
  callTurns,
  othersIn,
  withSpoken,
  minutesLeft,
  sideProblem,
  type CallMicProblem,
  type SideState,
} from "../calls";
import {
  callGoesOn,
  closeCall,
  discardCall,
  keepNotes,
  leaveAgreement,
  retryMicrophone,
  startCall,
  stopCall,
  stopWaiting,
  useCall,
  writeCallNotes,
  type CallMessage,
  type CallPhase,
} from "../callStore";
import {
  getVoicesModel,
  inEditor,
  nameVoice,
  stopVoices,
  useCallVoices,
} from "../callVoices";
import { stopSpeakerModel } from "../speakerModel";
import { useCallCalendar } from "../callCalendar";
import type { SavedCapture } from "../captureStorage";
import {
  isMacPlatform,
  isTauriRuntime,
  isWindowsPlatform,
} from "../desktopNative";
import {
  doNoticeAction,
  noticeActionLabel,
  noticeOf,
  noticeText,
  type NoticeAction,
} from "../dictationNotices";
import { speaksToSonolect } from "../dictationBusy";
import { useDictationSettings } from "../dictationSettings";
import { useT, type LocaleKeys } from "../i18n";
import { timeSpan } from "../lib/format";
import { captureKind, shownText } from "../libraryView";
import { nativeSystemAudio } from "../liveCaptureNative";
import { meterPosition } from "../microphone";
import {
  providerName,
  useProviderStore,
  usesSpeechService,
  type ProviderId,
} from "../providerSettings";
import { transcriptClipboard } from "../richClipboard";
import {
  formatTimestamp,
  segmentsToText,
  type CallTrack,
} from "../segmentEditor";
import { askForSetting } from "../settingsPage";
import { useDesktopStore } from "../store/appStore";
import { readsHere, textModelFrom } from "../textEngine";
import { LiveWords } from "./LiveWords";
import { PageHeading } from "./PageHeading";
import { StudioCallEvent } from "./StudioCallEvent";
import { SpeakerField, useCapturePlayer } from "./StudioSegments";
import { pausedText, sizeOf } from "./StudioDownload";
import { SpeakerModelPace } from "./StudioSpeakers";
import { StudioOption } from "./StudioOption";
import { StudioSummary } from "./StudioSummary";
import "../styles/call.css";
import "../styles/textai.css";

/** What a side is called until the user gives a name. */
const SIDE = {
  you: "studio.call.you",
  others: "studio.call.others",
} as const satisfies Record<CallTrack, string>;

const open = (page: "models" | "settings" | "library" | "transcribe") =>
  useDesktopStore.getState().setActiveView(page);

const openSetting = (id: string) => {
  askForSetting(id);
  open("settings");
};

const doStep = (action: NoticeAction) =>
  void doNoticeAction(action, { open, goOn: () => undefined });

const phaseOf = ({ phase }: { phase: CallPhase }) => phase;
const voiceStepOf = ({ current }: { current: { step: string } }) =>
  current.step;

/**
 * Each step takes the button away that led to it, and the keyboard would begin
 * at the top of the window again. The next step, marked with `data-next`, gets
 * the focus then: only if this part of the page had it, and nothing else has.
 * `stepOf` finds the step in the store; `step` is the one on the page.
 */
function useFocusFollows<State>(
  store: Pick<StoreApi<State>, "subscribe">,
  stepOf: (state: State) => string,
  step: string,
) {
  const page = useRef<HTMLDivElement>(null);
  const wasHere = useRef(false);
  useEffect(
    () =>
      // Told before the page is drawn again, while the button is still there.
      store.subscribe((now, before) => {
        if (stepOf(now) === stepOf(before)) return;
        const focused = document.activeElement;
        wasHere.current =
          page.current?.contains(focused) ||
          (wasHere.current && focused === document.body);
      }),
    [store, stepOf],
  );
  useEffect(() => {
    const focused = document.activeElement;
    if (
      wasHere.current &&
      (focused === document.body || focused?.matches(":disabled"))
    )
      page.current?.querySelector<HTMLElement>("[data-next]")?.focus();
  }, [step]);
  return page;
}

/** The page of a call: from the button that starts it to its saved text. */
export function StudioCall({ captures }: { captures: SavedCapture[] }) {
  const t = useT();
  // One that was deleted in the library is not shown as saved here.
  const phase = useCall((state) =>
    state.phase === "done" && state.library === "deleted"
      ? "idle"
      : state.phase,
  );
  const deleted = useCall((state) => state.library === "deleted");
  const page = useFocusFollows(useCall, phaseOf, phase);
  // Notes that were just written are saved when the page is left.
  useEffect(() => () => void keepNotes(), []);
  const calls = useMemo(
    () => captures.filter((capture) => captureKind(capture) === "call"),
    [captures],
  );
  const live = phase === "recording" || phase === "finishing";
  return (
    <div className="studio-page studio-call" ref={page}>
      <PageHeading
        title={
          phase === "done" ? (
            <h1 tabIndex={-1} data-next>
              {t("studio.call.saved")}
            </h1>
          ) : (
            t("studio.nav.calls")
          )
        }
        hint={!live && phase !== "done" && t("studio.call.subtitle")}
      >
        {phase === "done" && (
          <button className="studio-button" onClick={closeCall}>
            <Phone size={16} aria-hidden="true" />
            {t("studio.call.again")}
          </button>
        )}
      </PageHeading>
      {phase !== "done" && <Console phase={phase} />}
      {live && <CallEvent />}
      {!deleted && <Message />}
      {phase === "agreeing" && <Agreement />}
      {phase === "recording" && <SideNotices />}
      {phase === "idle" && (
        <div className="studio-call-rest">
          <BeforeACall />
          <LastCalls calls={calls} />
        </div>
      )}
      {(live || phase === "done") && (
        <div className="studio-call-columns">
          <WhatIsSaid live={live} />
          <aside>
            {phase === "done" && <SavedCall captures={calls} />}
            <Notes />
            {phase === "done" && <Summary captures={calls} />}
          </aside>
        </div>
      )}
    </div>
  );
}

// ── The console: both sides, the time, start and stop ──────────────────

/** How far back the strips of both sides go, in steps of a fifth of a second. */
const STEPS = 60;

/** The last levels of both sides, the newest at the end. */
function useLevels(running: boolean): Record<CallTrack, readonly number[]> {
  const [levels, setLevels] = useState<Record<CallTrack, readonly number[]>>({
    you: [],
    others: [],
  });
  useEffect(() => {
    if (!running) return;
    setLevels({ you: [], others: [] });
    return useCall.subscribe((now, before) => {
      if (now.elapsedMs === before.elapsedMs) return;
      const next =
        (track: CallTrack, side: SideState) => (old: typeof levels) =>
          [...old[track], meterPosition(side.level)].slice(-STEPS);
      setLevels((old) => ({
        you: next("you", now.you)(old),
        others: next("others", now.others)(old),
      }));
    });
  }, [running]);
  return levels;
}

function Side({
  track,
  source,
  levels,
  live,
}: {
  track: CallTrack;
  /** Where its sound comes from. */
  source: string;
  levels: readonly number[];
  live: boolean;
}) {
  const t = useT();
  const name = t(track === "you" ? "studio.call.you" : "studio.call.others");
  const Icon = track === "you" ? Mic : MonitorSpeaker;
  const now = Math.round((levels.at(-1) ?? 0) * 100);
  return (
    <div className={`studio-call-side ${track}`}>
      <Icon size={18} aria-hidden="true" />
      <div>
        <strong>{name}</strong>
        <small title={source}>{source}</small>
      </div>
      <div
        className="studio-call-strip"
        role="meter"
        aria-label={t("studio.call.level", { name })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={live ? now : 0}
      >
        {Array.from({ length: STEPS }, (_, step) => {
          const level = levels[levels.length - STEPS + step] ?? 0;
          return (
            <i
              key={step}
              style={{ "--level": live ? level : 0 } as React.CSSProperties}
            />
          );
        })}
      </div>
    </div>
  );
}

function Clock({ live }: { live: boolean }) {
  // Whole seconds: nothing is drawn between two of them.
  const seconds = useCall((state) => Math.floor(state.elapsedMs / 1000));
  return (
    <span className="studio-call-time" role="timer">
      {formatTimestamp(live ? seconds * 1000 : 0)}
    </span>
  );
}

const STATUS: Record<CallPhase, LocaleKeys> = {
  idle: "studio.call.ready",
  agreeing: "studio.call.ready",
  done: "studio.call.ready",
  starting: "studio.call.starting",
  recording: "studio.call.recording",
  finishing: "studio.call.finishing",
};

function Console({ phase }: { phase: CallPhase }) {
  const t = useT();
  const microphone = useCall((state) => state.microphone);
  const service = useCall((state) => state.service);
  const live = phase === "recording" || phase === "finishing";
  const levels = useLevels(phase === "recording");
  return (
    <section
      className={`studio-call-console ${phase}`}
      aria-label={t("studio.call.title")}
    >
      <div className="studio-call-clock">
        <span className="studio-call-status" role="status">
          <i
            className={`studio-live-dot ${phase === "recording" ? "live" : ""}`}
          />
          {t(STATUS[phase])}
        </span>
        <Clock live={live} />
      </div>
      <div className="studio-call-sides">
        <Side
          track="you"
          source={microphone || t("studio.call.fromMicrophone")}
          levels={levels.you}
          live={phase === "recording"}
        />
        <Side
          track="others"
          source={t("studio.call.fromComputer")}
          levels={levels.others}
          live={phase === "recording"}
        />
      </div>
      <ConsoleButtons phase={phase} />
      {service && (live || phase === "starting") && (
        <p className="studio-call-service">
          <Cloud size={14} aria-hidden="true" />
          {t("studio.call.goesOnline", { name: providerName(service) })}
        </p>
      )}
    </section>
  );
}

function ConsoleButtons({ phase }: { phase: CallPhase }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const canStopWaiting = useCall((state) => state.canStopWaiting);
  useEffect(() => setAsking(false), [phase]);
  if (phase === "recording" && asking)
    return (
      <div
        className="studio-call-buttons studio-call-discard"
        role="alertdialog"
        aria-label={t("studio.call.discard")}
        aria-describedby="call-discard"
        onKeyDown={(event) => {
          if (event.key === "Escape") setAsking(false);
        }}
      >
        <p id="call-discard">{t("studio.call.discardAsk")}</p>
        <button
          className="studio-button secondary"
          autoFocus
          onClick={() => setAsking(false)}
        >
          {t("studio.call.discardNot")}
        </button>
        <button
          className="studio-button danger"
          onClick={() => void discardCall()}
        >
          {t("studio.call.discard")}
        </button>
      </div>
    );
  if (phase === "recording")
    return (
      <div className="studio-call-buttons">
        <button
          key="stop"
          className="studio-button"
          data-next
          onClick={() => void stopCall()}
        >
          <Square size={14} fill="currentColor" aria-hidden="true" />
          {t("studio.call.stop")}
        </button>
        <button className="studio-button ghost" onClick={() => setAsking(true)}>
          {t("studio.call.discard")}
        </button>
      </div>
    );
  if (phase === "finishing")
    return (
      <div className="studio-call-buttons">
        {/* It takes the place of "Stop recording", so it does nothing at
            first: the second click of a double click would hit it. */}
        <button
          key="wait"
          className="studio-button secondary"
          data-next
          aria-disabled={!canStopWaiting}
          aria-describedby="call-wait"
          onClick={() => void stopWaiting()}
        >
          {t("studio.call.doNotWait")}
        </button>
        <small id="call-wait">{t("studio.call.doNotWaitHint")}</small>
      </div>
    );
  return (
    <div className="studio-call-buttons">
      <button
        className="studio-button"
        data-next={phase === "idle" || undefined}
        disabled={phase !== "idle" || !isTauriRuntime()}
        onClick={() => void startCall()}
      >
        <Phone size={16} aria-hidden="true" />
        {t("studio.call.start")}
      </button>
    </div>
  );
}

const CallEvent = () => (
  <StudioCallEvent openSettings={() => openSetting("calls.calendar")} />
);

// ── What the user should know ──────────────────────────────────────────

function Notice({
  tone = "warn",
  children,
  actions,
}: {
  tone?: "warn" | "plain";
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className={`studio-call-notice ${tone}`}>
      {tone === "warn" && <TriangleAlert size={16} aria-hidden="true" />}
      <p>{children}</p>
      {actions}
    </div>
  );
}

function StepButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button className="studio-button secondary" onClick={onClick}>
      {children}
    </button>
  );
}

/** What happened to the call as a whole. */
function Message() {
  const message = useCall((state) => state.message);
  return (
    <div role="status">{message && <MessageText message={message} />}</div>
  );
}

function MessageText({ message }: { message: CallMessage }) {
  const t = useT();
  if (message.kind === "full")
    return <Notice tone="plain">{t("studio.call.full")}</Notice>;
  if (message.kind === "text") return <Notice>{message.text}</Notice>;
  const notice = noticeOf(message.code);
  return (
    <Notice
      actions={
        notice.action && (
          <StepButton onClick={() => doStep(notice.action!)}>
            {noticeActionLabel(notice, t)}
          </StepButton>
        )
      }
    >
      {noticeText(notice, t)}
    </Notice>
  );
}

const MIC_TEXTS: Record<CallMicProblem, LocaleKeys> = {
  blocked: "studio.call.mic.blocked",
  missing: "studio.call.mic.missing",
  busy: "studio.call.mic.busy",
  gone: "studio.call.mic.gone",
  muted: "studio.call.mic.muted",
  failed: "studio.call.mic.failed",
};

/** A side that is silent, a call that seems over, a limit that is near. */
function SideNotices() {
  const t = useT();
  const { micProblem, you, others, othersProblem, silence, left } = useCall(
    useShallow((state) => ({
      micProblem: state.micProblem,
      you: sideProblem("you", state.you),
      others: sideProblem("others", state.others),
      othersProblem: state.othersProblem,
      silence: state.silence,
      left: minutesLeft(state.elapsedMs, state.longestMinutes),
    })),
  );
  const aside = useDesktopStore(speaksToSonolect);
  // Whether the call is over is the one question then: that both sides are
  // silent says the same.
  const asking = silence === "asking";
  return (
    <div className="studio-call-notices" role="status">
      {asking && (
        <Notice
          tone="plain"
          actions={
            <>
              <StepButton onClick={callGoesOn}>
                {t("studio.call.goesOn")}
              </StepButton>
              <button className="studio-button" onClick={() => void stopCall()}>
                {t("studio.call.stop")}
              </button>
            </>
          }
        >
          {t("studio.call.quiet")}
        </Notice>
      )}
      {left !== undefined && (
        <Notice
          tone="plain"
          actions={
            <StepButton onClick={() => openSetting("calls.longest")}>
              {t("studio.call.settings")}
            </StepButton>
          }
        >
          {t.count("studio.call.endsSoon", left)}
        </Notice>
      )}
      {micProblem ? (
        <Notice
          actions={
            <>
              {micProblem === "blocked" && (
                <StepButton onClick={() => doStep("openMicSettings")}>
                  {t("notice.action.openMicSettings")}
                </StepButton>
              )}
              <StepButton onClick={retryMicrophone}>
                {t("studio.call.tryAgain")}
              </StepButton>
            </>
          }
        >
          {t(MIC_TEXTS[micProblem])}
          {!othersProblem && ` ${t("studio.call.mic.othersGoOn")}`}
        </Notice>
      ) : aside ? (
        <Notice tone="plain">{t("studio.call.aside")}</Notice>
      ) : (
        you &&
        !asking && (
          <Notice
            actions={
              <StepButton onClick={() => openSetting("microphone")}>
                {t("notice.action.chooseMicrophone")}
              </StepButton>
            }
          >
            {t(`studio.call.mic.${you}`)}
          </Notice>
        )
      )}
      {othersProblem ? (
        <Notice>
          {t("studio.call.computer.problem", {
            reason: t.message(othersProblem),
          })}
        </Notice>
      ) : (
        others &&
        !asking && <Notice>{t(`studio.call.computer.${others}`)}</Notice>
      )}
    </div>
  );
}

/** The speech service both sides of a call would go to, if there is one. */
function useSpeechService(): ProviderId | undefined {
  const cloud = useDesktopStore((state) => state.privacyLevel === "cloud");
  const { provider } = useProviderStore((state) => state.preferences.stt);
  return usesSpeechService(cloud) && provider !== "local"
    ? provider
    : undefined;
}

function Agreement() {
  const t = useT();
  const service = useSpeechService();
  return (
    <section
      className="studio-card studio-call-agree"
      aria-labelledby="call-agree"
      onKeyDown={(event) => {
        if (event.key === "Escape") leaveAgreement();
      }}
    >
      <h2 id="call-agree">{t("studio.call.agreeTitle")}</h2>
      <p>{t("studio.call.agreeBody")}</p>
      {/* The others agree to that as well, or they do not. */}
      {service && (
        <p>{t("studio.call.goesOnline", { name: providerName(service) })}</p>
      )}
      <div className="studio-call-row">
        <button
          className="studio-button"
          autoFocus
          onClick={() => void startCall(true)}
        >
          {t("studio.call.agreeStart")}
        </button>
        <button className="studio-button ghost" onClick={leaveAgreement}>
          {t("studio.common.cancel")}
        </button>
      </div>
    </section>
  );
}

// ── Before a call ──────────────────────────────────────────────────────

/** Whether the sound of the computer can be recorded, once that is known. */
function useComputerSound(): boolean | undefined {
  const [available, setAvailable] = useState<boolean>();
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let gone = false;
    void nativeSystemAudio.available().then((answer) => {
      if (!gone) setAvailable(answer);
    });
    return () => {
      gone = true;
    };
  }, []);
  return available;
}

function BeforeACall() {
  const t = useT();
  const { longestCall } = useDictationSettings();
  const service = useSpeechService();
  const available = useComputerSound();
  return (
    <div className="studio-call-before">
      {!isTauriRuntime() && (
        <p className="studio-notice">{t("studio.call.preview")}</p>
      )}
      {available === false && (
        <Notice>
          {t(
            isMacPlatform()
              ? "studio.call.onMac"
              : isWindowsPlatform()
                ? "studio.call.noComputerSound"
                : "studio.call.onLinux",
          )}
        </Notice>
      )}
      <p>{t("studio.call.howTo")}</p>
      <ul>
        <li>
          {service
            ? t("studio.call.goesOnline", { name: providerName(service) })
            : t("studio.call.stays")}
        </li>
        <li>
          {t("studio.call.muteHint")} {t("studio.call.asideHint")}
        </li>
        <li>
          {t("studio.call.limit", {
            time: timeSpan(longestCall * 60_000, t.locale),
          })}{" "}
          <button className="studio-link" onClick={() => openSetting("calls")}>
            {t("studio.call.settings")}
          </button>
        </li>
      </ul>
    </div>
  );
}

const SHOWN_CALLS = 5;

function openInEditor(capture: SavedCapture) {
  useDesktopStore
    .getState()
    .openCapture({ ...capture, hlc: capture.hlc ?? null });
  open("transcribe");
}

function LastCalls({ calls }: { calls: SavedCapture[] }) {
  const t = useT();
  if (!calls.length) return null;
  const last = [...calls]
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, SHOWN_CALLS);
  return (
    <section className="studio-call-last" aria-labelledby="call-last">
      <h2 id="call-last">{t("studio.call.recent")}</h2>
      <ul>
        {last.map((capture) => (
          <li key={capture.id}>
            <button
              onClick={() =>
                // Without a text, the library offers to try again.
                capture.transcript ? openInEditor(capture) : open("library")
              }
            >
              <span>
                {capture.title ||
                  shownText(capture).slice(0, 160) ||
                  t("studio.call.untitled")}
              </span>
              <small>
                {new Date(capture.createdAtMs).toLocaleString(t.locale, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
                {" · "}
                {timeSpan(capture.durationMs, t.locale)}
              </small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── The text ───────────────────────────────────────────────────────────

const Turn = memo(function Turn({
  startMs,
  speaker,
  tone,
  text,
  provisional,
}: {
  startMs: number;
  speaker: string;
  /** Which of the colours of the speakers. */
  tone: number;
  text: string;
  /** How much of its end is still being spoken. */
  provisional: number;
}) {
  return (
    <li className={`studio-speaker speaker-${tone}`}>
      <time>{formatTimestamp(startMs)}</time>
      <div>
        <strong>{speaker}</strong>
        <p dir="auto">
          <LiveWords text={text} provisional={provisional} />
        </p>
      </div>
    </li>
  );
});

/** The first colour is the user's, also while only the others spoke. */
const toneOfOthers = (index: number) => 1 + (Math.max(0, index) % 5);

/** Further up than this, new text does not pull the page down. */
const NEAR_THE_END = 60;

function WhatIsSaid({ live }: { live: boolean }) {
  const t = useT();
  const { segments, spoken, incomplete } = useCall(
    useShallow((state) => ({
      segments: state.segments,
      spoken: state.open,
      incomplete: state.incomplete,
    })),
  );
  const turns = useMemo(() => callTurns(segments), [segments]);
  const nameOf = (track: CallTrack) => t(SIDE[track]);
  const others = useMemo(() => othersIn(turns), [turns]);
  const toneOf = (speaker: string, track: CallTrack | undefined) =>
    track === "you" ? 0 : toneOfOthers(others.indexOf(speaker));
  const shown = withSpoken(turns, spoken, nameOf);
  const box = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  return (
    <section className="studio-card studio-call-said">
      <h2 id="call-said">
        {t(live ? "studio.call.textTitle" : "studio.call.textAfter")}
      </h2>
      {!shown.length ? (
        <p className="studio-muted">
          {live
            ? t("studio.call.textEmpty")
            : incomplete
              ? t("studio.call.notWritten", {
                  action: t("studio.library.transcribeAgain"),
                })
              : t("studio.call.nobody")}
        </p>
      ) : (
        // While it grows, the newest text stays in view: the box is laid out
        // from its end. Not announced: it would talk into the call.
        <div
          ref={box}
          className={`studio-call-text ${live ? "live" : ""}`}
          role="region"
          aria-labelledby="call-said"
          tabIndex={0}
          onScroll={(event) =>
            setAway(live && event.currentTarget.scrollTop < -NEAR_THE_END)
          }
        >
          <ol>
            {shown.map((turn) => (
              <Turn
                key={turn.key}
                startMs={turn.startMs}
                speaker={turn.speaker || (turn.track ? nameOf(turn.track) : "")}
                tone={toneOf(turn.speaker, turn.track)}
                text={turn.text}
                provisional={turn.open ?? 0}
              />
            ))}
          </ol>
        </div>
      )}
      {away && live && (
        <button
          className="studio-button secondary studio-call-newest"
          onClick={() => box.current?.scrollTo({ top: 0 })}
        >
          <ArrowDown size={15} aria-hidden="true" />
          {t("studio.call.newest")}
        </button>
      )}
    </section>
  );
}

function Notes() {
  const t = useT();
  const notes = useCall((state) => state.notes);
  return (
    <section className="studio-card studio-call-notes">
      <h2>
        <label htmlFor="call-notes">{t("studio.call.notes")}</label>
      </h2>
      <textarea
        id="call-notes"
        value={notes}
        maxLength={100_000}
        placeholder={t("studio.call.notesPlaceholder")}
        aria-describedby="call-notes-hint"
        dir="auto"
        onChange={(event) => writeCallNotes(event.target.value)}
        onBlur={() => void keepNotes()}
      />
      <small id="call-notes-hint">{t("studio.call.notesHint")}</small>
    </section>
  );
}

// ── After a call ───────────────────────────────────────────────────────

/** What the call became, and where to go on with it. */
function SavedCall({ captures }: { captures: SavedCapture[] }) {
  const t = useT();
  const { captureId, elapsedMs } = useCall(
    useShallow((state) => ({
      captureId: state.captureId,
      elapsedMs: state.elapsedMs,
    })),
  );
  const saved = captures.find(({ id }) => id === captureId);
  return (
    <section className="studio-card studio-call-after">
      {saved?.title && <h2 dir="auto">{saved.title}</h2>}
      <p>
        {timeSpan(saved?.durationMs ?? elapsedMs, t.locale)}
        {saved &&
          ` · ${new Date(saved.createdAtMs).toLocaleString(t.locale, {
            dateStyle: "medium",
            timeStyle: "short",
          })}`}
      </p>
      <CallEvent />
      <Voices />
      <Names />
      <div className="studio-call-row">
        <button
          className="studio-button secondary"
          disabled={!saved?.transcript}
          onClick={() => saved && openInEditor(saved)}
        >
          {t("studio.library.openEditor")}
        </button>
        <button className="studio-button ghost" onClick={() => open("library")}>
          {t("studio.call.openLibrary")}
        </button>
      </div>
    </section>
  );
}

/** Whether the chosen text model reads on this computer, once it is known. */
function useReadsHere(): boolean | undefined {
  const { textSource, textAddress, textModel } = useDictationSettings();
  const [here, setHere] = useState<boolean>();
  useEffect(() => {
    let gone = false;
    setHere(undefined);
    if (textModel && isTauriRuntime())
      void readsHere(textModelFrom(useDictationSettings.getState())).then(
        (answer) => {
          if (!gone) setHere(answer);
        },
      );
    return () => {
      gone = true;
    };
  }, [textSource, textAddress, textModel]);
  return here;
}

/** A summary of who said what, with the notes of the user if they want. */
function Summary({ captures }: { captures: SavedCapture[] }) {
  const t = useT();
  const { captureId, segments, notes } = useCall(
    useShallow((state) => ({
      captureId: state.captureId,
      segments: state.segments,
      notes: state.notes,
    })),
  );
  const here = useReadsHere();
  // Notes are the user's own: they go nowhere else unless the user says so.
  const [chosen, setChosen] = useState<boolean>();
  const withNotes = chosen ?? here === true;
  const written = notes.trim();
  const capture = captures.find(({ id }) => id === captureId);
  const player = useCapturePlayer();
  const named = useMemo(() => {
    // As the page shows it: who has no name goes by the side.
    const told = segments.map((segment) =>
      segment.speaker?.trim() || !segment.track
        ? segment
        : { ...segment, speaker: t(SIDE[segment.track]) },
    );
    const said = transcriptClipboard(segmentsToText(told), told).text;
    return written && withNotes
      ? `${said}\n\n${t("studio.call.notes")}\n${written}`
      : said;
  }, [segments, written, withNotes, t]);
  if (!segments.length) return null;
  return (
    <StudioSummary
      key={captureId}
      text={captureId}
      id={captureId}
      title={capture?.title}
      transcript={named}
      said={segmentsToText(segments)}
      capture={capture}
      onPlay={
        capture && capture.hasAudio !== false
          ? (atMs) => void player.play(capture.id, atMs)
          : undefined
      }
    >
      {written && (
        <StudioOption
          title={t("studio.call.summaryNotes")}
          effect={t(
            here === false
              ? "studio.call.summaryNotes.away"
              : "studio.call.summaryNotes.effect",
          )}
          checked={withNotes}
          onChange={setChosen}
        />
      )}
      {player.error && (
        <p className="studio-notice" role="status">
          {player.error}
        </p>
      )}
    </StudioSummary>
  );
}

/** The name of a voice. A name that could not be given is taken back. */
function VoiceName({
  name,
  tone,
  listId,
  onProblem,
}: {
  name: string;
  tone: number;
  listId: string;
  onProblem: (problem: string) => void;
}) {
  const t = useT();
  const [tries, setTries] = useState(0);
  return (
    <li className={`studio-speaker speaker-${tone}`}>
      <span className="studio-speaker-swatch" aria-hidden="true" />
      <SpeakerField
        key={tries}
        value={name}
        label={t("studio.speakers.rename", { name })}
        listId={listId}
        onCommit={(to) => {
          onProblem("");
          void nameVoice(name, to)
            .catch((error: Error) => onProblem(error.message))
            .finally(() => setTries((tries) => tries + 1));
        }}
      />
    </li>
  );
}

/**
 * A name for each voice of the others. Who is invited is suggested, but which
 * voice is whose only the user can know.
 */
function Names() {
  const t = useT();
  const { captureId, segments } = useCall(
    useShallow(({ captureId, segments }) => ({ captureId, segments })),
  );
  const invited = useCallCalendar((state) => state.chosen?.people);
  // Its text there can be newer, and is saved from there.
  const elsewhere = useDesktopStore(() => inEditor(captureId));
  const [problem, setProblem] = useState("");
  const [titleId, listId] = [useId(), useId()];
  const others = useMemo(() => othersIn(callTurns(segments)), [segments]);
  if (!others.length || elsewhere) return null;
  return (
    <div className="studio-call-names" role="group" aria-labelledby={titleId}>
      <strong id={titleId}>{t("studio.call.names")}</strong>
      <ul>
        {others.map((name, index) => (
          <VoiceName
            // Not its name: the next field keeps the focus when that changes.
            key={index}
            name={name}
            tone={toneOfOthers(index)}
            listId={listId}
            onProblem={setProblem}
          />
        ))}
      </ul>
      <datalist id={listId}>
        {invited?.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {invited?.length ? <p>{t("studio.call.names.invited")}</p> : null}
      <p role="status">{problem}</p>
    </div>
  );
}

/** Telling the voices of the others apart, once the call is over. */
function Voices() {
  const t = useT();
  const { current } = useCallVoices();
  const box = useFocusFollows(useCallVoices, voiceStepOf, current.step);
  // Once the names were saved in the editor, they are in the call.
  const named = useCall(
    ({ segments }) =>
      new Set(
        segments.flatMap(({ track, speaker }) =>
          track === "others" ? [speaker] : [],
        ),
      ).size > 1,
  );
  if (current.step === "none") return null;
  return (
    <div className="studio-call-voices" role="status" ref={box}>
      {current.step === "offer" ? (
        <>
          <p>
            {current.problem ??
              (current.partialBytes
                ? pausedText(t, current.partialBytes, current.sizeBytes)
                : t("studio.call.voicesOffer", {
                    size: sizeOf(current.sizeBytes, t.locale),
                  }))}
          </p>
          <button
            className="studio-button secondary"
            data-next
            onClick={() => void getVoicesModel()}
          >
            {current.partialBytes
              ? t("studio.modelDownload.continue")
              : t("studio.call.voicesGet")}
          </button>
        </>
      ) : current.step === "downloading" || current.step === "listening" ? (
        <>
          {/* Listening begins by itself: the focus goes to its text, for a key
              pressed at that moment should not cancel it. */}
          <p
            {...(current.step === "listening" && {
              tabIndex: -1,
              "data-next": true,
            })}
          >
            {t(
              current.step === "downloading"
                ? "studio.call.voicesDownloading"
                : "studio.call.voicesListening",
              { percent: Math.round(current.percent) },
            )}
            {current.step === "downloading" && <SpeakerModelPace />}
          </p>
          <progress
            className="studio-progress"
            max={100}
            value={current.percent}
            aria-hidden="true"
          />
          <div className="studio-editor-actions">
            {current.step === "downloading" && (
              <button
                className="studio-link"
                data-next
                onClick={() => void stopSpeakerModel(true)}
              >
                {t("studio.modelDownload.pause")}
              </button>
            )}
            <button
              className="studio-link"
              onClick={() =>
                void (current.step === "downloading"
                  ? stopSpeakerModel(false)
                  : stopVoices())
              }
            >
              {t("studio.common.cancel")}
            </button>
          </div>
        </>
      ) : (
        <p tabIndex={-1} data-next>
          {current.step === "failed"
            ? current.problem
            : current.inEditor && !named
              ? t("studio.call.voicesInEditor")
              : current.voices
                ? t.count("studio.call.voicesFound", current.voices)
                : t("studio.call.voicesNone")}
        </p>
      )}
    </div>
  );
}
