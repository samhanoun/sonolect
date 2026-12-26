import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { wordsToLearn } from "./learnWords";

/** What is learned, as "heard > written", or the word alone. */
const learn = (before: string, after: string) =>
  wordsToLearn(before, after).map(({ spoken, replacement }) =>
    spoken === replacement ? replacement : `${spoken} > ${replacement}`,
  );

describe("what a correction teaches", () => {
  it("is the spelling of names and terms", () => {
    const cases: [string, string, string[]][] = [
      ["I use sono lect daily.", "I use Sonolect daily.", ["Sonolect"]],
      [
        "Ask eda love lace now.",
        "Ask Ada Lovelace now.",
        ["eda love lace > Ada Lovelace"],
      ],
      [
        "Run cube control first.",
        "Run kubectl first.",
        ["cube control > kubectl"],
      ],
      [
        "We met at the prox mocks box.",
        "We met at the Proxmox box.",
        ["prox mocks > Proxmox"],
      ],
      ["Je connais jean michel.", "Je connais Jean-Michel.", ["Jean-Michel"]],
      ["Appelle éric demain.", "Appelle Éric demain.", ["Éric"]],
      ["Open the post gress port.", "Open the Postgres port.", ["Postgres"]],
    ];
    for (const [before, after, expected] of cases)
      assert.deepEqual(learn(before, after), expected, before);
  });

  it("is nothing when words were changed for others", () => {
    for (const [before, after] of [
      ["the report is ready", "The report is ready."],
      ["the report is ready", "the reports are ready"],
      ["il faut aller", "il faut allé"],
      ["I like it", "I love it"],
      ["see you Monday", "see you Tuesday"],
      ["call me", "Call me"],
      ["it is over there", "it is over their"],
      ["we go to paris", "we go to London"],
      ["one two three", ""],
      ["", "Sonolect"],
    ] as const)
      assert.deepEqual(learn(before, after), [], `${before} / ${after}`);
  });

  it("is nothing when the text was rewritten", () => {
    assert.deepEqual(
      learn(
        "so I think that sono lect could be the way to go for us here",
        "Sonolect might suit the team, let us try it on Monday morning",
      ),
      [],
    );
    const long = Array.from({ length: 900 }, (_, index) => `w${index}`);
    assert.deepEqual(learn(long.join(" "), long.reverse().join(" ")), []);
  });

  it("leaves out what the dictionary has", () => {
    assert.deepEqual(
      wordsToLearn("I use sono lect here", "I use Sonolect here", [
        { id: "s", spoken: "Sonolect", replacement: "Sonolect" },
      ]),
      [],
    );
  });

  it("stays fast in a long text", () => {
    const words = Array.from(
      { length: 20_000 },
      (_, index) => `w${index % 97}`,
    );
    const started = performance.now();
    assert.deepEqual(
      learn(
        `${words.join(" ")} sono lect end`,
        `${words.join(" ")} Sonolect end`,
      ),
      ["Sonolect"],
    );
    assert.ok(performance.now() - started < 1000);
  });
});
