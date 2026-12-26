import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createTextSearch,
  excerpt,
  find,
  findAlmost,
  fold,
  prepare,
} from "./findText";

const items = [
  { id: "library", title: "Bibliothèque" },
  { id: "settings", title: "Réglages" },
  { id: "microphone", title: "Tester le micro", words: "casque, entrée" },
  { id: "ready", title: "Garder le micro prêt", words: "premier mot" },
  { id: "hands", title: "Micro" },
  { id: "sounds", title: "Sons et musique", words: "bip, volume du micro" },
];
const ids = (query: string, last?: string[]) =>
  find(prepare(items), query, last).map(({ id }) => id);

describe("finding things by their names", () => {
  it("does not mind capitals, accents and apostrophes", () => {
    assert.equal(fold("L’Été à Œuvre"), "l'ete a oeuvre");
    assert.deepEqual(ids("BIBLIO"), ["library"]);
    assert.deepEqual(ids("reglages"), ["settings"]);
  });

  it("puts the name before the words that go with it", () => {
    assert.deepEqual(ids("micro"), ["hands", "microphone", "ready", "sounds"]);
  });

  it("wants every word, in any order", () => {
    assert.deepEqual(ids("pret micro"), ["ready"]);
    assert.deepEqual(ids("micro volume"), ["sounds"]);
    assert.deepEqual(ids("micro biblio"), []);
  });

  it("puts what was used last first, among equally good ones only", () => {
    assert.deepEqual(ids("micro", ["ready"]), [
      "hands",
      "ready",
      "microphone",
      "sounds",
    ]);
  });

  it("keeps everything in order without a query", () => {
    assert.equal(ids("  ").length, items.length);
  });

  it("forgives a slip of the finger when it is asked to", () => {
    const almost = (query: string) =>
      findAlmost(prepare(items), query).map(({ id }) => id);
    assert.deepEqual(ids("reglgaes"), []);
    assert.deepEqual(almost("reglgaes"), ["settings"]);
    assert.deepEqual(almost("bibliotheuqe"), ["library"]);
    assert.deepEqual(almost("xyz"), []);
    // The name that begins with it comes first.
    assert.deepEqual(almost("mucro"), [
      "hands",
      "microphone",
      "ready",
      "sounds",
    ]);
  });

  it("finds nothing inside a word with two letters", () => {
    assert.deepEqual(ids("ic"), []);
    assert.deepEqual(ids("mi"), ["hands", "microphone", "ready", "sounds"]);
  });
});

describe("finding recordings", () => {
  const texts = [
    { id: "1", text: "We talked about the budget." },
    { id: "2", title: "Budget 2027", text: "Ada Lovelace spoke first." },
    { id: "3", text: null },
    { id: "4", text: "Le rapport d’Ada est prêt." },
  ];
  const ready = (list = texts) => {
    const search = createTextSearch<(typeof texts)[number]>((one) => one);
    search.take(list);
    while (!search.work(1000));
    return search;
  };

  it("looks at titles first, then at the texts", () => {
    const search = ready();
    const found = (query: string, most = 8) =>
      search.find(query, most).map(({ id }) => id);
    assert.deepEqual(found("budget"), ["2", "1"]);
    assert.deepEqual(found("budget", 1), ["2"]);
    assert.deepEqual(found("ada pret"), ["4"]);
    assert.deepEqual(found("d'ada"), ["4"]);
    assert.deepEqual(found(""), []);
  });

  it("works in short turns and keeps what it has when the list grows", () => {
    const many = Array.from({ length: 100 }, (_, index) => ({
      id: `n${index}`,
      text: `Note ${index}`,
    }));
    const search = createTextSearch<(typeof texts)[number]>((one) => one);
    search.take(many);
    let clock = 0;
    let turns = 1;
    // Each look at the clock takes longer than a turn may last.
    while (!search.work(5, () => (clock += 10))) turns += 1;
    assert.equal(turns, 5);
    assert.equal(search.find("note 99", 8).length, 1);
    search.take([{ id: "new", text: "Something new" }, ...many]);
    while (!search.work(1000));
    assert.equal(search.find("new", 8)[0]?.id, "new");
    assert.equal(search.find("note", 200).length, 100);
  });
});

describe("the part of a text around the word", () => {
  it("shows the word as it is written", () => {
    assert.deepEqual(excerpt("Le rapport est prêt pour demain.", "pret"), {
      before: "Le rapport est ",
      match: "prêt",
      after: " pour demain.",
    });
  });

  it("cuts a long text on both sides", () => {
    const long = `${"avant ".repeat(40)}œuvre ${"après ".repeat(40)}`;
    const { before, match, after } = excerpt(long, "oeuvre", 60);
    assert.equal(match, "œuvre");
    assert.ok(before.startsWith("…") && before.length < 30);
    assert.ok(after.endsWith("…") && after.length < 40);
  });

  it("starts at the beginning when the word is only in the title", () => {
    assert.equal(excerpt("One two three", "budget", 7).before, "One two…");
    assert.equal(excerpt("One two three", "budget", 7).match, "");
  });
});
