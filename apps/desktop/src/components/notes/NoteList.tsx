import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { useT } from "../../i18n";
import { excerpt, searchTerms } from "../../libraryView";
import { findNotes } from "../../noteSearch";
import { noteInList, type Note } from "../../scratchpad";
import { sameTag, tagCounts } from "../../tags";
import { Highlighted } from "../Highlighted";
import "../../styles/tags.css";

/** From here on, a list is worth searching. */
const WORTH_SEARCHING = 2;
/** How many are listed at once. */
const ROWS = 100;
/** About as much as the two lines show. */
const EXCERPT = 90;

/** What the list shows: a search, and one tag. */
export function useNoteFilter(notes: readonly Note[]) {
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string>();
  const tags = tagCounts(notes);
  // One that no note has any more hides nothing.
  const tag = tags.find((one) => chosen && sameTag(one.tag, chosen))?.tag;
  const clear = useCallback(() => {
    setQuery("");
    setChosen(undefined);
  }, []);
  return {
    query,
    setQuery,
    tags,
    tag,
    setTag: setChosen,
    shown: findNotes(notes, query, tag),
    clear,
  };
}

/** Drawn again only when it changes, and not with each key in another note. */
const NoteLine = memo(function NoteLine({
  note,
  isOpen,
  terms,
  onOpen,
}: {
  note: Note;
  isOpen: boolean;
  terms: readonly string[];
  onOpen: (id: string) => void;
}) {
  const t = useT();
  const [title, rest] = noteInList(note, terms.length > 0);
  return (
    <li>
      <button
        type="button"
        aria-current={isOpen ? "true" : undefined}
        onClick={() => onOpen(note.id)}
      >
        <strong dir="auto">
          <Highlighted
            text={title || t("studio.notes.untitled")}
            terms={terms}
          />
        </strong>
        <span dir="auto">
          <Highlighted
            text={excerpt(rest, terms, EXCERPT).text}
            terms={terms}
          />
        </span>
        <small>
          {new Date(note.updatedAtMs).toLocaleDateString(t.locale, {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </small>
      </button>
    </li>
  );
});

/** The notes, with a search and their tags. */
export function NoteList({
  notes,
  open,
  filter: { query, setQuery, tags, tag, setTag, shown },
  search,
  onOpen,
  onTag,
}: {
  notes: readonly Note[];
  open: string | undefined;
  filter: ReturnType<typeof useNoteFilter>;
  search?: RefObject<HTMLInputElement | null>;
  /** The same function each time, or every line is drawn again. */
  onOpen: (id: string) => void;
  /** Another tag was chosen, or none. */
  onTag?: (tag: string | undefined) => void;
}) {
  const t = useT();
  const list = useRef<HTMLUListElement>(null);
  const terms = useMemo(() => searchTerms(query), [query]);
  const [drawn, setDrawn] = useState(ROWS);
  const more = useRef(0);
  useEffect(() => {
    // The button that was pressed is far down now, or gone.
    if (more.current)
      list.current?.querySelectorAll("button")[more.current]?.focus();
    more.current = 0;
  }, [drawn]);
  const move = (event: KeyboardEvent, to: number) => {
    const buttons = [...(list.current?.querySelectorAll("button") ?? [])];
    const next = buttons[Math.max(0, Math.min(to, buttons.length - 1))];
    if (!next) return;
    event.preventDefault();
    next.focus();
  };
  return (
    <nav className="studio-note-list" aria-label={t("studio.notes.list")}>
      {(notes.length >= WORTH_SEARCHING || query) && (
        <input
          ref={search}
          type="search"
          dir="auto"
          value={query}
          aria-label={t("studio.notes.search")}
          placeholder={t("studio.notes.searchHint")}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "ArrowDown") move(event, 0);
            else if (event.key === "Enter" && query.trim() && shown[0]) {
              event.preventDefault();
              onOpen(shown[0].id);
            } else if (event.key === "Escape" && query) {
              // The next one is for the window.
              event.preventDefault();
              event.stopPropagation();
              setQuery("");
            }
          }}
        />
      )}
      {tags.length > 0 && (
        <div
          className="studio-tag-pills studio-notes-tags"
          role="group"
          aria-label={t("studio.tags.title")}
        >
          {tags.map((one) => (
            <button
              key={one.tag}
              type="button"
              aria-pressed={one.tag === tag}
              onClick={() => {
                const next = one.tag === tag ? undefined : one.tag;
                setTag(next);
                onTag?.(next);
              }}
            >
              <span dir="auto">{one.tag}</span>
            </button>
          ))}
        </div>
      )}
      {shown.length > 0 ? (
        <ul
          ref={list}
          onKeyDown={(event) => {
            const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
            if (!step) return;
            const at = [
              ...(list.current?.querySelectorAll("button") ?? []),
            ].indexOf(document.activeElement as HTMLButtonElement);
            if (at + step < 0 && search?.current) {
              event.preventDefault();
              search.current.focus();
            } else move(event, at + step);
          }}
        >
          {shown.slice(0, drawn).map((one) => (
            <NoteLine
              key={one.id}
              note={one}
              isOpen={one.id === open}
              terms={terms}
              onOpen={onOpen}
            />
          ))}
          {shown.length > drawn && (
            <li>
              <button
                type="button"
                onClick={() => {
                  more.current = drawn;
                  setDrawn(drawn + ROWS * 4);
                }}
              >
                {t("studio.vocab.more", { count: shown.length - drawn })}
              </button>
            </li>
          )}
        </ul>
      ) : (
        <p className="studio-note-none" role="status">
          {t("studio.notes.noMatch")}
        </p>
      )}
    </nav>
  );
}
