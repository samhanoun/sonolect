import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AudioLines,
  BookOpen,
  ChartNoAxesColumn,
  Command,
  FileAudio,
  Folder,
  LayoutDashboard,
  Mic,
  NotebookPen,
  Phone,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  Quote,
  WandSparkles,
} from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import {
  addedNow,
  keepDictating,
  subscribeMicLevel,
  useDesktopStore,
  type ViewId,
} from "../store/appStore";
import { useProviderStore, setProviderMode } from "../providerSettings";
import { useT, type LocaleKeys } from "../i18n";
import {
  isMacPlatform,
  isTauriRuntime,
  isWindowsPlatform,
} from "../desktopNative";
import {
  TRANSCRIBING_TIMER_DELAY_MS,
  compactAccelerator,
  isDictation,
  liveTail,
  pushLevel,
} from "../dictationBubble";
import {
  doNoticeAction,
  noticeActionLabel,
  noticeInBar,
  noticeText,
  useDictationNotice,
} from "../dictationNotices";
import { formatTimestamp } from "../lib/format";
import { liveTextOf } from "../liveText";
import { followLibrary } from "../callStore";
import { followFiles } from "../fileQueue";
import { useFirstRun, useFirstStart } from "../firstRun";
import { shortcutKeyNames } from "../shortcuts";
import { LiveWords } from "./LiveWords";
import { FileDropCover } from "./StudioFileQueue";
import StudioModels from "./StudioModels";
import { StudioFirstRun } from "./StudioFirstRun";
import { StudioPalette } from "./StudioPalette";
import {
  StudioOverview,
  StudioTranscribe,
  StudioSettings,
} from "./StudioWorkbench";
import { StudioCall } from "./StudioCall";
import { StudioInsights } from "./StudioInsights";
import { StudioLibrary, useSavedCaptures } from "./StudioLibrary";
import { StudioScratchpad } from "./StudioScratchpad";
import { StudioSpeech } from "./StudioSpeech";
import { StudioTransforms } from "./StudioTransforms";
import { SidebarVersion, UpdateNotice } from "./StudioUpdates";
import { TransformShortcut } from "./TransformShortcut";
import { StudioVocabulary } from "./StudioVocabulary";
import { MiniPlayer } from "./reader/MiniPlayer";
import { useReaderStore } from "../reader/readerStore";
import "../studio.css";
import "../studio-night.css";
import "../studio-day.css";
import "../styles/dock.css";
import "../styles/own-program.css";
import "../styles/paste.css";
import "../styles/library.css";
import "../styles/textai.css";
import "../styles/reader.css";
import "../styles/readable.css";

type NavigationGroup = "workspace" | "personalize";
const navigation: {
  id: ViewId;
  label: LocaleKeys;
  Icon: typeof Mic;
  group: NavigationGroup;
}[] = [
  {
    id: "home",
    label: "studio.nav.home",
    Icon: LayoutDashboard,
    group: "workspace",
  },
  {
    id: "transcribe",
    label: "studio.nav.transcribe",
    Icon: AudioLines,
    group: "workspace",
  },
  {
    id: "meeting",
    label: "studio.nav.calls",
    Icon: Phone,
    group: "workspace",
  },
  {
    id: "speech",
    label: "studio.nav.speech",
    Icon: Volume2,
    group: "workspace",
  },
  {
    id: "library",
    label: "studio.nav.library",
    Icon: Folder,
    group: "workspace",
  },
  {
    id: "notes",
    label: "studio.nav.notes",
    Icon: NotebookPen,
    group: "workspace",
  },
  {
    id: "insights",
    label: "studio.nav.insights",
    Icon: ChartNoAxesColumn,
    group: "workspace",
  },
  {
    id: "dictionary",
    label: "studio.nav.dictionary",
    Icon: BookOpen,
    group: "personalize",
  },
  {
    id: "snippets",
    label: "studio.nav.snippets",
    Icon: Quote,
    group: "personalize",
  },
  {
    id: "transforms",
    label: "nav.transforms",
    Icon: WandSparkles,
    group: "personalize",
  },
  {
    id: "models",
    label: "studio.nav.models",
    Icon: SlidersHorizontal,
    group: "personalize",
  },
  {
    id: "settings",
    label: "studio.nav.settings",
    Icon: Settings2,
    group: "personalize",
  },
];
const navigationGroups: { id: NavigationGroup; label: LocaleKeys }[] = [
  { id: "workspace", label: "studio.group.workspace" },
  { id: "personalize", label: "studio.group.personalize" },
];
/** The dock has room for a line or two of live text. */
const DOCK_LIVE_MAX = 120;
const DOCK_LEVELS = 5;

/** How long something has been running, ticking once a second. */
function useElapsedMs(running: boolean) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!running) return;
    const startedAt = Date.now();
    const timer = setInterval(() => setElapsed(Date.now() - startedAt), 1000);
    return () => {
      clearInterval(timer);
      setElapsed(0);
    };
  }, [running]);
  return elapsed;
}

/** How loud it is now: one sees that one is heard. */
function DockLevel() {
  const [levels, setLevels] = useState<number[]>([]);
  useEffect(
    () =>
      subscribeMicLevel((level) =>
        setLevels((before) => pushLevel(before, level, DOCK_LEVELS)),
      ),
    [],
  );
  return (
    // Not announced: it changes all the time.
    <span className="studio-dock-level" aria-hidden="true">
      {Array.from({ length: DOCK_LEVELS }, (_, place) => (
        <i
          key={place}
          style={
            {
              "--level": levels.at(place - DOCK_LEVELS) ?? 0,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
}

function RecordingDock() {
  const {
    recordingState,
    voiceError,
    liveText,
    liveOpen,
    captureSource,
    dictationSource,
    startCancelled,
    added,
  } = useDesktopStore(
    useShallow((state) => ({
      recordingState: state.recordingState,
      voiceError: state.voiceError,
      liveText: liveTextOf(state),
      liveOpen: state.liveOpen,
      captureSource: state.captureSource,
      dictationSource: state.dictationSource,
      startCancelled: state.startCancelled,
      added: state.recordingState === "completed" && addedNow(state).length > 0,
    })),
  );
  const {
    toggleRecording,
    cancelVoiceCapture,
    resetVoiceCapture,
    setActiveView,
    startTextWithAdded,
  } = useDesktopStore.getState();
  const notice = noticeInBar(
    useDictationNotice((state) => state.notice),
    recordingState,
  );
  const t = useT();
  // Only a recording started here can take the computer's sound.
  const listening =
    captureSource === "system" && dictationSource === "app" && isTauriRuntime()
      ? "studio.dock.recordingSystem"
      : "studio.dock.listening";
  const elapsed = useElapsedMs(recordingState === "recording");
  const processingFor = useElapsedMs(recordingState === "uploading");
  if (recordingState === "idle") return null;
  const starting = recordingState === "requesting-permission";
  const processing = recordingState === "uploading";
  const lasting = processing && processingFor >= TRANSCRIBING_TIMER_DELAY_MS;
  const clock =
    recordingState === "recording" ? elapsed : lasting ? processingFor : null;
  // Cancelling a transcription deletes its audio: offered for a dictation, as
  // in the bubble, and never for a recording made here. Only after a moment:
  // the button takes the place of Stop, and a double click there must not
  // delete what was just said.
  const cancellable = starting || (lasting && isDictation(dictationSource));
  return (
    <div className="studio-recording-dock" role="status">
      <span
        className={`studio-live-dot ${recordingState === "recording" ? "live" : ""}`}
      />
      {recordingState === "recording" ? (
        <DockLevel />
      ) : (
        <AudioLines size={24} />
      )}
      <span>
        <span>
          {recordingState === "recording"
            ? t(listening)
            : starting
              ? t("studio.dock.starting")
              : processing
                ? t("studio.dock.processing")
                : recordingState === "error"
                  ? t("studio.dock.error")
                  : t("studio.dock.ready")}
          {clock !== null && (
            // Not announced: it changes every second.
            <span aria-hidden="true"> {formatTimestamp(clock)}</span>
          )}
        </span>
        {voiceError && <small>{t.message(voiceError)}</small>}
        {added && <small>{t("studio.dock.added")}</small>}
        {notice && (
          <small className="studio-dock-notice">{noticeText(notice, t)}</small>
        )}
        {liveText && (recordingState === "recording" || processing) && (
          // Not announced: the dock is a status region and this changes
          // every few seconds. The finished transcript is what gets read.
          <small className="studio-dock-live" aria-hidden="true">
            <LiveWords
              text={liveTail(liveText, DOCK_LIVE_MAX)}
              provisional={liveOpen.length}
            />
          </small>
        )}
      </span>
      {notice?.action && (
        <button
          className="studio-dock-help"
          onClick={() =>
            void doNoticeAction(notice.action!, {
              open: setActiveView,
              goOn: keepDictating,
            })
          }
        >
          {noticeActionLabel(notice, t)}
        </button>
      )}
      {added && (
        <button
          className="studio-dock-help"
          onClick={() => {
            startTextWithAdded();
            setActiveView("transcribe");
          }}
        >
          {t("studio.dock.newText")}
        </button>
      )}
      {recordingState === "recording" ? (
        <button onClick={() => toggleRecording()}>
          {t("studio.dock.stop")}
        </button>
      ) : cancellable ? (
        // A start that was cancelled ends once the microphone has answered.
        <button onClick={() => cancelVoiceCapture()} disabled={startCancelled}>
          {t("studio.dock.cancel")}
        </button>
      ) : (
        !processing && (
          <button onClick={resetVoiceCapture}>
            {t("studio.dock.dismiss")}
          </button>
        )
      )}
    </div>
  );
}
/** The first steps have the window for themselves. */
function FirstRunShell() {
  const practising = useFirstRun((state) => state.step === "practice");
  const source = useDesktopStore((state) => state.dictationSource);
  // It has no player to stop a book with, and the practice would record it.
  useEffect(() => useReaderStore.getState().pause(), []);
  return (
    <div className="studio-shell">
      <StudioFirstRun />
      {/* A dictation to practise is followed where its text lands. */}
      {!(practising && isDictation(source)) && <RecordingDock />}
      <StudioNotices />
    </div>
  );
}

/**
 * Short notices from anywhere in the app: a failed shortcut registration,
 * a microphone that was replaced by the default one. The region is always
 * there, so a screen reader announces a notice when one appears.
 */
function StudioNotices() {
  const toasts = useDesktopStore((state) => state.toasts);
  const t = useT();
  return (
    <div className="studio-notices" role="status">
      {toasts.map((toast) => (
        <p key={toast.id}>{t.message(toast.message)}</p>
      ))}
    </div>
  );
}
export default function StudioShell() {
  // Not the whole store: this draws the open page again, and the transcript
  // changes on every key press.
  const main = useRef<HTMLElement>(null);
  const { activeView, privacyLevel, recordingState, shortcuts } =
    useDesktopStore(
      useShallow((state) => ({
        activeView: state.activeView,
        privacyLevel: state.privacyLevel,
        recordingState: state.recordingState,
        shortcuts: state.shortcuts,
      })),
    );
  const { setActiveView, setPrivacyLevel, setCommandOpen, toggleRecording } =
    useDesktopStore.getState();
  const t = useT();
  const { captures, loaded, refresh, error } = useSavedCaptures();
  useEffect(() => followLibrary(captures), [captures]);
  // A long library would leave the next page scrolled to its middle.
  useLayoutEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [activeView]);
  const deciding = useFirstStart();
  const refreshKeyStatus = useProviderStore((s) => s.refreshKeyStatus);
  useEffect(() => {
    void refreshKeyStatus();
  }, [refreshKeyStatus]);
  useEffect(() => {
    void setProviderMode(privacyLevel === "cloud").catch(() => undefined);
  }, [privacyLevel]);
  useEffect(() => {
    if (!isTauriRuntime()) return;
    return followFiles((taken, others) => {
      const { activeView, addToast } = useDesktopStore.getState();
      if (taken) setActiveView("transcribe");
      // A page of its own may take other files.
      else if (others && activeView === "transcribe")
        addToast("toast.filesNotMedia");
    });
  }, [setActiveView]);
  const pages: Partial<Record<ViewId, React.ReactNode>> = {
    home: <StudioOverview captures={captures} loaded={loaded} />,
    transcribe: <StudioTranscribe captures={captures} onSaved={refresh} />,
    meeting: <StudioCall captures={captures} />,
    speech: <StudioSpeech />,
    library: (
      <StudioLibrary captures={captures} refresh={refresh} error={error} />
    ),
    notes: <StudioScratchpad />,
    insights: <StudioInsights captures={captures} />,
    dictionary: <StudioVocabulary />,
    snippets: <StudioVocabulary snippets />,
    transforms: (
      <StudioTransforms
        // The selection of another app is only read on Windows.
        {...(isTauriRuntime() && isWindowsPlatform()
          ? {
              shortcutFor: (id, name) => (
                <TransformShortcut key={id} id={id} name={name} />
              ),
            }
          : {})}
      />
    ),
    models: <StudioModels />,
    settings: <StudioSettings onLibraryChanged={refresh} />,
  };
  // A moment on the very first start, and only then.
  if (deciding) return <div className="studio-shell" aria-busy="true" />;
  if (activeView === "onboarding") return <FirstRunShell />;
  return (
    <div className="studio-shell">
      <aside className="studio-sidebar">
        <div className="studio-brand">
          sonolect<span>.</span>
          <small>{t("studio.brand.tagline")}</small>
        </div>
        <button
          className="studio-new-recording"
          onClick={() => {
            setActiveView("transcribe");
            toggleRecording();
          }}
          disabled={
            recordingState === "uploading" ||
            recordingState === "requesting-permission"
          }
        >
          <Mic size={18} />
          {recordingState === "recording"
            ? t("studio.dictation.stop")
            : t("studio.dictation.new")}
          <kbd>
            {compactAccelerator(
              shortcuts.toggle,
              isMacPlatform(),
              shortcutKeyNames(t),
            )}
          </kbd>
        </button>
        {navigationGroups.map((group) => (
          <div className="studio-nav-group" key={group.id}>
            <p>{t(group.label)}</p>
            <nav aria-label={t(group.label)}>
              {navigation
                .filter((item) => item.group === group.id)
                .map(({ id, label, Icon }) => (
                  <button
                    className={activeView === id ? "active" : ""}
                    aria-current={activeView === id ? "page" : undefined}
                    data-view={id}
                    key={id}
                    onClick={() => setActiveView(id)}
                  >
                    <Icon size={18} />
                    {t(label)}
                    {activeView === id && <span aria-hidden="true">•</span>}
                  </button>
                ))}
            </nav>
          </div>
        ))}
        <div className="studio-sidebar-bottom">
          <div className="studio-sidebar-policy">
            <span>
              <i />
              {privacyLevel === "local"
                ? t("studio.mode.localProcessing")
                : t("studio.mode.cloud")}
            </span>
            <p>
              {privacyLevel === "local"
                ? t("studio.mode.localHint")
                : t("studio.mode.cloudHint")}
            </p>
          </div>
          <SidebarVersion />
        </div>
      </aside>
      <div className="studio-column">
        <UpdateNotice />
        <main ref={main} className="studio-main">
          <header className="studio-topbar">
            <div>
              <small>{t("studio.group.workspace")}</small> <span>/</span>
              <strong>
                {t(
                  navigation.find((item) => item.id === activeView)?.label ??
                    "studio.nav.settings",
                )}
              </strong>
            </div>
            <div className="studio-topbar-actions">
              <label className="studio-mode-control">
                <ShieldCheck size={16} />
                <select
                  aria-label={t("studio.mode.label")}
                  value={privacyLevel}
                  onChange={(event) =>
                    setPrivacyLevel(event.target.value as "local" | "cloud")
                  }
                >
                  <option value="local">{t("studio.mode.local")}</option>
                  <option value="cloud">{t("studio.mode.cloud")}</option>
                </select>
              </label>
              <button
                className="studio-search-button"
                onClick={() => setCommandOpen(true)}
                aria-label={t("studio.topbar.search")}
              >
                <Search size={17} />
                <kbd>
                  {compactAccelerator(
                    shortcuts.commandPalette,
                    isMacPlatform(),
                    shortcutKeyNames(t),
                  )}
                </kbd>
              </button>
            </div>
          </header>
          {pages[activeView] || pages.home}
        </main>
      </div>
      <RecordingDock />
      <MiniPlayer />
      <FileDropCover />
      <StudioNotices />
      <StudioPalette pages={navigation} captures={captures} />
    </div>
  );
}
