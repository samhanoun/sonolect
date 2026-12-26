import { useEffect, useState } from "react";
import { Cpu, Download } from "lucide-react";
import { isMacPlatform, isTauriRuntime } from "../desktopNative";
import { useT } from "../i18n";
import {
  MODEL_IDS,
  MODEL_LABELS,
  installModel,
  lookForModels,
  selectModel,
  useModelInstall,
} from "../modelInstall";
import { useDesktopStore } from "../store/appStore";
import { GraphicsCardSettings, useGraphicsCards } from "./StudioGraphicsCard";
import { SpeakerModelSettings } from "./StudioSpeakers";

/** The speech model: which one is used, where it runs, and new ones. */
export function StudioLocalModel() {
  const t = useT();
  const whisperConfig = useDesktopStore((state) => state.whisperConfig);
  const setWhisperConfig = useDesktopStore((state) => state.setWhisperConfig);
  const { models, status, installing, progress, error } = useModelInstall();
  const [selected, setSelected] = useState<string>(MODEL_IDS[0]);
  const [message, setMessage] = useState("");
  const { modelPath, modelName } = whisperConfig;
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let cancelled = false;
    void lookForModels(modelPath).then(() => {
      const active = useModelInstall
        .getState()
        .models.find(({ id, path }) => path === modelPath || id === modelName);
      if (!cancelled && active) setSelected(active.id);
    });
    return () => {
      cancelled = true;
    };
  }, [modelPath, modelName]);

  const graphics = useGraphicsCards(modelPath);
  const busy = installing !== null;
  const model = models.find(({ id }) => id === selected);
  const active = Boolean(
    model?.installed &&
    (modelPath === model.path || status?.path === model.path),
  );
  const inUse = models.find(({ path }) => path === status?.path);
  const inUseLabel = inUse && MODEL_LABELS[inUse.id];
  // A model file that is no preset goes by its name.
  const inUseName = inUseLabel
    ? t(inUseLabel)
    : (status?.path.split(/[\\/]/).at(-1) ?? "");
  const install = async () => {
    setMessage("");
    await installModel(selected);
    if (!useModelInstall.getState().error)
      setMessage(t("studio.settings.modelDownloaded"));
  };
  return (
    <section className="studio-card">
      <div className="studio-card-heading">
        <div className="studio-icon">
          <Cpu size={25} />
        </div>
        <div>
          <h3>{t("studio.settings.whisperTitle")}</h3>
          <p>{t("studio.settings.whisperMeta")}</p>
        </div>
      </div>
      <label>
        {t("studio.settings.whisperPresetLabel")}
        <select
          value={selected}
          disabled={busy}
          onChange={(event) => setSelected(event.target.value)}
        >
          {(models.length ? models.map(({ id }) => id) : MODEL_IDS).map(
            (id) => (
              <option key={id} value={id}>
                {t(MODEL_LABELS[id] ?? "studio.settings.whisperPresetBase")}
              </option>
            ),
          )}
        </select>
      </label>
      <p className="studio-muted">
        {active
          ? t("studio.settings.whisperActive")
          : status?.ready
            ? t("studio.settings.modelInUse", { model: inUseName })
            : t("studio.settings.modelMissing")}
      </p>
      {selected === "large-v3-turbo-q5_0" &&
        !isMacPlatform() &&
        !graphics.inUse && (
          <p className="studio-muted">{t("studio.settings.modelSlow")}</p>
        )}
      <div className="studio-editor-actions">
        {model?.installed && !active && (
          <button
            type="button"
            className="studio-button secondary"
            disabled={!isTauriRuntime() || busy}
            onClick={() => {
              selectModel(model.id, model.path);
              setMessage(t("studio.settings.whisperSwitched"));
            }}
          >
            {t("studio.settings.whisperUseInstalled")}
          </button>
        )}
        <button
          type="button"
          className="studio-button"
          disabled={!isTauriRuntime() || busy}
          onClick={() => void install()}
        >
          <Download size={15} />
          {busy
            ? t("studio.settings.downloading", { progress })
            : model?.installed || (!model && status?.ready)
              ? t("studio.settings.reinstall")
              : t("studio.settings.install")}
        </button>
      </div>
      {busy && (
        <progress max={100} value={progress} className="studio-progress" />
      )}
      {(error || message) && (
        <p role="status" className="studio-notice">
          {error || message}
        </p>
      )}
      <GraphicsCardSettings {...graphics} />
      <details className="studio-details">
        <summary>{t("studio.settings.existingModel")}</summary>
        <label>
          {t("studio.settings.modelPath")}
          <input
            value={modelPath}
            onChange={(event) =>
              setWhisperConfig({
                ...whisperConfig,
                modelPath: event.target.value,
              })
            }
          />
        </label>
      </details>
      <SpeakerModelSettings />
    </section>
  );
}
