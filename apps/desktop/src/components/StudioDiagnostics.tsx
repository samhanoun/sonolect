import { useEffect, useRef, useState } from "react";
import { Copy, Download, FileText, FolderOpen, Trash2 } from "lucide-react";
import type { DiagnosticsReport } from "../diagnostics";
import { useT } from "../i18n";
import { copyText } from "../pasteTarget";
import { nativeProviderCall } from "../providerSettings";
import { saveTextFile } from "../saveTextFile";
import "../styles/diagnostics.css";
import { Happened } from "./StudioHappened";

/** The log of this computer: to read, and to give to somebody. */
export function StudioDiagnostics() {
  const t = useT();
  const text = useRef<HTMLTextAreaElement>(null);
  const [report, setReport] = useState<DiagnosticsReport>();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");

  // The last lines are what it is about.
  useEffect(() => {
    if (text.current) text.current.scrollTop = text.current.scrollHeight;
  }, [report]);

  const work = async (what: () => Promise<string | void>) => {
    setBusy(true);
    setSaid("");
    setProblem("");
    try {
      setSaid((await what()) ?? "");
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  const read = async () =>
    setReport(
      await nativeProviderCall<DiagnosticsReport>("diagnostics_report"),
    );

  return (
    <section className="studio-card" aria-labelledby="report-settings">
      <h3 id="report-settings">{t("studio.report.title")}</h3>
      <p className="studio-muted">{t("studio.report.hint")}</p>
      <p className="studio-muted">{t("studio.report.private")}</p>
      <div className="studio-form-buttons studio-report-buttons">
        <button
          type="button"
          className="studio-button secondary"
          aria-expanded={report !== undefined}
          disabled={busy}
          onClick={() =>
            void work(async () => {
              if (report) setReport(undefined);
              else await read();
            })
          }
        >
          <FileText size={14} aria-hidden="true" />
          {t(report ? "studio.report.hide" : "studio.report.show")}
        </button>
        <button
          type="button"
          className="studio-button secondary"
          disabled={busy}
          onClick={() =>
            void work(async () => {
              await nativeProviderCall<null>("diagnostics_open_folder");
            })
          }
        >
          <FolderOpen size={14} aria-hidden="true" />
          {t("studio.report.folder")}
        </button>
        {report && (
          <>
            <button
              type="button"
              className="studio-button secondary"
              disabled={busy}
              onClick={() =>
                void work(async () => {
                  if (!(await copyText(report.text)))
                    throw new Error(t("studio.report.notCopied"));
                  return t("studio.report.copied");
                })
              }
            >
              <Copy size={14} aria-hidden="true" />
              {t("studio.report.copy")}
            </button>
            <button
              type="button"
              className="studio-button secondary"
              disabled={busy}
              onClick={() =>
                saveTextFile(
                  `sonolect-report-${report.day}.txt`,
                  report.text,
                  "text/plain",
                )
              }
            >
              <Download size={14} aria-hidden="true" />
              {t("studio.report.save")}
            </button>
            <button
              type="button"
              className="studio-button secondary"
              disabled={busy}
              onClick={() =>
                void work(async () => {
                  await nativeProviderCall<null>("diagnostics_clear");
                  await read();
                  return t("studio.report.deleted");
                })
              }
            >
              <Trash2 size={14} aria-hidden="true" />
              {t("studio.report.delete")}
            </button>
          </>
        )}
      </div>
      {report && (
        <textarea
          ref={text}
          className="studio-report"
          aria-label={t("studio.report.label")}
          rows={14}
          readOnly
          spellCheck={false}
          value={report.text}
        />
      )}
      <p role="status" className="studio-report-said">
        {said}
      </p>
      {problem && (
        <p role="alert" className="studio-notice">
          {problem}
        </p>
      )}
      <Happened />
    </section>
  );
}
