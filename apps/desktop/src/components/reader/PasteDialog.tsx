import { useId, useState } from "react";
import { useT } from "../../i18n";
import { useReaderStore } from "../../reader/readerStore";
import { ReaderDialog } from "./ReaderDialog";
import { ReaderProblems } from "./ReaderProblems";
import { textDirection } from "./readerFormat";

const MAX_TITLE = 300;

/** Pasted text becomes a document like the others. */
export function PasteDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const count = useId();
  const saving = useReaderStore((state) => state.importing !== null);
  const add = async () => {
    await useReaderStore.getState().importText(text, title);
    // Kept when it failed: the user would have to find the text again.
    if (!useReaderStore.getState().problem) onClose();
  };
  return (
    <ReaderDialog title={t("studio.reader.pasteTitle")} onClose={onClose}>
      <form
        className="reader-dialog-body"
        onSubmit={(event) => {
          event.preventDefault();
          void add();
        }}
      >
        <ReaderProblems />
        <label className="reader-field">
          {t("studio.reader.pasteLabel")}
          <textarea
            data-first
            required
            rows={12}
            dir={textDirection(text)}
            value={text}
            aria-describedby={count}
            placeholder={t("studio.reader.pastePlaceholder")}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <p id={count} className="reader-note reader-figures">
          {t.count("studio.reader.characters", text.length)}
        </p>
        <label className="reader-field">
          {t("studio.reader.pasteName")}
          <input
            dir="auto"
            maxLength={MAX_TITLE}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <div className="reader-dialog-actions">
          <button
            type="button"
            className="studio-button ghost"
            onClick={onClose}
          >
            {t("studio.reader.cancel")}
          </button>
          <button
            type="submit"
            className="studio-button"
            disabled={!text.trim() || saving}
          >
            {t(saving ? "studio.reader.adding" : "studio.reader.addText")}
          </button>
        </div>
      </form>
    </ReaderDialog>
  );
}
