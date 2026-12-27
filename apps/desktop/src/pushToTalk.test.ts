import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { practiseIn } from "./practice";
import { bindDictationShortcuts } from "./pushToTalk";
import { defaultShortcuts, type ShortcutConfig } from "./shortcuts";
import { useBubbleMessages } from "./bubbleMessages";
import { useDictationSettings } from "./dictationSettings";
import { startDictationSounds } from "./dictationSounds";
import { useShortcutTrouble } from "./shortcutTrouble";
import { useDesktopStore } from "./store/appStore";

type PluginEvent = { state: "Pressed" | "Released" };

const TOGGLE = "CommandOrControl+Shift+M";
const HOLD = "F9";
const CONFIG: ShortcutConfig = { ...defaultShortcuts(false), pushToTalk: HOLD };
const original = useDesktopStore.getState();

describe("the shortcuts that start and end a dictation", () => {
  const registered = new Map<string, (event: PluginEvent) => void>();
  const names = ["window", "document", "navigator"] as const;
  const globals = names.map(
    (name) =>
      [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
  );
  const listeners = new Map<string, () => void>();
  let takenElsewhere = new Set<string>();
  let focused = false;
  let release = () => undefined as void;
  let log: string[] = [];
  let toasts: string[] = [];
  const state = useDesktopStore.getState;

  const invoke = async (cmd: string, args: Record<string, unknown>) => {
    if (!cmd.startsWith("plugin:global-shortcut|")) return undefined;
    const [accelerator = ""] = args.shortcuts as string[];
    if (cmd.endsWith("|unregister")) registered.delete(accelerator);
    else if (takenElsewhere.has(accelerator))
      throw "HotKey already registered: HotKey";
    else
      registered.set(
        accelerator,
        (args.handler as { onmessage: (event: PluginEvent) => void }).onmessage,
      );
    return undefined;
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
  const pause = (ms: number) =>
    new Promise((resolve) => setTimeout(resolve, ms));
  const press = (accelerator: string) =>
    registered.get(accelerator)?.({ state: "Pressed" });
  const letGo = (accelerator: string) =>
    registered.get(accelerator)?.({ state: "Released" });

  before(() => {
    const values = {
      window: {
        __TAURI_INTERNALS__: { invoke, transformCallback: () => 1 },
        addEventListener: (type: string, listener: () => void) =>
          listeners.set(type, listener),
        removeEventListener: (type: string) => listeners.delete(type),
      },
      document: { hasFocus: () => focused },
      navigator: { platform: "Linux x86_64" },
    };
    for (const name of names)
      Object.defineProperty(globalThis, name, {
        value: values[name],
        configurable: true,
      });
  });
  after(() => {
    for (const [name, descriptor] of globals)
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
  });

  beforeEach(async () => {
    log = [];
    toasts = [];
    takenElsewhere = new Set();
    // The recorder itself is tested in dictationFlow.test.ts.
    useDesktopStore.setState({
      recordingState: "idle",
      shortcutStates: {},
      startedByHold: false,
      queuedCapture: undefined,
      startVoiceCapture: async (source = "app", byHold = false) => {
        if (state().recordingState !== "idle") return;
        log.push(`start ${source}`);
        useDesktopStore.setState({
          recordingState: "recording",
          dictationSource: source,
          startedByHold: byHold,
        });
      },
      stopVoiceCapture: () => {
        log.push("stop");
        useDesktopStore.setState({ recordingState: "idle" });
      },
      cancelVoiceCapture: () => {
        log.push("cancel");
        useDesktopStore.setState({ recordingState: "idle" });
      },
      addToast: (message) => toasts.push(message),
    });
  });
  afterEach(async () => {
    release();
    await settle();
    assert.equal(registered.size, 0, "all let go");
    useDesktopStore.setState(original, true);
  });

  const bind = async (config = CONFIG) => {
    release = bindDictationShortcuts(config);
    await settle();
  };

  it("keeps the other shortcut when one is taken, and says which", async () => {
    focused = true;
    takenElsewhere.add(TOGGLE);
    await bind();
    assert.deepEqual([...registered.keys()], [HOLD]);
    assert.deepEqual(state().shortcutStates, {
      [TOGGLE]: "taken",
      [HOLD]: "works",
    });
    assert.equal(toasts.length, 1);
    assert.match(toasts[0] ?? "", /Ctrl\+.+\+M/);

    // Tried again when the window is used, without saying it again.
    listeners.get("focus")?.();
    await settle();
    assert.equal(toasts.length, 1);
    takenElsewhere.clear();
    listeners.get("focus")?.();
    await settle();
    assert.equal(state().shortcutStates[TOGGLE], "works");
    focused = false;
  });

  it("finds out by itself when a taken shortcut is free", async (test) => {
    test.mock.timers.enable({ apis: ["setTimeout"] });
    const soon = () =>
      new Promise((resolve) => setImmediate(() => setImmediate(resolve)));
    takenElsewhere.add(TOGGLE);
    release = bindDictationShortcuts(CONFIG);
    await soon();
    // The window is in the tray: no toast that nobody would see.
    assert.equal(toasts.length, 0);
    assert.deepEqual(useShortcutTrouble.getState().taken, [TOGGLE]);
    assert.equal(useBubbleMessages.getState().waiting.length, 1);

    test.mock.timers.tick(30_000);
    await soon();
    assert.equal(registered.has(TOGGLE), false);
    takenElsewhere.clear();
    test.mock.timers.tick(30_000);
    await soon();
    assert.equal(registered.has(TOGGLE), true);
    assert.equal(state().shortcutStates[TOGGLE], "works");
    assert.deepEqual(useShortcutTrouble.getState().taken, []);
    assert.equal(useBubbleMessages.getState().waiting.length, 0);
    test.mock.timers.reset();
  });

  it("stays registered when it is let go and taken again at once", async () => {
    bindDictationShortcuts(CONFIG)();
    await bind();
    assert.deepEqual([...registered.keys()].sort(), [TOGGLE, HOLD].sort());
  });

  it("dictates while the key is held, and goes on after a tap", async () => {
    await bind();
    press(HOLD);
    await pause(320);
    letGo(HOLD);
    assert.deepEqual(log, ["start hotkey", "stop"]);
    press(HOLD);
    letGo(HOLD);
    assert.equal(state().recordingState, "recording");
    press(HOLD);
    letGo(HOLD);
    assert.deepEqual(log.slice(2), ["start hotkey", "stop"]);
  });

  it("is heard to go on without the key, once for each tap", async () => {
    await bind();
    const { sounds } = useDictationSettings.getState();
    useDictationSettings.setState({ sounds: true });
    const played: string[] = [];
    const stop = startDictationSounds(async (name) => void played.push(name));
    press(HOLD);
    letGo(HOLD);
    assert.deepEqual(played, ["start", "locked"]);
    press(HOLD);
    letGo(HOLD);
    played.length = 0;
    // The tap before says nothing about the one that is held now.
    press(HOLD);
    await pause(320);
    assert.deepEqual(played, ["start"]);
    letGo(HOLD);
    assert.ok(!played.includes("locked"));
    stop();
    useDictationSettings.setState({ sounds });
  });

  it("is a recording of Sonolect when that is in front, or practice", async () => {
    await bind();
    focused = true;
    press(TOGGLE);
    press(TOGGLE);
    const stop = practiseIn(() => undefined);
    press(TOGGLE);
    press(TOGGLE);
    stop();
    focused = false;
    assert.deepEqual(log, ["start app", "stop", "start hotkey", "stop"]);
  });

  it("does not end a dictation started with the other shortcut", async () => {
    await bind();
    press(TOGGLE);
    press(HOLD);
    await pause(320);
    letGo(HOLD);
    assert.deepEqual(log, ["start hotkey"]);
    press(TOGGLE);
    assert.deepEqual(log, ["start hotkey", "stop"]);
  });

  it("gives way to the other shortcut pressed with it", async () => {
    await bind();
    press(HOLD);
    press(TOGGLE);
    letGo(HOLD);
    assert.deepEqual(log, ["start hotkey", "cancel", "start hotkey"]);
    assert.equal(state().recordingState, "recording");
  });

  it("ends a dictation that waits when the key is let go, not after a tap", async () => {
    await bind();
    const waiting = () =>
      useDesktopStore.setState({
        recordingState: "uploading",
        dictationSource: "hotkey",
      });
    waiting();
    press(HOLD);
    assert.equal(state().queuedCapture, "hotkey");
    await pause(320);
    letGo(HOLD);
    // What was said is kept: it only takes nothing more in.
    assert.equal(state().queuedCapture, "hotkey");
    assert.equal(state().startedByHold, false);
    state().queueCapture(undefined);
    press(HOLD);
    letGo(HOLD);
    assert.equal(state().queuedCapture, "hotkey");
    assert.equal(state().startedByHold, true, "it goes on without the key");
    press(HOLD);
    letGo(HOLD);
    assert.equal(state().queuedCapture, undefined, "too short to be a phrase");
    assert.deepEqual(log, []);
  });

  it("gives every combination of an action the same work", async () => {
    await bind({ ...CONFIG, also: { toggle: ["F13"] } });
    press("F13");
    press(TOGGLE);
    assert.deepEqual(log, ["start hotkey", "stop"]);
  });
});
