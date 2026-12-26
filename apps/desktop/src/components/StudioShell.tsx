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
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  Quote,
  X,
  WandSparkles,
} from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useDesktopStore, type ViewId } from "../store/appStore";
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
} from "../dictationBubble";
import { formatTimestamp } from "../lib/format";
import { followFiles } from "../fileQueue";
import { shortcutKeyNames } from "../shortcuts";
import { FileDropCover } from "./StudioFileQueue";
import StudioModels from "./StudioModels";
import {
  StudioOverview,
  StudioTranscribe,
  StudioSettings,
} from "./StudioWorkbench";
import { StudioInsights } from "./StudioInsights";
import { StudioLibrary, useSavedCaptures } from "./StudioLibrary";
import { StudioScratchpad } from "./StudioScratchpad";
import { StudioSpeech } from "./StudioSpeech";
import { StudioTransforms } from "./StudioTransforms";
import { TransformShortcut } from "./TransformShortcut";
import { StudioVocabulary } from "./StudioVocabulary";
import "../studio.css";
import "../studio-night.css";
import "../studio-day.css";
import "../styles/paste.css";
import "../styles/library.css";
import "../styles/textai.css";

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
function QuickNavigation() {
  const commandOpen = useDesktopStore((state) => state.commandOpen);
  // Actions never change: no render for them.
  const { setCommandOpen, setActiveView } = useDesktopStore.getState();
  const t = useT();
  const [query, setQuery] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const needle = query.trim().toLocaleLowerCase(t.locale);
  const matches = navigation.filter((item) =>
    t(item.label).toLocaleLowerCase(t.locale).includes(needle),
  );
  const go = (id: ViewId) => {
    setActiveView(id);
    setCommandOpen(false);
  };
  useEffect(() => {
    if (commandOpen) {
      setQuery("");
      dialog.current?.showModal();
    } else dialog.current?.close();
  }, [commandOpen]);
  return (
    <dialog
      aria-label={t("studio.quickNav.label")}
      ref={dialog}
      className="studio-command"
      onClose={() => setCommandOpen(false)}
    >
      <div>
        <Search size={19} />
        <input
          aria-label={t("studio.quickNav.find")}
          placeholder={t("studio.quickNav.placeholder")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches[0]) {
              e.preventDefault();
              go(matches[0].id);
            }
          }}
        />
        <button
          className="studio-icon-button"
          aria-label={t("studio.quickNav.close")}
          onClick={() => setCommandOpen(false)}
        >
          <X size={17} />
        </button>
      </div>
      <nav>
        {matches.map(({ id, label, Icon }) => (
          <button key={id} onClick={() => go(id)}>
            <Icon size={18} />
            {t(label)}
            <span>↵</span>
          </button>
        ))}
        {!matches.length && (
          <p className="studio-command-empty">
            {t("studio.quickNav.empty", { query })}
          </p>
        )}
      </nav>
    </dialog>
  );
}
/** The dock has room for a line or two of live text. */
const DOCK_LIVE_MAX = 120;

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

function RecordingDock() {
  const {
    recordingState,
    voiceError,
    liveTranscript,
    captureSource,
    dictationSource,
    startCancelled,
  } = useDesktopStore(
    useShallow((state) => ({
      recordingState: state.recordingState,
      voiceError: state.voiceError,
      liveTranscript: state.liveTranscript,
      captureSource: state.captureSource,
      dictationSource: state.dictationSource,
      startCancelled: state.startCancelled,
    })),
  );
  const { toggleRecording, cancelVoiceCapture, resetVoiceCapture } =
    useDesktopStore.getState();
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
      <AudioLines size={24} />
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
        {liveTranscript && (recordingState === "recording" || processing) && (
          // Not announced: the dock is a status region and this changes
          // every few seconds. The finished transcript is what gets read.
          <small className="studio-dock-live" aria-hidden="true">
            {liveTail(liveTranscript, DOCK_LIVE_MAX)}
          </small>
        )}
      </span>
      {recordingState === "recording" ? (
        <button onClick={() => toggleRecording()}>
          {t("studio.dock.stop")}
        </button>
      ) : cancellable ? (
        // A start that was cancelled ends once the microphone has answered.
        <button onClick={cancelVoiceCapture} disabled={startCancelled}>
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
  const { captures, refresh, error } = useSavedCaptures();
  // A long library would leave the next page scrolled to its middle.
  useLayoutEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [activeView]);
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
    home: <StudioOverview captures={captures} />,
    transcribe: <StudioTranscribe onSaved={refresh} />,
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
    onboarding: <StudioSettings onLibraryChanged={refresh} />,
  };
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
          <p className="studio-version">
            {t("studio.version")} <span>v0.1</span>
          </p>
        </div>
      </aside>
      <main ref={main} className="studio-main">
        <header className="studio-topbar">
          <div>
            {t("studio.group.workspace")} <span>/</span>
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
      <RecordingDock />
      <FileDropCover />
      <StudioNotices />
      <QuickNavigation />
    </div>
  );
}
