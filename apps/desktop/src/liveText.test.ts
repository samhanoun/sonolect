import assert from "node:assert/strict";
import test from "node:test";
import { joinPieces, liveTextOf } from "./liveText";

const pieces = (...texts: [text: string, pauseBefore?: number][]) => {
  let at = 0;
  return texts.map(([text, pause = 500]) => {
    const startMs = at + pause;
    at = startMs + 2000;
    return { text, startMs, endMs: at };
  });
};

test("a sentence with a pause in it loses the full stop there", () => {
  assert.equal(
    joinPieces(
      pieces(["Check the address."], ["and the date."], ["We meet at noon."]),
    ),
    "Check the address and the date. We meet at noon.",
  );
  assert.equal(
    joinPieces(pieces(["Et puis…"], ["écris-moi."])),
    "Et puis écris-moi.",
  );
});

test("a question, a comma, a number and a long silence change nothing", () => {
  const same: [before: string, after: string, pause?: number][] = [
    ["Really?", "he asked."],
    ["To the customer,", "make sure of it."],
    ["We met.", "42 people came."],
    ["We met.", "later on.", 4000],
    ["...", "and then"],
  ];
  for (const [before, after, pause = 500] of same)
    assert.equal(
      joinPieces(pieces([before], [after, pause])),
      `${before} ${after}`,
    );
  assert.equal(joinPieces([]), "");
});

test("the words still being spoken follow the ones that are final", () => {
  assert.equal(
    liveTextOf({ liveTranscript: "One.", liveOpen: "Two" }),
    "One. Two",
  );
  assert.equal(liveTextOf({ liveTranscript: "", liveOpen: "Two" }), "Two");
  assert.equal(liveTextOf({ liveTranscript: "", liveOpen: "" }), "");
});
