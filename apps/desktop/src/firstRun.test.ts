import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  FIRST_STEPS,
  atStart,
  createHearing,
  languagesToBegin,
  neverUsed,
  parseFirstRun,
  recommendedModel,
  showsUse,
  stepFrom,
  waitsAtHome,
  type FirstRun,
} from "./firstRun";

const BEGUN: FirstRun = {
  step: "microphone",
  done: ["language", "model"],
  left: false,
  finished: false,
  dismissed: false,
};

describe("when the first steps open by themselves", () => {
  const facts = { app: true, saved: null, usedBefore: false };

  it("asks what is on the computer when nothing was saved here", () => {
    assert.equal(atStart(facts), "ask");
    assert.equal(neverUsed([], [{ installed: false }]), true);
  });

  it("stays away from somebody who has settings, recordings or a model", () => {
    assert.equal(atStart({ ...facts, usedBefore: true }), "no");
    assert.equal(neverUsed([{}], [{ installed: false }]), false);
    assert.equal(
      neverUsed([], [{ installed: false }, { installed: true }]),
      false,
    );
    // Not known is not the same as none.
    assert.equal(neverUsed(undefined, []), false);
    assert.equal(neverUsed([], undefined), false);
  });

  it("does not take what Sonolect notes by itself for a use", () => {
    // Started with Windows, it was in the tray, where a shortcut was taken.
    const own = ["sonolect.toldTray", "sonolect.shortcutsTaken", "other"];
    assert.equal(showsUse([]), false);
    assert.equal(showsUse(own), false);
    assert.equal(showsUse([...own, "sonolect.theme"]), true);
  });

  it("goes on after a restart, but not once it was left or finished", () => {
    const again = { ...facts, usedBefore: true };
    assert.equal(atStart({ ...again, saved: BEGUN }), "open");
    assert.equal(atStart({ ...again, saved: { ...BEGUN, left: true } }), "no");
    assert.equal(
      atStart({ ...again, saved: { ...BEGUN, finished: true } }),
      "no",
    );
  });

  it("never opens in a browser", () => {
    assert.equal(atStart({ ...facts, app: false }), "no");
    assert.equal(atStart({ ...facts, app: false, saved: BEGUN }), "no");
  });
});

describe("what is saved of the first steps", () => {
  it("is read back", () => {
    assert.deepEqual(parseFirstRun(JSON.stringify(BEGUN)), BEGUN);
  });

  it("is ignored when it is damaged", () => {
    assert.equal(parseFirstRun(null), null);
    assert.equal(parseFirstRun("{"), null);
    assert.equal(parseFirstRun("null"), null);
    assert.equal(parseFirstRun('{"step":"payment"}'), null);
    assert.deepEqual(
      parseFirstRun('{"step":"model","done":["payment","model"],"left":1}'),
      { ...BEGUN, step: "model", done: ["model"] },
    );
  });

  it("is read from before Home could say that they wait", () => {
    const { dismissed: _, ...before } = BEGUN;
    assert.deepEqual(parseFirstRun(JSON.stringify(before)), BEGUN);
  });
});

describe("the line on Home", () => {
  it("is there for whoever left early, until it is dismissed", () => {
    assert.equal(waitsAtHome(BEGUN, 0), false);
    const left = { ...BEGUN, left: true };
    assert.equal(waitsAtHome(left, 0), true);
    assert.equal(waitsAtHome({ ...left, dismissed: true }, 0), false);
    assert.equal(waitsAtHome({ ...left, finished: true }, 0), false);
    // Sonolect works for them all the same.
    assert.equal(waitsAtHome(left, 3), false);
  });
});

describe("the steps", () => {
  it("lead from the first to the last and back", () => {
    assert.equal(stepFrom("language", 1), "model");
    assert.equal(stepFrom("model", -1), "language");
    assert.equal(stepFrom("language", -1), undefined);
    assert.equal(stepFrom(FIRST_STEPS.at(-1)!, 1), undefined);
  });
});

describe("the model to begin with", () => {
  const computer = { mac: false, card: false, threads: 16, parakeet: false };

  it("is the largest one with a graphics card, or on a Mac", () => {
    const large = "large-v3-turbo-q5_0";
    assert.equal(recommendedModel({ ...computer, card: true }), large);
    assert.equal(
      recommendedModel({ ...computer, card: true, threads: 2 }),
      large,
    );
    assert.equal(recommendedModel({ ...computer, mac: true }), large);
    // Also where the other one would do.
    assert.equal(
      recommendedModel({ ...computer, card: true, parakeet: true }),
      large,
    );
  });

  it("is the one made for processors otherwise, if it hears the languages", () => {
    for (const threads of [2, 16])
      assert.equal(
        recommendedModel({ ...computer, threads, parakeet: true }),
        "parakeet-tdt-0.6b-v3-q4_k",
      );
  });

  it("goes by the processor for other languages", () => {
    assert.equal(recommendedModel(computer), "small-q8_0");
    assert.equal(recommendedModel({ ...computer, threads: 4 }), "base-q8_0");
  });
});

describe("the languages to begin with", () => {
  const known = ["en", "fr", "de"];

  it("are those of the system that Sonolect knows, once each", () => {
    assert.deepEqual(
      languagesToBegin([], "auto", ["fr-FR", "fr", "en-US", "tlh"], known),
      ["fr", "en"],
    );
    assert.deepEqual(languagesToBegin([], "auto", [], known), []);
  });

  it("are those chosen before, if there are any", () => {
    assert.deepEqual(languagesToBegin(["de"], "auto", ["fr"], known), ["de"]);
    assert.deepEqual(languagesToBegin([], "de", ["fr"], known), ["de"]);
  });
});

describe("hearing a voice in the test of the microphone", () => {
  const listen = (levels: number[]) => {
    const heard = createHearing();
    return levels.map((level) => heard(level)).at(-1);
  };

  it("needs a voice, not a click or the noise of a room", () => {
    assert.equal(listen([0.9, 0, 0, 0, 0.9, 0, 0, 0]), false);
    assert.equal(listen(Array(100).fill(0.2)), false);
    assert.equal(listen(Array(5).fill(0.6)), true);
  });

  it("allows for the gaps between syllables", () => {
    assert.equal(listen([0.6, 0.6, 0.1, 0.6, 0.6, 0.6, 0.6]), true);
  });
});
