import { strict as assert } from "node:assert";
import { after, before, beforeEach, describe, it } from "node:test";
import { messageNow, unsay } from "./bubbleMessages";
import { showBubbleAgain, useBubblePlace } from "./bubblePlace";
import { useDictationSettings } from "./dictationSettings";
import type { DictationOutcome, DictationSource } from "./dictationBubble";
import type { Translator } from "./i18n";
import { useModelNow } from "./modelNow";
import { useLanguageChange } from "./nextLanguage";
import { useSelectionRewrite } from "./selectionRewrite";
import { takeTarget } from "./settingsPage";
import { shortcutIsFine, shortcutIsTaken } from "./shortcutTrouble";
import { useDesktopStore, type RecordingState } from "./store/appStore";
import {
  bubbleItems,
  bubbleMenu,
  hideBubbleFromSharing,
  restoreBubbleSharing,
  startTrayBridge,
  trayView,
  type LastDictation,
  type TrayFacts,
  type TrayItem,
  type TrayView,
} from "./trayBridge";

const LANGUAGES = [
  { code: "auto", name: "Auto", nativeName: "Auto" },
  { code: "fr", name: "French", nativeName: "Français" },
];

/** Shows keys and their parameters instead of texts. */
const t = ((key: string, params?: Record<string, unknown>) =>
  params ? `${key} ${Object.values(params).join(" ")}` : key) as Translator;

const facts = (change: Partial<TrayFacts> = {}): TrayFacts => ({
  state: "idle",
  dictation: true,
  cancellable: false,
  hasLast: false,
  microphones: [],
  micDeviceId: "",
  languages: LANGUAGES,
  language: "auto",
  cleanupLevel: "off",
  quietVoice: false,
  bubbleHidden: false,
  bubbleOff: false,
  modelLoaded: false,
  looksForUpdates: false,
  ...change,
});

function find(items: TrayItem[], id: string): TrayItem | undefined {
  for (const item of items) {
    if (item.kind === "line") continue;
    if (item.id === id) return item;
    const inside = item.kind === "menu" ? find(item.items, id) : undefined;
    if (inside) return inside;
  }
  return undefined;
}

function choice(view: TrayView, id: string) {
  const item = find(view.items, id);
  assert.ok(item?.kind === "choice", id);
  return item;
}

function action(view: TrayView, id: string) {
  const item = find(view.items, id);
  assert.ok(item?.kind === "action", id);
  return item;
}

describe("tray: what it says", () => {
  it("shows a shortcut that another app has, below everything else", () => {
    const view = trayView(facts({ shortcut: { keys: "F9", mark: true } }), t);
    assert.equal(view.state, "problem");
    assert.equal(view.tooltip, "studio.tray.shortcutTaken F9");
    const [first] = view.items;
    assert.ok(first?.kind === "action" && first.id === "shortcut");
    assert.equal(first.label, "studio.tray.changeShortcut F9");
    // The user has looked at it: the icon is as always, the entry stays.
    const seen = trayView(facts({ shortcut: { keys: "F9", mark: false } }), t);
    assert.equal(seen.state, "idle");
    assert.ok(find(seen.items, "shortcut"));
    const busy = trayView(
      facts({ state: "listening", shortcut: { keys: "F9", mark: true } }),
      t,
    );
    assert.equal(busy.state, "listening");
    assert.equal(busy.tooltip, "studio.tray.listening");
    assert.equal(find(trayView(facts(), t).items, "shortcut"), undefined);
  });

  it("tells the native side what to say without a page", () => {
    assert.equal(trayView(facts(), t).stopped, "studio.tray.stopped");
  });

  it("offers what fits the moment", () => {
    const idle = trayView(facts(), t);
    assert.equal(idle.tooltip, "Sonolect");
    assert.equal(action(idle, "toggle").label, "studio.tray.start");
    assert.equal(action(idle, "cancel").enabled, false);
    assert.equal(action(idle, "paste-last").enabled, false);
    assert.equal(action(idle, "ask").label, "studio.tray.ask");
    assert.equal(action(idle, "notes").label, "studio.tray.notes");
    // The native side refuses a menu without these two.
    assert.ok(action(idle, "open") && action(idle, "quit"));

    const listening = trayView(
      facts({ state: "listening", cancellable: true, hasLast: true }),
      t,
    );
    assert.equal(listening.tooltip, "studio.tray.listening");
    assert.equal(action(listening, "toggle").label, "studio.tray.stop");
    assert.equal(action(listening, "cancel").enabled, true);
    assert.equal(action(listening, "copy-last").enabled, true);

    const studio = trayView(facts({ state: "listening", dictation: false }), t);
    assert.equal(studio.tooltip, "studio.tray.recording");
    assert.equal(action(studio, "toggle").label, "studio.tray.stopRecording");
  });

  it("offers to bring a dictation back in the place of the cancel", () => {
    const view = trayView(facts({ undoable: true }), t);
    assert.equal(action(view, "undo-cancel").enabled, true);
    assert.equal(find(view.items, "cancel"), undefined);
  });

  it("offers to try a dictation again only when one failed", () => {
    assert.equal(find(trayView(facts(), t).items, "retry-failed"), undefined);
    const view = trayView(facts({ failed: true }), t);
    assert.equal(action(view, "retry-failed").enabled, true);
    const busy = trayView(facts({ failed: true, state: "listening" }), t);
    assert.equal(action(busy, "retry-failed").enabled, false);
  });

  it("starts and ends the recording of a call", () => {
    const idle = trayView(facts(), t);
    assert.equal(action(idle, "call").label, "studio.tray.recordCall");
    const call = trayView(facts({ call: "recording" }), t);
    assert.equal(action(call, "call").label, "studio.tray.stopCall");
    assert.equal(call.tooltip, "studio.tray.inCall");
    // The icon shows it, and a dictation can still be started.
    assert.equal(call.state, "listening");
    assert.equal(action(call, "toggle").label, "studio.tray.start");
    const busy = trayView(facts({ call: "busy" }), t);
    assert.equal(action(busy, "call").enabled, false);
    // A dictation meanwhile is what matters more.
    const both = trayView(facts({ call: "recording", state: "working" }), t);
    assert.equal(both.tooltip, "studio.tray.working");
  });

  it("says what went wrong", () => {
    const view = trayView(facts({ state: "problem", problem: "No sound." }), t);
    assert.equal(view.tooltip, "studio.tray.problem No sound.");
  });

  it("ticks the microphone and the language in use", () => {
    const view = trayView(
      facts({
        microphones: [
          { deviceId: "a:1", label: "Desk" },
          { deviceId: "b", label: "" },
        ],
        micDeviceId: "a:1",
        language: "fr",
      }),
      t,
    );
    assert.equal(choice(view, "microphone:").checked, false);
    assert.equal(choice(view, "microphone:a:1").checked, true);
    assert.equal(choice(view, "microphone:b").label, "studio.mic.numbered 2");
    assert.equal(choice(view, "language:fr").checked, true);
    assert.equal(
      choice(view, "language:auto").label,
      "studio.settings.languageAuto",
    );
  });
});

describe("bubble: what a right click offers", () => {
  it("has the choices of the tray, and its own", () => {
    const now = facts({ hasLast: true, language: "fr", cleanupLevel: "light" });
    const items = bubbleItems(now, t);
    const ids = items.map((item) => (item.kind === "line" ? "-" : item.id));
    assert.deepEqual(ids, [
      "paste-last",
      "copy-last",
      "call",
      "-",
      "languages",
      "microphones",
      "cleanup",
      "-",
      "hide-bubble",
      "more",
      "settings",
      "open",
      "notes",
    ]);
    const tray = trayView(now, t).items;
    for (const id of [
      "paste-last",
      "languages",
      "microphones",
      "cleanup",
      "quiet-voice",
      "hide-bubble",
      "shortcuts",
      "open",
      "notes",
    ])
      assert.deepEqual(find(items, id), find(tray, id), id);
    const ticked = ["off", "light", "medium", "strong"].map((level) => {
      const item = find(items, `cleanup:${level}`);
      return item?.kind === "choice" && item.checked;
    });
    assert.deepEqual(ticked, [false, true, false, false]);
  });

  it("starts the programs of the user's own", () => {
    const one = { id: "a1", name: "my words.ps1" };
    const two = { id: "b2", name: "to list.exe" };
    const labels = (programs: (typeof one)[]) => {
      const items = bubbleItems(facts({ programs }), t);
      const menu = find(items, "own-programs");
      return menu?.kind === "menu"
        ? menu.items.map((item) => item.kind !== "line" && item.label)
        : items.flatMap((item) =>
            item.kind !== "line" && item.id.startsWith("own-program:")
              ? [item.label]
              : [],
          );
    };
    assert.deepEqual(labels([]), []);
    assert.deepEqual(labels([one]), ["studio.tray.ownProgram my words.ps1"]);
    assert.deepEqual(labels([one, two]), ["my words.ps1", "to list.exe"]);
    // The bubble can be hidden: they are in the tray too, further down.
    const { items } = trayView(facts({ programs: [one] }), t);
    const more = find(items, "more");
    assert.ok(more?.kind === "menu");
    assert.ok(find(more.items, "own-program:a1"));
  });

  it("says that it listens for words, and lets go of them with one click", () => {
    const words = "Hey Sonolect";
    const choiceOf = (view: { items: TrayItem[] }) => {
      const item = find(view.items, "spoken-start");
      return item?.kind === "choice" ? [item.label, item.checked] : undefined;
    };
    const label = `studio.tray.spokenStart ${words}`;
    const off = { words, on: false, listens: false };
    const view = trayView(facts({ spokenStart: off }), t);
    assert.equal(view.tooltip, "Sonolect");
    assert.deepEqual(choiceOf(view), [label, false]);
    const on = { spokenStart: { words, on: true, listens: true } };
    const listens = trayView(facts(on), t);
    assert.equal(listens.tooltip, `studio.tray.waits ${words}`);
    assert.deepEqual(choiceOf(listens), [label, true]);
    // What the microphone is used for now comes first.
    for (const now of [{ state: "listening" }, { call: "recording" }] as const)
      assert.notEqual(
        trayView(facts({ ...on, ...now }), t).tooltip,
        listens.tooltip,
      );
    assert.equal(choiceOf(trayView(facts(), t)), undefined);
  });

  it("keeps what is wanted now and then in a menu of its own", () => {
    const inMore = (items: TrayItem[]) => {
      const more = find(items, "more");
      assert.ok(more?.kind === "menu");
      return more.items.map((item) => (item.kind === "line" ? "-" : item.id));
    };
    const windows = facts({ looksForUpdates: true });
    assert.deepEqual(inMore(trayView(windows, t).items), [
      "quiet-voice",
      "shortcuts",
      "free-model",
      "look-for-updates",
      "hide-bubble",
    ]);
    // Who hides it has it under the pointer.
    assert.deepEqual(inMore(bubbleItems(windows, t)), [
      "quiet-voice",
      "shortcuts",
      "free-model",
      "look-for-updates",
    ]);
    for (const gone of [{ bubbleHidden: true }, { bubbleOff: true }])
      assert.equal(
        find(trayView(facts(gone), t).items, "hide-bubble"),
        undefined,
      );
    assert.equal(
      find(trayView(facts(), t).items, "look-for-updates"),
      undefined,
    );
    // Short enough to be read at a glance: four of these are lines.
    assert.ok(trayView(windows, t).items.length <= 17);
  });

  it("offers to free the memory only while a model is in it, unused", () => {
    const enabled = (change: Partial<TrayFacts>) =>
      action(trayView(facts(change), t), "free-model").enabled;
    assert.equal(enabled({}), false);
    assert.equal(enabled({ modelLoaded: true }), true);
    assert.equal(enabled({ modelLoaded: true, state: "listening" }), false);
    assert.equal(enabled({ modelLoaded: true, state: "working" }), false);
    assert.equal(enabled({ modelLoaded: true, call: "recording" }), false);
  });

  it("can be called back from the tray, while it is hidden only", () => {
    assert.equal(find(trayView(facts(), t).items, "show-bubble"), undefined);
    const waiting = (free: boolean) =>
      trayView(facts({ update: { version: "0.2.0", free } }), t);
    assert.equal(find(trayView(facts(), t).items, "update"), undefined);
    assert.equal(
      action(waiting(true), "update").label,
      "studio.tray.update 0.2.0",
    );
    // A recording is not cut off by an update.
    assert.equal(action(waiting(false), "update").enabled, false);

    const hidden = trayView(facts({ bubbleHidden: true }), t);
    assert.equal(action(hidden, "show-bubble").enabled, true);
  });
});

const views: TrayView[] = [];
const commands: string[] = [];
const pasted: Array<Record<string, unknown>> = [];
const answers: Array<{ number: number; answer: string }> = [];
let refuses = "";
/** What Sonolect was started for, until the page asks. */
let startedFor: string | null = null;
const callbacks = new Map<number, (value: unknown) => void>();
let listener: number | undefined;

const tauri = {
  transformCallback(callback: (value: unknown) => void) {
    const id = callbacks.size + 1;
    callbacks.set(id, callback);
    return id;
  },
  unregisterCallback: () => undefined,
  async invoke(command: string, args: Record<string, unknown> = {}) {
    if (command === "plugin:event|listen") {
      assert.equal(views.length, 0, "it listens before it says so");
      listener = Number(args.handler);
      return listener;
    }
    // The log has tests of its own.
    if (command === "diagnostics_note") return undefined;
    if (command === "command_waiting") {
      assert.ok(listener !== undefined, "it listens before it asks");
      const word = startedFor;
      startedFor = null;
      return word;
    }
    if (command === refuses) {
      commands.push(command);
      throw "The bubble could not be hidden from screen sharing.";
    }
    if (command === "command_answer")
      answers.push(args as (typeof answers)[number]);
    if (command === "tray_update") views.push(args.view as TrayView);
    else commands.push(command);
    if (command === "dictation_target_remember") return { id: 7 };
    if (command === "insert_text_into_active_app") {
      pasted.push(args);
      return { ok: true, method: "paste", status: "" };
    }
    return undefined;
  },
};

async function settle() {
  for (let round = 0; round < 5; round += 1)
    await new Promise((resolve) => setTimeout(resolve, 5));
}

function choose(id: string) {
  assert.ok(listener !== undefined);
  callbacks.get(listener)?.({ event: "", id: listener, payload: id });
}

const latest = () => {
  const view = views.at(-1);
  assert.ok(view);
  return view;
};

const asked: string[] = [];
const original = useDesktopStore.getState();

function capture(
  dictationSource: DictationSource,
  recordingState: RecordingState,
  dictationOutcome?: DictationOutcome,
) {
  useDesktopStore.setState({
    dictationSource,
    recordingState,
    dictationOutcome,
    queuedCapture: undefined,
  });
}

let outcome: DictationOutcome = { kind: "inserted", text: "Hello" };
let lastText: string | undefined;
const last: LastDictation = {
  text: () => lastText,
  paste: async () => {
    asked.push("paste");
    return outcome;
  },
  copy: async () => {
    asked.push("copy");
    return true;
  },
};

describe("tray: what is chosen there", () => {
  let stop: () => void = () => undefined;
  let plug: () => void = () => undefined;
  let devices = [{ kind: "audioinput", deviceId: "desk", label: "Desk" }];

  before(async () => {
    const globals = globalThis as unknown as Record<string, unknown>;
    globals.window = globalThis;
    globals.__TAURI_INTERNALS__ = tauri;
    globals.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener: () => undefined,
    };
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        platform: "Win32",
        mediaDevices: {
          enumerateDevices: async () => devices,
          addEventListener: (_: string, changed: () => void) => {
            plug = changed;
          },
          removeEventListener: () => undefined,
        },
      },
    });
    useDesktopStore.setState({
      startVoiceCapture: async (source) => void asked.push(`start ${source}`),
      stopVoiceCapture: () => void asked.push("stop"),
      cancelVoiceCapture: () => void asked.push("cancel"),
      toggleRecording: (source) => void asked.push(`toggle ${source}`),
      queueCapture: (source) => void asked.push(`queue ${source}`),
      setMicDeviceId: (id) => void asked.push(`microphone ${id}`),
      setSttLanguage: (code) => void asked.push(`language ${code}`),
      setActiveView: (view) => void asked.push(`view ${view}`),
    });
    stop = startTrayBridge({ last, languages: LANGUAGES });
    await settle();
  });

  after(async () => {
    stop();
    useDesktopStore.setState(original);
    await settle();
  });

  beforeEach(async () => {
    lastText = undefined;
    refuses = "";
    capture("hotkey", "idle");
    await settle();
    asked.length = 0;
    commands.length = 0;
  });

  it("opens the setting of a shortcut that another app has", async () => {
    shortcutIsTaken("F9", false);
    await settle();
    assert.equal(latest().state, "problem");
    choose("shortcut");
    await settle();
    assert.deepEqual(asked, ["view settings"]);
    assert.deepEqual(commands, ["bubble_open_main"]);
    assert.equal(takeTarget(), "shortcuts");
    assert.equal(latest().state, "idle", "the user knows");
    shortcutIsFine("F9", true);
    await settle();
    assert.equal(find(latest().items, "shortcut"), undefined);
  });

  it("has the bubble say where a closed window went", async () => {
    const kept = new Map<string, string>();
    const had = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => kept.get(key) ?? null,
        setItem: (key: string, value: string) => kept.set(key, value),
      },
    });
    try {
      choose("in-tray");
      assert.equal(messageNow()?.code, "staysInTray");
      unsay("staysInTray");
      choose("in-tray");
      assert.equal(messageNow(), undefined);
    } finally {
      if (had) Object.defineProperty(globalThis, "localStorage", had);
      else Reflect.deleteProperty(globalThis, "localStorage");
    }
  });

  it("follows a dictation, and says each thing once", async () => {
    capture("hotkey", "recording");
    assert.equal(latest().state, "listening");
    capture("hotkey", "uploading");
    assert.equal(latest().state, "working");
    capture("hotkey", "completed");
    const count = views.length;
    // Still pasting: nothing new to say, whatever else changes in the store.
    useDesktopStore.setState({ liveTranscript: "Hello" });
    assert.equal(views.length, count);
    lastText = "Hello";
    capture("hotkey", "completed", { kind: "inserted", text: "Hello" });
    assert.equal(latest().state, "idle");
    assert.equal(action(latest(), "paste-last").enabled, true);
    capture("hotkey", "completed", { kind: "error", message: "No sound." });
    assert.equal(latest().state, "problem");
    capture("app", "recording");
    assert.equal(latest().state, "listening");
    assert.equal(action(latest(), "cancel").enabled, false);
  });

  it("starts, stops and cancels only what is there", () => {
    choose("stop");
    choose("cancel");
    assert.deepEqual(asked, []);
    choose("start");
    choose("toggle");
    assert.deepEqual(asked, ["toggle hotkey", "toggle hotkey"]);

    asked.length = 0;
    capture("hotkey", "recording");
    choose("start");
    assert.deepEqual(asked, []);
    choose("stop");
    choose("cancel");
    assert.deepEqual(asked, ["stop", "cancel"]);

    asked.length = 0;
    capture("hotkey", "requesting-permission");
    choose("start");
    assert.deepEqual(asked, ["start hotkey"]);

    asked.length = 0;
    capture("app", "recording");
    choose("cancel");
    assert.deepEqual(asked, [], "a Studio recording is never thrown away");

    capture("hotkey", "uploading");
    useDesktopStore.setState({ queuedCapture: "hotkey" });
    choose("start");
    choose("stop");
    assert.deepEqual(asked, ["queue undefined"]);

    // Behind a question it says that this one comes first.
    asked.length = 0;
    useDesktopStore.setState({ queuedCapture: "hotkey", queuedAsks: true });
    choose("start");
    assert.deepEqual(asked, ["queue hotkey"]);
    useDesktopStore.setState({ queuedCapture: undefined, queuedAsks: false });
  });

  it("changes the microphone and the language, if they exist", () => {
    choose("microphone:desk");
    choose("microphone:");
    choose("microphone:gone");
    choose("language:fr");
    choose("language:xx");
    choose("anything else");
    assert.deepEqual(asked, ["microphone desk", "microphone ", "language fr"]);
  });

  it("changes the clean-up, and opens the settings without a text model", async () => {
    const before = useDictationSettings.getState();
    useDictationSettings.setState({ cleanupLevel: "off", textModel: "a" });
    choose("cleanup:medium");
    choose("cleanup:everything");
    await settle();
    assert.equal(useDictationSettings.getState().cleanupLevel, "medium");
    assert.deepEqual(asked, []);

    useDictationSettings.setState({ textModel: "" });
    choose("cleanup:off");
    await settle();
    assert.deepEqual(asked, [], "nothing is missing for that");
    assert.equal(takeTarget(), null);
    choose("cleanup:strong");
    await settle();
    assert.equal(useDictationSettings.getState().cleanupLevel, "strong");
    assert.deepEqual(asked, ["view settings"]);
    assert.deepEqual(commands, ["bubble_open_main"]);
    assert.equal(takeTarget(), "text-model", "it leads to what is missing");
    useDictationSettings.setState(before);
  });

  it("switches the quiet voice, and ticks it", () => {
    const before = useDictationSettings.getState();
    assert.equal(choice(latest(), "quiet-voice").checked, false);
    choose("quiet-voice");
    assert.equal(useDictationSettings.getState().quietVoice, true);
    assert.equal(choice(latest(), "quiet-voice").checked, true);
    choose("quiet-voice");
    assert.equal(useDictationSettings.getState().quietVoice, false);
    useDictationSettings.setState(before);
  });

  it("takes the model out of the memory, and says when it could not", async () => {
    assert.equal(action(latest(), "free-model").enabled, false);
    useModelNow.setState({ now: { path: "/a.bin", state: "onCard" } });
    assert.equal(action(latest(), "free-model").enabled, true);
    choose("free-model");
    await settle();
    assert.deepEqual(commands, ["free_local_model"]);
    assert.equal(latest().state, "idle");
    refuses = "free_local_model";
    choose("free-model");
    await settle();
    refuses = "";
    assert.equal(latest().state, "problem");
    choose("free-model");
    await settle();
    assert.equal(latest().state, "idle", "it worked since");
    useModelNow.setState({ now: null });
  });

  it("shows the shortcuts in the window", async () => {
    choose("shortcuts");
    await settle();
    assert.equal(useDesktopStore.getState().shortcutSheetOpen, true);
    assert.deepEqual(commands, ["bubble_open_main"]);
    useDesktopStore.getState().setShortcutSheetOpen(false);
  });

  it("puts the bubble away for an hour, and gets it back", async () => {
    choose("hide-bubble");
    assert.ok(useBubblePlace.getState().hiddenUntil! > Date.now() + 3_500_000);
    assert.equal(action(latest(), "show-bubble").enabled, true);
    choose("show-bubble");
    assert.equal(useBubblePlace.getState().hiddenUntil, undefined);
    assert.equal(find(latest().items, "show-bubble"), undefined);
    showBubbleAgain();
  });

  it("gives the bubble its menu as things are now", () => {
    lastText = "Hello";
    const paste = find(bubbleMenu(), "paste-last");
    assert.ok(paste?.kind === "action" && paste.enabled);
  });

  it("lists a microphone that is plugged in", async () => {
    devices = [
      ...devices,
      { kind: "audioinput", deviceId: "headset", label: "Headset" },
    ];
    plug();
    await settle();
    assert.equal(choice(latest(), "microphone:headset").label, "Headset");
  });

  it("answers a second start, which knows names and not ids", async (test) => {
    const globals = globalThis as unknown as Record<string, unknown>;
    globals.document = { hasFocus: () => false };
    test.after(() => delete globals.document);
    let number = 0;
    const ask = async (action: string) => {
      const id = ++number;
      callbacks.get(listener!)?.({
        event: "",
        id: listener,
        payload: { action, number: id },
      });
      await settle();
      const answer = answers.at(-1);
      assert.equal(answer?.number, id, action);
      return answer?.answer;
    };
    assert.equal(await ask("copy-last"), "nothing");
    assert.equal(await ask("paste-last"), "nothing");
    lastText = "Hello";
    assert.equal(await ask("copy-last"), "done");
    assert.equal(await ask("paste-last"), "done");
    assert.equal(await ask("language:French"), "done");
    assert.equal(useLanguageChange.getState().chosen, "fr", "the bubble says");
    assert.equal(await ask("language:Klingon"), "unknown");
    assert.equal(await ask("language:next"), "failed", "the user has none");
    assert.equal(await ask("microphone:des"), "done");
    assert.equal(await ask("microphone:Webcam"), "unknown");
    assert.equal(await ask("transform:Klingon"), "unknown");
    // No text model yet: the bubble says so.
    assert.equal(await ask("transform:polish"), "failed");
    assert.equal(
      useSelectionRewrite.getState().rewrite?.state,
      "over",
      "it says why",
    );
    assert.equal(await ask("toggle"), "done");
    assert.equal(await ask("notes"), "done");
    assert.deepEqual(asked, [
      "copy",
      "paste",
      "language fr",
      "microphone desk",
      "toggle hotkey",
    ]);
    assert.deepEqual(
      commands.filter((command) => command !== "command_answer"),
      ["notes_window_show"],
      "the small window, and not the large one",
    );
    // The tray speaks of the same things by their ids.
    asked.length = 0;
    choose("language:French");
    choose("microphone:des");
    assert.deepEqual(asked, []);
    // It was to be in the app, and is on the clipboard.
    const pasted = outcome;
    outcome = { kind: "copied", text: "Hello", reason: "No text field." };
    assert.equal(await ask("paste-last"), "failed");
    outcome = pasted;
    capture("hotkey", "recording");
    capture("hotkey", "idle");
  });

  it("says in the large window that the one for notes did not open", async () => {
    refuses = "notes_window_show";
    choose("notes");
    await settle();
    assert.deepEqual(commands, ["notes_window_show", "bubble_open_main"]);
    assert.equal(useDesktopStore.getState().toasts.length, 1);
    useDesktopStore.setState({ toasts: [] });
  });

  it("opens the settings", async () => {
    choose("settings");
    await settle();
    assert.deepEqual(asked, ["view settings"]);
    assert.deepEqual(commands, ["bubble_open_main"]);
  });

  it("pastes and copies the last dictation, and says when it could not", async () => {
    choose("paste-last");
    await settle();
    assert.deepEqual(asked, [], "there is none yet");

    lastText = "Hello";
    choose("copy-last");
    choose("paste-last");
    await settle();
    assert.deepEqual(asked, ["copy", "paste"]);
    assert.equal(latest().state, "idle");

    outcome = { kind: "error", message: "The app did not take the text." };
    choose("paste-last");
    await settle();
    assert.equal(latest().state, "problem");
    capture("hotkey", "recording");
    capture("hotkey", "idle");
    assert.equal(latest().state, "idle");
  });

  it("hides the bubble again at the start, and keeps the choice when it cannot", async () => {
    useDictationSettings.setState({ hideBubbleFromSharing: false });
    await restoreBubbleSharing();
    assert.deepEqual(commands, []);
    useDictationSettings.setState({ hideBubbleFromSharing: true });
    await restoreBubbleSharing();
    assert.deepEqual(commands, ["bubble_hide_from_sharing"]);
    refuses = "bubble_hide_from_sharing";
    await restoreBubbleSharing();
    assert.equal(useDictationSettings.getState().hideBubbleFromSharing, true);
    assert.equal(useDesktopStore.getState().toasts.length, 1);
  });

  it("does not say that the bubble is hidden when Windows refused", async () => {
    useDictationSettings.setState({ hideBubbleFromSharing: false });
    refuses = "bubble_hide_from_sharing";
    await assert.rejects(hideBubbleFromSharing(true));
    assert.equal(useDictationSettings.getState().hideBubbleFromSharing, false);
    // Asked to hide it, then to forget that again.
    assert.deepEqual(commands, [
      "bubble_hide_from_sharing",
      "bubble_hide_from_sharing",
    ]);
  });
});

describe("tray: the last dictation, when nobody else keeps it", () => {
  it("goes to the window before the tray, and only once there is one", async () => {
    views.length = 0;
    commands.length = 0;
    capture("hotkey", "idle");
    const stop = startTrayBridge();
    await settle();
    choose("paste-last");
    await settle();
    // The library may know one from before the restart. It does not.
    assert.deepEqual(
      commands.filter((name) => name !== "own_program_state"),
      ["last_dictation"],
    );

    // Only to be copied, as the user set it: "paste" pastes all the same.
    useDictationSettings.setState({ autoPaste: false });
    capture("hotkey", "completed", {
      kind: "copied",
      text: "Hello Ada",
      reason: "",
    });
    capture("app", "idle");
    assert.equal(action(latest(), "paste-last").enabled, true);
    choose("paste-last");
    choose("copy-last");
    await settle();
    stop();
    useDictationSettings.setState({ autoPaste: true });
    assert.equal(pasted.length, 1);
    assert.equal(pasted[0]?.text, "Hello Ada");
    assert.equal(pasted[0]?.pressEnter, false);
    const options = pasted[0]?.options as {
      target: number;
      autoPaste: boolean;
    };
    assert.equal(options.target, 7);
    assert.equal(options.autoPaste, true);
    assert.ok(commands.includes("copy_text"));
  });
});

// After those above: the last dictation is asked for once in a program.
describe("tray: what Sonolect was started for", () => {
  it("is done once, as soon as the page listens", async () => {
    asked.length = 0;
    const { toggleRecording } = useDesktopStore.getState();
    useDesktopStore.setState({
      toggleRecording: (source) => void asked.push(`toggle ${source}`),
    });
    startedFor = "toggle";
    for (let start = 0; start < 2; start += 1) {
      views.length = 0;
      listener = undefined;
      const stop = startTrayBridge();
      await settle();
      stop();
    }
    useDesktopStore.setState({ toggleRecording });
    assert.deepEqual(asked, ["toggle hotkey"]);
  });
});
