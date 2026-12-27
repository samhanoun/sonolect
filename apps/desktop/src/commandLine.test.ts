import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  examplesFor,
  languageCalled,
  microphoneCalled,
  transformCalled,
} from "./commandLine";
import { en } from "./locales/en";
import { fr } from "./locales/fr";
import { STT_LANGUAGES } from "./sttLanguages";

describe("names after a word of the command line", () => {
  it("finds a language by its code or its name, in English or its own", () => {
    for (const name of ["fr", "FR", "French", "français", "Francais"])
      assert.equal(languageCalled(name, STT_LANGUAGES), "fr", name);
    assert.equal(languageCalled("auto", STT_LANGUAGES), "auto");
    for (const name of ["", "xx", "Fren", "fr;en"])
      assert.equal(languageCalled(name, STT_LANGUAGES), undefined, name);
  });

  it("takes a part of a microphone's name only when it is clear", () => {
    const microphones = [
      { deviceId: "a", label: "Desk (USB)" },
      { deviceId: "b", label: "Headset (USB)" },
      { deviceId: "c", label: "Headset" },
      // Not named before Sonolect may use one.
      { deviceId: "d", label: "" },
    ];
    assert.equal(microphoneCalled("desk", microphones), "a");
    assert.equal(microphoneCalled("headset", microphones), "c");
    assert.equal(microphoneCalled("usb", microphones), undefined);
    assert.equal(microphoneCalled("Webcam", microphones), undefined);
    assert.equal(microphoneCalled("Default", microphones), "");
  });

  it("finds a transform by its English word, its name, or one's own", () => {
    const own = [{ id: "own-1", name: "To the team", prompt: "x" }];
    const called = (name: string, texts: Record<string, string>) =>
      transformCalled(name, own, (key) => texts[key] ?? key);
    assert.equal(called("polish", fr), "polish");
    assert.equal(called(fr["studio.transforms.shorter"], fr), "shorter");
    assert.equal(called(en["studio.transforms.shorter"], en), "shorter");
    assert.equal(called("to the TEAM", en), "own-1");
    assert.equal(called("own-2", en), undefined);
    assert.equal(called("", en), undefined);
  });
});

describe("examples to copy", () => {
  it("start the program where it is, whatever its folder is called", () => {
    const all = examplesFor("C:\\O'Neill `x`\\sonolect.exe");
    assert.match(
      all.powerShell,
      /^\$sonolect = 'C:\\O''Neill `x`\\sonolect.exe'$/m,
    );
    assert.match(
      all.autoHotkey,
      /^sonolect := '"C:\\O`'Neill ``x``\\sonolect.exe"'$/m,
    );
    assert.equal(all.streamDeck, '"C:\\O\'Neill `x`\\sonolect.exe" --toggle');
  });
});
