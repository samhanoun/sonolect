import { useEffect } from "react";
import { Languages, X } from "lucide-react";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { useT } from "../i18n";
import { useDesktopStore } from "../store/appStore";
import {
  clearTranslation,
  stopTranslation,
  translateTranscript,
  useTranscriptTranslation,
} from "../transcriptTranslation";
import { WrittenLanguageOptions } from "./StudioLanguages";

/** The transcript that the notes on the page are about. */
let about: number | undefined;

/** Undoes all that was done since it is a translation. */
function backToOriginal() {
  const store = () => useDesktopStore.getState();
  while (store().translated && store().canUndoTranscript)
    store().undoTranscriptEdit();
  clearTranslation();
}

/** Translates the transcript in the editor, part by part. */
export function StudioTranslation() {
  const t = useT();
  const { textModel, transformLanguage } = useDictationSettings();
  const { progress, message } = useTranscriptTranslation();
  const transcript = useDesktopStore((state) => state.transcript);
  const number = useDesktopStore((state) => state.transcriptNumber);
  const translated = useDesktopStore((state) => state.translated);
  const canUndo = useDesktopStore((state) => state.canUndoTranscript);
  useEffect(() => {
    if (about !== undefined && about !== number) clearTranslation();
    about = number;
  }, [number]);
  return (
    <section className="studio-card" aria-labelledby="translation-panel">
      <h3 id="translation-panel">{t("studio.translation.title")}</h3>
      <p className="studio-muted">{t("studio.translation.hint")}</p>
      <div className="studio-textai-fields">
        <label>
          {t("studio.transforms.language")}
          <select
            value={transformLanguage}
            disabled={progress !== undefined}
            onChange={(event) =>
              changeDictationSettings({ transformLanguage: event.target.value })
            }
          >
            <WrittenLanguageOptions chosen={transformLanguage} />
          </select>
        </label>
      </div>
      <div className="studio-textai-actions">
        {progress ? (
          <button
            type="button"
            className="studio-button secondary"
            onClick={stopTranslation}
          >
            <X size={15} aria-hidden="true" />
            {t("studio.common.cancel")}
          </button>
        ) : (
          <button
            type="button"
            className="studio-button"
            disabled={!textModel || !transcript.trim()}
            onClick={() => void translateTranscript()}
          >
            <Languages size={15} aria-hidden="true" />
            {t("studio.transforms.translate")}
          </button>
        )}
        {translated && !progress && canUndo && (
          <button
            type="button"
            className="studio-button ghost"
            onClick={backToOriginal}
          >
            {t("studio.translation.original")}
          </button>
        )}
        <span role="status">
          {progress
            ? progress.all > 1
              ? t("studio.summary.part", {
                  part: Math.min(progress.done + 1, progress.all),
                  all: progress.all,
                })
              : t("studio.common.working")
            : message || (!textModel && t("studio.textModel.none"))}
        </span>
      </div>
      {progress && progress.all > 1 && (
        <progress
          className="studio-textai-progress"
          aria-label={t("studio.translation.title")}
          value={progress.done}
          max={progress.all}
        />
      )}
    </section>
  );
}
