export const DEFAULT_TOGGLE_SHORTCUT = "CommandOrControl+Shift+M";

type TauriWindow = Window & {
  __TAURI_INTERNALS__?: unknown;
};

/**
 * works: the key reaches Sonolect from any app. taken: another app has it.
 * impossible: this computer cannot give it to an app at all.
 */
export type ShortcutState = "works" | "taken" | "impossible";

export type ShortcutPress = {
  /**
   * cancelled: the keys turned out to be part of another shortcut (Ctrl+Win
   * held, then an arrow key).
   */
  state: "down" | "up" | "cancelled";
  /** When the key moved. Only compared within one shortcut. */
  atMs: number;
};

export type RegisteredShortcut = {
  state: ShortcutState;
  unregister: () => Promise<void>;
};

export type NativeInsertionResult = {
  ok: boolean;
  /**
   * native-insert: pasted. clipboard-only: on the clipboard but the paste
   * keystroke failed (the user can press Ctrl+V). clipboard-fallback: nothing
   * happened natively, so copy it from the web layer.
   */
  method: "native-insert" | "clipboard-only" | "clipboard-fallback";
  status: string;
};

export function isTauriRuntime(
  win: Pick<
    TauriWindow,
    "__TAURI_INTERNALS__"
  > = globalThis.window as TauriWindow,
): boolean {
  return Boolean(win?.__TAURI_INTERNALS__);
}

/** Whether this runs on macOS, where CommandOrControl is the Cmd key. */
export function isMacPlatform(
  nav: Pick<Navigator, "platform"> | undefined = globalThis.navigator,
): boolean {
  return /Mac/i.test(nav?.platform ?? "");
}

/** Whether this runs on Windows, where keys can also be watched directly. */
export function isWindowsPlatform(
  nav: Pick<Navigator, "platform"> | undefined = globalThis.navigator,
): boolean {
  return /^Win/i.test(nav?.platform ?? "");
}

const KEY_NAMES = new Map(
  [
    ["CommandOrControl", "cmd", "command", "ctrl", "control"],
    ["Shift"],
    ["Alt", "option"],
    ["Win"],
    ["Left Ctrl"],
    ["Right Ctrl"],
    ["Left Alt"],
    ["Right Alt"],
    ["Space"],
    ["Escape", "esc"],
    ["Enter", "return"],
    ["Caps Lock"],
    ["Middle Mouse"],
    ["Mouse 4"],
    ["Mouse 5"],
  ].flatMap(([name = "", ...aliases]) =>
    [name, ...aliases].map((alias) => [withoutSpaces(alias), name] as const),
  ),
);

function withoutSpaces(name: string): string {
  return name.replaceAll(" ", "").toLowerCase();
}

export function normalizeShortcutAccelerator(shortcut: string): string {
  return shortcut
    .split("+")
    .map((part) => part.trim())
    .filter(Boolean)
    .map(
      (part) =>
        KEY_NAMES.get(withoutSpaces(part)) ??
        (part.length === 1 ? part.toUpperCase() : part),
    )
    .join("+");
}

const MODIFIERS = new Set(["CommandOrControl", "Shift", "Alt", "Win"]);
const HOOK_ONLY =
  /^(Win|(Left|Right) (Ctrl|Alt)|Caps Lock|Middle Mouse|Mouse [45])$/;

/** Whether `accelerator` has no key besides Ctrl, Alt, Shift and Win. */
export function isModifiersOnly(accelerator: string): boolean {
  return normalizeShortcutAccelerator(accelerator)
    .split("+")
    .every((part) => MODIFIERS.has(part) || /^(Left|Right) /.test(part));
}

/**
 * Whether the system has no hotkey for `accelerator`, so that the keys must be
 * watched one by one (input_hook.rs).
 */
export function needsHook(accelerator: string): boolean {
  return (
    isModifiersOnly(accelerator) ||
    normalizeShortcutAccelerator(accelerator)
      .split("+")
      .some((part) => HOOK_ONLY.test(part))
  );
}

/** Whether keys can be watched one by one here: the Windows app only. */
export function hooksAvailable(): boolean {
  return isTauriRuntime() && isWindowsPlatform();
}

const SHORTCUT_EVENT = "sonolect://shortcut";

type PressListener = (press: ShortcutPress) => void;
/** Who hears about each accelerator. The last to register it has it. */
const listeners = new Map<string, PressListener>();
let recordingShortcut = false;
let hookNews: Promise<unknown> | undefined;

/**
 * One change of the shortcuts at a time: a shortcut let go and taken again at
 * once must not end up let go.
 */
let lastChange: Promise<unknown> = Promise.resolve();
function inOrder<T>(change: () => Promise<T>): Promise<T> {
  const result = lastChange.then(change, change);
  lastChange = result.catch(() => undefined);
  return result;
}

/** Tells the native side which keys to watch, and returns those it does. */
async function updateHook(): Promise<string[]> {
  hookNews ??= import("@tauri-apps/api/event")
    .then(({ listen }) =>
      listen<ShortcutPress & { accelerator: string }>(
        SHORTCUT_EVENT,
        ({ payload }) => listeners.get(payload.accelerator)?.(payload),
      ),
    )
    .catch((error: unknown) => {
      // The next change of the shortcuts tries again.
      hookNews = undefined;
      throw error;
    });
  await hookNews;
  const { invoke } = await import("@tauri-apps/api/core");
  const watched = await invoke<string[] | null>("shortcut_hook_set", {
    accelerators: [...listeners.keys()].filter(needsHook),
    recording: recordingShortcut,
  });
  return watched ?? [];
}

async function takeShortcut(accelerator: string): Promise<ShortcutState> {
  if (needsHook(accelerator)) {
    if (!hooksAvailable()) return "impossible";
    return (await updateHook()).includes(accelerator) ? "works" : "impossible";
  }
  const plugin = await import("@tauri-apps/plugin-global-shortcut");
  // It may still be registered from before the page was reloaded.
  await plugin.unregister(accelerator).catch(() => undefined);
  await plugin.register(accelerator, (event) =>
    listeners.get(accelerator)?.({
      state: event.state === "Pressed" ? "down" : "up",
      atMs: performance.now(),
    }),
  );
  return "works";
}

async function letShortcutGo(accelerator: string): Promise<void> {
  if (needsHook(accelerator)) {
    if (hooksAvailable()) await updateHook();
    return;
  }
  const plugin = await import("@tauri-apps/plugin-global-shortcut");
  await plugin.unregister(accelerator);
}

/**
 * Takes one shortcut for the whole computer and tells `onPress` about it.
 * Never fails: the state says whether it works.
 */
export function registerShortcut(
  shortcut: string,
  onPress: PressListener,
): Promise<RegisteredShortcut> {
  const accelerator = normalizeShortcutAccelerator(shortcut);
  return inOrder(async () => {
    if (!isTauriRuntime())
      return { state: "impossible", unregister: async () => undefined };
    listeners.set(accelerator, onPress);
    let state: ShortcutState;
    try {
      state = await takeShortcut(accelerator);
    } catch (error) {
      state = /already registered/i.test(String(error))
        ? "taken"
        : "impossible";
    }
    if (state !== "works") listeners.delete(accelerator);
    return {
      state,
      unregister: () =>
        inOrder(async () => {
          // Registered again since then: it is not this one's to let go.
          if (listeners.get(accelerator) !== onPress) return;
          listeners.delete(accelerator);
          await letShortcutGo(accelerator).catch(() => undefined);
        }),
    };
  });
}

/** Whether `shortcut` could be taken now. It is let go at once. */
export async function tryShortcut(shortcut: string): Promise<ShortcutState> {
  const { state, unregister } = await registerShortcut(
    shortcut,
    () => undefined,
  );
  await unregister();
  return state;
}

/**
 * While a new shortcut is being recorded, the Windows key opens no menu over
 * the window that waits for it.
 */
export function setRecordingShortcut(recording: boolean): Promise<void> {
  return inOrder(async () => {
    recordingShortcut = recording;
    if (hooksAvailable()) await updateHook();
  }).catch(() => undefined);
}

/**
 * Before pasting a bubble dictation: if clicking the bubble moved focus to
 * Sonolect, give it back to the app the user was dictating into (Windows).
 */
export async function restoreDictationTarget(): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke<boolean>("bubble_restore_target");
  } catch {
    // Older shell or unsupported platform: paste into whatever has focus.
  }
}

/**
 * Pastes `text` as it is into the app in front, then presses Enter there when
 * the dictation asked for it.
 */
export async function insertTextIntoActiveApp(
  text: string,
  pressEnter = false,
): Promise<NativeInsertionResult> {
  if (!text && !pressEnter) {
    return {
      ok: false,
      method: "clipboard-fallback",
      status: "Nothing to insert yet.",
    };
  }

  if (!isTauriRuntime()) {
    return {
      ok: false,
      method: "clipboard-fallback",
      status: "Native insertion is only available in the packaged desktop app.",
    };
  }

  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const result = await invoke<NativeInsertionResult>(
      "insert_text_into_active_app",
      { text, pressEnter },
    );
    return result;
  } catch (error) {
    return {
      ok: false,
      method: "clipboard-fallback",
      status: `Native insertion failed: ${error instanceof Error ? error.message : "unknown error"}`,
    };
  }
}
