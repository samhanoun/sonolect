import {
  DEFAULT_PUSH_TO_TALK_SHORTCUT,
  DEFAULT_TOGGLE_SHORTCUT,
  normalizeShortcutAccelerator,
} from "./desktopNative";

export type ShortcutAction =
  "toggle" | "pushToTalk" | "cancel" | "commandPalette";

export type ShortcutConfig = Record<ShortcutAction, string>;

export const DEFAULT_CANCEL_SHORTCUT = "Escape";
export const DEFAULT_COMMAND_PALETTE_SHORTCUT = "CommandOrControl+K";

export const DEFAULT_SHORTCUTS: ShortcutConfig = {
  toggle: DEFAULT_TOGGLE_SHORTCUT,
  pushToTalk: DEFAULT_PUSH_TO_TALK_SHORTCUT,
  cancel: DEFAULT_CANCEL_SHORTCUT,
  commandPalette: DEFAULT_COMMAND_PALETTE_SHORTCUT,
};

const SHORTCUT_ACTIONS: readonly ShortcutAction[] = [
  "toggle",
  "pushToTalk",
  "cancel",
  "commandPalette",
];

const MODIFIER_KEYS = new Set([
  "Control",
  "Shift",
  "Alt",
  "Meta",
  "OS",
  "AltGraph",
]);

function normalizeSingle(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 80) return fallback;
  const normalized = normalizeShortcutAccelerator(trimmed);
  return normalized || fallback;
}

export function parseShortcuts(raw: string | null): ShortcutConfig {
  if (!raw) return { ...DEFAULT_SHORTCUTS };
  try {
    const parsed = JSON.parse(raw) as Partial<Record<ShortcutAction, unknown>>;
    if (!parsed || typeof parsed !== "object") return { ...DEFAULT_SHORTCUTS };
    return {
      toggle: normalizeSingle(parsed.toggle, DEFAULT_SHORTCUTS.toggle),
      pushToTalk: normalizeSingle(
        parsed.pushToTalk,
        DEFAULT_SHORTCUTS.pushToTalk,
      ),
      cancel: normalizeSingle(parsed.cancel, DEFAULT_SHORTCUTS.cancel),
      commandPalette: normalizeSingle(
        parsed.commandPalette,
        DEFAULT_SHORTCUTS.commandPalette,
      ),
    };
  } catch {
    return { ...DEFAULT_SHORTCUTS };
  }
}

export function serializeShortcuts(config: ShortcutConfig): string {
  return JSON.stringify({
    toggle: normalizeSingle(config.toggle, DEFAULT_SHORTCUTS.toggle),
    pushToTalk: normalizeSingle(
      config.pushToTalk,
      DEFAULT_SHORTCUTS.pushToTalk,
    ),
    cancel: normalizeSingle(config.cancel, DEFAULT_SHORTCUTS.cancel),
    commandPalette: normalizeSingle(
      config.commandPalette,
      DEFAULT_SHORTCUTS.commandPalette,
    ),
  });
}

type KeyLike = Pick<
  KeyboardEvent,
  "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey"
>;

function mainKeyFromCode(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-2])$/.test(code)) return code;
  const map: Record<string, string> = {
    Space: "Space",
    Escape: "Escape",
    Enter: "Enter",
    Tab: "Tab",
    Backspace: "Backspace",
    Delete: "Delete",
    ArrowUp: "Up",
    ArrowDown: "Down",
    ArrowLeft: "Left",
    ArrowRight: "Right",
    Home: "Home",
    End: "End",
    PageUp: "PageUp",
    PageDown: "PageDown",
    Insert: "Insert",
  };
  return map[code] ?? null;
}

function mainKeyFromKey(key: string): string | null {
  if (!key || MODIFIER_KEYS.has(key)) return null;
  if (key === " ") return "Space";
  if (key.length === 1) return key.toUpperCase();
  const map: Record<string, string> = {
    esc: "Escape",
    escape: "Escape",
    enter: "Enter",
    return: "Enter",
    tab: "Tab",
    backspace: "Backspace",
    delete: "Delete",
    arrowup: "Up",
    arrowdown: "Down",
    arrowleft: "Left",
    arrowright: "Right",
    home: "Home",
    end: "End",
    pageup: "PageUp",
    pagedown: "PageDown",
    insert: "Insert",
  };
  const lower = key.toLowerCase();
  if (map[lower]) return map[lower];
  if (/^f([1-9]|1[0-2])$/.test(lower)) return lower.toUpperCase();
  return null;
}

function mainKeyOf(event: Pick<KeyboardEvent, "key" | "code">): string | null {
  if (event.code) {
    const fromCode = mainKeyFromCode(event.code);
    if (fromCode) return fromCode;
  }
  return mainKeyFromKey(event.key);
}

function isFunctionKey(key: string): boolean {
  return /^F([1-9]|1[0-2])$/.test(key);
}

/**
 * Turns a keyboard event into a normalized Tauri accelerator string, or `null`
 * if the press is modifier-only or lacks a required modifier.
 */
export function acceleratorFromKeyboardEvent(
  event: KeyLike,
  options: { allowSingleKey?: boolean } = {},
): string | null {
  if (MODIFIER_KEYS.has(event.key)) return null;
  const key = mainKeyOf(event);
  if (!key) return null;

  const modifiers: string[] = [];
  if (event.ctrlKey || event.metaKey) modifiers.push("CommandOrControl");
  if (event.altKey) modifiers.push("Alt");
  if (event.shiftKey) modifiers.push("Shift");

  if (modifiers.length === 0) {
    const allowed =
      isFunctionKey(key) ||
      (options.allowSingleKey === true && key === "Escape");
    if (!allowed) return null;
  }

  return normalizeShortcutAccelerator([...modifiers, key].join("+"));
}

/** Returns the conflicting action if another action already uses `candidate`. */
export function findShortcutConflict(
  config: ShortcutConfig,
  action: ShortcutAction,
  candidate: string,
): ShortcutAction | null {
  const normalized = normalizeShortcutAccelerator(candidate).toLowerCase();
  for (const other of SHORTCUT_ACTIONS) {
    if (other === action) continue;
    if (
      normalizeShortcutAccelerator(config[other]).toLowerCase() === normalized
    ) {
      return other;
    }
  }
  return null;
}

function parseAccelerator(accelerator: string): {
  primary: boolean;
  alt: boolean;
  shift: boolean;
  key: string;
} {
  const parts = normalizeShortcutAccelerator(accelerator)
    .split("+")
    .filter(Boolean);
  let primary = false;
  let alt = false;
  let shift = false;
  let key = "";
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (
      lower === "commandorcontrol" ||
      lower === "control" ||
      lower === "cmd"
    ) {
      primary = true;
    } else if (lower === "alt") {
      alt = true;
    } else if (lower === "shift") {
      shift = true;
    } else {
      key = lower;
    }
  }
  return { primary, alt, shift, key };
}

export function matchesShortcutEvent(
  event: KeyLike,
  accelerator: string,
): boolean {
  const expected = parseAccelerator(accelerator);
  if (!expected.key) return false;
  const pressedPrimary = event.ctrlKey || event.metaKey;
  if (
    pressedPrimary !== expected.primary ||
    event.altKey !== expected.alt ||
    event.shiftKey !== expected.shift
  ) {
    return false;
  }
  const pressedKey = mainKeyOf(event)?.toLowerCase();
  return pressedKey === expected.key;
}

export function matchesShortcutKeyUp(
  event: Pick<KeyboardEvent, "key" | "code">,
  accelerator: string,
): boolean {
  const expected = parseAccelerator(accelerator);
  if (!expected.key) return false;
  const releasedKey = mainKeyOf(event)?.toLowerCase();
  return releasedKey === expected.key;
}
