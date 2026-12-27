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
import { copyText } from "../pasteTarget";
import {
  momentOf,
  savedSummary,
  summaryOf,
  templateOf,
  textMark,
  ticked,
  type SavedSummary,
} from "../savedSummary";
import { formatTimestamp } from "../segmentEditor";
import { askForSetting } from "../settingsPage";
import { useDesktopStore } from "../store/appStore";
import {
  LONGEST_TRANSCRIPT,
  SUMMARY_TEMPLATES,
  partName,
  summaryAsText,
  type AnyTemplate,
  type OwnSummaryTemplate,
  type SummaryTemplate,
} from "../summaries";
import {
  changeSummary,
  heldAt,
  holdFor,
  isInLibrary,
  leaveSummaries,
  placeOf,
  sendWaiting,
  stopSummary,
  sumUp,
  useSummaryDesk,
} from "../summaryDesk";
import { WrittenLanguageOptions } from "./StudioLanguages";
import "../styles/summary.css";

const TEMPLATE_NAMES: Record<SummaryTemplate, LocaleKeys> = {
  general: "studio.summary.template.general",
  meeting: "studio.summary.template.meeting",
  lecture: "studio.summary.template.lecture",
  interview: "studio.summary.template.interview",
  tasks: "studio.summary.template.tasks",
};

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
 * Sums up one text, which `text` stands for (see `summaryDesk.ts`). With
 * `id`, the summary is kept with that recording and shown again.
 * `onInsert` puts it in the transcript, and answers the text that this makes.
 */
export function StudioSummary({
  text,
  id,
  title,
  transcript,
  said = transcript,
  capture,
  onPlay,
  onInsert,
  children,
}: {
  text: string;
  /** The recording that the text is, or was. */
  id: string | undefined;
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
  const place = useSummaryDesk((desk) => placeOf(desk, text, id));
  const {
    here,
    progress,
    message = "",
    problem,
    inserted,
    withIt,
  } = useSummaryDesk((desk) => heldAt(desk, place));
  const isKept = useSummaryDesk((desk) => isInLibrary(desk, place));
  const shown = here === undefined ? kept : (here ?? undefined);
  const [choice, setChoice] = useState<string>();
  const template = choice ?? choiceOf(shown, summaryTemplates);
  const [language, setLanguage] = useState<string>();
  const spoken = language ?? shown?.language ?? "";
  const make = useRef<HTMLButtonElement>(null);
  useEffect(() => leaveSummaries, []);
  // One that could not be saved is tried again when it is shown again.
  useEffect(() => sendWaiting(place), [place]);
  const setMessage = (message: string) => holdFor(place, { message });
  const save = (summary: SavedSummary | null) => changeSummary(place, summary);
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
                disabled={inserted !== undefined && said.includes(inserted)}
                onClick={() => {
                  const summary = asText();
                  const withIt = textMark(onInsert(summary));
                  holdFor(place, {
                    ...(shown.of === mark ? { withIt } : {}),
                    inserted: summary,
                    message: t("studio.summary.inserted"),
                  });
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
              onClick={() => stopSummary(place)}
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
              onClick={() =>
                void sumUp(place, {
                  title,
                  transcript,
                  said,
                  template: templateFor(template, summaryTemplates),
                  language: spoken,
                })
              }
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
              : message ||
                problem ||
                (!textModel && t("studio.textModel.none"))}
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
          {isTauriRuntime() && !isKept && ` ${t("studio.summary.notKept")}`}
          {message && problem && ` ${problem}`}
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
