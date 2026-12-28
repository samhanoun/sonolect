import { useCallback, useEffect, useRef, useState } from "react";
import {
  Copy,
  History,
  PanelLeft,
  Pin,
  Plus,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { MAIN_WINDOW_LABEL } from "../dictationBubble";
import { isMacPlatform, isTauriRuntime } from "../desktopNative";
import { isSupportedLocale, setLocale, useT } from "../i18n";
import { localizeNativeMessage } from "../nativeMessages";
import {
  hideNotesWindow,
  NOTES_INSERT_EVENT,
  NOTES_OPENED_EVENT,
  NOTES_SAYS_EVENT,
  NOTES_STATE_EVENT,
  pinNotesWindow,
  type NotesInsert,
  type NotesSays,
  type NotesView,
} from "../notesWindow";
import { copyText } from "../pasteTarget";
import {
  dictateInto,
  followNotes,
  lastOpenNote,
  noteTitle,
  useScratchpad,
} from "../scratchpad";
import { dragWindow } from "../windowDrag";
import { DictateButton } from "./notes/DictateButton";
import { NoteList, useNoteFilter } from "./notes/NoteList";
import { NoteTags } from "./notes/NoteTags";
import {
  NoteText,
  undoKeys,
  withKey,
  type NoteTextHandle,
} from "./notes/NoteText";
import { NoteVersions, versionDate } from "./notes/NoteVersions";
import "../styles/notes.css";
import "../styles/readable.css";

/** How long it says that something was done. */
const NOTICE_MS = 5_000;
/** The main window hears where the cursor is this long after it moved. */
const CURSOR_MS = 40;

async function tell(what: NotesSays): Promise<void> {
  if (!isTauriRuntime()) return;
  const { emitTo } = await import("@tauri-apps/api/event");
  await emitTo(MAIN_WINDOW_LABEL, NOTES_SAYS_EVENT, what);
}

function IconButton({
  name,
  title = name,
  icon: Icon,
  onPress,
  pressed,
  disabled = false,
}: {
  name: string;
  title?: string;
  icon: LucideIcon;
  onPress: () => void;
  pressed?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="studio-note-tool"
      aria-label={name}
      title={title}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onPress}
    >
      <Icon size={16} aria-hidden="true" />
    </button>
  );
}

/** The page of the small window for notes. */
export default function NotesWindow() {
  const t = useT();
  const { notes, open, loaded, error, deleted } = useScratchpad();
  const { load, add, select, remove, undoRemove, forgetRemoved, flush } =
    useScratchpad.getState();
  const [view, setView] = useState<NotesView>();
  const [shows, setShows] = useState<"text" | "list" | "versions">("text");
  const [pinned, setPinned] = useState(false);
  const [notice, setNotice] = useState("");
  const text = useRef<NoteTextHandle>(null);
  const search = useRef<HTMLInputElement>(null);
  // One without a text is not worth a line, unless it is written in now.
  const listed = notes.filter(
    (one) => one.text.trim() !== "" || one.id === open,
  );
  const filter = useNoteFilter(listed);
  const note = notes.find(({ id }) => id === open);

  /** Asked for once more: what is shown gets the keyboard again. */
  const [wanted, setWanted] = useState(0);
  const go = useCallback((to: "text" | "list") => {
    setShows(to);
    setWanted((count) => count + 1);
  }, []);
  const write = useCallback(() => go("text"), [go]);
  const openList = useCallback(() => go("list"), [go]);
  useEffect(() => {
    if (shows === "text") text.current?.focus();
    else if (shows === "list")
      (
        search.current ??
        document.querySelector<HTMLElement>(".studio-note-list button")
      )?.focus();
    // Also when another note is open now.
  }, [wanted, shows, note?.id]);

  // There is always one to write in.
  useEffect(() => {
    if (loaded && !note) add();
  }, [loaded, note, add]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const newNote = useCallback(() => {
    forgetRemoved();
    add();
    write();
  }, [add, forgetRemoved, write]);
  const openNote = useCallback(
    (next: string) => {
      forgetRemoved();
      select(next);
      write();
    },
    [forgetRemoved, select, write],
  );
  const close = useCallback(() => {
    void flush();
    forgetRemoved();
    void hideNotesWindow().catch((reason: unknown) =>
      setNotice(localizeNativeMessage(String(reason), t)),
    );
  }, [flush, forgetRemoved, t]);

  useEffect(() => {
    let disposed = false;
    const stops: (() => void)[] = [];
    void (async () => {
      // From here on no change of the other window is missed.
      await followNotes();
      void load();
      if (!isTauriRuntime()) return;
      const { listen } = await import("@tauri-apps/api/event");
      stops.push(
        await listen<NotesView>(NOTES_STATE_EVENT, ({ payload }) => {
          // This window has settings of its own: it follows the main one.
          if (isSupportedLocale(payload.locale)) setLocale(payload.locale);
          Object.assign(document.documentElement.dataset, payload.look);
          setView(payload);
        }),
        await listen<boolean>(NOTES_OPENED_EVENT, ({ payload: wasHidden }) => {
          if (wasHidden) {
            const last = lastOpenNote();
            if (last) select(last);
            // "Delete all my data" forgets it while this window is hidden.
            void pinNotesWindow().then(
              (is) => setPinned(is === true),
              () => undefined,
            );
          }
          if (wasHidden || document.activeElement === document.body) write();
        }),
        await listen<NotesInsert>(NOTES_INSERT_EVENT, ({ payload }) => {
          const { token, id, text: spoken, cursorAt, until } = payload;
          // The main window has written it down itself by now.
          if (Date.now() > until) return;
          const now = useScratchpad.getState().open;
          if (text.current && (id === null || id === now)) {
            setShows("text");
            text.current.insert(spoken, cursorAt);
          } else void dictateInto(id ?? now ?? lastOpenNote(), spoken);
          void tell({ says: "inserted", token }).catch(() => undefined);
        }),
      );
      if (disposed) return stops.forEach((stop) => stop());
      await tell({ says: "ready" }).catch(() => undefined);
      setPinned((await pinNotesWindow()) === true);
    })().catch(() => undefined);
    const saveNow = () => void flush();
    window.addEventListener("pagehide", saveNow);
    document.addEventListener("visibilitychange", saveNow);
    return () => {
      disposed = true;
      stops.forEach((stop) => stop());
      window.removeEventListener("pagehide", saveNow);
      document.removeEventListener("visibilitychange", saveNow);
    };
  }, [flush, load, select, write]);

  const id = note?.id ?? null;
  // A dictation goes on from the words before the cursor.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const say = () => {
      timer = undefined;
      if (text.current)
        void tell({
          says: "cursor",
          id,
          cursor: text.current.cursor(),
        }).catch(() => undefined);
    };
    const moved = () => void (timer ??= setTimeout(say, CURSOR_MS));
    const events = ["selectionchange", "input", "keyup", "pointerup"] as const;
    for (const event of events) document.addEventListener(event, moved);
    window.addEventListener("focus", moved);
    // Another note is told at once: the next dictation belongs to it.
    say();
    return () => {
      clearTimeout(timer);
      for (const event of events) document.removeEventListener(event, moved);
      window.removeEventListener("focus", moved);
    };
    // A main window that was loaded again sends its view, and gets this.
  }, [id, view]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      const command = isMacPlatform() ? event.metaKey : event.ctrlKey;
      const key = event.key.toLowerCase();
      if (event.key === "Escape") {
        event.preventDefault();
        if (shows === "text" && !text.current?.isRead()) close();
        else write();
      } else if (command && !event.altKey && !event.shiftKey) {
        if (key !== "n" && key !== "f") return;
        event.preventDefault();
        if (key === "n") newNote();
        else openList();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shows, close, newNote, openList, write]);

  const problem = error && localizeNativeMessage(error, t);
  const said = problem
    ? t("studio.notes.problem", { detail: problem })
    : notice;
  return (
    <main
      className="studio-shell studio-notes-window"
      aria-label={t("studio.notes.title")}
      data-shows={shows}
    >
      <header onPointerDown={dragWindow}>
        <IconButton
          name={t("studio.notes.list")}
          title={withKey(t("studio.notes.list"), "F", t)}
          icon={PanelLeft}
          pressed={shows === "list"}
          onPress={() => (shows === "list" ? write() : openList())}
        />
        <h1 dir="auto">
          {(note && noteTitle(note.text)) || t("studio.notes.title")}
        </h1>
        <IconButton
          name={t("studio.notes.new")}
          title={withKey(t("studio.notes.new"), "N", t)}
          icon={Plus}
          onPress={newNote}
        />
        <IconButton
          name={t("studio.notes.pin")}
          icon={Pin}
          pressed={pinned}
          onPress={() =>
            void pinNotesWindow(!pinned).then(
              (is) => setPinned(is === true),
              (reason: unknown) =>
                setNotice(localizeNativeMessage(String(reason), t)),
            )
          }
        />
        <IconButton name={t("assistant.close")} icon={X} onPress={close} />
      </header>
      {said && (
        <p
          // This one goes by itself. The tags make room for it (`notes.css`).
          className={`studio-notes-said${problem ? "" : " brief"}`}
          role="status"
        >
          {said}
        </p>
      )}
      {deleted && (
        <div className="studio-notes-said" role="status">
          <span>
            {t("studio.notes.deleted", { name: noteTitle(deleted.text) })}
          </span>
          <button
            type="button"
            className="studio-link"
            onClick={() => {
              undoRemove();
              write();
            }}
          >
            {t("studio.common.undo")}
          </button>
        </div>
      )}
      {note && (
        <NoteText
          // Each note has its own undo history.
          key={note.id}
          note={note}
          handle={text}
          say={setNotice}
          tools={
            <IconButton
              name={t("studio.notes.versions")}
              icon={History}
              pressed={shows === "versions"}
              onPress={() =>
                shows === "versions" ? write() : setShows("versions")
              }
            />
          }
          instead={
            shows === "list" ? (
              <NoteList
                notes={listed}
                open={open}
                filter={filter}
                search={search}
                onOpen={openNote}
              />
            ) : (
              shows === "versions" && (
                <NoteVersions
                  note={note}
                  keeps={view?.keepsVersions ?? true}
                  onClose={write}
                  onBack={({ atMs, text: before }) => {
                    write();
                    const field = text.current;
                    // What is there now is kept too.
                    void useScratchpad
                      .getState()
                      .beginStep(note.id)
                      .then(() => {
                        // Another note was opened meanwhile.
                        if (!field || field !== text.current) return;
                        field.replace(before);
                        setNotice(
                          t("studio.notes.versions.done", {
                            date: versionDate(atMs, t),
                            keys: undoKeys(t),
                          }),
                        );
                      });
                  }}
                />
              )
            )
          }
        />
      )}
      {note && shows === "text" && (
        // What was typed there does not go to another note.
        <NoteTags key={`tags-${note.id}`} note={note} />
      )}
      {/* An earlier version has buttons of its own. */}
      {note && (shows !== "versions" || view?.hearing === "listening") && (
        <footer>
          <DictateButton
            hearing={view?.hearing ?? "no"}
            keys={view?.keys ?? ""}
            onPress={() => {
              write();
              text.current?.focus();
              void tell({ says: "dictate" }).catch(() => undefined);
            }}
          />
          <IconButton
            name={t("studio.common.copy")}
            icon={Copy}
            disabled={!note.text.trim()}
            onPress={() =>
              void copyText(note.text).then((copied) =>
                setNotice(
                  t(
                    copied
                      ? "studio.notes.copied"
                      : "studio.library.copyBlocked",
                  ),
                ),
              )
            }
          />
          <IconButton
            name={t("studio.common.delete")}
            icon={Trash2}
            // One that was emptied is still there, with its earlier versions.
            disabled={
              !note.text.trim() && note.updatedAtMs === note.createdAtMs
            }
            onPress={() => {
              setNotice("");
              void remove(note.id);
              write();
            }}
          />
        </footer>
      )}
    </main>
  );
}
