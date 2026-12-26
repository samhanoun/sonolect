import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CALL_QUIET_MS,
  SILENT_SIDE,
  callTurns,
  isQuiet,
  minutesLeft,
  sideProblem,
  silenceQuestion,
  stillOpen,
  withHeard,
  withSpoken,
  type HeardSegment,
  type SideState,
} from "./calls";

const side = (change: Partial<SideState>): SideState => ({
  ...SILENT_SIDE,
  ...change,
});
const heard = (
  track: "you" | "others",
  startMs: number,
  text: string,
  speaker = track === "you" ? "You" : "Others",
): HeardSegment => ({ startMs, endMs: startMs + 900, text, speaker, track });

test("a side that was never heard is named, the user's sooner", () => {
  assert.equal(sideProblem("you", side({ deadMs: 9_000 })), undefined);
  assert.equal(sideProblem("you", side({ deadMs: 10_000 })), "never");
  // The others may still be waiting to be let in.
  assert.equal(sideProblem("others", side({ deadMs: 10_000 })), undefined);
  assert.equal(sideProblem("others", side({ deadMs: 20_000 })), "never");
});

test("who only listens is no problem, a side without any sound is", () => {
  const listens = side({ heard: true, quietMs: 600_000, deadMs: 200 });
  assert.equal(sideProblem("you", listens), undefined);
  assert.equal(
    sideProblem("you", side({ heard: true, deadMs: 60_000 })),
    "stopped",
  );
  // Call apps send nothing while nobody speaks.
  assert.equal(
    sideProblem("others", side({ heard: true, deadMs: 60_000 })),
    undefined,
  );
  assert.equal(
    sideProblem("others", side({ heard: true, deadMs: 120_000 })),
    "stopped",
  );
});

test("it asks once whether the call is over, and again after a new silence", () => {
  const quiet = side({ quietMs: CALL_QUIET_MS });
  const speaks = side({ quietMs: 300 });
  assert.equal(isQuiet({ you: quiet, others: quiet }), true);
  assert.equal(isQuiet({ you: quiet, others: speaks }), false);
  assert.equal(silenceQuestion("no", true), "asking");
  assert.equal(silenceQuestion("asking", true), "asking");
  // The user said that it goes on.
  assert.equal(silenceQuestion("goesOn", true), "goesOn");
  assert.equal(silenceQuestion("goesOn", false), "no");
  assert.equal(silenceQuestion("asking", false), "no");
});

test("it warns in the last five minutes", () => {
  assert.equal(minutesLeft(114 * 60_000, 120), undefined);
  assert.equal(minutesLeft(115 * 60_000, 120), 5);
  assert.equal(minutesLeft(119 * 60_000 + 30_000, 120), 1);
  assert.equal(minutesLeft(121 * 60_000, 120), 1);
});

test("what is heard goes where it was said", () => {
  let segments = withHeard([], [heard("others", 0, "Hello.")], "c1");
  // The engine gives one side after the other.
  segments = withHeard(segments, [heard("others", 5_000, "Shall we?")], "c1");
  segments = withHeard(
    segments,
    [heard("you", 2_000, " Hello! "), heard("you", 7_000, "  ")],
    "c1",
  );
  assert.deepEqual(
    segments.map(({ speaker, text, track }) => [speaker, text, track]),
    [
      ["Others", "Hello.", "others"],
      ["You", "Hello!", "you"],
      ["Others", "Shall we?", "others"],
    ],
  );
  assert.equal(new Set(segments.map(({ id }) => id)).size, 3);
  assert.ok(segments.every(({ captureId }) => captureId === "c1"));
});

test("words that are still being spoken go once they are written down", () => {
  const segments = withHeard([], [heard("others", 4_000, "Hello.")], "c1");
  const open = {
    you: { startMs: 1_000, text: "And" },
    others: { startMs: 3_900, text: "Hel" },
  };
  assert.deepEqual(stillOpen(open, segments), { you: open.you });
  assert.deepEqual(stillOpen({ you: { startMs: 0, text: " " } }, []), {});
  const later = { others: { startMs: 6_000, text: "So" } };
  assert.deepEqual(stillOpen(later, segments), later);
});

test("each time somebody speaks is one block", () => {
  const segments = withHeard(
    [],
    [
      heard("others", 0, "Hello."),
      heard("others", 1_000, "Who is there?"),
      heard("you", 2_000, "Ada."),
      heard("others", 3_000, "Welcome."),
      // After a long pause, the time says when it goes on.
      heard("others", 60_000, "Back again."),
    ],
    "c1",
  );
  assert.deepEqual(
    callTurns(segments).map(({ startMs, speaker, text }) => [
      startMs,
      speaker,
      text,
    ]),
    [
      [0, "Others", "Hello. Who is there?"],
      [2_000, "You", "Ada."],
      [3_000, "Others", "Welcome."],
      [60_000, "Others", "Back again."],
    ],
  );
});

test("what is being spoken stands where it will stay", () => {
  const name = (track: string) => (track === "you" ? "Vous" : "Les autres");
  const turns = callTurns(
    withHeard(
      [],
      [heard("you", 0, "Hello."), heard("others", 2_000, "Hello Ada.")],
      "c1",
    ),
  );
  const shown = (spoken: Parameters<typeof withSpoken>[1]) =>
    withSpoken(turns, spoken, name).map(({ speaker, text, open }) => [
      speaker,
      text,
      open ?? 0,
    ]);
  assert.deepEqual(shown({ others: { startMs: 3_000, text: "How are" } }), [
    ["You", "Hello.", 0],
    ["Others", "Hello Ada. How are", 7],
  ]);
  // Both at once, the first one first. The name is that of the call.
  assert.deepEqual(
    shown({
      you: { startMs: 3_500, text: "Good" },
      others: { startMs: 3_000, text: "How" },
    }).slice(1),
    [
      ["Others", "Hello Ada. How", 3],
      ["You", "Good", 4],
    ],
  );
  assert.deepEqual(withSpoken([], {}, name), []);
  assert.equal(
    withSpoken([], { others: { startMs: 0, text: "Hi" } }, name)[0]?.speaker,
    "Les autres",
  );
  // The turns themselves stay as they were.
  assert.equal(turns[1]?.text, "Hello Ada.");
});

test("two voices of the others are two blocks, and a long one is parted", () => {
  const two = withHeard(
    [],
    [
      heard("others", 0, "Hello.", "Speaker 1"),
      heard("others", 1_000, "Hi.", "Speaker 2"),
    ],
    "c1",
  );
  assert.equal(callTurns(two).length, 2);
  const words = "word ".repeat(80);
  const long = withHeard(
    [],
    [0, 1, 2, 3].map((at) => heard("others", at * 1_000, words)),
    "c1",
  );
  assert.equal(callTurns(long).length, 2);
});
