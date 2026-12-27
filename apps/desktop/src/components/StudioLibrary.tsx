import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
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
  Trash2,
} from "lucide-react";
import { create } from "zustand";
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
import { unheard, useLocalModel } from "../localModel";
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
  type LibrarySort,
} from "../libraryView";
import { timeSpan } from "../lib/format";
import { localizeNativeMessage } from "../nativeMessages";
import { useNotesChanged } from "../notesChanged";
import { applyCaptureRetention } from "../privacyControls";
import {
  nativeProviderCall,
  useProviderStore,
  usesSpeechService,
} from "../providerSettings";
import { saveTextFile } from "../saveTextFile";
import { formatTimestamp, segmentsFromCapture } from "../segmentEditor";
import { useDesktopStore } from "../store/appStore";
import { languagesOf } from "../sttLanguages";
import { getSyncController } from "../sync/useSync";
import {
  exportTranscript,
  type TranscriptExportFormat,
} from "../transcriptExport";
import { Highlighted, StudioCaptureText, type Say } from "./StudioCaptureText";
import { LanguageOptions } from "./StudioLanguages";
import { languageList } from "./StudioModelHints";
import { useCapturePlayer } from "./StudioSegments";
import { useTranscriptImport } from "./StudioTranscriptImport";
import { useLanguagesInUse } from "./useSpeechModel";

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** The native side keeps as much. */
const LONGEST_NOTES = 100_000;

/** Work on the library that goes on when its page is left. */
const useLibraryWork = create<{
  /** About to be deleted, so not shown any more. */
  hidden: ReadonlySet<string>;
  /** Those of them that can still be brought back. */
  undoable: readonly string[];
  /** The recording that is transcribed again. */
  retrying: string;
  message: string;
}>(() => ({ hidden: new Set(), undoable: [], retrying: "", message: "" }));

const sayInLibrary: Say = (message) => useLibraryWork.setState({ message });

let reloadLibrary: () => Promise<void> = async () => undefined;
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
    reload: () => reloadLibrary(),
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
    reloadLibrary = refresh;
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
      // Enforce the retention setting whenever the list is refreshed.
      void show(() =>
        applyCaptureRetention(nativeProviderCall)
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
const MODEL_NAMES: Record<string, LocaleKeys | undefined> = {
  "base-q8_0": "studio.settings.whisperPresetBase",
  "small-q8_0": "studio.settings.whisperPresetSmall",
  "large-v3-turbo-q5_0": "studio.settings.whisperPresetTurbo",
  "parakeet-tdt-0.6b-v3-q4_k": "studio.settings.parakeetPreset",
};

type ModelFile = {
  id: string;
  filename: string;
  path: string;
  installed: boolean;
  languages?: readonly string[] | null;
};
/** How a recording is transcribed again. */
type RetryChoice = {
  modelPath: string | null;
  language: string;
  provider?: string;
  model?: string;
};

async function transcribeAgain(
  capture: SavedCapture,
  choice: RetryChoice,
  refresh: () => Promise<void>,
) {
  // One at a time, also when the page was left and opened again.
  if (useLibraryWork.getState().retrying) return;
  useLibraryWork.setState({ retrying: capture.id, message: "" });
  const t = getT();
  try {
    const result = await nativeProviderCall<{ text?: string } | null>(
      "retry_local_capture",
      { id: capture.id, ...choice },
    );
    useDesktopStore.getState().forgetFailed([capture.id]);
    const before = capture.transcript?.trim();
    sayInLibrary(
      t(
        !before
          ? result?.text?.trim()
            ? "studio.library.transcribed"
            : "studio.transcribe.noSpeech"
          : before === result?.text?.trim()
            ? "studio.library.transcribedSame"
            : "studio.library.transcribedAgain",
      ),
    );
  } catch (error) {
    sayInLibrary(localizeNativeMessage(messageOf(error), t));
  } finally {
    await refresh();
    useLibraryWork.setState({ retrying: "" });
  }
}

const ONLINE = "online";

/** Asks which model and language to transcribe a recording again with. */
function RetryForm({
  capture,
  busy,
  onStart,
  onClose,
}: {
  capture: SavedCapture;
  busy: boolean;
  onStart: (choice: RetryChoice) => void;
  onClose: () => void;
}) {
  const t = useT();
  const usual = useDesktopStore((state) => state.whisperConfig.modelPath);
  const sttLanguage = useDesktopStore((state) => state.sttLanguage);
  const cloud = useDesktopStore((state) => state.privacyLevel === "cloud");
  const online = useProviderStore((state) => state.preferences.stt);
  const [models, setModels] = useState<ModelFile[]>([]);
  const [model, setModel] = useState(usual || "");
  const [language, setLanguage] = useState<string>(sttLanguage);
  const first = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    first.current?.focus();
    let gone = false;
    void nativeProviderCall<ModelFile[]>("list_local_models")
      .then((found) => {
        if (!gone && Array.isArray(found))
          setModels(found.filter((one) => one.installed));
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, []);
  const mine = useLanguagesInUse();
  // The language of this recording says more than those of the user.
  const known = languagesOf(capture);
  const spoken = known.length ? known : mine;
  const inUse = useLocalModel((state) => state.model);
  const others = models.filter(
    (one) => one.path !== usual && !unheard(one, spoken).length,
  );
  const named = (one: ModelFile) => {
    const name = MODEL_NAMES[one.id];
    return name ? t(name) : one.filename;
  };
  const current = models.find(({ path }) => path === usual);
  const chosen =
    model === ONLINE
      ? undefined
      : (models.find(({ path }) => path === model) ??
        (model === (usual || "") ? inUse : undefined));
  // Some models find the language out by themselves. The field only depends on
  // the model, so that it never goes away under somebody's hands.
  const asksLanguage = !chosen?.languages;
  const missed = chosen ? unheard(chosen, spoken) : [];
  const told = asksLanguage
    ? language
    : known.length === 1 && !missed.length
      ? known[0]!
      : "auto";
  // The recording leaves the computer then: only where that is allowed.
  const mayGoOnline = usesSpeechService(cloud) && Boolean(online.model);
  return (
    <form
      className="studio-library-panel"
      onSubmit={(event) => {
        event.preventDefault();
        onStart(
          model === ONLINE && mayGoOnline
            ? {
                modelPath: null,
                language: told,
                provider: online.provider,
                model: online.model,
              }
            : {
                modelPath: model && model !== ONLINE ? model : null,
                language: told,
              },
        );
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <label>
        {t("studio.library.retryModel")}
        <select
          ref={first}
          aria-label={t("studio.library.retryModel")}
          value={model}
          onChange={(event) => setModel(event.target.value)}
        >
          <option value={usual || ""}>
            {current
              ? t("studio.library.retryUsual", { name: named(current) })
              : t("studio.library.retryUsualModel")}
          </option>
          {others.map((one) => (
            <option key={one.path} value={one.path}>
              {named(one)}
            </option>
          ))}
          {mayGoOnline && (
            <option value={ONLINE}>
              {t("studio.library.retryOnline", { name: online.model })}
            </option>
          )}
        </select>
      </label>
      {asksLanguage && (
        <label>
          {t("studio.common.language")}
          <select
            aria-label={t("studio.common.language")}
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
          >
            <option value="auto">{t("studio.settings.languageAuto")}</option>
            <LanguageOptions />
          </select>
        </label>
      )}
      <div className="studio-library-panel-buttons">
        <button className="studio-button" disabled={busy}>
          {t("studio.library.retryStart")}
        </button>
        <button type="button" className="studio-button ghost" onClick={onClose}>
          {t("studio.common.cancel")}
        </button>
      </div>
      <p className="studio-library-panel-note">
        {t(
          model === ONLINE && mayGoOnline
            ? "studio.library.retryOnlineNote"
            : "studio.library.retryNote",
        )}
        {!asksLanguage && ` ${t("studio.library.retryNoLanguage")}`}
        {missed.length > 0 &&
          ` ${t("studio.speechModels.unheard", {
            languages: languageList(missed, t),
          })}`}
      </p>
    </form>
  );
}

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

function exportOne(capture: SavedCapture, format: TranscriptExportFormat) {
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

type Panel = "" | "title" | "notes" | "retry" | "export";
type Playback = { playing: boolean; positionMs: number };

const CaptureCard = memo(function CaptureCard({
  capture,
  terms,
  dated,
  selected,
  retrying,
  playback,
  originalDate,
  onSelect,
  onPlay,
  onDelete,
  refresh,
}: {
  capture: SavedCapture;
  terms: readonly string[];
  /** Whether the day has to be said: it does not stand above the card. */
  dated: boolean;
  selected: boolean;
  /** The recording that is transcribed again, if any. */
  retrying: string;
  playback: Playback | undefined;
  /** For a conflict copy: when the note it was copied from was made. */
  originalDate: string | undefined;
  onSelect: (id: string, selected: boolean) => void;
  onPlay: (capture: SavedCapture) => void;
  onDelete: (ids: string[]) => void;
  refresh: () => Promise<void>;
}) {
  const t = useT();
  const [panel, setPanel] = useState<Panel>("");
  const made = new Date(capture.createdAtMs);
  const when = dated
    ? made.toLocaleString(t.locale)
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
  const openEditor = () => {
    const { openCapture, setActiveView } = useDesktopStore.getState();
    openCapture({ ...capture, hlc: capture.hlc ?? null });
    setActiveView("transcribe");
  };

  return (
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
          onChange={(event) => onSelect(capture.id, event.target.checked)}
        />
        <span className="studio-library-meta">
          {[
            when,
            // A text without times does not say how long it took.
            (capture.durationMs > 0 || !imported) &&
              timeSpan(capture.durationMs, t.locale),
            imported
              ? t(
                  capture.composed
                    ? "studio.library.kindComposed"
                    : "studio.library.kindImported",
                )
              : (capture.kind || capture.extra?.dictated) &&
                t(KIND_NAMES[captureKind(capture)]),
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
            setPanel("");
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
      <StudioCaptureText
        capture={capture}
        terms={terms}
        busy={retrying === capture.id}
        say={sayInLibrary}
        refresh={refresh}
      />
      {panel === "notes" ? (
        <NotesForm
          capture={capture}
          onDone={(ownNotes) => {
            setPanel("");
            if (ownNotes !== undefined && ownNotes !== (capture.ownNotes ?? ""))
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
          onClick={openEditor}
        >
          {t("studio.library.openEditor")}
        </button>
        <button type="button" className="studio-link" {...opener("title")}>
          <Pencil size={14} aria-hidden="true" />
          {t(capture.title ? "studio.library.rename" : "studio.library.nameIt")}
        </button>
        {(captureKind(capture) === "call" || capture.ownNotes) && (
          <button type="button" className="studio-link" {...opener("notes")}>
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
            disabled={Boolean(retrying)}
            {...opener("retry")}
          >
            <RefreshCw size={14} aria-hidden="true" />
            {retrying === capture.id
              ? t("studio.library.transcribing")
              : t("studio.library.transcribeAgain")}
          </button>
        )}
        <button
          type="button"
          className="studio-link muted"
          disabled={retrying === capture.id}
          onClick={() => onDelete([capture.id])}
        >
          <Trash2 size={14} aria-hidden="true" />
          {t("studio.common.delete")}
        </button>
      </div>
      {panel === "retry" && audio && (
        <RetryForm
          capture={capture}
          busy={Boolean(retrying)}
          onClose={() => setPanel("")}
          onStart={(choice) => {
            setPanel("");
            void transcribeAgain(capture, choice, refresh);
          }}
        />
      )}
      {panel === "export" && (
        <FormatButtons
          formats={FORMATS}
          onChoose={(format) => {
            exportOne(capture, format);
            setPanel("");
          }}
        />
      )}
    </article>
  );
});

/** The line that brings back what was just deleted. */
function UndoDelete() {
  const t = useT();
  const undoable = useLibraryWork((state) => state.undoable);
  const button = useRef<HTMLButtonElement>(null);
  // The button that was pressed is gone with its recording.
  useEffect(() => {
    if (undoable.length) button.current?.focus({ preventScroll: true });
  }, [undoable]);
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
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [sort, setSort] = useState<LibrarySort>("newest");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [exporting, setExporting] = useState(false);
  const [rows, setRows] = useState(ROWS);
  const message = useLibraryWork((state) => state.message);
  const retrying = useLibraryWork((state) => state.retrying);
  const sortId = useId();
  const player = useCapturePlayer();
  const importing = useTranscriptImport(captures, refresh);

  // Typing stays quick: the list follows as fast as it can be drawn.
  const searched = useDeferredValue(query);
  const terms = useMemo(() => searchTerms(searched), [searched]);
  const counts = useMemo(() => countByFilter(captures), [captures]);
  const visible = useMemo(
    () => libraryView(captures, { query: searched, filter, sort }),
    [captures, searched, filter, sort],
  );
  const drawn = useMemo(() => visible.slice(0, rows), [visible, rows]);
  const days: LibraryDay[] = useMemo(
    () => (sort === "longest" ? [] : groupByDay(drawn)),
    [drawn, sort],
  );
  // What is not shown is not touched, selected or not.
  const chosen = useMemo(
    () => visible.filter(({ id }) => selected.has(id)),
    [visible, selected],
  );
  const made = useMemo(
    () => new Map(captures.map((one) => [one.id, one.createdAtMs])),
    [captures],
  );
  const originalDate = (id: string | undefined) => {
    const at = id === undefined ? undefined : made.get(id);
    return at === undefined ? undefined : new Date(at).toLocaleString(t.locale);
  };

  // A message is about what was done on this page, not about the last visit.
  useEffect(() => () => sayInLibrary(""), []);
  useEffect(() => setRows(ROWS), [searched, filter, sort]);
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
  }, [more, rows]);

  const select = useCallback(
    (id: string, on: boolean) =>
      setSelected((before) => {
        const next = new Set(before);
        if (on) next.add(id);
        else next.delete(id);
        return next;
      }),
    [],
  );
  const playerNow = useRef(player);
  useEffect(() => {
    playerNow.current = player;
  });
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
  }, []);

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
      ),
      format === "json" ? "application/json" : "text/plain;charset=utf-8",
    );
    setExporting(false);
  };

  const card = (capture: SavedCapture) => (
    <CaptureCard
      key={capture.id}
      capture={capture}
      terms={terms}
      dated={sort === "longest"}
      selected={selected.has(capture.id)}
      retrying={retrying}
      playback={
        player.captureId === capture.id
          ? { playing: player.playing, positionMs: player.positionMs }
          : undefined
      }
      originalDate={originalDate(capture.conflictOf)}
      onSelect={select}
      onPlay={play}
      onDelete={remove}
      refresh={refresh}
    />
  );
  const narrowed = Boolean(terms.length) || filter !== "all";
  const notice = message || player.error || error;

  return (
    <div className="studio-page">
      <div className="studio-page-heading">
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
        </div>
      </div>
      {importing.card}
      <input
        className="studio-search"
        type="search"
        aria-label={t("studio.library.searchLabel")}
        placeholder={t("studio.library.searchPlaceholder")}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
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
            <label htmlFor={sortId}>{t("studio.library.sort")}</label>
            <select
              id={sortId}
              value={sort}
              onChange={(event) => setSort(event.target.value as LibrarySort)}
            >
              {LIBRARY_SORTS.map((one) => (
                <option key={one} value={one}>
                  {t(SORT_NAMES[one])}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      {notice && (
        <p className="studio-notice" role="status">
          {notice}
        </p>
      )}
      {chosen.length > 0 && (
        <div
          className="studio-library-selection"
          role="group"
          aria-label={t("studio.library.selection")}
        >
          <strong role="status">
            {t.count("studio.library.selected", chosen.length)}
          </strong>
          {chosen.length < visible.length && (
            <button
              type="button"
              className="studio-button ghost"
              onClick={() => setSelected(new Set(visible.map(({ id }) => id)))}
            >
              {t.count("studio.library.selectAll", visible.length)}
            </button>
          )}
          <button
            type="button"
            className="studio-button ghost"
            aria-expanded={exporting}
            onClick={() => setExporting(!exporting)}
          >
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
              setExporting(false);
            }}
          >
            {t("studio.library.selectNone")}
          </button>
          {exporting && (
            <FormatButtons formats={JOINT_FORMATS} onChoose={exportChosen} />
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
        <div className="studio-library-list">
          {days.length
            ? days.map((day) => (
                <section key={day.key} className="studio-library-day">
                  <h2>{dayName(day, t)}</h2>
                  {day.captures.map(card)}
                </section>
              ))
            : drawn.map(card)}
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
        </div>
      )}
      <UndoDelete />
    </div>
  );
}
