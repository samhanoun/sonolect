import { afterEach, beforeEach, describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  FORMER_PUSH_TO_TALK_SHORTCUT,
  acceleratorFromKeyboardEvent,
  combinationsOf,
  createShortcutRecorder,
  defaultShortcuts,
  findShortcutConflict,
  keepShortcuts,
  loadShortcuts,
  matchesShortcutEvent,
  matchesShortcutKeyUp,
  parseShortcuts,
  serializeShortcuts,
  shortcutKeyNames,
  shortcutRefusal,
  shortcutWarning,
  suggestExtra,
  suggestShortcut,
  transformOf,
  transformUse,
  withCombinations,
  withDefaultShortcuts,
  withExtraShortcut,
  withTransformShortcut,
} from "./shortcuts";
import { SETTINGS_KEYS } from "./persistence";

const DEFAULTS = defaultShortcuts();

function keys(
  key: string,
  code: string,
  held: Partial<Record<"ctrl" | "alt" | "shift" | "meta", boolean>> = {},
) {
  return {
    key,
    code,
    ctrlKey: held.ctrl ?? false,
    altKey: held.alt ?? false,
    shiftKey: held.shift ?? false,
    metaKey: held.meta ?? false,
  };
}

describe("editable shortcuts helpers", () => {
  it("parses defaults safely and round-trips custom shortcuts", () => {
    assert.deepEqual(parseShortcuts(null), DEFAULTS);
    assert.deepEqual(parseShortcuts("{invalid"), DEFAULTS);
    assert.deepEqual(parseShortcuts('{"toggle":7,"also":[1]}'), DEFAULTS);
    const custom = {
      toggle: "alt + space",
      pushToTalk: "ctrl + shift + r",
      cancel: "esc",
      commandPalette: "cmd + p",
    };
    const roundTripped = parseShortcuts(serializeShortcuts(custom));
    assert.deepEqual(roundTripped, {
      toggle: "Alt+Space",
      pushToTalk: "CommandOrControl+Shift+R",
      cancel: "Escape",
      commandPalette: "CommandOrControl+P",
    });
  });

  it("keeps up to three combinations for an action", () => {
    const several = withCombinations(DEFAULTS, "pushToTalk", [
      "F13",
      "right ctrl",
      "F13",
      "Mouse 4",
      "F14",
    ]);
    assert.deepEqual(combinationsOf(several, "pushToTalk"), [
      "F13",
      "Right Ctrl",
      "Mouse 4",
    ]);
    assert.deepEqual(parseShortcuts(serializeShortcuts(several)), several);
    assert.deepEqual(combinationsOf(several, "toggle"), [DEFAULTS.toggle]);
    // Down to one, nothing is left of the others.
    assert.deepEqual(withCombinations(several, "pushToTalk", ["F13"]), {
      ...DEFAULTS,
      pushToTalk: "F13",
    });
    assert.deepEqual(withCombinations(several, "pushToTalk", []), several);
  });

  it("follows the letters printed on the keys", () => {
    const held = { ctrl: true, shift: true };
    const recorded = (key: string, code: string, mac = false) =>
      acceleratorFromKeyboardEvent(keys(key, code, held), mac);
    // AZERTY: A is where Q is on a US keyboard, M is right of L.
    assert.equal(recorded("A", "KeyQ"), "CommandOrControl+Shift+A");
    assert.equal(recorded("M", "Semicolon"), "CommandOrControl+Shift+M");
    assert.equal(recorded("?", "KeyM"), null, "a comma key, not an M");
    assert.equal(recorded("1", "Digit1"), "CommandOrControl+Shift+1");
    // Other alphabets have the Latin letter of the place.
    assert.equal(recorded("Ф", "KeyA"), "CommandOrControl+Shift+A");
    assert.equal(recorded("µ", "KeyM"), "CommandOrControl+Shift+M");
    assert.equal(recorded("Dead", "BracketLeft"), null);
    // macOS takes shortcuts by the place of the key.
    assert.equal(recorded("A", "KeyQ", true), "CommandOrControl+Shift+Q");
    // AltGr+E types a sign on many keyboards.
    assert.equal(
      acceleratorFromKeyboardEvent(
        keys("€", "KeyE", { ctrl: true, alt: true }),
        false,
      ),
      "CommandOrControl+Alt+E",
    );
  });

  it("knows the number pad, the high function keys and the Windows key", () => {
    const recorded = (event: ReturnType<typeof keys>, mac = false) =>
      acceleratorFromKeyboardEvent(event, mac);
    assert.equal(recorded(keys("4", "Numpad4")), "Numpad4");
    assert.equal(recorded(keys("4", "Digit4")), "4");
    assert.equal(recorded(keys("ArrowLeft", "Numpad4")), "Left");
    assert.equal(recorded(keys("F13", "F13")), "F13");
    assert.equal(recorded(keys("F24", "F24")), "F24");
    const withWin = keys("k", "KeyK", { alt: true, meta: true });
    assert.equal(recorded(withWin), "Alt+Win+K");
    assert.equal(recorded(withWin, true), "CommandOrControl+Alt+K");
    assert.equal(recorded(keys("Shift", "ShiftLeft", { shift: true })), null);
  });

  it("detects duplicate shortcut conflicts case-insensitively", () => {
    const config = withCombinations(DEFAULTS, "pushToTalk", [
      "Right Ctrl",
      "CommandOrControl+Shift+V",
    ]);
    assert.equal(
      findShortcutConflict(config, "toggle", "shift+ctrl+v"),
      "pushToTalk",
    );
    assert.equal(findShortcutConflict(config, "toggle", config.toggle), null);
    assert.equal(findShortcutConflict(config, "toggle", "Alt+Space"), null);
  });

  it("keeps one combination for each transform, apart from the actions", () => {
    let config = withTransformShortcut(DEFAULTS, "polish", "ctrl+alt+p");
    config = withTransformShortcut(config, "my-own", "F9");
    assert.deepEqual(config.transforms, {
      polish: "CommandOrControl+Alt+P",
      "my-own": "F9",
    });
    assert.deepEqual(parseShortcuts(serializeShortcuts(config)), config);
    // Changing an action leaves them alone.
    assert.deepEqual(
      withCombinations(config, "toggle", ["F8"]).transforms,
      config.transforms,
    );

    assert.equal(
      findShortcutConflict(config, "toggle", "Alt+Ctrl+P"),
      "transform:polish",
    );
    assert.equal(
      findShortcutConflict(config, transformUse("my-own"), "F9"),
      null,
    );
    assert.equal(
      findShortcutConflict(config, transformUse("my-own"), config.toggle),
      "toggle",
    );
    assert.equal(transformOf(transformUse("a:b")), "a:b");
    assert.equal(transformOf("toggle"), undefined);

    config = withTransformShortcut(config, "polish", undefined);
    config = withTransformShortcut(config, "my-own", "");
    assert.equal("transforms" in config, false);
  });

  it("gives the last dictation a combination only when it is asked for", () => {
    assert.equal("pasteLast" in DEFAULTS, false);
    assert.equal(suggestExtra(DEFAULTS, "pasteLast", {}), "Alt+Shift+Z");
    const config = withExtraShortcut(DEFAULTS, "pasteLast", "alt + shift + z");
    assert.equal(config.pasteLast, "Alt+Shift+Z");
    assert.deepEqual(parseShortcuts(serializeShortcuts(config)), config);
    assert.equal(
      findShortcutConflict(config, "copyLast", "Alt+Shift+Z"),
      "pasteLast",
    );
    // Another one when that is taken.
    assert.equal(
      suggestExtra(DEFAULTS, "copyLast", { "Alt+Shift+X": "taken" }),
      "CommandOrControl+Alt+Shift+X",
    );
    assert.deepEqual(
      withExtraShortcut(config, "pasteLast", undefined),
      DEFAULTS,
    );
    // Damaged, or used for something else.
    const parsed = parseShortcuts(
      JSON.stringify({ ...DEFAULTS, pasteLast: 7, copyLast: DEFAULTS.toggle }),
    );
    assert.deepEqual(parsed, DEFAULTS);
  });

  it("has none for a call until one is chosen", () => {
    assert.equal("recordCall" in DEFAULTS, false);
    assert.equal(suggestExtra(DEFAULTS, "recordCall", {}), "Alt+Shift+M");
    const config = withExtraShortcut(DEFAULTS, "recordCall", "Alt+Shift+M");
    assert.deepEqual(parseShortcuts(serializeShortcuts(config)), config);
  });

  it("has none for the next language until one is chosen", () => {
    assert.equal("nextLanguage" in DEFAULTS, false);
    assert.equal(suggestExtra(DEFAULTS, "nextLanguage", {}), "Alt+Shift+L");
    const config = withExtraShortcut(DEFAULTS, "nextLanguage", "Alt+Shift+L");
    assert.deepEqual(parseShortcuts(serializeShortcuts(config)), config);
  });

  it("has none for the window for notes until one is chosen", () => {
    assert.equal("notesWindow" in DEFAULTS, false);
    assert.equal(suggestExtra(DEFAULTS, "notesWindow", {}), "Alt+Shift+N");
    const config = withExtraShortcut(DEFAULTS, "notesWindow", "Alt+Shift+N");
    assert.deepEqual(parseShortcuts(serializeShortcuts(config)), config);
    assert.equal(
      findShortcutConflict(config, "copyLast", "Alt+Shift+N"),
      "notesWindow",
    );
  });

  it("drops a transform's combination that is damaged or in use", () => {
    const parsed = parseShortcuts(
      JSON.stringify({
        ...DEFAULTS,
        transforms: {
          polish: DEFAULTS.toggle,
          shorter: 7,
          list: "F9",
          formal: "F9",
        },
      }),
    );
    assert.deepEqual(parsed.transforms, { list: "F9" });
    assert.equal(parsed.toggle, DEFAULTS.toggle);
  });

  it("matches keydown and keyup events against normalized accelerators", () => {
    const ctrlK = keys("k", "KeyK", { ctrl: true });
    assert.equal(matchesShortcutEvent(ctrlK, "CommandOrControl+K"), true);
    assert.equal(
      matchesShortcutEvent({ ...ctrlK, shiftKey: true }, "CommandOrControl+K"),
      false,
    );
    assert.equal(
      matchesShortcutEvent(keys(";", "Comma", { ctrl: true }), "ctrl+;"),
      true,
      "a sign saved by an earlier version",
    );
    const control = keys("Control", "ControlLeft", { ctrl: true });
    assert.equal(matchesShortcutEvent(control, "CommandOrControl+Win"), false);
    assert.equal(
      matchesShortcutKeyUp(keys("v", "KeyV"), "CommandOrControl+Shift+V"),
      true,
    );
    assert.equal(matchesShortcutKeyUp(control, "CommandOrControl+Win"), false);
  });
});

describe("recording a shortcut", () => {
  const ctrl = keys("Control", "ControlLeft", { ctrl: true });
  const win = keys("Meta", "MetaLeft", { ctrl: true, meta: true });

  it("takes modifiers alone once one is let go", () => {
    const recorder = createShortcutRecorder(false);
    assert.equal(recorder.down(ctrl), null);
    assert.equal(recorder.down(win), null);
    assert.equal(recorder.down(keys("Unidentified", "")), null);
    assert.equal(recorder.up(win), "CommandOrControl+Win");
    assert.equal(recorder.up(ctrl), null, "the rest of the same press");
  });

  it("tells the two sides of a single modifier apart", () => {
    const recorder = createShortcutRecorder(false);
    const right = keys("Control", "ControlRight", { ctrl: true });
    recorder.down(right);
    assert.equal(recorder.up(right), "Right Ctrl");
  });

  it("does not take the Ctrl that comes with AltGr for a key", () => {
    const recorder = createShortcutRecorder(false);
    const altGr = keys("AltGraph", "AltRight", { ctrl: true, alt: true });
    recorder.down(ctrl);
    recorder.down(altGr);
    assert.equal(recorder.up(ctrl), null);
    assert.equal(recorder.up(altGr), "Right Alt");
  });

  it("takes other keys and mouse buttons at once", () => {
    const recorder = createShortcutRecorder(false);
    recorder.down(ctrl);
    assert.equal(
      recorder.down(keys("m", "KeyM", { ctrl: true })),
      "CommandOrControl+M",
    );
    assert.equal(recorder.up(ctrl), null);
    assert.equal(recorder.button({ ...ctrl, button: 0 }), null);
    assert.equal(
      recorder.button({ ...ctrl, button: 3 }),
      "CommandOrControl+Mouse 4",
    );
    assert.equal(
      recorder.down(keys("$", "BracketRight")),
      "",
      "no such shortcut",
    );
  });

  it("forgets the keys held when the window loses the focus", () => {
    const recorder = createShortcutRecorder(false);
    recorder.down(win);
    recorder.clear();
    assert.equal(recorder.up(win), null);
  });
});

describe("which shortcuts are possible", () => {
  const refused = (accelerator: string, windows = true) =>
    shortcutRefusal(accelerator, "pushToTalk", windows);

  it("refuses what Windows keeps and what typing needs", () => {
    for (const kept of [
      "F12",
      "Win+D",
      "Win+Space",
      "CommandOrControl+Win+Left",
      "Shift+Win+S",
      "Alt+F4",
      "CommandOrControl+Alt+Delete",
    ])
      assert.equal(refused(kept), "studio.shortcuts.refuseReserved", kept);
    for (const typing of ["M", "Shift+M", "Shift", "Escape", "Space", "Enter"])
      assert.equal(
        refused(typing),
        "studio.settings.shortcutNeedModifier",
        typing,
      );
    assert.equal(refused(""), "studio.shortcuts.refuseKey");
    for (const fine of [
      "CommandOrControl+Win",
      "Win",
      "Right Ctrl",
      "Caps Lock",
      "Mouse 4",
      "F13",
      "CommandOrControl+Shift+Space",
      "Alt+Space",
    ])
      assert.equal(refused(fine), null, fine);
    assert.equal(shortcutRefusal("Escape", "cancel", true), null);
  });

  it("refuses keys that nothing watches", () => {
    assert.equal(refused("Right Ctrl", false), "studio.shortcuts.refuseKey");
    assert.equal(refused("F12", false), null);
    assert.equal(
      shortcutRefusal("Caps Lock", "commandPalette", true),
      "studio.shortcuts.refuseKey",
    );
  });

  it("warns about keys that other apps need", () => {
    const warned = (accelerator: string) =>
      shortcutWarning(accelerator, "pushToTalk");
    assert.equal(warned("CommandOrControl+V"), "studio.shortcuts.warnApps");
    assert.equal(
      warned(FORMER_PUSH_TO_TALK_SHORTCUT),
      "studio.shortcuts.warnApps",
    );
    assert.equal(warned("Mouse 4"), "studio.shortcuts.warnMouse");
    assert.equal(warned("Right Alt"), "studio.shortcuts.warnAlone");
    assert.equal(
      warned("CommandOrControl+Shift"),
      "studio.shortcuts.warnLanguage",
    );
    assert.equal(
      warned("CommandOrControl+Alt+E"),
      "studio.shortcuts.warnAltGr",
    );
    for (const fine of [
      ...Object.values(defaultShortcuts(true)).slice(0, 2),
      ...Object.values(defaultShortcuts(false)).slice(0, 2),
      "Right Ctrl",
      "F13",
    ])
      assert.equal(warned(String(fine)), null, String(fine));
    assert.equal(shortcutWarning("CommandOrControl+K", "commandPalette"), null);
  });

  it("suggests one that is free", () => {
    const old = { ...DEFAULTS, pushToTalk: FORMER_PUSH_TO_TALK_SHORTCUT };
    assert.equal(
      suggestShortcut(old, "pushToTalk", {}, true),
      "CommandOrControl+Win",
    );
    assert.equal(
      suggestShortcut(
        old,
        "pushToTalk",
        { "CommandOrControl+Win": "impossible" },
        true,
      ),
      "Right Ctrl",
    );
    assert.equal(
      suggestShortcut(
        { ...old, toggle: "CommandOrControl+Shift+Space" },
        "pushToTalk",
        {},
        false,
      ),
      "F9",
    );
  });

  it("names the keys in the interface language", () => {
    const names = shortcutKeyNames((key) => key);
    assert.equal(names["Right Ctrl"], "studio.keys.rightCtrl");
    assert.equal(names.Numpad7, "studio.keys.numpad");
  });
});

describe("the shortcuts of dictation as they were at first", () => {
  it("leave those of the other cards alone", () => {
    const own = withTransformShortcut(
      withExtraShortcut(
        withCombinations(DEFAULTS, "toggle", ["F8", "F9"]),
        "pasteLast",
        "Alt+Shift+Z",
      ),
      "polish",
      "Alt+Shift+P",
    );
    const next = withDefaultShortcuts(own, DEFAULTS);
    assert.deepEqual(combinationsOf(next, "toggle"), [DEFAULTS.toggle]);
    assert.equal(next.pasteLast, own.pasteLast);
    assert.deepEqual(next.transforms, own.transforms);
  });

  it("take back a combination that another one has now", () => {
    const own = withTransformShortcut(
      withExtraShortcut(
        withCombinations(DEFAULTS, "toggle", ["F8"]),
        "pasteLast",
        DEFAULTS.toggle,
      ),
      "polish",
      "Alt+Shift+P",
    );
    const next = withDefaultShortcuts(own, DEFAULTS);
    assert.equal(next.pasteLast, undefined);
    assert.deepEqual(next.transforms, own.transforms);
    assert.equal(findShortcutConflict(next, "toggle", next.toggle), null);
  });
});

describe("the shortcuts to start with", () => {
  const saved = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  beforeEach(() => {
    saved.clear();
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => saved.get(key) ?? null,
        setItem: (key: string, value: string) => saved.set(key, value),
        removeItem: (key: string) => saved.delete(key),
      },
    });
  });
  afterEach(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });

  it("gives a new install the new hold key", () => {
    assert.deepEqual(loadShortcuts(), DEFAULTS);
    assert.equal(saved.size, 0, "nothing is saved before it is used");
    // Settings saved later do not make it an older install.
    keepShortcuts(loadShortcuts());
    saved.set(SETTINGS_KEYS.locale, "fr");
    assert.deepEqual(loadShortcuts(), DEFAULTS);
    assert.equal(
      defaultShortcuts(true).pushToTalk,
      "CommandOrControl+Win",
      "where keys can be watched",
    );
  });

  it("changes nothing for someone who used the former one", () => {
    saved.set(SETTINGS_KEYS.sttLanguage, "fr");
    assert.equal(loadShortcuts().pushToTalk, FORMER_PUSH_TO_TALK_SHORTCUT);
    saved.clear();
    const theirs = {
      toggle: "Alt+Space",
      pushToTalk: FORMER_PUSH_TO_TALK_SHORTCUT,
      cancel: "Escape",
      commandPalette: "CommandOrControl+P",
    };
    saved.set(SETTINGS_KEYS.shortcuts, JSON.stringify(theirs));
    assert.deepEqual(loadShortcuts(), theirs);
    keepShortcuts(DEFAULTS);
    assert.deepEqual(loadShortcuts(), theirs, "what they chose stays");
  });
});
