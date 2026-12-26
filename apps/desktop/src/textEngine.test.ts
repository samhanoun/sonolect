import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isOnlineSource,
  plainAnswer,
  readsHere,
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
  // Counted by qwen3:8b, which takes each digit by itself.
  for (const [text, counted] of [
    ["12.05.2026 09:30\n", 17],
    ["1.204,50 € 17,99 € 3,20 €\n", 23],
    ["123e4567-e89b-12d3-a456-426614174000 ", 35],
    ["4711;Ada Lovelace;12;99,50;2026-12-01\n", 30],
    ["The meeting room on the third floor is closed until Friday. ", 12],
  ] as const) {
    const guess = tokensOf(text.repeat(12));
    assert.ok(guess >= counted * 12 * 0.8, `${text}: ${guess}`);
    assert.ok(guess <= counted * 12 * 1.8, `${text}: ${guess}`);
  }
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

test("it is known which models read on this computer", async () => {
  let status: unknown;
  Object.assign(globalThis, {
    window: {
      __TAURI_INTERNALS__: {
        async invoke() {
          if (status instanceof Error) throw status.message;
          return status;
        },
      },
    },
  });
  const choice = {
    source: "ollama",
    address: "",
    model: "small",
    keepMinutes: 5,
  } as const;
  const engine = (address: string, online = false) => ({
    address,
    models: [{ id: "small", online }],
  });
  status = engine("http://127.0.0.1:11434");
  assert.equal(await readsHere(choice), true);
  assert.equal(await readsHere({ ...choice, source: "openrouter" }), false);
  // Ollama lists models that run on its own servers.
  status = engine("http://127.0.0.1:11434", true);
  assert.equal(await readsHere(choice), false);
  // Another computer in the network.
  status = engine("http://192.168.1.20:11434");
  assert.equal(await readsHere(choice), false);
  // It is not running, or the model is gone.
  status = { address: "http://127.0.0.1:11434", models: [] };
  assert.equal(await readsHere(choice), undefined);
  status = new Error("Blocked.");
  assert.equal(await readsHere(choice), undefined);
  const server = { ...choice, source: "server" } as const;
  assert.equal(
    await readsHere({ ...server, address: "http://192.168.1.20:1234" }),
    false,
  );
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
