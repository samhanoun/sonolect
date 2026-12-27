import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Copy,
  FileInput,
  ListChecks,
  MessageCircleQuestion,
  Play,
  Trash2,
  X,
} from "lucide-react";
import { askAboutText } from "../assistantBridge";
import type { SavedCapture } from "../captureStorage";
import { isTauriRuntime } from "../desktopNative";
import { useDictationSettings } from "../dictationSettings";
import { useT, type LocaleKeys } from "../i18n";
import { reloadLibrary } from "../libraryWork";
import { localizeNativeMessage } from "../nativeMessages";
import { copyText } from "../pasteTarget";
import { nativeProviderCall } from "../providerSettings";
import {
  momentOf,
  saveSummary,
  savedSummary,
  summaryOf,
  templateOf,
  textMark,
  ticked,
  toSave,
  type SavedSummary,
} from "../savedSummary";
import { formatTimestamp } from "../segmentEditor";
import { askForSetting } from "../settingsPage";
import { useDesktopStore } from "../store/appStore";
import {
  LONGEST_TRANSCRIPT,
  SUMMARY_TEMPLATES,
  isEmptySummary,
  partName,
  summarize,
  summaryAsText,
  type AnyTemplate,
  type OwnSummaryTemplate,
  type SummaryTemplate,
} from "../summaries";
import { cancelTextTask, textModelFrom, textRunner } from "../textEngine";
import { TRANSFORM_FAULTS, TransformError } from "../transforms";
import { WrittenLanguageOptions } from "./StudioLanguages";
import "../styles/summary.css";

const TEMPLATE_NAMES: Record<SummaryTemplate, LocaleKeys> = {
  general: "studio.summary.template.general",
  meeting: "studio.summary.template.meeting",
  lecture: "studio.summary.template.lecture",
  interview: "studio.summary.template.interview",
  tasks: "studio.summary.template.tasks",
};

const JOB = "summary";
const OWN = "own:";

/** The choice that stands for a template in the list. */
function choiceOf(
  saved: SavedSummary | undefined,
  own: readonly OwnSummaryTemplate[],
): string {
  if (!saved) return "meeting";
  const mine = saved.own && own.find(({ name }) => name === saved.template);
  return mine ? OWN + mine.id : (templateOf(saved) ?? "meeting");
}

const templateFor = (
  choice: string,
  own: readonly OwnSummaryTemplate[],
): AnyTemplate =>
  own.find(({ id }) => OWN + id === choice) ??
  (choice in SUMMARY_TEMPLATES ? (choice as SummaryTemplate) : "meeting");

/**
 * Sums up one transcript. Give it the number of the transcript as `key`:
 * another one starts anew. With `capture`, the summary is kept with that
 * recording and shown again. `onInsert` puts it in the transcript, and answers
 * the text that this makes.
 */
export function StudioSummary({
  title,
  transcript,
  said = transcript,
  capture,
  onPlay,
  onInsert,
  children,
}: {
  /** What the recording is called: it often says what it is about. */
  title?: string | undefined;
  transcript: string;
  /** Its words alone, to know whether they have changed since. */
  said?: string;
  /** The recording in the library, once it is there. */
  capture?: SavedCapture | undefined;
  /** Plays the recording from a moment on. */
  onPlay?: ((atMs: number) => void) | undefined;
  onInsert?: (text: string) => string;
  /** More to choose before it starts. */
  children?: ReactNode;
}) {
  const t = useT();
  const { textModel, summaryTemplates } = useDictationSettings();
  const kept = useMemo(() => savedSummary(capture), [capture]);
  /** What was just made or changed, until the library has it. */
  const [here, setHere] = useState<SavedSummary | null>();
  const shown = here === undefined ? kept : (here ?? undefined);
  /** Those of now: a task can be ticked while a new one is made. */
  const latest = useRef(shown);
  const [choice, setChoice] = useState<string>();
  const template = choice ?? choiceOf(kept, summaryTemplates);
  const [language, setLanguage] = useState<string>();
  const spoken = language ?? kept?.language ?? "";
  const [progress, setProgress] = useState<{ done: number; all: number }>();
  const [message, setMessage] = useState("");
  const [inserted, setInserted] = useState(false);
  /** Stands for the text with the summary in it: that is no other text. */
  const [withIt, setWithIt] = useState<string>();
  /** Counts the runs: only the last one may show its result. */
  const run = useRef(0);
  const make = useRef<HTMLButtonElement>(null);
  useEffect(
    () => () => {
      run.current += 1;
      void cancelTextTask(JOB);
    },
    [],
  );
  const id = isTauriRuntime() ? capture?.id : undefined;

  /** One after the other: two ticks quickly are both kept. */
  const saving = useRef<Promise<void>>(Promise.resolve());
  const save = (summary: SavedSummary | null) => {
    setHere(summary);
    if (!id) return;
    saving.current = saving.current.then(async () => {
      try {
        await saveSummary(nativeProviderCall, id, summary);
      } catch (error) {
        setMessage(
          localizeNativeMessage(
            error instanceof Error ? error.message : String(error),
            t,
          ),
        );
      }
      await reloadLibrary().catch(() => undefined);
      // The library has it now, or still has the one from before.
      setHere((now) => (now === summary ? undefined : now));
    });
  };
  useEffect(() => {
    latest.current = shown;
  });
  // The text was not in the library when its summary was made. Now it is.
  useEffect(() => {
    if (id && here) save(here);
  }, [id]);
  const isOf = shown?.of;
  const saved = capture?.transcript;
  // Kept with the summary in it, the text of the library is the one it is of.
  useEffect(() => {
    if (!withIt || !shown || !saved || textMark(saved) !== withIt) return;
    setWithIt(undefined);
    if (isOf !== withIt) save({ ...shown, of: withIt });
  }, [saved, withIt, isOf]);

  const start = async () => {
    const own = ++run.current;
    const chosen = templateFor(template, summaryTemplates);
    setInserted(false);
    setWithIt(undefined);
    setMessage("");
    setProgress({ done: 0, all: 1 });
    try {
      const { textModel: model } = useDictationSettings.getState();
      const found = await summarize(
        title ? `${title}\n\n${transcript}` : transcript,
        {
          template: chosen,
          language: spoken,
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
        },
      );
      if (own !== run.current) return;
      if (isEmptySummary(found)) setMessage(t("studio.summary.nothing"));
      else
        save(
          toSave(found, {
            template: chosen,
            language: spoken,
            model,
            text: said,
            before: latest.current,
          }),
        );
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
  const asText = () =>
    shown ? summaryAsText(summaryOf(shown), t, shown.done) : "";
  const mark = textMark(said);

  return (
    <section className="studio-card" aria-labelledby="summary-panel">
      <h3 id="summary-panel">{t("studio.summary.title")}</h3>
      {!shown && <p className="studio-muted">{t("studio.summary.hint")}</p>}
      {shown && (
        <>
          <Kept
            summary={shown}
            capture={capture}
            isOlder={shown.of !== mark && withIt !== mark}
            onPlay={onPlay}
            onTick={(task) => save(ticked(shown, task))}
          />
          <div className="studio-textai-actions">
            <button
              type="button"
              className="studio-button secondary"
              onClick={() =>
                void copyText(asText()).then((copied) =>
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
                  const text = textMark(onInsert(asText()));
                  if (shown.of === mark) setWithIt(text);
                  setInserted(true);
                  setMessage(t("studio.summary.inserted"));
                }}
              >
                <FileInput size={15} aria-hidden="true" />
                {t("studio.summary.insert")}
              </button>
            )}
            <button
              type="button"
              className="studio-button ghost"
              disabled={progress !== undefined}
              onClick={() => {
                if (!window.confirm(t("studio.summary.confirmRemove"))) return;
                save(null);
                setMessage(t("studio.summary.removed"));
                make.current?.focus();
              }}
            >
              <Trash2 size={15} aria-hidden="true" />
              {t("studio.summary.remove")}
            </button>
          </div>
        </>
      )}
      <div className={shown ? "studio-summary-again" : ""}>
        <div className="studio-textai-fields">
          <label>
            {t("studio.summary.template")}
            <select
              value={template}
              onChange={(event) => setChoice(event.target.value)}
            >
              {(Object.keys(SUMMARY_TEMPLATES) as SummaryTemplate[]).map(
                (name) => (
                  <option key={name} value={name}>
                    {t(TEMPLATE_NAMES[name])}
                  </option>
                ),
              )}
              {summaryTemplates.length > 0 && (
                <optgroup label={t("studio.summary.own")}>
                  {summaryTemplates.map(({ id, name }) => (
                    <option key={id} value={OWN + id}>
                      {name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          <label>
            {t("studio.common.language")}
            <select
              value={spoken}
              onChange={(event) => setLanguage(event.target.value)}
            >
              <option value="">{t("studio.summary.sameLanguage")}</option>
              <WrittenLanguageOptions chosen={spoken} />
            </select>
          </label>
        </div>
        <button
          type="button"
          className="studio-link muted studio-summary-own"
          onClick={() => {
            askForSetting("summaries");
            useDesktopStore.getState().setActiveView("settings");
          }}
        >
          {t("studio.summary.own")}
        </button>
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
              ref={make}
              type="button"
              className={shown ? "studio-button secondary" : "studio-button"}
              disabled={!textModel || !transcript.trim()}
              onClick={() => void start()}
            >
              <ListChecks size={15} aria-hidden="true" />
              {t(shown ? "studio.summary.again" : "studio.summary.create")}
            </button>
          )}
          {isTauriRuntime() && (
            <button
              type="button"
              className="studio-button ghost"
              disabled={!textModel || !transcript.trim()}
              onClick={() =>
                askAboutText({ title: title ?? "", text: transcript })
              }
            >
              <MessageCircleQuestion size={15} aria-hidden="true" />
              {t("studio.summary.ask")}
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
      </div>
      {shown && (
        <p className="studio-muted studio-summary-check">
          {t("studio.summary.check")}
          {transcript.length > LONGEST_TRANSCRIPT &&
            ` ${t("studio.summary.tooLong")}`}
          {isTauriRuntime() && !id && ` ${t("studio.summary.notKept")}`}
        </p>
      )}
    </section>
  );
}

/** The summary itself: how it was made, what it says, what is done. */
function Kept({
  summary,
  capture,
  isOlder,
  onPlay,
  onTick,
}: {
  summary: SavedSummary;
  capture: SavedCapture | undefined;
  isOlder: boolean;
  onPlay: ((atMs: number) => void) | undefined;
  onTick: (task: string) => void;
}) {
  const t = useT();
  const { parts, done } = summary;
  const ours = templateOf(summary);
  const segments = capture?.segments;
  const moments = useMemo(
    () =>
      new Map(
        onPlay !== undefined && segments?.length
          ? parts.flatMap(({ lines }) =>
              lines.flatMap((line) => {
                const at = momentOf(line, segments);
                return at === undefined ? [] : [[line, at] as const];
              }),
            )
          : [],
      ),
    [parts, segments, onPlay !== undefined],
  );
  const moment = (line: string) => {
    const at = moments.get(line);
    return at === undefined ? null : (
      <button
        type="button"
        className="studio-summary-moment"
        aria-label={t("studio.summary.listen", { time: formatTimestamp(at) })}
        title={t("studio.summary.listen", { time: formatTimestamp(at) })}
        onClick={() => onPlay?.(at)}
      >
        <Play size={10} aria-hidden="true" />
        {formatTimestamp(at)}
      </button>
    );
  };
  return (
    <div className="studio-textai-summary studio-summary-kept">
      <p className="studio-muted">
        {[
          ours ? t(TEMPLATE_NAMES[ours]) : summary.template,
          new Date(summary.madeAtMs).toLocaleString(t.locale, {
            dateStyle: "medium",
            timeStyle: "short",
          }),
          summary.model,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {isOlder && (
        <p className="studio-summary-older">{t("studio.summary.older")}</p>
      )}
      {parts.map(({ key, lines }) => (
        <div key={key}>
          <h4>{partName(key, t)}</h4>
          {key === "summary" ? (
            <p>
              {lines.map((line, index) => (
                <span key={index}>
                  {index > 0 && " "}
                  {line}
                  {moment(line)}
                </span>
              ))}
            </p>
          ) : (
            <ul className={key === "tasks" ? "studio-summary-tasks" : ""}>
              {lines.map((line) => (
                <li key={line}>
                  {key === "tasks" ? (
                    <label>
                      <input
                        type="checkbox"
                        checked={done.includes(line)}
                        onChange={() => onTick(line)}
                      />
                      <span>{line}</span>
                    </label>
                  ) : (
                    line
                  )}
                  {moment(line)}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}
