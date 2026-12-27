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

/** A translation is another job: both can be at work at the same time. */
const jobOf = (version: string) => (version ? `summary-${version}` : "summary");
const OWN = "own:";

/** What the panel holds for one version of the text. */
type Held = {
  /** What was just made or changed, until the library has it. */
  here?: SavedSummary | null | undefined;
  choice?: string;
  language?: string;
  progress?: { done: number; all: number } | undefined;
  message?: string;
  inserted?: boolean;
  /** Stands for the text with the summary in it: that is no other text. */
  withIt?: string | undefined;
};
const NOTHING: Held = {};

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
 * the text that this makes. What was said and its translation are two versions
 * of one transcript. Each has a summary of its own, which is made to its end
 * and kept also while the other one is shown.
 */
export function StudioSummary({
  title,
  transcript,
  said = transcript,
  version = "",
  capture,
  original,
  onPlay,
  onInsert,
  children,
}: {
  /** What the recording is called: it often says what it is about. */
  title?: string | undefined;
  transcript: string;
  /** Its words alone, to know whether they have changed since. */
  said?: string;
  /** The language it was translated into. Empty: it is what was said. */
  version?: string | undefined;
  /** The recording in the library, once it is there. */
  capture?: SavedCapture | undefined;
  /** For a translation, the recording it is of. */
  original?: SavedCapture | undefined;
  /** Plays the recording from a moment on. */
  onPlay?: ((atMs: number) => void) | undefined;
  onInsert?: (text: string) => string;
  /** More to choose before it starts. */
  children?: ReactNode;
}) {
  const t = useT();
  const { textModel, summaryTemplates } = useDictationSettings();
  const kept = useMemo(() => savedSummary(capture), [capture]);
  const [held, setHeld] = useState<Readonly<Record<string, Held>>>({});
  const hold = (version: string, change: Held | ((now: Held) => Held)) =>
    setHeld((all) => {
      const now = all[version] ?? NOTHING;
      const next = typeof change === "function" ? change(now) : change;
      return next === now ? all : { ...all, [version]: { ...now, ...next } };
    });
  const {
    here,
    choice,
    language,
    progress,
    message = "",
    inserted = false,
    withIt,
  } = held[version] ?? NOTHING;
  const setMessage = (message: string) => hold(version, { message });
  const shown = here === undefined ? kept : (here ?? undefined);
  const template = choice ?? choiceOf(kept, summaryTemplates);
  const spoken = language ?? kept?.language ?? "";
  const placeOf = (of: string) =>
    of === version ? capture : of ? undefined : original;
  const summaryNow = (of: string) => {
    const here = held[of]?.here;
    return here === undefined ? savedSummary(placeOf(of)) : (here ?? undefined);
  };
  /** That of now: a task can be ticked while a new one is made. */
  const latest = useRef(summaryNow);
  useEffect(() => {
    latest.current = summaryNow;
  });
  /** Counts the runs of each version: only the last one may show its result. */
  const runs = useRef(new Map<string, number>());
  const nextRun = (of: string) => {
    const run = (runs.current.get(of) ?? 0) + 1;
    runs.current.set(of, run);
    return run;
  };
  const make = useRef<HTMLButtonElement>(null);
  useEffect(
    () => () => {
      for (const of of runs.current.keys()) {
        nextRun(of);
        void cancelTextTask(jobOf(of));
      }
    },
    [],
  );
  const idOf = (of: string) => (isTauriRuntime() ? placeOf(of)?.id : undefined);
  const id = idOf(version);

  const save = (here: SavedSummary | null, of = version) => hold(of, { here });
  /** One after the other: two ticks quickly are both kept. */
  const saving = useRef<Promise<void>>(Promise.resolve());
  /** What is on its way to the library, and to which recording. */
  const sent = useRef(
    new Map<string, { id: string; summary: SavedSummary | null }>(),
  );
  const send = (of: string, id: string, summary: SavedSummary | null) => {
    sent.current.set(of, { id, summary });
    saving.current = saving.current.then(async () => {
      try {
        await saveSummary(nativeProviderCall, id, summary);
      } catch (error) {
        hold(of, {
          message: localizeNativeMessage(
            error instanceof Error ? error.message : String(error),
            t,
          ),
        });
      }
      await reloadLibrary().catch(() => undefined);
      // The library has it now, or still has the one from before.
      hold(of, (now) => (now.here === summary ? { here: undefined } : now));
    });
  };
  // At once, or as soon as the text is in the library. That can be while the
  // summary is made, or while the other version is shown.
  const places = Object.keys(held).map(idOf).join();
  useEffect(() => {
    for (const [of, { here }] of Object.entries(held)) {
      const id = idOf(of);
      if (!id || here === undefined) continue;
      const last = sent.current.get(of);
      if (last?.id !== id || last.summary !== here) send(of, id, here);
    }
  }, [held, places]);
  const isOf = shown?.of;
  const saved = capture?.transcript;
  // Kept with the summary in it, the text of the library is the one it is of.
  useEffect(() => {
    if (!withIt || !shown || !saved || textMark(saved) !== withIt) return;
    hold(version, { withIt: undefined });
    if (isOf !== withIt) save({ ...shown, of: withIt });
  }, [version, saved, withIt, isOf]);

  const start = async () => {
    const own = nextRun(version);
    const isLast = () => own === runs.current.get(version);
    const chosen = templateFor(template, summaryTemplates);
    hold(version, {
      inserted: false,
      withIt: undefined,
      message: "",
      progress: { done: 0, all: 1 },
    });
    try {
      const { textModel: model } = useDictationSettings.getState();
      const found = await summarize(
        title ? `${title}\n\n${transcript}` : transcript,
        {
          template: chosen,
          language: spoken,
          job: jobOf(version),
          run: textRunner(
            textModelFrom(useDictationSettings.getState()),
            () => useDesktopStore.getState().privacyLevel === "cloud",
          ),
          onProgress: (done, all) => {
            // Cancelled between two parts: the next one is not asked for.
            if (!isLast()) throw new TransformError("empty");
            hold(version, { progress: { done, all } });
          },
        },
      );
      if (!isLast()) return;
      if (isEmptySummary(found)) setMessage(t("studio.summary.nothing"));
      else
        save(
          toSave(found, {
            template: chosen,
            language: spoken,
            model,
            text: said,
            before: latest.current(version),
          }),
        );
    } catch (error) {
      if (isLast())
        setMessage(
          error instanceof TransformError
            ? t(TRANSFORM_FAULTS[error.fault])
            : error instanceof Error
              ? error.message
              : String(error),
        );
    } finally {
      if (isLast()) hold(version, { progress: undefined });
    }
  };
  const stop = () => {
    nextRun(version);
    hold(version, { progress: undefined });
    void cancelTextTask(jobOf(version));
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
                  hold(version, {
                    ...(shown.of === mark ? { withIt: text } : {}),
                    inserted: true,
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
              onChange={(event) =>
                hold(version, { choice: event.target.value })
              }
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
              onChange={(event) =>
                hold(version, { language: event.target.value })
              }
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
