import { useRef, useState } from "react";
import { FolderOpen, Trash2 } from "lucide-react";
import { isTauriRuntime } from "../desktopNative";
import { useT } from "../i18n";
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
import { DownloadControls, sizeOf } from "./StudioDownload";
import { languageList } from "./StudioModelHints";
import { useLanguagesInUse } from "./useSpeechModel";
import "../styles/models.css";

/** The download of a speech model. */
export function ModelDownload({
  id,
  secondary = false,
}: {
  id: ModelId;
  secondary?: boolean;
}) {
  const t = useT();
  const { models, installing, ...download } = useModelInstall();
  const model = models.find((one) => one.id === id);
  const running = installing === id;
  return (
    <DownloadControls
      download={
        running
          ? download
          : {
              doneBytes: model?.partialBytes ?? 0,
              totalBytes: model?.sizeBytes ?? 0,
              pace: null,
              stalled: false,
            }
      }
      running={running}
      label={t("studio.modelDownload.label", {
        model: t(MODEL_TEXTS[id].name),
      })}
      start={
        model
          ? t("studio.firstRun.model.download", {
              size: sizeOf(model.sizeBytes, t.locale),
            })
          : t("studio.settings.install")
      }
      secondary={secondary}
      disabled={installing !== null && !running}
      onStart={() => void installModel(id)}
      onStop={(keep) => void stopInstall(keep)}
      onDiscard={() => void discardPart(id)}
    />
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
