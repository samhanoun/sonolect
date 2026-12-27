import { isSecret } from "./secretField";
import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  cursorAt,
  followCorrections,
  type AppText,
  type FieldText,
} from "./appText";
import type { LearnedWord } from "./learnWords";

const text = (window: number, before: string, password = false): AppText => ({
  window,
  before,
  after: "",
  selected: "",
  oneLine: false,
  password,
});

describe("the text around the cursor", () => {
  const place = (
    window: number | undefined,
    start: AppText | undefined,
    stop?: AppText,
  ) => ({
    target: Promise.resolve(
      window === undefined ? undefined : { id: 1, window },
    ),
    atStart: Promise.resolve(start),
    atStop: Promise.resolve(stop),
  });

  it("is what stands there at the end, in the same window", async () => {
    const [start, stop] = [text(7, "Hello"), text(7, "Hello, I")];
    assert.equal(await cursorAt(place(7, start, stop), "start"), stop);
    // The app answered too late at the start.
    assert.equal(await cursorAt(place(7, undefined, stop), "start"), stop);
  });

  it("is that of the window the text goes to", async () => {
    const [start, stop] = [text(7, "Hello"), text(8, "Bye")];
    assert.equal(await cursorAt(place(7, start, stop), "start"), start);
    assert.equal(await cursorAt(place(7, start, stop), "current"), stop);
    assert.equal(
      await cursorAt(place(9, start, stop), "start"),
      undefined,
      "another window altogether",
    );
    assert.equal(
      await cursorAt(place(undefined, start, stop), "start"),
      undefined,
    );
  });

  it("is a password field only where the app says so", async () => {
    const named = { ...text(7, "", true), secret: true };
    const guessed = text(7, "", true);
    assert.equal(await isSecret(place(7, named, guessed), "start"), true);
    assert.equal(await isSecret(place(7, guessed, named), "start"), true);
    assert.equal(await isSecret(place(7, guessed, guessed), "start"), false);
    assert.equal(await isSecret(undefined, "start"), false);
    // The user went on into another window, and the text does not.
    const elsewhere = { ...named, window: 8 };
    assert.equal(await isSecret(place(7, guessed, elsewhere), "start"), false);
    assert.equal(await isSecret(place(7, guessed, elsewhere), "current"), true);
  });

  it("is not known in a password field", async () => {
    const secret = text(7, "", true);
    assert.equal(await cursorAt(place(7, secret, secret), "start"), undefined);
  });
});

describe("following a correction", () => {
  /** What the field holds at each look, the last one for good. */
  async function follow(
    pasted: string,
    looks: (FieldText | string | undefined)[],
    stopAfter = Infinity,
  ) {
    const told: string[][] = [];
    let read = 0;
    let stop = () => {};
    await new Promise<void>((resolve) => {
      let waits = 0;
      stop = followCorrections(
        pasted,
        [],
        (words: LearnedWord[]) =>
          told.push(words.map(({ replacement }) => replacement)),
        {
          read: async () => {
            const look = looks[Math.min(read, looks.length - 1)];
            read += 1;
            return typeof look === "string"
              ? { text: look, window: 7, field: "a" }
              : look;
          },
          wait: async () => {
            waits += 1;
            if (waits > stopAfter) stop();
            // Long after it has given up by itself.
            if (waits === 1) setTimeout(resolve, 30);
          },
        },
      );
    });
    return { told, read };
  }

  const before = "Hi. I use sono lect daily.";
  const after = "Hi. I use Sonolect daily.";

  it("tells the word once the user has stopped typing", async () => {
    const { told } = await follow("I use sono lect daily.", [
      before,
      "Hi. I use Sono daily.",
      after,
    ]);
    assert.deepEqual(told, [["Sonolect"]]);
  });

  it("tells it when the next dictation starts before that", async () => {
    const { told } = await follow("I use sono lect daily.", [before, after], 2);
    assert.deepEqual(told, [["Sonolect"]]);
  });

  it("tells it when the text was sent right after", async () => {
    const { told } = await follow("I use sono lect daily.", [
      before,
      after,
      "",
    ]);
    assert.deepEqual(told, [["Sonolect"]]);
  });

  it("takes a word back that the user went on changing", async () => {
    const { told } = await follow("I use sono lect daily.", [
      before,
      after,
      after,
      after,
      before,
    ]);
    assert.deepEqual(told, [["Sonolect"], []]);
  });

  it("looks no further when the text went elsewhere", async () => {
    for (const first of [undefined, "Something else."]) {
      const { told, read } = await follow("I use sono lect daily.", [
        first,
        after,
      ]);
      assert.deepEqual(told, []);
      assert.equal(read, 1);
    }
  });

  it("does not take another window or field for the same one", async () => {
    for (const other of [
      { text: after, window: 8, field: "a" },
      { text: after, window: 7, field: "b" },
    ]) {
      const { told } = await follow("I use sono lect daily.", [before, other]);
      assert.deepEqual(told, []);
    }
  });

  it("learns from the dictation only, not from the text around it", async () => {
    const { told } = await follow("It works.", [
      "I use sono lect. It works.",
      "I use Sonolect. It works.",
    ]);
    assert.deepEqual(told, []);
    // The same words stand before it, and only those were corrected.
    const twice = await follow("I use sono lect daily.", [
      "I use sono lect. I use sono lect daily.",
      "I use Sonolect. I use sono lect daily.",
    ]);
    assert.deepEqual(twice.told, []);
    const second = await follow("I use sono lect daily.", [
      "I use sono lect. I use sono lect daily.",
      "I use sono lect. I use Sonolect daily.",
    ]);
    assert.deepEqual(second.told, [["Sonolect"]]);
  });
});
