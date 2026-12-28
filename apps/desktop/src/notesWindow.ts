/**
 * What the main window and the small window for notes tell each other. Both
 * have the notes themselves (`scratchpad.ts`). What only the main window does
 * is dictate: the small one says where its cursor is and gets the words.
 */
import type { shownAs } from "./appearance";
import type { CursorText } from "./cursorFit";
import type { SupportedLocale } from "./i18n";
import type { RecordingState } from "./store/appStore";

export const NOTES_WINDOW_LABEL = "notes";
/** main → window: how it looks, and whether somebody is heard. */
export const NOTES_STATE_EVENT = "sonolect://notes-window/state";
/** main → window: words for the note. */
export const NOTES_INSERT_EVENT = "sonolect://notes-window/insert";
/** window → main: where the cursor is, and what the user wants. */
export const NOTES_SAYS_EVENT = "sonolect://notes-window/says";
/** native → main: whether the user is in the small window. */
export const NOTES_FOCUS_EVENT = "sonolect://notes-window/focus";
/** native → window: the user opened it. True if it was hidden before. */
export const NOTES_OPENED_EVENT = "sonolect://notes-window/opened";

export type NotesHearing = "no" | "listening" | "writing";

export type NotesView = {
  look: ReturnType<typeof shownAs>;
  locale: SupportedLocale;
  hearing: NotesHearing;
  /** The shortcut to dictate with, as it is written on the keys. */
  keys: string;
  /** False when nothing of what is dictated stays on this computer. */
  keepsVersions: boolean;
};

export type NotesInsert = {
  token: number;
  /** The note that was open when the dictation began. */
  id: string | null;
  text: string;
  /** Where the cursor goes in it. */
  cursorAt: number;
  /** Later than this the main window has put it into the note itself. */
  until: number;
};

export type NotesSays =
  | { says: "ready" }
  | { says: "cursor"; id: string | null; cursor: CursorText }
  | { says: "dictate" }
  | { says: "inserted"; token: number };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** Another window could say anything: only this is listened to. */
export function parseNotesSays(value: unknown): NotesSays | undefined {
  if (!isRecord(value)) return undefined;
  const { says, id, cursor, token } = value;
  if (says === "ready" || says === "dictate") return { says };
  if (says === "inserted" && typeof token === "number") return { says, token };
  if (
    says === "cursor" &&
    (id === null || typeof id === "string") &&
    isRecord(cursor)
  ) {
    const { before, after, selected } = cursor;
    if ([before, after, selected].every((text) => typeof text === "string"))
      return {
        says,
        id,
        cursor: {
          before: before as string,
          after: after as string,
          selected: selected as string,
          oneLine: false,
        },
      };
  }
  return undefined;
}

export const hearingOf = (state: RecordingState): NotesHearing =>
  state === "recording" || state === "requesting-permission"
    ? "listening"
    : state === "uploading"
      ? "writing"
      : "no";

async function native<T>(command: string, args?: Record<string, unknown>) {
  const { invoke } = await import("@tauri-apps/api/core");
  return await invoke<T>(command, args);
}

/** Opens the window, or brings it to the front. */
export const openNotesWindow = () => native<null>("notes_window_show");
/** The shortcut: away with it if the user is in it, and otherwise here. */
export const toggleNotesWindow = () => native<null>("notes_window_toggle");
export const hideNotesWindow = () => native<null>("notes_window_hide");
/** Keeps it above the other windows, or not. Without `on`, it only asks. */
export const pinNotesWindow = (on?: boolean) =>
  native<boolean>("notes_window_pin", { on: on ?? null });
