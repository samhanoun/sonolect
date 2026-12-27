import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import type { TextTask } from "./textEngine";
import { numberedLines, togetherIn, translateTexts } from "./translation";

const LINES: Record<string, string> = {
  "Bonjour à tous, on commence avec le budget.":
    "Hello everybody, we start with the budget.",
  "Il reste 1200 euros pour la fin de l'année.":
    "There are 1200 euros left for the end of the year.",
  "Est-ce que vous avez les chiffres du mois ?":
    "Do you have the numbers of the month?",
};
const FRENCH = Object.keys(LINES);

/** A model that knows these lines, alone or numbered. */
function model(
  change: (answer: string, task: TextTask) => string = (it) => it,
) {
  const asked: string[] = [];
  const run = async (task: TextTask) => {
    const text = /<text>([^]*)<\/text>/.exec(task.text)![1]!;
    asked.push(text);
    const answer = text
      .split("\n")
      .map((line) => {
        const [, number = "", said = ""] = /^(\[\d+\] )?(.*)$/.exec(line)!;
        return number + (LINES[said] ?? said);
      })
      .join("\n");
    return { text: change(answer, task), complete: true, ms: 1 };
  };
  return { asked, options: { to: "en", job: "test", run } };
}

describe("the translation of a transcript", () => {
  it("gives short parts to the model together, and keeps their places", async () => {
    const { asked, options } = model();
    const seen: [number, number][] = [];
    const done = await translateTexts(["…", ...FRENCH, "42"], {
      ...options,
      onPart: (part, all) => seen.push([part, all]),
    });
    assert.deepEqual(done.texts, ["…", ...Object.values(LINES), "42"]);
    assert.deepEqual([done.changed, done.failed], [3, 0]);
    assert.equal(asked.length, 1);
    assert.deepEqual(seen, [[0, 3]]);
  });

  it("takes no link that the model made up", async () => {
    const more = " More at https://example.org/a";
    // In an answer for several lines: each of them is asked for alone.
    const once = model((answer, { text }) =>
      text.includes("[2]") ? answer.replace(/$/, more) : answer,
    );
    const done = await translateTexts(FRENCH, once.options);
    assert.deepEqual(done.texts, Object.values(LINES));
    assert.equal(once.asked.length, 1 + FRENCH.length);
    // And always: the text stays as it was said.
    const always = model((answer) => answer + more);
    const none = await translateTexts([FRENCH[0]!], always.options);
    assert.deepEqual(none.texts, [FRENCH[0]]);
    assert.deepEqual([none.changed, none.failed], [0, 1]);
  });

  it("leaves what is in that language already", async () => {
    const { asked, options } = model();
    const english = "We can do that in the morning, and then we have lunch.";
    const done = await translateTexts([FRENCH[0]!, english], options);
    assert.deepEqual(done.texts, [LINES[FRENCH[0]!], english]);
    assert.equal(asked.length, 1);
    assert.ok(!asked[0]!.includes("lunch"));
    const none = await translateTexts([english], options);
    assert.equal(none.changed, 0);
  });

  it("asks for each part by itself when the model mixed them up", async () => {
    const { asked, options } = model((answer) =>
      answer.startsWith("[1]") ? answer.replace("[2]", "") : answer,
    );
    const done = await translateTexts(FRENCH, options);
    assert.deepEqual(done.texts, Object.values(LINES));
    assert.equal(asked.length, 1 + FRENCH.length);
  });

  it("keeps the words of a part that the model fails at", async () => {
    const { options } = model((answer) =>
      answer.includes("1200") ? "" : answer,
    );
    const done = await translateTexts(FRENCH, options);
    assert.deepEqual(done.texts, [
      LINES[FRENCH[0]!],
      FRENCH[1],
      LINES[FRENCH[2]!],
    ]);
    assert.deepEqual([done.changed, done.failed], [2, 1]);
  });

  it("does not hide that the model cannot be reached", async () => {
    const run = async () => {
      throw new Error("Ollama is not running.");
    };
    await assert.rejects(
      translateTexts(FRENCH, { to: "en", job: "test", run }),
      /not running/,
    );
  });

  it("asks for nothing more once it was stopped", async () => {
    const { asked, options } = model();
    let stopped = false;
    const long = FRENCH.map((text) => `${text} ${"Oui. ".repeat(200)}`);
    await translateTexts(long, {
      ...options,
      run: async (task) => {
        stopped = true;
        return options.run(task);
      },
      stopped: () => stopped,
    });
    assert.equal(asked.length, 1);
  });

  it("puts only neighbours together, and not too many", () => {
    const texts = Array.from({ length: 25 }, () => "Oui, bien sûr.");
    const groups = togetherIn(texts, [0, 1, 3, ...texts.keys()].slice(0, 3));
    assert.deepEqual(groups, [[0, 1], [3]]);
    for (const group of togetherIn(texts, [...texts.keys()]))
      assert.ok(group.length <= 10);
    assert.deepEqual(togetherIn(["a".repeat(900), "b".repeat(900)], [0, 1]), [
      [0],
      [1],
    ]);
    // One with several lines keeps them, so it goes alone.
    assert.deepEqual(togetherIn(["a", "b\nc", "d", "e"], [0, 1, 2, 3]), [
      [0],
      [1],
      [2, 3],
    ]);
  });

  it("reads numbered lines only when all are there, in order", () => {
    assert.deepEqual(numberedLines("[1] One\n\n[2] Two", 2), ["One", "Two"]);
    assert.equal(numberedLines("[1] One", 2), undefined);
    assert.equal(numberedLines("[2] Two\n[1] One", 2), undefined);
    assert.equal(numberedLines("[1] One\n[2] ", 2), undefined);
    assert.equal(numberedLines("One\nTwo", 2), undefined);
  });
});
