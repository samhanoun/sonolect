import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ALargeSmall,
  AudioLines,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  CornerDownLeft,
  Download,
  Eye,
  EyeOff,
  FileAudio,
  FolderOpen,
  Globe,
  Keyboard,
  Languages,
  ListChecks,
  MemoryStick,
  MessageSquareText,
  Mic,
  NotebookPen,
  Palette,
  Phone,
  Quote,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Sparkles,
  Square,
  Tag,
  Trash2,
  Upload,
  Volume1,
  X,
} from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import {
  TEXT_SIZES,
  THEMES,
  changeAppearance,
  useAppearance,
} from "../appearance";
import { askByVoice, openAssistant } from "../assistantBridge";
import { loadBubbleVisibility } from "../bubbleBridge";
import {
  hideBubbleForAnHour,
  showBubbleAgain,
  useBubblePlace,
} from "../bubblePlace";
import { callIsBusy, toggleCall, useCall } from "../callStore";
import type { SavedCapture } from "../captureStorage";
import { CLEANUP_LEVELS } from "../cleanup";
import { isMacPlatform, isTauriRuntime } from "../desktopNative";
import { compactAccelerator, isDictation } from "../dictationBubble";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { askForEntry } from "../entryAsked";
import { askForImport, type ImportKind } from "../importAsked";
import { askForLibraryPart } from "../libraryAsked";
import { openFirstSteps } from "../firstRun";
import { unheard } from "../localModel";
import {
  MODEL_IDS,
  MODEL_TEXTS,
  lookForModels,
  selectModel,
  useModelInstall,
} from "../modelInstall";
import { EXPORT_FORMATS, exportOpenText } from "../openTextExport";
import {
  createTextSearch,
  excerpt,
  prepare,
  queryWords,
  type Excerpt,
} from "../findText";
import {
  LAUNCH_LOCALES,
  LOCALE_NAMES,
  getT,
  useT,
  type LocaleKeys,
  type Translator,
} from "../i18n";
import { formatDuration } from "../lib/format";
import { nativeProviderCall } from "../providerSettings";
import {
  changeMicOrder,
  listMicrophones,
  microphoneName,
  preferMicrophone,
  useMicOrder,
  type Microphone,
} from "../microphone";
import { freeModel, modelIsLoaded, useModelNow } from "../modelNow";
import {
  firstSections,
  foundSections,
  loadLastUsed,
  noteUsed,
  RECORDINGS_ASKED,
  type CommandKind,
  type SectionId,
} from "../palette";
import { askForSetting } from "../settingsPage";
import { shortcutKeyNames } from "../shortcuts";
import { bothNames, languageGroups, languageTitle } from "../languageList";
import { COMMON_LANGUAGES } from "../sttLanguages";
import { useDesktopStore, type ViewId } from "../store/appStore";
import { rememberLast, type LastDictation } from "../lastDictation";
import { chooseNextLanguage } from "../nextLanguage";
import { showNotes } from "../notesWindowBridge";
import { dictationRuns } from "../selectionRewrite";
import { cancellable } from "../trayBridge";
import { translateTranscript } from "../transcriptTranslation";
import { lookForUpdate, openUpdates, updatesHere } from "../updates";
import { useSettingEntries } from "./StudioSettingsGroups";
import { saveSetup } from "./StudioSetup";
import { useActiveOption } from "./useActiveOption";
import { useLanguagesInUse, useServiceHears } from "./useSpeechModel";
import "../styles/palette.css";

type Icon = typeof Mic;

/** A page of the sidebar. */
export type PalettePage = {
  id: ViewId;
  label: LocaleKeys;
  /** What else it is looked for by. */
  words?: LocaleKeys;
  Icon: Icon;
};

type Item = {
  id: string;
  kind: CommandKind | "word" | "snippet" | "recording";
  title: string;
  words?: string | undefined;
  Icon: Icon;
  /** Said beside the title: the group of a setting, the present choice. */
  hint?: string | undefined;
  keys?: string | undefined;
  /** For a choice: whether it is the present one. */
  checked?: boolean;
  /** Found by its own name first, not by that of its long list. */
  aside?: boolean | undefined;
  /** The part of a recording that fits what was typed. */
  text?: Excerpt;
} & ({ run: () => unknown } | { choices: Item[] });

type Command = Item & { kind: CommandKind };

const SECTIONS: Record<SectionId, LocaleKeys | null> = {
  last: "studio.palette.last",
  actions: "studio.palette.actions",
  pages: "studio.palette.pages",
  best: null,
  words: "studio.palette.words",
  recordings: "studio.palette.recordings",
};

const IMPORT_PAGES: Record<ImportKind, ViewId> = {
  words: "dictionary",
  snippets: "snippets",
  transcripts: "library",
  notes: "notes",
};

/** How long the recordings may be prepared before the next key is handled. */
const TURN_MS = 8;

const store = () => useDesktopStore.getState();

/** A list of its own, from which one is chosen. */
function choice(
  t: Translator,
  {
    id,
    label,
    Icon,
    words,
    options,
    now,
    choose,
  }: {
    id: string;
    label: LocaleKeys;
    Icon: Icon;
    words?: LocaleKeys;
    options: {
      value: string;
      name: string;
      words?: string;
      aside?: boolean;
    }[];
    now: string;
    /** Gives back true when it said itself what happened. */
    choose: (value: string) => boolean | void;
  },
): Command {
  const name = t(label);
  return {
    id: `do:${id}`,
    kind: "action",
    title: name,
    words: words && t(words),
    Icon,
    hint: options.find(({ value }) => value === now)?.name,
    choices: options.map((option) => ({
      id: `${id}:${option.value}`,
      kind: "choice",
      title: option.name,
      words: `${name} ${option.words ?? ""}`,
      Icon,
      checked: option.value === now,
      aside: option.aside,
      run: () => {
        if (choose(option.value)) return;
        // In the language it was perhaps just changed to.
        const now = getT();
        store().addToast(
          now("studio.palette.changed", {
            name: now(label),
            value: option.name,
          }),
        );
      },
    })),
  };
}

/** Not a model, but the way to the page of them. */
const MORE_MODELS = "more";

/** The speech models of this computer to change to, or false without any. */
function useModelChoice(t: Translator): Command | false {
  const { models, status } = useModelInstall();
  const spoken = useLanguagesInUse();
  const elsewhere = useServiceHears();
  useEffect(() => {
    if (isTauriRuntime())
      void lookForModels(store().whisperConfig.modelPath ?? "");
  }, []);
  return useMemo(() => {
    // With a speech service, no model here hears a dictation.
    if (!status || elsewhere) return false;
    const inUse = status.ready ? status.path : "";
    // As on their page: one that does not hear the user is not offered.
    const known = MODEL_IDS.flatMap((id) => {
      const model = models.find((one) => one.id === id && one.installed);
      return model && (model.path === inUse || !unheard(model, spoken).length)
        ? [{ id, value: model.path, name: t(MODEL_TEXTS[id].name) }]
        : [];
    });
    const own =
      inUse && !models.some(({ path }) => path === inUse)
        ? [{ value: inUse, name: inUse.split(/[\\/]/).at(-1) ?? inUse }]
        : [];
    return choice(t, {
      id: "speech-model",
      label: "studio.settings.whisperTitle",
      Icon: AudioLines,
      words: "studio.words.model",
      options: [
        ...own,
        ...known,
        { value: MORE_MODELS, name: t("studio.palette.moreModels") },
      ],
      now: inUse,
      choose: (value) => {
        const model = known.find((one) => one.value === value);
        if (model) selectModel(model.id, model.value);
        if (value !== MORE_MODELS) return false;
        askForSetting("model");
        store().setActiveView("settings");
        return true;
      },
    });
  }, [elsewhere, models, spoken, status, t]);
}

function useCommands(
  pages: readonly PalettePage[],
  captures: SavedCapture[],
  last: LastDictation | undefined,
): Command[] {
  const t = useT();
  const modelChoice = useModelChoice(t);
  const settings = useSettingEntries();
  const state = useDesktopStore(
    useShallow((state) => ({
      recordingState: state.recordingState,
      dictationSource: state.dictationSource,
      sttLanguage: state.sttLanguage,
      micDeviceId: state.micDeviceId,
      locale: state.locale,
      shortcuts: state.shortcuts,
      cancelled: state.cancelled,
      failed: state.failed,
      hasTranscript: state.transcript.trim() !== "",
    })),
  );
  const { cleanupLevel, languages, quietVoice, textModel, transformLanguage } =
    useDictationSettings();
  const bubbleHidden = useBubblePlace(
    (place) => place.hiddenUntil !== undefined,
  );
  const modelLoaded = useModelNow(modelIsLoaded);
  const { theme, textSize } = useAppearance();
  const call = useCall((state) => state.phase);
  const [microphones, setMicrophones] = useState<Microphone[]>([]);
  useEffect(() => {
    let current = true;
    void listMicrophones().then(
      (found) => current && setMicrophones(found),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, []);
  return useMemo(() => {
    const keys = (accelerator: string) =>
      compactAccelerator(accelerator, isMacPlatform(), shortcutKeyNames(t));
    const { recordingState } = state;
    const { notesWindow } = state.shortcuts;
    const recording = recordingState === "recording";
    const busy =
      recordingState === "uploading" ||
      recordingState === "requesting-permission";
    const open = (view: ViewId) => () => store().setActiveView(view);
    const onOrOff = (on: boolean) =>
      t(on ? "studio.palette.quiet.on" : "studio.palette.quiet.off");
    // The hundred languages would leave no room for anything else.
    const usual = languages.length
      ? languages
      : COMMON_LANGUAGES.map(({ code }) => code);
    const actions: (Command | false)[] = [
      !busy && {
        id: "do:dictate",
        kind: "action",
        title: recording
          ? t(
              isDictation(state.dictationSource)
                ? "studio.tray.stop"
                : "studio.tray.stopRecording",
            )
          : t("studio.dictation.new"),
        words: t("studio.palette.dictate.words"),
        Icon: recording ? Square : Mic,
        keys: keys(state.shortcuts.toggle),
        run: () => {
          // As the button of the sidebar does.
          if (!recording) store().setActiveView("transcribe");
          store().toggleRecording();
        },
      },
      isTauriRuntime() &&
        (call === "recording" || !callIsBusy()) && {
          id: "do:record-call",
          kind: "action",
          title: t(
            call === "recording"
              ? "studio.tray.stopCall"
              : "studio.tray.recordCall",
          ),
          words: t("studio.words.calls"),
          keys: state.shortcuts.recordCall && keys(state.shortcuts.recordCall),
          Icon: call === "recording" ? Square : Phone,
          run: () => {
            store().setActiveView("meeting");
            toggleCall();
          },
        },
      isTauriRuntime() && {
        id: "do:ask",
        kind: "action",
        title: t("studio.tray.ask"),
        words: t("studio.palette.ask.words"),
        keys: state.shortcuts.assistant && keys(state.shortcuts.assistant),
        Icon: MessageSquareText,
        run: askByVoice,
      },
      isTauriRuntime() && {
        id: "do:ask-typing",
        kind: "action",
        title: t("studio.palette.askTyping"),
        words: t("studio.palette.ask.words"),
        Icon: MessageSquareText,
        run: openAssistant,
      },
      isTauriRuntime() && {
        id: "do:notes-window",
        kind: "action",
        title: t("studio.tray.notes"),
        words: t("studio.words.notesWindow"),
        keys: notesWindow && keys(notesWindow),
        Icon: NotebookPen,
        run: showNotes,
      },
      isTauriRuntime() && {
        id: "do:trash",
        kind: "action",
        title: t("studio.palette.trash"),
        words: t("studio.palette.trash.words"),
        Icon: Trash2,
        run: () => {
          askForLibraryPart("trash");
          store().setActiveView("library");
        },
      },
      isTauriRuntime() && {
        id: "do:tags",
        kind: "action",
        title: t("studio.tags.manage"),
        words: t("studio.palette.tags.words"),
        Icon: Tag,
        run: () => {
          askForLibraryPart("tags");
          store().setActiveView("library");
        },
      },
      cancellable() && {
        id: "do:cancel",
        kind: "action",
        title: t("studio.tray.cancel"),
        Icon: Trash2,
        run: () => {
          if (cancellable()) store().cancelVoiceCapture();
        },
      },
      Boolean(state.cancelled) && {
        id: "do:undo-cancel",
        kind: "action",
        title: t("studio.tray.undoCancel"),
        keys: state.shortcuts.undoCancel && keys(state.shortcuts.undoCancel),
        words: t("studio.palette.undoCancel.words"),
        Icon: RotateCcw,
        run: () => store().undoCancel(),
      },
      Boolean(state.failed) &&
        !dictationRuns() && {
          id: "do:retry-failed",
          kind: "action",
          title: t("studio.tray.retryFailed"),
          words: t("studio.palette.retryFailed.words"),
          hint: t("studio.palette.paste.where"),
          keys:
            state.shortcuts.retryFailed && keys(state.shortcuts.retryFailed),
          Icon: RotateCcw,
          run: () => store().retryFailed(),
        },
      Boolean(last?.text()) &&
        isTauriRuntime() && {
          id: "do:paste-last",
          kind: "action",
          title: t("studio.tray.pasteLast"),
          words: t("studio.palette.paste.words"),
          hint: t("studio.palette.paste.where"),
          keys: state.shortcuts.pasteLast && keys(state.shortcuts.pasteLast),
          Icon: CornerDownLeft,
          run: async () => {
            const outcome = await last!.paste();
            if (outcome.kind === "error") store().addToast(outcome.message);
            else if (outcome.kind === "copied")
              store().addToast(outcome.note ?? "studio.tray.copied");
          },
        },
      Boolean(last?.text()) && {
        id: "do:copy-last",
        kind: "action",
        title: t("studio.tray.copyLast"),
        words: t("studio.palette.paste.words"),
        keys: state.shortcuts.copyLast && keys(state.shortcuts.copyLast),
        Icon: Copy,
        run: async () =>
          store().addToast(
            (await last!.copy())
              ? "studio.palette.copied"
              : "studio.tray.notCopied",
          ),
      },
      choice(t, {
        id: "language",
        label: "studio.settings.dictationLanguage",
        Icon: Languages,
        words: "studio.words.languages",
        // Those the user speaks come first.
        options: [
          { value: "auto", name: t("studio.settings.languageAuto") },
          ...languageGroups(languages, t.locale)
            .flatMap((group) => group.languages)
            .map((language) => ({
              value: language.code,
              name: bothNames(language, t.locale),
              words: language.name,
              aside: !usual.includes(language.code),
            })),
        ],
        now: state.sttLanguage,
        choose: (code) => store().setSttLanguage(code),
      }),
      languages.length > 1 && {
        id: "do:next-language",
        kind: "action",
        title: t("studio.shortcuts.nextLanguage"),
        words: t("studio.words.languages"),
        keys:
          state.shortcuts.nextLanguage && keys(state.shortcuts.nextLanguage),
        Icon: Languages,
        run: () =>
          store().addToast(
            t("bubble.language.now", {
              language: languageTitle(chooseNextLanguage(), t),
            }),
          ),
      },
      state.hasTranscript &&
        Boolean(textModel) && {
          id: "do:translate",
          kind: "action",
          title: t("studio.translation.title"),
          words: t("studio.words.translate"),
          hint: languageTitle(transformLanguage, t),
          Icon: Languages,
          run: () => {
            store().setActiveView("transcribe");
            void translateTranscript();
          },
        },
      state.hasTranscript &&
        choice(t, {
          id: "export",
          label: "studio.palette.export",
          Icon: Download,
          words: "studio.palette.export.words",
          options: EXPORT_FORMATS.map(({ id, label }) => ({
            value: id,
            name: t(label),
          })),
          now: "",
          choose: (value) => {
            const format = EXPORT_FORMATS.find(({ id }) => id === value);
            if (format) exportOpenText(format.id, captures);
            return true;
          },
        }),
      choice(t, {
        id: "microphone",
        label: "studio.mic.title",
        Icon: Mic,
        words: "studio.words.microphone",
        options: [
          { value: "", name: t("studio.mic.systemDefault") },
          ...microphones.map((microphone, index) => ({
            value: microphone.deviceId,
            name: microphoneName(microphone, index, (position) =>
              t("studio.mic.numbered", { position }),
            ),
          })),
        ],
        now: state.micDeviceId,
        choose: (id) => {
          const label = microphones.find((one) => one.deviceId === id)?.label;
          changeMicOrder(
            preferMicrophone(useMicOrder.getState().order, {
              deviceId: id,
              label: label ?? "",
            }),
          );
          store().setMicDeviceId(id);
        },
      }),
      modelChoice,
      {
        id: "do:quiet-voice",
        kind: "action",
        title: t("studio.tray.quiet"),
        words: t("studio.words.quiet"),
        hint: onOrOff(quietVoice),
        Icon: Volume1,
        run: () => {
          changeDictationSettings({ quietVoice: !quietVoice });
          store().addToast(
            t("studio.palette.changed", {
              name: t("studio.tray.quiet"),
              value: onOrOff(!quietVoice),
            }),
          );
        },
      },
      choice(t, {
        id: "cleanup",
        label: "studio.cleanup.title",
        Icon: Sparkles,
        words: "studio.words.cleanup",
        options: CLEANUP_LEVELS.map((level) => ({
          value: level,
          name: t(`studio.cleanup.${level}`),
        })),
        now: cleanupLevel,
        choose: (value) => {
          const level = CLEANUP_LEVELS.find((one) => one === value);
          if (!level) return false;
          changeDictationSettings({ cleanupLevel: level });
          if (level === "off" || useDictationSettings.getState().textModel)
            return false;
          // It does nothing without a text model: go where one is chosen.
          askForSetting("text-model");
          store().setActiveView("settings");
          store().addToast("studio.palette.cleanupNeedsModel");
          return true;
        },
      }),
      choice(t, {
        id: "interface",
        label: "studio.settings.interfaceLanguage",
        Icon: Globe,
        words: "studio.words.interface",
        options: LAUNCH_LOCALES.map((locale) => ({
          value: locale,
          name: LOCALE_NAMES[locale],
        })),
        now: state.locale,
        choose: (value) => {
          const locale = LAUNCH_LOCALES.find((one) => one === value);
          if (locale) store().setLocale(locale);
        },
      }),
      choice(t, {
        id: "theme",
        label: "studio.look.theme",
        Icon: Palette,
        words: "studio.words.look",
        options: THEMES.map((one) => ({
          value: one,
          name: t(`studio.look.${one}`),
        })),
        now: theme,
        choose: (value) => {
          const chosen = THEMES.find((one) => one === value);
          if (chosen) changeAppearance({ theme: chosen });
        },
      }),
      choice(t, {
        id: "text-size",
        label: "studio.look.size",
        Icon: ALargeSmall,
        words: "studio.words.look",
        options: TEXT_SIZES.map((one) => ({
          value: String(one),
          name: t(`studio.look.size.${one}`),
          words: `${one} %`,
        })),
        now: String(textSize),
        choose: (value) => {
          const chosen = TEXT_SIZES.find((one) => String(one) === value);
          if (chosen) changeAppearance({ textSize: chosen });
        },
      }),
      bubbleHidden
        ? {
            id: "do:show-bubble",
            kind: "action",
            title: t("studio.settings.bubbleShow"),
            words: t("studio.words.bubble"),
            Icon: Eye,
            run: showBubbleAgain,
          }
        : isTauriRuntime() &&
          loadBubbleVisibility() !== "off" && {
            id: "do:hide-bubble",
            kind: "action",
            title: t("studio.tray.hideBubble"),
            words: t("studio.words.bubble"),
            Icon: EyeOff,
            run: hideBubbleForAnHour,
          },
      modelLoaded && {
        id: "do:free-model",
        kind: "action",
        title: t("studio.tray.freeModel"),
        words: t("studio.words.memory"),
        Icon: MemoryStick,
        run: () =>
          freeModel().then(
            () => store().addToast("studio.capture.free.done"),
            (error: unknown) =>
              store().addToast(
                error instanceof Error ? error.message : String(error),
              ),
          ),
      },
      {
        id: "do:shortcuts",
        kind: "action",
        title: t("studio.shortcuts.sheetTitle"),
        words: t("studio.words.shortcuts"),
        Icon: Keyboard,
        keys: "?",
        run: () => store().setShortcutSheetOpen(true),
      },
      {
        id: "do:save-setup",
        kind: "action",
        title: t("studio.setup.save"),
        words: t("studio.words.setup"),
        Icon: Download,
        run: saveSetup,
      },
      isTauriRuntime() && {
        id: "do:log-folder",
        kind: "action",
        title: t("studio.report.folder"),
        words: t("studio.words.report"),
        Icon: FolderOpen,
        run: () =>
          nativeProviderCall<null>("diagnostics_open_folder").then(
            () => undefined,
            (error: unknown) =>
              store().addToast(
                error instanceof Error ? error.message : String(error),
              ),
          ),
      },
      ...(["words", "snippets", "transcripts", "notes"] as const).map(
        (kind) =>
          (kind === "words" || kind === "snippets" || isTauriRuntime()) &&
          ({
            id: `do:import-${kind}`,
            kind: "action",
            title: t(`studio.palette.import.${kind}`),
            words: t("studio.palette.import.words.also"),
            Icon: Upload,
            run: () => {
              askForImport(kind);
              store().setActiveView(IMPORT_PAGES[kind]);
            },
          } satisfies Command),
      ),
      isTauriRuntime() && {
        id: "do:first-steps",
        kind: "action",
        title: t("studio.firstRun.card"),
        words: t("studio.firstRun.card.hint"),
        Icon: ListChecks,
        run: openFirstSteps,
      },
      updatesHere() && {
        id: "do:look-for-updates",
        kind: "action",
        title: t("studio.updates.look"),
        words: t("studio.words.updates"),
        Icon: RefreshCw,
        run: () => {
          openUpdates();
          void lookForUpdate();
        },
      },
    ];
    return [
      ...pages.map(({ id, label, words, Icon }) => ({
        id: `page:${id}`,
        kind: "page" as const,
        title: t(label),
        words: words && t(words),
        Icon,
        run: open(id),
      })),
      ...actions.filter((action) => action !== false),
      // The first steps are an action already.
      ...settings
        .filter(({ id }) => id !== "first-steps")
        .map(({ id, title, words, where }) => ({
          id: `setting:${id}`,
          kind: "setting" as const,
          title,
          words,
          hint: where || t("studio.palette.setting"),
          Icon: Settings2,
          run: () => {
            askForSetting(id);
            store().setActiveView("settings");
          },
        })),
    ];
  }, [
    bubbleHidden,
    call,
    captures,
    cleanupLevel,
    languages,
    last,
    microphones,
    modelChoice,
    modelLoaded,
    pages,
    quietVoice,
    settings,
    state,
    t,
    textModel,
    textSize,
    theme,
    transformLanguage,
  ]);
}

/** The words and the snippets, to be opened where they are kept. */
function useVocabulary(t: Translator) {
  const words = useDesktopStore((state) => state.dictionaryEntries);
  const snippets = useDesktopStore((state) => state.snippets);
  return useMemo(() => {
    const show = (view: ViewId, id: string) => () => {
      askForEntry(id);
      store().setActiveView(view);
    };
    return prepare<Item>([
      ...words.map(({ id, spoken, replacement }) => ({
        id: `word:${id}`,
        kind: "word" as const,
        title: replacement,
        words: spoken,
        hint: t("studio.setup.words"),
        Icon: BookOpen,
        run: show("dictionary", id),
      })),
      ...snippets.map(({ id, trigger, body }) => ({
        id: `snippet:${id}`,
        kind: "snippet" as const,
        title: trigger,
        words: body,
        hint: t("studio.setup.snippets"),
        Icon: Quote,
        run: show("snippets", id),
      })),
    ]);
  }, [snippets, t, words]);
}

const search = createTextSearch<SavedCapture>(({ title, transcript }) => ({
  title,
  text: transcript,
}));

/** The recordings that fit. Thousands are made ready between the keys. */
function useRecordings(
  captures: SavedCapture[],
  query: string,
  t: Translator,
): Item[] {
  const [turns, setTurns] = useState(0);
  useEffect(() => {
    search.take(captures);
    let timer: ReturnType<typeof setTimeout>;
    const work = () => {
      if (search.work(TURN_MS)) setTurns((turns) => turns + 1);
      else timer = setTimeout(work);
    };
    work();
    return () => clearTimeout(timer);
  }, [captures]);
  return useMemo(
    () =>
      search.find(query, RECORDINGS_ASKED).map((capture) => ({
        id: `recording:${capture.id}`,
        kind: "recording",
        title:
          capture.title?.trim() ||
          new Date(capture.createdAtMs).toLocaleString(t.locale, {
            dateStyle: "medium",
            timeStyle: "short",
          }),
        hint: formatDuration(capture.durationMs),
        text: excerpt(capture.transcript ?? "", query),
        Icon: capture.hasAudio === false ? AudioLines : FileAudio,
        run: () => {
          // As "Open in editor" in the library, which shows the others.
          if (!capture.transcript) {
            store().setActiveView("library");
            return;
          }
          store().openCapture({ ...capture, hlc: capture.hlc ?? null });
          store().setActiveView("transcribe");
        },
      })),
    // `turns` says that there is more to look into now.
    [query, t, turns],
  );
}

function Contents({
  pages,
  captures,
  last,
  close,
}: {
  pages: readonly PalettePage[];
  captures: SavedCapture[];
  last: LastDictation | undefined;
  close: () => void;
}) {
  const t = useT();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  /** The action whose choices are shown instead of everything else. */
  const [within, setWithin] = useState<string | null>(null);
  const [used] = useState(loadLastUsed);
  const commands = useCommands(pages, captures, last);
  const parent = commands.find((command) => command.id === within);
  const choices = parent && "choices" in parent ? parent.choices : undefined;
  // All choices can also be found directly.
  const prepared = useMemo(
    () =>
      prepare(
        commands.flatMap((command): Command[] =>
          "choices" in command
            ? [
                command,
                ...command.choices.map((one): Command => ({
                  ...one,
                  kind: "choice",
                  ...(one.aside
                    ? { hint: command.title }
                    : {
                        title: t("studio.palette.choice", {
                          name: command.title,
                          value: one.title,
                        }),
                      }),
                })),
              ]
            : [command],
        ),
      ),
    [commands, t],
  );
  const words = useVocabulary(t);
  // Never behind the keys: Enter right after a word runs what fits it.
  const recordings = useRecordings(captures, choices ? "" : query, t);
  const sections = useMemo(() => {
    if (choices)
      return foundSections<Command, Item>({
        commands: prepare(choices as Command[]),
        words: [],
        recordings: [],
        query,
        last: [],
      }).map((section) =>
        queryWords(query).length ? section : { ...section, items: choices },
      );
    if (!queryWords(query).length)
      return firstSections(
        commands.concat(
          prepared
            .map(({ item }) => item)
            .filter(({ kind }) => kind === "choice"),
        ),
        used,
      );
    return foundSections<Command, Item>({
      commands: prepared,
      words,
      recordings,
      query,
      last: used,
    });
  }, [choices, commands, prepared, query, recordings, used, words]);
  const items: Item[] = sections.flatMap(({ items }): Item[] => items);
  const { active, point, optionId, move } = useActiveOption(
    items.length,
    `${within}\n${query}`,
    `${id}-option`,
  );

  const leave = () => {
    setWithin(null);
    setQuery("");
  };
  const choose = (item: Item | undefined) => {
    if (!item) return;
    if ("choices" in item) {
      setWithin(item.id);
      setQuery("");
      input.current?.focus();
      return;
    }
    // Which microphone there is says something about the computer: not kept.
    if (
      item.kind !== "word" &&
      item.kind !== "snippet" &&
      item.kind !== "recording" &&
      !item.id.startsWith("microphone:")
    )
      noteUsed(item.id);
    // First: what is opened next takes the focus.
    close();
    void item.run();
  };

  let index = -1;
  return (
    <>
      <div className="studio-palette-field">
        {parent ? (
          <button
            type="button"
            className="studio-palette-within"
            aria-label={t("studio.palette.back")}
            onClick={() => {
              leave();
              input.current?.focus();
            }}
          >
            {parent.title}
            <X size={12} aria-hidden="true" />
          </button>
        ) : (
          <Search size={18} aria-hidden="true" />
        )}
        <input
          ref={input}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          aria-label={parent ? parent.title : t("studio.quickNav.find")}
          aria-autocomplete="list"
          aria-controls={`${id}-list`}
          aria-activedescendant={items.length ? optionId(active) : undefined}
          placeholder={
            parent
              ? t("studio.mic.add.choose")
              : t("studio.quickNav.placeholder")
          }
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || move(event)) return;
            if (event.key === "Enter") {
              event.preventDefault();
              choose(items[active]);
            } else if (
              within &&
              (event.key === "Escape" ||
                (event.key === "Backspace" && query === ""))
            ) {
              // Back to everything. The next Esc closes.
              event.preventDefault();
              event.stopPropagation();
              leave();
            }
          }}
        />
        <button
          type="button"
          className="studio-icon-button"
          aria-label={t("studio.quickNav.close")}
          onClick={close}
        >
          <X size={16} />
        </button>
      </div>
      <div
        id={`${id}-list`}
        className="studio-palette-list"
        role="listbox"
        aria-label={parent ? parent.title : t("studio.quickNav.label")}
        // The focus stays in the field while the mouse chooses.
        onMouseDown={(event) => event.preventDefault()}
      >
        {sections.map((section) => {
          const title = SECTIONS[section.id];
          return (
            <div
              key={section.id}
              role="group"
              aria-label={title ? t(title) : t("studio.palette.best")}
            >
              {title && <p aria-hidden="true">{t(title)}</p>}
              {section.items.map((item) => {
                index += 1;
                const at = index;
                return (
                  <PaletteOption
                    key={item.id}
                    id={optionId(at)}
                    item={item}
                    active={at === active}
                    onPoint={() => point(at)}
                    onChoose={() => choose(item)}
                    t={t}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
      {!items.length && (
        <p className="studio-command-empty">
          {t("studio.quickNav.empty", { query: query.trim() })}
        </p>
      )}
      <footer className="studio-palette-foot">
        <span aria-hidden="true">
          <kbd>↑</kbd> <kbd>↓</kbd> {t("studio.palette.move")}
        </span>
        <span aria-hidden="true">
          <kbd>↵</kbd> {t("studio.palette.run")}
        </span>
        <span aria-hidden="true">
          <kbd>{t("studio.palette.esc")}</kbd>{" "}
          {t(parent ? "studio.palette.back" : "studio.shortcuts.sheetClose")}
        </span>
        <span role="status">
          {query.trim() &&
            (sections.some(({ more }) => more)
              ? t("studio.palette.foundMore", { count: items.length })
              : t.count("studio.palette.found", items.length))}
        </span>
      </footer>
    </>
  );
}

function PaletteOption({
  id,
  item,
  active,
  onPoint,
  onChoose,
  t,
}: {
  id: string;
  item: Item;
  active: boolean;
  onPoint: () => void;
  onChoose: () => void;
  t: Translator;
}) {
  const { Icon, text } = item;
  return (
    <div
      id={id}
      role="option"
      aria-selected={active}
      className="studio-palette-option"
      onMouseMove={active ? undefined : onPoint}
      onClick={onChoose}
    >
      <Icon size={17} aria-hidden="true" />
      <span>
        <strong>{item.title}</strong>
        {text && (text.before || text.match) && (
          <small>
            {text.before}
            {text.match && <mark>{text.match}</mark>}
            {text.after}
          </small>
        )}
      </span>
      {item.checked && (
        <em>
          <Check size={14} aria-hidden="true" />
          {t("studio.palette.now")}
        </em>
      )}
      {item.hint && <em>{item.hint}</em>}
      {item.keys && <kbd>{item.keys}</kbd>}
      {"choices" in item && <ChevronRight size={15} aria-hidden="true" />}
    </div>
  );
}

/**
 * Everything Sonolect can do, from the keyboard: its pages and settings, the
 * actions of the tray and of the sidebar, the words, and the recordings.
 */
export function StudioPalette({
  pages,
  captures,
}: {
  pages: readonly PalettePage[];
  captures: SavedCapture[];
}) {
  const open = useDesktopStore((state) => state.commandOpen);
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [last, setLast] = useState<LastDictation>();
  useEffect(() => {
    const remembered = rememberLast();
    setLast(remembered);
    return remembered.stop;
  }, []);
  useEffect(() => {
    if (!open) dialog.current?.close();
    else if (!dialog.current?.open) dialog.current?.showModal();
  }, [open]);
  const close = () => {
    dialog.current?.close();
    store().setCommandOpen(false);
  };
  return (
    <dialog
      aria-label={t("studio.quickNav.label")}
      ref={dialog}
      className="studio-command studio-palette"
      // At once: "close" comes later, and the keys that open it may be faster.
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClose={() => {
        if (!dialog.current?.open) store().setCommandOpen(false);
      }}
      onClick={(event) => {
        // Beside the window: its own content covers all of it.
        if (event.target === event.currentTarget) close();
      }}
    >
      {open && (
        <Contents pages={pages} captures={captures} last={last} close={close} />
      )}
    </dialog>
  );
}
