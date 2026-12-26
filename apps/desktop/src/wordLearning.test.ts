import { strict as assert } from "node:assert";
import { afterEach, beforeEach, describe, it } from "node:test";
import { useDictationSettings } from "./dictationSettings";
import { useDesktopStore } from "./store/appStore";
import {
  forgetLearnedWords,
  startWordLearning,
  useLearnedWords,
} from "./wordLearning";

const pause = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));
const words = () =>
  useDesktopStore
    .getState()
    .dictionaryEntries.map((entry) => entry.replacement);
const learned = () =>
  useLearnedWords.getState().words.map(({ replacement }) => replacement);

describe("words learned from corrections", () => {
  let end = () => {};
  /** What the field holds at each look. */
  let looks: string[] = [];
  /** Holds up the next look. */
  let waiting: Promise<void> | undefined;

  beforeEach(() => {
    useDictationSettings.setState({ learnWords: true });
    useDesktopStore.setState({
      recordingState: "idle",
      dictationOutcome: undefined,
      dictionaryEntries: [{ id: "a", spoken: "Ada", replacement: "Ada" }],
    });
    end = startWordLearning({
      read: async () => ({
        text: (looks.length > 1 ? looks.shift() : looks[0]) ?? "",
        window: 7,
        field: "a",
      }),
      wait: async () => {
        await waiting;
      },
    });
  });
  afterEach(() => {
    end();
    useLearnedWords.setState({ words: [] });
  });

  const paste = (text: string) =>
    useDesktopStore.setState({
      recordingState: "completed",
      dictationOutcome: { kind: "inserted", text },
    });

  it("go in the dictionary, and out again when they are not wanted", async () => {
    looks = ["I use sono lect.", "I use Sonolect."];
    paste("I use sono lect.");
    await pause();
    assert.deepEqual(words(), ["Ada", "Sonolect"]);
    assert.deepEqual(learned(), ["Sonolect"]);

    forgetLearnedWords();
    assert.deepEqual(words(), ["Ada"]);
    assert.deepEqual(learned(), []);
  });

  it("are not offered again when the next dictation starts", async () => {
    looks = ["I use sono lect.", "I use Sonolect."];
    paste("I use sono lect.");
    await pause();
    useDesktopStore.setState({ recordingState: "requesting-permission" });
    assert.deepEqual(learned(), []);
    assert.deepEqual(words(), ["Ada", "Sonolect"], "but stay learned");
  });

  it("are not learned once it is switched off", async () => {
    looks = ["I use sono lect.", "I use Sonolect."];
    let go = () => {};
    paste("I use sono lect.");
    // The field was read once, and the correction is there.
    await Promise.resolve();
    waiting = new Promise((resolve) => (go = resolve));
    await pause();
    useDictationSettings.setState({ learnWords: false });
    go();
    waiting = undefined;
    await pause();
    assert.deepEqual(words(), ["Ada"]);
    assert.deepEqual(learned(), []);
  });

  it("are left alone when the user does not want it", async () => {
    useDictationSettings.setState({ learnWords: false });
    looks = ["I use sono lect.", "I use Sonolect."];
    paste("I use sono lect.");
    await pause();
    assert.deepEqual(words(), ["Ada"]);
  });
});
