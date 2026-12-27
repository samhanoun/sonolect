import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Copy,
  FileDown,
  Mic,
  NotebookPen,
  Plus,
  Square,
  Tag,
  Trash2,
} from "lucide-react";
import { useT } from "../i18n";
import { countWords } from "../insights";
import { loadLibraryTags, useLibraryTags } from "../libraryTags";
import { localizeNativeMessage } from "../nativeMessages";
import { useNotesFolder } from "../notesFolder";
import { copyText } from "../pasteTarget";
import { saveTextFile } from "../saveTextFile";
import {
  notePreview,
  noteTitle,
  offerNoteField,
  useScratchpad,
  type Note,
} from "../scratchpad";
import { useDesktopStore } from "../store/appStore";
import { sameTag, tagCounts, tagsOf } from "../tags";
import { TagField } from "./StudioTags";
import { NotesFolderButton, NotesFolderCard } from "./StudioNotesFolder";

/** How many are listed at once: each letter that is typed draws them. */
const ROWS = 100;

/** Notes to write or dictate into, kept on this computer. */
export function StudioScratchpad() {
  const t = useT();
  const { notes, open, loaded, error, deleted } = useScratchpad();
  const { load, add, select, remove, undoRemove, forgetRemoved, flush } =
    useScratchpad.getState();
  const [message, setMessage] = useState("");
  const [drawn, setDrawn] = useState(ROWS);
  /** Set when a note was asked for: the user wants to write in it. */
  const focusNext = useRef(false);
  const note = notes.find(({ id }) => id === open);
  /** Only the notes with this tag are listed. */
  const [onlyTag, setOnlyTag] = useState<string>();
  const tags = tagCounts(notes);
  const only = tags.find(({ tag }) => onlyTag && sameTag(tag, onlyTag))?.tag;
  const listed = only
    ? notes.filter((one) => tagsOf(one).some((tag) => sameTag(tag, only)))
    : notes;

  useEffect(() => {
    void load();
    const saveNow = () => void flush();
    window.addEventListener("pagehide", saveNow);
    document.addEventListener("visibilitychange", saveNow);
    return () => {
      window.removeEventListener("pagehide", saveNow);
      document.removeEventListener("visibilitychange", saveNow);
      void flush();
      forgetRemoved();
    };
  }, [load, flush, forgetRemoved]);

  // Notes that come with a folder have no tags yet: they would not be seen.
  const brought = useNotesFolder(
    (state) => state.step === "over" && state.added.length > 0,
  );
  useEffect(() => {
    if (brought) setOnlyTag(undefined);
  }, [brought]);

  const choose = (id: string) => {
    focusNext.current = true;
    setMessage("");
    select(id);
  };
  const problem = error && localizeNativeMessage(error, t);
  return (
    <div className="studio-page">
      <div className="studio-page-heading">
        <div>
          <p className="studio-eyebrow">{t("studio.notes.eyebrow")}</p>
          <h1>{t("studio.notes.title")}</h1>
          <p>{t("studio.notes.subtitle")}</p>
        </div>
        <div className="studio-form-buttons">
          <NotesFolderButton />
          <button
            type="button"
            className="studio-button"
            onClick={() => {
              setOnlyTag(undefined);
              choose(add());
            }}
          >
            <Plus size={15} aria-hidden="true" />
            {t("studio.notes.new")}
          </button>
        </div>
      </div>
      <NotesFolderCard />
      {(problem || message) && (
        <p className="studio-notice" role="status">
          {problem ? t("studio.notes.problem", { detail: problem }) : message}
        </p>
      )}
      {deleted && (
        <div className="studio-notice studio-library-note-undo" role="status">
          <span>
            {t("studio.notes.deleted", {
              name: noteTitle(deleted.text),
            })}
          </span>
          <button
            type="button"
            className="studio-button secondary"
            onClick={() => {
              focusNext.current = true;
              undoRemove();
            }}
          >
            {t("studio.common.undo")}
          </button>
        </div>
      )}
      {note ? (
        <div className="studio-library-notes">
          <nav aria-label={t("studio.notes.list")}>
            {tags.length > 0 && (
              <div
                className="studio-tag-pills studio-notes-tags"
                role="group"
                aria-label={t("studio.tags.title")}
              >
                {tags.map(({ tag }) => (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={tag === only}
                    onClick={() => {
                      const next = tag === only ? undefined : tag;
                      setOnlyTag(next);
                      const first = notes.find((one) =>
                        tagsOf(one).some((own) => next && sameTag(own, next)),
                      );
                      // The open note is one of those that are listed.
                      if (
                        first &&
                        !tagsOf(note).some((own) => sameTag(own, tag))
                      )
                        select(first.id);
                    }}
                  >
                    <span dir="auto">{tag}</span>
                  </button>
                ))}
              </div>
            )}
            <ul>
              {listed.slice(0, drawn).map((one) => (
                <li key={one.id}>
                  <button
                    type="button"
                    aria-current={one.id === open ? "true" : undefined}
                    onClick={() => choose(one.id)}
                  >
                    <strong dir="auto">
                      {noteTitle(one.text) || t("studio.notes.untitled")}
                    </strong>
                    <span dir="auto">{notePreview(one.text)}</span>
                    <small>
                      {new Date(one.updatedAtMs).toLocaleDateString(t.locale, {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </small>
                  </button>
                </li>
              ))}
              {listed.length > drawn && (
                <li>
                  <button
                    type="button"
                    onClick={() => setDrawn(drawn + ROWS * 4)}
                  >
                    {t("studio.vocab.more", { count: listed.length - drawn })}
                  </button>
                </li>
              )}
            </ul>
          </nav>
          <NoteEditor
            // Each note has its own undo history.
            key={note.id}
            note={note}
            focusNext={focusNext}
            say={setMessage}
            onDelete={() => {
              setMessage("");
              void remove(note.id);
            }}
          />
        </div>
      ) : (
        loaded && (
          <div className="studio-empty">
            <NotebookPen size={38} aria-hidden="true" />
            <h3>{t("studio.notes.emptyTitle")}</h3>
            <p>{t("studio.notes.emptyBody")}</p>
          </div>
        )
      )}
    </div>
  );
}

/** The tags of a note, and where they are written. */
function NoteTags({ note }: { note: Note }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const notes = useScratchpad((state) => state.notes);
  const captures = useLibraryTags((state) => state.captures);
  useEffect(() => {
    if (open) void loadLibraryTags();
  }, [open]);
  const all = useMemo(() => tagCounts(notes, captures), [notes, captures]);
  const tags = tagsOf(note);
  const { tag } = useScratchpad.getState();
  if (open)
    return (
      <TagField
        have={tags}
        all={all}
        onAdd={(one) => void tag(note.id, [...tags, one])}
        onRemove={(one) =>
          void tag(
            note.id,
            tags.filter((own) => !sameTag(own, one)),
          )
        }
        onClose={() => {
          setOpen(false);
          requestAnimationFrame(() => button.current?.focus());
        }}
      />
    );
  return (
    <div className="studio-notes-own-tags">
      {tags.map((one) => (
        <span key={one} className="studio-tag-plain" dir="auto">
          #{one}
        </span>
      ))}
      <button
        ref={button}
        type="button"
        className="studio-link muted"
        onClick={() => setOpen(true)}
      >
        <Tag size={13} aria-hidden="true" />
        {t(tags.length ? "studio.tags.change" : "studio.tags.addFirst")}
      </button>
    </div>
  );
}

/** How much of the note a dictation gets to see, to go on from it. */
const CONTEXT = 400;

function NoteEditor({
  note,
  focusNext,
  say,
  onDelete,
}: {
  note: Note;
  focusNext: { current: boolean };
  say: (message: string) => void;
  onDelete: () => void;
}) {
  const t = useT();
  const { id, text } = note;
  const area = useRef<HTMLTextAreaElement>(null);
  /**
   * Where the cursor goes once the text is drawn: after a dictation that was
   * put in, and at the end of a note that is opened. A web view starts at the
   * top, and the next dictation would go in before the rest.
   */
  const cursorNext = useRef<number | undefined>(text.length);
  const capturing = useDesktopStore(
    ({ recordingState }) =>
      recordingState === "recording" ||
      recordingState === "requesting-permission",
  );
  const transcribing = useDesktopStore(
    ({ recordingState }) => recordingState === "uploading",
  );
  const { write } = useScratchpad.getState();

  useEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    area.current?.focus();
  });
  useLayoutEffect(() => {
    const at = cursorNext.current;
    if (at === undefined) return;
    cursorNext.current = undefined;
    area.current?.setSelectionRange(at, at);
  }, [text]);

  useEffect(() => {
    /** Puts a dictation where the cursor is, or was when the user left. */
    const insert = (spoken: string, cursorAt = spoken.length) => {
      const field = area.current;
      const scratchpad = useScratchpad.getState();
      const kept = scratchpad.notes.find((one) => one.id === id);
      if (!kept) {
        // Deleted while the user spoke: the words are not lost with it.
        scratchpad.add(spoken);
        return;
      }
      if (!field) {
        const gap = !kept.text || /\s$/.test(kept.text) ? "" : " ";
        scratchpad.write(id, `${kept.text}${gap}${spoken}`);
        return;
      }
      // The buttons beside it may have the focus. The cursor stayed.
      field.focus();
      // This way Ctrl+Z takes it out again. Not every web view has it.
      if (document.execCommand("insertText", false, spoken)) {
        const at = field.selectionStart - spoken.length + cursorAt;
        if (cursorAt < spoken.length) {
          field.setSelectionRange(at, at);
          cursorNext.current = at;
        }
        return;
      }
      const { value, selectionStart, selectionEnd } = field;
      cursorNext.current = selectionStart + cursorAt;
      scratchpad.write(
        id,
        value.slice(0, selectionStart) + spoken + value.slice(selectionEnd),
      );
    };
    return offerNoteField({
      hasFocus: () =>
        document.hasFocus() && document.activeElement === area.current,
      cursor: () => {
        const { value, selectionStart, selectionEnd } = area.current ?? {
          value: "",
          selectionStart: 0,
          selectionEnd: 0,
        };
        return {
          before: value.slice(
            Math.max(0, selectionStart - CONTEXT),
            selectionStart,
          ),
          selected: value.slice(selectionStart, selectionEnd),
          after: value.slice(selectionEnd, selectionEnd + CONTEXT),
          oneLine: false,
        };
      },
      insert,
    });
  }, [id]);

  const dictate = () => {
    // The dictation goes to the field that has the focus.
    area.current?.focus();
    useDesktopStore.getState().toggleRecording("bubble");
  };
  const empty = !text.trim();
  return (
    <section
      className="studio-library-editor"
      aria-label={t("studio.notes.editor")}
    >
      <textarea
        ref={area}
        dir="auto"
        value={text}
        aria-label={t("studio.notes.text")}
        placeholder={t("studio.notes.placeholder")}
        onChange={(event) => write(id, event.target.value)}
      />
      <div className="studio-library-editor-bar">
        <button
          type="button"
          className="studio-button secondary"
          disabled={transcribing}
          // A click leaves the cursor where it is.
          onMouseDown={(event) => event.preventDefault()}
          onClick={dictate}
        >
          {capturing ? (
            <Square size={14} aria-hidden="true" />
          ) : (
            <Mic size={14} aria-hidden="true" />
          )}
          {transcribing
            ? t("studio.library.transcribing")
            : t(capturing ? "studio.notes.stop" : "studio.notes.dictate")}
        </button>
        <button
          type="button"
          className="studio-button ghost"
          disabled={empty}
          onClick={() =>
            void copyText(text).then((copied) =>
              say(
                t(
                  copied ? "studio.notes.copied" : "studio.library.copyBlocked",
                ),
              ),
            )
          }
        >
          <Copy size={14} aria-hidden="true" />
          {t("studio.common.copy")}
        </button>
        <button
          type="button"
          className="studio-button ghost"
          disabled={empty}
          onClick={() =>
            saveTextFile("sonolect-note.txt", text, "text/plain;charset=utf-8")
          }
        >
          <FileDown size={14} aria-hidden="true" />
          {t("studio.notes.saveFile")}
        </button>
        <button
          type="button"
          className="studio-button ghost"
          onClick={onDelete}
        >
          <Trash2 size={14} aria-hidden="true" />
          {t("studio.common.delete")}
        </button>
        <span>{t.count("studio.notes.words", countWords(text))}</span>
      </div>
      <NoteTags note={note} />
      <p className="studio-library-editor-hint">{t("studio.notes.kept")}</p>
    </section>
  );
}
