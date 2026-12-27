import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  GraduationCap,
  ListChecks,
  Pencil,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { useEntryAsked } from "../entryAsked";
import { useT } from "../i18n";
import { lightUp } from "../lightUp";

/** From this many entries on, the list can be searched. */
const SEARCH_FROM = 8;
/** Thousands of rows at once would make the page slow. */
const ROWS_AT_ONCE = 100;

export type ListedEntry = {
  id: string;
  first: string;
  second: string;
  starred?: boolean | undefined;
  /** Not from the user: it came from a correction. */
  learned?: boolean | undefined;
};

/** The words, or the snippets: to search, change, star and delete. */
export function StudioEntryList({
  title,
  entries,
  tools,
  onEdit,
  onRemove,
  onStar,
  starEffect,
}: {
  title: string;
  /** In the order they were added. */
  entries: ListedEntry[];
  /** Buttons beside the title. */
  tools?: ReactNode;
  onEdit: (id: string) => void;
  onRemove: (ids: string[]) => void;
  onStar?: (id: string) => void;
  /** What a star does: not every speech model is told of the words. */
  starEffect?: string;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState(ROWS_AT_ONCE);
  /** The ticked ones, while several are being chosen. */
  const [chosen, setChosen] = useState<ReadonlySet<string>>();
  const learned = entries.filter((entry) => entry.learned);
  const [onlyLearned, setOnlyLearned] = useState(false);
  // With the last of them gone, so is the button that shows the others.
  const narrowed = onlyLearned && learned.length > 0;
  const among = narrowed ? learned : entries;
  const wanted = query.trim().toLocaleLowerCase();
  const found = wanted
    ? among.filter((entry) =>
        `${entry.first}\n${entry.second}`.toLocaleLowerCase().includes(wanted),
      )
    : among;
  // The starred, then the newest: it is the one just added.
  const newest = [...found].reverse();
  const shown = [
    ...newest.filter((entry) => entry.starred),
    ...newest.filter((entry) => !entry.starred),
  ];
  const ticked = shown.filter((entry) => chosen?.has(entry.id));
  // The command palette opened the page for one of them.
  const asked = useEntryAsked((state) => state.id);
  const list = useRef<HTMLElement>(null);
  const place = shown.findIndex(({ id }) => id === asked);
  useEffect(() => {
    if (place < 0) {
      // The search of this list, or the choice, may be what hides it.
      if ((query || narrowed) && entries.some(({ id }) => id === asked)) {
        setQuery("");
        setOnlyLearned(false);
      }
      return;
    }
    if (place >= rows) {
      setRows(place + 1);
      return;
    }
    useEntryAsked.setState({ id: null });
    const row = list.current?.querySelector<HTMLElement>(
      `[data-entry="${CSS.escape(shown[place]!.id)}"]`,
    );
    if (!row) return;
    row.scrollIntoView({ block: "center" });
    row.querySelector("button")?.focus({ preventScroll: true });
    lightUp(row);
  });
  const tick = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
  };
  return (
    <>
      <div className="studio-section-heading">
        <h2>{title}</h2>
        <div className="studio-vocabulary-tools">
          <span className="studio-count">
            {t.count("studio.vocab.count", entries.length)}
          </span>
          {tools}
          {learned.length > 0 && (
            <button
              type="button"
              className="studio-button secondary"
              aria-pressed={narrowed}
              onClick={() => setOnlyLearned(!narrowed)}
            >
              <GraduationCap size={14} aria-hidden="true" />
              {t("studio.vocab.onlyLearned", { count: learned.length })}
            </button>
          )}
          {entries.length > 1 && (
            <button
              type="button"
              className="studio-button secondary"
              aria-pressed={chosen !== undefined}
              onClick={() => setChosen(chosen ? undefined : new Set())}
            >
              <ListChecks size={14} aria-hidden="true" />
              {t("studio.vocab.select")}
            </button>
          )}
        </div>
      </div>
      {entries.length ? (
        <section className="studio-card" ref={list}>
          {entries.length >= SEARCH_FROM && (
            <label className="studio-vocabulary-search">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={t("studio.vocab.search")}
                placeholder={t("studio.vocab.search")}
              />
            </label>
          )}
          {chosen && (
            <div className="studio-vocabulary-chosen">
              <label>
                <input
                  type="checkbox"
                  checked={shown.length > 0 && ticked.length === shown.length}
                  onChange={(event) =>
                    setChosen(
                      new Set(
                        event.target.checked ? shown.map(({ id }) => id) : [],
                      ),
                    )
                  }
                />
                {t.count("studio.vocab.selectAll", shown.length)}
              </label>
              <button
                type="button"
                className="studio-button danger"
                disabled={!ticked.length}
                onClick={() => {
                  onRemove(ticked.map(({ id }) => id));
                  setChosen(undefined);
                }}
              >
                <Trash2 size={14} aria-hidden="true" />
                {t.count("studio.vocab.deleteSelected", ticked.length)}
              </button>
            </div>
          )}
          {shown.slice(0, rows).map((entry) => (
            <div
              className="studio-vocabulary-row"
              key={entry.id}
              data-entry={entry.id}
            >
              {chosen ? (
                <input
                  type="checkbox"
                  aria-label={entry.first}
                  checked={chosen.has(entry.id)}
                  onChange={() => tick(entry.id)}
                />
              ) : (
                onStar && (
                  <button
                    type="button"
                    className="studio-icon-button studio-star"
                    aria-pressed={entry.starred === true}
                    aria-label={t("studio.vocab.star", { name: entry.first })}
                    title={starEffect}
                    onClick={() => onStar(entry.id)}
                  >
                    <Star size={14} />
                  </button>
                )
              )}
              <strong>{entry.first}</strong>
              <p>{entry.second}</p>
              {entry.learned && (
                <span
                  className="studio-learned"
                  role="img"
                  aria-label={t("studio.vocab.learned")}
                  title={t("studio.vocab.learned")}
                >
                  <GraduationCap size={14} aria-hidden="true" />
                </span>
              )}
              <button
                type="button"
                className="studio-icon-button"
                aria-label={t("studio.vocab.editLabel", { name: entry.first })}
                onClick={() => onEdit(entry.id)}
              >
                <Pencil size={14} />
              </button>
              <button
                type="button"
                className="studio-icon-button"
                aria-label={t("studio.vocab.deleteLabel", {
                  name: entry.first,
                })}
                onClick={() => onRemove([entry.id])}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {shown.length > rows && (
            <button
              type="button"
              className="studio-button secondary"
              onClick={() => setRows(rows + ROWS_AT_ONCE)}
            >
              {t("studio.vocab.more", { count: shown.length - rows })}
            </button>
          )}
          {!shown.length && (
            <p className="studio-muted">{t("studio.vocab.noMatch")}</p>
          )}
        </section>
      ) : (
        <div className="studio-empty compact">
          <p>{t("studio.vocab.empty")}</p>
        </div>
      )}
    </>
  );
}
