import { useEffect, useRef, useState, type ReactNode } from "react";
import { Copy, FileInput, ListChecks, X } from "lucide-react";
import { useDictationSettings } from "../dictationSettings";
import { languageName, useT, type LocaleKeys } from "../i18n";
import { copyText } from "../pasteTarget";
import { useDesktopStore } from "../store/appStore";
import { STT_LANGUAGES } from "../sttLanguages";
import {
  LONGEST_TRANSCRIPT,
  SECTION_NAMES,
  SUMMARY_SECTIONS,
  SUMMARY_TEMPLATES,
  isEmptySummary,
  summarize,
  summaryAsText,
  type Summary,
  type SummaryTemplate,
} from "../summaries";
import { cancelTextTask, textModelFrom, textRunner } from "../textEngine";
import { TRANSFORM_FAULTS, TransformError } from "../transforms";

const TEMPLATE_NAMES: Record<SummaryTemplate, LocaleKeys> = {
  general: "studio.summary.template.general",
  meeting: "studio.summary.template.meeting",
  lecture: "studio.summary.template.lecture",
  interview: "studio.summary.template.interview",
  tasks: "studio.summary.template.tasks",
};

const JOB = "summary";

/**
 * Sums up one transcript. Give it the number of the transcript as `key`:
 * another one starts anew. `onInsert` puts the summary in the transcript.
 */
export function StudioSummary({
  title,
  transcript,
  onInsert,
  children,
}: {
  /** What the recording is called: it often says what it is about. */
  title?: string | undefined;
  transcript: string;
  onInsert?: (text: string) => void;
  /** More to choose before it starts. */
  children?: ReactNode;
}) {
  const t = useT();
  const { textModel } = useDictationSettings();
  const [template, setTemplate] = useState<SummaryTemplate>("meeting");
  const [language, setLanguage] = useState("");
  const [progress, setProgress] = useState<{ done: number; all: number }>();
  const [summary, setSummary] = useState<Summary>();
  const [message, setMessage] = useState("");
  const [inserted, setInserted] = useState(false);
  /** Counts the runs: only the last one may show its result. */
  const run = useRef(0);
  useEffect(
    () => () => {
      run.current += 1;
      void cancelTextTask(JOB);
    },
    [],
  );

  const start = async () => {
    const own = ++run.current;
    setSummary(undefined);
    setInserted(false);
    setMessage("");
    setProgress({ done: 0, all: 1 });
    try {
      const said = title ? `${title}\n\n${transcript}` : transcript;
      const found = await summarize(said, {
        template,
        language,
        job: JOB,
        run: textRunner(
          textModelFrom(useDictationSettings.getState()),
          () => useDesktopStore.getState().privacyLevel === "cloud",
        ),
        onProgress: (done, all) => {
          // Cancelled between two parts: the next one is not asked for.
          if (own !== run.current) throw new TransformError("empty");
          setProgress({ done, all });
        },
      });
      if (own !== run.current) return;
      if (isEmptySummary(found)) setMessage(t("studio.summary.nothing"));
      else setSummary(found);
    } catch (error) {
      if (own === run.current)
        setMessage(
          error instanceof TransformError
            ? t(TRANSFORM_FAULTS[error.fault])
            : error instanceof Error
              ? error.message
              : String(error),
        );
    } finally {
      if (own === run.current) setProgress(undefined);
    }
  };
  const stop = () => {
    run.current += 1;
    setProgress(undefined);
    void cancelTextTask(JOB);
  };

  return (
    <section className="studio-card" aria-labelledby="summary-panel">
      <h3 id="summary-panel">{t("studio.summary.title")}</h3>
      <p className="studio-muted">{t("studio.summary.hint")}</p>
      <div className="studio-textai-fields">
        <label>
          {t("studio.summary.template")}
          <select
            value={template}
            onChange={(event) =>
              setTemplate(event.target.value as SummaryTemplate)
            }
          >
            {(Object.keys(SUMMARY_TEMPLATES) as SummaryTemplate[]).map(
              (name) => (
                <option key={name} value={name}>
                  {t(TEMPLATE_NAMES[name])}
                </option>
              ),
            )}
          </select>
        </label>
        <label>
          {t("studio.common.language")}
          <select
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
          >
            <option value="">{t("studio.summary.sameLanguage")}</option>
            {STT_LANGUAGES.filter(({ code }) => code !== "auto").map(
              ({ code, name }) => (
                <option key={code} value={code}>
                  {languageName(code, t.locale, name)}
                </option>
              ),
            )}
          </select>
        </label>
      </div>
      {children}
      <div className="studio-textai-actions">
        {progress ? (
          <button
            type="button"
            className="studio-button secondary"
            onClick={stop}
          >
            <X size={15} aria-hidden="true" />
            {t("studio.common.cancel")}
          </button>
        ) : (
          <button
            type="button"
            className="studio-button"
            disabled={!textModel || !transcript.trim()}
            onClick={() => void start()}
          >
            <ListChecks size={15} aria-hidden="true" />
            {t(summary ? "studio.summary.again" : "studio.summary.create")}
          </button>
        )}
        <span role="status">
          {progress
            ? progress.all > 1
              ? t("studio.summary.part", {
                  part: progress.done + 1,
                  all: progress.all,
                })
              : t("studio.common.working")
            : message || (!textModel && t("studio.textModel.none"))}
        </span>
      </div>
      {progress && progress.all > 1 && (
        <progress
          className="studio-textai-progress"
          aria-label={t("studio.summary.title")}
          value={progress.done}
          max={progress.all}
        />
      )}
      {summary && (
        <div className="studio-textai-summary">
          {SUMMARY_SECTIONS.map((section) => {
            const lines = summary[section];
            if (!lines) return null;
            return (
              <div key={section}>
                <h4>{t(SECTION_NAMES[section])}</h4>
                {section === "summary" ? (
                  <p>{lines.join(" ")}</p>
                ) : (
                  <ul>
                    {lines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
          <p className="studio-muted">
            {t("studio.summary.check")}
            {transcript.length > LONGEST_TRANSCRIPT &&
              ` ${t("studio.summary.tooLong")}`}
          </p>
          <div className="studio-textai-actions">
            <button
              type="button"
              className="studio-button secondary"
              onClick={() =>
                void copyText(summaryAsText(summary, t)).then((copied) =>
                  setMessage(
                    t(
                      copied
                        ? "studio.summary.copied"
                        : "studio.transcribe.copyBlocked",
                    ),
                  ),
                )
              }
            >
              <Copy size={15} aria-hidden="true" />
              {t("studio.common.copy")}
            </button>
            {onInsert && (
              <button
                type="button"
                className="studio-button ghost"
                disabled={inserted}
                onClick={() => {
                  onInsert(summaryAsText(summary, t));
                  setInserted(true);
                  setMessage(t("studio.summary.inserted"));
                }}
              >
                <FileInput size={15} aria-hidden="true" />
                {t("studio.summary.insert")}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
