import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  DEFAULT_DICTATION_SETTINGS,
  parseDictationSettings,
} from "./dictationSettings";

describe("the dictation settings", () => {
  it("are the defaults when nothing usable is saved", () => {
    for (const raw of [null, "", "{", "null", "3", '{"spokenEnter":"yes"}'])
      assert.deepEqual(parseDictationSettings(raw), DEFAULT_DICTATION_SETTINGS);
    assert.equal(DEFAULT_DICTATION_SETTINGS.spokenEnter, false);
    assert.equal(DEFAULT_DICTATION_SETTINGS.spaceAfter, true);
  });

  it("keep what was chosen", () => {
    assert.equal(
      parseDictationSettings('{"spokenEnter":true}').spokenEnter,
      true,
    );
    // A damaged one does not take the other along.
    assert.deepEqual(
      parseDictationSettings('{"spokenEnter":3,"spaceAfter":false}'),
      { ...DEFAULT_DICTATION_SETTINGS, spaceAfter: false },
    );
    assert.equal(parseDictationSettings('{"name":"Ada"}').name, "Ada");
    assert.equal(parseDictationSettings('{"name":4}').name, "");
    // Only lengths the recorder knows.
    const longest = (raw: string) => parseDictationSettings(raw).longestCall;
    assert.equal(longest('{"longestCall":240}'), 240);
    assert.equal(longest('{"longestCall":9999}'), 120);
    assert.equal(DEFAULT_DICTATION_SETTINGS.callReminder, false);
  });
});
