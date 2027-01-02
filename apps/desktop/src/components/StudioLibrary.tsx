import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import {
  AudioLines,
  Download,
  FileAudio,
  FileDown,
  ListChecks,
  Mic,
  NotebookPen,
  Pause,
  Pencil,
  Phone,
  Play,
  RefreshCw,
  Star,
  Tag,
  Trash2,
  VolumeX,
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
  textInList,
  type JointFormat,
  type LibraryDay,
  type LibraryFilter,
  type LibraryNarrow,
  type LibrarySort,
  excerpt,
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
import { libraryIsListed } from "../summaryDesk";
import {
  sameTag,
  tagCounts,
  tagsOf,
  withNewName,
  type TagCount,
} from "../tags";
import { getSyncController } from "../sync/useSync";
import {
  exportTranscript,
  type TranscriptExportFormat,
} from "../transcriptExport";
import { readUsage } from "../usage";
import { Highlighted } from "./Highlighted";
import { PageHeading } from "./PageHeading";
import { StudioCaptureText } from "./StudioCaptureText";
import {
  FilterChips,
  FiltersButton,
  FiltersPanel,
} from "./StudioLibraryFilters";
import { languageList } from "./StudioModelHints";
import {
  CompareTexts,
  RetryForm,
  RetryInShort,
  RetryRow,
  RetryState,
} from "./StudioRetry";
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

/** A recording that is saved again is not deleted, if it was about to be. */
export const keepFromDeletion = (id: string | undefined) => {
  if (id) deletes?.keep(id);
};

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
  useEffect(() => {
    if (loaded) libraryIsListed(listed, hidden);
  }, [loaded, listed, hidden]);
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
export const KIND_NAMES = {
  dictation: "studio.library.kindDictation",
  recording: "studio.library.kindRecording",
  call: "studio.library.kindCall",
  file: "studio.library.kindFile",
} as const satisfies Record<string, LocaleKeys>;
export const KIND_ICONS = {
  dictation: Mic,
  recording: AudioLines,
  call: Phone,
  file: FileAudio,
} as const;
const FORMAT_NAMES: Record<TranscriptExportFormat, LocaleKeys> = {
  txt: "studio.export.txt",
  md: "studio.export.md",
  srt: "studio.export.srt",
  vtt: "studio.export.vtt",
  json: "studio.export.json",
};
const FORMATS = Object.keys(FORMAT_NAMES) as TranscriptExportFormat[];

/**
 * What is typed on a card and not saved yet. A search, a filter or another
 * page can take the card away meanwhile: it comes back with its text.
 */
const unsaved = new Map<string, { panel: "title" | "notes"; text: string }>();

/** The text of such a field, which is remembered until `forget`. */
function useUnsaved(id: string, panel: "title" | "notes", saved = "") {
  const [text, setText] = useState(() => {
    const typed = unsaved.get(id);
    return typed?.panel === panel ? typed.text : saved;
  });
  return {
    text,
    type: (text: string) => {
      setText(text);
      unsaved.set(id, { panel, text });
    },
    forget: () => void unsaved.delete(id),
  };
}

function TitleForm({
  capture,
  focus,
  onDone,
}: {
  capture: SavedCapture;
  /** Whether the user has just opened it. */
  focus: boolean;
  /** Without a title when it stays as it is. */
  onDone: (title?: string) => void;
}) {
  const t = useT();
  const {
    text: title,
    type,
    forget,
  } = useUnsaved(capture.id, "title", capture.title);
  const done = (title?: string) => {
    forget();
    onDone(title);
  };
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focus) input.current?.select();
  }, [focus]);
  return (
    <form
      className="studio-library-panel"
      onSubmit={(event) => {
        event.preventDefault();
        done(title.trim());
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") done();
      }}
    >
      <label>
        {t("studio.library.titleLabel")}
        <input
          ref={input}
          value={title}
          maxLength={200}
          onChange={(event) => type(event.target.value)}
        />
      </label>
      <div className="studio-library-panel-buttons">
        <button className="studio-button">
          {t("studio.library.titleSave")}
        </button>
        <button
          type="button"
          className="studio-button ghost"
          onClick={() => done()}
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
  focus,
  onDone,
}: {
  capture: SavedCapture;
  /** Whether the user has just opened it. */
  focus: boolean;
  /** Without notes when they stay as they are. */
  onDone: (ownNotes?: string) => void;
}) {
  const t = useT();
  const {
    text: notes,
    type,
    forget,
  } = useUnsaved(capture.id, "notes", capture.ownNotes);
  const done = (ownNotes?: string) => {
    forget();
    onDone(ownNotes);
  };
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focus) field.current?.focus();
  }, [focus]);
  return (
    <form
      className="studio-library-panel"
      onSubmit={(event) => {
        event.preventDefault();
        done(notes.trim());
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") done();
      }}
    >
      <label className="studio-library-own-notes-field">
        {t("studio.call.notes")}
        <textarea
          ref={field}
          rows={6}
          value={notes}
          maxLength={LONGEST_NOTES}
          onChange={(event) => type(event.target.value)}
        />
      </label>
      <div className="studio-library-panel-buttons">
        <button className="studio-button">
          {t("studio.library.saveNotes")}
        </button>
        <button
          type="button"
          className="studio-button ghost"
          onClick={() => done()}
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
/** So much of it stands in two lines of the list, with what was searched for. */
const TWO_LINES = 110;

/** Opens a recording in the studio, where its text is changed. */
function openInStudio(capture: SavedCapture) {
  const { openCapture, setActiveView } = useDesktopStore.getState();
  openCapture({ ...capture, hlc: capture.hlc ?? null });
  setActiveView("transcribe");
}

/** A small picture in the list, which says what it means. */
function Mark({
  says,
  className,
  children,
}: {
  says: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span role="img" aria-label={says} title={says} className={className}>
      {children}
    </span>
  );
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
  onReach,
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
  /** The recording itself has the focus, by a click in it as well. */
  onReach: (id: string) => void;
  /** A key while the recording itself has the focus, not something in it. */
  onKey: (capture: SavedCapture, event: KeyboardEvent<HTMLElement>) => void;
  /** Shows only what has this tag. */
  onTag: (tag: string) => void;
  onPlay: (capture: SavedCapture) => void;
  onDelete: (ids: string[]) => void;
  refresh: () => Promise<void>;
}) {
  const t = useT();
  const [panel, setPanel] = useState<Panel>(
    () => unsaved.get(capture.id)?.panel ?? "",
  );
  /** Whether it was opened here: only then its field takes the focus. */
  const [opened, setOpened] = useState(false);
  // What was opened once stays, out of sight: with what is typed, chosen or
  // unfolded in it, and without taking the focus when its turn comes again.
  const [seen, setSeen] = useState(active);
  if (active && !seen) setSeen(true);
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
  const noAudio =
    !audio &&
    !imported &&
    t(cameThroughSync(capture) ? "studio.library.noAudio" : "native.audioGone");
  const hasSummary =
    capture.extra?.summary !== undefined && savedSummary(capture) !== undefined;
  const text = shownText(capture);
  const listed = textInList(capture, terms);
  const failure = capture.error && localizeNativeMessage(capture.error, t);
  const opener = (kind: Panel) => ({
    "aria-expanded": panel === kind,
    onClick: () => {
      setOpened(true);
      if (panel === kind) unsaved.delete(capture.id);
      setPanel(panel === kind ? "" : kind);
    },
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
  const KindIcon = KIND_ICONS[captureKind(capture)];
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
      aria-current={active ? "true" : undefined}
      // What it is, when it was, and how it begins. The rest is inside.
      aria-label={[
        kind,
        made.toLocaleString(t.locale),
        capture.title || text.slice(0, SPOKEN),
      ]
        .filter(Boolean)
        .join(", ")}
      onFocus={({ target, currentTarget }) => {
        // Not its checkbox: Shift selects from the one that is open.
        if (target === currentTarget || target.closest(".studio-library-open"))
          onReach(capture.id);
      }}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget) onKey(capture, event);
      }}
    >
      <div
        role="gridcell"
        className={`studio-library-item ${selected ? "selected" : ""}`}
      >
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
        <div className="studio-library-item-top">
          {/* The row says it, and the words beside it are the app then. */}
          <span aria-hidden="true" title={(capture.app && kind) || undefined}>
            <KindIcon size={14} />
          </span>
          <span className="studio-library-item-from">
            {capture.app ? (
              <Highlighted text={capture.app} terms={terms} />
            ) : (
              kind || t(KIND_NAMES.recording)
            )}
            {capture.durationMs > 0 &&
              ` · ${timeSpan(capture.durationMs, t.locale)}`}
          </span>
          {hasSummary && (
            <Mark says={t("studio.library.hasSummary")}>
              <ListChecks size={14} />
            </Mark>
          )}
          {capture.ownNotes && (
            <Mark says={t("studio.call.notes")}>
              <NotebookPen size={13} />
            </Mark>
          )}
          {noAudio && (
            <Mark says={noAudio}>
              <VolumeX size={14} />
            </Mark>
          )}
          {capture.pinned && (
            <Mark says={t("studio.library.favourite")} className="pinned">
              <Star size={13} />
            </Mark>
          )}
          {/* It goes on while another one is read. */}
          {!active && playback && (
            <button
              type="button"
              className="studio-library-item-button"
              title={t(
                playback.playing
                  ? "studio.library.pause"
                  : "studio.library.listen",
              )}
              aria-label={t(
                playback.playing
                  ? "studio.library.pause"
                  : "studio.library.listen",
              )}
              onClick={() => onPlay(capture)}
            >
              {playback.playing ? (
                <Pause size={13} aria-hidden="true" />
              ) : (
                <Play size={13} aria-hidden="true" />
              )}
              <span className="studio-playhead">
                {formatTimestamp(playback.positionMs)}
              </span>
            </button>
          )}
          <time dateTime={made.toISOString()}>{when}</time>
        </div>
        {capture.title && (
          <strong dir="auto">
            <Highlighted text={capture.title} terms={terms} />
          </strong>
        )}
        <p dir="auto">
          {listed ? (
            <Highlighted
              text={
                excerpt(listed, terms, terms.length ? TWO_LINES : undefined)
                  .text
              }
              terms={terms}
            />
          ) : failure ? (
            <Highlighted text={failure} terms={terms} />
          ) : (
            t("studio.library.noTranscript")
          )}
        </p>
        {own.length > 0 && (
          <span className="studio-library-item-tags">
            {own.map((tag) => (
              <span key={tag} dir="auto">
                #<Highlighted text={tag} terms={terms} />
              </span>
            ))}
          </span>
        )}
        <RetryInShort id={capture.id} stops={!active} />
        {failure && !busy && (
          <span className="studio-library-item-state failed" title={failure}>
            {t("studio.library.retryNeeded")}
          </span>
        )}
        {capture.conflictOf && (
          <span className="studio-library-item-state failed">
            {t("studio.library.conflictCopy")}
          </span>
        )}
      </div>
      {(active || seen) && (
        <div role="gridcell" className="studio-library-open" hidden={!active}>
          <article
            className="studio-card studio-library-card"
            aria-label={capture.title || made.toLocaleString(t.locale)}
          >
            <div className="studio-library-head">
              <span className="studio-library-meta">
                {[
                  made.toLocaleString(t.locale, {
                    dateStyle: "long",
                    timeStyle: "short",
                  }),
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
                {hasSummary && ` · ${t("studio.library.hasSummary")}`}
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
                focus={opened}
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
                focus={opened}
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
                onAdd={(add) => void tagRecordings([capture], { add }, refresh)}
                onRemove={(remove) =>
                  void tagRecordings([capture], { remove }, refresh)
                }
                onClose={close}
              />
            ) : (
              <TagPills tags={own} onChoose={onTag} />
            )}
            {failure && <p className="studio-muted">{failure}</p>}
            {originalDate && (
              <p className="studio-muted">
                {t("studio.library.conflictOf", { date: originalDate })}
              </p>
            )}
            {noAudio && <p className="studio-muted">{noAudio}</p>}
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
              <button
                type="button"
                className="studio-link"
                {...opener("title")}
              >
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
                // The next one has its button in the same place: a double
                // click is not meant for that one.
                onClick={({ detail }) => {
                  if (detail < 2) onDelete([capture.id]);
                }}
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
      )}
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
  const seen = useRef(undoable);
  // The button that was pressed is gone with its recording. Nothing was
  // pressed when the page opens while a deletion can still be undone.
  useEffect(() => {
    if (undoable === seen.current) return;
    seen.current = undoable;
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
/** So many more are drawn at once, down to the one that is open. */
const FURTHER = 200;

export function dayName(day: LibraryDay, t: ReturnType<typeof useT>) {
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
  const waiting = useRetries((state) => state.waiting);
  const running = useRetries((state) => state.running?.id);
  const retrying = running !== undefined;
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
  // What is open stays open, also the first one when a newer one comes before
  // it: until the user goes to another one. Where it is not in the list, the
  // first one stands in for it. Thousands are not drawn for it: far down in a
  // new order, it makes room for the first one.
  const [activeId, setActive] = useState<string>();
  const place = visible.findIndex(({ id }) => id === activeId);
  const far = place >= rows + FURTHER;
  const active = place < 0 || far ? visible[0]?.id : activeId;
  if ((activeId === undefined || far) && active) setActive(active);
  if (place >= rows && !far) setRows(place + 1);
  const drawn = useMemo(() => visible.slice(0, rows), [visible, rows]);
  /** Whether the order is that of the days, which then stand above them. */
  const byDay = sort === "newest" || sort === "oldest";
  /** The days above the recordings they begin with. */
  const days: ReadonlyMap<string, LibraryDay> = useMemo(
    () =>
      new Map(
        byDay
          ? groupByDay(drawn).map((day) => [day.captures[0]!.id, day] as const)
          : [],
      ),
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
  /** Whether it is being transcribed again, or will be. */
  const isInWork = (id: string) => id === running || waiting.includes(id);
  const made = useMemo(
    () => new Map(captures.map((one) => [one.id, one.createdAtMs])),
    [captures],
  );
  const originalDate = (id: string | undefined) => {
    const at = id === undefined ? undefined : made.get(id);
    return at === undefined ? undefined : new Date(at).toLocaleString(t.locale);
  };

  /** The one that was gone to or ticked last: Shift begins there. */
  const last = useRef<string>(undefined);
  /** Where a row of selected recordings began, and what was selected then. */
  const began = useRef<{ id: string; before: ReadonlySet<string> }>(undefined);
  // Another list begins at its top.
  useEffect(() => {
    setRows(ROWS);
    began.current = undefined;
  }, [searched, filter, sort, narrow]);

  // Another page or the palette asks for a part of this one.
  const asked = useLibraryAsked((state) => state.part);
  useEffect(() => {
    if (!asked) return;
    setPart(asked);
    useLibraryAsked.setState({ part: null });
  }, [asked]);
  const askedFilter = useLibraryAsked((state) => state.filter);
  useEffect(() => {
    if (!askedFilter) return;
    setPart(null);
    setFilter(askedFilter);
    useLibraryAsked.setState({ filter: null });
  }, [askedFilter]);
  // One recording: everything is shown down to it, and it gets the focus.
  const askedCapture = useLibraryAsked((state) => state.capture);
  useEffect(() => {
    if (!askedCapture) return;
    const place = visible.findIndex(({ id }) => id === askedCapture);
    if (place >= rows) return setRows(place + 1);
    useLibraryAsked.setState({ capture: null });
    if (place < 0) return;
    setActive(askedCapture);
    const row = document.querySelector<HTMLElement>(
      `[data-row="${CSS.escape(askedCapture)}"]`,
    );
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "center" });
  }, [askedCapture, visible, rows]);
  // A message is about what was done on this page, not about the last visit.
  useEffect(
    () => () => {
      sayInLibrary("");
      compareTexts("");
    },
    [],
  );
  // What was deleted is in the trash when somebody looks there: it can be
  // brought back from it, and "Empty the trash" means it too.
  useEffect(() => {
    if (part === "trash") void pendingDeletes().flush();
  }, [part]);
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
  const page = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const filtersButton = useRef<HTMLButtonElement>(null);
  const rowOf = (id: string | undefined) =>
    [...(list.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [])].find(
      (one) => one.dataset.row === id,
    );
  /** Counts up when a recording is gone to, which is then brought into view. */
  const [reached, setReached] = useState(0);
  const reach = (id: string | undefined) => {
    setActive(id);
    last.current = id;
    setReached((count) => count + 1);
  };
  // Only now the one before is closed and this one open, which moves both when
  // they open under their lines.
  useLayoutEffect(() => {
    if (!reached) return;
    const row = rowOf(active);
    row?.scrollIntoView({ block: "nearest" });
    // It can be higher than the window: then its line counts.
    row?.firstElementChild?.scrollIntoView({ block: "nearest" });
  }, [reached]);
  const goTo = (id: string | undefined) => {
    reach(id);
    rowOf(id)?.focus({ preventScroll: true });
  };
  /** Back to the list: the button that was pressed is gone. */
  const toList = () =>
    (rowOf(active) ?? search.current)?.focus({ preventScroll: true });

  /** Whether something in the bar of the selection has the focus. */
  const inBar = useRef(false);
  const anyChosen = chosen.length > 0;
  useEffect(() => {
    if (anyChosen) return;
    began.current = undefined;
    setTool("");
    // The bar is gone, and nothing else has taken the focus.
    if (inBar.current && document.activeElement === document.body) toList();
    inBar.current = false;
  }, [anyChosen]);
  // A form that cannot be used now does not come back by itself later.
  useEffect(() => {
    if (retrying || !heard.length)
      setTool((tool) => (tool === "retry" ? "" : tool));
  }, [retrying, heard.length]);
  // The bar covers what is under it: a row that is gone to stops below it,
  // however many lines the bar has, and whatever is open in it.
  useEffect(() => {
    const [root, made] = [page.current, bar.current];
    if (!root || !made) return;
    const observer = new ResizeObserver(() => {
      root.style.setProperty("--selection-height", `${made.offsetHeight}px`);
      const { activeElement } = document;
      if (activeElement instanceof HTMLElement && activeElement.dataset.row)
        activeElement.scrollIntoView({ block: "nearest" });
    });
    observer.observe(made);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--selection-height");
    };
  }, [anyChosen, part]);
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
  const remove = useCallback((gone: string[]) => {
    const { captureId, playing, pause } = playerNow.current;
    if (playing && captureId && gone.includes(captureId)) pause();
    const { ids, active, reach } = now.current;
    // The next one takes its place, not the first of the list.
    if (active && gone.includes(active))
      reach(afterDeleting(ids(), active, gone));
    sayInLibrary("");
    pendingDeletes().remove(gone);
    useDesktopStore.getState().forgetFailed(gone);
    began.current = undefined;
    setSelected(new Set());
  }, []);
  const selectAll = () => {
    began.current = undefined;
    setSelected(new Set(visible.map(({ id }) => id)));
  };

  const ids = () => drawn.map(({ id }) => id);
  /** Where Shift begins: a search can have taken the last one out of the list. */
  const anchor = () =>
    last.current && ids().includes(last.current) ? last.current : active;
  /** Selects all from where it began to this one: at `start`, when it does so now. */
  const extendTo = (id: string, start = anchor() ?? id) => {
    began.current ??= { id: start, before: selected };
    const { id: from, before } = began.current;
    setSelected(new Set([...before, ...between(ids(), from, id)]));
  };
  const select = (id: string, on: boolean, range: boolean) => {
    if (range && on) extendTo(id);
    last.current = id;
    if (range && on) return;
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
        if (action.extend) extendTo(to, capture.id);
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
        if (gone.some(isInWork)) return;
        const next = afterDeleting(ids(), capture.id, gone);
        undoFocus.current = next === undefined;
        remove(gone);
        return goTo(next);
      }
      case "select":
        return select(capture.id, !selected.has(capture.id), false);
      case "selectAll":
        return selectAll();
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
  const latest = { select, onKey, showTag, ids, active, reach };
  const now = useRef(latest);
  const [onReach] = useState(() => (id: string) => {
    if (id !== now.current.active) now.current.reach(id);
  });
  useEffect(() => {
    playerNow.current = player;
    now.current = latest;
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

  /** Back to the button that opened it. */
  const closeTool = () => {
    bar.current?.querySelector<HTMLElement>(`[data-tool="${tool}"]`)?.focus();
    setTool("");
  };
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
    closeTool();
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
      onReach={onReach}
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
    "data-tool": which,
    "aria-expanded": tool === which,
    onClick: () => setTool(tool === which ? "" : which),
  });

  if (part === "trash")
    return (
      <div className="studio-page">
        <StudioTrash refresh={refresh} onClose={() => setPart(null)} />
      </div>
    );
  return (
    <div ref={page} className="studio-page studio-library">
      <div className="studio-library-side">
        <PageHeading
          title={
            <div className="studio-library-name">
              <h1>{t("studio.nav.library")}</h1>
              <button
                type="button"
                className="studio-button ghost"
                aria-label={t("studio.common.refresh")}
                title={t("studio.common.refresh")}
                onClick={() => void refresh()}
              >
                <RefreshCw size={16} aria-hidden="true" />
              </button>
            </div>
          }
        >
          <div className="studio-form-buttons">
            {importing.button}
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
        </PageHeading>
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
            // From a search to what answers best.
            goTo(terms.length ? drawn[0]?.id : active);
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
                title={t("studio.library.sort")}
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
                const left = withNewName(tags, tag, to);
                return { ...rest, ...(left.length ? { tags: left } : {}) };
              })
            }
            onClose={() => {
              setPart(null);
              filtersButton.current?.focus();
            }}
          />
        )}
        <FilterChips
          narrow={narrow}
          onChange={setNarrow}
          button={filtersButton}
        />
        <RetryRow onStop={toList} />
        {notice && !anyChosen && (
          <p className="studio-notice" role="status">
            {notice}
          </p>
        )}
        {/* Always there: only then a change in it is read out. */}
        <p className="studio-library-spoken" role="status">
          {chosen.length > 0 &&
            t.count("studio.library.selected", chosen.length)}
        </p>
        {anyChosen && (
          <div
            ref={bar}
            className="studio-library-selection"
            role="group"
            aria-label={t("studio.library.selection")}
            onFocus={() => {
              inBar.current = true;
            }}
            onBlur={() => {
              inBar.current = false;
            }}
          >
            <strong>{t.count("studio.library.selected", chosen.length)}</strong>
            {chosen.length < visible.length && (
              <button
                type="button"
                className="studio-button ghost"
                onClick={selectAll}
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
              disabled={chosen.some(({ id }) => isInWork(id))}
              onClick={() => remove(chosen.map(({ id }) => id))}
            >
              <Trash2 size={15} aria-hidden="true" />
              {t("studio.library.deleteSelected")}
            </button>
            <button
              type="button"
              className="studio-button ghost"
              onClick={() => {
                began.current = undefined;
                setSelected(new Set());
              }}
            >
              {t("studio.library.selectNone")}
            </button>
            {/* The top of the page can be far away from what was done here. */}
            {notice && <p role="status">{notice}</p>}
            {tool === "export" && (
              <FormatButtons formats={JOINT_FORMATS} onChoose={exportChosen} />
            )}
            {tool === "tags" && (
              <TagField
                have={commonTags(chosen)}
                all={allTags}
                onAdd={(add) => void tagRecordings(chosen, { add }, refresh)}
                onRemove={(remove) =>
                  void tagRecordings(chosen, { remove }, refresh)
                }
                onClose={closeTool}
              />
            )}
            {tool === "retry" && !retrying && heard.length > 0 && (
              <RetryForm
                captures={heard}
                onClose={closeTool}
                onStart={(choice) => {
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
              {/* In one row, with the days between them: a card stays the same
                one when the order changes, with what is typed in it. */}
              {drawn.flatMap((capture) => {
                const day = days.get(capture.id);
                return [
                  ...(day
                    ? [
                        <div
                          key={`day ${day.key}`}
                          role="row"
                          className="studio-library-day"
                        >
                          <div role="rowheader">
                            <h2>{dayName(day, t)}</h2>
                          </div>
                        </div>,
                      ]
                    : []),
                  card(capture),
                ];
              })}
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
    </div>
  );
}
