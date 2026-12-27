import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import {
  Download,
  FileAudio,
  FileDown,
  Pause,
  NotebookPen,
  Pencil,
  Play,
  RefreshCw,
  Star,
  Tag,
  Trash2,
} from "lucide-react";
import { notesChangedInLibrary } from "../callStore";
import { rememberAudioless, rememberInvited } from "../captureAudio";
import {
  captureAudioFilename,
  downloadFile,
  readCaptureAudioFile,
} from "../captureAudioFile";
import {
  applyCaptureFormat,
  cameThroughSync,
  createPendingDeletes,
  updateCaptureDetails,
  type PendingDeletes,
  type SavedCapture,
} from "../captureStorage";
import { isTauriRuntime } from "../desktopNative";
import { getT, useT, type LocaleKeys } from "../i18n";
import { useLibraryAsked, type LibraryPart } from "../libraryAsked";
import { afterDeleting, between, listAction } from "../libraryKeys";
import {
  JOINT_FORMATS,
  LIBRARY_FILTERS,
  LIBRARY_SORTS,
  captureKind,
  countByFilter,
  groupByDay,
  joinCaptures,
  libraryView,
  searchTerms,
  shownText,
  type JointFormat,
  type LibraryDay,
  type LibraryFilter,
  type LibraryNarrow,
  type LibrarySort,
} from "../libraryView";
import {
  compareTexts,
  onLibraryChange,
  reloadLibrary,
  sayInLibrary,
  transcribeAgain,
  useLibraryWork,
} from "../libraryWork";
import { timeSpan } from "../lib/format";
import { localizeNativeMessage } from "../nativeMessages";
import { useNotesChanged } from "../notesChanged";
import { applyCaptureRetention } from "../privacyControls";
import { copyText } from "../pasteTarget";
import { nativeProviderCall } from "../providerSettings";
import { useRetries } from "../retries";
import { savedSummary, summaryOf } from "../savedSummary";
import { saveTextFile } from "../saveTextFile";
import { formatTimestamp, segmentsFromCapture } from "../segmentEditor";
import { useDesktopStore } from "../store/appStore";
import { summaryAsText } from "../summaries";
import { sameTag, tagCounts, tagsOf, type TagCount } from "../tags";
import { getSyncController } from "../sync/useSync";
import {
  exportTranscript,
  type TranscriptExportFormat,
} from "../transcriptExport";
import { readUsage } from "../usage";
import { Highlighted, StudioCaptureText } from "./StudioCaptureText";
import {
  FilterChips,
  FiltersButton,
  FiltersPanel,
} from "./StudioLibraryFilters";
import { languageList } from "./StudioModelHints";
import { CompareTexts, RetryForm, RetryRow, RetryState } from "./StudioRetry";
import { useCapturePlayer } from "./StudioSegments";
import {
  ManageTags,
  TagField,
  TagPills,
  tagRecordings,
  useAllTags,
} from "./StudioTags";
import { useTranscriptImport } from "./StudioTranscriptImport";
import { StudioTrash } from "./StudioTrash";

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** The native side keeps as much. */
const LONGEST_NOTES = 100_000;

let deletes: PendingDeletes | undefined;

/** Made with the first list, which carries out what was left at the last quit. */
function pendingDeletes(): PendingDeletes {
  if (deletes) return deletes;
  const show = () =>
    useLibraryWork.setState({
      hidden: made.ids(),
      undoable: made.waiting(),
    });
  const made = createPendingDeletes({
    call: nativeProviderCall,
    changed: show,
    reload: reloadLibrary,
    failed: (message) =>
      sayInLibrary(
        message
          ? localizeNativeMessage(message, getT())
          : getT()("studio.library.notDeleted"),
      ),
  });
  deletes = made;
  // Not while the page that asks for it is being drawn.
  queueMicrotask(show);
  return made;
}

/** Lists the library, and remembers which notes have no audio here. */
export async function listSavedCaptures(): Promise<SavedCapture[]> {
  const captures = await nativeProviderCall<SavedCapture[]>(
    "list_local_captures",
  );
  rememberAudioless(captures);
  rememberInvited(captures);
  return captures;
}

export function useSavedCaptures() {
  const recordingState = useDesktopStore((state) => state.recordingState);
  const changed = useNotesChanged((state) => state.version);
  const hidden = useLibraryWork((state) => state.hidden);
  const [listed, setListed] = useState<SavedCapture[]>([]);
  // Until then, an empty list says nothing.
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  // The newest load wins: an older one that ends later is out of date.
  const load = useRef(0);
  const show = useCallback(async (list: () => Promise<SavedCapture[]>) => {
    const mine = ++load.current;
    try {
      const captures = await list();
      if (mine !== load.current) return;
      setListed(captures);
      setLoaded(true);
      setError("");
    } catch (error) {
      if (mine !== load.current) return;
      setError(messageOf(error));
    }
  }, []);
  const refresh = useCallback(async () => {
    if (isTauriRuntime()) await show(listSavedCaptures);
  }, [show]);
  useEffect(() => {
    onLibraryChange(refresh);
    if (isTauriRuntime()) pendingDeletes();
    return () => {
      load.current += 1;
    };
  }, [refresh]);
  // Starting to record adds nothing to the library: reading it all then would
  // only compete with the recording.
  const seen = useRef(changed);
  const settled =
    recordingState === "requesting-permission" || recordingState === "recording"
      ? "capturing"
      : recordingState;
  useEffect(() => {
    const unchanged = settled === "capturing" && seen.current === changed;
    seen.current = changed;
    if (isTauriRuntime() && !unchanged) {
      // With compressed storage, a recording that just finished is turned
      // into Opus in the background; the list does not wait for it.
      // A recording in progress is skipped by the recorder itself.
      if (settled !== "uploading" && settled !== "capturing")
        void applyCaptureFormat(nativeProviderCall).catch(() => undefined);
      // Enforce the retention setting whenever the list is refreshed. The
      // numbers begin with what is there before.
      void show(() =>
        readUsage(nativeProviderCall, listSavedCaptures)
          .catch(() => undefined)
          .then(() => applyCaptureRetention(nativeProviderCall))
          .catch(() => 0)
          .then(listSavedCaptures),
      );
    }
  }, [settled, changed, show]);
  const captures = useMemo(
    () => (hidden.size ? listed.filter(({ id }) => !hidden.has(id)) : listed),
    [listed, hidden],
  );
  return { captures, loaded, refresh, error };
}

const FILTER_NAMES: Record<LibraryFilter, LocaleKeys> = {
  all: "studio.library.filterAll",
  dictations: "studio.library.filterDictations",
  recordings: "studio.library.filterRecordings",
  calls: "studio.library.filterCalls",
  files: "studio.library.filterFiles",
  favourites: "studio.library.filterFavourites",
  failed: "studio.library.filterFailed",
};
const SORT_NAMES: Record<LibrarySort, LocaleKeys> = {
  best: "studio.library.sortBest",
  newest: "studio.library.sortNewest",
  oldest: "studio.library.sortOldest",
  longest: "studio.library.sortLongest",
};
const KIND_NAMES = {
  dictation: "studio.library.kindDictation",
  recording: "studio.library.kindRecording",
  call: "studio.library.kindCall",
  file: "studio.library.kindFile",
} as const satisfies Record<string, LocaleKeys>;
const FORMAT_NAMES: Record<TranscriptExportFormat, LocaleKeys> = {
  txt: "studio.export.txt",
  md: "studio.export.md",
  srt: "studio.export.srt",
  vtt: "studio.export.vtt",
  json: "studio.export.json",
};
const FORMATS = Object.keys(FORMAT_NAMES) as TranscriptExportFormat[];
function TitleForm({
  capture,
  onDone,
}: {
  capture: SavedCapture;
  /** Without a title when it stays as it is. */
  onDone: (title?: string) => void;
}) {
  const t = useT();
  const [title, setTitle] = useState(capture.title ?? "");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.select(), []);
  return (
    <form
      className="studio-library-panel"
      onSubmit={(event) => {
        event.preventDefault();
        onDone(title.trim());
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onDone();
      }}
    >
      <label>
        {t("studio.library.titleLabel")}
        <input
          ref={input}
          value={title}
          maxLength={200}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <div className="studio-library-panel-buttons">
        <button className="studio-button">
          {t("studio.library.titleSave")}
        </button>
        <button
          type="button"
          className="studio-button ghost"
          onClick={() => onDone()}
        >
          {t("studio.common.cancel")}
        </button>
      </div>
    </form>
  );
}

/** What the user wrote down during a call. */
function NotesForm({
  capture,
  onDone,
}: {
  capture: SavedCapture;
  /** Without notes when they stay as they are. */
  onDone: (ownNotes?: string) => void;
}) {
  const t = useT();
  const [notes, setNotes] = useState(capture.ownNotes ?? "");
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => field.current?.focus(), []);
  return (
    <form
      className="studio-library-panel"
      onSubmit={(event) => {
        event.preventDefault();
        onDone(notes.trim());
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onDone();
      }}
    >
      <label className="studio-library-own-notes-field">
        {t("studio.call.notes")}
        <textarea
          ref={field}
          rows={6}
          value={notes}
          maxLength={LONGEST_NOTES}
          onChange={(event) => setNotes(event.target.value)}
        />
      </label>
      <div className="studio-library-panel-buttons">
        <button className="studio-button">
          {t("studio.library.saveNotes")}
        </button>
        <button
          type="button"
          className="studio-button ghost"
          onClick={() => onDone()}
        >
          {t("studio.common.cancel")}
        </button>
      </div>
    </form>
  );
}

function FormatButtons<Format extends TranscriptExportFormat>({
  formats,
  onChoose,
}: {
  formats: readonly Format[];
  onChoose: (format: Format) => void;
}) {
  const t = useT();
  return (
    <div
      className="studio-library-formats"
      role="group"
      aria-label={t("studio.library.exportAs")}
    >
      {formats.map((format) => (
        <button
          key={format}
          type="button"
          className="studio-button secondary"
          onClick={() => onChoose(format)}
        >
          {t(FORMAT_NAMES[format])}
        </button>
      ))}
    </div>
  );
}

/** The summary of a recording as it is exported, with what is ticked. */
function summaryText(capture: SavedCapture): string | undefined {
  const summary = savedSummary(capture);
  return summary && summaryAsText(summaryOf(summary), getT(), summary.done);
}

function exportOne(capture: SavedCapture, format: TranscriptExportFormat) {
  const summary = summaryText(capture);
  const file = exportTranscript({
    format,
    transcript: shownText(capture),
    segments: segmentsFromCapture(capture),
    ...(capture.title ? { title: capture.title } : {}),
    ...(capture.ownNotes
      ? {
          notes: {
            heading: getT()("studio.call.notes"),
            text: capture.ownNotes,
          },
        }
      : {}),
    ...(summary
      ? { summary: { heading: getT()("studio.summary.title"), text: summary } }
      : {}),
  });
  saveTextFile(
    captureAudioFilename(capture.createdAtMs, "audio/wav").replace(
      /wav$/,
      format,
    ),
    file.content,
    file.mimeType,
  );
}

type Panel = "" | "title" | "notes" | "tags" | "retry" | "export";
type Playback = { playing: boolean; positionMs: number };

/** So much of a text says which recording it is. */
const SPOKEN = 120;

/** Opens a recording in the studio, where its text is changed. */
function openInStudio(capture: SavedCapture) {
  const { openCapture, setActiveView } = useDesktopStore.getState();
  openCapture({ ...capture, hlc: capture.hlc ?? null });
  setActiveView("transcribe");
}

const CaptureCard = memo(function CaptureCard({
  capture,
  terms,
  dated,
  selected,
  active,
  tags,
  playback,
  originalDate,
  onSelect,
  onKey,
  onTag,
  onPlay,
  onDelete,
  refresh,
}: {
  capture: SavedCapture;
  terms: readonly string[];
  /** Whether the day has to be said: it does not stand above the card. */
  dated: boolean;
  selected: boolean;
  /** Whether Tab and the arrow keys come to this one. */
  active: boolean;
  /** Every tag there is, to offer them. */
  tags: readonly TagCount[];
  playback: Playback | undefined;
  /** For a conflict copy: when the note it was copied from was made. */
  originalDate: string | undefined;
  /** With `range`, all those from the last one on. */
  onSelect: (id: string, selected: boolean, range: boolean) => void;
  /** A key while the recording itself has the focus, not something in it. */
  onKey: (capture: SavedCapture, event: KeyboardEvent<HTMLElement>) => void;
  /** Shows only what has this tag. */
  onTag: (tag: string) => void;
  onPlay: (capture: SavedCapture) => void;
  onDelete: (ids: string[]) => void;
  refresh: () => Promise<void>;
}) {
  const t = useT();
  const [panel, setPanel] = useState<Panel>("");
  const row = useRef<HTMLDivElement>(null);
  const running = useRetries((state) => state.running?.id);
  const waiting = useRetries((state) => state.waiting.includes(capture.id));
  const busy = running === capture.id || waiting;
  const comparing = useLibraryWork(
    (state) => capture.previous !== undefined && state.comparing === capture.id,
  );
  const own = tagsOf(capture);
  /** Back to the recording itself: what had the focus is gone. */
  const close = () => {
    setPanel("");
    row.current?.focus();
  };
  const made = new Date(capture.createdAtMs);
  const when = dated
    ? made.toLocaleString(t.locale, { dateStyle: "medium", timeStyle: "short" })
    : made.toLocaleTimeString(t.locale, { hour: "2-digit", minute: "2-digit" });
  const audio = capture.hasAudio !== false;
  const imported = capture.addedAtMs !== undefined;
  const text = shownText(capture);
  const opener = (kind: Panel) => ({
    "aria-expanded": panel === kind,
    onClick: () => setPanel(panel === kind ? "" : kind),
  });

  const change = async (details: {
    title?: string;
    pinned?: boolean;
    ownNotes?: string;
  }) => {
    try {
      await updateCaptureDetails(nativeProviderCall, capture.id, details);
      if (details.ownNotes !== undefined)
        notesChangedInLibrary(capture.id, details.ownNotes);
    } catch (error) {
      sayInLibrary(localizeNativeMessage(messageOf(error), t));
    }
    await refresh();
  };
  const saveAudio = async () => {
    try {
      downloadFile(await readCaptureAudioFile(nativeProviderCall, capture));
    } catch (error) {
      sayInLibrary(localizeNativeMessage(messageOf(error), t));
    }
  };
  const kind = imported
    ? t(
        capture.composed
          ? "studio.library.kindComposed"
          : "studio.library.kindImported",
      )
    : (capture.kind || capture.extra?.dictated) &&
      t(KIND_NAMES[captureKind(capture)]);

  return (
    <div
      ref={row}
      role="row"
      className="studio-library-row"
      data-row={capture.id}
      tabIndex={active ? 0 : -1}
      aria-selected={selected}
      // What it is, when it was, and how it begins. The rest is inside.
      aria-label={[
        kind,
        made.toLocaleString(t.locale),
        capture.title || text.slice(0, SPOKEN),
      ]
        .filter(Boolean)
        .join(", ")}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget) onKey(capture, event);
      }}
    >
      <div role="gridcell">
        <article
          className={`studio-card studio-library-card ${selected ? "selected" : ""}`}
        >
          <div className="studio-library-head">
            <input
              type="checkbox"
              checked={selected}
              aria-label={t("studio.library.select", {
                date: made.toLocaleString(t.locale),
              })}
              onChange={(event) =>
                onSelect(
                  capture.id,
                  event.target.checked,
                  (event.nativeEvent as MouseEvent).shiftKey === true,
                )
              }
            />
            <span className="studio-library-meta">
              {[
                when,
                // A text without times does not say how long it took.
                (capture.durationMs > 0 || !imported) &&
                  timeSpan(capture.durationMs, t.locale),
                kind,
              ]
                .filter(Boolean)
                .join(" · ")}
              {capture.app && (
                <>
                  {" · "}
                  <Highlighted text={capture.app} terms={terms} />
                </>
              )}
              {capture.languages &&
                capture.languages.length > 1 &&
                ` · ${languageList(capture.languages, t)}`}
              {capture.inEnglish && ` · ${t("studio.library.inEnglish")}`}
              {capture.tookOver && ` · ${t("studio.library.tookOver")}`}
              {capture.extra?.summary !== undefined &&
                savedSummary(capture) &&
                ` · ${t("studio.library.hasSummary")}`}
            </span>
            <span
              className={`studio-tag ${capture.error || capture.conflictOf ? "amber" : "green"}`}
            >
              {capture.error
                ? t("studio.library.retryNeeded")
                : capture.conflictOf
                  ? t("studio.library.conflictCopy")
                  : cameThroughSync(capture)
                    ? t("studio.library.synced")
                    : t("studio.library.savedOnDevice")}
            </span>
            <button
              type="button"
              className="studio-library-star"
              aria-pressed={capture.pinned === true}
              aria-label={t("studio.library.favourite")}
              title={t("studio.library.favourite")}
              onClick={() => void change({ pinned: capture.pinned !== true })}
            >
              <Star size={16} aria-hidden="true" />
            </button>
          </div>
          {panel === "title" ? (
            <TitleForm
              capture={capture}
              onDone={(title) => {
                close();
                if (title !== undefined && title !== (capture.title ?? ""))
                  void change({ title });
              }}
            />
          ) : (
            capture.title && (
              <h3 className="studio-library-title" dir="auto">
                <Highlighted text={capture.title} terms={terms} />
              </h3>
            )
          )}
          {/* Both texts stand beside each other then. */}
          {!comparing && (
            <StudioCaptureText
              capture={capture}
              terms={terms}
              busy={busy}
              say={sayInLibrary}
              refresh={refresh}
            />
          )}
          <RetryState id={capture.id} />
          <CompareTexts capture={capture} refresh={refresh} />
          {panel === "notes" ? (
            <NotesForm
              capture={capture}
              onDone={(ownNotes) => {
                close();
                if (
                  ownNotes !== undefined &&
                  ownNotes !== (capture.ownNotes ?? "")
                )
                  void change({ ownNotes });
              }}
            />
          ) : (
            capture.ownNotes && (
              <div className="studio-library-own-notes">
                <h4>{t("studio.call.notes")}</h4>
                <p dir="auto">
                  <Highlighted text={capture.ownNotes} terms={terms} />
                </p>
              </div>
            )
          )}
          {panel === "tags" ? (
            <TagField
              have={own}
              all={tags}
              onAdd={(add) =>
                void tagRecordings([capture.id], { add }, refresh)
              }
              onRemove={(remove) =>
                void tagRecordings([capture.id], { remove }, refresh)
              }
              onClose={close}
            />
          ) : (
            <TagPills tags={own} onChoose={onTag} />
          )}
          {capture.error && (
            <p className="studio-muted">
              {localizeNativeMessage(capture.error, t)}
            </p>
          )}
          {originalDate && (
            <p className="studio-muted">
              {t("studio.library.conflictOf", { date: originalDate })}
            </p>
          )}
          {!audio && !imported && (
            <p className="studio-muted">
              {cameThroughSync(capture)
                ? t("studio.library.noAudio")
                : t("native.audioGone")}
            </p>
          )}
          <div className="studio-card-actions">
            {audio && (
              <button
                type="button"
                className="studio-link"
                onClick={() => onPlay(capture)}
              >
                {playback?.playing ? (
                  <Pause size={14} aria-hidden="true" />
                ) : (
                  <Play size={14} aria-hidden="true" />
                )}
                {playback?.playing
                  ? t("studio.library.pause")
                  : t("studio.library.listen")}
                {playback && (
                  <span className="studio-playhead">
                    {formatTimestamp(playback.positionMs)}
                  </span>
                )}
              </button>
            )}
            {audio && (
              <button
                type="button"
                className="studio-link"
                onClick={() => void saveAudio()}
              >
                <Download size={14} aria-hidden="true" />
                {t("studio.library.saveAudio")}
              </button>
            )}
            <button
              type="button"
              className="studio-link"
              disabled={!capture.transcript}
              onClick={() => openInStudio(capture)}
            >
              {t("studio.library.openEditor")}
            </button>
            <button type="button" className="studio-link" {...opener("title")}>
              <Pencil size={14} aria-hidden="true" />
              {t(
                capture.title
                  ? "studio.library.rename"
                  : "studio.library.nameIt",
              )}
            </button>
            <button type="button" className="studio-link" {...opener("tags")}>
              <Tag size={14} aria-hidden="true" />
              {t("studio.tags.title")}
            </button>
            {(captureKind(capture) === "call" || capture.ownNotes) && (
              <button
                type="button"
                className="studio-link"
                {...opener("notes")}
              >
                <NotebookPen size={14} aria-hidden="true" />
                {t(
                  capture.ownNotes
                    ? "studio.library.editNotes"
                    : "studio.library.addNotes",
                )}
              </button>
            )}
            <button
              type="button"
              className="studio-link"
              disabled={!text}
              {...opener("export")}
            >
              <FileDown size={14} aria-hidden="true" />
              {t("studio.library.export")}
            </button>
            {audio && (
              <button
                type="button"
                className="studio-link"
                disabled={Boolean(running)}
                {...opener("retry")}
              >
                <RefreshCw size={14} aria-hidden="true" />
                {t("studio.library.transcribeAgain")}
              </button>
            )}
            <button
              type="button"
              className="studio-link muted"
              disabled={busy}
              onClick={() => onDelete([capture.id])}
            >
              <Trash2 size={14} aria-hidden="true" />
              {t("studio.common.delete")}
            </button>
          </div>
          {panel === "retry" && audio && (
            <RetryForm
              captures={[capture]}
              onClose={close}
              onStart={(choice) => {
                close();
                void transcribeAgain([capture], choice);
              }}
            />
          )}
          {panel === "export" && (
            <FormatButtons
              formats={FORMATS}
              onChoose={(format) => {
                exportOne(capture, format);
                close();
              }}
            />
          )}
        </article>
      </div>
    </div>
  );
});

/** The line that brings back what was just deleted. */
function UndoDelete({
  takesFocus,
}: {
  /** Not after a key in the list: the next recording has the focus then. */
  takesFocus: RefObject<boolean>;
}) {
  const t = useT();
  const undoable = useLibraryWork((state) => state.undoable);
  const button = useRef<HTMLButtonElement>(null);
  // The button that was pressed is gone with its recording.
  useEffect(() => {
    if (undoable.length && takesFocus.current)
      button.current?.focus({ preventScroll: true });
    takesFocus.current = true;
  }, [undoable, takesFocus]);
  // While sync is on (or still starting), a delete goes to every device.
  const sync = getSyncController()?.getView();
  const everywhere = sync?.available === true && sync.phase !== "off";
  return (
    <div className="studio-library-undo" role="status">
      {undoable.length > 0 && (
        <div>
          <span>
            {t.count(
              everywhere
                ? "studio.library.deletedEverywhere"
                : "studio.library.deleted",
              undoable.length,
            )}
          </span>
          <button
            ref={button}
            type="button"
            className="studio-button secondary"
            onClick={() => pendingDeletes().undo()}
          >
            {t("studio.common.undo")}
          </button>
        </div>
      )}
    </div>
  );
}

/** How many recordings are drawn at first, and again each time the end is near. */
const ROWS = 40;

function dayName(day: LibraryDay, t: ReturnType<typeof useT>) {
  if (day.when === "today") return t("studio.library.today");
  if (day.when === "yesterday") return t("studio.library.yesterday");
  return new Date(day.atMs).toLocaleDateString(t.locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

type Tool = "" | "export" | "tags" | "retry";

/** What several recordings have in common, so that it is only written once. */
const commonTags = (captures: readonly SavedCapture[]): readonly string[] => {
  const [first, ...others] = captures;
  return first
    ? tagsOf(first).filter((tag) =>
        others.every((one) => tagsOf(one).some((own) => sameTag(own, tag))),
      )
    : [];
};

export function StudioLibrary({
  captures,
  refresh,
  error,
}: {
  captures: SavedCapture[];
  refresh: () => Promise<void>;
  error: string;
}) {
  const t = useT();
  const [part, setPart] = useState<LibraryPart | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [narrow, setNarrow] = useState<LibraryNarrow>({});
  const [filtering, setFiltering] = useState(false);
  // What is searched for has an order of its own.
  const [usualSort, setSort] = useState<LibrarySort>("newest");
  const [searchSort, setSearchSort] = useState<LibrarySort>("best");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [tool, setTool] = useState<Tool>("");
  const [rows, setRows] = useState(ROWS);
  const message = useLibraryWork((state) => state.message);
  const retrying = useRetries((state) => state.running !== undefined);
  const sortId = useId();
  const keysId = useId();
  const player = useCapturePlayer();
  const importing = useTranscriptImport(captures, refresh);
  const allTags = useAllTags(captures);
  const tags = useMemo(() => tagCounts(captures), [captures]);

  // Typing stays quick: the list follows as fast as it can be drawn.
  const searched = useDeferredValue(query);
  const terms = useMemo(() => searchTerms(searched), [searched]);
  const sort = terms.length ? searchSort : usualSort;
  const counts = useMemo(() => countByFilter(captures), [captures]);
  const visible = useMemo(
    () => libraryView(captures, { query: searched, filter, sort, narrow }),
    [captures, searched, filter, sort, narrow],
  );
  const drawn = useMemo(() => visible.slice(0, rows), [visible, rows]);
  /** Whether the order is that of the days, which then stand above them. */
  const byDay = sort === "newest" || sort === "oldest";
  const days: LibraryDay[] = useMemo(
    () => (byDay ? groupByDay(drawn) : []),
    [drawn, byDay],
  );
  // What is not shown is not touched, selected or not.
  const chosen = useMemo(
    () => visible.filter(({ id }) => selected.has(id)),
    [visible, selected],
  );
  const heard = useMemo(
    () => chosen.filter(({ hasAudio }) => hasAudio !== false),
    [chosen],
  );
  const made = useMemo(
    () => new Map(captures.map((one) => [one.id, one.createdAtMs])),
    [captures],
  );
  const originalDate = (id: string | undefined) => {
    const at = id === undefined ? undefined : made.get(id);
    return at === undefined ? undefined : new Date(at).toLocaleString(t.locale);
  };

  // Another page or the palette asks for a part of this one.
  const asked = useLibraryAsked((state) => state.part);
  useEffect(() => {
    if (!asked) return;
    setPart(asked);
    useLibraryAsked.setState({ part: null });
  }, [asked]);
  // A message is about what was done on this page, not about the last visit.
  useEffect(
    () => () => {
      sayInLibrary("");
      compareTexts("");
    },
    [],
  );
  useEffect(() => setRows(ROWS), [searched, filter, sort, narrow]);
  const end = useRef<HTMLButtonElement>(null);
  const more = visible.length > drawn.length;
  useEffect(() => {
    if (!more || !end.current || typeof IntersectionObserver === "undefined")
      return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setRows((count) => count + ROWS);
      },
      { rootMargin: "800px" },
    );
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [more, rows, part]);

  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const filtersButton = useRef<HTMLButtonElement>(null);
  const [activeId, setActive] = useState<string>();
  const active = drawn.some(({ id }) => id === activeId)
    ? activeId
    : drawn[0]?.id;
  const goTo = (id: string | undefined) => {
    setActive(id);
    const row = [
      ...(list.current?.querySelectorAll<HTMLElement>("[data-row]") ?? []),
    ].find((one) => one.dataset.row === id);
    row?.focus();
    row?.scrollIntoView({ block: "nearest" });
  };

  /** Where a row of selected recordings began, and what was selected then. */
  const began = useRef<{ id: string; before: ReadonlySet<string> }>(undefined);
  const undoFocus = useRef(true);
  const playerNow = useRef(player);
  const play = useCallback((capture: SavedCapture) => {
    const { captureId, playing, positionMs, pause, play } = playerNow.current;
    const mine = captureId === capture.id;
    if (mine && playing) return pause();
    // Carry on where this recording was paused.
    const from = mine && positionMs < capture.durationMs - 250 ? positionMs : 0;
    void play(capture.id, from);
  }, []);
  const remove = useCallback((ids: string[]) => {
    const { captureId, playing, pause } = playerNow.current;
    if (playing && captureId && ids.includes(captureId)) pause();
    sayInLibrary("");
    pendingDeletes().remove(ids);
    useDesktopStore.getState().forgetFailed(ids);
    setSelected(new Set());
    setTool("");
  }, []);

  const ids = () => drawn.map(({ id }) => id);
  /** Selects all from where it began to this one. */
  const extendTo = (id: string) => {
    began.current ??= { id: active ?? id, before: selected };
    const { id: from, before } = began.current;
    setSelected(new Set([...before, ...between(ids(), from, id)]));
  };
  const select = (id: string, on: boolean, range: boolean) => {
    setActive(id);
    if (range && on) return extendTo(id);
    const next = new Set(selected);
    if (on) next.add(id);
    else next.delete(id);
    began.current = on ? { id, before: next } : undefined;
    setSelected(next);
  };
  const onKey = (capture: SavedCapture, event: KeyboardEvent<HTMLElement>) => {
    const index = drawn.findIndex(({ id }) => id === capture.id);
    const action = listAction(event, index, drawn.length);
    if (!action) return;
    // Marked text is copied as everywhere else.
    if (action.kind === "copy" && String(window.getSelection())) return;
    event.preventDefault();
    switch (action.kind) {
      case "move": {
        const to = drawn[action.to]!.id;
        if (action.extend) extendTo(to);
        else began.current = undefined;
        // The next ones are there before the end is reached.
        if (more && action.to === drawn.length - 1)
          setRows((count) => count + ROWS);
        return goTo(to);
      }
      case "leave":
        return search.current?.focus();
      case "open":
        if (capture.transcript) openInStudio(capture);
        return;
      case "copy": {
        const text = shownText(capture);
        if (text)
          void copyText(text).then((copied) =>
            sayInLibrary(
              t(
                copied
                  ? "studio.transcribe.copied"
                  : "studio.library.copyBlocked",
              ),
            ),
          );
        return;
      }
      case "delete": {
        // One of those that are selected stands for all of them.
        const gone = selected.has(capture.id)
          ? chosen.map(({ id }) => id)
          : [capture.id];
        const { running, waiting } = useRetries.getState();
        if (gone.some((id) => id === running?.id || waiting.includes(id)))
          return;
        const next = afterDeleting(ids(), capture.id, gone);
        undoFocus.current = next === undefined;
        remove(gone);
        return goTo(next);
      }
      case "select":
        return select(capture.id, !selected.has(capture.id), false);
      case "selectAll":
        return setSelected(new Set(visible.map(({ id }) => id)));
      case "clear":
        began.current = undefined;
        return setSelected(new Set());
      case "undo":
        if (useLibraryWork.getState().undoable.length) pendingDeletes().undo();
        return;
    }
  };
  const showTag = (tag: string) =>
    setNarrow((before) => ({
      ...before,
      tags: [...(before.tags ?? []).filter((one) => !sameTag(one, tag)), tag],
    }));

  // The cards are only drawn again when something of theirs has changed.
  const now = useRef({ select, onKey, showTag });
  useEffect(() => {
    playerNow.current = player;
    now.current = { select, onKey, showTag };
  });
  const [onSelect] = useState(
    () => (id: string, on: boolean, range: boolean) =>
      now.current.select(id, on, range),
  );
  const [onRowKey] = useState(
    () => (capture: SavedCapture, event: KeyboardEvent<HTMLElement>) =>
      now.current.onKey(capture, event),
  );
  const [onTag] = useState(() => (tag: string) => now.current.showTag(tag));

  const exportChosen = (format: JointFormat) => {
    saveTextFile(
      `sonolect-recordings.${format}`,
      joinCaptures(
        chosen,
        format,
        (capture) =>
          [
            capture.title,
            new Date(capture.createdAtMs).toLocaleString(t.locale),
          ]
            .filter(Boolean)
            .join(" · "),
        t("studio.call.notes"),
        { heading: t("studio.summary.title"), of: summaryText },
      ),
      format === "json" ? "application/json" : "text/plain;charset=utf-8",
    );
    setTool("");
  };

  const card = (capture: SavedCapture) => (
    <CaptureCard
      key={capture.id}
      capture={capture}
      terms={terms}
      dated={!byDay}
      selected={selected.has(capture.id)}
      active={capture.id === active}
      tags={allTags}
      playback={
        player.captureId === capture.id
          ? { playing: player.playing, positionMs: player.positionMs }
          : undefined
      }
      originalDate={originalDate(capture.conflictOf)}
      onSelect={onSelect}
      onKey={onRowKey}
      onTag={onTag}
      onPlay={play}
      onDelete={remove}
      refresh={refresh}
    />
  );
  const filters = Object.entries(narrow).filter(
    ([key, value]) =>
      key !== "from" && key !== "to" && (!Array.isArray(value) || value.length),
  );
  const narrowed =
    Boolean(terms.length) || filter !== "all" || filters.length > 0;
  const notice = message || player.error || error;
  const toolButton = (which: Tool) => ({
    type: "button" as const,
    className: "studio-button ghost",
    "aria-expanded": tool === which,
    onClick: () => setTool(tool === which ? "" : which),
  });

  if (part === "trash")
    return (
      <div className="studio-page">
        <StudioTrash refresh={refresh} onClose={() => setPart(null)} />
        <UndoDelete takesFocus={undoFocus} />
      </div>
    );
  return (
    <div className="studio-page">
      <div className="studio-page-heading studio-library-heading">
        <div>
          <p className="studio-eyebrow">{t("studio.library.eyebrow")}</p>
          <h1>{t("studio.library.title")}</h1>
          <p>{t("studio.library.subtitle")}</p>
        </div>
        <div className="studio-form-buttons">
          {importing.button}
          <button
            type="button"
            className="studio-button secondary"
            onClick={() => void refresh()}
          >
            <RefreshCw size={15} aria-hidden="true" />
            {t("studio.common.refresh")}
          </button>
          {isTauriRuntime() && (
            <button
              type="button"
              className="studio-button secondary"
              onClick={() => setPart("trash")}
            >
              <Trash2 size={15} aria-hidden="true" />
              {t("studio.trash.title")}
            </button>
          )}
        </div>
      </div>
      {importing.card}
      <input
        ref={search}
        className="studio-search"
        type="search"
        aria-label={t("studio.library.searchLabel")}
        placeholder={t("studio.library.searchPlaceholder")}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" || !active) return;
          event.preventDefault();
          goTo(active);
        }}
      />
      {captures.length > 0 && (
        <div className="studio-library-tools">
          <div
            className="studio-library-filters"
            role="group"
            aria-label={t("studio.library.filter")}
          >
            {LIBRARY_FILTERS.map((one) => (
              <button
                key={one}
                type="button"
                aria-pressed={filter === one}
                onClick={() => setFilter(one)}
              >
                {t(FILTER_NAMES[one])}{" "}
                <span>{counts[one].toLocaleString(t.locale)}</span>
              </button>
            ))}
          </div>
          <div className="studio-library-sort">
            <FiltersButton
              button={filtersButton}
              open={filtering}
              count={filters.length}
              onToggle={() => setFiltering(!filtering)}
            />
            <label htmlFor={sortId}>{t("studio.library.sort")}</label>
            <select
              id={sortId}
              value={sort}
              onChange={(event) =>
                (terms.length ? setSearchSort : setSort)(
                  event.target.value as LibrarySort,
                )
              }
            >
              {LIBRARY_SORTS.filter(
                (one) => one !== "best" || terms.length > 0,
              ).map((one) => (
                <option key={one} value={one}>
                  {t(SORT_NAMES[one])}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      {filtering && captures.length > 0 && (
        <FiltersPanel
          captures={captures}
          tags={tags}
          narrow={narrow}
          onChange={setNarrow}
          onManage={() => {
            setFiltering(false);
            setPart("tags");
          }}
          onClose={() => {
            setFiltering(false);
            filtersButton.current?.focus();
          }}
        />
      )}
      {part === "tags" && (
        <ManageTags
          all={allTags}
          refresh={refresh}
          onChanged={(tag, to) =>
            setNarrow(({ tags = [], ...rest }) => {
              const left = tags.flatMap((one) =>
                !sameTag(one, tag) ? [one] : to ? [to] : [],
              );
              return { ...rest, ...(left.length ? { tags: left } : {}) };
            })
          }
          onClose={() => {
            setPart(null);
            filtersButton.current?.focus();
          }}
        />
      )}
      <FilterChips narrow={narrow} onChange={setNarrow} />
      <RetryRow />
      {notice && (
        <p className="studio-notice" role="status">
          {notice}
        </p>
      )}
      {/* Always there: only then a change in it is read out. */}
      <p className="studio-library-spoken" role="status">
        {chosen.length > 0 && t.count("studio.library.selected", chosen.length)}
      </p>
      {chosen.length > 0 && (
        <div
          className="studio-library-selection"
          role="group"
          aria-label={t("studio.library.selection")}
        >
          <strong>{t.count("studio.library.selected", chosen.length)}</strong>
          {chosen.length < visible.length && (
            <button
              type="button"
              className="studio-button ghost"
              onClick={() => setSelected(new Set(visible.map(({ id }) => id)))}
            >
              {t.count("studio.library.selectAll", visible.length)}
            </button>
          )}
          <button {...toolButton("tags")}>
            <Tag size={15} aria-hidden="true" />
            {t("studio.tags.title")}
          </button>
          {heard.length > 0 && (
            <button {...toolButton("retry")} disabled={retrying}>
              <RefreshCw size={15} aria-hidden="true" />
              {t("studio.library.transcribeAgain")}
            </button>
          )}
          <button {...toolButton("export")}>
            <FileDown size={15} aria-hidden="true" />
            {t("studio.library.export")}
          </button>
          <button
            type="button"
            className="studio-button ghost"
            onClick={() => remove(chosen.map(({ id }) => id))}
          >
            <Trash2 size={15} aria-hidden="true" />
            {t("studio.library.deleteSelected")}
          </button>
          <button
            type="button"
            className="studio-button ghost"
            onClick={() => {
              setSelected(new Set());
              setTool("");
            }}
          >
            {t("studio.library.selectNone")}
          </button>
          {tool === "export" && (
            <FormatButtons formats={JOINT_FORMATS} onChoose={exportChosen} />
          )}
          {tool === "tags" && (
            <TagField
              have={commonTags(chosen)}
              all={allTags}
              onAdd={(add) =>
                void tagRecordings(
                  chosen.map(({ id }) => id),
                  { add },
                  refresh,
                )
              }
              onRemove={(remove) =>
                void tagRecordings(
                  chosen.map(({ id }) => id),
                  { remove },
                  refresh,
                )
              }
              onClose={() => setTool("")}
            />
          )}
          {tool === "retry" && !retrying && heard.length > 0 && (
            <RetryForm
              key={heard.length > 1 ? "several" : heard[0]!.id}
              captures={heard}
              onClose={() => setTool("")}
              onStart={(choice) => {
                setTool("");
                setSelected(new Set());
                void transcribeAgain(heard, choice);
              }}
            />
          )}
        </div>
      )}
      {!visible.length ? (
        <div className="studio-empty">
          <FileAudio size={38} aria-hidden="true" />
          <h3>
            {narrowed
              ? t("studio.library.noMatch")
              : t("studio.library.emptyTitle")}
          </h3>
          <p>
            {!narrowed
              ? t("studio.library.emptyBody")
              : terms.length
                ? t("studio.library.tryOther")
                : t("studio.library.emptyFilter")}
          </p>
          {narrowed ? (
            <button
              type="button"
              className="studio-button secondary"
              onClick={() => {
                setQuery("");
                setFilter("all");
                setNarrow({});
              }}
            >
              {t("studio.library.showAll")}
            </button>
          ) : (
            <button
              type="button"
              className="studio-button"
              onClick={() =>
                useDesktopStore.getState().setActiveView("transcribe")
              }
            >
              {t("studio.library.createFirst")}
            </button>
          )}
        </div>
      ) : (
        <>
          <p id={keysId} className="studio-library-spoken">
            {t("studio.library.keys")}
          </p>
          <div
            ref={list}
            role="grid"
            aria-label={t("studio.library.title")}
            aria-describedby={keysId}
            aria-multiselectable="true"
            // The rest is drawn when the end comes near.
            aria-rowcount={more ? -1 : undefined}
            className="studio-library-list"
          >
            {days.length
              ? days.map((day) => (
                  <section
                    key={day.key}
                    role="rowgroup"
                    className="studio-library-day"
                  >
                    <div role="row">
                      <div role="rowheader">
                        <h2>{dayName(day, t)}</h2>
                      </div>
                    </div>
                    {day.captures.map(card)}
                  </section>
                ))
              : drawn.map(card)}
          </div>
          {more && (
            <button
              ref={end}
              type="button"
              className="studio-button secondary"
              onClick={() => setRows((count) => count + ROWS)}
            >
              {t("studio.library.showMore")}
            </button>
          )}
        </>
      )}
      <UndoDelete takesFocus={undoFocus} />
    </div>
  );
}
