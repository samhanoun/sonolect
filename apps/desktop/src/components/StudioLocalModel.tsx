import { useEffect } from "react";
import { Cpu } from "lucide-react";
import { isMacPlatform, isTauriRuntime } from "../desktopNative";
import { useT } from "../i18n";
import { MODEL_IDS, lookForModels, useModelInstall } from "../modelInstall";
import { useDesktopStore } from "../store/appStore";
import { GraphicsCardSettings, useGraphicsCards } from "./StudioGraphicsCard";
import { SpeakerModelSettings } from "./StudioSpeakers";
import { OwnModelFile, SpeechModelList } from "./StudioSpeechModels";

/** The largest model: slow without a graphics card. */
const LARGEST = MODEL_IDS[2];

/** The speech model: which one is used, where it runs, and new ones. */
export function StudioLocalModel() {
  const t = useT();
  const modelPath = useDesktopStore((state) => state.whisperConfig.modelPath);
  const { models, status, installed, error } = useModelInstall();
  useEffect(() => {
    if (isTauriRuntime()) void lookForModels(modelPath);
  }, [modelPath]);

  const graphics = useGraphicsCards(modelPath);
  const inUse = models.find(({ path }) => path === status?.path);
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
      {status && !status.ready && (
        <p className="studio-muted">{t("studio.settings.modelMissing")}</p>
      )}
      <SpeechModelList />
      <div role="status">
        {error ? (
          <p className="studio-notice">{error}</p>
        ) : (
          installed &&
          inUse?.id === installed && (
            <p className="studio-muted">
              {t("studio.settings.modelDownloaded")}
            </p>
          )
        )}
      </div>
      {status?.ready &&
        inUse?.id === LARGEST &&
        !isMacPlatform() &&
        !graphics.inUse && (
          <p className="studio-muted">{t("studio.settings.modelSlow")}</p>
        )}
      <GraphicsCardSettings {...graphics} />
      <OwnModelFile />
      <SpeakerModelSettings />
    </section>
  );
}
