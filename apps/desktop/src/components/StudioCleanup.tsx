import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Download, Play, Plus, RefreshCw, Trash2, X } from "lucide-react";
import {
  APP_KINDS,
  LONGEST_NOTE,
  TONES,
  type AppKind,
  type AppStyle,
  type StyledApp,
  type Tone,
} from "../appStyles";
import {
  CLEANUP_LEVELS,
  CLEANUP_SECONDS,
  TRANSLATE_WITH,
  asksSpeechModel,
  cleanUpDictation,
  cleanupFrom,
  warmCleanup,
  type CleanedDictation,
  type CleanupLevel,
  type CleanupReason,
  type TranslateWith,
} from "../cleanup";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { languageName, useT, type LocaleKeys, type Translator } from "../i18n";
import { lastApp } from "../pasteTarget";
import {
  PROVIDER_NAMES,
  modelsForTask,
  useProviderStore,
} from "../providerSettings";
import { useDesktopStore } from "../store/appStore";
import {
  MODEL_IDS,
  MODEL_TEXTS,
  lookForModels,
  useModelInstall,
} from "../modelInstall";
import { askForSetting } from "../settingsPage";
import {
  KEEP_MINUTES,
  SUGGESTED_MODELS,
  TEXT_SOURCES,
  downloadTextModel,
  isOnlineSource,
  startOllama,
  stopTextModelDownload,
  textEngineStatus,
  textModelFrom,
  unloadTextModel,
  useTextModelDownload,
  type EngineStatus,
  type TextModel,
  type TextSource,
} from "../textEngine";
import { useServerStatus } from "../useServerStatus";
import { shortList } from "../languageList";
import { ServerAddress } from "./ServerAddress";
import { WrittenLanguageOptions } from "./StudioLanguages";
import { useModelThatHears, useServiceHears } from "./useSpeechModel";
import { StudioOption } from "./StudioOption";

const LEVELS: Record<
  CleanupLevel,
  [name: LocaleKeys, effect: LocaleKeys, example: LocaleKeys]
> = {
  off: [
    "studio.cleanup.off",
    "studio.cleanup.off.effect",
    "studio.cleanup.off.example",
  ],
  light: [
    "studio.cleanup.light",
    "studio.cleanup.light.effect",
    "studio.cleanup.light.example",
  ],
  medium: [
    "studio.cleanup.medium",
    "studio.cleanup.medium.effect",
    "studio.cleanup.medium.example",
  ],
  strong: [
    "studio.cleanup.strong",
    "studio.cleanup.strong.effect",
    "studio.cleanup.strong.example",
  ],
};

const WHY: Record<CleanupReason, LocaleKeys> = {
  skipped: "studio.cleanup.why.skipped",
  loading: "studio.cleanup.why.loading",
  slow: "studio.cleanup.why.slow",
  cancelled: "studio.cleanup.why.cancelled",
  failed: "studio.cleanup.why.failed",
  changed: "studio.cleanup.why.changed",
};

const SOURCE_NAMES: Record<TextSource, LocaleKeys> = {
  ollama: "studio.textModel.source.ollama",
  server: "studio.textModel.source.server",
  openrouter: "studio.textModel.source.openrouter",
  opencode: "studio.textModel.source.opencode",
};

/** How each kind of app is called, with some that belong to it. */
export const KIND_NAMES: Record<
  AppKind,
  [name: LocaleKeys, examples: LocaleKeys]
> = {
  chat: ["studio.styles.chat", "studio.styles.chat.examples"],
  email: ["studio.styles.email", "studio.styles.email.examples"],
  documents: ["studio.styles.documents", "studio.styles.documents.examples"],
  code: ["studio.styles.code", "studio.styles.code.examples"],
  other: ["studio.styles.rest", "studio.styles.rest.examples"],
};

const TONE_NAMES: Record<Tone, LocaleKeys> = {
  asSpoken: "studio.styles.tone.asSpoken",
  casual: "studio.styles.tone.casual",
  neutral: "studio.styles.tone.neutral",
  formal: "studio.styles.tone.formal",
};

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** "5.2 GB", in the language of the interface. */
const size = (bytes: number, t: Translator) =>
  new Intl.NumberFormat(t.locale, {
    style: "unit",
    unit: "gigabyte",
    maximumFractionDigits: 1,
  }).format(bytes / 1e9);

const seconds = (value: number, t: Translator) =>
  new Intl.NumberFormat(t.locale, {
    style: "unit",
    unit: "second",
    unitDisplay: "long",
    maximumFractionDigits: 1,
  }).format(value);

/** Everything about the text model that cleans up dictations. */
export function StudioCleanup() {
  return (
    <>
      <Level />
      <TextModelSettings />
      <Limits />
      <Styles />
    </>
  );
}

function Level() {
  const t = useT();
  const { cleanupLevel, textModel } = useDictationSettings();
  return (
    <section className="studio-card" aria-labelledby="cleanup-level">
      <h3 id="cleanup-level">{t("studio.cleanup.title")}</h3>
      <p className="studio-muted">{t("studio.cleanup.hint")}</p>
      <p className="studio-textai-said">
        <span>{t("studio.cleanup.said")}</span> {t("studio.cleanup.example")}
      </p>
      <div
        className="studio-choices"
        role="radiogroup"
        aria-labelledby="cleanup-level"
      >
        {CLEANUP_LEVELS.map((level) => {
          const [name, effect, example] = LEVELS[level];
          return (
            <label key={level} className="studio-choice">
              <input
                type="radio"
                name="cleanup-level"
                checked={cleanupLevel === level}
                onChange={() =>
                  changeDictationSettings({ cleanupLevel: level })
                }
              />
              <strong>{t(name)}</strong>
              <small>{t(effect)}</small>
              <span className="studio-textai-example">{t(example)}</span>
            </label>
          );
        })}
      </div>
      {cleanupLevel !== "off" && !textModel && (
        <p role="status" className="studio-notice">
          {t("studio.cleanup.needsModel")}
        </p>
      )}
      <TryOut />
    </section>
  );
}

/** Cleans up a text with the settings as they are, and says how long it took. */
function TryOut() {
  const t = useT();
  const result = useId();
  const [said, setSaid] = useState<string>();
  const [state, setState] = useState<"idle" | "loading" | "working">("idle");
  const [cleaned, setCleaned] = useState<CleanedDictation>();
  const { textModel, cleanupLevel, translateTo } = useDictationSettings();
  const text = said ?? t("studio.cleanup.example");

  const tryIt = async () => {
    const settings = useDictationSettings.getState();
    const { dictionaryEntries, snippets } = useDesktopStore.getState();
    const options = {
      dictionary: dictionaryEntries,
      snippets,
      language: said === undefined ? t.locale : undefined,
      rules: settings.rules,
    };
    const how = cleanupFrom(
      settings,
      null,
      () => useDesktopStore.getState().privacyLevel === "cloud",
    );
    setCleaned(undefined);
    // The model is loaded first, as it is while the user speaks.
    setState("loading");
    const wrong = await warmCleanup(options, how);
    setState("working");
    setCleaned(
      await cleanUpDictation(text, options, {
        ...how,
        ready: Promise.resolve(wrong),
      }),
    );
    setState("idle");
  };

  if (!textModel || (cleanupLevel === "off" && !translateTo)) return null;
  return (
    <div className="studio-textai-try">
      <div className="studio-tryout">
        <label>
          {t("studio.cleanup.try.said")}
          <textarea
            rows={4}
            value={text}
            onChange={(event) => setSaid(event.target.value)}
          />
        </label>
        <div>
          <span id={result}>{t("studio.cleanup.try.result")}</span>
          <output aria-labelledby={result}>{cleaned?.text}</output>
        </div>
      </div>
      <div className="studio-textai-actions">
        <button
          type="button"
          className="studio-button secondary"
          disabled={state !== "idle" || !text.trim()}
          onClick={() => void tryIt()}
        >
          <Play size={15} aria-hidden="true" />
          {t("studio.cleanup.try")}
        </button>
        <span role="status">
          {state === "loading" && t("studio.textModel.loading")}
          {state === "working" && t("studio.common.working")}
          {cleaned?.by === "model" &&
            t("studio.cleanup.try.took", {
              time: seconds(cleaned.ms / 1000, t),
            })}
          {cleaned?.why && t(WHY[cleaned.why])}
          {cleaned?.why === "failed" && ` ${cleaned.error}`}
        </span>
      </div>
    </div>
  );
}

/** What the server says, asked again when the source or address changes. */
function useEngine(source: TextSource, address: string) {
  const nowhere = isOnlineSource(source) || (source === "server" && !address);
  const ask = useMemo(
    () => (nowhere ? undefined : () => textEngineStatus({ source, address })),
    [nowhere, source, address],
  );
  return useServerStatus(ask);
}

/** The text model: where it runs, which one, and how long it stays. */
export function TextModelSettings() {
  const t = useT();
  const settings = useDictationSettings();
  const { textSource, textAddress, textModel } = settings;
  const cloud = useDesktopStore((state) => state.privacyLevel === "cloud");
  const engine = useEngine(textSource, textAddress);
  const [message, setMessage] = useState("");
  const online = isOnlineSource(textSource);
  const models = engine.status?.models ?? [];
  const chosen = models.find(({ id }) => id === textModel);

  const act = async (work: Promise<unknown>) => {
    setMessage("");
    try {
      await work;
      engine.look();
    } catch (error) {
      setMessage(messageOf(error));
    }
  };
  const start = () =>
    act(
      startOllama().then(
        // It takes a moment before it answers.
        () => new Promise((resolve) => setTimeout(resolve, 3000)),
      ),
    );

  return (
    <section className="studio-card" aria-labelledby="text-model">
      <h3 id="text-model">{t("studio.textModel.title")}</h3>
      <p className="studio-muted">{t("studio.textModel.hint")}</p>
      <div className="studio-form-grid studio-form-grid-two">
        <label className="studio-long-choice">
          {t("studio.textModel.source")}
          <select
            value={textSource}
            onChange={(event) => {
              setMessage("");
              // The models and addresses of one are not those of another.
              changeDictationSettings({
                textSource: event.target.value as TextSource,
                textAddress: "",
                textModel: "",
              });
            }}
          >
            {TEXT_SOURCES.map((source) => (
              <option key={source} value={source}>
                {t(SOURCE_NAMES[source])}
              </option>
            ))}
          </select>
        </label>
        {online ? (
          <OnlineModels source={textSource} />
        ) : (
          <label>
            {t("studio.textModel.model")}
            <ModelSelect models={models} cloud={cloud} />
          </label>
        )}
      </div>
      {textSource === "server" && (
        <ServerAddress
          key={textAddress}
          address={textAddress}
          example="http://127.0.0.1:1234"
          hint={t("studio.textModel.address.hint")}
          onConnect={(textAddress) =>
            changeDictationSettings({ textAddress, textModel: "" })
          }
        />
      )}
      {online ? (
        <p className="studio-muted studio-textai-status">
          {t(
            cloud
              ? "studio.textModel.online.sends"
              : "studio.textModel.online.blocked",
          )}
        </p>
      ) : (
        <>
          <div className="studio-textai-actions">
            <span role="status" className="studio-textai-status">
              <EngineLine {...engine} chosen={chosen} />
            </span>
            {textSource === "ollama" &&
              engine.status?.installed &&
              !engine.status.running && (
                <button
                  type="button"
                  className="studio-button secondary"
                  onClick={() => void start()}
                >
                  <Play size={15} aria-hidden="true" />
                  {t("studio.textModel.start")}
                </button>
              )}
            {textSource === "ollama" && chosen?.loaded && (
              <button
                type="button"
                className="studio-button ghost"
                onClick={() =>
                  void act(unloadTextModel(textModelFrom(settings)))
                }
              >
                {t("studio.textModel.unload")}
              </button>
            )}
            <button
              type="button"
              className="studio-button ghost"
              disabled={engine.looking}
              onClick={engine.look}
            >
              <RefreshCw size={15} aria-hidden="true" />
              {t("studio.textModel.look")}
            </button>
          </div>
          {/* Ollama lists models that run on its own servers too. */}
          {chosen?.online && (
            <p className="studio-muted studio-textai-status">
              {t(
                cloud
                  ? "studio.textModel.online.sends"
                  : "studio.textModel.online.blocked",
              )}
            </p>
          )}
          {engine.status?.unencrypted && (
            <p className="studio-muted studio-textai-status">
              {t("studio.textModel.unencrypted")}
            </p>
          )}
          {textSource === "ollama" && (
            <>
              <label className="studio-textai-keep">
                {t("studio.textModel.keep")}
                <select
                  value={settings.textKeepMinutes}
                  onChange={(event) =>
                    changeDictationSettings({
                      textKeepMinutes: Number(event.target.value),
                    })
                  }
                >
                  {KEEP_MINUTES.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {new Intl.NumberFormat(t.locale, {
                        style: "unit",
                        unit: "minute",
                        unitDisplay: "long",
                      }).format(minutes)}
                    </option>
                  ))}
                </select>
              </label>
              {engine.status?.running && (
                <Suggestions
                  installed={models}
                  address={textAddress}
                  onAdded={engine.look}
                />
              )}
            </>
          )}
        </>
      )}
      {message && (
        <p role="status" className="studio-notice">
          {message}
        </p>
      )}
    </section>
  );
}

function ModelSelect({
  models,
  cloud,
}: {
  models: readonly TextModel[];
  cloud: boolean;
}) {
  const t = useT();
  const { textModel } = useDictationSettings();
  return (
    <select
      value={textModel}
      onChange={(event) =>
        changeDictationSettings({ textModel: event.target.value })
      }
    >
      <option value="">{t("studio.textModel.choose")}</option>
      {/* Chosen before, and not there now: it says so instead of vanishing. */}
      {textModel && !models.some(({ id }) => id === textModel) && (
        <option value={textModel}>{textModel}</option>
      )}
      {models.map(({ id, bytes, online }) => (
        <option key={id} value={id} disabled={online && !cloud}>
          {[
            id,
            bytes > 0 && !online && size(bytes, t),
            online && t("studio.textModel.runsOnline"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </option>
      ))}
    </select>
  );
}

/** One line on how the server and the model are doing. */
function EngineLine({
  status,
  error,
  looking,
  chosen,
}: {
  status: EngineStatus | undefined;
  error: string | undefined;
  looking: boolean;
  chosen: TextModel | undefined;
}) {
  const t = useT();
  const { textSource, textAddress, textModel } = useDictationSettings();
  if (looking && !status) return t("studio.textModel.looking");
  if (error) return error;
  if (!status)
    return textSource === "server" && !textAddress
      ? t("studio.textModel.noAddress")
      : null;
  if (!status.running)
    return t(
      textSource === "server"
        ? "studio.textModel.noServer"
        : status.installed
          ? "studio.textModel.stopped"
          : "studio.textModel.notInstalled",
    );
  if (textModel && !chosen) return t("studio.textModel.gone");
  if (chosen?.loaded && chosen.onCard < 100)
    return t("studio.textModel.partlyOnCard", { percent: chosen.onCard });
  if (chosen?.loaded) return t("studio.textModel.ready");
  if (!status.models.length) return t("studio.textModel.noModels");
  return t("studio.textModel.running", { address: status.address });
}

function OnlineModels({ source }: { source: TextSource }) {
  const t = useT();
  const { textModel } = useDictationSettings();
  const { models, keys, busy, message, refreshModels, refreshKeyStatus } =
    useProviderStore();
  const provider = source === "opencode" ? "opencode" : "openrouter";
  useEffect(() => void refreshKeyStatus(), [refreshKeyStatus]);
  const offered = modelsForTask(models[provider], "text");
  return (
    <div>
      <label>
        {t("studio.textModel.model")}
        <span className="studio-input-action">
          <select
            value={textModel}
            onChange={(event) =>
              changeDictationSettings({ textModel: event.target.value })
            }
          >
            <option value="">{t("studio.textModel.choose")}</option>
            {textModel && !offered.some(({ id }) => id === textModel) && (
              <option value={textModel}>{textModel}</option>
            )}
            {offered.map(({ id, name }) => (
              <option key={id} value={id}>
                {name || id}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="studio-button secondary"
            disabled={busy !== null}
            onClick={() => void refreshModels(provider)}
          >
            {t("studio.textModel.loadList")}
          </button>
        </span>
      </label>
      <p role="status" className="studio-muted studio-textai-status">
        {keys[provider]
          ? message
          : t("studio.textModel.noKey", { provider: PROVIDER_NAMES[provider] })}
      </p>
    </div>
  );
}

/** Small models that do well, for Ollama to download. */
function Suggestions({
  installed,
  address,
  onAdded,
}: {
  installed: readonly TextModel[];
  address: string;
  onAdded: () => void;
}) {
  const t = useT();
  const { model, doneBytes, totalBytes, error } = useTextModelDownload();
  const missing = SUGGESTED_MODELS.filter(
    ({ id }) => !installed.some((there) => there.id === id),
  );
  const add = async (id: string) => {
    if (!(await downloadTextModel(address, id))) return;
    onAdded();
    if (!useDictationSettings.getState().textModel)
      changeDictationSettings({ textModel: id });
  };
  if (!missing.length) return null;
  return (
    <details
      className="studio-details"
      open={installed.length === 0 || !!model}
    >
      <summary>{t("studio.textModel.more")}</summary>
      <p className="studio-muted">{t("studio.textModel.more.hint")}</p>
      <ul className="studio-textai-rows">
        {missing.map(({ id, name, bytes }) => (
          <li key={id}>
            <span className="studio-textai-name">
              <strong>{name}</strong>
              <small>{size(bytes, t)}</small>
            </span>
            {model === id ? (
              <>
                <progress
                  className="studio-textai-progress"
                  aria-label={t("studio.textModel.downloading", {
                    model: name,
                  })}
                  // Without a value it moves: nothing is known yet.
                  {...(totalBytes ? { value: doneBytes, max: totalBytes } : {})}
                />
                <button
                  type="button"
                  className="studio-button ghost"
                  onClick={() => void stopTextModelDownload()}
                >
                  <X size={15} aria-hidden="true" />
                  {t("studio.common.cancel")}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="studio-button secondary"
                disabled={Boolean(model)}
                aria-label={t("studio.textModel.download.name", {
                  model: name,
                })}
                onClick={() => void add(id)}
              >
                <Download size={15} aria-hidden="true" />
                {t("studio.textModel.download")}
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="status" className="studio-notice">
          {error}
        </p>
      )}
    </details>
  );
}

/**
 * Who translates: the text model or, into English, a speech model that can.
 * Says what is missing when nobody does.
 */
function WhoTranslates() {
  const t = useT();
  const { textModel, translateTo, translateWith, keepDictations } =
    useDictationSettings();
  const model = useModelThatHears();
  const service = useServiceHears();
  const models = useModelInstall((state) => state.models);
  const able = MODEL_IDS.filter((id) =>
    models.some((one) => one.id === id && one.translates),
  );
  const path = useDesktopStore((state) => state.whisperConfig.modelPath);
  const unknown = models.length === 0;
  useEffect(() => {
    if (unknown) void lookForModels(path);
  }, [unknown, path]);
  const setActiveView = useDesktopStore((state) => state.setActiveView);
  const bySpeech = asksSpeechModel({ translateTo, translateWith });
  const choose = (card: string, label: LocaleKeys) => (
    <button
      type="button"
      className="studio-link"
      onClick={() => {
        askForSetting(card);
        setActiveView("settings");
      }}
    >
      {t(label)}
    </button>
  );
  return (
    <>
      {translateTo === "en" && (
        <label className="studio-textai-keep">
          {t("studio.cleanup.translateWith")}
          <select
            value={translateWith}
            aria-describedby="translate-with-effect"
            onChange={(event) =>
              changeDictationSettings({
                translateWith: event.target.value as TranslateWith,
              })
            }
          >
            {TRANSLATE_WITH.map((who) => (
              <option key={who} value={who}>
                {t(`studio.cleanup.translateWith.${who}`)}
              </option>
            ))}
          </select>
        </label>
      )}
      {bySpeech && (
        <p id="translate-with-effect" className="studio-muted">
          {t(
            keepDictations === "all"
              ? "studio.cleanup.translateWith.speech.effect"
              : "studio.cleanup.translateWith.speech.notKept",
          )}
        </p>
      )}
      {bySpeech && service ? (
        <p role="status" className="studio-notice">
          {textModel ? (
            t("studio.cleanup.translateWith.service.text")
          ) : (
            <>
              {t("studio.cleanup.translateWith.service.nobody")}{" "}
              {choose("text-model", "studio.textModel.choose")}
            </>
          )}
        </p>
      ) : bySpeech && model?.translates !== true ? (
        <p role="status" className="studio-notice">
          {t("studio.cleanup.translateWith.unable", {
            models: new Intl.ListFormat(t.locale).format(
              able.map((id) => MODEL_TEXTS[id].file),
            ),
          })}{" "}
          {t(
            textModel
              ? "studio.cleanup.translateWith.untilThen"
              : "studio.cleanup.translateWith.nobody",
          )}{" "}
          {choose("model", "notice.action.chooseOnlineModel")}
        </p>
      ) : (
        !bySpeech &&
        !textModel && (
          <p role="status" className="studio-notice">
            {t("studio.cleanup.translate.needsModel")}{" "}
            {choose("text-model", "studio.textModel.choose")}
          </p>
        )
      )}
    </>
  );
}

/** Dictations written in another language than the one they are spoken in. */
export function TranslateDictations() {
  const t = useT();
  const { translateTo } = useDictationSettings();
  return (
    <section className="studio-card" aria-labelledby="translate-dictations">
      <h3 id="translate-dictations">{t("studio.cleanup.translation")}</h3>
      <label>
        {t("studio.cleanup.translate")}
        <select
          value={translateTo}
          onChange={(event) =>
            changeDictationSettings({ translateTo: event.target.value })
          }
        >
          <option value="">{t("studio.cleanup.translate.no")}</option>
          <WrittenLanguageOptions chosen={translateTo} />
        </select>
      </label>
      {translateTo && <WhoTranslates />}
    </section>
  );
}

/** How long the clean-up may take, and which languages it is for. */
function Limits() {
  const t = useT();
  const { cleanupSeconds, cleanupLanguages, ...settings } =
    useDictationSettings();
  const mine = settings.languages;
  const named = (code: string, name: string) =>
    languageName(code, t.locale, name);
  return (
    <section className="studio-card" aria-labelledby="cleanup-time">
      <h3 id="cleanup-time">{t("studio.cleanup.limits")}</h3>
      <label>
        {t("studio.cleanup.seconds")}
        <select
          value={cleanupSeconds}
          aria-describedby="cleanup-seconds-hint"
          onChange={(event) =>
            changeDictationSettings({
              cleanupSeconds: Number(event.target.value),
            })
          }
        >
          {CLEANUP_SECONDS.map((value) => (
            <option key={value} value={value}>
              {seconds(value, t)}
            </option>
          ))}
        </select>
      </label>
      <p id="cleanup-seconds-hint" className="studio-muted">
        {t("studio.cleanup.seconds.hint")}
      </p>
      <details className="studio-details">
        <summary>
          {cleanupLanguages.length
            ? t("studio.cleanup.languages.some", {
                languages: new Intl.ListFormat(t.locale).format(
                  cleanupLanguages.map((code) => named(code, code)),
                ),
              })
            : t("studio.cleanup.languages.all")}
        </summary>
        <fieldset className="studio-textai-languages">
          <legend>{t("studio.cleanup.languages.hint")}</legend>
          {shortList([...mine, ...cleanupLanguages]).map(({ code, name }) => (
            <label key={code}>
              <input
                type="checkbox"
                checked={cleanupLanguages.includes(code)}
                onChange={(event) =>
                  changeDictationSettings({
                    cleanupLanguages: event.target.checked
                      ? [...cleanupLanguages, code]
                      : cleanupLanguages.filter((one) => one !== code),
                  })
                }
              />
              {named(code, name)}
            </label>
          ))}
        </fieldset>
      </details>
    </section>
  );
}

function Styles() {
  const t = useT();
  const { appStyles } = useDictationSettings();
  const change = (kind: AppKind, style: Partial<AppStyle>) =>
    changeDictationSettings({
      appStyles: {
        ...appStyles,
        kinds: {
          ...appStyles.kinds,
          [kind]: { ...appStyles.kinds[kind], ...style },
        },
      },
    });
  return (
    <section className="studio-card" aria-labelledby="app-styles">
      <h3 id="app-styles">{t("studio.styles.title")}</h3>
      <p className="studio-muted">{t("studio.styles.hint")}</p>
      <ul className="studio-textai-rows">
        {APP_KINDS.map((kind) => {
          const { cleanup, tone, note } = appStyles.kinds[kind];
          const [name, examples] = KIND_NAMES[kind];
          return (
            <li key={kind}>
              <div
                className="studio-textai-kind"
                role="group"
                aria-label={t(name)}
              >
                <StudioOption
                  title={t(name)}
                  effect={t(examples)}
                  checked={cleanup}
                  onChange={(cleanup) => change(kind, { cleanup })}
                />
                <label>
                  {t("studio.styles.tone")}
                  <select
                    value={tone}
                    disabled={!cleanup}
                    onChange={(event) =>
                      change(kind, { tone: event.target.value as Tone })
                    }
                  >
                    {TONES.map((tone) => (
                      <option key={tone} value={tone}>
                        {t(TONE_NAMES[tone])}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("studio.styles.note")}
                  <input
                    value={note}
                    maxLength={LONGEST_NOTE}
                    disabled={!cleanup}
                    placeholder={t("studio.styles.note.placeholder")}
                    onChange={(event) =>
                      change(kind, { note: event.target.value })
                    }
                  />
                </label>
              </div>
            </li>
          );
        })}
      </ul>
      <StyledApps />
    </section>
  );
}

/** Apps and websites the user puts in a kind. */
function StyledApps() {
  const t = useT();
  const title = useId();
  const field = useRef<HTMLInputElement>(null);
  const { appStyles } = useDictationSettings();
  const [match, setMatch] = useState("");
  const [message, setMessage] = useState("");
  const { apps } = appStyles;

  const save = (apps: StyledApp[]) =>
    changeDictationSettings({
      appStyles: { ...useDictationSettings.getState().appStyles, apps },
    });
  const add = (match: string, name: string) => {
    // Read again: they may have changed while the app was looked up.
    const { apps } = useDictationSettings.getState().appStyles;
    const known = apps.some(
      (app) => app.match.toLowerCase() === match.toLowerCase(),
    );
    if (!known) save([...apps, { match, name, kind: "chat" }]);
    setMessage(
      t(known ? "studio.styles.apps.already" : "studio.styles.apps.added", {
        app: name,
      }),
    );
  };
  const addLast = async () => {
    const app = await lastApp();
    if (app) add(app.exe, app.name);
    else setMessage(t("studio.styles.apps.none"));
  };

  return (
    <div className="studio-textai-part" role="group" aria-labelledby={title}>
      <h4 id={title}>{t("studio.styles.apps")}</h4>
      <p className="studio-muted">{t("studio.styles.apps.hint")}</p>
      {apps.length > 0 && (
        <ul className="studio-textai-rows">
          {apps.map((app) => (
            <li key={app.match}>
              <span className="studio-textai-name">
                <strong>{app.name}</strong>
                {app.name !== app.match && <small>{app.match}</small>}
              </span>
              <select
                value={app.kind}
                aria-label={t("studio.styles.apps.kind", { app: app.name })}
                onChange={(event) =>
                  save(
                    apps.map((one) =>
                      one === app
                        ? { ...app, kind: event.target.value as AppKind }
                        : one,
                    ),
                  )
                }
              >
                {APP_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {t(KIND_NAMES[kind][0])}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="studio-button ghost"
                aria-label={t("studio.styles.apps.remove", { app: app.name })}
                title={t("studio.styles.apps.remove", { app: app.name })}
                onClick={() => {
                  save(apps.filter((one) => one !== app));
                  setMessage(
                    t("studio.styles.apps.removed", { app: app.name }),
                  );
                  // The button that had the focus is gone.
                  field.current?.focus();
                }}
              >
                <Trash2 size={15} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!match.trim()) return;
          add(match.trim(), match.trim());
          setMatch("");
        }}
      >
        <label>
          {t("studio.styles.apps.match")}
          <span className="studio-input-action">
            <input
              ref={field}
              value={match}
              maxLength={100}
              spellCheck={false}
              placeholder={t("studio.styles.apps.placeholder")}
              onChange={(event) => setMatch(event.target.value)}
            />
            <button
              type="submit"
              className="studio-button secondary"
              disabled={!match.trim()}
            >
              <Plus size={15} aria-hidden="true" />
              {t("studio.styles.apps.add")}
            </button>
          </span>
        </label>
      </form>
      <div className="studio-textai-actions">
        <button
          type="button"
          className="studio-button ghost"
          onClick={() => void addLast()}
        >
          {t("studio.styles.apps.last")}
        </button>
        <span role="status">{message}</span>
      </div>
    </div>
  );
}
