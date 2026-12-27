import { strict as assert } from "node:assert";
import { it } from "node:test";

/** What the last session left, read once when the store is loaded. */
const saved = new Map<string, string>([
  [
    "sonolect.dictionaryEntries",
    JSON.stringify([
      ...Array.from({ length: 1500 }, (_, index) => ({
        id: `w${index}`,
        spoken: `word ${index}`,
        replacement: `Word ${index}`,
      })),
      // Damaged entries.
      null,
      { id: "x", spoken: 3 },
      { id: "last", spoken: "last", replacement: "Last" },
    ]),
  ],
  ["sonolect.snippets", '[{"id":"s","trigger":"mail","body":"a@'],
]);
let full = false;
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => {
    if (full) throw new Error("QuotaExceededError");
    saved.set(key, value);
  },
  removeItem: (key: string) => saved.delete(key),
};
const { useDesktopStore } = await import("./store/appStore");
const { whenSaveFails } = await import("./persistence");
const { useDamagedLists } = await import("./damagedLists");
const state = () => useDesktopStore.getState();

it("loads every entry, whatever their number, but for the damaged ones", () => {
  assert.equal(state().dictionaryEntries.length, 1501);
  assert.equal(state().dictionaryEntries.at(-1)?.replacement, "Last");
  // The whole list is kept, for the words that are left out.
  const [copy] = useDamagedLists.getState().words;
  assert.equal((JSON.parse(copy!.raw) as unknown[]).length, 1503);
  state().addDictionaryEntry("one more", "One more");
  const kept = JSON.parse(
    saved.get("sonolect.dictionaryEntries")!,
  ) as unknown[];
  assert.equal(kept.length, 1502);
});

it("keeps aside a list it cannot read", () => {
  assert.deepEqual(state().snippets, []);
  state().addSnippet("new", "text");
  assert.match(saved.get("sonolect.snippets")!, /"new"/);
  assert.match(saved.get("sonolect.snippets.damaged")!, /"mail"/);
});

it("says when a change could not be saved", () => {
  let failures = 0;
  whenSaveFails(() => (failures += 1));
  state().addSnippet("two", "2");
  assert.equal(failures, 0);
  full = true;
  state().addSnippet("three", "3");
  assert.equal(failures, 1);
  whenSaveFails(() => undefined);
});
