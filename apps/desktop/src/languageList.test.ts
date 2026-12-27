import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  bothNames,
  findLanguages,
  languageGroups,
  shortList,
} from "./languageList";
import { STT_LANGUAGES, getLanguageByCode, understood } from "./sttLanguages";

const codes = (list: readonly { code: string }[]) =>
  list.map(({ code }) => code);

describe("the list of languages", () => {
  it("has the user's own first, and the weak ones last", () => {
    const groups = languageGroups(["fr", "is"], "en");
    assert.deepEqual(
      groups.map(({ id }) => id),
      ["mine", "well", "poorly", "barely", "unmeasured"],
    );
    assert.deepEqual(codes(groups[0]!.languages), ["fr", "is"]);
    const all = groups.flatMap(({ languages }) => codes(languages));
    assert.equal(new Set(all).size, all.length, "each once");
    assert.equal(all.length, STT_LANGUAGES.length - 1, "all but auto");
    for (const { id, languages } of groups.slice(1))
      for (const { code } of languages) assert.equal(understood(code), id);
    assert.deepEqual(
      languageGroups([], "en").map(({ id }) => id),
      ["well", "poorly", "barely", "unmeasured"],
    );
  });

  it("goes by the names of the page", () => {
    const first = (locale: "en" | "de") =>
      codes(languageGroups([], locale)[0]!.languages);
    // Greek is Griechisch, and stands elsewhere.
    assert.notEqual(first("en").indexOf("el"), first("de").indexOf("el"));
    assert.equal(
      bothNames(getLanguageByCode("de")!, "fr"),
      "Deutsch (allemand)",
    );
    assert.equal(bothNames(getLanguageByCode("de")!, "de"), "Deutsch");
  });

  it("finds a language by each of its names", () => {
    const found = (query: string, locale: "en" | "fr" | "de" = "fr") =>
      codes(findLanguages(query, locale))[0];
    assert.equal(found("suédois"), "sv");
    assert.equal(found("suedois"), "sv");
    assert.equal(found("svenska"), "sv");
    assert.equal(found("Swedish"), "sv");
    assert.equal(found("Schwedisch", "de"), "sv");
    assert.deepEqual(findLanguages("xyzzy", "fr"), []);
    assert.equal(found("tibétain"), "bo");
    assert.equal(found("Baschkirisch", "de"), "ba");
  });

  it("stays short where there is no search", () => {
    const list = codes(shortList(["is", "fr", "is", ""]));
    assert.deepEqual(list.slice(0, 2).sort(), ["fr", "is"]);
    assert.equal(new Set(list).size, list.length);
    assert.ok(!list.includes("auto"));
    assert.ok(list.length < 20);
  });
});
