import { useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { ArrowRight, Download, Search, Upload } from "lucide-react";
import type { RowState } from "../dictionaryForms";
import { saveTextFile } from "../saveTextFile";
import { useT, type LocaleKeys, type Translator } from "../i18n";
import { useImportDialog, type ImportKind } from "../importAsked";
import {
  LARGEST_FILE,
  decodeText,
  type Columns,
  type Merged,
  type ReadOptions,
  type ReadRows,
} from "../vocabularyFile";
import "../styles/words.css";

/** How many lines of a file are drawn at once. */
const ROWS = 50;
/** From this many on they can be searched. */
const SEARCH_FROM = 12;

export type FileOf<Row, Item> = {
  kind: ImportKind;
  /** Its name when saved, and its kind. */
  filename: string;
  mimeType: string;
  /** What can be opened. */
  accept: string;
  write: (list: readonly Item[]) => string;
  read: (content: string, options: ReadOptions) => ReadRows<Row>;
  merge: (list: readonly Item[], rows: readonly Row[]) => Merged<Item>;
  /** What a line gives: what is said or heard, and what is written. */
  line: (row: Row) => { from: string; to: string };
  /** What to read before these lines are taken, if anything. */
  warning?: (rows: readonly Row[], t: Translator) => string;
  /** What the two columns of a table are for. */
  columns: { first: LocaleKeys; second: LocaleKeys; optional: boolean };
};

const STATES: Record<RowState, LocaleKeys> = {
  new: "studio.vocab.file.state.new",
  changed: "studio.vocab.file.state.changed",
  same: "studio.vocab.file.state.same",
  left: "studio.vocab.file.state.left",
};
const isTaken = (state: RowState | undefined) =>
  state === "new" || state === "changed";

type Opened = { name: string; content: string };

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
  useImportDialog(file.kind, input);
  const [opened, setOpened] = useState<Opened>();
  const [problem, setProblem] = useState("");
  const open = async (chosen: File) => {
    setOpened(undefined);
    setProblem("");
    try {
      if (chosen.size > LARGEST_FILE)
        return setProblem(t("studio.vocab.file.tooLarge"));
      const content = decodeText(new Uint8Array(await chosen.arrayBuffer()));
      const { rows, table } = file.read(content, {});
      // Another column of a table may hold the words.
      if (rows.length || table) setOpened({ name: chosen.name, content });
      else setProblem(t("studio.vocab.file.nothing", { name: chosen.name }));
    } catch {
      setProblem(t("studio.vocab.file.unreadable", { name: chosen.name }));
    }
  };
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
      {opened && (
        <FilePreview
          key={`${opened.name}\n${opened.content.length}`}
          file={file}
          list={list}
          opened={opened}
          onClose={() => setOpened(undefined)}
          onImport={(next, count) => {
            onImport(next, count);
            setOpened(undefined);
          }}
        />
      )}
    </>
  );
  return { tools, card };
}

/** What a file would change, line by line, before anything is changed. */
function FilePreview<Row, Item>({
  file,
  list,
  opened,
  onImport,
  onClose,
}: {
  file: FileOf<Row, Item>;
  list: readonly Item[];
  opened: Opened;
  onImport: (list: Item[], count: number) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [columns, setColumns] = useState<Columns>();
  const [keepTags, setKeepTags] = useState(false);
  /** The lines the user does not want, by their place in the file. */
  const [off, setOff] = useState<ReadonlySet<number>>(new Set());
  const [query, setQuery] = useState("");
  const [drawn, setDrawn] = useState(ROWS);
  const wanted = useDeferredValue(query).trim().toLocaleLowerCase();

  const read = useMemo(
    () => file.read(opened.content, { columns, keepTags }),
    [file, opened, columns, keepTags],
  );
  const whole = useMemo(
    () => file.merge(list, read.rows),
    [file, list, read.rows],
  );
  const taken = useMemo(
    () =>
      off.size
        ? file.merge(
            list,
            read.rows.filter((_, place) => !off.has(place)),
          )
        : whole,
    [file, list, read.rows, whole, off],
  );
  const lines = useMemo(() => {
    const all = read.rows.map((row, place) => ({
      ...file.line(row),
      place,
      state: whole.states[place] ?? "same",
    }));
    // What changes nothing comes last: there may be hundreds.
    return [
      ...all.filter(({ state }) => isTaken(state)),
      ...all.filter(({ state }) => !isTaken(state)),
    ];
  }, [file, read.rows, whole]);
  const found = wanted
    ? lines.filter(({ from, to }) =>
        `${from}\n${to}`.toLocaleLowerCase().includes(wanted),
      )
    : lines;
  const choosable = found.filter(({ state }) => isTaken(state));
  const count = taken.added + taken.changed;
  const warning = useMemo(
    () =>
      file.warning?.(
        read.rows.filter(
          (_, place) => isTaken(whole.states[place]) && !off.has(place),
        ),
        t,
      ),
    [file, read.rows, whole, off, t],
  );

  const tick = (places: number[], on: boolean) => {
    const next = new Set(off);
    for (const place of places) {
      if (on) next.delete(place);
      else next.add(place);
    }
    setOff(next);
  };
  const readAgain = (change: () => void) => {
    // The lines are others now.
    setOff(new Set());
    setDrawn(ROWS);
    change();
  };
  return (
    <section
      className="studio-card studio-vocabulary-file"
      aria-label={opened.name}
    >
      <h3>{opened.name}</h3>
      <p role="status">
        {[
          t.count("studio.vocab.file.new", whole.added),
          whole.changed && t.count("studio.vocab.file.changed", whole.changed),
          whole.same && t.count("studio.vocab.file.same", whole.same),
          read.skipped && t.count("studio.vocab.file.skipped", read.skipped),
          whole.left && t.count("studio.vocab.file.left", whole.left),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {read.table && (
        <TableColumns
          names={file.columns}
          table={read.table}
          onChange={(next) => readAgain(() => setColumns(next))}
        />
      )}
      {read.formatted && (
        <label className="words-check">
          <input
            type="checkbox"
            checked={!keepTags}
            onChange={(event) => {
              const { checked } = event.target;
              readAgain(() => setKeepTags(!checked));
            }}
          />
          {t("studio.vocab.file.plain")}
        </label>
      )}
      {lines.length > 0 && (
        <div className="words-preview-tools">
          <label className="words-check">
            <input
              type="checkbox"
              disabled={!choosable.length}
              checked={
                choosable.length > 0 &&
                choosable.every(({ place }) => !off.has(place))
              }
              onChange={(event) =>
                tick(
                  choosable.map(({ place }) => place),
                  event.target.checked,
                )
              }
            />
            {t.count("studio.vocab.file.tickAll", choosable.length)}
          </label>
          {lines.length >= SEARCH_FROM && (
            <label className="studio-vocabulary-search">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setDrawn(ROWS);
                }}
                aria-label={t("studio.vocab.file.search")}
                placeholder={t("studio.vocab.file.search")}
              />
            </label>
          )}
        </div>
      )}
      <ul className="words-preview">
        {found.slice(0, drawn).map(({ from, to, place, state }) => (
          <li key={place} className={isTaken(state) ? "" : "unchanged"}>
            <label>
              <input
                type="checkbox"
                disabled={!isTaken(state)}
                checked={isTaken(state) && !off.has(place)}
                onChange={(event) => tick([place], event.target.checked)}
              />
              <span className="words-preview-text">
                {from && (
                  <>
                    <span>{from}</span>
                    <ArrowRight size={12} aria-hidden="true" />
                  </>
                )}
                <strong>{to}</strong>
              </span>
              <span className={`words-state ${state}`}>{t(STATES[state])}</span>
            </label>
          </li>
        ))}
        {!found.length && (
          <li className="words-preview-none">
            {t(
              lines.length ? "studio.vocab.noMatch" : "studio.vocab.file.empty",
            )}
          </li>
        )}
      </ul>
      {found.length > drawn && (
        <button
          type="button"
          className="studio-button ghost"
          onClick={() => setDrawn(drawn + ROWS * 4)}
        >
          {t("studio.vocab.more", { count: found.length - drawn })}
        </button>
      )}
      {warning && <p className="studio-notice">{warning}</p>}
      <div className="studio-form-buttons">
        <button
          type="button"
          className="studio-button"
          disabled={!count}
          onClick={() => onImport(taken.list, count)}
        >
          {t.count("studio.vocab.file.take", count)}
        </button>
        <button
          type="button"
          className="studio-button secondary"
          onClick={onClose}
        >
          {t("studio.common.cancel")}
        </button>
      </div>
    </section>
  );
}

/** Which column of a table holds what. */
function TableColumns({
  names,
  table: { cells, width, columns },
  onChange,
}: {
  names: FileOf<unknown, unknown>["columns"];
  table: NonNullable<ReadRows<unknown>["table"]>;
  onChange: (columns: Columns) => void;
}) {
  const t = useT();
  const first = useId();
  const second = useId();
  const { heading } = columns;
  /** By its name, or by the first thing in it. */
  const called = (column: number) => {
    const text = cells.find((row) => row[column])?.[column] ?? "";
    return t(
      heading ? "studio.vocab.file.columnNamed" : "studio.vocab.file.columnOf",
      {
        number: column + 1,
        text: text.length > 32 ? `${text.slice(0, 32)}…` : text,
      },
    );
  };
  const options = Array.from({ length: width }, (_, column) => (
    <option key={column} value={column}>
      {called(column)}
    </option>
  ));
  return (
    <div className="words-columns">
      <div>
        <label htmlFor={first}>{t(names.first)}</label>
        <select
          id={first}
          value={columns.first}
          onChange={({ target }) => {
            const chosen = Number(target.value);
            onChange({
              ...columns,
              first: chosen,
              // Both at once would say the same thing twice.
              second:
                columns.second === chosen ? columns.first : columns.second,
            });
          }}
        >
          {options}
        </select>
      </div>
      <div>
        <label htmlFor={second}>{t(names.second)}</label>
        <select
          id={second}
          value={columns.second ?? ""}
          onChange={({ target }) => {
            const chosen = target.value ? Number(target.value) : undefined;
            onChange({
              ...columns,
              second: chosen,
              first:
                columns.first === chosen
                  ? (columns.second ?? (chosen ? 0 : 1))
                  : columns.first,
            });
          }}
        >
          {(names.optional || columns.second === undefined) && (
            <option value="">{t("studio.vocab.file.noColumn")}</option>
          )}
          {options}
        </select>
      </div>
      <label className="words-check">
        <input
          type="checkbox"
          checked={heading}
          onChange={(event) =>
            onChange({ ...columns, heading: event.target.checked })
          }
        />
        {t("studio.vocab.file.heading")}
      </label>
    </div>
  );
}
