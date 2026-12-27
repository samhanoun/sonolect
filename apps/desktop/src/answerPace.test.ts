import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  noteAnswer,
  parsePaces,
  roughly,
  useAnswerPace,
  usualMs,
} from "./answerPace";

const MODEL = { source: "ollama", model: "small:2b" } as const;
const usual = (model: Parameters<typeof usualMs>[1] = MODEL) =>
  usualMs(useAnswerPace.getState(), model);
beforeEach(() => useAnswerPace.setState({}, true));

test("nothing is said before three answers, then the middle one", () => {
  noteAnswer(MODEL, 40_000);
  noteAnswer(MODEL, 9000);
  assert.equal(usual(), undefined);
  noteAnswer(MODEL, 11_000);
  // Loading the model took long once: it does not count for the rest.
  assert.equal(usual(), 11_000);
  assert.equal(usual({ ...MODEL, model: "large:70b" }), undefined);
});

test("only the last answers of the last models are kept", () => {
  for (let i = 0; i < 9; i++) noteAnswer(MODEL, 60_000);
  for (let i = 0; i < 9; i++) noteAnswer(MODEL, 5000);
  assert.equal(usual(), 5000);
  for (let i = 0; i < 12; i++) noteAnswer({ ...MODEL, model: `m${i}` }, 1000);
  assert.equal(Object.keys(useAnswerPace.getState()).length, 12);
  assert.equal(usual(), undefined);
});

test("damaged times are left out", () => {
  for (const saved of [null, "", "[1]", "null", "{", '{"a":"1"}'])
    assert.deepEqual(parsePaces(saved), {});
  assert.deepEqual(parsePaces('{"a":[1,null],"b":[-1],"c":[2000]}'), {
    c: [2000],
  });
});

test("the time is said as roughly as it is known", () => {
  assert.equal(roughly(400, "en"), "1 second");
  assert.equal(roughly(11_700, "en"), "12 seconds");
  assert.equal(roughly(33_000, "de"), "35 Sekunden");
  assert.equal(roughly(130_000, "fr"), "2 minutes");
});
