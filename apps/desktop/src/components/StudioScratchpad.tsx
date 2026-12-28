import { useCallback, useEffect, useRef, useState } from "react";
import {
  AppWindow,
  Copy,
  FileDown,
  History,
  NotebookPen,
  Plus,
  Trash2,
} from "lucide-react";
import { isTauriRuntime } from "../desktopNative";
import { useDictationSettings } from "../dictationSettings";
import { useT } from "../i18n";
import { countWords } from "../insights";
import { localizeNativeMessage } from "../nativeMessages";
import { findNotes } from "../noteSearch";
import { useNotesFolder } from "../notesFolder";
import { hearingOf } from "../notesWindow";
import { showNotes } from "../notesWindowBridge";
import { copyText } from "../pasteTarget";
import { saveTextFile } from "../saveTextFile";
import {
  dictateInto,
  noteTitle,
  offerNoteField,
  useScratchpad,
  type Note,
} from "../scratchpad";
import { useDesktopStore } from "../store/appStore";
import { DictateButton } from "./notes/DictateButton";
import { NoteList, useNoteFilter } from "./notes/NoteList";
import { NoteTags } from "./notes/NoteTags";
import { NoteText, undoKeys, type NoteTextHandle } from "./notes/NoteText";
import { NoteVersions, versionDate } from "./notes/NoteVersions";
import { NotesFolderButton, NotesFolderCard } from "./StudioNotesFolder";
import "../styles/notes.css";

/** Notes to write or dictate into, kept on this computer. */
export function StudioScratchpad() {
  const t = useT();
  const { notes, open, loaded, error, deleted } = useScratchpad();
  const { load, add, select, remove, undoRemove, forgetRemoved, flush } =
    useScratchpad.getState();
  const [message, setMessage] = useState("");
  /** Set when a note was asked for: the user wants to write in it. */
  const focusNext = useRef(false);
  const note = notes.find(({ id }) => id === open);
  const filter = useNoteFilter(notes);
  const { clear: clearFilter } = filter;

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
    if (brought) clearFilter();
  }, [brought, clearFilter]);

  const choose = useCallback(
    (id: string) => {
      focusNext.current = true;
      setMessage("");
      select(id);
    },
    [select],
  );
  const problem = error && localizeNativeMessage(error, t);
  return (
    <div className="studio-page">
      <div className="studio-page-heading">
        <div>
          <p className="studio-eyebrow">{t("studio.notes.eyebrow")}</p>
          <h1>{t("studio.notes.title")}</h1>
          <p>{t("studio.notes.subtitle")}</p>
        </div>
        <div className="studio-notes-actions">
          <NotesFolderButton />
          {isTauriRuntime() && (
            <button
              type="button"
              className="studio-button secondary"
              onClick={showNotes}
            >
              <AppWindow size={15} aria-hidden="true" />
              {t("studio.notes.openWindow")}
            </button>
          )}
          <button
            type="button"
            className="studio-button"
            onClick={() => {
              filter.clear();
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
          <NoteList
            notes={notes}
            open={open}
            filter={filter}
            onOpen={choose}
            onTag={(tag) => {
              if (!tag) return;
              // The open note is one of those that are listed.
              const listed = findNotes(notes, filter.query, tag);
              const [first] = listed;
              if (first && !listed.some(({ id }) => id === note.id))
                select(first.id);
            }}
          />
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
  const field = useRef<NoteTextHandle>(null);
  const [versions, setVersions] = useState(false);
  const hearing = useDesktopStore(({ recordingState }) =>
    hearingOf(recordingState),
  );
  const keeps = useDictationSettings(
    ({ keepDictations }) => keepDictations !== "nothing",
  );

  useEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    field.current?.focus();
  });
  useEffect(
    () =>
      offerNoteField({
        hasFocus: () => field.current?.hasFocus() ?? false,
        cursor: () =>
          field.current?.cursor() ?? {
            before: "",
            selected: "",
            after: "",
            oneLine: false,
          },
        insert: (spoken, cursorAt) => {
          const isThere = useScratchpad
            .getState()
            .notes.some((one) => one.id === id);
          // The user went to another note, or deleted this one.
          if (field.current && isThere) {
            setVersions(false);
            field.current.insert(spoken, cursorAt);
          } else void dictateInto(id, spoken);
        },
      }),
    [id],
  );

  const empty = !text.trim();
  const writeAgain = () => {
    setVersions(false);
    field.current?.focus();
  };
  return (
    <section
      className="studio-library-editor"
      aria-label={t("studio.notes.editor")}
    >
      <NoteText
        note={note}
        handle={field}
        say={say}
        tools={
          <button
            type="button"
            className="studio-note-tool with-name"
            aria-pressed={versions}
            onClick={() => (versions ? writeAgain() : setVersions(true))}
          >
            <History size={16} aria-hidden="true" />
            <span>{t("studio.notes.versions")}</span>
          </button>
        }
        instead={
          versions && (
            <NoteVersions
              note={note}
              keeps={keeps}
              onClose={writeAgain}
              onBack={({ atMs, text: before }) => {
                setVersions(false);
                // What is there now is kept too.
                void useScratchpad
                  .getState()
                  .beginStep(id)
                  .then(() => {
                    // Another note was opened meanwhile.
                    if (!field.current) return;
                    field.current.replace(before);
                    say(
                      t("studio.notes.versions.done", {
                        date: versionDate(atMs, t),
                        keys: undoKeys(t),
                      }),
                    );
                  });
              }}
            />
          )
        }
      />
      <div className="studio-library-editor-bar">
        <DictateButton
          hearing={hearing}
          onPress={() => {
            // The dictation goes to the field that has the focus.
            writeAgain();
            useDesktopStore.getState().toggleRecording("bubble");
          }}
        />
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
