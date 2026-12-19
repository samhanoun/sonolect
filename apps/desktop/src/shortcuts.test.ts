import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  DEFAULT_SHORTCUTS,
  acceleratorFromKeyboardEvent,
  findShortcutConflict,
  matchesShortcutEvent,
  matchesShortcutKeyUp,
  parseShortcuts,
  serializeShortcuts,
} from "./shortcuts";

describe("editable shortcuts helpers", () => {
  it("parses defaults safely and round-trips custom shortcuts", () => {
    assert.deepEqual(parseShortcuts(null), DEFAULT_SHORTCUTS);
    assert.deepEqual(parseShortcuts("{invalid"), DEFAULT_SHORTCUTS);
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

  it("captures physical key codes cleanly even on non-US/AZERTY layouts", () => {
    const accel = acceleratorFromKeyboardEvent({
      key: "µ",
      code: "KeyM",
      ctrlKey: true,
      metaKey: false,
      altKey: false,
      shiftKey: true,
    });
    assert.equal(accel, "CommandOrControl+Shift+M");
  });

  it("ignores modifier-only presses and enforces modifiers except Escape for cancel", () => {
    assert.equal(
      acceleratorFromKeyboardEvent({
        key: "Shift",
        code: "ShiftLeft",
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: true,
      }),
      null,
    );
    assert.equal(
      acceleratorFromKeyboardEvent({
        key: "m",
        code: "KeyM",
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
      }),
      null,
    );
    assert.equal(
      acceleratorFromKeyboardEvent(
        {
          key: "Escape",
          code: "Escape",
          ctrlKey: false,
          metaKey: false,
          altKey: false,
          shiftKey: false,
        },
        { allowSingleKey: false },
      ),
      null,
    );
    assert.equal(
      acceleratorFromKeyboardEvent(
        {
          key: "Escape",
          code: "Escape",
          ctrlKey: false,
          metaKey: false,
          altKey: false,
          shiftKey: false,
        },
        { allowSingleKey: true },
      ),
      "Escape",
    );
    assert.equal(
      acceleratorFromKeyboardEvent({
        key: "F8",
        code: "F8",
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
      }),
      "F8",
    );
  });

  it("detects duplicate shortcut conflicts case-insensitively", () => {
    assert.equal(
      findShortcutConflict(DEFAULT_SHORTCUTS, "toggle", "ctrl+shift+v"),
      "pushToTalk",
    );
    assert.equal(
      findShortcutConflict(
        DEFAULT_SHORTCUTS,
        "toggle",
        DEFAULT_SHORTCUTS.toggle,
      ),
      null,
    );
    assert.equal(
      findShortcutConflict(DEFAULT_SHORTCUTS, "toggle", "Alt+Space"),
      null,
    );
  });

  it("matches keydown and keyup events against normalized accelerators", () => {
    assert.equal(
      matchesShortcutEvent(
        {
          key: "k",
          code: "KeyK",
          ctrlKey: true,
          metaKey: false,
          altKey: false,
          shiftKey: false,
        },
        "CommandOrControl+K",
      ),
      true,
    );
    assert.equal(
      matchesShortcutEvent(
        {
          key: "k",
          code: "KeyK",
          ctrlKey: true,
          metaKey: false,
          altKey: false,
          shiftKey: true,
        },
        "CommandOrControl+K",
      ),
      false,
    );
    assert.equal(
      matchesShortcutKeyUp(
        { key: "v", code: "KeyV" },
        "CommandOrControl+Shift+V",
      ),
      true,
    );
  });
});
