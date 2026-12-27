import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { useDictationSettings } from "./dictationSettings";
import {
  chooseNextLanguage,
  languageAfter,
  languageForMine,
  useLanguageChange,
} from "./nextLanguage";
import { useDesktopStore } from "./store/appStore";

describe("the next language", () => {
  it("goes round the user's languages, and through all of them at once", () => {
    const mine = ["fr", "en"];
    assert.equal(languageAfter("auto", mine), "fr");
    assert.equal(languageAfter("fr", mine), "en");
    assert.equal(languageAfter("en", mine), "auto");
    // One from the long list: back to the start.
    assert.equal(languageAfter("de", mine), "auto");
  });

  it("does nothing where there is nothing to choose from", () => {
    assert.equal(languageAfter("auto", []), undefined);
    assert.equal(languageAfter("fr", ["fr"]), undefined);
    assert.equal(languageAfter("auto", ["fr"]), "fr");
  });

  it("is found out again once a second language is spoken", () => {
    // The first steps fix the only one.
    assert.equal(languageForMine("fr", ["fr"], ["fr", "en"]), "auto");
    // Another one was chosen on purpose, and so was one of several.
    assert.equal(languageForMine("de", ["fr"], ["fr", "en"]), "de");
    assert.equal(languageForMine("fr", ["fr", "en"], ["fr", "en", "de"]), "fr");
    assert.equal(languageForMine("fr", ["fr"], []), "fr");
    assert.equal(languageForMine("auto", [], ["fr"]), "auto");
  });

  it("says what was chosen for a moment", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    useDesktopStore.getState().setSttLanguage("auto");
    useDictationSettings.setState({ languages: ["fr", "en"] });
    assert.equal(chooseNextLanguage(), "fr");
    t.mock.timers.tick(2000);
    // Pressed again: it is shown as long as the first one.
    assert.equal(chooseNextLanguage(), "en");
    t.mock.timers.tick(2000);
    assert.equal(useLanguageChange.getState().chosen, "en");
    assert.equal(useDesktopStore.getState().sttLanguage, "en");
    t.mock.timers.tick(500);
    assert.equal(useLanguageChange.getState().chosen, undefined);
    useDictationSettings.setState({ languages: [] });
    assert.equal(chooseNextLanguage(), "");
    assert.equal(useDesktopStore.getState().sttLanguage, "en");
    t.mock.timers.tick(5000);
  });
});
