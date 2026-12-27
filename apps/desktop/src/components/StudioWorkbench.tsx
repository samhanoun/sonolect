import { StudioDamaged } from "./StudioDamaged";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  Check,
  Copy,
  Cpu,
  Download,
  FileAudio,
  FilePlus2,
  Mic,
  Play,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  WandSparkles,
} from "lucide-react";
import { subscribeMicLevel, useDesktopStore } from "../store/appStore";
import { isMacPlatform, isTauriRuntime } from "../desktopNative";
import { shortcutKeyNames } from "../shortcuts";
import {
  nativeProviderCall,
  setProviderMode,
  useProviderStore,
  rewriteUsingProvider,
  transcribeUsingProvider,
} from "../providerSettings";
import { KeepAndFree, MyLanguages, StartAndEnd } from "./StudioCaptureSettings";
import { liveTextOf } from "../liveText";
import { LiveWords } from "./LiveWords";
import { StudioBubbleText } from "./StudioBubbleText";
import { MicrophoneSettings } from "./StudioMicrophone";
import { StudioSync } from "./StudioSync";
import { StudioAiTools } from "./StudioAiTools";
import { StudioAssistant } from "./StudioAssistant";
import { StudioOwnProgram } from "./StudioOwnProgram";
import { StudioDictationSettings } from "./StudioDictationSettings";
import { StudioPasteSettings } from "./StudioPasteSettings";
import { StudioSoundSettings } from "./StudioSoundSettings";
import { StudioAppearance } from "./StudioAppearance";
import { StudioBubblePlace } from "./StudioBubblePlace";
import { StudioDiagnostics } from "./StudioDiagnostics";
import { FirstStepsCard } from "./StudioFirstRun";
import { StudioStartupSettings } from "./StudioStartupSettings";
import { StudioShortcuts } from "./StudioShortcuts";
import { StudioWritingRules } from "./StudioWritingRules";
import { StudioCallSettings } from "./StudioCallSettings";
import { StudioCleanup } from "./StudioCleanup";
import { StudioSettingsGroups } from "./StudioSettingsGroups";
import { StudioSetup } from "./StudioSetup";
import { StudioSummary } from "./StudioSummary";
import { StudioUpdates, UpdateQuestion } from "./StudioUpdates";
import { StudioModelSelector } from "./StudioModels";
import { StatusNotice } from "./StudioNotice";
import { SegmentEditor, useCapturePlayer } from "./StudioSegments";
import { StudioLocalModel } from "./StudioLocalModel";
import { LanguageHint } from "./StudioModelHints";
import { homeOf, sameWords, saveOpenText } from "../studioSave";
import { previewCanTranscribe, submitCapturedAudioCloud } from "../voiceApi";
import { prepareLocalAudio } from "../localAudio";
import { copyTranscript, transcriptClipboard } from "../richClipboard";
import {
  CAPTURE_FORMATS,
  compressCaptures,
  formatSize,
  loadCaptureFormat,
  saveCaptureFormat,
  type CaptureFormat,
  type SavedCapture,
} from "../captureStorage";
import { STT_LANGUAGES } from "../sttLanguages";
import { learnFromTranscript } from "../wordLearning";
import { loadBubbleVisibility, saveBubbleVisibility } from "../bubbleBridge";
import {
  compactAccelerator,
  displayAccelerator,
  type BubbleVisibility,
} from "../dictationBubble";
import {
  exportTranscript,
  type TranscriptExportFormat,
} from "../transcriptExport";
import { saveTextFile } from "../saveTextFile";
import { stopSaving } from "../persistence";
import {
  RETENTION_DAY_CHOICES,
  applyCaptureRetention,
  countExpiredCaptures,
  deleteAllLocalData,
  loadCaptureRetentionDays,
  retentionLabel,
  saveCaptureRetentionDays,
  type RetentionDays,
} from "../privacyControls";
import { clearFiles } from "../fileQueue";
import { StudioFileQueue } from "./StudioFileQueue";
import { listSavedCaptures } from "./StudioLibrary";
import { getSyncController, useSyncView } from "../sync/useSync";
import { syncActionErrorText } from "../sync/syncMessages";
import {
  LAUNCH_LOCALES,
  LOCALE_NAMES,
  languageName,
  useT,
  type LaunchLocale,
  type LocaleKeys,
  type SupportedLocale,
} from "../i18n";

const EXPORT_FORMATS: { id: TranscriptExportFormat; label: LocaleKeys }[] = [
  { id: "txt", label: "studio.export.txt" },
  { id: "md", label: "studio.export.md" },
  { id: "srt", label: "studio.export.srt" },
  { id: "vtt", label: "studio.export.vtt" },
  { id: "json", label: "studio.export.json" },
];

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

export function StudioOverview({ captures }: { captures: SavedCapture[] }) {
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
      <div className="studio-page-heading">
        <div>
          <p className="studio-eyebrow">{t("studio.overview.eyebrow")}</p>
          <h1>{t("studio.overview.title")}</h1>
          <p>{t("studio.overview.subtitle")}</p>
        </div>
        <span className="studio-chip">{t("studio.overview.chip")}</span>
      </div>
      <UpdateQuestion recordings={captures.length} />
      <div className="studio-hero">
        <div>
          <span className="studio-eyebrow">
            {t("studio.overview.heroEyebrow")}
          </span>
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
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [proposed, setProposed] = useState(""),
    // Until it is edited, the instruction follows the interface language.
    [customInstruction, setInstruction] = useState<string | null>(null);
  const instruction =
    customInstruction ?? t("studio.transcribe.defaultInstruction");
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
  const refine = async () => {
    setBusy(true);
    setMessage("");
    try {
      setProposed(
        await rewriteUsingProvider(
          state.transcript,
          instruction,
          preferences.text,
          allowCloud,
        ),
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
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
  const editor = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    // What was just recorded is at the end.
    if (state.added && editor.current)
      editor.current.scrollTop = editor.current.scrollHeight;
  }, [state.added]);
  // An edited transcript goes back to the one recording it came from, and a
  // text of several becomes one of its own.
  const libraryCaptureId = isTauriRuntime() ? homeOf(state) : undefined;
  const libraryTitle = captures.find(
    ({ id }) => id === libraryCaptureId,
  )?.title;
  const saveToLibrary = async () => {
    setBusy(true);
    setLearned(undefined);
    const before = captures.find(({ id }) => id === libraryCaptureId);
    try {
      const saved = await saveOpenText(nativeProviderCall, state);
      state.setOpenedVersion(saved.id, saved.hlc, saved.own);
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
      await onSaved();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  const download = () => {
    const file = exportTranscript({
      format: exportFormat,
      transcript: state.transcript,
      segments: state.transcriptSegments,
      title: libraryTitle || t("studio.transcribe.exportTitle"),
    });
    saveTextFile(`sonolect-${file.filename}`, file.content, file.mimeType);
  };
  return (
    <div className="studio-page">
      <div className="studio-page-heading">
        <div>
          <p className="studio-eyebrow">{t("studio.transcribe.eyebrow")}</p>
          <h1>{t("studio.transcribe.title")}</h1>
          <p>{t("studio.transcribe.subtitle")}</p>
        </div>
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
      </div>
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
              onClick={download}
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
                {t("studio.segments.saveToLibrary")}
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
              {t.count("studio.segments.learned", learned.words.length, {
                words: learned.words
                  .map((form) => t("studio.dictionary.form", { form }))
                  .join(", "),
              })}
              <button
                type="button"
                className="studio-button secondary"
                onClick={() => {
                  learned.undo();
                  setLearned(undefined);
                }}
              >
                {t("studio.common.undo")}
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
            onInsert={(summary) => {
              const { transcript, setTranscript } = useDesktopStore.getState();
              setTranscript(`${summary}\n\n${transcript}`);
            }}
          />
          <section className="studio-card">
            <h3>{t("studio.transcribe.recognition")}</h3>
            <StudioModelSelector task="stt" inlineStatus />
            <label>
              {t("studio.common.language")}
              <select
                value={state.sttLanguage}
                onChange={(event) => state.setSttLanguage(event.target.value)}
              >
                {STT_LANGUAGES.map((language) => (
                  <option key={language.code} value={language.code}>
                    {language.code === "auto"
                      ? t("studio.settings.languageAuto")
                      : language.nativeName}
                  </option>
                ))}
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
            <details className="studio-details">
              <summary>{t("studio.transcribe.refineOnline")}</summary>
              <label>
                {t("studio.transcribe.instruction")}
                <input
                  value={instruction}
                  onChange={(event) => setInstruction(event.target.value)}
                />
              </label>
              <button
                className="studio-button full"
                disabled={busy || !state.transcript}
                onClick={() => void refine()}
              >
                <WandSparkles size={15} />
                {busy
                  ? t("studio.common.working")
                  : t("studio.transcribe.previewEdit")}
              </button>
              <button
                className="studio-link"
                onClick={() => state.setActiveView("models")}
              >
                {t("studio.transcribe.chooseModel")}
              </button>
            </details>
          </section>
        </aside>
      </div>
      {proposed && (
        <section className="studio-card">
          <h3>{t("studio.transcribe.reviewTitle")}</h3>
          <p className="studio-transcript-preview">{proposed}</p>
          <button
            className="studio-button"
            onClick={() => {
              state.setTranscript(proposed);
              setProposed("");
            }}
          >
            {t("studio.transcribe.apply")}
          </button>
          <button
            className="studio-button ghost"
            onClick={() => setProposed("")}
          >
            {t("studio.transcribe.keep")}
          </button>
        </section>
      )}
    </div>
  );
}

/** "Deutsch (German)" in English, "Deutsch (allemand)" in French. */
export function dictationLanguageLabel(
  language: (typeof STT_LANGUAGES)[number],
  locale: SupportedLocale,
) {
  const translated = languageName(language.code, locale, language.name);
  return translated.toLocaleLowerCase(locale) ===
    language.nativeName.toLocaleLowerCase(locale)
    ? language.nativeName
    : `${language.nativeName} (${translated})`;
}

/** `onLibraryChanged` reloads the library list once recordings were deleted. */
function PrivacyControls({
  onLibraryChanged,
}: {
  onLibraryChanged?: (() => unknown) | undefined;
}) {
  const recordingState = useDesktopStore((s) => s.recordingState);
  const t = useT();
  const [retention, setRetention] = useState<RetentionDays>(() =>
    loadCaptureRetentionDays(),
  );
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const native = isTauriRuntime();
  const capturing =
    recordingState === "recording" ||
    recordingState === "uploading" ||
    recordingState === "requesting-permission";
  // One question at a time: on Windows each arrow key on the closed list
  // is a change.
  const askingRetention = useRef(false);
  const changeRetention = async (days: RetentionDays) => {
    if (askingRetention.current) return;
    if (native && days !== 0) {
      // A period shorter than the recordings deletes them now, for good, so
      // it is asked first. Declined, the list keeps the old choice.
      askingRetention.current = true;
      try {
        let expired: number | undefined;
        try {
          expired = countExpiredCaptures(await listSavedCaptures(), days);
        } catch {
          expired = undefined;
        }
        const period = retentionLabel(days);
        if (
          expired !== 0 &&
          !window.confirm(
            expired === undefined
              ? t("studio.privacy.confirmRetentionUnknown", { period })
              : t.count("studio.privacy.confirmRetention", expired, {
                  period,
                }),
          )
        )
          return;
      } finally {
        askingRetention.current = false;
      }
    }
    setRetention(days);
    saveCaptureRetentionDays(days);
    if (!native || days === 0) {
      setMessage(
        days === 0
          ? t("studio.privacy.keptForever")
          : t("studio.privacy.savedPreview"),
      );
      return;
    }
    try {
      const removed = await applyCaptureRetention(nativeProviderCall, days);
      if (removed) void onLibraryChanged?.();
      setMessage(
        removed
          ? t.count("studio.privacy.savedDeleted", removed, {
              period: retentionLabel(days),
            })
          : t("studio.privacy.savedAuto", { period: retentionLabel(days) }),
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };
  const [format, setFormat] = useState<CaptureFormat>(() =>
    loadCaptureFormat(),
  );
  const [compressing, setCompressing] = useState(false);
  const compressNow = async () => {
    setCompressing(true);
    setMessage("");
    try {
      const done = await compressCaptures(nativeProviderCall);
      const parts = [
        done.recordings
          ? t.count("studio.storage.compressed", done.recordings, {
              size: formatSize(done.bytesFreed, t.locale),
            })
          : done.failed
            ? ""
            : t("studio.storage.nothingToCompress"),
        done.failed ? t.count("studio.storage.failed", done.failed) : "",
      ];
      setMessage(parts.filter(Boolean).join(" "));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setCompressing(false);
    }
  };
  const changeFormat = (next: CaptureFormat) => {
    setFormat(next);
    saveCaptureFormat(next);
    setMessage(
      !native
        ? t("studio.privacy.savedPreview")
        : next === "opus"
          ? t("studio.storage.savedOpus")
          : next === "hq"
            ? t("studio.storage.savedHq")
            : t("studio.storage.savedWav"),
    );
  };
  const sync = getSyncController();
  const syncAvailable = useSyncView().available;
  const deleteEverything = async () => {
    if (!window.confirm(t("studio.privacy.confirmDeleteAll"))) return;
    setBusy(true);
    setMessage("");
    try {
      // With sync on, the server copy can go first; the other devices then
      // turn sync off and keep their notes. If that fails, nothing is deleted.
      if (
        sync?.getView().phase === "on" &&
        window.confirm(t("studio.sync.deleteAllServer"))
      ) {
        try {
          await sync.turnOff({ deleteServerCopy: true });
        } catch (error) {
          setMessage(syncActionErrorText(error, t));
          return;
        }
      }
      clearFiles();
      const result = await deleteAllLocalData(
        native
          ? nativeProviderCall
          : async <T,>() =>
              0 as unknown as T /* browser preview: nothing native */,
        undefined,
        sync ? { forgetSync: () => sync.forgetLocal() } : {},
      );
      if (result.problems.length) {
        setMessage(
          t("studio.privacy.partialFailure", {
            problems: result.problems.join("; "),
          }),
        );
        return;
      }
      // Start again from a clean state, exactly like a first launch.
      stopSaving();
      window.location.reload();
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="studio-card studio-privacy">
      <div className="studio-card-heading">
        <div className="studio-icon">
          <ShieldCheck size={25} />
        </div>
        <div>
          <h3>{t("studio.privacy.title")}</h3>
          <p>{t("studio.privacy.subtitle")}</p>
        </div>
      </div>
      <div className="studio-privacy-actions">
        <label>
          {t("studio.privacy.keep")}
          <select
            value={retention}
            onChange={(event) =>
              void changeRetention(Number(event.target.value) as RetentionDays)
            }
          >
            {RETENTION_DAY_CHOICES.map((days) => (
              <option key={days} value={days}>
                {retentionLabel(days)}
              </option>
            ))}
          </select>
        </label>
        <label className="studio-storage-format">
          {t("studio.storage.format")}
          <select
            value={format}
            onChange={(event) =>
              changeFormat(event.target.value as CaptureFormat)
            }
          >
            {CAPTURE_FORMATS.map((choice) => (
              <option key={choice} value={choice}>
                {t(`studio.storage.${choice}`)}
              </option>
            ))}
          </select>
        </label>
        {native && format !== "wav" && (
          <button
            className="studio-button secondary"
            disabled={compressing || busy || capturing}
            onClick={() => void compressNow()}
          >
            <Archive size={15} />
            {compressing
              ? t("studio.storage.compressing")
              : t("studio.storage.compressNow")}
          </button>
        )}
        <button
          className="studio-button danger"
          disabled={busy || capturing}
          onClick={() => void deleteEverything()}
        >
          <Trash2 size={15} />
          {busy ? t("studio.privacy.deleting") : t("studio.privacy.deleteAll")}
        </button>
      </div>
      <p className="studio-muted">
        {t("studio.privacy.deleteAllHint")}
        {syncAvailable ? ` ${t("studio.sync.deleteAllHint")}` : ""}
      </p>
      {message && (
        <p role="status" className="studio-notice">
          {message}
        </p>
      )}
    </section>
  );
}

export function StudioSettings({
  onLibraryChanged,
}: {
  onLibraryChanged?: () => unknown;
} = {}) {
  const state = useDesktopStore();
  const t = useT();
  // The shortcuts are CommandOrControl: Cmd on macOS, Ctrl elsewhere.
  const mac = isMacPlatform();
  const keyNames = shortcutKeyNames(t);
  const toggleKeys = displayAccelerator(state.shortcuts.toggle, mac, keyNames);
  const holdKeys = displayAccelerator(
    state.shortcuts.pushToTalk,
    mac,
    keyNames,
  );
  const cancelKeys = displayAccelerator(state.shortcuts.cancel, mac, keyNames);
  const [bubbleVisibility, setBubbleVisibility] =
    useState<BubbleVisibility>(loadBubbleVisibility);
  const interfaceLanguage = (
    <section className="studio-card" aria-labelledby="own-language">
      <h3 id="own-language">{t("studio.settings.ownLanguage")}</h3>
      <label>
        {t("studio.settings.interfaceLanguage")}
        <select
          value={
            (LAUNCH_LOCALES as readonly string[]).includes(state.locale)
              ? state.locale
              : "en"
          }
          onChange={(e) => state.setLocale(e.target.value as LaunchLocale)}
        >
          {LAUNCH_LOCALES.map((locale) => (
            <option value={locale} key={locale} lang={locale}>
              {LOCALE_NAMES[locale]}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
  const spokenLanguage = (
    <section className="studio-card" aria-labelledby="spoken-language">
      <h3 id="spoken-language">{t("studio.tray.language")}</h3>
      <label>
        {t("studio.settings.dictationLanguage")}
        <select
          value={state.sttLanguage}
          onChange={(e) => state.setSttLanguage(e.target.value)}
        >
          {STT_LANGUAGES.map((language) => (
            <option value={language.code} key={language.code}>
              {language.code === "auto"
                ? t("studio.settings.languageAuto")
                : dictationLanguageLabel(language, t.locale)}
            </option>
          ))}
        </select>
      </label>
      <LanguageHint
        languages={state.sttLanguage === "auto" ? [] : [state.sttLanguage]}
      />
    </section>
  );
  const processing = (
    <section className="studio-card" aria-labelledby="processing">
      <h3 id="processing">{t("studio.settings.onlineTitle")}</h3>
      <label>
        {t("studio.mode.label")}
        <select
          value={state.privacyLevel}
          onChange={(e) =>
            state.setPrivacyLevel(e.target.value as "local" | "cloud")
          }
        >
          <option value="local">{t("studio.mode.local")}</option>
          <option value="cloud">{t("studio.mode.cloud")}</option>
        </select>
      </label>
      <p className="studio-muted">{t("studio.settings.modeHint")}</p>
    </section>
  );
  const bubble = (
    <section className="studio-card" aria-labelledby="bubble-settings">
      <h3 id="bubble-settings">{t("studio.settings.bubbleTitle")}</h3>
      <p className="studio-muted">
        {t("studio.settings.bubbleHint", {
          toggle: toggleKeys,
          hold: holdKeys,
          cancel: cancelKeys,
        })}
      </p>
      <label>
        {t("studio.settings.bubbleShow")}
        <select
          value={bubbleVisibility}
          onChange={(e) => {
            const next = e.target.value as BubbleVisibility;
            setBubbleVisibility(next);
            saveBubbleVisibility(next);
          }}
        >
          <option value="dictating">
            {t("studio.settings.bubbleDictating")}
          </option>
          <option value="always">{t("studio.settings.bubbleAlways")}</option>
          <option value="off">{t("studio.settings.bubbleOff")}</option>
        </select>
      </label>
      <StudioBubbleText disabled={bubbleVisibility === "off"} />
      <StudioBubblePlace />
    </section>
  );
  return (
    <div className="studio-page">
      <div className="studio-page-heading">
        <div>
          <p className="studio-eyebrow">{t("studio.settings.eyebrow")}</p>
          <h1>{t("studio.settings.title")}</h1>
          <p>{t("studio.settings.subtitle")}</p>
        </div>
      </div>
      <StudioDamaged kind="settings" />
      <StudioSettingsGroups
        groups={{
          dictation: (
            <>
              <StartAndEnd />
              {spokenLanguage}
              <MyLanguages />
              <StudioPasteSettings />
              <StudioDictationSettings />
              {bubble}
              <StudioSoundSettings />
              <StudioCallSettings />
            </>
          ),
          microphone: <MicrophoneSettings />,
          shortcuts: <StudioShortcuts />,
          model: <StudioLocalModel />,
          writing: (
            <>
              <StudioWritingRules />
              <StudioCleanup />
              <StudioOwnProgram />
            </>
          ),
          tools: (
            <>
              <StudioAssistant />
              <StudioAiTools />
              <StudioSync />
            </>
          ),
          privacy: (
            <>
              {processing}
              <KeepAndFree />
              <PrivacyControls onLibraryChanged={onLibraryChanged} />
              <StudioSetup />
            </>
          ),
          sonolect: (
            <>
              <StudioAppearance />
              {interfaceLanguage}
              <StudioStartupSettings />
              <StudioUpdates />
              <FirstStepsCard />
              <StudioDiagnostics />
            </>
          ),
        }}
      />
      {!isTauriRuntime() && (
        <p className="studio-notice">{t("studio.settings.previewNotice")}</p>
      )}
    </div>
  );
}
