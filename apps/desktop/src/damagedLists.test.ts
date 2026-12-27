import { strict as assert } from "node:assert";
import { beforeEach, describe, it } from "node:test";

const saved = new Map<string, string>();
let full = false;
/** How long a value may still be then. */
let room = 5;
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => {
    if (full && value.length > room) throw new Error("QuotaExceededError");
    saved.set(key, value);
  },
  removeItem: (key: string) => saved.delete(key),
};
const {
  damagedAsFile,
  dismissDamaged,
  loadWhole,
  onlyInPart,
  setAside,
  useDamagedLists,
} = await import("./damagedLists");
const { loadSettings, saveSettings } = await import("./persistence");
const { parseShortcuts, loadShortcuts } = await import("./shortcuts");
const words = "sonolect.dictionaryEntries";
const copies = () => useDamagedLists.getState().words.map(({ raw }) => raw);

describe("a list that cannot be read", () => {
  beforeEach(() => {
    saved.clear();
    dismissDamaged("words");
    dismissDamaged("settings");
  });

  it("is set aside, and no copy writes over another", () => {
    saved.set(words, "[one");
    setAside(words, "[one", "[]");
    assert.equal(saved.get(words), "[]", "the next start finds it whole");
    setAside(words, "[one", "[]");
    assert.deepEqual(copies(), ["[one"], "the same one only once");
    setAside(words, "[two", "[]");
    assert.deepEqual(copies(), ["[one", "[two"]);
    assert.equal(saved.get(`${words}.damaged`), "[one");
    assert.equal(saved.get(`${words}.damaged.2`), "[two");
  });

  /** There is room for no copy of it. */
  const withoutRoom = () => {
    saved.set(words, "[one more");
    full = true;
    setAside(words, "[one more", "[]");
    full = false;
  };

  it("stays where it is when there is no room for a copy, and says so", () => {
    withoutRoom();
    assert.equal(saved.get(words), "[one more");
    assert.deepEqual(useDamagedLists.getState().words, [
      { key: words, raw: "[one more", noRoom: true },
    ]);
    // A new word does not write over it.
    saveSettings(words, '["new"]');
    assert.equal(saved.get(words), "[one more");
    const undo = dismissDamaged("words");
    assert.deepEqual(copies(), []);
    assert.equal(saved.get(words), '["new"]', "what was added since");
    undo();
    assert.deepEqual(copies(), ["[one more"]);
    assert.equal(saved.get(words), "[one more");
    dismissDamaged("words");
    assert.equal(saved.get(words), '["new"]');
    saveSettings(words, '["newer"]');
    assert.equal(saved.get(words), '["newer"]');
  });

  it("is copied after all once there is room", () => {
    withoutRoom();
    setAside(words, "[one more", "[]");
    assert.deepEqual(useDamagedLists.getState().words, [
      { key: words, raw: "[one more" },
    ]);
    assert.equal(saved.get(words), "[]");
    saveSettings(words, '["new"]');
    assert.equal(saved.get(words), '["new"]');
    withoutRoom();
    dismissDamaged("words");
    assert.equal(saved.get(words), "[]", "nothing was added");
  });

  it("is read although nothing more can be saved", () => {
    saved.set(words, '["one"]');
    full = true;
    room = 0;
    assert.equal(loadSettings(words), '["one"]');
    full = false;
    room = 5;
  });

  it("goes when it is dismissed, and can be brought back", () => {
    setAside(words, "[one", "[]");
    setAside(words, "[two", "[]");
    const undo = dismissDamaged("words");
    assert.deepEqual(copies(), []);
    assert.deepEqual([...saved.keys()], [words]);
    // What was saved since then stays.
    saved.set(words, '["new"]');
    undo();
    assert.deepEqual(copies(), ["[one", "[two"]);
    assert.equal(saved.get(words), '["new"]');
  });

  it("is told from one of which only entries are damaged", () => {
    const copy = (raw: string) => ({ key: words, raw });
    assert.ok(onlyInPart([copy("[null]")]));
    assert.ok(!onlyInPart([copy("[null]"), copy("[nu")]));
    assert.ok(!onlyInPart([copy('"text"')]));
  });

  it("is saved as it was, and several with their names", () => {
    assert.equal(damagedAsFile([{ key: words, raw: "[one" }]), "[one");
    assert.deepEqual(
      JSON.parse(
        damagedAsFile([
          { key: words, raw: "[one" },
          { key: "sonolect.shortcuts", raw: "{" },
        ]),
      ),
      [
        { name: words, saved: "[one" },
        { name: "sonolect.shortcuts", saved: "{" },
      ],
    );
  });

  it("is noticed among the settings too", () => {
    const name = "sonolect.dictation.v1";
    saved.set(name, '{"transforms":[{"name":"My');
    const parse = (raw: string | null) => ({ read: raw?.length });
    assert.deepEqual(loadWhole(name, parse), { read: 26 });
    assert.equal(saved.get(name), '{"read":26}');
    saved.set("sonolect.shortcuts", '{"dictate":');
    const shortcuts = loadShortcuts();
    assert.deepEqual(useDamagedLists.getState().settings, [
      { key: name, raw: '{"transforms":[{"name":"My' },
      { key: "sonolect.shortcuts", raw: '{"dictate":' },
    ]);
    // The next start has the same shortcuts.
    assert.deepEqual(loadShortcuts(), shortcuts);
    assert.deepEqual(shortcuts, parseShortcuts(null));
  });
});
