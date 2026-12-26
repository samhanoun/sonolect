import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isOnlineSource,
  plainAnswer,
  textRunner,
  tokensOf,
  warmTextModel,
  type TextRunner,
} from "./textEngine";

test("what a model puts around its answer is taken off", () => {
  for (const [answer, plain] of [
    ["  Hello.\n", "Hello."],
    ["<think>Let me see.</think>\n\nHello.", "Hello."],
    ["<think>Let me see. Hello", ""],
    ["Let me see.</think>Hello.", "Hello."],
    ["```text\nHello.\n```", "Hello."],
    ["<dictation>Hello.</dictation>", "Hello."],
    // Inside a text, they are part of it.
    [
      "Run this:\n```\nls\n```\nthen stop.",
      "Run this:\n```\nls\n```\nthen stop.",
    ],
  ] as const)
    assert.equal(plainAnswer(answer), plain);
});

test("tokens are guessed for scripts with and without spaces", () => {
  assert.equal(tokensOf(""), 0);
  assert.ok(tokensOf("We meet at the station.") >= 6);
  assert.ok(tokensOf("明日の朝駅で会いましょう") >= 12);
});

test("online models are not asked in Local only", async () => {
  assert.ok(isOnlineSource("openrouter") && !isOnlineSource("ollama"));
  const choice = {
    source: "openrouter",
    address: "",
    model: "some/model",
    keepMinutes: 5,
  } as const;
  const task = {
    job: "test",
    system: "",
    text: "secret",
    maxTokens: 1,
    budgetMs: 1,
  };
  let asked = 0;
  await assert.rejects(
    textRunner(choice, () => {
      asked += 1;
      return false;
    })(task),
  );
  assert.equal(asked, 1);
  await assert.rejects(textRunner({ ...choice, model: "" }, () => true)(task));
});

test("loading ahead says what went wrong and never throws", async () => {
  const fails = async () => Promise.reject(new Error("Not running."));
  assert.equal(await warmTextModel(fails, ""), "Not running.");
  const works = async () => ({ text: "", complete: false, ms: 1 });
  assert.equal(await warmTextModel(works, ""), undefined);
});

test("a model that loads is not asked to load again", async () => {
  const asked: string[] = [];
  let loaded = () => {};
  const loading = new Promise<void>((resolve) => (loaded = resolve));
  const run: TextRunner = async ({ system }) => {
    asked.push(system);
    await loading;
    return { text: "", complete: false, ms: 1 };
  };
  const first = warmTextModel(run, "chat", "x");
  const again = warmTextModel(run, "chat", "x");
  const other = warmTextModel(run, "email", "x");
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(asked, ["chat"]);
  loaded();
  assert.deepEqual(await Promise.all([first, again, other]), [
    undefined,
    undefined,
    undefined,
  ]);
  assert.deepEqual(asked, ["chat", "email"]);
  await warmTextModel(run, "chat", "x");
  assert.equal(asked.length, 3);
});
