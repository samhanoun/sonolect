import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CLEANUP_LEVELS, asksSpeechModel, type CleanupLevel } from "../cleanup";
import { isTauriRuntime, isWindowsPlatform } from "../desktopNative";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { languageName, useT, type LocaleKeys } from "../i18n";
import { unheard, useLocalModel } from "../localModel";
import {
  MODEL_TEXTS,
  lookForModels,
  selectModel,
  useModelInstall,
  type ModelId,
} from "../modelInstall";
import {
  changeMicOrder,
  listMicrophones,
  preferMicrophone,
  refreshOrder,
  useMicOrder,
  type Microphone,
} from "../microphone";
import { microphonePermission } from "../preflight";
import { providerName, useProviderStore } from "../providerSettings";
import { GROUP_TEXTS, type SettingsGroup } from "../settingsIndex";
import { openGroup } from "../settingsPage";
import { isOnThisComputer } from "../speechServices";
import { useDesktopStore, type RecordingState } from "../store/appStore";
import { isOnlineSource } from "../textEngine";
import { RULE_PRESETS, presetOf, type RulePreset } from "../textRules";
import { UnheardNotice } from "./StudioModelHints";
import { StudioOption } from "./StudioOption";
import { useMicrophoneTest } from "./useMicrophoneTest";
import { useLanguagesInUse, useServiceHears } from "./useSpeechModel";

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
  const label = order[0]?.label || t("studio.mic.title");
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
          : [
              {
                value: chosen,
                // Nothing is known of it before the first look.
                name: microphones.length
                  ? t("studio.path.mic.away", { name: label })
                  : label,
              },
            ]),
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
  // The one that was in use stays, for the way back.
  const [first] = useState(language);
  // All of them are on the page of the settings.
  const codes = [...new Set([...mine, first, language])].filter(
    (code) => code !== "auto",
  );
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
  const service = useProviderStore((state) => state.preferences.stt);
  const setActiveView = useDesktopStore((state) => state.setActiveView);
  return (
    <>
      {useServiceHears() && service.provider !== "local" ? (
        <p>
          {t(
            service.model.trim()
              ? "studio.path.model.service"
              : "studio.path.model.noService",
            {
              service: providerName(service.provider),
              model: service.model,
            },
          )}
        </p>
      ) : (
        <LocalModels />
      )}
      <button type="button" onClick={() => setActiveView("models")}>
        {t("studio.nav.models")}
      </button>
    </>
  );
}

/** The models on this computer, as the palette offers them. */
function LocalModels() {
  const t = useT();
  const spoken = useLanguagesInUse();
  const { models, status } = useModelInstall();
  const inUse = status?.ready ? status.path : "";
  // One that does not hear the user is not offered.
  const ready = models.filter(
    (model) =>
      model.installed &&
      (model.path === inUse || !unheard(model, spoken).length),
  );
  const own = inUse && !models.some(({ path }) => path === inUse);
  if (!ready.length && !own) return <p>{t("studio.settings.modelMissing")}</p>;
  return (
    <>
      <div role="group" aria-label={t("studio.path.model.here")}>
        <p>{t("studio.path.model.here")}</p>
        {own && (
          <button type="button" aria-pressed="true">
            {inUse.split(/[\\/]/).at(-1)}
          </button>
        )}
        {/* No radio buttons: the arrow keys would load each on their way. */}
        {ready.map(({ id, path }) => (
          <button
            key={id}
            type="button"
            aria-pressed={path === inUse}
            onClick={() => {
              if (path !== inUse) selectModel(id, path);
            }}
          >
            {t(MODEL_TEXTS[id as ModelId].name)}
          </button>
        ))}
      </div>
      <UnheardNotice languages={spoken} choose={false} />
    </>
  );
}

/** Why an AI changes nothing, although the settings ask for it. */
function useCleanupProblem(): LocaleKeys | undefined {
  const { cleanupLevel, textModel, textSource } = useDictationSettings();
  const cloud = useDesktopStore((state) => state.privacyLevel === "cloud");
  if (cleanupLevel === "off") return undefined;
  if (!textModel) return "studio.cleanup.needsModel";
  return isOnlineSource(textSource) && !cloud
    ? "studio.textModel.online.blocked"
    : undefined;
}

function WritingMenu() {
  const t = useT();
  const { rules, cleanupLevel } = useDictationSettings();
  const problem = useCleanupProblem();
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
      {problem && (
        <p role="status" className="studio-notice">
          {t(problem)}
        </p>
      )}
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

/**
 * The microphones that are connected, or nothing while they are not known: a
 * browser names them only once it may listen.
 */
function useConnected(): readonly Microphone[] | undefined {
  const [connected, setConnected] = useState<readonly Microphone[]>();
  useEffect(() => {
    let isHere = true;
    const look = () =>
      void listMicrophones().then(
        (all) => isHere && setConnected(all.length ? all : undefined),
        () => undefined,
      );
    look();
    const devices = navigator.mediaDevices;
    devices?.addEventListener?.("devicechange", look);
    return () => {
      isHere = false;
      devices?.removeEventListener?.("devicechange", look);
    };
  }, []);
  return connected;
}

/** The microphone that will be heard, and why it is not the first choice. */
function useMicrophoneStage(): Pick<Stage, "value" | "detail"> {
  const t = useT();
  const order = useMicOrder((state) => state.order);
  const source = useDesktopStore((state) => state.captureSource);
  const connected = useConnected();
  const nameOf = (one: Microphone) => one.label || t("studio.mic.title");
  const wanted = connected ? refreshOrder(order, connected) : order;
  // As when a recording starts: the next one that is there, or the system's.
  const heard = connected
    ? wanted.find(
        ({ deviceId }) =>
          !deviceId || connected.some((one) => one.deviceId === deviceId),
      )
    : wanted[0];
  const away = wanted[0]?.deviceId && wanted[0] !== heard && wanted[0];
  return {
    value: heard?.deviceId ? nameOf(heard) : t("studio.path.mic.default"),
    detail:
      microphonePermission() === "denied"
        ? t("studio.path.mic.blocked")
        : away
          ? t("studio.path.mic.away", { name: nameOf(away) })
          : source === "microphone"
            ? ""
            : t(`studio.source.${source}`),
  };
}

/** What hears a dictation, and where. */
function useModelStage(): Pick<Stage, "value" | "detail"> {
  const t = useT();
  const modelPath = useDesktopStore((state) => state.whisperConfig.modelPath);
  const { stt, speechServer } = useProviderStore((state) => state.preferences);
  const isService = useServiceHears();
  const { models, status } = useModelInstall();
  useEffect(() => {
    if (isTauriRuntime()) void lookForModels(modelPath);
  }, [modelPath]);
  if (isService && stt.provider !== "local")
    return {
      value: providerName(stt.provider),
      detail: t(
        !stt.model.trim()
          ? "studio.path.model.unset"
          : stt.provider === "server" && isOnThisComputer(speechServer ?? "")
            ? "studio.path.here"
            : "studio.path.online",
      ),
    };
  // Without a model, the path of the one that could be there is known.
  const model =
    status?.ready &&
    models.find(({ path, installed }) => installed && path === status.path);
  return {
    value: !status
      ? ""
      : model
        ? t(MODEL_TEXTS[model.id as ModelId].name)
        : t(status.ready ? "studio.path.model.own" : "studio.path.model.none"),
    detail: status?.ready ? t("studio.path.here") : "",
  };
}

/** The language that dictations are translated into, or that nobody can yet. */
function useTranslated(): string {
  const t = useT();
  const settings = useDictationSettings();
  const cloud = useDesktopStore((state) => state.privacyLevel === "cloud");
  const isService = useServiceHears();
  const model = useLocalModel((state) => state.model);
  const { translateTo, textModel, textSource } = settings;
  if (!translateTo) return "";
  const bySpeech = asksSpeechModel(settings) && !isService;
  const byText = Boolean(textModel) && (cloud || !isOnlineSource(textSource));
  // Nothing is said before it is known what the speech model can do.
  if (bySpeech && !byText && !model) return "";
  return byText || (bySpeech && model?.ready && model.translates)
    ? t("studio.path.translated", {
        language: languageName(translateTo, t.locale, translateTo),
      })
    : t("studio.path.translated.waits");
}

/** What each stage does now, in the words of its settings. */
function useStages(): Stage[] {
  const t = useT();
  const language = useDesktopStore((state) => state.sttLanguage);
  const { languages, rules, cleanupLevel, autoPaste, pasteWhere } =
    useDictationSettings();
  const translated = useTranslated();
  const problem = useCleanupProblem();
  const microphone = useMicrophoneStage();
  const model = useModelStage();
  const preset = presetOf(rules);
  return [
    {
      id: "microphone",
      name: t("studio.path.mic"),
      ...microphone,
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
      detail: [
        language === "auto" &&
          languages.map((one) => languageName(one, t.locale, one)).join(", "),
        translated,
      ]
        .filter(Boolean)
        .join(", "),
      more: ["languages"],
      menu: <LanguageMenu />,
    },
    {
      id: "model",
      name: t("studio.settings.whisperTitle"),
      ...model,
      more: ["model"],
      menu: <ModelMenu />,
    },
    {
      id: "writing",
      name: t("studio.group.writing"),
      value: preset ? t(PRESETS[preset]) : t("studio.path.writing.own"),
      detail: problem
        ? t("studio.path.cleanup.waits")
        : t("studio.path.cleanup", {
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
