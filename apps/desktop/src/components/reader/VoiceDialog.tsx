import { Cloud, Download, Square, Trash2, Volume2 } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { languageName, useT, type Translator } from "../../i18n";
import { openModels } from "../../modelsAsked";
import { useProviderStore } from "../../providerSettings";
import { languageToRead, useReaderStore } from "../../reader/readerStore";
import { baseLanguage } from "../../reader/sentences";
import type { Book, ReaderVoice, VoiceEngine } from "../../reader/types";
import { useDesktopStore } from "../../store/appStore";
import { ReaderDialog } from "./ReaderDialog";
import { ReaderProblems } from "./ReaderProblems";
import { downloadSize, howToAddVoice, voiceGroups } from "./readerFormat";

/** Languages a document can be said to be in, besides those of the voices. */
const LANGUAGES = ["en", "fr", "es", "de", "it", "pt", "nl", "ar"];

const ENGINE_NAMES = {
  natural: "studio.reader.engine.natural",
  system: "studio.reader.engine.system",
  online: "studio.reader.engine.online",
} as const satisfies Record<VoiceEngine, string>;
const ENGINE_TAGS = { natural: "green", system: "", online: "amber" };

const nameOfLanguage = (t: Translator, language: string) =>
  language
    ? languageName(language, t.locale, language)
    : t("studio.reader.otherLanguage");

/** The voices: to hear, to choose, to download and to remove. */
export function VoiceDialog({
  book,
  onClose,
}: {
  /** Without a document, voices can be prepared but not chosen. */
  book: Book | null;
  onClose: () => void;
}) {
  const t = useT();
  const voices = useReaderStore((state) => state.voices);
  const { removeVoices } = useReaderStore.getState();
  const downloading = useReaderStore((state) => state.downloading !== null);
  const wanted = (book && languageToRead(book)) || t.locale;
  const nameOf = (language: string) => nameOfLanguage(t, language);
  const local = voices?.filter(({ engine }) => engine !== "online") ?? [];
  const online = voices?.filter(({ engine }) => engine === "online") ?? [];
  const groups = voiceGroups(local, wanted, nameOf);
  const natural = local.filter(({ engine }) => engine === "natural");
  const remove = () => {
    if (window.confirm(t("studio.reader.confirmRemoveVoices")))
      void removeVoices();
  };
  return (
    <ReaderDialog title={t("studio.reader.voices")} onClose={onClose}>
      <div className="reader-dialog-body">
        <ReaderProblems />
        {book && <DocumentLanguage book={book} voices={local} />}
        {voices === null && (
          <p className="reader-note">{t("studio.reader.voicesLoading")}</p>
        )}
        {voices !== null && !local.length && (
          <p className="reader-note">
            {t("studio.reader.voicesNone")} {howToAddVoice(t)}
          </p>
        )}
        {groups.map((group, index) => (
          <details key={group.language} open={index === 0}>
            <summary>
              {nameOf(group.language)}
              <span className="reader-figures">{group.voices.length}</span>
            </summary>
            <ul className="reader-voices">
              {group.voices.map((voice) => (
                <VoiceRow key={voice.id} voice={voice} choice={!!book} />
              ))}
            </ul>
          </details>
        ))}
        <OnlineVoices voices={online} choice={!!book} onClose={onClose} />
        {natural.length > 0 && (
          <div className="reader-credits">
            <p>{t("studio.reader.voiceCredit")}</p>
            <p>{t("studio.reader.voiceRules")}</p>
          </div>
        )}
      </div>
      {natural.some(({ installed }) => installed) && (
        <footer>
          <button
            type="button"
            className="studio-button ghost"
            disabled={downloading}
            onClick={remove}
          >
            <Trash2 size={15} /> {t("studio.reader.removeVoices")}
          </button>
        </footer>
      )}
    </ReaderDialog>
  );
}

/** A wrong guess gives a wrong accent: the user can say the language. */
function DocumentLanguage({
  book,
  voices,
}: {
  book: Book;
  voices: readonly ReaderVoice[];
}) {
  const t = useT();
  const now = baseLanguage(book.language);
  const known = [
    ...new Set([
      ...LANGUAGES,
      ...voices.map((voice) => baseLanguage(voice.language)),
      now,
    ]),
  ]
    .filter(Boolean)
    .map((code) => ({ code, name: languageName(code, t.locale, code) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <label className="reader-field">
      {t("studio.reader.documentLanguage")}
      <select
        value={now}
        onChange={(event) =>
          void useReaderStore
            .getState()
            .setLanguage(book.id, event.target.value || null)
        }
      >
        <option value="">{t("studio.reader.languageUnknown")}</option>
        {known.map(({ code, name }) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

function VoiceRow({ voice, choice }: { voice: ReaderVoice; choice: boolean }) {
  const t = useT();
  const { id, name, engine, installed, downloadBytes } = voice;
  const { inUse, previewing, downloading, busy } = useReaderStore(
    useShallow((state) => ({
      inUse: state.voice?.id === id,
      previewing: state.previewing === id,
      downloading: state.downloading?.voice === id,
      busy: state.downloading !== null,
    })),
  );
  const { chooseVoice, previewVoice, downloadVoice } =
    useReaderStore.getState();
  const size = downloadSize(downloadBytes, t.locale);
  return (
    <li className={inUse ? "in-use" : ""}>
      <div>
        <strong>{name}</strong>
        <span className={`studio-tag ${ENGINE_TAGS[engine]}`}>
          {t(ENGINE_NAMES[engine])}
        </span>
        {!installed && !downloading && (
          <small>{t("studio.reader.toDownload", { size })}</small>
        )}
      </div>
      {installed ? (
        <>
          <button
            type="button"
            className="studio-button ghost"
            aria-label={t(
              previewing ? "studio.reader.stopSample" : "studio.reader.sample",
              { name },
            )}
            onClick={() => void previewVoice(id)}
          >
            {previewing ? <Square size={14} /> : <Volume2 size={16} />}
            {t(previewing ? "studio.reader.stop" : "studio.reader.listen")}
          </button>
          {choice && (
            <button
              type="button"
              className="studio-button secondary"
              aria-label={
                inUse ? undefined : t("studio.reader.useVoice", { name })
              }
              aria-pressed={inUse}
              onClick={() => chooseVoice(id)}
            >
              {t(inUse ? "studio.reader.inUse" : "studio.reader.use")}
            </button>
          )}
        </>
      ) : downloading ? (
        <DownloadProgress />
      ) : (
        <button
          type="button"
          className="studio-button secondary"
          aria-label={t("studio.reader.downloadVoice", { name, size })}
          disabled={busy}
          onClick={() => void downloadVoice(id)}
        >
          <Download size={15} /> {t("studio.reader.download")}
        </button>
      )}
    </li>
  );
}

/** The download in progress, with a way out. */
export function DownloadProgress() {
  const t = useT();
  const progress = useReaderStore((state) => state.downloading);
  if (!progress) return null;
  const { doneBytes, totalBytes } = progress;
  const text = t("studio.reader.downloading", {
    done: downloadSize(doneBytes, t.locale),
    total: downloadSize(totalBytes, t.locale),
  });
  return (
    <div className="reader-progress">
      <span className="reader-figures">{text}</span>
      <progress
        className="studio-progress"
        aria-label={text}
        max={totalBytes || undefined}
        value={totalBytes ? doneBytes : undefined}
      />
      <button
        type="button"
        className="studio-button ghost"
        onClick={() => void useReaderStore.getState().cancelDownload()}
      >
        {t("studio.reader.cancel")}
      </button>
    </div>
  );
}

/** In online mode only: the voices of the model chosen on the Models page. */
function OnlineVoices({
  voices,
  choice,
  onClose,
}: {
  voices: ReaderVoice[];
  choice: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const cloud = useDesktopStore((state) => state.privacyLevel === "cloud");
  const { preferences, models, setVoice } = useProviderStore();
  if (!cloud) return null;
  const { provider, model } = preferences.tts;
  const chosen = provider === "openrouter" && model !== "";
  // Some models do not list their voices: the user writes the name.
  const unlisted =
    chosen && !models.openrouter.find(({ id }) => id === model)?.voices.length;
  return (
    <section className="reader-online">
      <h3>
        <Cloud size={16} /> {t("studio.reader.onlineVoices")}
      </h3>
      <p className="reader-note warn">{t("studio.reader.onlineWarning")}</p>
      {!chosen && (
        <button
          type="button"
          className="studio-button secondary"
          onClick={() => {
            onClose();
            openModels("tts");
          }}
        >
          {t("studio.reader.chooseOnlineModel")}
        </button>
      )}
      {unlisted && (
        <label className="reader-field">
          {t("studio.reader.onlineVoiceName")}
          <input
            value={preferences.voice}
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => setVoice(event.target.value)}
          />
        </label>
      )}
      <ul className="reader-voices">
        {voices.map((voice) => (
          <VoiceRow key={voice.id} voice={voice} choice={choice} />
        ))}
      </ul>
    </section>
  );
}
