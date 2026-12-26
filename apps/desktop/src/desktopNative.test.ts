import { after, before, beforeEach, describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  DEFAULT_TOGGLE_SHORTCUT,
  isMacPlatform,
  isModifiersOnly,
  isTauriRuntime,
  isWindowsPlatform,
  needsHook,
  normalizeShortcutAccelerator,
  registerShortcut,
  setRecordingShortcut,
  tryShortcut,
  type ShortcutPress,
} from "./desktopNative";

describe("desktop native integration helpers", () => {
  it("normalizes shortcut aliases into Tauri global-shortcut accelerators", () => {
    assert.equal(
      normalizeShortcutAccelerator("cmd + shift + m"),
      DEFAULT_TOGGLE_SHORTCUT,
    );
    assert.equal(
      normalizeShortcutAccelerator("control+shift+v"),
      "CommandOrControl+Shift+V",
    );
    assert.equal(normalizeShortcutAccelerator("option + space"), "Alt+Space");
    assert.equal(normalizeShortcutAccelerator("right ctrl"), "Right Ctrl");
    assert.equal(
      normalizeShortcutAccelerator("ctrl+MOUSE4"),
      "CommandOrControl+Mouse 4",
    );
  });

  it("detects packaged Tauri runtime without assuming browser tests are native", () => {
    assert.equal(isTauriRuntime({}), false);
    assert.equal(isTauriRuntime({ __TAURI_INTERNALS__: {} }), true);
  });

  it("knows macOS, where the shortcuts use Cmd", () => {
    assert.equal(isMacPlatform({ platform: "MacIntel" }), true);
    assert.equal(isMacPlatform({ platform: "Win32" }), false);
    assert.equal(isMacPlatform({ platform: "Linux x86_64" }), false);
  });
});

describe("shortcuts for the whole computer", () => {
  type PluginEvent = { state: "Pressed" | "Released" };
  const plugin = new Map<string, (event: PluginEvent) => void>();
  const callbacks = new Map<number, (event: unknown) => void>();
  let calls: string[] = [];
  let hook: { accelerators: string[]; recording: boolean } | undefined;
  let hookWorks = true;
  let hookListener = 0;
  const original = {
    window: Object.getOwnPropertyDescriptor(globalThis, "window"),
    navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"),
  };
  const global = (name: string, value: unknown) =>
    Object.defineProperty(globalThis, name, { value, configurable: true });

  /** Another app has this one. */
  const TAKEN = "F9";
  const invoke = async (cmd: string, args: Record<string, unknown>) => {
    if (cmd === "plugin:event|listen") hookListener = Number(args.handler);
    if (cmd === "shortcut_hook_set") {
      hook = args as typeof hook;
      return hookWorks ? hook?.accelerators : [];
    }
    if (!cmd.startsWith("plugin:global-shortcut|")) return undefined;
    const [accelerator = ""] = args.shortcuts as string[];
    calls.push(`${cmd.split("|")[1]} ${accelerator}`);
    if (cmd.endsWith("|unregister")) plugin.delete(accelerator);
    else if (accelerator === TAKEN)
      throw "HotKey already registered: HotKey { mods: Modifiers(0x0) }";
    else if (accelerator === "Nonsense") throw "Couldn't recognize it";
    else
      plugin.set(
        accelerator,
        (args.handler as { onmessage: (event: PluginEvent) => void }).onmessage,
      );
    return undefined;
  };

  before(() => {
    global("window", {
      __TAURI_INTERNALS__: {
        invoke,
        transformCallback: (callback: (event: unknown) => void) => {
          callbacks.set(callbacks.size + 1, callback);
          return callbacks.size;
        },
        unregisterCallback: () => undefined,
      },
    });
    global("navigator", { platform: "Win32" });
  });
  after(() => {
    for (const [name, descriptor] of Object.entries(original))
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
  });
  beforeEach(() => {
    calls = [];
    hookWorks = true;
  });
  const nothing = () => undefined;

  it("tells which ones the system has a hotkey for", () => {
    assert.equal(isWindowsPlatform(), true);
    for (const hotkey of ["Ctrl+Shift+M", "F13", "Ctrl+Numpad4", "Escape"])
      assert.equal(needsHook(hotkey), false, hotkey);
    for (const watched of [
      "Ctrl+Win",
      "Right Ctrl",
      "Alt+Win+K",
      "Caps Lock",
      "Ctrl+Mouse 4",
    ])
      assert.equal(needsHook(watched), true, watched);
    assert.equal(isModifiersOnly("Ctrl+Win"), true);
    assert.equal(isModifiersOnly("Right Alt"), true);
    assert.equal(isModifiersOnly("Caps Lock"), false);
  });

  it("keeps the ones that work when another app has one", async () => {
    const [taken, unknown, works] = await Promise.all([
      registerShortcut(TAKEN, nothing),
      registerShortcut("Nonsense", nothing),
      registerShortcut("Ctrl+Shift+M", nothing),
    ]);
    assert.equal(taken.state, "taken");
    assert.equal(unknown.state, "impossible");
    assert.equal(works.state, "works");
    assert.ok(plugin.has("CommandOrControl+Shift+M"));
    await works.unregister();
    assert.equal(plugin.size, 0);
  });

  it("does not let go of a shortcut that was registered again", async () => {
    const presses: string[] = [];
    const first = await registerShortcut("F8", () => presses.push("first"));
    const second = registerShortcut("F8", () => presses.push("second"));
    await first.unregister();
    plugin.get("F8")?.({ state: "Pressed" });
    assert.deepEqual(presses, ["second"]);
    await (await second).unregister();
    assert.equal(plugin.has("F8"), false);
  });

  it("has the keys without a hotkey watched, and hears about them", async () => {
    const heard: ShortcutPress["state"][] = [];
    const held = await registerShortcut("Ctrl+Win", ({ state }) =>
      heard.push(state),
    );
    const other = await registerShortcut("Right Ctrl", nothing);
    assert.equal(held.state, "works");
    assert.deepEqual(hook, {
      accelerators: ["CommandOrControl+Win", "Right Ctrl"],
      recording: false,
    });
    assert.deepEqual(calls, [], "no hotkey for them");
    for (const state of ["down", "cancelled"])
      callbacks.get(hookListener)?.({
        payload: { accelerator: "CommandOrControl+Win", state, atMs: 1 },
      });
    assert.deepEqual(heard, ["down", "cancelled"]);
    await held.unregister();
    assert.deepEqual(hook?.accelerators, ["Right Ctrl"]);
    await other.unregister();
    assert.deepEqual(hook?.accelerators, []);
  });

  it("says so when keys cannot be watched", async () => {
    hookWorks = false;
    assert.equal(await tryShortcut("Right Ctrl"), "impossible");
    global("navigator", { platform: "MacIntel" });
    hook = undefined;
    assert.equal(await tryShortcut("Right Ctrl"), "impossible");
    assert.equal(hook, undefined, "not even asked");
    global("navigator", { platform: "Win32" });
  });

  it("tries a shortcut without keeping it", async () => {
    assert.equal(await tryShortcut("F8"), "works");
    assert.equal(await tryShortcut(TAKEN), "taken");
    assert.equal(plugin.size, 0);
  });

  it("keeps the Start menu closed while a shortcut is recorded", async () => {
    await setRecordingShortcut(true);
    assert.deepEqual(hook, { accelerators: [], recording: true });
    await setRecordingShortcut(false);
    assert.deepEqual(hook, { accelerators: [], recording: false });
  });
});
