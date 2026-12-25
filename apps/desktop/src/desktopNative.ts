export const DEFAULT_TOGGLE_SHORTCUT = "CommandOrControl+Shift+M";
export const DEFAULT_PUSH_TO_TALK_SHORTCUT = "CommandOrControl+Shift+V";

type TauriWindow = Window & {
  __TAURI_INTERNALS__?: unknown;
};

export type NativeShortcutRegistration = {
  enabled: boolean;
  status: string;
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

export type RegisterShortcutOptions = {
  toggleShortcut?: string;
  pushToTalkShortcut?: string;
  onToggle: () => void;
  onPushToTalkStart: () => void;
  onPushToTalkStop: () => void;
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

export function normalizeShortcutAccelerator(shortcut: string): string {
  return shortcut
    .split("+")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const lower = part.toLowerCase();
      if (
        lower === "cmd" ||
        lower === "command" ||
        lower === "ctrl" ||
        lower === "control"
      ) {
        return "CommandOrControl";
      }
      if (lower === "shift") return "Shift";
      if (lower === "alt" || lower === "option") return "Alt";
      const keyAliases: Record<string, string> = {
        space: "Space",
        esc: "Escape",
        escape: "Escape",
        enter: "Enter",
        return: "Enter",
      };
      if (keyAliases[lower]) return keyAliases[lower];
      return part.length === 1 ? part.toUpperCase() : part;
    })
    .join("+");
}

export async function registerNativeDictationShortcuts({
  toggleShortcut = DEFAULT_TOGGLE_SHORTCUT,
  pushToTalkShortcut = DEFAULT_PUSH_TO_TALK_SHORTCUT,
  onToggle,
  onPushToTalkStart,
  onPushToTalkStop,
}: RegisterShortcutOptions): Promise<NativeShortcutRegistration> {
  if (!isTauriRuntime()) {
    return {
      enabled: false,
      status: "Native shortcuts are available in the packaged desktop app.",
      unregister: async () => undefined,
    };
  }

  try {
    const plugin = await import("@tauri-apps/plugin-global-shortcut");
    const toggle = normalizeShortcutAccelerator(toggleShortcut);
    const pushToTalk = normalizeShortcutAccelerator(pushToTalkShortcut);
    const registered: string[] = [];

    try {
      await plugin.unregister(toggle);
    } catch {
      // The shortcut may not have been registered by a previous app instance.
    }
    try {
      await plugin.unregister(pushToTalk);
    } catch {
      // The shortcut may not have been registered by a previous app instance.
    }

    try {
      await plugin.register(toggle, (event) => {
        if (event.state === "Pressed") onToggle();
      });
      registered.push(toggle);
      await plugin.register(pushToTalk, (event) => {
        if (event.state === "Pressed") onPushToTalkStart();
        if (event.state === "Released") onPushToTalkStop();
      });
      registered.push(pushToTalk);
    } catch (error) {
      await Promise.allSettled(
        registered.map((accelerator) => plugin.unregister(accelerator)),
      );
      throw error;
    }

    return {
      enabled: true,
      status: `Global shortcuts registered: ${toggle} and ${pushToTalk}.`,
      unregister: async () => {
        await plugin.unregister(toggle);
        await plugin.unregister(pushToTalk);
      },
    };
  } catch (error) {
    return {
      enabled: false,
      status: `Global shortcut registration failed: ${error instanceof Error ? error.message : "unknown error"}`,
      unregister: async () => undefined,
    };
  }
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
