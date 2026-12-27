import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  DictationSteps,
  beginSteps,
  stepDone,
  takeSteps,
  useLastDictation,
  waitedMs,
} from "./dictationSteps";

/** A clock that stands where the test puts it. */
function clock() {
  let at = 1_000;
  return { now: () => at, pass: (ms: number) => void (at += ms) };
}

describe("the steps of a dictation", () => {
  beforeEach(() => useLastDictation.setState({ last: undefined }));

  it("each take the time since the one before", () => {
    const { now, pass } = clock();
    const steps = new DictationSteps(now);
    for (const [step, ms] of [
      ["microphone", 80],
      ["speaking", 4_000],
      ["lastWord", 250],
      ["speechModel", 420.4],
      ["rules", 1],
      ["paste", 30],
    ] as const) {
      pass(ms);
      steps.done(step);
    }
    assert.equal(useLastDictation.getState().last, undefined);
    steps.over("inserted");
    const { last } = useLastDictation.getState();
    assert.ok(last);
    assert.equal(last.ended, "inserted");
    assert.deepEqual(
      last.steps.map(({ step, ms }) => [step, ms]),
      [
        ["microphone", 80],
        ["speaking", 4_000],
        ["lastWord", 250],
        ["speechModel", 420],
        ["rules", 1],
        ["paste", 30],
      ],
    );
    // Speaking is no waiting.
    assert.equal(waitedMs(last), 701);
  });

  it("leave out the speaking when a recording is tried again", () => {
    const { now, pass } = clock();
    const steps = new DictationSteps(now);
    pass(2);
    steps.done("speaking");
    pass(900);
    steps.done("speechModel");
    steps.over("error");
    assert.deepEqual(useLastDictation.getState().last?.steps, [
      { step: "speechModel", ms: 900 },
    ]);
  });

  it("belong to one dictation, also when the next one begins", () => {
    beginSteps();
    stepDone("microphone");
    const first = takeSteps();
    beginSteps();
    first?.done("paste");
    first?.over("inserted");
    assert.deepEqual(
      useLastDictation.getState().last?.steps.map(({ step }) => step),
      ["microphone", "paste"],
    );
    takeSteps();
    // Nobody dictates: nothing is counted.
    stepDone("speaking");
    assert.equal(takeSteps(), undefined);
  });
});
