import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hearsAll,
  hearsNothingOf,
  spokenLanguages,
  unheard,
  type LocalModel,
} from "./localModel";

const some: LocalModel = {
  path: "parakeet.bin",
  ready: true,
  languages: ["en", "fr", "de"],
  takesHints: false,
};
const all: LocalModel = { ...some, languages: null, takesHints: true };

describe("a model that hears some languages only", () => {
  it("says which ones it does not hear", () => {
    assert.deepEqual(unheard(some, ["fr", "ja", "ar"]), ["ja", "ar"]);
    assert.deepEqual(unheard(all, ["fr", "ja"]), []);
    // From a native side that does not tell.
    assert.deepEqual(unheard({}, ["ja"]), []);
  });

  it("is judged by all languages that somebody uses", () => {
    assert.deepEqual(spokenLanguages("auto", ["fr", "ja"]), ["fr", "ja"]);
    assert.deepEqual(spokenLanguages("fr", ["fr", "ja"]), ["fr", "ja"]);
    assert.deepEqual(spokenLanguages("ja", []), ["ja"]);
    assert.deepEqual(spokenLanguages("auto", []), []);
  });

  it("is recommended only when it hears all of them", () => {
    assert.equal(hearsAll(some, ["fr", "en"], ["ja"]), true);
    assert.equal(hearsAll(some, ["fr", "ja"], ["fr"]), false);
    // Nothing chosen: the languages of the system, also one Sonolect has no
    // list for.
    assert.equal(hearsAll(some, [], ["fr-FR", "en-US"]), true);
    assert.equal(hearsAll(some, [], ["tr-TR", "en-US"]), false);
    assert.equal(hearsAll(some, [], []), false);
    assert.equal(hearsAll(undefined, ["fr"], []), false);
  });

  it("does not begin a dictation that it cannot hear", () => {
    assert.equal(hearsNothingOf(some, "ja", ["fr"]), true);
    assert.equal(hearsNothingOf(some, "auto", ["ja", "ko"]), true);
    assert.equal(hearsNothingOf(some, "auto", ["ja", "fr"]), false);
    assert.equal(hearsNothingOf(some, "auto", []), false);
    assert.equal(hearsNothingOf(all, "ja", []), false);
  });
});
