import { useMemo, useState } from "react";
import { WandSparkles, X } from "lucide-react";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { useT } from "../i18n";
import { useProviderStore } from "../providerSettings";
import { useDesktopStore } from "../store/appStore";
import { TEXT_SOURCES } from "../textEngine";
import { useTransformRun } from "../transformRun";
import { LONGEST_PROMPT, textParts } from "../transforms";

const EDIT = "online-edit";
/** A recording of four hours: the text of the Studio is no selection. */
const MOST_EDITED_WORDS = 40_000;
/**
 * An online model has room for this much, and only what it gets at once can be
 * made one summary, say.
 */
const LONGEST_PART = 12_000;

/** A suggested text, and the one it was made from. */
export type SuggestedEdit = { text: string; from: string };

/** Asks the online model for another text, in the words of the user. */
export function StudioOnlineEdit({
  busy,
  onSuggested,
}: {
  busy: boolean;
  onSuggested: (edit: SuggestedEdit | undefined) => void;
}) {
  const t = useT();
  const transcript = useDesktopStore((state) => state.transcript);
  const setActiveView = useDesktopStore((state) => state.setActiveView);
  const { provider, model } = useProviderStore(
    (state) => state.preferences.text,
  );
  const saved = useDictationSettings((state) => state.editInstruction);
  /** Only while it is typed: an empty field is the usual again after that. */
  const [typed, setTyped] = useState<string>();
  // Until it is edited, the instruction follows the interface language.
  const usual = t("studio.transcribe.defaultInstruction");
  const instruction = typed ?? (saved || usual);
  const parts = useMemo(
    () => textParts(transcript, LONGEST_PART).length,
    [transcript],
  );
  const { working, status, say, start, stop } = useTransformRun(EDIT);

  const edit = async () => {
    onSuggested(undefined);
    const source = TEXT_SOURCES.find((one) => one === provider);
    if (!source || !model) return say(t("provider.selectText"));
    const wish = instruction.trim() || usual;
    const text = await start(
      transcript,
      EDIT,
      { source, address: "", model, keepMinutes: 10 },
      {
        own: [
          {
            id: EDIT,
            name: EDIT,
            prompt: `${wish}\nKeep facts and names as they are unless told otherwise.`,
          },
        ],
        translateTo: "",
        mostWords: MOST_EDITED_WORDS,
        longestPart: LONGEST_PART,
      },
    );
    if (text !== undefined) onSuggested({ text, from: transcript });
  };

  return (
    <details className="studio-details studio-online-edit">
      <summary>{t("studio.transcribe.refineOnline")}</summary>
      <label>
        {t("studio.transcribe.instruction")}
        <textarea
          rows={3}
          value={instruction}
          maxLength={LONGEST_PROMPT}
          onChange={({ target: { value } }) => {
            setTyped(value);
            changeDictationSettings({
              editInstruction: value.trim() === usual ? "" : value.trim(),
            });
          }}
          onBlur={() => setTyped(undefined)}
        />
      </label>
      {parts > 1 && (
        <p className="studio-muted">
          {t("studio.transcribe.editParts", { count: parts })}
        </p>
      )}
      {working ? (
        <button
          type="button"
          className="studio-button secondary full"
          onClick={stop}
        >
          <X size={15} aria-hidden />
          {t("studio.common.cancel")}
        </button>
      ) : (
        <button
          type="button"
          className="studio-button full"
          disabled={busy || !transcript}
          onClick={() => void edit()}
        >
          <WandSparkles size={15} aria-hidden />
          {t("studio.transcribe.previewEdit")}
        </button>
      )}
      <p role="status">{status}</p>
      <button
        type="button"
        className="studio-link"
        onClick={() => setActiveView("models")}
      >
        {t("studio.transcribe.chooseModel")}
      </button>
    </details>
  );
}

/** The suggested text, to take or to leave. */
export function StudioEditReview({
  edit,
  onDone,
}: {
  edit: SuggestedEdit;
  onDone: () => void;
}) {
  const t = useT();
  const transcript = useDesktopStore((state) => state.transcript);
  // Another recording, or a word corrected meanwhile: it would be lost.
  const older = transcript !== edit.from;
  return (
    <section
      className="studio-card studio-edit-review"
      aria-labelledby="suggested-edit"
    >
      <h3 id="suggested-edit">{t("studio.transcribe.reviewTitle")}</h3>
      {older && (
        <p className="studio-notice" role="status">
          {t("studio.transcribe.editOlder")}
        </p>
      )}
      <p className="studio-transcript-preview" dir="auto">
        {edit.text}
      </p>
      <button
        type="button"
        className="studio-button"
        disabled={older}
        onClick={() => {
          useDesktopStore.getState().setTranscript(edit.text);
          onDone();
        }}
      >
        {t("studio.transcribe.apply")}
      </button>
      <button type="button" className="studio-button ghost" onClick={onDone}>
        {t("studio.transcribe.keep")}
      </button>
    </section>
  );
}
