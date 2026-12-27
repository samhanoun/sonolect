/**
 * The text in the field a dictation goes into, read from the app in front
 * (Windows, `src-tauri/src/cursor_text.rs`). It is used at once and never
 * saved: it tells where a sentence stands, and how a word was corrected.
 */
import type { CursorText } from "./cursorFit";
import { isTauriRuntime } from "./desktopNative";
import type { DictationTarget } from "./pasteTarget";
import type { NoteField } from "./scratchpad";
import type { DictionaryEntry } from "./wisprWorkflow";
import { wordsToLearn, type LearnedWord } from "./learnWords";

/**
 * `window` names the window it was read in, only to tell it from another.
 * `secret`: the app says that a password goes in. `password`: no text is told,
 * for that reason or because the app says nothing.
 */
export type AppText = CursorText & {
  password: boolean;
  secret?: boolean;
  window: number;
};
/** `field` names the field itself: one window can have many. */
export type FieldText = { text: string; window: number; field: string };

async function ask<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T | undefined> {
  if (!isTauriRuntime()) return undefined;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    return (await invoke<T | null>(command, args)) ?? undefined;
  } catch {
    // Most apps answer, none has to.
    return undefined;
  }
}

/**
 * What stands around the cursor now, in the app in front. Without `text`, only
 * whether a password goes in there: no text is read then.
 */
export const readCursorText = (text: boolean) =>
  ask<AppText>("cursor_text", { text });
const readField = (field?: string) => ask<FieldText>("field_text", { field });

/** Where a dictation goes, asked when it starts and again when it stops. */
export type DictationPlace = {
  target: Promise<DictationTarget | undefined>;
  atStart: Promise<AppText | undefined>;
  atStop?: Promise<AppText | undefined>;
  /** Sonolect itself was in front, with the cursor in one of its notes. */
  note?: NoteField | undefined;
  /** A field of Sonolect takes the text instead, to try a dictation in. */
  practice?: (text: string) => void;
  /**
   * It is a question to the assistant: nothing is pasted, and nothing kept.
   * `partly`: a part of it was not understood.
   */
  ask?: (question: string, partly?: boolean) => void;
  /** Loads the model for that question, once nothing else comes first. */
  warm?: () => void;
  /**
   * It was cancelled and brought back. The click on Undo may have led
   * elsewhere, so it goes where it was started, whatever is in front.
   */
  broughtBack?: boolean;
  /**
   * The recording is in the library, and transcribed once more. It was not
   * said into the field that is in front now, so nothing of it is deleted.
   */
  fromLibrary?: boolean;
};

/**
 * What stands around the cursor in the window the text goes into, when that is
 * known. The cursor may have moved while the user spoke, so the later answer
 * counts, unless they are in another window by then.
 */
export async function cursorAt(
  { target, atStart, atStop }: DictationPlace,
  where: "start" | "current",
): Promise<CursorText | undefined> {
  const [goal, first, last] = await Promise.all([target, atStart, atStop]);
  const found =
    where === "current"
      ? last
      : [last, first].find((text) => text && text.window === goal?.window);
  return found?.password ? undefined : found;
}

const LOOK_EVERY_MS = 1500;
/** Looks without a change before a correction counts as finished. */
const SETTLED_LOOKS = 2;
const LOOKS = 24;
/** What the app gets to show the dictation. */
const SHOWN_AFTER_MS = 600;

const flat = (text: string) => text.replace(/\s+/g, " ").trim();

export type Watch = {
  /** With a field, only while the user is still in that one. */
  read?: (field?: string) => Promise<FieldText | undefined>;
  wait?: (ms: number) => Promise<void>;
};

/**
 * Follows the field a dictation was pasted into for half a minute, and tells
 * which of its words the user spelled another way. `onChange` gets all of them
 * each time, so that a word learned half typed goes again. Returns what ends
 * it: the next dictation, say. Ended `unheard`, it tells nothing more.
 */
export function followCorrections(
  pasted: string,
  known: readonly DictionaryEntry[],
  onChange: (words: LearnedWord[]) => void,
  {
    read = readField,
    wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  }: Watch = {},
): (unheard?: boolean) => void {
  let over = false;
  let before: FieldText | undefined;
  let latest = "";
  let reported = "[]";
  const report = () => {
    if (!before) return;
    const words = wordsToLearn(before.text, latest, known, pasted);
    const said = JSON.stringify(words);
    if (said === reported) return;
    reported = said;
    onChange(words);
  };
  void (async () => {
    await wait(SHOWN_AFTER_MS);
    before = await read();
    // It went elsewhere, or the field shows it in its own way.
    if (over || !before || !flat(before.text).includes(flat(pasted))) return;
    latest = before.text;
    let same = 0;
    for (let look = 0; look < LOOKS && !over; look += 1) {
      await wait(LOOK_EVERY_MS);
      const now = over ? undefined : await read(before.field);
      if (over) return;
      // They are in another window or field: they may come back.
      if (!now || now.window !== before.window || now.field !== before.field)
        continue;
      if (now.text === latest) {
        same += 1;
        if (same === SETTLED_LOOKS) report();
        continue;
      }
      // Sent, or replaced as a whole: what stood there last was finished.
      if (now.text.length < latest.length / 2) break;
      latest = now.text;
      same = 0;
    }
    report();
  })();
  return (unheard = false) => {
    if (over) return;
    over = true;
    if (!unheard) report();
  };
}
