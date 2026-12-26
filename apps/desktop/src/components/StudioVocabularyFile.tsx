import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { saveTextFile } from "../saveTextFile";
import { useT } from "../i18n";
import {
  LARGEST_FILE,
  decodeText,
  type Merged,
  type ReadRows,
} from "../vocabularyFile";

/** How many lines of a file are shown before it is taken in. */
const PREVIEW = 6;

export type FileOf<Row, Item> = {
  /** Its name when saved, and its kind. */
  filename: string;
  mimeType: string;
  /** What can be opened. */
  accept: string;
  write: (list: readonly Item[]) => string;
  read: (content: string) => ReadRows<Row>;
  merge: (list: readonly Item[], rows: readonly Row[]) => Merged<Item>;
  line: (row: Row) => string;
};

/**
 * Saves a list as a file, and takes one in after showing what it changes.
 * Gives the buttons, and the card that goes under them.
 */
export function useVocabularyFile<Row, Item>(
  file: FileOf<Row, Item>,
  list: readonly Item[],
  onImport: (list: Item[], count: number) => void,
) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [opened, setOpened] = useState<{ name: string } & ReadRows<Row>>();
  const [problem, setProblem] = useState("");
  const open = async (chosen: File) => {
    setOpened(undefined);
    setProblem("");
    try {
      if (chosen.size > LARGEST_FILE)
        return setProblem(t("studio.vocab.file.tooLarge"));
      const read = file.read(
        decodeText(new Uint8Array(await chosen.arrayBuffer())),
      );
      if (read.rows.length) setOpened({ name: chosen.name, ...read });
      else setProblem(t("studio.vocab.file.nothing", { name: chosen.name }));
    } catch {
      setProblem(t("studio.vocab.file.unreadable", { name: chosen.name }));
    }
  };
  const merged = opened && file.merge(list, opened.rows);
  const count = merged ? merged.added + merged.changed : 0;
  const tools = (
    <>
      <input
        ref={input}
        type="file"
        hidden
        accept={file.accept}
        aria-label={t("studio.vocab.import")}
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          // The same file can be chosen again.
          event.target.value = "";
          if (chosen) void open(chosen);
        }}
      />
      <button
        type="button"
        className="studio-button secondary"
        onClick={() => input.current?.click()}
      >
        <Upload size={14} aria-hidden="true" />
        {t("studio.vocab.import")}
      </button>
      {list.length > 0 && (
        <button
          type="button"
          className="studio-button secondary"
          onClick={() =>
            saveTextFile(file.filename, file.write(list), file.mimeType)
          }
        >
          <Download size={14} aria-hidden="true" />
          {t("studio.vocab.export")}
        </button>
      )}
    </>
  );
  const card = (
    <>
      {problem && (
        <p role="alert" className="studio-notice">
          {problem}
        </p>
      )}
      {opened && merged && (
        <section
          className="studio-card studio-vocabulary-file"
          aria-label={opened.name}
        >
          <h3>{opened.name}</h3>
          <p role="status">
            {[
              t.count("studio.vocab.file.new", merged.added),
              merged.changed &&
                t.count("studio.vocab.file.changed", merged.changed),
              merged.same && t.count("studio.vocab.file.same", merged.same),
              opened.skipped &&
                t.count("studio.vocab.file.skipped", opened.skipped),
              merged.left && t.count("studio.vocab.file.left", merged.left),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <ul>
            {opened.rows.slice(0, PREVIEW).map((row, index) => (
              <li key={index}>{file.line(row)}</li>
            ))}
            {opened.rows.length > PREVIEW && <li>…</li>}
          </ul>
          <div className="studio-form-buttons">
            <button
              type="button"
              className="studio-button"
              disabled={!count}
              onClick={() => {
                onImport(merged.list, count);
                setOpened(undefined);
              }}
            >
              {t.count("studio.vocab.file.take", count)}
            </button>
            <button
              type="button"
              className="studio-button secondary"
              onClick={() => setOpened(undefined)}
            >
              {t("studio.common.cancel")}
            </button>
          </div>
        </section>
      )}
    </>
  );
  return { tools, card };
}
