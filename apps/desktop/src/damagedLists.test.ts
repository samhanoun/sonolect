import { strict as assert } from "node:assert";
import { beforeEach, describe, it } from "node:test";

const saved = new Map<string, string>();
let full = false;
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => {
    if (full && value.length > 5) throw new Error("QuotaExceededError");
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

  it("stays where it is when there is no room for a copy", () => {
    saved.set(words, "[one more");
    full = true;
    setAside(words, "[one more", "[]");
    full = false;
    assert.equal(saved.get(words), "[one more");
    assert.deepEqual(copies(), []);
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
