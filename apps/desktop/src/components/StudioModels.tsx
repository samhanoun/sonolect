import { useEffect, useState, type ReactNode } from "react";
import {
  Check,
  Cpu,
  RefreshCw,
  Route,
  ShieldCheck,
  Terminal,
  ArrowUpRight,
} from "lucide-react";
import { MODEL_TABS, useModelsAsked, type ModelTab } from "../modelsAsked";
import { useDesktopStore } from "../store/appStore";
import {
  useProviderStore,
  modelsForTask,
  PROVIDER_NAMES,
  type ProviderId,
  type ModelTask,
} from "../providerSettings";
import { isTauriRuntime } from "../desktopNative";
import {
  SPEECH_MODELS,
  SPEECH_SERVICES,
  isSpeechService,
} from "../speechServices";
import { GROUP_TEXTS, type SettingsGroup } from "../settingsIndex";
import { openGroup } from "../settingsPage";
import { TextModelSettings } from "./StudioCleanup";
import { StudioLocalModel } from "./StudioLocalModel";
import { PageHeading } from "./PageHeading";
import { ProviderKey } from "./ProviderKey";
import {
  SpeechModelField,
  SpeechServiceDetails,
  SpeechServiceKeys,
  SpeechServiceMissing,
} from "./StudioSpeechModel";
import { useT, type LocaleKeys, type Translator } from "../i18n";

const TASK_NAMES: Record<ModelTask, LocaleKeys> = {
  stt: "studio.task.stt",
  tts: "studio.task.tts",
  text: "studio.task.text",
};
const CATALOG_HINTS: Record<ModelTask, LocaleKeys> = {
  stt: "studio.models.catalogHint.stt",
  tts: "studio.models.catalogHint.tts",
  text: "studio.models.catalogHint.text",
};
/** Provider brand names stay as they are; local options are translated. */
const providerName = (
  t: Translator,
  provider: keyof typeof PROVIDER_NAMES,
  task: ModelTask,
) =>
  provider === "local"
    ? t(task === "tts" ? "provider.name.localTts" : "provider.name.local")
    : provider === "server"
      ? t("provider.name.server")
      : PROVIDER_NAMES[provider];
export function StudioModelSelector({
  task,
  inlineStatus = false,
}: {
  task: ModelTask;
  /** Show catalog status beside the selector on pages without a global notice. */
  inlineStatus?: boolean;
}) {
  const {
    preferences,
    models,
    selectModel,
    refreshModels,
    busy,
    setVoice,
    message,
  } = useProviderStore();
  const t = useT();
  const taskName = t(TASK_NAMES[task]);
  const choice = preferences[task];
  const available =
    choice.provider === "local"
      ? []
      : modelsForTask(models[choice.provider], task);
  const providers = (
    {
      stt: ["local", "openrouter", ...SPEECH_SERVICES],
      tts: ["local", "openrouter"],
      text: ["openrouter", "opencode"],
    } as const
  )[task];
  const isCatalogLoadedMessage =
    choice.provider !== "local" &&
    message ===
      t.count("provider.modelsLoaded", models[choice.provider].length, {
        provider: PROVIDER_NAMES[choice.provider],
      });
  const inlineText =
    isCatalogLoadedMessage && available.length > 0
      ? t.count("provider.taskModelsLoaded", available.length, {
          provider: PROVIDER_NAMES[choice.provider as ProviderId],
          task: taskName,
        })
      : message;
  return (
    <div className="studio-model-select">
      <label>
        {t("studio.models.provider")}
        <select
          aria-label={t("studio.models.providerFor", { task: taskName })}
          value={choice.provider}
          onChange={(event) => {
            const provider = event.target.value as typeof choice.provider;
            selectModel(task, {
              provider,
              // The one to begin with, where the models are known.
              model: isSpeechService(provider)
                ? (SPEECH_MODELS[provider][0]?.id ?? "")
                : "",
            });
            if (task === "tts") setVoice("");
          }}
        >
          {providers.map((provider) => (
            <option key={provider} value={provider}>
              {providerName(t, provider, task)}
            </option>
          ))}
        </select>
      </label>
      {choice.provider === "local" ? (
        <div className="studio-hint">
          <Cpu size={18} />{" "}
          {t(
            task === "tts"
              ? "studio.models.localTtsHint"
              : "studio.models.localHint",
          )}
        </div>
      ) : isSpeechService(choice.provider) ? (
        <>
          <SpeechModelField key={choice.provider} provider={choice.provider} />
          {inlineStatus && <SpeechServiceMissing provider={choice.provider} />}
        </>
      ) : (
        <>
          <label>
            {t("studio.models.model")}
            <select
              aria-label={t("studio.models.modelFor", { task: taskName })}
              value={choice.model}
              onChange={(event) => {
                const nextId = event.target.value;
                selectModel(task, { ...choice, model: nextId });
                if (task === "tts") {
                  const nextModel = available.find(
                    (model) => model.id === nextId,
                  );
                  setVoice(nextModel?.voices[0] ?? "");
                }
              }}
            >
              <option value="">{t("studio.models.choose")}</option>
              {choice.model &&
                !available.some((model) => model.id === choice.model) && (
                  <option value={choice.model}>
                    {t("studio.models.savedSelection", {
                      model: choice.model,
                    })}
                  </option>
                )}
              {available.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.name}
                </option>
              ))}
            </select>
          </label>
          <button
            className="studio-button ghost"
            disabled={!!busy}
            onClick={() => void refreshModels(choice.provider as ProviderId)}
          >
            <RefreshCw size={15} />
            {busy === choice.provider
              ? t("studio.models.loading")
              : t("studio.models.loadCatalog")}
          </button>
          {inlineStatus && inlineText && (
            <p role="status" className="studio-inline-status">
              {inlineText}
            </p>
          )}
          {!available.length && (
            <p className="studio-muted">{t(CATALOG_HINTS[task])}</p>
          )}
        </>
      )}
    </div>
  );
}

function ProviderCard({ provider }: { provider: "openrouter" | "opencode" }) {
  const { keys, removeKey, refreshModels, busy } = useProviderStore();
  const t = useT();
  const router = provider === "openrouter";
  const Icon = router ? Route : Terminal;
  return (
    <section className="studio-card provider-card">
      <div className="studio-card-heading">
        <div className="studio-icon">
          <Icon size={24} />
        </div>
        <div>
          <h3>{PROVIDER_NAMES[provider]}</h3>
          <p>
            {router
              ? t("studio.models.routerTagline")
              : t("studio.models.zenTagline")}
          </p>
        </div>
        <span className={`studio-tag ${keys[provider] ? "green" : ""}`}>
          {keys[provider]
            ? t("studio.models.keySaved")
            : t("studio.models.noKey")}
        </span>
      </div>
      <div className="studio-tags">
        {router ? (
          <>
            <span className="studio-tag green">{t("studio.task.stt")}</span>
            <span className="studio-tag green">{t("studio.task.tts")}</span>
          </>
        ) : (
          <span className="studio-tag amber">
            {t("studio.models.noSpeech")}
          </span>
        )}
        <span className="studio-tag">{t("studio.task.text")}</span>
      </div>
      <ProviderKey provider={provider} />
      <div className="studio-card-actions">
        <button
          className="studio-link"
          onClick={() => void refreshModels(provider)}
          disabled={!!busy}
        >
          {t("studio.models.browse")} <ArrowUpRight size={13} />
        </button>
        {keys[provider] && (
          <button
            className="studio-link muted"
            onClick={() => void removeKey(provider)}
          >
            {t("studio.models.removeKey")}
          </button>
        )}
      </div>
    </section>
  );
}

/** A card of the settings, here where its model is chosen. */
function FromSettings({
  group,
  children,
}: {
  group: SettingsGroup;
  children: ReactNode;
}) {
  const t = useT();
  const setActiveView = useDesktopStore((state) => state.setActiveView);
  return (
    <div className="studio-settings-group studio-models-local">
      {children}
      <button
        type="button"
        className="studio-link"
        onClick={() => {
          openGroup(group);
          setActiveView("settings");
        }}
      >
        {t("studio.path.more", { page: t(GROUP_TEXTS[group].title) })}
      </button>
    </div>
  );
}

export default function StudioModels() {
  const [tab, setTab] = useState<ModelTab>("stt");
  // Another page asks for a part of this one.
  const asked = useModelsAsked((state) => state.tab);
  useEffect(() => {
    if (!asked) return;
    setTab(asked);
    useModelsAsked.setState({ tab: null });
  }, [asked]);
  const { refreshKeyStatus, message } = useProviderStore();
  const t = useT();
  useEffect(() => {
    void refreshKeyStatus();
  }, [refreshKeyStatus]);
  return (
    <div className="studio-page studio-models">
      <PageHeading title={t("studio.nav.models")} />
      <p className="studio-muted">{t("studio.models.workflowBody")}</p>
      <div className="studio-tabs">
        {MODEL_TABS.map((value) => (
          <button
            key={value}
            className={value === tab ? "active" : ""}
            aria-current={value === tab ? "true" : undefined}
            onClick={() => setTab(value)}
          >
            {value === "providers"
              ? t("studio.models.tabProviders")
              : t(TASK_NAMES[value])}
          </button>
        ))}
      </div>
      {!isTauriRuntime() && (
        <p className="studio-notice">{t("studio.models.previewNotice")}</p>
      )}
      {message && (
        <p role="status" className="studio-notice">
          {message}
        </p>
      )}
      {tab === "stt" && (
        <>
          <section className="studio-card studio-speech-card">
            <h2>{t("studio.models.where")}</h2>
            <p className="studio-muted">{t("studio.speechModel.hint")}</p>
            <StudioModelSelector task="stt" />
            <SpeechServiceDetails />
          </section>
          <FromSettings group="model">
            <StudioLocalModel />
          </FromSettings>
        </>
      )}
      {tab === "text" && (
        <FromSettings group="cleanup">
          <TextModelSettings />
        </FromSettings>
      )}
      {(tab === "text" || tab === "tts") && (
        <section className="studio-card">
          <h2>
            {t(tab === "text" ? "studio.models.onlineEdit" : TASK_NAMES.tts)}
          </h2>
          <p className="studio-muted">{t("studio.models.filtered")}</p>
          <StudioModelSelector task={tab} />
          {tab === "tts" && (
            <p className="studio-notice">{t("studio.models.zenNotice")}</p>
          )}
        </section>
      )}
      {tab === "providers" && (
        <>
          <div className="studio-privacy-card">
            <ShieldCheck size={22} />
            <div>
              <h3>{t("studio.models.controlTitle")}</h3>
              <p>{t("studio.models.controlBody")}</p>
            </div>
            <span>
              <Check size={15} aria-hidden="true" />
              {t("studio.models.privateDefault")}
            </span>
          </div>
          <div className="studio-grid two">
            <ProviderCard provider="openrouter" />
            <ProviderCard provider="opencode" />
          </div>
          <SpeechServiceKeys />
          <div className="studio-local-callout">
            <div className="studio-icon">
              <Cpu size={25} />
            </div>
            <div>
              <h3>{t("studio.models.localTitle")}</h3>
              <p>{t("studio.models.localBody")}</p>
            </div>
            <button
              className="studio-button secondary"
              onClick={() => setTab("stt")}
            >
              {t("studio.models.manageLocal")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
