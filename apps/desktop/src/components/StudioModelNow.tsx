import { useState } from "react";
import { isTauriRuntime } from "../desktopNative";
import { useT, type LocaleKeys } from "../i18n";
import { MODEL_IDS, MODEL_TEXTS, useModelInstall } from "../modelInstall";
import { freeModel, useModelNow, type ModelNow } from "../modelNow";
import "../styles/models.css";

const TEXTS: Record<ModelNow["state"], LocaleKeys> = {
  loading: "studio.modelNow.loading",
  preparing: "studio.modelNow.preparing",
  onCard: "studio.modelNow.onCard",
  onProcessor: "studio.modelNow.onProcessor",
};

/** Which model is in memory right now, and the way to take it out. */
export function ModelInMemory() {
  const t = useT();
  const { now } = useModelNow();
  const models = useModelInstall((state) => state.models);
  const [problem, setProblem] = useState("");
  if (!isTauriRuntime()) return null;
  const id = MODEL_IDS.find(
    (one) => models.find(({ path }) => path === now?.path)?.id === one,
  );
  // A file of the user's own goes by its name.
  const model = id
    ? t(MODEL_TEXTS[id].name)
    : (now?.path.split(/[\\/]/).at(-1) ?? "");
  const free = async () => {
    setProblem("");
    try {
      await freeModel();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    }
  };
  return (
    <div
      className="studio-model-now"
      role="group"
      aria-label={t("studio.modelNow.title")}
    >
      <strong aria-hidden="true">{t("studio.modelNow.title")}</strong>
      <span role="status">
        {problem ||
          (now ? t(TEXTS[now.state], { model }) : t("studio.modelNow.none"))}
      </span>
      {(now?.state === "onCard" || now?.state === "onProcessor") && (
        <button
          type="button"
          className="studio-button ghost"
          onClick={() => void free()}
        >
          {t("studio.modelNow.free")}
        </button>
      )}
    </div>
  );
}
