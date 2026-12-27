/** Where a dictation goes: the window, the way to paste there, the outcome. */
import { isTauriRuntime } from "./desktopNative";
import type { DictationOutcome } from "./dictationBubble";
import type { SpokenText } from "./dictationText";
import { getT, type LocaleKeys, type Translator } from "./i18n";
import { pasteKeys } from "./shortcuts";
import { stepsBack } from "./snippetVariables";

export const PASTE_METHODS = [
  "auto",
  "ctrl-v",
  "ctrl-shift-v",
  "shift-insert",
  "type",
  "copy",
] as const;
export type PasteMethod = (typeof PASTE_METHODS)[number];

export const ENTER_KEYS = ["none", "enter", "ctrl-enter"] as const;
export type EnterKey = (typeof ENTER_KEYS)[number];

/** What the user chose for one app. */
export type AppRule = {
  /** The file name of the program, such as "slack.exe". */
  exe: string;
  name: string;
  method: PasteMethod;
  /** Pressed after every paste into this app, except in a terminal. */
  enter: EnterKey;
};

/** An app as the native side describes it. */
export type TargetApp = {
  exe: string;
  name: string;
  kind: "app" | "terminal" | "editor" | "remote" | "shell";
  /** The title of its window. Only to choose a style, never to keep. */
  title?: string;
};

/** The window a dictation was started for. */
export type DictationTarget = {
  id: number;
  /** The window itself, only to tell it from another. */
  window?: number;
  app?: TargetApp | null;
};

/** What is selected in the app in front. `text` is empty when nothing is. */
export type Selection = {
  text: string;
  app?: TargetApp | null;
  /** The window, for the text that goes over the selection. */
  target: number;
};

export type PasteReason =
  | "copy-only"
  | "elevated"
  | "no-field"
  | "not-taken"
  | "target-gone"
  | "target-refused"
  | "switched"
  | "keys-refused"
  | "line-break"
  | "replaced"
  | "not-allowed";

/** What `insert_text_into_active_app` answers. Older shells send less. */
export type PasteResult = {
  ok: boolean;
  method: "native-insert" | "clipboard-only" | "clipboard-fallback";
  status: string;
  reason?: PasteReason;
  app?: TargetApp;
  /** Line breaks became spaces, so that they run nothing in a terminal. */
  linesJoined?: boolean;
  enter?: "pressed" | "held-back" | "missed";
  /** Whether the cursor is where a snippet wants it. */
  cursor?: "moved" | "at-the-end";
};

export type PasteOptions = {
  /** The window the dictation was started for, or none for the one in front. */
  target?: number | undefined;
  /** Only if the user is still in it: it is not brought back to the front. */
  onlyInFront?: boolean;
  autoPaste?: boolean;
  keepOnClipboard?: boolean;
  rules?: AppRule[];
};

/** An outcome, and what the bubble says about it beyond the usual. */
export type PasteOutcome = DictationOutcome & { note?: string };

const MOST_RULES = 100;

function oneOf<T extends string>(
  value: unknown,
  known: readonly T[],
  usual: T,
): T {
  return known.find((one) => one === value) ?? usual;
}

/** Reads saved rules one by one: a damaged one does not take the others along. */
export function parseAppRules(value: unknown): AppRule[] {
  if (!Array.isArray(value)) return [];
  const rules = new Map<string, AppRule>();
  for (const saved of value as unknown[]) {
    if (!saved || typeof saved !== "object") continue;
    const { exe, name, method, enter } = saved as Record<string, unknown>;
    if (typeof exe !== "string" || !exe.trim()) continue;
    const program = exe.trim();
    const key = program.toLowerCase();
    if (rules.has(key)) continue;
    rules.set(key, {
      exe: program,
      name: typeof name === "string" && name.trim() ? name.trim() : program,
      method: oneOf(method, PASTE_METHODS, "auto"),
      enter: oneOf(enter, ENTER_KEYS, "none"),
    });
  }
  return [...rules.values()].slice(0, MOST_RULES);
}

/** The rules with one for `app`, or the same rules when it has one already. */
export function addAppRule(
  rules: AppRule[],
  app: Pick<TargetApp, "exe" | "name">,
): AppRule[] {
  const key = app.exe.toLowerCase();
  if (rules.some(({ exe }) => exe.toLowerCase() === key)) return rules;
  const { exe, name } = app;
  return [...rules, { exe, name, method: "auto", enter: "none" }];
}

/** The rules as the native side reads them: only what differs from the usual. */
function nativeRules(rules: AppRule[]) {
  return rules
    .filter(({ method, enter }) => method !== "auto" || enter !== "none")
    .map(({ exe, method, enter }) => ({
      exe,
      ...(method === "auto" ? {} : { method }),
      ...(enter === "none" ? {} : { enter }),
    }));
}

async function native<T>(command: string, args?: Record<string, unknown>) {
  const { invoke } = await import("@tauri-apps/api/core");
  return await invoke<T>(command, args);
}

/**
 * Remembers the window in front for the dictation that starts now. Never
 * fails: without an answer the text goes to the window in front at the end.
 */
export async function rememberTarget(): Promise<DictationTarget | undefined> {
  if (!isTauriRuntime()) return undefined;
  try {
    const target = await native<DictationTarget | null>(
      "dictation_target_remember",
    );
    return target ?? undefined;
  } catch {
    return undefined;
  }
}

/** The app the user was in before Sonolect. */
export async function lastApp(): Promise<TargetApp | undefined> {
  if (!isTauriRuntime()) return undefined;
  try {
    return (await native<TargetApp | null>("dictation_last_app")) ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Reads the selection in the app in front, or in the window that was
 * remembered as `target`, which comes to the front for it. Fails with a
 * sentence that says why, or with the reason a paste would fail for.
 */
export async function readSelection(target?: number): Promise<Selection> {
  return await native<Selection>(
    "read_selection",
    target === undefined ? undefined : { target },
  );
}

/**
 * The text that was copied last, for a snippet that asks for it. Nothing when
 * there is none, or when a password manager marked it as private.
 */
export async function clipboardText(): Promise<string | undefined> {
  try {
    return isTauriRuntime()
      ? ((await native<string | null>("clipboard_text")) ?? undefined)
      : await navigator.clipboard.readText();
  } catch {
    return undefined;
  }
}

/**
 * Puts a text on the clipboard, on Windows without a trace in its history.
 * Says whether it is there.
 */
export async function copyText(text: string): Promise<boolean> {
  if (!text) return false;
  if (isTauriRuntime()) {
    try {
      await native<null>("copy_text", { text });
      return true;
    } catch {
      // The web view can still do it while a Sonolect window has the focus.
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

const COPIED_NOTES: Record<
  Exclude<PasteReason, "copy-only" | "line-break">,
  LocaleKeys
> = {
  elevated: "bubble.paste.elevated",
  "no-field": "bubble.paste.noField",
  "not-taken": "bubble.paste.notTaken",
  "target-gone": "bubble.paste.targetGone",
  "target-refused": "bubble.paste.targetRefused",
  switched: "bubble.paste.switched",
  "keys-refused": "bubble.paste.notTaken",
  replaced: "bubble.paste.replaced",
  "not-allowed": "bubble.paste.notAllowed",
};

/** What to say about a text that is on the clipboard and nowhere else. */
export function copiedNote(
  { reason }: Pick<PasteResult, "reason">,
  t: Translator,
  key: string,
): string | undefined {
  // Asked for, or not known: the bubble says how to paste, as always.
  if (!reason || reason === "copy-only" || reason === "line-break")
    return undefined;
  const note: LocaleKeys | undefined = COPIED_NOTES[reason];
  return note && t(note, { key });
}

/** What to say about a text that went in, but not quite as it was said. */
function insertedNote(result: PasteResult, t: Translator): string | undefined {
  if (result.enter === "missed") return t("bubble.paste.enterMissed");
  if (result.enter === "held-back") return t("bubble.paste.enterHeldBack");
  if (result.linesJoined) return t("bubble.paste.linesJoined");
  return undefined;
}

/**
 * What the bubble shows for a native result. `copied` says whether the text is
 * on the clipboard after all when the native side could not put it there.
 */
export function pasteOutcome(
  result: PasteResult,
  text: string,
  copied: boolean,
  t: Translator,
  key: string,
): PasteOutcome {
  if (result.ok) {
    const note = insertedNote(result, t);
    return { kind: "inserted", text, ...(note ? { note } : {}) };
  }
  if (result.reason === "line-break")
    return { kind: "error", message: t("bubble.paste.lineBreak") };
  if (text && (copied || result.method === "clipboard-only")) {
    const note = copiedNote(result, t, key);
    return {
      kind: "copied",
      text,
      reason: result.status,
      ...(note ? { note } : {}),
    };
  }
  return {
    kind: "error",
    // Only an Enter was said: there are no words to look for.
    message: text ? t("bubble.pasteFailed") : t("bubble.paste.enterFailed"),
  };
}

/**
 * Pastes a dictation, and says what became of it. What cannot be pasted is
 * copied, so that the words are never lost.
 */
export async function pasteDictation(
  { text, pressEnter, cursorAt }: SpokenText,
  {
    target,
    onlyInFront = false,
    autoPaste = true,
    keepOnClipboard = false,
    rules = [],
  }: PasteOptions,
): Promise<PasteOutcome> {
  if (!text && !pressEnter) return { kind: "empty" };
  let result: PasteResult = {
    ok: false,
    method: "clipboard-fallback",
    status: "Native insertion is only available in the packaged desktop app.",
  };
  const cursorBack =
    cursorAt === undefined ? undefined : stepsBack(text, cursorAt);
  if (isTauriRuntime()) {
    try {
      result = await native<PasteResult>("insert_text_into_active_app", {
        text,
        pressEnter,
        options: {
          target: target ?? null,
          ...(onlyInFront ? { onlyInFront } : {}),
          autoPaste,
          keepOnClipboard,
          rules: nativeRules(rules),
          ...(cursorBack ? { cursorBack } : {}),
        },
      });
    } catch (error) {
      result = { ...result, status: String(error) };
    }
  }
  const copied =
    result.method === "clipboard-fallback" &&
    result.reason !== "line-break" &&
    (await copyText(text));
  const t = getT();
  return pasteOutcome(result, text, copied, t, pasteKeys(t));
}
