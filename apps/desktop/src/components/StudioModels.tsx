import { useEffect, useState } from "react";
import {
  Cpu,
  RefreshCw,
  Route,
  ShieldCheck,
  Terminal,
  ArrowUpRight,
  Check,
} from "lucide-react";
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
import { askForSetting } from "../settingsPage";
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

export default function StudioModels() {
  const [tab, setTab] = useState<ModelTask | "providers">("providers");
  const { refreshKeyStatus, message } = useProviderStore();
  const setActiveView = useDesktopStore((state) => state.setActiveView);
  const t = useT();
  useEffect(() => {
    void refreshKeyStatus();
  }, [refreshKeyStatus]);
  return (
    <div className="studio-page">
      <div className="studio-page-heading">
        <div>
          <p className="studio-eyebrow">{t("studio.models.eyebrow")}</p>
          <h1>{t("studio.models.title")}</h1>
          <p>{t("studio.models.subtitle")}</p>
        </div>
        <span className="studio-chip">
          <ShieldCheck size={15} /> {t("studio.models.chip")}
        </span>
      </div>
      <div className="studio-tabs">
        {(["providers", "stt", "tts", "text"] as const).map((value) => (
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
      {tab === "providers" ? (
        <>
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
              onClick={() => {
                askForSetting("model");
                setActiveView("settings");
              }}
            >
              {t("studio.models.manageLocal")} <span>→</span>
            </button>
          </div>
          <div className="studio-grid workflow">
            <section className="studio-card">
              <h3>{t("studio.models.workflowTitle")}</h3>
              <p className="studio-muted">{t("studio.models.workflowBody")}</p>
              {(["stt", "tts", "text"] as const).map((task) => (
                <button
                  key={task}
                  className="studio-workflow-row"
                  onClick={() => setTab(task)}
                >
                  <span>{t(TASK_NAMES[task])}</span>
                  <span>{t("studio.models.chooseModel")}</span>
                </button>
              ))}
            </section>
            <section className="studio-privacy-card">
              <ShieldCheck size={27} />
              <h3>{t("studio.models.controlTitle")}</h3>
              <p>{t("studio.models.controlBody")}</p>
              <span>
                <Check size={13} /> {t("studio.models.privateDefault")}
              </span>
            </section>
          </div>
        </>
      ) : tab === "stt" ? (
        <section className="studio-card studio-speech-card">
          <h2>{t(TASK_NAMES.stt)}</h2>
          <p className="studio-muted">{t("studio.speechModel.hint")}</p>
          <StudioModelSelector task="stt" />
          <SpeechServiceDetails />
        </section>
      ) : (
        <section className="studio-card">
          <h2>{t(TASK_NAMES[tab])}</h2>
          <p className="studio-muted">{t("studio.models.filtered")}</p>
          <StudioModelSelector task={tab} />
          {tab !== "text" && (
            <p className="studio-notice">{t("studio.models.zenNotice")}</p>
          )}
        </section>
      )}
    </div>
  );
}
