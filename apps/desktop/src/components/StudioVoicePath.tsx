import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CLEANUP_LEVELS, type CleanupLevel } from "../cleanup";
import { isTauriRuntime, isWindowsPlatform } from "../desktopNative";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { languageName, useT, type LocaleKeys } from "../i18n";
import {
  MODEL_TEXTS,
  lookForModels,
  selectModel,
  useModelInstall,
  type ModelId,
} from "../modelInstall";
import { changeMicOrder, preferMicrophone, useMicOrder } from "../microphone";
import { providerName, useProviderStore } from "../providerSettings";
import { GROUP_TEXTS, type SettingsGroup } from "../settingsIndex";
import { openGroup } from "../settingsPage";
import { useDesktopStore, type RecordingState } from "../store/appStore";
import { RULE_PRESETS, presetOf, type RulePreset } from "../textRules";
import { StudioOption } from "./StudioOption";
import { useMicrophoneTest } from "./useMicrophoneTest";
import { useServiceHears } from "./useSpeechModel";

/** How far a voice has come: what works now, and what it is through with. */
const PROGRESS: Partial<
  Record<RecordingState, { done: number; working: number }>
> = {
  "requesting-permission": { done: 0, working: 0 },
  recording: { done: 0, working: 0 },
  uploading: { done: 2, working: 2 },
  completed: { done: 5, working: -1 },
};

const PRESETS: Record<RulePreset, LocaleKeys> = {
  written: "studio.rules.written",
  chat: "studio.rules.chat",
  small: "studio.rules.small",
  asSaid: "studio.rules.asSaid",
};

const CLEANUP: Record<CleanupLevel, LocaleKeys> = {
  off: "studio.cleanup.off",
  light: "studio.cleanup.light",
  medium: "studio.cleanup.medium",
  strong: "studio.cleanup.strong",
};

/** A few answers to one question, one of them in use. */
function Choices({
  question,
  choices,
  chosen,
  onChoose,
}: {
  question: string;
  choices: readonly { value: string; name: string }[];
  chosen: string | undefined;
  onChoose: (value: string) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend>{question}</legend>
      {choices.map((choice) => (
        <label key={choice.value}>
          <input
            type="radio"
            name={name}
            checked={choice.value === chosen}
            onChange={() => onChoose(choice.value)}
          />
          {choice.name}
        </label>
      ))}
    </fieldset>
  );
}

/** Mounted while it is open only: it looks for the microphones. */
function MicrophoneMenu() {
  const t = useT();
  const order = useMicOrder((state) => state.order);
  const { microphones, nameOf } = useMicrophoneTest(1);
  const chosen = order[0]?.deviceId ?? "";
  const known =
    !chosen || microphones.some(({ deviceId }) => deviceId === chosen);
  return (
    <Choices
      question={t("studio.mic.choose")}
      chosen={chosen}
      choices={[
        { value: "", name: t("studio.mic.systemDefault") },
        ...microphones
          .filter(({ deviceId }) => deviceId)
          .map((one) => ({ value: one.deviceId, name: nameOf(one) })),
        ...(known
          ? []
          : [{ value: chosen, name: t("studio.mic.notConnected") }]),
      ]}
      onChoose={(deviceId) =>
        changeMicOrder(
          preferMicrophone(order, {
            deviceId,
            label:
              microphones.find((one) => one.deviceId === deviceId)?.label ?? "",
          }),
        )
      }
    />
  );
}

function LanguageMenu() {
  const t = useT();
  const language = useDesktopStore((state) => state.sttLanguage);
  const setLanguage = useDesktopStore((state) => state.setSttLanguage);
  const mine = useDictationSettings((state) => state.languages);
  // All of them are on the page of the settings.
  const codes = [
    ...new Set([...mine, ...(language === "auto" ? [] : [language])]),
  ];
  return (
    <Choices
      question={t("studio.settings.dictationLanguage")}
      chosen={language}
      choices={[
        { value: "auto", name: t("studio.path.language.auto") },
        ...codes.map((code) => ({
          value: code,
          name: languageName(code, t.locale, code),
        })),
      ]}
      onChoose={setLanguage}
    />
  );
}

function ModelMenu() {
  const t = useT();
  const { models, status } = useModelInstall();
  const ready = models.filter(({ installed }) => installed);
  const inUse = ready.find(({ path }) => path === status?.path);
  const setActiveView = useDesktopStore((state) => state.setActiveView);
  return (
    <>
      {ready.length > 0 ? (
        <Choices
          question={t("studio.path.model.here")}
          chosen={inUse?.id}
          choices={ready.map(({ id }) => ({
            value: id,
            name: t(MODEL_TEXTS[id as ModelId].name),
          }))}
          onChoose={(id) => {
            const model = ready.find((one) => one.id === id);
            if (model) selectModel(model.id, model.path);
          }}
        />
      ) : (
        <p>{t("studio.settings.modelMissing")}</p>
      )}
      <button type="button" onClick={() => setActiveView("models")}>
        {t("studio.nav.models")}
      </button>
    </>
  );
}

function WritingMenu() {
  const t = useT();
  const { rules, cleanupLevel } = useDictationSettings();
  return (
    <>
      <Choices
        question={t("studio.rules.title")}
        chosen={presetOf(rules)}
        choices={Object.entries(PRESETS).map(([value, name]) => ({
          value,
          name: t(name),
        }))}
        onChoose={(preset) =>
          changeDictationSettings({
            rules: { ...rules, ...RULE_PRESETS[preset as RulePreset] },
          })
        }
      />
      <Choices
        question={t("studio.group.cleanup")}
        chosen={cleanupLevel}
        choices={CLEANUP_LEVELS.map((value) => ({
          value,
          name: t(CLEANUP[value]),
        }))}
        onChoose={(level) =>
          changeDictationSettings({ cleanupLevel: level as CleanupLevel })
        }
      />
    </>
  );
}

function PasteMenu() {
  const t = useT();
  const { autoPaste, pasteWhere } = useDictationSettings();
  return (
    <>
      <StudioOption
        title={t("studio.paste.auto")}
        checked={autoPaste}
        onChange={(autoPaste) => changeDictationSettings({ autoPaste })}
      />
      {/* Only Windows says which window is in front. */}
      {isWindowsPlatform() && autoPaste && (
        <Choices
          question={t("studio.paste.where")}
          chosen={pasteWhere}
          choices={[
            { value: "start", name: t("studio.paste.where.start") },
            { value: "current", name: t("studio.paste.where.current") },
          ]}
          onChoose={(where) =>
            changeDictationSettings({
              pasteWhere: where === "current" ? "current" : "start",
            })
          }
        />
      )}
    </>
  );
}

type Stage = {
  id: string;
  name: string;
  value: string;
  detail: string;
  /** The pages of the settings with the rest. */
  more: SettingsGroup[];
  menu: ReactNode;
};

/** What each stage does now, in the words of its settings. */
function useStages(): Stage[] {
  const t = useT();
  const order = useMicOrder((state) => state.order);
  const source = useDesktopStore((state) => state.captureSource);
  const language = useDesktopStore((state) => state.sttLanguage);
  const modelPath = useDesktopStore((state) => state.whisperConfig.modelPath);
  const service = useProviderStore((state) => state.preferences.stt);
  const online = useServiceHears();
  const { models, status } = useModelInstall();
  const { languages, rules, cleanupLevel, autoPaste, pasteWhere } =
    useDictationSettings();
  useEffect(() => {
    if (isTauriRuntime()) void lookForModels(modelPath);
  }, [modelPath]);
  const model = models.find(({ path }) => path === status?.path);
  const preset = presetOf(rules);
  return [
    {
      id: "microphone",
      name: t("studio.path.mic"),
      value: order[0]?.deviceId
        ? order[0].label || t("studio.mic.title")
        : t("studio.path.mic.default"),
      detail: source === "microphone" ? "" : t(`studio.source.${source}`),
      more: ["microphone"],
      menu: <MicrophoneMenu />,
    },
    {
      id: "language",
      name: t("studio.path.language"),
      value:
        language === "auto"
          ? t("studio.path.language.auto")
          : languageName(language, t.locale, language),
      detail:
        language === "auto"
          ? languages.map((one) => languageName(one, t.locale, one)).join(", ")
          : "",
      more: ["languages"],
      menu: <LanguageMenu />,
    },
    {
      id: "model",
      name: t("studio.settings.whisperTitle"),
      value:
        online && service.provider !== "local"
          ? providerName(service.provider)
          : model
            ? t(MODEL_TEXTS[model.id as ModelId].name)
            : t(
                status?.ready
                  ? "studio.path.model.own"
                  : "studio.path.model.none",
              ),
      detail: t(online ? "studio.path.online" : "studio.path.here"),
      more: ["model"],
      menu: <ModelMenu />,
    },
    {
      id: "writing",
      name: t("studio.group.writing"),
      value: preset ? t(PRESETS[preset]) : t("studio.path.writing.own"),
      detail: t("studio.path.cleanup", {
        level: t(CLEANUP[cleanupLevel]).toLocaleLowerCase(t.locale),
      }),
      more: ["writing", "cleanup"],
      menu: <WritingMenu />,
    },
    {
      id: "paste",
      name: t("studio.group.paste"),
      value: t(autoPaste ? "studio.path.paste.auto" : "studio.path.paste.copy"),
      detail:
        autoPaste && isWindowsPlatform()
          ? t(
              pasteWhere === "current"
                ? "studio.path.paste.current"
                : "studio.path.paste.start",
            )
          : "",
      more: ["paste"],
      menu: <PasteMenu />,
    },
  ];
}

/**
 * The way of a voice to its text, stage by stage. Each says what it does now,
 * and opens the settings that matter most, right there.
 */
export function VoicePath() {
  const t = useT();
  const stages = useStages();
  const state = useDesktopStore((store) => store.recordingState);
  const setActiveView = useDesktopStore((store) => store.setActiveView);
  const [open, setOpen] = useState<string>();
  const list = useRef<HTMLOListElement>(null);
  const progress = PROGRESS[state];

  useEffect(() => {
    if (!open) return;
    // Near the lower edge of the window, the page makes room for it.
    list.current
      ?.querySelector(".studio-path-menu")
      ?.scrollIntoView({ block: "nearest" });
    const outside = (event: Event) => {
      const item = list.current?.querySelector(`[data-stage="${open}"]`);
      if (!item?.contains(event.target as Node)) setOpen(undefined);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);

  return (
    <ol
      ref={list}
      className="studio-path"
      aria-label={t("studio.settings.path")}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        list.current
          ?.querySelector<HTMLElement>(`[data-stage="${open}"] > button`)
          ?.focus();
        setOpen(undefined);
      }}
    >
      {stages.map(({ id, name, value, detail, more, menu }, index) => (
        <li
          key={id}
          data-stage={id}
          data-state={
            !progress
              ? undefined
              : index < progress.done
                ? "done"
                : index === progress.working
                  ? "working"
                  : undefined
          }
        >
          <button
            type="button"
            aria-expanded={open === id}
            title={[value, detail].filter(Boolean).join(", ")}
            onClick={() => setOpen(open === id ? undefined : id)}
          >
            <span>{name}</span>
            <strong>{value}</strong>
            <small>{detail}</small>
          </button>
          {open === id && (
            <div className="studio-path-menu" role="group" aria-label={name}>
              {menu}
              {more.map((group) => (
                <button
                  key={group}
                  type="button"
                  onClick={() => {
                    openGroup(group);
                    setActiveView("settings");
                  }}
                >
                  {t("studio.path.more", {
                    page: t(GROUP_TEXTS[group].title),
                  })}
                </button>
              ))}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
