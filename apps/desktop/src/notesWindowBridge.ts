/**
 * Main-window side of the small window for notes. It tells that window how it
 * looks and whether somebody is heard, and brings it the words of a dictation
 * that was made while the user was in it.
 */
import { onSystemLook, useAppearance } from "./appearance";
import type { CursorText } from "./cursorFit";
import { isMacPlatform, isTauriRuntime } from "./desktopNative";
import { displayAccelerator } from "./dictationBubble";
import { useDictationSettings } from "./dictationSettings";
import { getLocale, getT, useI18nStore } from "./i18n";
import { lookOf } from "./assistantWindow";
import {
  hearingOf,
  hideNotesWindow,
  NOTES_FOCUS_EVENT,
  NOTES_INSERT_EVENT,
  NOTES_SAYS_EVENT,
  NOTES_STATE_EVENT,
  NOTES_WINDOW_LABEL,
  openNotesWindow,
  parseNotesSays,
  toggleNotesWindow,
  type NotesInsert,
  type NotesView,
} from "./notesWindow";
import { localizeNativeMessage } from "./nativeMessages";
import { beforeDeletingAll } from "./privacyControls";
import { nativeProviderCall } from "./providerSettings";
import {
  dictateInto,
  followNotes,
  offerNoteField,
  type NoteField,
} from "./scratchpad";
import { shortcutKeyNames } from "./shortcuts";
import { useDesktopStore } from "./store/appStore";

/** A page that is only being loaded needs longer than one that is there. */
const ANSWERS_WITHIN_MS = 3_000;
/** Until then, a word that arrived in time was also said to be there. */
const ON_ITS_WAY_MS = 500;
const NO_TEXT: CursorText = {
  before: "",
  selected: "",
  after: "",
  oneLine: false,
};

const said = (work: Promise<unknown>) =>
  void work.catch(async (error: unknown) => {
    useDesktopStore
      .getState()
      .addToast(localizeNativeMessage(String(error), getT()));
    // This window may be hidden, and then nobody would see it.
    await nativeProviderCall("bubble_open_main").catch(() => undefined);
  });

/** From the tray, the bubble, the palette and the page Notes. */
export const showNotes = () => said(openNotesWindow());
/** The shortcut: here with it, or away if the user is in it. */
export const toggleNotes = () => said(toggleNotesWindow());

export function viewNow(): NotesView {
  const { shortcuts, recordingState } = useDesktopStore.getState();
  return {
    look: lookOf(
      useAppearance.getState(),
      window.matchMedia("(prefers-color-scheme: light)").matches,
    ),
    locale: getLocale(),
    hearing: hearingOf(recordingState),
    keys: displayAccelerator(
      shortcuts.pushToTalk || shortcuts.toggle,
      isMacPlatform(),
      shortcutKeyNames(getT()),
    ),
    keepsVersions: useDictationSettings.getState().keepDictations !== "nothing",
  };
}

type Tools = {
  /** Sends the words to the small window. */
  send: (words: NotesInsert) => Promise<unknown>;
  /** Writes them into the note from here. */
  write: (id: string | undefined, text: string) => void;
  now: () => number;
  later: (job: () => void, ms: number) => void;
};

/**
 * The open note of the small window, as a place for a dictation. That window
 * may be gone a moment later: what it does not say it has is written here.
 */
export function createRemoteNote({ send, write, now, later }: Tools) {
  const waiting = new Map<number, () => void>();
  let token = 0;
  let isInFront = false;

  const open = (id: string | null, cursor = NO_TEXT) => {
    const field: NoteField = {
      // All of it counts: a dictation is never for its search or its buttons.
      hasFocus: () => isInFront,
      // A dictation that began here goes on from here, also when another note
      // is open by now.
      cursor: () => cursor,
      insert: (text, cursorAt = text.length) => {
        const mine = (token += 1);
        const until = now() + ANSWERS_WITHIN_MS;
        const instead = () => {
          if (waiting.delete(mine)) write(id ?? undefined, text);
        };
        waiting.set(mine, instead);
        send({ token: mine, id, text, cursorAt, until }).catch(instead);
        later(instead, ANSWERS_WITHIN_MS + ON_ITS_WAY_MS);
      },
    };
    return {
      id: () => id,
      is: (note: string | null, at: CursorText) => {
        id = note;
        cursor = at;
      },
      takeBack: offerNoteField(field),
    };
  };
  let here = open(null);
  return {
    isInFront: (is: boolean) => void (isInFront = is),
    cursorIs: (id: string | null, at: CursorText) => {
      // A dictation can begin before the window has said which note is open.
      if (here.id() === null || here.id() === id) return here.is(id, at);
      here.takeBack();
      here = open(id, at);
    },
    inserted: (one: number) => void waiting.delete(one),
    stop: () => here.takeBack(),
  };
}

export function startNotesWindowBridge(): () => void {
  if (!isTauriRuntime()) return () => undefined;
  let disposed = false;
  const cleanups: (() => void)[] = [];
  void (async () => {
    const { emitTo, listen } = await import("@tauri-apps/api/event");
    if (disposed) return;
    const note = createRemoteNote({
      send: (words) => emitTo(NOTES_WINDOW_LABEL, NOTES_INSERT_EVENT, words),
      write: (id, text) => void dictateInto(id, text),
      now: Date.now,
      later: (job, ms) => void setTimeout(job, ms),
    });
    cleanups.push(note.stop);
    /** Nobody is told anything before the window was ever opened. */
    let isThere = false;
    let told = "";
    const tell = () => {
      if (!isThere) return;
      const view = viewNow();
      const next = JSON.stringify(view);
      if (next === told) return;
      told = next;
      void emitTo(NOTES_WINDOW_LABEL, NOTES_STATE_EVENT, view).catch(() => {
        if (told === next) told = "";
      });
    };
    const isHere = () => {
      isThere = true;
      told = "";
      tell();
    };
    const stops = await Promise.all([
      listen<unknown>(NOTES_SAYS_EVENT, ({ payload }) => {
        const said = parseNotesSays(payload);
        if (said?.says === "ready") isHere();
        else if (said?.says === "cursor") note.cursorIs(said.id, said.cursor);
        else if (said?.says === "inserted") note.inserted(said.token);
        else if (said?.says === "dictate") {
          note.isInFront(true);
          useDesktopStore.getState().toggleRecording("bubble");
        }
      }),
      listen<unknown>(NOTES_FOCUS_EVENT, ({ payload }) =>
        note.isInFront(payload === true),
      ),
    ]);
    cleanups.push(...stops);
    if (disposed) return cleanups.forEach((stop) => stop());
    cleanups.push(
      useDesktopStore.subscribe(tell),
      useDictationSettings.subscribe(tell),
      useAppearance.subscribe(tell),
      onSystemLook(tell),
      useI18nStore.subscribe(tell),
      beforeDeletingAll(() => void hideNotesWindow().catch(() => undefined)),
    );
    void followNotes();
    // This page may have been loaded again while the user was in that window.
    // It says where its cursor is as soon as it hears from here.
    note.isInFront(
      (await nativeProviderCall<boolean | null>("notes_window_in_front").catch(
        () => false,
      )) === true,
    );
    isHere();
  })().catch(() => undefined);
  return () => {
    disposed = true;
    cleanups.forEach((stop) => stop());
  };
}
