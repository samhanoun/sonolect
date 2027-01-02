import { Fragment, useEffect, useMemo, useRef } from "react";
import {
  AudioLines,
  FileAudio,
  MessageSquareText,
  Mic,
  NotebookPen,
  Phone,
  RotateCcw,
  Square,
  Volume2,
  Cpu,
} from "lucide-react";
import { openAssistant } from "../assistantBridge";
import { loadCaptureFormat, type SavedCapture } from "../captureStorage";
import { isMacPlatform, isTauriRuntime } from "../desktopNative";
import { useDictationSettings } from "../dictationSettings";
import { displayAccelerator } from "../dictationBubble";
import { useT, type LocaleKeys, type Translator } from "../i18n";
import { buildInsights, countWords } from "../insights";
import { timeSpan } from "../lib/format";
import { askForCapture, askForFilter } from "../libraryAsked";
import { captureKind, groupByDay, shownText } from "../libraryView";
import { openGroup } from "../settingsPage";
import { combinationsOf, shortcutKeyNames } from "../shortcuts";
import {
  subscribeMicLevel,
  useDesktopStore,
  type ViewId,
} from "../store/appStore";
import { useUsage } from "../usage";
import { FirstStepsReminder } from "./StudioFirstRun";
import { KIND_NAMES, dayName } from "./StudioLibrary";
import { UpdateQuestion } from "./StudioUpdates";
import { VoicePath } from "./StudioVoicePath";
import { useServiceHears } from "./useSpeechModel";
import "../styles/home.css";

const SIGNAL_BARS = [
  18, 30, 44, 26, 58, 72, 40, 64, 86, 52, 70, 94, 62, 80, 48, 90, 66, 76, 42,
  60, 84, 50, 68, 36, 56, 74, 32, 46, 24, 38, 20, 28,
];

/** The voice itself: the bars come alive while Sonolect listens. */
function Signal() {
  const bars = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The bars follow the microphone: they rise at once and fall slowly, so
    // a pause between words does not flatten them. Without levels (no meter
    // in this webview) they keep their own movement.
    let shown = 0;
    const unsubscribe = subscribeMicLevel((level) => {
      shown = Math.max(level, shown * 0.85);
      bars.current?.style.setProperty(
        "--signal-level",
        (0.2 + 0.8 * shown).toFixed(2),
      );
    });
    const element = bars.current;
    return () => {
      unsubscribe();
      element?.style.removeProperty("--signal-level");
    };
  }, []);
  return (
    <div className="studio-signal-bars" ref={bars} aria-hidden="true">
      {SIGNAL_BARS.map((height, index) => (
        <i
          key={index}
          style={{
            height: `${height}%`,
            animationDelay: `${(index % 8) * 90}ms`,
          }}
        />
      ))}
    </div>
  );
}

/** A sentence with the keys in it, each drawn as a key. */
function WithKeys({ text, keys }: { text: LocaleKeys; keys: string[] }) {
  const t = useT();
  const [before, after = ""] = t(text, { keys: "\n" }).split("\n");
  return (
    <>
      {before}
      {keys.map((key) => (
        <Fragment key={key}>
          <kbd>{key}</kbd>{" "}
        </Fragment>
      ))}
      {after.trimStart()}
    </>
  );
}

/** Where a dictation begins: how to, what is heard, and the way it takes. */
function Console() {
  const t = useT();
  const state = useDesktopStore((store) => store.recordingState);
  const shortcuts = useDesktopStore((store) => store.shortcuts);
  const shortcutStates = useDesktopStore((store) => store.shortcutStates);
  const isService = useServiceHears();
  const { setActiveView, toggleRecording } = useDesktopStore.getState();
  const live = state === "recording";
  const mac = isMacPlatform();
  const names = shortcutKeyNames(t);
  const keysOf = (accelerator: string) =>
    displayAccelerator(accelerator, mac, names)
      .split(mac ? " " : "+")
      .filter(Boolean);
  /** The first combination that no other app has. */
  const works = (action: "pushToTalk" | "toggle") =>
    combinationsOf(shortcuts, action).find(
      (one) => one && (shortcutStates[one] ?? "works") === "works",
    );
  // Only the app hears that a key is held.
  const held = isTauriRuntime() ? works("pushToTalk") : undefined;
  const pressed = works("toggle");
  const isHigh = isTauriRuntime() && loadCaptureFormat() === "hq";
  return (
    <section
      className={`studio-console ${live ? "live" : ""}`}
      aria-label={t("studio.home.console")}
    >
      <div
        className={`studio-console-screen studio-signal ${live ? "live" : ""}`}
      >
        <p className="studio-signal-head">
          <span className="studio-signal-dot" />
          <span>
            {t(live ? "studio.signal.listening" : "studio.signal.ready")}
          </span>
          <span className="studio-signal-meta">
            {/* With a speech service, the sound does not stay here. */}
            {isService
              ? isHigh
                ? t("studio.signal.formatHigh")
                : "16 kHz · mono"
              : t(isHigh ? "studio.signal.metaHigh" : "studio.signal.meta")}
          </span>
        </p>
        <Signal />
        <div className="studio-console-say">
          <h2>
            {live ? (
              t("studio.dock.listening")
            ) : held || pressed ? (
              <WithKeys
                text={held ? "studio.home.hold" : "studio.home.press"}
                keys={keysOf(held ?? pressed ?? "")}
              />
            ) : (
              t("studio.home.noKeys")
            )}
          </h2>
          <button
            type="button"
            className="studio-button lime"
            onClick={() => {
              setActiveView("transcribe");
              toggleRecording();
            }}
          >
            {live ? <Square size={15} /> : <Mic size={17} />}
            {t(live ? "studio.dictation.stop" : "studio.dictation.start")}
            {pressed && <kbd>{keysOf(pressed).join(" ")}</kbd>}
          </button>
          {!live && (
            <button
              type="button"
              className="studio-button ghost"
              onClick={() => {
                openGroup("shortcuts");
                setActiveView("settings");
              }}
            >
              {t("studio.home.keys")}
            </button>
          )}
        </div>
      </div>
      <VoicePath />
    </section>
  );
}

const TOOLS: readonly { view: ViewId; text: LocaleKeys; Icon: typeof Mic }[] = [
  { view: "transcribe", text: "studio.home.file", Icon: FileAudio },
  { view: "meeting", text: "studio.home.call", Icon: Phone },
  { view: "speech", text: "studio.home.listen", Icon: Volume2 },
  { view: "notes", text: "studio.home.note", Icon: NotebookPen },
  { view: "models", text: "studio.nav.models", Icon: Cpu },
];

function Tools() {
  const t = useT();
  const setActiveView = useDesktopStore((state) => state.setActiveView);
  return (
    <div className="studio-home-tools">
      {TOOLS.map(({ view, text, Icon }) => (
        <button key={view} type="button" onClick={() => setActiveView(view)}>
          <Icon size={19} />
          <span>{t(text)}</span>
        </button>
      ))}
      {isTauriRuntime() && (
        <button type="button" onClick={openAssistant}>
          <MessageSquareText size={19} />
          <span>{t("studio.home.ask")}</span>
        </button>
      )}
    </div>
  );
}

const KIND_ICONS = {
  dictation: Mic,
  recording: AudioLines,
  call: Phone,
  file: FileAudio,
} as const;

/** How many of the newest there are. The rest is in the library. */
const NEWEST = 8;

function whereFrom(capture: SavedCapture, t: Translator): string {
  const kind = captureKind(capture);
  if (kind === "dictation") return capture.app ?? "";
  return [
    capture.kind && t(KIND_NAMES[kind]),
    capture.durationMs > 0 && timeSpan(capture.durationMs, t.locale),
  ]
    .filter(Boolean)
    .join(", ");
}

function Newest({ captures }: { captures: readonly SavedCapture[] }) {
  const t = useT();
  const setActiveView = useDesktopStore((state) => state.setActiveView);
  const days = useMemo(
    () =>
      groupByDay(
        [...captures]
          .sort((one, other) => other.createdAtMs - one.createdAtMs)
          .slice(0, NEWEST),
      ),
    [captures],
  );
  const all = (
    <button
      type="button"
      className="studio-link"
      onClick={() => setActiveView("library")}
    >
      {t("studio.home.all")}
    </button>
  );
  if (!days.length)
    return (
      <div className="studio-empty compact">
        <FileAudio size={25} />
        <p>{t("studio.overview.empty")}</p>
        {all}
      </div>
    );
  return days.map((day, index) => (
    <section key={day.key} aria-label={dayName(day, t)}>
      <div className="studio-home-day">
        <h3>{dayName(day, t)}</h3>
        {index === 0 && all}
      </div>
      <ul className="studio-home-feed">
        {day.captures.map((capture) => {
          const Icon = KIND_ICONS[captureKind(capture)];
          const text = capture.title || shownText(capture).slice(0, 160);
          const isFailed = !capture.transcript;
          return (
            <li key={capture.id}>
              <button
                type="button"
                onClick={() => {
                  askForCapture(capture.id);
                  setActiveView("library");
                }}
              >
                <time dateTime={new Date(capture.createdAtMs).toISOString()}>
                  {new Date(capture.createdAtMs).toLocaleTimeString(t.locale, {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
                <Icon size={16} />
                <span className={text ? "" : "failed"}>
                  {text || t("studio.dock.error")}
                </span>
                {/* One with a name says here that it has no text. */}
                <small className={isFailed && text ? "failed" : ""}>
                  {isFailed && text
                    ? t("studio.dock.error")
                    : whereFrom(capture, t)}
                </small>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  ));
}

/** What was dictated this week, and what there is in all. */
function Figures({ captures }: { captures: SavedCapture[] }) {
  const t = useT();
  const setActiveView = useDesktopStore((state) => state.setActiveView);
  const typingSpeed = useDictationSettings((state) => state.typingSpeed);
  const usage = useUsage((state) => state.usage);
  const week = useMemo(
    () => buildInsights(captures, { period: 7, typingSpeed, usage }),
    [captures, typingSpeed, usage],
  );
  const words = useMemo(
    () =>
      captures.reduce(
        (count, { transcript }) => count + countWords(transcript ?? ""),
        0,
      ),
    [captures],
  );
  const failed = captures.filter(({ error }) => error).length;
  const most = Math.max(1, ...week.days.map((day) => day.words));
  const number = (value: number) => value.toLocaleString(t.locale);
  return (
    <aside className="studio-home-figures" aria-label={t("studio.home.week")}>
      <h3>{t("studio.home.week")}</h3>
      <div
        className="studio-home-week"
        role="img"
        aria-label={week.days
          .map(
            (day) =>
              `${new Date(day.atMs).toLocaleDateString(t.locale, { weekday: "long" })} ${number(day.words)}`,
          )
          .join(", ")}
      >
        {week.days.map((day) => (
          <i
            key={day.atMs}
            title={`${new Date(day.atMs).toLocaleDateString(t.locale, { weekday: "long" })}: ${number(day.words)}`}
            style={{ height: `${Math.max(4, (100 * day.words) / most)}%` }}
          />
        ))}
      </div>
      <dl>
        <div>
          <dt>{t("studio.home.weekWords")}</dt>
          <dd>{number(week.words)}</dd>
        </div>
        <div>
          <dt>{t("studio.home.weekSaved")}</dt>
          <dd>{timeSpan(week.savedMs, t.locale)}</dd>
        </div>
      </dl>
      <button
        type="button"
        className="studio-link"
        onClick={() => setActiveView("insights")}
      >
        {t("studio.home.insights")}
      </button>
      <h3>{t("studio.nav.library")}</h3>
      <dl className="small">
        <div>
          <dt>{t("studio.overview.statRecordings")}</dt>
          <dd>{number(captures.length)}</dd>
        </div>
        <div>
          <dt>{t("studio.overview.statWords")}</dt>
          <dd>{number(words)}</dd>
        </div>
        <div>
          <dt>{t("studio.overview.statRetry")}</dt>
          <dd>{number(failed)}</dd>
        </div>
      </dl>
      {failed > 0 && (
        <button
          type="button"
          className="studio-button secondary"
          onClick={() => {
            askForFilter("failed");
            setActiveView("library");
          }}
        >
          <RotateCcw size={15} />
          {t("studio.home.retry")}
        </button>
      )}
    </aside>
  );
}

export function StudioHome({
  captures,
  loaded,
}: {
  captures: SavedCapture[];
  loaded: boolean;
}) {
  const t = useT();
  return (
    <div className="studio-page studio-home">
      <h1 className="studio-heard">{t("studio.nav.home")}</h1>
      <UpdateQuestion recordings={captures.length} />
      {loaded && <FirstStepsReminder recordings={captures.length} />}
      <Console />
      <Tools />
      <div className="studio-home-columns">
        <div>
          <h2 className="studio-heard">{t("studio.overview.recent")}</h2>
          <Newest captures={captures} />
        </div>
        <Figures captures={captures} />
      </div>
    </div>
  );
}
