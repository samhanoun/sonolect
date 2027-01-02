import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Cpu,
  Download,
  FileAudio,
  FilePlus2,
  Mic,
  Play,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  newestText,
  subscribeMicLevel,
  useDesktopStore,
} from "../store/appStore";
import { isMacPlatform, isTauriRuntime } from "../desktopNative";
import { shortcutKeyNames } from "../shortcuts";
import {
  nativeProviderCall,
  useProviderStore,
  transcribeUsingProvider,
} from "../providerSettings";
import { PageHeading } from "./PageHeading";
import { liveTextOf } from "../liveText";
import { LiveWords } from "./LiveWords";
import {
  StudioEditReview,
  StudioOnlineEdit,
  type SuggestedEdit,
} from "./StudioOnlineEdit";
import { FirstStepsReminder } from "./StudioFirstRun";
import { StudioSummary } from "./StudioSummary";
import { studioText, textIsSaved } from "../summaryDesk";
import { StudioTranslation } from "./StudioTranslation";
import { saveTranslation } from "../saveTranslation";
import { UpdateQuestion } from "./StudioUpdates";
import { StudioModelSelector } from "./StudioModels";
import { StatusNotice } from "./StudioNotice";
import { SegmentEditor, useCapturePlayer } from "./StudioSegments";
import { LanguageOptions } from "./StudioLanguages";
import { LanguageHint } from "./StudioModelHints";
import { homeOf, sameWords, saveOpenText, useTextSave } from "../studioSave";
import { previewCanTranscribe, submitCapturedAudioCloud } from "../voiceApi";
import { prepareLocalAudio } from "../localAudio";
import { copyTranscript, transcriptClipboard } from "../richClipboard";
import { loadCaptureFormat, type SavedCapture } from "../captureStorage";
import { learnFromTranscript } from "../wordLearning";
import { compactAccelerator } from "../dictationBubble";
import type { TranscriptExportFormat } from "../transcriptExport";
import { EXPORT_FORMATS, exportOpenText } from "../openTextExport";
import { StudioFileQueue } from "./StudioFileQueue";
import { keepFromDeletion } from "./StudioLibrary";
import { useT } from "../i18n";

const countWords = (text: string) =>
  text.trim() ? text.trim().split(/\s+/).length : 0;

const SIGNAL_BARS = [
  18, 30, 44, 26, 58, 72, 40, 64, 86, 52, 70, 94, 62, 80, 48, 90, 66, 76, 42,
  60, 84, 50, 68, 36, 56, 74, 32, 46, 24, 38, 20, 28,
];

/** The hero centerpiece: a signal meter that comes alive while dictating. */
function SignalMeter({ live }: { live: boolean }) {
  const t = useT();
  const bars = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The bars follow the microphone: they rise at once and fall slowly, so
    // a pause between words does not flatten them. Without levels (no meter
    // in this webview) they keep their own movement.
    let shown = 0;
    const unsubscribe = subscribeMicLevel((level) => {
      shown = Math.max(level, shown * 0.85);
      bars.current?.style.setProperty(
        "--signal-level",
        (0.2 + 0.8 * shown).toFixed(2),
      );
    });
    const element = bars.current;
    return () => {
      unsubscribe();
      element?.style.removeProperty("--signal-level");
    };
  }, []);
  return (
    <div className={`studio-signal ${live ? "live" : ""}`} aria-hidden="true">
      <div className="studio-signal-head">
        <span className="studio-signal-dot" />
        <span>
          {live ? t("studio.signal.listening") : t("studio.signal.ready")}
        </span>
        <span className="studio-signal-meta">
          {t(
            isTauriRuntime() && loadCaptureFormat() === "hq"
              ? "studio.signal.metaHigh"
              : "studio.signal.meta",
          )}
        </span>
      </div>
      <div className="studio-signal-bars" ref={bars}>
        {SIGNAL_BARS.map((height, index) => (
          <i
            key={index}
            style={{
              height: `${height}%`,
              animationDelay: `${(index % 8) * 90}ms`,
            }}
          />
        ))}
      </div>
      <div className="studio-signal-scale">
        <span>-60</span>
        <span>-30</span>
        <span>-12</span>
        <span>0 dB</span>
      </div>
    </div>
  );
}

export function StudioOverview({
  captures,
  loaded,
}: {
  captures: SavedCapture[];
  loaded: boolean;
}) {
  const recordingState = useDesktopStore((state) => state.recordingState);
  const shortcuts = useDesktopStore((state) => state.shortcuts);
  const { setActiveView, toggleRecording } = useDesktopStore.getState();
  const t = useT();
  const words = useMemo(
    () =>
      captures.reduce(
        (count, item) =>
          count +
          (item.transcript?.trim().split(/\s+/).filter(Boolean).length ?? 0),
        0,
      ),
    [captures],
  );
  return (
    <div className="studio-page">
      <PageHeading title={t("studio.nav.home")} />
      <UpdateQuestion recordings={captures.length} />
      {loaded && <FirstStepsReminder recordings={captures.length} />}
      <div className="studio-hero">
        <div>
          <h2>
            {t("studio.overview.heroTitle1")}
            <br />
            {t("studio.overview.heroTitle2")}
          </h2>
          <p>{t("studio.overview.heroBody")}</p>
          <button
            className="studio-button lime"
            onClick={() => {
              setActiveView("transcribe");
              toggleRecording();
            }}
          >
            <Mic size={17} />
            {recordingState === "recording"
              ? t("studio.dictation.stop")
              : t("studio.dictation.start")}
            <kbd>
              {compactAccelerator(
                shortcuts.toggle,
                isMacPlatform(),
                shortcutKeyNames(t),
              )}
            </kbd>
          </button>
        </div>
        <SignalMeter live={recordingState === "recording"} />
      </div>
      <div className="studio-stat-grid">
        <div>
          <span>{t("studio.overview.statRecordings")}</span>
          <strong>{captures.length.toLocaleString(t.locale)}</strong>
          <small>{t("studio.overview.statRecordingsHint")}</small>
        </div>
        <div>
          <span>{t("studio.overview.statWords")}</span>
          <strong>{words.toLocaleString(t.locale)}</strong>
          <small>{t("studio.overview.statWordsHint")}</small>
        </div>
        <div>
          <span>{t("studio.overview.statRetry")}</span>
          <strong>{captures.filter((item) => item.error).length}</strong>
          <small>{t("studio.overview.statRetryHint")}</small>
        </div>
      </div>
      <div className="studio-grid two">
        <button
          className="studio-action-card"
          onClick={() => setActiveView("speech")}
        >
          <div className="studio-icon">
            <Play size={22} />
          </div>
          <h3>{t("studio.overview.ttsTitle")}</h3>
          <p>{t("studio.overview.ttsBody")}</p>
          <span>{t("studio.overview.ttsLink")}</span>
        </button>
        <button
          className="studio-action-card"
          onClick={() => setActiveView("models")}
        >
          <div className="studio-icon">
            <Cpu size={22} />
          </div>
          <h3>{t("studio.overview.modelsTitle")}</h3>
          <p>{t("studio.overview.modelsBody")}</p>
          <span>{t("studio.overview.modelsLink")}</span>
        </button>
      </div>
      <div className="studio-section-heading">
        <h2>{t("studio.overview.recent")}</h2>
        <button
          className="studio-link"
          onClick={() => setActiveView("library")}
        >
          {t("studio.overview.viewLibrary")}
        </button>
      </div>
      {!captures.length ? (
        <div className="studio-empty compact">
          <FileAudio size={25} />
          <p>{t("studio.overview.empty")}</p>
        </div>
      ) : (
        <div className="studio-card">
          {captures.slice(0, 3).map((item) => (
            <button
              className="studio-recent-row"
              key={item.id}
              onClick={() => setActiveView("library")}
            >
              <FileAudio size={18} />
              <span>
                {item.transcript?.slice(0, 90) || t("studio.dock.error")}
              </span>
              <small>
                {new Date(item.createdAtMs).toLocaleDateString(t.locale)}
              </small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Whether a recording is being made or finished right now. */
function isCapturing(recordingState: string) {
  return ["requesting-permission", "recording", "uploading"].includes(
    recordingState,
  );
}

export function StudioTranscribe({
  captures = [],
  onSaved,
}: {
  /** The library, with each recording as it was before it is saved. */
  captures?: readonly SavedCapture[];
  onSaved: () => Promise<void>;
}) {
  const state = useDesktopStore();
  const preferences = useProviderStore((s) => s.preferences);
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const isSaving = useTextSave((save) => save.isSaving);
  const [isWorking, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [suggested, setSuggested] = useState<SuggestedEdit>();
  const busy = isWorking || isSaving;
  const allowCloud = () => useDesktopStore.getState().privacyLevel === "cloud";
  const capturing = isCapturing(state.recordingState);
  /** The browser preview takes one short file; the app has its own list. */
  const importAudio = async (file?: File) => {
    if (!file) return;
    const settings = {
      privacyLevel: useDesktopStore.getState().privacyLevel,
      sttProvider: preferences.stt.provider,
    };
    // It has no speech engine: say so before the file is read.
    if (!previewCanTranscribe(settings)) {
      setMessage(t("studio.transcribe.previewImport"));
      if (input.current) input.current.value = "";
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      if (file.size > 25 * 1024 * 1024)
        throw new Error(t("studio.transcribe.fileTooLarge"));
      const wav = await prepareLocalAudio(file);
      const blob = new Blob([wav as Uint8Array<ArrayBuffer>], {
        type: "audio/wav",
      });
      const result = await submitCapturedAudioCloud(
        blob,
        {
          mimeType: "audio/wav",
          durationMs: (wav.length - 44) / 32,
          sizeBytes: wav.length,
        },
        {
          processingMode: state.privacyLevel,
          modelPath: state.whisperConfig.modelPath,
          language: state.sttLanguage,
          canUseCloud: allowCloud,
          ...(preferences.stt.provider !== "local"
            ? {
                cloudTranscriber: (
                  audio: Blob,
                  metadata: import("../voiceApi").VoiceCaptureMetadata,
                ) =>
                  transcribeUsingProvider(
                    audio,
                    metadata,
                    preferences.stt,
                    state.sttLanguage,
                    allowCloud,
                  ),
              }
            : {}),
        },
      );
      if (result.status !== "completed")
        throw new Error(result.message || t("studio.transcribe.notReady"));
      if (result.captureId) {
        state.openCapture({
          id: result.captureId,
          durationMs: (wav.length - 44) / 32,
          transcript: result.transcript || "",
          segments: result.segments ?? [],
        });
      } else state.setTranscript(result.transcript || "");
      setMessage(
        result.transcript
          ? t("studio.transcribe.saved")
          : t("studio.transcribe.noSpeech"),
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
      await onSaved();
      if (input.current) input.current.value = "";
    }
  };
  const [exportFormat, setExportFormat] =
    useState<TranscriptExportFormat>("txt");
  const [view, setView] = useState<"text" | "segments">("text");
  const player = useCapturePlayer();
  /** The words the last save put in the dictionary. */
  const [learned, setLearned] =
    useState<ReturnType<typeof learnFromTranscript>>();
  useEffect(() => setLearned(undefined), [state.transcriptNumber]);
  const learnedWords = (learned?.words ?? [])
    .map((form) => t("studio.dictionary.form", { form }))
    .join(", ");
  const editor = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    // What was just recorded is at the end.
    if (state.added && editor.current)
      editor.current.scrollTop = editor.current.scrollHeight;
  }, [state.added]);
  // An edited transcript goes back to the one recording it came from, and a
  // text of several becomes one of its own.
  const libraryCaptureId = isTauriRuntime() ? homeOf(state) : undefined;
  const inLibrary = captures.find(({ id }) => id === libraryCaptureId);
  const libraryTitle = inLibrary?.title;
  // A translation has an entry of its own, and so a summary of its own.
  const { translated } = state;
  const summaryId = translated ? translated.savedAs : libraryCaptureId;
  const summarised = captures.find(({ id }) => id === summaryId);
  const isHere = useRef(false);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);
  const saveToLibrary = async () => {
    useTextSave.setState({ isSaving: true });
    setLearned(undefined);
    const before = captures.find(({ id }) => id === libraryCaptureId);
    const newest = newestText();
    keepFromDeletion(summaryId);
    try {
      if (translated) {
        const saved = await saveTranslation(state, translated, before, t);
        setMessage(
          t(
            saved.conflictCopy
              ? "studio.segments.savedWithCopy"
              : "studio.translation.saved",
          ),
        );
        return;
      }
      const saved = await saveOpenText(nativeProviderCall, state);
      // Another text can be open by now: it is not the saved one.
      const from = { ...state, newest };
      state.setOpenedVersion(saved.id, saved.hlc, saved.own, from);
      textIsSaved(
        studioText(state.textNumber),
        libraryCaptureId,
        saved.id,
        state.transcript,
      );
      setMessage(
        saved.conflictCopy
          ? t("studio.segments.savedWithCopy")
          : saved.id !== libraryCaptureId
            ? t("studio.segments.savedAsText")
            : t(
                before?.refinedText &&
                  !sameWords(before.transcript, state.transcript)
                  ? "studio.segments.savedRefined"
                  : "studio.segments.saved",
              ),
      );
      if (before)
        setLearned(
          learnFromTranscript(before, {
            transcript: state.transcript,
            segments: state.transcriptSegments,
          }),
        );
    } catch (error) {
      const problem = error instanceof Error ? error.message : String(error);
      // The page can be left by now. The text is not in the library, though.
      if (isHere.current) setMessage(problem);
      else state.addToast(problem);
    } finally {
      // The text knows its place: it can be changed and saved again, however
      // long the library takes to be read.
      useTextSave.setState({ isSaving: false });
      void onSaved();
    }
  };
  return (
    <div className="studio-page">
      <PageHeading
        title={t("studio.nav.transcribe")}
        hint={t("studio.transcribe.subtitle")}
      >
        {!isTauriRuntime() && (
          <>
            <button
              className="studio-button secondary"
              onClick={() => input.current?.click()}
              disabled={busy}
            >
              <Upload size={16} />
              {t("studio.transcribe.import")}
            </button>
            <input
              ref={input}
              type="file"
              accept="audio/*"
              hidden
              onChange={(event) => void importAudio(event.target.files?.[0])}
            />
          </>
        )}
      </PageHeading>
      {isTauriRuntime() && <StudioFileQueue />}
      {/* Not in the one developer setup where the preview transcribes. */}
      {!isTauriRuntime() &&
        !previewCanTranscribe({
          privacyLevel: state.privacyLevel,
          sttProvider: preferences.stt.provider,
        }) && (
          <p className="studio-notice">
            {t("studio.transcribe.previewNotice")}
          </p>
        )}
      <div className="studio-editor-layout">
        <section className="studio-card studio-editor">
          <div className="studio-section-heading">
            <h3>{t("studio.transcribe.yourTranscript")}</h3>
            <div
              className="studio-view-toggle"
              role="group"
              aria-label={t("studio.segments.viewLabel")}
            >
              {(["text", "segments"] as const).map((value) => (
                <button
                  key={value}
                  aria-pressed={view === value}
                  className={view === value ? "active" : ""}
                  onClick={() => setView(value)}
                >
                  {value === "text"
                    ? t("studio.segments.viewText")
                    : t("studio.segments.viewSegments")}
                </button>
              ))}
            </div>
            <span className="studio-tag">
              {state.privacyLevel === "local"
                ? t("studio.mode.local")
                : t("studio.mode.cloud")}
            </span>
            <button
              className="studio-button ghost"
              title={t("studio.transcribe.newHint")}
              disabled={busy || capturing || !state.transcript}
              onClick={() => {
                state.clearActiveSession();
                setMessage("");
              }}
            >
              <FilePlus2 size={15} />
              {t("studio.transcribe.new")}
            </button>
          </div>
          {view === "text" ? (
            <textarea
              ref={editor}
              data-transcript-editor
              aria-label={t("studio.transcribe.editorLabel")}
              placeholder={t("studio.transcribe.placeholder")}
              value={state.transcript}
              onChange={(event) => state.setTranscript(event.target.value)}
            />
          ) : (
            <SegmentEditor player={player} />
          )}
          <div className="studio-editor-footer">
            <span>
              {t.count("studio.transcribe.words", countWords(state.transcript))}
            </span>
            <div>
              <button
                className="studio-link"
                disabled={!state.canUndoTranscript}
                onClick={state.undoTranscriptEdit}
              >
                {t("studio.common.undo")}
              </button>
              <button
                className="studio-link"
                disabled={!state.canRedoTranscript}
                onClick={state.redoTranscriptEdit}
              >
                {t("studio.common.redo")}
              </button>
            </div>
          </div>
          <div className="studio-editor-actions">
            <button
              className="studio-button"
              onClick={() => state.toggleRecording()}
              disabled={
                busy ||
                state.recordingState === "uploading" ||
                state.recordingState === "requesting-permission"
              }
            >
              <Mic size={17} />
              {state.recordingState === "recording"
                ? t("studio.transcribe.stopRecording")
                : t("studio.transcribe.record")}
            </button>
            <button
              className="studio-button secondary"
              disabled={!state.transcript}
              onClick={() =>
                void copyTranscript(state.transcript, state.transcriptSegments)
                  .then(() => setMessage(t("studio.transcribe.copied")))
                  .catch(() => setMessage(t("studio.transcribe.copyBlocked")))
              }
            >
              <Copy size={16} />
              {t("studio.common.copy")}
            </button>
            <select
              className="studio-export-format"
              aria-label={t("studio.transcribe.exportFormat")}
              value={exportFormat}
              onChange={(event) =>
                setExportFormat(event.target.value as TranscriptExportFormat)
              }
            >
              {EXPORT_FORMATS.map((format) => (
                <option key={format.id} value={format.id}>
                  {t(format.label)}
                </option>
              ))}
            </select>
            <button
              className="studio-icon-button"
              aria-label={t("studio.transcribe.export")}
              title={t("studio.transcribe.export")}
              disabled={!state.transcript}
              onClick={() => exportOpenText(exportFormat, captures)}
            >
              <Download size={17} />
            </button>
            {isTauriRuntime() && (
              <button
                className="studio-button secondary"
                disabled={busy || !state.transcript.trim()}
                onClick={() => void saveToLibrary()}
              >
                <Check size={16} />
                {t(
                  state.translated
                    ? "studio.translation.save"
                    : "studio.segments.saveToLibrary",
                )}
              </button>
            )}
          </div>
          {liveTextOf(state) &&
            (state.recordingState === "recording" ||
              state.recordingState === "uploading") && (
              <div className="studio-live-text">
                <span>{t("studio.transcribe.liveLabel")}</span>
                <p>
                  <LiveWords
                    text={liveTextOf(state)}
                    provisional={state.liveOpen.length}
                  />
                </p>
              </div>
            )}
          {(message || player.error || state.voiceError) && (
            <StatusNotice
              text={
                message || player.error || t.message(state.voiceError ?? "")
              }
            />
          )}
          {learned && (
            <p role="status" className="studio-notice studio-undoable">
              {learned.remember
                ? t("studio.segments.remember", { words: learnedWords })
                : t.count("studio.segments.learned", learned.words.length, {
                    words: learnedWords,
                  })}
              <button
                type="button"
                className="studio-button secondary"
                onClick={() => {
                  if (learned.remember) return setLearned(learned.remember());
                  learned.undo();
                  setLearned(undefined);
                }}
              >
                {t(learned.remember ? "bubble.remember" : "studio.common.undo")}
              </button>
            </p>
          )}
        </section>
        <aside className="studio-editor-tools">
          <StudioSummary
            key={state.transcriptNumber}
            title={libraryTitle}
            // With the names, it can say who does what.
            transcript={
              transcriptClipboard(state.transcript, state.transcriptSegments)
                .text
            }
            said={state.transcript}
            text={studioText(state.textNumber)}
            id={summaryId}
            capture={summarised}
            onPlay={
              inLibrary && inLibrary.hasAudio !== false
                ? (atMs) => void player.play(inLibrary.id, atMs)
                : undefined
            }
            onInsert={(summary) => {
              const { transcript, setTranscript } = useDesktopStore.getState();
              const text = `${summary}\n\n${transcript}`;
              setTranscript(text);
              return text;
            }}
          />
          <StudioTranslation />
          <section className="studio-card">
            <h3>{t("studio.transcribe.recognition")}</h3>
            <StudioModelSelector task="stt" inlineStatus />
            <label>
              {t("studio.common.language")}
              <select
                value={state.sttLanguage}
                onChange={(event) => state.setSttLanguage(event.target.value)}
              >
                <option value="auto">
                  {t("studio.settings.languageAuto")}
                </option>
                <LanguageOptions />
              </select>
            </label>
            <LanguageHint
              languages={
                state.sttLanguage === "auto" ? [] : [state.sttLanguage]
              }
            />
          </section>
          <section className="studio-card">
            <h3>
              <Sparkles size={16} /> {t("studio.transcribe.polishTitle")}
            </h3>
            <p className="studio-muted">{t("studio.transcribe.polishBody")}</p>
            <button
              className="studio-button secondary full"
              disabled={!state.transcript}
              onClick={state.applyPolishedPreview}
            >
              {t("studio.transcribe.cleanLocal")}
            </button>
            <StudioOnlineEdit busy={busy} onSuggested={setSuggested} />
          </section>
        </aside>
      </div>
      {suggested && (
        <StudioEditReview
          edit={suggested}
          onDone={() => setSuggested(undefined)}
        />
      )}
    </div>
  );
}
