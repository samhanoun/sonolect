import { useRef, useState } from "react";
import { Download, FolderOpen, Pause, Play, Trash2 } from "lucide-react";
import { formatSize } from "../captureStorage";
import { isTauriRuntime } from "../desktopNative";
import { useT, type Translator } from "../i18n";
import { unheard } from "../localModel";
import {
  MODEL_IDS,
  MODEL_TEXTS,
  chooseOwnModel,
  discardPart,
  installModel,
  removeModel,
  selectModel,
  stopInstall,
  useModelInstall,
  type ModelId,
} from "../modelInstall";
import { languageList } from "./StudioModelHints";
import { useLanguagesInUse } from "./useSpeechModel";
import "../styles/models.css";

/** To the nearest megabyte: nobody needs more to decide. */
export const sizeOf = (bytes: number, locale: string) =>
  formatSize(Math.round(bytes / 1e6) * 1e6, locale);

/** "8.2 MB/s" */
function paceText(pace: number, locale: string) {
  const mega = pace >= 1e6;
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: mega ? "megabyte-per-second" : "kilobyte-per-second",
    unitDisplay: "short",
    maximumFractionDigits: mega && pace < 1e7 ? 1 : 0,
  }).format(pace / (mega ? 1e6 : 1e3));
}

function timeLeft(t: Translator, bytes: number, pace: number) {
  const seconds = bytes / pace;
  return seconds < 60
    ? t("studio.modelDownload.soon")
    : t.count("studio.modelDownload.minutes", Math.ceil(seconds / 60));
}

/** How far the download of a model is: how much, how fast, how long still. */
function useProgressText(id: string): string {
  const t = useT();
  const { models, installing, doneBytes, totalBytes, pace, stalled } =
    useModelInstall();
  const running = installing === id;
  const model = models.find((one) => one.id === id);
  const amount = t("studio.modelDownload.amount", {
    done: sizeOf(running ? doneBytes : (model?.partialBytes ?? 0), t.locale),
    total: sizeOf(running ? totalBytes : (model?.sizeBytes ?? 0), t.locale),
  });
  if (!running) return t("studio.modelDownload.paused", { amount });
  if (stalled) return `${amount} · ${t("studio.modelDownload.waiting")}`;
  // Slower than this is no pace to tell the time from.
  if (pace === null || pace < 1000) return amount;
  return [
    amount,
    paceText(pace, t.locale),
    timeLeft(t, totalBytes - doneBytes, pace),
  ].join(" · ");
}

/**
 * The download of a model: to start, to pause, to go on with and to give up.
 * One button does the first three, so that the focus stays where it is.
 */
export function ModelDownload({
  id,
  secondary = false,
}: {
  id: ModelId;
  secondary?: boolean;
}) {
  const t = useT();
  const { models, installing, progress } = useModelInstall();
  const model = models.find((one) => one.id === id);
  const text = useProgressText(id);
  const main = useRef<HTMLButtonElement>(null);
  const running = installing === id;
  const partial = !running && (model?.partialBytes ?? 0) > 0;
  const name = t(MODEL_TEXTS[id].name);
  const percent = running
    ? progress
    : Math.floor(((model?.partialBytes ?? 0) * 100) / (model?.sizeBytes || 1));
  return (
    <div className="studio-model-download">
      {(running || partial) && (
        <>
          <progress
            className="studio-progress"
            max={100}
            value={percent}
            aria-label={t("studio.modelDownload.label", { model: name })}
            aria-valuetext={text}
          />
          <p>{text}</p>
        </>
      )}
      <div className="studio-editor-actions">
        <button
          ref={main}
          type="button"
          className={
            running || secondary ? "studio-button secondary" : "studio-button"
          }
          disabled={!isTauriRuntime() || (installing !== null && !running)}
          onClick={() => void (running ? stopInstall(true) : installModel(id))}
        >
          {running ? (
            <Pause size={15} aria-hidden="true" />
          ) : partial ? (
            <Play size={15} aria-hidden="true" />
          ) : (
            <Download size={15} aria-hidden="true" />
          )}
          {running
            ? t("studio.modelDownload.pause")
            : partial
              ? t("studio.modelDownload.continue")
              : model
                ? t("studio.firstRun.model.download", {
                    size: sizeOf(model.sizeBytes, t.locale),
                  })
                : t("studio.settings.install")}
        </button>
        {(running || partial) && (
          <button
            type="button"
            className="studio-button secondary"
            onClick={() => {
              main.current?.focus();
              void (running ? stopInstall(false) : discardPart(id));
            }}
          >
            {t("studio.modelDownload.cancel")}
          </button>
        )}
      </div>
    </div>
  );
}

/** What a model cannot do, and who made it, where that has to be said. */
export function ModelLimits({ id }: { id: ModelId }) {
  const t = useT();
  const { limits, credit } = MODEL_TEXTS[id];
  return (
    <>
      {limits && (
        <small>
          {t(limits, {
            digits: t("studio.rules.digits"),
            clean: t("studio.transcribe.cleanLocal"),
          })}
        </small>
      )}
      {credit && <small className="studio-model-credit">{t(credit)}</small>}
    </>
  );
}

/** The models there are: what each is good for, and what can be done with it. */
export function SpeechModelList({
  recommended,
}: {
  recommended: ModelId | undefined;
}) {
  const t = useT();
  const spoken = useLanguagesInUse();
  const { models, status, installing } = useModelInstall();
  const [message, setMessage] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const remove = async (id: ModelId, name: string, bytes: number) => {
    const size = sizeOf(bytes, t.locale);
    if (
      !window.confirm(
        t("studio.modelDownload.confirmRemove", { model: name, size }),
      )
    )
      return;
    setMessage("");
    if (!(await removeModel(id))) return;
    setMessage(t("studio.modelDownload.removed", { model: name }));
    // The button that was pressed is gone: the one that brings it back is near.
    list.current
      ?.querySelector<HTMLElement>(`[data-model="${id}"] button`)
      ?.focus();
  };
  return (
    <>
      <ul
        ref={list}
        className="studio-speech-models"
        role="list"
        aria-label={t("studio.settings.whisperPresetLabel")}
      >
        {MODEL_IDS.map((id) => {
          const model = models.find((one) => one.id === id);
          const { name, hint, file } = MODEL_TEXTS[id];
          const active = Boolean(
            model?.installed && status?.ready && status.path === model.path,
          );
          // One that does not hear the user is not offered.
          const others = unheard(model ?? {}, spoken);
          const begun = installing === id || (model?.partialBytes ?? 0) > 0;
          return (
            <li key={id} data-model={id} className={active ? "in-use" : ""}>
              <div>
                <strong>
                  {t(name)}
                  {recommended === id && (
                    <span className="studio-tag green">
                      {t("studio.firstRun.model.best")}
                    </span>
                  )}
                  {active && (
                    <span className="studio-tag green">
                      {t("studio.palette.now")}
                    </span>
                  )}
                </strong>
                <small>{t(hint)}</small>
                <ModelLimits id={id} />
                {others.length > 0 && !active && (
                  <small className="studio-model-unheard">
                    {t("studio.speechModels.unheard", {
                      languages: languageList(others, t),
                    })}
                  </small>
                )}
                <small className="studio-model-file">
                  {file}
                  {model && ` · ${sizeOf(model.sizeBytes, t.locale)}`}
                </small>
              </div>
              {model?.installed ? (
                <div className="studio-editor-actions">
                  {!active && others.length === 0 && (
                    <button
                      type="button"
                      className="studio-button secondary"
                      aria-label={`${t("studio.settings.whisperUseInstalled")}: ${t(name)}`}
                      onClick={() => {
                        selectModel(id, model.path);
                        setMessage(t("studio.settings.whisperSwitched"));
                      }}
                    >
                      {t("studio.settings.whisperUseInstalled")}
                    </button>
                  )}
                  <button
                    type="button"
                    className="studio-icon-button"
                    aria-label={t("studio.modelDownload.remove", {
                      model: t(name),
                    })}
                    title={t("studio.modelDownload.remove", { model: t(name) })}
                    onClick={() => void remove(id, t(name), model.sizeBytes)}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
              ) : (
                (begun || others.length === 0) && (
                  <ModelDownload id={id} secondary={Boolean(status?.ready)} />
                )
              )}
            </li>
          );
        })}
      </ul>
      <p role="status" className="studio-models-message">
        {message}
      </p>
    </>
  );
}

/** A model file of the user's own, in the place of the ones above. */
export function OwnModelFile() {
  const t = useT();
  const { models, status, installing } = useModelInstall();
  const [error, setError] = useState("");
  const own =
    status?.ready && !models.some(({ path }) => path === status.path)
      ? (status.path.split(/[\\/]/).at(-1) ?? "")
      : "";
  const choose = async () => {
    setError("");
    try {
      await chooseOwnModel(t("studio.modelDownload.ownKind"));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  };
  return (
    <details className="studio-details">
      <summary>{t("studio.settings.existingModel")}</summary>
      <p className="studio-muted">
        {own
          ? t("studio.settings.modelInUse", { model: own })
          : t("studio.modelDownload.ownHint")}
      </p>
      <div className="studio-editor-actions">
        <button
          type="button"
          className="studio-button secondary"
          disabled={!isTauriRuntime() || installing !== null}
          onClick={() => void choose()}
        >
          <FolderOpen size={15} aria-hidden="true" />
          {t("studio.reader.chooseFile")}
        </button>
      </div>
      {error && (
        <p role="alert" className="studio-notice">
          {error}
        </p>
      )}
    </details>
  );
}
