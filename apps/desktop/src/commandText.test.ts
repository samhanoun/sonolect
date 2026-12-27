import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { commandBefore, wroteCommand, writesCommands } from "./commandText";
import { composeDictation, polishDictation } from "./wisprWorkflow";
import { DEFAULT_TEXT_RULES } from "./textRules";

const compose = (text: string, options = {}) =>
  composeDictation(text, { command: true, ...options }).text;

describe("a dictation into a terminal", () => {
  it("is written like a command when it is one sentence", () => {
    assert.equal(compose("Git status."), "git status");
    assert.equal(compose("Docker compose up"), "docker compose up");
    // A question stays one.
    assert.equal(compose("What does it do?"), "what does it do?");
  });

  it("keeps the capitals that are a word's own", () => {
    assert.equal(compose("I think so."), "I think so");
    assert.equal(compose("NASA is there."), "NASA is there");
    const dictionary = [
      { id: "1", spoken: "sonolect", replacement: "Sonolect" },
    ];
    assert.equal(
      compose("Sonolect does not start.", { dictionary }),
      "Sonolect does not start",
    );
  });

  it("keeps German nouns, and writes small what is surely none", () => {
    const language = "de";
    assert.equal(
      compose("Tests laufen nicht.", { language }),
      "Tests laufen nicht",
    );
    assert.equal(compose("Und die Tests.", { language }), "und die Tests");
  });

  it("stays easy to read when it is a message to a coding tool", () => {
    assert.equal(
      compose("Look at the parser. Then fix the test that fails."),
      "Look at the parser. Then fix the test that fails.",
    );
    // The user's own rules hold there.
    assert.equal(
      compose("Look at the parser. Then fix it.", {
        rules: { ...DEFAULT_TEXT_RULES, finalStop: "never" },
      }),
      "Look at the parser. Then fix it",
    );
  });

  it("holds for the text of a model as well", () => {
    assert.equal(polishDictation("Git log.", { command: true }), "git log");
    assert.equal(polishDictation("Git log."), "Git log.");
  });

  it("does not take a snippet for a sentence", () => {
    const snippets = [{ id: "1", trigger: "push", body: "Git push --force." }];
    assert.equal(compose("Push.", { snippets }), "Git push --force.");
  });
});

describe("which apps take commands", () => {
  const settings = { commandsInTerminals: true, commandsInEditors: false };
  it("is for the user to say, for terminals and for editors", () => {
    assert.equal(writesCommands({ kind: "terminal" }, settings), true);
    assert.equal(writesCommands({ kind: "editor" }, settings), false);
    assert.equal(writesCommands({ kind: "app" }, settings), false);
    assert.equal(writesCommands(undefined, settings), false);
    const other = { commandsInTerminals: false, commandsInEditors: true };
    assert.equal(writesCommands({ kind: "terminal" }, other), false);
    assert.equal(writesCommands({ kind: "editor" }, other), true);
  });
});

describe("two dictations in a row into a terminal", () => {
  /** What the terminal gets of these, one after the other. */
  const inARow = (...said: string[]) =>
    said.map((text) => {
      const cursor = commandBefore(7);
      const written = compose(text, { cursor, spaceAfter: true });
      wroteCommand(7, written);
      return written;
    });
  const forget = () => wroteCommand(7, undefined);

  it("do not touch", () => {
    forget();
    assert.equal(
      inARow("Fix the test.", "Then run it.", "Look at it. Is it good?").join(
        "",
      ),
      "fix the test then run it Look at it. Is it good? ",
    );
    // The break at the end stays out of a terminal.
    wroteCommand(7, "fix the test\n");
    assert.deepEqual(inARow("Then run it."), [" then run it"]);
  });

  it("are two when another window or an Enter is between them", () => {
    wroteCommand(7, "fix the test");
    assert.equal(commandBefore(8), undefined);
    assert.equal(commandBefore(undefined), undefined);
    forget();
    assert.equal(commandBefore(7), undefined);
  });

  it("are each written by what they are, not by the one before", () => {
    forget();
    // Between them, Enter was pressed by hand: nobody tells.
    assert.deepEqual(
      inARow(
        "Git status.",
        "Look at the parser. Then fix it.",
        "Git status.",
        "Git log.",
      ),
      [
        "git status",
        " Look at the parser. Then fix it. ",
        "git status",
        " git log",
      ],
    );
  });

  it("have a space between them only where the user wants one after each", () => {
    forget();
    const cursor = undefined;
    const several = "Look at it. Then fix it.";
    assert.equal(compose(several, { cursor, spaceAfter: false }), several);
    assert.equal(compose(several, { cursor, spaceAfter: true }), `${several} `);
  });
});
