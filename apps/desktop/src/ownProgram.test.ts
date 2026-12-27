import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { programName, throughOwnProgram, type OwnAnswer } from "./ownProgram";

const spoken = (text: string) => ({ text, pressEnter: true });

describe("a program of the user's own", () => {
  it("is called what its file is called", () => {
    for (const path of ["C:\\Scripts\\my words.ps1", "/home/ada/my words.ps1"])
      assert.equal(programName({ path }), "my words.ps1");
  });

  it("gets the words, and its answer takes their place", async () => {
    const asked: unknown[] = [];
    const answer = await throughOwnProgram(
      spoken(" see you at noon. "),
      { language: "en", app: "notes.exe" },
      (...question) => {
        asked.push(question);
        return Promise.resolve({ how: "text", what: "See you at 12:00." });
      },
    );
    assert.deepEqual(asked, [
      ["see you at noon.", { language: "en", app: "notes.exe" }],
    ]);
    // Still fitted in at the cursor, and still sent.
    assert.deepEqual(answer, {
      spoken: spoken(" See you at 12:00. "),
      ran: true,
      changed: true,
    });
  });

  it("leaves the cursor at the end of a text it has changed", async () => {
    const text = { ...spoken("Dear , thank you"), cursorAt: 5 };
    const ask = (what: string) => () =>
      Promise.resolve({ how: "text", what } as const);
    assert.deepEqual(await throughOwnProgram(text, {}, ask(text.text)), {
      spoken: text,
      ran: true,
    });
    assert.deepEqual(await throughOwnProgram(text, {}, ask("Hello, thanks")), {
      spoken: spoken("Hello, thanks"),
      ran: true,
      changed: true,
    });
  });

  it("leaves the text alone when there is none, or when it fails", async () => {
    const text = spoken("See you at noon. ");
    const ask = (answer: OwnAnswer | null) => () => Promise.resolve(answer);
    assert.deepEqual(await throughOwnProgram(text, {}, ask(null)), {
      spoken: text,
    });
    for (const problem of [
      { how: "slow" },
      { how: "unusable" },
      { how: "changed" },
      { how: "failed", what: "No such word" },
    ] as const)
      assert.deepEqual(await throughOwnProgram(text, {}, ask(problem)), {
        spoken: text,
        problem,
        ran: true,
      });
    assert.deepEqual(
      await throughOwnProgram(text, {}, () => Promise.reject(new Error("no"))),
      { spoken: text, problem: { how: "notStarted", what: "no" }, ran: true },
    );
  });

  it("is not asked when nothing was said", async () => {
    const never = () => assert.fail("asked");
    assert.deepEqual(await throughOwnProgram(spoken(" "), {}, never), {
      spoken: spoken(" "),
    });
  });
});
