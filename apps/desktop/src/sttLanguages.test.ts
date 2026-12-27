import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  COMMON_LANGUAGES,
  STT_LANGUAGES,
  getLanguageByCode,
  languageOfTag,
  languagesOf,
  needsLargerModel,
  understood,
} from "./sttLanguages";

describe("STT_LANGUAGES", () => {
  it("is a non-empty array", () => {
    assert.ok(Array.isArray(STT_LANGUAGES));
    assert.ok(STT_LANGUAGES.length > 0);
  });

  it("each entry has code, name, and nativeName", () => {
    for (const lang of STT_LANGUAGES) {
      assert.equal(typeof lang.code, "string");
      assert.equal(typeof lang.name, "string");
      assert.equal(typeof lang.nativeName, "string");
      assert.ok(lang.code.length > 0);
      assert.ok(lang.name.length > 0);
      assert.ok(lang.nativeName.length > 0);
    }
  });

  it("contains common languages", () => {
    const codes = STT_LANGUAGES.map((l) => l.code);
    for (const expected of ["en", "fr", "ar", "es", "de", "zh", "ja"]) {
      assert.ok(codes.includes(expected), `Missing language code: ${expected}`);
    }
  });

  it("names each language in itself, where that is known", () => {
    const own = (code: string) => getLanguageByCode(code)?.nativeName;
    assert.equal(own("sv"), "Svenska");
    // The web view has no names for these.
    assert.equal(own("is"), "Íslenska");
    assert.equal(own("mk"), "Македонски");
  });

  it("has no duplicate language codes", () => {
    const codes = STT_LANGUAGES.map((l) => l.code);
    assert.equal(new Set(codes).size, codes.length);
  });

  it("has auto as the first entry", () => {
    assert.equal(STT_LANGUAGES[0]!.code, "auto");
    assert.equal(STT_LANGUAGES[0]!.name, "Auto");
  });
});

describe("getLanguageByCode", () => {
  it("returns the matching language entry", () => {
    const en = getLanguageByCode("en");
    assert.ok(en);
    assert.equal(en!.code, "en");
    assert.equal(en!.name, "English");
  });

  it("returns undefined for unknown code", () => {
    assert.equal(getLanguageByCode("xx"), undefined);
  });
});

describe("how well a language is understood", () => {
  it("goes by the numbers of OpenAI", () => {
    for (const { code } of COMMON_LANGUAGES)
      if (code !== "auto") assert.equal(understood(code), "well", code);
    assert.equal(understood("cy"), "poorly");
    assert.equal(understood("so"), "barely");
    // Never measured: nothing is promised, and nothing held against it.
    for (const code of ["la", "br", "nn", "bo"])
      assert.equal(understood(code), "unmeasured", code);
  });

  it("says where a larger model helps", () => {
    assert.equal(needsLargerModel("fr", 6), false);
    assert.equal(needsLargerModel("ar", 6), true);
    assert.equal(needsLargerModel("ar", 32), false);
    // No model is of much use there, however large it is.
    assert.equal(needsLargerModel("my", 6), false);
    assert.equal(needsLargerModel("la", 6), false);
  });
});

describe("the languages of a recording", () => {
  it("are read from new and from older records", () => {
    assert.deepEqual(languagesOf({ language: "fr" }), ["fr"]);
    assert.deepEqual(languagesOf({ language: "pt-BR" }), ["pt"]);
    assert.deepEqual(languagesOf({ language: "auto" }), []);
    assert.deepEqual(languagesOf({}), []);
    assert.deepEqual(languagesOf({ language: "fr", languages: ["fr", "en"] }), [
      "fr",
      "en",
    ]);
  });

  it("go by the codes of Whisper", () => {
    assert.equal(languageOfTag("pt-BR"), "pt");
    assert.equal(languageOfTag("nb-NO"), "no");
    for (const tag of ["nb", "fil", "jv", "de-CH"])
      assert.ok(getLanguageByCode(languageOfTag(tag)), tag);
  });
});
