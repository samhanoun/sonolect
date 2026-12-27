import { useEffect } from "react";
import { Cpu } from "lucide-react";
import { isMacPlatform, isTauriRuntime } from "../desktopNative";
import { useT } from "../i18n";
import {
  LARGEST,
  MODEL_TEXTS,
  PARAKEET,
  lookForModels,
  useModelInstall,
} from "../modelInstall";
import { useDesktopStore } from "../store/appStore";
import { GraphicsCardSettings, useGraphicsCards } from "./StudioGraphicsCard";
import { UnheardNotice } from "./StudioModelHints";
import { ModelInMemory } from "./StudioModelNow";
import { SpeakerModelSettings } from "./StudioSpeakers";
import { OwnModelFile, SpeechModelList } from "./StudioSpeechModels";
import { useLanguagesInUse, useRecommendedModel } from "./useSpeechModel";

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
  const spoken = useLanguagesInUse();
  const recommended = useRecommendedModel(graphics);
  // The quick one to take instead, on a processor.
  const quick = recommended === PARAKEET ? PARAKEET : "base-q8_0";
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
      <SpeechModelList recommended={recommended} />
      <UnheardNotice languages={spoken} choose={false} />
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
          <p className="studio-muted">
            {t("studio.settings.modelSlow", {
              model: t(MODEL_TEXTS[quick].name),
            })}
          </p>
        )}
      <GraphicsCardSettings {...graphics} />
      <ModelInMemory />
      <OwnModelFile />
      <SpeakerModelSettings />
    </section>
  );
}
