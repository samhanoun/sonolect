import { loadWhole } from "./damagedLists";
import {
  DEFAULT_TOGGLE_SHORTCUT,
  hooksAvailable,
  isMacPlatform,
  needsHook,
  normalizeShortcutAccelerator,
  type ShortcutState,
} from "./desktopNative";
import type { LocaleKeys, Translator } from "./i18n";
import { SETTINGS_KEYS, loadSettings, saveSettings } from "./persistence";

export type ShortcutAction =
  "toggle" | "pushToTalk" | "cancel" | "commandPalette";

/** What has no combination until the user gives it one. */
export const EXTRA_ACTIONS = [
  "pasteLast",
  "copyLast",
  "retryFailed",
  "undoCancel",
  "recordCall",
  "assistant",
  "nextLanguage",
  "notesWindow",
] as const;
export type ExtraAction = (typeof EXTRA_ACTIONS)[number];

/** The shortcut that rewrites a selection: "transform:" and which way. */
export type TransformShortcut = `transform:${string}`;
/** Everything a combination can be used for. */
export type ShortcutUse = ShortcutAction | ExtraAction | TransformShortcut;

export type ShortcutConfig = Record<ShortcutAction, string> & {
  [Action in ExtraAction]?: string;
} & {
  /** More combinations that do the same, after the first one. */
  also?: Partial<Record<ShortcutAction, string[]>>;
  /** One combination for each transform that has one, by its id. */
  transforms?: Readonly<Record<string, string>>;
};

export const DEFAULT_CANCEL_SHORTCUT = "Escape";
export const DEFAULT_COMMAND_PALETTE_SHORTCUT = "CommandOrControl+K";
/**
 * The hold key before Ctrl+Win could be one. Many apps paste without
 * formatting with it, so new installs no longer get it.
 */
export const FORMER_PUSH_TO_TALK_SHORTCUT = "CommandOrControl+Shift+V";
/** How many combinations one action can have. */
export const MOST_COMBINATIONS = 3;

export function defaultShortcuts(hooks = hooksAvailable()): ShortcutConfig {
  return {
    toggle: DEFAULT_TOGGLE_SHORTCUT,
    pushToTalk: hooks ? "CommandOrControl+Win" : "CommandOrControl+Shift+Space",
    cancel: DEFAULT_CANCEL_SHORTCUT,
    commandPalette: DEFAULT_COMMAND_PALETTE_SHORTCUT,
  };
}

export const SHORTCUT_ACTIONS: readonly ShortcutAction[] = [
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

function normalizeSingle(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  return trimmed.length > 80 ? "" : normalizeShortcutAccelerator(trimmed);
}

/** Every combination that does `action`, the main one first. */
export function combinationsOf(
  config: ShortcutConfig,
  action: ShortcutAction,
): string[] {
  return [config[action], ...(config.also?.[action] ?? [])];
}

/** `config` with these combinations for `action`; without any, unchanged. */
export function withCombinations(
  config: ShortcutConfig,
  action: ShortcutAction,
  combinations: readonly unknown[],
): ShortcutConfig {
  const [first, ...more] = [
    ...new Set(combinations.map(normalizeSingle).filter(Boolean)),
  ].slice(0, MOST_COMBINATIONS);
  if (!first) return config;
  const { also: before, ...single } = config;
  const also = { ...before };
  delete also[action];
  if (more.length) also[action] = more;
  return {
    ...single,
    [action]: first,
    ...(Object.keys(also).length ? { also } : {}),
  };
}

export const transformUse = (id: string): TransformShortcut =>
  `transform:${id}`;

/** The transform a use stands for, or `undefined` for one of the actions. */
export const transformOf = (use: ShortcutUse): string | undefined =>
  use.startsWith("transform:") ? use.slice("transform:".length) : undefined;

/** `config` with this combination for a transform, or with none. */
export function withTransformShortcut(
  config: ShortcutConfig,
  id: string,
  accelerator: unknown,
): ShortcutConfig {
  const { transforms: before, ...rest } = config;
  const transforms = Object.fromEntries(
    Object.entries(before ?? {}).filter(([other]) => other !== id),
  );
  const keys = normalizeSingle(accelerator);
  if (keys) transforms[id] = keys;
  return Object.keys(transforms).length ? { ...rest, transforms } : rest;
}

/** `config` with this combination for an extra action, or with none. */
export function withExtraShortcut(
  config: ShortcutConfig,
  action: ExtraAction,
  accelerator: unknown,
): ShortcutConfig {
  const next = { ...config };
  delete next[action];
  const keys = normalizeSingle(accelerator);
  if (keys) next[action] = keys;
  return next;
}

/**
 * `config` with the shortcuts of dictation as they were at first. The others
 * stay, except one that a default needs.
 */
export function withDefaultShortcuts(
  config: ShortcutConfig,
  defaults = defaultShortcuts(),
): ShortcutConfig {
  let next = defaults;
  for (const action of EXTRA_ACTIONS) {
    const keys = config[action];
    if (keys && !findShortcutConflict(next, action, keys))
      next = withExtraShortcut(next, action, keys);
  }
  for (const [id, keys] of Object.entries(config.transforms ?? {}))
    if (!findShortcutConflict(next, transformUse(id), keys))
      next = withTransformShortcut(next, id, keys);
  return next;
}

/** Reads saved shortcuts; what is damaged or missing gets its default. */
export function parseShortcuts(raw: string | null): ShortcutConfig {
  let config = defaultShortcuts();
  let saved: Partial<Record<ShortcutAction | ExtraAction, unknown>> & {
    also?: unknown;
    transforms?: unknown;
  };
  try {
    saved = (JSON.parse(raw ?? "null") ?? {}) as typeof saved;
  } catch {
    return config;
  }
  const also = (saved.also ?? {}) as Partial<Record<ShortcutAction, unknown>>;
  for (const action of SHORTCUT_ACTIONS) {
    const more = also[action];
    config = withCombinations(config, action, [
      saved[action],
      ...(Array.isArray(more) ? (more as unknown[]) : []),
    ]);
  }
  for (const action of EXTRA_ACTIONS)
    if (!findShortcutConflict(config, action, String(saved[action])))
      config = withExtraShortcut(config, action, saved[action]);
  for (const [id, keys] of Object.entries(saved.transforms ?? {}))
    if (!findShortcutConflict(config, transformUse(id), String(keys)))
      config = withTransformShortcut(config, id, keys);
  return config;
}

export function serializeShortcuts(config: ShortcutConfig): string {
  return JSON.stringify(config);
}

/**
 * The shortcuts to start with. Someone who used Sonolect before the hold key
 * changed keeps the one they know, also if they never touched the settings.
 */
export function loadShortcuts(): ShortcutConfig {
  if (loadSettings(SETTINGS_KEYS.shortcuts))
    return loadWhole(SETTINGS_KEYS.shortcuts, parseShortcuts);
  const usedBefore = Object.values(SETTINGS_KEYS).some(
    (key) => loadSettings(key) !== null,
  );
  const config = defaultShortcuts();
  if (usedBefore) config.pushToTalk = FORMER_PUSH_TO_TALK_SHORTCUT;
  return config;
}

/**
 * Saves the shortcuts this install started with, once it is used: with other
 * settings saved and no shortcuts, the next start would take it for one from
 * before the hold key changed. Not earlier, so that nothing is left on the
 * computer after "Delete all my data".
 */
export function keepShortcuts(config: ShortcutConfig): void {
  if (loadSettings(SETTINGS_KEYS.shortcuts) === null)
    saveSettings(SETTINGS_KEYS.shortcuts, serializeShortcuts(config));
}

type Modifiers = Pick<
  KeyboardEvent,
  "ctrlKey" | "metaKey" | "altKey" | "shiftKey"
>;
type KeyLike = Modifiers & Pick<KeyboardEvent, "key" | "code">;

const NAMED_KEYS: Readonly<Record<string, string>> = {
  " ": "Space",
  Escape: "Escape",
  Enter: "Enter",
  Tab: "Tab",
  Backspace: "Backspace",
  Delete: "Delete",
  Insert: "Insert",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
  CapsLock: "Caps Lock",
};

/**
 * The letter printed on the key, which is also how Windows knows it. The
 * place of the key (its code) would name another letter on an AZERTY or
 * QWERTZ keyboard.
 */
function letterOf(event: KeyLike, mac: boolean): string | null {
  const place = /^Key([A-Z])$/.exec(event.code)?.[1] ?? null;
  // macOS takes shortcuts by the place of the key.
  if (mac && place) return place;
  if (/^[a-z]$/i.test(event.key)) return event.key.toUpperCase();
  // A Greek or Cyrillic keyboard, or the sign that AltGr types with a letter.
  const other = /^\p{L}$/u.test(event.key) || (event.ctrlKey && event.altKey);
  return other ? place : null;
}

function mainKeyOf(event: KeyLike, mac = isMacPlatform()): string | null {
  if (MODIFIER_KEYS.has(event.key)) return null;
  const digit = /^Digit(\d)$/.exec(event.code)?.[1];
  if (digit) return digit;
  // With Num Lock off these are arrows and the like.
  if (/^Numpad\d$/.test(event.code) && /^\d$/.test(event.key))
    return event.code;
  if (event.code === "Space") return "Space";
  if (/^F([1-9]|1\d|2[0-4])$/.test(event.key)) return event.key;
  return (
    letterOf(event, mac) ??
    NAMED_KEYS[event.key] ??
    // Such as a comma. Not "Dead" or "Unidentified", which name no key.
    ([...event.key].length === 1 ? event.key.toUpperCase() : null)
  );
}

/** Signs that are the same key for Windows whatever the keyboard. */
const SIGNS = /^[,.-]$/;

function modifiersOf(event: Modifiers, mac: boolean): string[] {
  // Without a Mac, the Windows key is a modifier of its own.
  const primary = event.ctrlKey || (mac && event.metaKey);
  return [
    ...(primary ? ["CommandOrControl"] : []),
    ...(event.altKey ? ["Alt"] : []),
    ...(event.shiftKey ? ["Shift"] : []),
    ...(event.metaKey && !mac ? ["Win"] : []),
  ];
}

/**
 * The accelerator of the keys pressed, or `null` for a modifier alone and for
 * a key no shortcut can have.
 */
export function acceleratorFromKeyboardEvent(
  event: KeyLike,
  mac = isMacPlatform(),
): string | null {
  const key = mainKeyOf(event, mac);
  if (!key || (key.length === 1 && !/[A-Z\d]/.test(key) && !SIGNS.test(key)))
    return null;
  return [...modifiersOf(event, mac), key].join("+");
}

/** The keys that can be a shortcut by themselves, and their name in a group. */
const HELD_KEYS: Readonly<Record<string, readonly [string, string]>> = {
  ControlLeft: ["Left Ctrl", "CommandOrControl"],
  ControlRight: ["Right Ctrl", "CommandOrControl"],
  AltLeft: ["Left Alt", "Alt"],
  AltRight: ["Right Alt", "Alt"],
  ShiftLeft: ["Shift", "Shift"],
  ShiftRight: ["Shift", "Shift"],
  MetaLeft: ["Win", "Win"],
  MetaRight: ["Win", "Win"],
};
const HELD_ORDER = ["CommandOrControl", "Alt", "Shift", "Win"];
const MOUSE_BUTTONS: Readonly<Record<number, string>> = {
  1: "Middle Mouse",
  3: "Mouse 4",
  4: "Mouse 5",
};

/**
 * Turns the keys pressed while a shortcut is recorded into an accelerator:
 * at once for a key with its modifiers, on release for modifiers alone.
 * `null` as long as nothing is complete, "" for a key no shortcut can have.
 */
export function createShortcutRecorder(mac = isMacPlatform()) {
  const held = new Set<string>();
  const finish = (accelerator: string | null) => {
    held.clear();
    return accelerator ?? "";
  };
  return {
    down(event: KeyLike): string | null {
      // Some keyboards send left Ctrl before each AltGr: nobody pressed it.
      if (event.key === "AltGraph") held.delete("ControlLeft");
      if (HELD_KEYS[event.code]) {
        held.add(event.code);
        return null;
      }
      // What keeps the Start menu closed is no key of the keyboard.
      if (event.key === "Unidentified") return null;
      return finish(acceleratorFromKeyboardEvent(event, mac));
    },
    up(event: Pick<KeyLike, "code">): string | null {
      if (!held.has(event.code)) return null;
      const names = [...held].flatMap((code) => HELD_KEYS[code] ?? []);
      if (names.length === 2) return finish(names[0] ?? null);
      return finish(
        HELD_ORDER.filter((name) => names.includes(name)).join("+"),
      );
    },
    button(event: Modifiers & Pick<MouseEvent, "button">): string | null {
      const button = MOUSE_BUTTONS[event.button];
      if (!button) return null;
      return finish([...modifiersOf(event, mac), button].join("+"));
    },
    /** The window lost the focus: the releases go somewhere else. */
    clear: () => held.clear(),
  };
}

/** The same text for the same keys, in whatever order they were written. */
function sameKeys(accelerator: string): string {
  return normalizeShortcutAccelerator(accelerator)
    .toLowerCase()
    .split("+")
    .sort()
    .join("+");
}

/** What else already uses `candidate`, if anything does. */
export function findShortcutConflict(
  config: ShortcutConfig,
  use: ShortcutUse,
  candidate: string,
): ShortcutUse | null {
  const uses: [ShortcutUse, string[]][] = [
    ...SHORTCUT_ACTIONS.map((action): [ShortcutUse, string[]] => [
      action,
      combinationsOf(config, action),
    ]),
    ...EXTRA_ACTIONS.map((action): [ShortcutUse, string[]] => [
      action,
      config[action] ? [config[action]] : [],
    ]),
    ...Object.entries(config.transforms ?? {}).map(
      ([id, keys]): [ShortcutUse, string[]] => [transformUse(id), [keys]],
    ),
  ];
  const conflict = uses.find(
    ([other, combinations]) =>
      other !== use &&
      combinations.some((used) => sameKeys(used) === sameKeys(candidate)),
  );
  return conflict?.[0] ?? null;
}

const keySet = (...accelerators: string[]) =>
  new Set(accelerators.map(sameKeys));

/** Windows acts on these itself, whatever an app asks for. */
const WINDOWS_KEEPS = keySet(
  // Kept for debuggers.
  "F12",
  "Ctrl+Alt+Delete",
  "Ctrl+Alt+Tab",
  "Ctrl+Escape",
  "Ctrl+Shift+Escape",
  "Alt+Tab",
  "Alt+Shift+Tab",
  "Alt+Escape",
  "Alt+F4",
  ...["D", "F4", "Left", "Right", "Enter", "Space"].map(
    (key) => `Ctrl+Win+${key}`,
  ),
  ...["C", "F", "M", "N", "O", "Q", "S", "V"].map((key) => `Ctrl+Win+${key}`),
  ...["C", "M", "R", "S", "T", "V"].map((key) => `Shift+Win+${key}`),
  ...["Left", "Right", "Up", "Down"].map((key) => `Shift+Win+${key}`),
  ...["B", "D", "G", "K", "M", "R", "Up", "Down"].map(
    (key) => `Alt+Win+${key}`,
  ),
);

/** Apps commonly use these, so they would lose them. */
const APPS_USE = keySet(
  "F1",
  "F2",
  "F3",
  "F5",
  "F11",
  ...[..."ABCFIJKNPSTVZ"].map((key) => `Ctrl+Shift+${key}`),
);

/**
 * Why `use` cannot have `accelerator`: the text to show, or `null`. The
 * rules are the ones of this computer.
 */
export function shortcutRefusal(
  accelerator: string,
  use: ShortcutUse,
  windows = hooksAvailable(),
): LocaleKeys | null {
  if (!accelerator) return "studio.shortcuts.refuseKey";
  const parts = normalizeShortcutAccelerator(accelerator).split("+");
  const key = parts.find((part) => !HELD_ORDER.includes(part));
  // Both keys of a kind, or Shift: needed all the time.
  if (parts.length === 1 && !key && accelerator !== "Win")
    return "studio.settings.shortcutNeedModifier";
  if (needsHook(accelerator)) {
    // The palette opens in this window only, where nothing watches the keys.
    if (use === "commandPalette" || !windows)
      return "studio.shortcuts.refuseKey";
  } else if (
    !parts.some((part) => part !== "Shift" && HELD_ORDER.includes(part)) &&
    !/^F\d+$/.test(key ?? "") &&
    !(use === "cancel" && accelerator === "Escape")
  ) {
    // The key would no longer type anything.
    return "studio.settings.shortcutNeedModifier";
  }
  const winAndKey = parts.length === 2 && parts[0] === "Win" && key;
  return windows && (winAndKey || WINDOWS_KEEPS.has(sameKeys(accelerator)))
    ? "studio.shortcuts.refuseReserved"
    : null;
}

/** What to know about a shortcut that can be used all the same, or `null`. */
export function shortcutWarning(
  accelerator: string,
  use: ShortcutUse,
): LocaleKeys | null {
  // These take no key from the other apps, or only while dictating.
  if (use === "commandPalette" || use === "cancel") return null;
  const keys = normalizeShortcutAccelerator(accelerator);
  if (/^(Middle Mouse|Mouse [45])$/.test(keys))
    return "studio.shortcuts.warnMouse";
  if (/^(Left Ctrl|Left Alt|Right Alt|Win)$/.test(keys))
    return "studio.shortcuts.warnAlone";
  if (/^(CommandOrControl|Alt)\+Shift$/.test(keys))
    return "studio.shortcuts.warnLanguage";
  if (/^CommandOrControl\+Alt\+[A-Z\d]$/.test(keys))
    return "studio.shortcuts.warnAltGr";
  if (
    /^CommandOrControl\+[A-Z\d]$/.test(keys) ||
    APPS_USE.has(sameKeys(accelerator))
  )
    return "studio.shortcuts.warnApps";
  return null;
}

const SUGGESTIONS: Record<ShortcutAction, readonly string[]> = {
  toggle: [DEFAULT_TOGGLE_SHORTCUT, "CommandOrControl+Shift+Space", "F9", "F8"],
  pushToTalk: [
    "CommandOrControl+Win",
    "Right Ctrl",
    "CommandOrControl+Shift+Space",
    "F9",
  ],
  cancel: [DEFAULT_CANCEL_SHORTCUT, "CommandOrControl+Alt+Backspace", "F8"],
  commandPalette: [DEFAULT_COMMAND_PALETTE_SHORTCUT],
};

/**
 * Offered, not taken: a global combination is lost to every other app, and
 * Word marks an index entry with Alt+Shift+X.
 */
const EXTRA_SUGGESTIONS: Record<ExtraAction, readonly string[]> = {
  pasteLast: ["Alt+Shift+Z", "CommandOrControl+Alt+Shift+Z"],
  copyLast: ["Alt+Shift+X", "CommandOrControl+Alt+Shift+X"],
  // R for retry, U for undo.
  retryFailed: ["Alt+Shift+R", "CommandOrControl+Alt+Shift+R"],
  undoCancel: ["Alt+Shift+U", "CommandOrControl+Alt+Shift+U"],
  recordCall: ["Alt+Shift+M", "CommandOrControl+Alt+Shift+M"],
  // Q for question. The combinations with Space belong to other assistants.
  assistant: ["Alt+Shift+Q", "CommandOrControl+Alt+Shift+Q"],
  // Alt+Shift alone changes the keyboard layout in Windows, not with a letter.
  nextLanguage: ["Alt+Shift+L", "CommandOrControl+Alt+Shift+L"],
  notesWindow: ["Alt+Shift+N", "CommandOrControl+Alt+Shift+N"],
};

export function suggestExtra(
  config: ShortcutConfig,
  action: ExtraAction,
  states: Readonly<Record<string, ShortcutState>>,
): string | undefined {
  return EXTRA_SUGGESTIONS[action].find(
    (candidate) =>
      (states[candidate] ?? "works") === "works" &&
      !findShortcutConflict(config, action, candidate),
  );
}

/** A combination for `action` that is not in use and not known to fail. */
export function suggestShortcut(
  config: ShortcutConfig,
  action: ShortcutAction,
  states: Readonly<Record<string, ShortcutState>>,
  hooks = hooksAvailable(),
): string | undefined {
  return SUGGESTIONS[action].find(
    (candidate) =>
      (hooks || !needsHook(candidate)) &&
      (states[candidate] ?? "works") === "works" &&
      !combinationsOf(config, action).includes(candidate) &&
      !findShortcutConflict(config, action, candidate),
  );
}

/** What the keys are called in the interface language, for `displayAccelerator`. */
export function shortcutKeyNames(
  t: (key: LocaleKeys, params?: Record<string, string | number>) => string,
): Record<string, string> {
  const names: Record<string, string> = {
    Ctrl: t("studio.keys.ctrl"),
    Shift: t("studio.keys.shift"),
    Escape: t("studio.keys.esc"),
    Space: t("studio.keys.space"),
    Enter: t("studio.keys.enter"),
    Backspace: t("studio.keys.backspace"),
    Delete: t("studio.keys.delete"),
    Insert: t("studio.keys.insert"),
    Home: t("studio.keys.home"),
    End: t("studio.keys.end"),
    PageUp: t("studio.keys.pageUp"),
    PageDown: t("studio.keys.pageDown"),
    Up: t("studio.keys.up"),
    Down: t("studio.keys.down"),
    Left: t("studio.keys.left"),
    Right: t("studio.keys.right"),
    "Left Ctrl": t("studio.keys.leftCtrl"),
    "Right Ctrl": t("studio.keys.rightCtrl"),
    "Left Alt": t("studio.keys.leftAlt"),
    "Right Alt": t("studio.keys.rightAlt"),
    "Caps Lock": t("studio.keys.capsLock"),
    "Middle Mouse": t("studio.keys.middleMouse"),
    "Mouse 4": t("studio.keys.mouse", { button: 4 }),
    "Mouse 5": t("studio.keys.mouse", { button: 5 }),
  };
  for (let digit = 0; digit <= 9; digit += 1)
    names[`Numpad${digit}`] = t("studio.keys.numpad", { digit });
  return names;
}

/** The keys that paste, as they are written on the keyboard. */
export const pasteKeys = (t: Translator): string =>
  isMacPlatform() ? "⌘V" : `${t("studio.keys.ctrl")}+V`;

export function matchesShortcutEvent(
  event: KeyLike,
  accelerator: string,
): boolean {
  const mac = isMacPlatform();
  const key = mainKeyOf(event, mac);
  return (
    key !== null &&
    sameKeys([...modifiersOf(event, mac), key].join("+")) ===
      sameKeys(accelerator)
  );
}

/** Whether the main key of `accelerator` was let go, with or without its modifiers. */
export function matchesShortcutKeyUp(
  event: KeyLike,
  accelerator: string,
): boolean {
  const released = mainKeyOf(event);
  return (
    released !== null &&
    normalizeShortcutAccelerator(accelerator).split("+").at(-1) === released
  );
}
