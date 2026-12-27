import { strict as assert } from "node:assert";
import { beforeEach, describe, it } from "node:test";
import { useBubbleMessages } from "./bubbleMessages";
import type { Translator } from "./i18n";
import {
  shortcutIsFine,
  shortcutIsTaken,
  shortcutTrouble,
  shortcutTroubleSeen,
  useShortcutTrouble,
} from "./shortcutTrouble";

const t = ((key: string) => key) as Translator;
const said = () => useBubbleMessages.getState().waiting;

describe("shortcuts that another app has", () => {
  beforeEach(() => {
    useShortcutTrouble.setState({ taken: [], known: {} });
    useBubbleMessages.setState({ waiting: [] });
  });

  it("says it once, and marks the tray until the user has looked", () => {
    assert.equal(shortcutTrouble(t), undefined);
    shortcutIsTaken("F9", false);
    assert.deepEqual(said(), [
      { code: "shortcutTaken", values: { keys: "F9" } },
    ]);
    assert.deepEqual(shortcutTrouble(t), { keys: "F9", mark: true });
    useBubbleMessages.setState({ waiting: [] });

    // Tried again, and again.
    shortcutIsTaken("F9", false);
    assert.deepEqual(said(), []);
    assert.equal(shortcutTrouble(t)?.mark, true);

    shortcutTroubleSeen();
    assert.deepEqual(shortcutTrouble(t), { keys: "F9", mark: false });
    // As after the next start with Windows.
    useShortcutTrouble.setState({ taken: [] });
    shortcutIsTaken("F9", false);
    assert.deepEqual(said(), []);
    assert.equal(shortcutTrouble(t)?.mark, false);
  });

  it("goes away when the key works, and is news when it is taken again", () => {
    shortcutIsTaken("F9", false);
    shortcutIsTaken("F8", false);
    assert.deepEqual(said()[0]?.values, { keys: "F9, F8" });
    shortcutIsFine("F9", true);
    assert.deepEqual(shortcutTrouble(t), { keys: "F8", mark: true });
    assert.equal(said().length, 1, "one is still taken");
    shortcutIsFine("F8", true);
    assert.equal(shortcutTrouble(t), undefined);
    assert.equal(said().length, 0, "no longer true");
    shortcutIsTaken("F9", false);
    assert.equal(said().length, 1);
  });

  it("says nothing more about a key the user no longer wants", () => {
    shortcutIsTaken("F9", false);
    shortcutIsFine("F9", false);
    assert.equal(shortcutTrouble(t), undefined);
    assert.equal(said().length, 0);
    // The other shortcuts are taken and let go with it: no news.
    shortcutIsTaken("F9", false);
    assert.equal(said().length, 0);
  });

  it("leaves it to the toast while the window is in front", () => {
    shortcutIsTaken("F9", true);
    assert.equal(said().length, 0);
    assert.deepEqual(shortcutTrouble(t), { keys: "F9", mark: true });
  });
});
