import { useEffect, useState } from "react";
import { Copy } from "lucide-react";
import {
  aiToolsConfiguration,
  loadAiTools,
  saveAiTools,
  type AiToolsSettings,
  type AiToolsState,
} from "../aiTools";
import { isTauriRuntime } from "../desktopNative";
import { useT } from "../i18n";
import { StudioOption } from "./StudioOption";

/** How many of the last requests are listed. */
const SHOWN = 5;

/** Lets AI tools on this computer read the library, or not. */
export function StudioAiTools() {
  const t = useT();
  const [state, setState] = useState<AiToolsState>();
  const [notice, setNotice] = useState("");
  const show = (answer: Promise<AiToolsState>) =>
    answer
      .then(setState)
      .catch((error: unknown) =>
        setNotice(error instanceof Error ? error.message : String(error)),
      );
  useEffect(() => {
    if (isTauriRuntime()) void show(loadAiTools());
  }, []);
  const change = (change: Partial<AiToolsSettings>) => {
    setNotice("");
    if (state) void show(saveAiTools({ ...state, ...change }));
  };
  const configuration = aiToolsConfiguration(state?.program ?? "");
  return (
    <section className="studio-card" aria-labelledby="ai-tools-settings">
      <h3 id="ai-tools-settings">{t("studio.aiTools.title")}</h3>
      <p className="studio-muted">{t("studio.aiTools.hint")}</p>
      <StudioOption
        title={t("studio.aiTools.enabled")}
        effect={t("studio.aiTools.enabled.effect")}
        checked={state?.enabled ?? false}
        disabled={!state}
        onChange={(enabled) => change({ enabled })}
      />
      {state?.enabled && (
        <>
          <StudioOption
            title={t("studio.aiTools.dictations")}
            effect={t("studio.aiTools.dictations.effect")}
            checked={state.dictations}
            onChange={(dictations) => change({ dictations })}
          />
          <p className="studio-muted">{t("studio.aiTools.configure")}</p>
          <pre className="studio-code" tabIndex={0}>
            {configuration}
          </pre>
          <button
            type="button"
            className="studio-button secondary"
            onClick={() =>
              void navigator.clipboard
                .writeText(configuration)
                .then(() => setNotice(t("studio.aiTools.copied")))
                .catch(() => setNotice(t("studio.transcribe.copyBlocked")))
            }
          >
            <Copy size={15} />
            {t("studio.common.copy")}
          </button>
          <h4>{t("studio.aiTools.used")}</h4>
          {state.used.length ? (
            <ul className="studio-used">
              {state.used.slice(0, SHOWN).map(({ atMs, client, tool }) => (
                <li key={`${atMs}-${tool}`}>
                  <span>{client || t("studio.aiTools.unnamed")}</span>
                  <code>{tool}</code>
                  <time dateTime={new Date(atMs).toISOString()}>
                    {new Date(atMs).toLocaleString(t.locale)}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="studio-muted">{t("studio.aiTools.neverUsed")}</p>
          )}
        </>
      )}
      {notice && (
        <p role="status" className="studio-notice">
          {notice}
        </p>
      )}
    </section>
  );
}
