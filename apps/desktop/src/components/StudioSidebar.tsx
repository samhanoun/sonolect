import {
  AudioLines,
  BookOpen,
  ChartNoAxesColumn,
  ChevronsUpDown,
  Cloud,
  Cpu,
  Folder,
  House,
  MessageSquareText,
  Mic,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  Quote,
  Search,
  Settings,
  ShieldCheck,
  Square,
  Volume2,
  WandSparkles,
} from "lucide-react";
import { useId } from "react";
import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { openAssistant } from "../assistantBridge";
import { isMacPlatform, isTauriRuntime } from "../desktopNative";
import { compactAccelerator } from "../dictationBubble";
import { useT, type LocaleKeys, type Translator } from "../i18n";
import { loadSettings, saveSettings } from "../persistence";
import { shortcutKeyNames } from "../shortcuts";
import { useDesktopStore, type ViewId } from "../store/appStore";
import { SidebarVersion } from "./StudioUpdates";

type NavigationGroup = "workspace" | "create" | "words" | "sonolect";
type NavigationItem = {
  id: ViewId;
  label: LocaleKeys;
  words?: LocaleKeys;
  Icon: typeof Mic;
  group: NavigationGroup;
};

/** What is used and kept, what makes a text, and what teaches Sonolect. */
export const NAVIGATION: readonly NavigationItem[] = [
  {
    id: "home",
    label: "studio.nav.home",
    words: "studio.words.home",
    Icon: House,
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
    id: "transcribe",
    label: "studio.nav.transcribe",
    Icon: AudioLines,
    group: "create",
  },
  { id: "meeting", label: "studio.nav.calls", Icon: Phone, group: "create" },
  {
    id: "speech",
    label: "studio.nav.speech",
    words: "studio.words.speech",
    Icon: Volume2,
    group: "create",
  },
  {
    id: "dictionary",
    label: "studio.nav.dictionary",
    Icon: BookOpen,
    group: "words",
  },
  { id: "snippets", label: "studio.nav.snippets", Icon: Quote, group: "words" },
  {
    id: "transforms",
    label: "nav.transforms",
    Icon: WandSparkles,
    group: "words",
  },
  {
    id: "insights",
    label: "studio.nav.insights",
    Icon: ChartNoAxesColumn,
    group: "sonolect",
  },
  {
    id: "models",
    label: "studio.nav.models",
    Icon: Cpu,
    group: "sonolect",
  },
  {
    id: "settings",
    label: "studio.nav.settings",
    Icon: Settings,
    group: "sonolect",
  },
];

/** The first and the last group need no title on the screen. */
const GROUPS: readonly {
  id: NavigationGroup;
  label: LocaleKeys;
  quiet?: true;
}[] = [
  { id: "workspace", label: "studio.group.workspace", quiet: true },
  { id: "create", label: "studio.group.create" },
  { id: "words", label: "studio.group.words" },
  { id: "sonolect", label: "studio.group.sonolect", quiet: true },
];

const WIDTH_KEY = "sonolect.menu";

/** Whether the menu shows its icons only, as the user left it. */
const useMenu = create<{ narrow: boolean }>(() => ({
  narrow: loadSettings(WIDTH_KEY) === "narrow",
}));

function setNarrow(narrow: boolean): void {
  useMenu.setState({ narrow });
  saveSettings(WIDTH_KEY, narrow ? "narrow" : "wide");
}

function Dictate() {
  const t = useT();
  const { recordingState, keys } = useDesktopStore(
    useShallow((state) => ({
      recordingState: state.recordingState,
      keys: state.shortcuts.toggle,
    })),
  );
  const recording = recordingState === "recording";
  const name = t(
    recording ? "studio.dictation.stop" : "studio.sidebar.dictate",
  );
  return (
    <button
      className="studio-new-recording"
      title={withKeys(name, keys, t)}
      onClick={() => {
        const { setActiveView, toggleRecording } = useDesktopStore.getState();
        setActiveView("transcribe");
        toggleRecording();
      }}
      disabled={
        recordingState === "uploading" ||
        recordingState === "requesting-permission"
      }
    >
      {recording ? <Square size={18} /> : <Mic size={18} />}
      <span className="studio-nav-name">{name}</span>
      <Keys of={keys} />
    </button>
  );
}

const keysText = (of: string, t: Translator) =>
  compactAccelerator(of, isMacPlatform(), shortcutKeyNames(t));

/** What a button does, with its keys: the narrow menu has no room for them. */
const withKeys = (name: string, keys: string, t: Translator) =>
  `${name} (${keysText(keys, t)})`;

function Keys({ of }: { of: string }) {
  const t = useT();
  return <kbd>{keysText(of, t)}</kbd>;
}

/** Where words are worked on: always in view, and one click to change. */
function ModeControl() {
  const t = useT();
  const mode = useDesktopStore((state) => state.privacyLevel);
  const effect = useId();
  const local = mode === "local";
  const hint = t(local ? "studio.mode.localHint" : "studio.mode.cloudHint");
  return (
    <label
      className="studio-mode-control"
      title={`${t(local ? "studio.mode.local" : "studio.mode.cloud")}. ${hint}`}
    >
      {local ? <ShieldCheck size={18} /> : <Cloud size={18} />}
      <select
        aria-label={t("studio.mode.label")}
        aria-describedby={effect}
        value={mode}
        onChange={(event) =>
          useDesktopStore
            .getState()
            .setPrivacyLevel(event.target.value as "local" | "cloud")
        }
      >
        <option value="local">{t("studio.mode.local")}</option>
        <option value="cloud">{t("studio.mode.cloud")}</option>
      </select>
      <ChevronsUpDown size={15} />
      <span id={effect} hidden>
        {hint}
      </span>
    </label>
  );
}

/**
 * The way to everything. It keeps to its icons when the user wants it so, in a
 * small window, and beside the list of the settings.
 */
export function StudioSidebar() {
  const t = useT();
  const { activeView, search } = useDesktopStore(
    useShallow((state) => ({
      activeView: state.activeView,
      search: state.shortcuts.commandPalette,
    })),
  );
  const { setActiveView, setCommandOpen } = useDesktopStore.getState();
  const narrow = useMenu((state) => state.narrow);
  const inSettings = activeView === "settings";
  const toggle = t(
    narrow ? "studio.sidebar.showNames" : "studio.sidebar.hideNames",
  );
  const Toggle = narrow ? PanelLeftOpen : PanelLeftClose;
  return (
    <aside className={`studio-sidebar ${narrow || inSettings ? "narrow" : ""}`}>
      <div className="studio-sidebar-top">
        <p className="studio-brand" role="img" aria-label="Sonolect">
          s<b>onolect</b>
          <span>.</span>
        </p>
        <button
          type="button"
          className="studio-sidebar-toggle"
          aria-label={toggle}
          title={toggle}
          // The settings bring a list of their own.
          hidden={inSettings}
          onClick={() => setNarrow(!narrow)}
        >
          <Toggle size={17} />
        </button>
      </div>
      <Dictate />
      <button
        type="button"
        className="studio-search-button"
        title={withKeys(t("studio.quickNav.find"), search, t)}
        onClick={() => setCommandOpen(true)}
      >
        <Search size={18} />
        <span className="studio-nav-name">{t("studio.sidebar.search")}</span>
        <Keys of={search} />
      </button>
      {/* In a low window only this part scrolls: the rest stays in view. */}
      <div className="studio-nav">
        {GROUPS.map((group) => (
          <div
            className="studio-nav-group"
            data-group={group.id}
            key={group.id}
          >
            {!group.quiet && <p aria-hidden="true">{t(group.label)}</p>}
            <nav aria-label={t(group.label)}>
              {NAVIGATION.filter((item) => item.group === group.id).map(
                ({ id, label, Icon }) => (
                  <button
                    type="button"
                    className={activeView === id ? "active" : ""}
                    aria-current={activeView === id ? "page" : undefined}
                    data-view={id}
                    title={t(label)}
                    key={id}
                    onClick={() => setActiveView(id)}
                  >
                    <Icon size={18} />
                    <span className="studio-nav-name">{t(label)}</span>
                  </button>
                ),
              )}
              {group.id === "create" && isTauriRuntime() && (
                // It opens in a small window of its own, over any app.
                <button
                  type="button"
                  title={t("studio.assistant.title")}
                  onClick={openAssistant}
                >
                  <MessageSquareText size={18} />
                  <span className="studio-nav-name">
                    {t("studio.assistant.title")}
                  </span>
                </button>
              )}
            </nav>
          </div>
        ))}
      </div>
      <ModeControl />
      <SidebarVersion />
    </aside>
  );
}
