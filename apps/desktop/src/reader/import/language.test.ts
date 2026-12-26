import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  chooseLanguage,
  detectBlocksLanguage,
  detectLanguage,
} from "./language";

const TEXTS: Record<string, string> = {
  en: "It was late when he came back to the house, and there was no light in any of the windows.",
  fr: "Il était tard quand il revint à la maison, et il n’y avait aucune lumière aux fenêtres.",
  de: "Es war spät, als er nach Hause kam, und in keinem der Fenster war noch ein Licht zu sehen.",
  es: "Era tarde cuando volvió a la casa, y no había ninguna luz en las ventanas de la calle.",
  it: "Era tardi quando tornò a casa, e non c’era nessuna luce alle finestre della strada.",
  pt: "Era tarde quando ele voltou para casa, e não havia nenhuma luz nas janelas da rua.",
  nl: "Het was laat toen hij naar huis kwam, en er was geen licht meer achter de ramen van de straat.",
  ar: "كان الوقت متأخرا عندما عاد إلى البيت ولم يكن هناك أي ضوء في النوافذ.",
};

describe("the language of a text", () => {
  for (const [language, text] of Object.entries(TEXTS))
    it(`knows "${language}"`, () => {
      assert.equal(detectLanguage(text), language);
      assert.equal(detectLanguage(text.toUpperCase()), language);
    });

  it("does not guess", () => {
    for (const text of [
      "",
      "1234 — 5678",
      "OK",
      "Sonolect",
      "Było już późno, kiedy wrócił do domu, a w oknach nie było światła.",
      "Было уже поздно, когда он вернулся домой.",
      "وقتی به خانه برگشت دیر شده بود و هیچ چراغی پشت پنجره‌ها روشن نبود گفت که چه کنیم",
    ])
      assert.equal(detectLanguage(text), undefined, text);
  });

  it("reads all of a book and not only its first page", () => {
    const book = `${`${TEXTS.en} `.repeat(30)}${`${TEXTS.fr} `.repeat(2_000)}`;
    assert.equal(detectLanguage(book), "fr");
    const blocks = book
      .split(/(?<=\.) /)
      .map((text) => ({ kind: "paragraph" as const, text }));
    assert.equal(detectBlocksLanguage(blocks), "fr");
  });

  it("does not listen to the notes", () => {
    assert.equal(
      detectBlocksLanguage([
        { kind: "paragraph", text: TEXTS.fr ?? "" },
        { kind: "note", text: (TEXTS.en ?? "").repeat(10) },
      ]),
      "fr",
    );
  });
});

describe("the language that the file names", () => {
  it("counts for what the text cannot tell", () => {
    assert.equal(chooseLanguage(undefined, "fr-CA"), "fr");
    assert.equal(chooseLanguage("en", "pl"), "pl");
    assert.equal(chooseLanguage(undefined, "PT_BR"), "pt");
  });

  it("loses against the text, since files are often wrong", () => {
    assert.equal(chooseLanguage("fr", "en-US"), "fr");
  });

  it("is ignored when it says nothing", () => {
    for (const declared of [undefined, null, "", "und", "français", "1"])
      assert.equal(chooseLanguage("fr", declared), "fr");
  });
});
