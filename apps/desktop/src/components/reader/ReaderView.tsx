import { useEffect, useState } from "react";
import {
  ALargeSmall,
  ArrowLeft,
  Download,
  List,
  Minus,
  Plus,
  X,
} from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import {
  languageName,
  useT,
  type LocaleKeys,
  type Translator,
} from "../../i18n";
import {
  languageToLookFor,
  languageWithoutVoice,
  MAX_TEXT_SIZE,
  MIN_TEXT_SIZE,
  useReaderStore,
} from "../../reader/readerStore";
import type { Book, ImportWarning } from "../../reader/types";
import { ChapterRail } from "./ChapterRail";
import { Flyout } from "./Flyout";
import { PlayerBar } from "./PlayerBar";
import { ReaderProblems } from "./ReaderProblems";
import { ReaderText } from "./ReaderText";
import { DownloadProgress, VoiceDialog } from "./VoiceDialog";
import {
  downloadSize,
  howToAddVoice,
  stateText,
  voiceToDownload,
} from "./readerFormat";
import { goAlong, showLibrary } from "./pageState";
import { useReaderKeys } from "./useReaderKeys";

/** The open document, with the voice that reads it. */
export function ReaderView({ book }: { book: Book }) {
  const t = useT();
  const [chapters, setChapters] = useState(false);
  const [voices, setVoices] = useState(false);
  useReaderKeys();
  const hasChapters = book.chapterList.length > 0;
  return (
    <div className="reader-page">
      <header className="reader-header">
        <button
          type="button"
          className="studio-button ghost"
          onClick={showLibrary}
        >
          <ArrowLeft size={16} /> {t("studio.reader.library")}
        </button>
        {hasChapters && (
          <button
            type="button"
            className="reader-button reader-chapters-button"
            aria-label={t("studio.reader.chapters")}
            title={t("studio.reader.chapters")}
            aria-expanded={chapters}
            onClick={() => setChapters(!chapters)}
          >
            <List size={17} />
          </button>
        )}
        <div className="reader-title">
          <h1 dir="auto">{book.title}</h1>
          {book.author && <p dir="auto">{book.author}</p>}
        </div>
        <Display />
        <Export />
      </header>
      <StateAnnouncer />
      <div className="reader-notices">
        {!voices && <ReaderProblems />}
        <Warnings warnings={book.warnings} />
        <VoiceMissing onVoices={() => setVoices(true)} />
        <Stopped />
        <Ended />
      </div>
      <div className="reader-body">
        {hasChapters && (
          <ChapterRail
            book={book}
            open={chapters}
            onClose={() => setChapters(false)}
          />
        )}
        <ReaderText book={book} />
      </div>
      <PlayerBar book={book} onVoices={() => setVoices(true)} />
      {voices && <VoiceDialog book={book} onClose={() => setVoices(false)} />}
    </div>
  );
}

/** Tells a screen reader what the voice does; never each sentence. */
function StateAnnouncer() {
  const t = useT();
  const state = useReaderStore(({ player }) => player.state);
  return (
    <p className="reader-hidden" role="status">
      {state === "idle" ? "" : stateText(t, state)}
    </p>
  );
}

const warningText = (t: Translator, warning: ImportWarning) =>
  warning.code === "pagesWithoutText"
    ? t.count("studio.reader.warning.pages", warning.pages)
    : t.count("studio.reader.warning.parts", warning.count);

function Warnings({ warnings }: { warnings: ImportWarning[] }) {
  const t = useT();
  const [closed, setClosed] = useState(false);
  if (closed || !warnings.length) return null;
  return (
    <div className="reader-notice">
      <p>{warnings.map((warning) => warningText(t, warning)).join(" ")}</p>
      <button
        type="button"
        className="studio-icon-button"
        aria-label={t("studio.reader.dismiss")}
        onClick={() => setClosed(true)}
      >
        <X size={15} />
      </button>
    </div>
  );
}

/**
 * No voice of this computer speaks the language of the document: says so and
 * what to do about it, also when a voice of another language reads instead.
 */
function VoiceMissing({ onVoices }: { onVoices: () => void }) {
  const t = useT();
  const { book, voices, voice, language, downloading } = useReaderStore(
    useShallow((state) => ({
      book: state.book,
      voices: state.voices,
      voice: state.voice,
      language: languageWithoutVoice(state),
      downloading: state.downloading !== null,
    })),
  );
  const [closed, setClosed] = useState<string | null>(null);
  const shown = language !== null && !(voice && closed === language);
  useEffect(() => {
    if (!shown) return;
    // Back from the settings of the system, maybe with a new voice.
    const lookAgain = () => void useReaderStore.getState().load();
    window.addEventListener("focus", lookAgain);
    return () => window.removeEventListener("focus", lookAgain);
  }, [shown]);
  if (!shown || !book || !voices) return null;
  const offered = voice
    ? undefined
    : voiceToDownload(voices, languageToLookFor(book, t.locale));
  const size = offered && downloadSize(offered.downloadBytes, t.locale);
  const problem = language
    ? t("studio.reader.voiceLanguageNone", {
        language: languageName(language, t.locale, language),
      })
    : t("studio.reader.voiceMissing");
  const instead =
    voice && t("studio.reader.voiceInstead", { name: voice.name });
  return (
    <div className="reader-notice">
      <p>
        {size
          ? t("studio.reader.voiceNotInstalled", { size })
          : [problem, howToAddVoice(t), instead].filter(Boolean).join(" ")}
      </p>
      {downloading ? (
        <DownloadProgress />
      ) : (
        <>
          {offered && (
            <button
              type="button"
              className="studio-button"
              onClick={() =>
                void useReaderStore.getState().downloadVoice(offered.id)
              }
            >
              <Download size={15} /> {t("studio.reader.downloadThisVoice")}
            </button>
          )}
          <button
            type="button"
            className="studio-button secondary"
            onClick={onVoices}
          >
            {t("studio.reader.otherVoice")}
          </button>
          {voice && (
            <button
              type="button"
              className="studio-icon-button"
              aria-label={t("studio.reader.dismiss")}
              onClick={() => setClosed(language)}
            >
              <X size={15} />
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** A sentence failed twice: the place is kept, and the user decides. */
function Stopped() {
  const t = useT();
  const { failed, reason } = useReaderStore(
    useShallow(({ player, playerError }) => ({
      failed: player.state === "error",
      reason: playerError,
    })),
  );
  if (!failed) return null;
  const { play, skip } = useReaderStore.getState();
  return (
    <div className="reader-notice bad" role="alert">
      <p>
        {t("studio.reader.sentenceFailed")} {reason}
      </p>
      <button
        type="button"
        className="studio-button"
        onClick={() => goAlong(() => play())}
      >
        {t("studio.reader.tryAgain")}
      </button>
      <button
        type="button"
        className="studio-button secondary"
        onClick={() => goAlong(skip)}
      >
        {t("studio.reader.skip")}
      </button>
    </div>
  );
}

function Ended() {
  const t = useT();
  const ended = useReaderStore(({ player }) => player.state === "ended");
  if (!ended) return null;
  return (
    <div className="reader-notice">
      <p>{t("studio.reader.endReached")}</p>
      <button
        type="button"
        className="studio-button"
        onClick={() => goAlong(() => useReaderStore.getState().play())}
      >
        {t("studio.reader.again")}
      </button>
      <button
        type="button"
        className="studio-button secondary"
        onClick={showLibrary}
      >
        {t("studio.reader.backToLibrary")}
      </button>
    </div>
  );
}

const KEYS: [key: LocaleKeys, action: LocaleKeys][] = [
  ["studio.reader.key.space", "studio.reader.keyDoes.toggle"],
  ["studio.reader.key.arrows", "studio.reader.keyDoes.sentence"],
  ["studio.reader.key.shiftArrows", "studio.reader.keyDoes.paragraph"],
  ["studio.reader.key.controlArrows", "studio.reader.keyDoes.chapter"],
  ["studio.reader.key.controlUpDown", "studio.reader.keyDoes.move"],
  ["studio.reader.key.enter", "studio.reader.keyDoes.readHere"],
  ["studio.reader.key.angles", "studio.reader.keyDoes.speed"],
  ["studio.reader.key.r", "studio.reader.keyDoes.back"],
];

/** How the text looks, and the keys. */
function Display() {
  const t = useT();
  const { textSize, follow } = useReaderStore(
    useShallow(({ preferences }) => ({
      textSize: preferences.textSize,
      follow: preferences.follow,
    })),
  );
  const { setPreferences } = useReaderStore.getState();
  return (
    <Flyout
      name={t("studio.reader.display")}
      className="below"
      button={<ALargeSmall size={18} />}
    >
      <p>{t("studio.reader.textSize")}</p>
      <div className="reader-stepper">
        <button
          type="button"
          className="reader-button round"
          aria-label={t("studio.reader.smallerText")}
          disabled={textSize <= MIN_TEXT_SIZE}
          onClick={() => setPreferences({ textSize: textSize - 1 })}
        >
          <Minus size={16} />
        </button>
        <output className="reader-figures">{textSize}</output>
        <button
          type="button"
          className="reader-button round"
          aria-label={t("studio.reader.largerText")}
          disabled={textSize >= MAX_TEXT_SIZE}
          onClick={() => setPreferences({ textSize: textSize + 1 })}
        >
          <Plus size={16} />
        </button>
      </div>
      <label className="reader-check">
        <input
          type="checkbox"
          checked={follow}
          onChange={(event) => setPreferences({ follow: event.target.checked })}
        />
        {t("studio.reader.follow")}
      </label>
      <p>{t("studio.reader.keys")}</p>
      <dl className="reader-keys">
        {KEYS.map(([key, action]) => (
          <div key={key}>
            <dt>
              <kbd>{t(key)}</kbd>
            </dt>
            <dd>{t(action)}</dd>
          </div>
        ))}
      </dl>
    </Flyout>
  );
}

/** Saves the whole document as one audio file. */
function Export() {
  const t = useT();
  const { exporting, exportedTo, exportSkipped } = useReaderStore(
    useShallow(({ exporting, exportedTo, exportSkipped }) => ({
      exporting,
      exportedTo,
      exportSkipped,
    })),
  );
  const { exportAudio, cancelExport } = useReaderStore.getState();
  if (exporting) {
    const { done, total } = exporting;
    const percent = percentOf(done, total, t.locale);
    const text = t("studio.reader.exporting", { percent });
    return (
      <div className="reader-export">
        <span className="reader-figures">{text}</span>
        <progress
          aria-label={text}
          max={total || undefined}
          value={total ? done : undefined}
        />
        <button
          type="button"
          className="studio-button ghost"
          onClick={() => void cancelExport()}
        >
          {t("studio.reader.cancel")}
        </button>
      </div>
    );
  }
  return (
    <div className="reader-export">
      <p role="status" title={exportedTo ?? undefined}>
        {exportedTo &&
          (exportSkipped > 0
            ? t.count("studio.reader.exportedWithout", exportSkipped)
            : t("studio.reader.exported"))}
      </p>
      <button
        type="button"
        className="reader-button"
        title={t("studio.reader.exportHint")}
        onClick={() => void exportAudio()}
      >
        <Download size={16} />
        <span>
          {t("studio.speech.download", {
            format: t("studio.reader.exportFormat"),
          })}
        </span>
      </button>
    </div>
  );
}

const percentOf = (done: number, total: number, locale: string) =>
  (total ? done / total : 0).toLocaleString(locale, {
    style: "percent",
    maximumFractionDigits: 0,
  });
