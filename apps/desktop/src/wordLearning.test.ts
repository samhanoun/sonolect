import { strict as assert } from "node:assert";
import { afterEach, beforeEach, describe, it } from "node:test";
import { useDictationSettings } from "./dictationSettings";
import { useDesktopStore } from "./store/appStore";
import {
  forgetLearnedWords,
  learnFromTranscript,
  rememberLearnedWords,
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
    useDictationSettings.setState({ learnWords: "learn" });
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
    // What came from a correction says so, and only that.
    const marks = useDesktopStore
      .getState()
      .dictionaryEntries.map((entry) => entry.learned);
    assert.deepEqual(marks, [undefined, true]);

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
    useDictationSettings.setState({ learnWords: "off" });
    go();
    waiting = undefined;
    await pause();
    assert.deepEqual(words(), ["Ada"]);
    assert.deepEqual(learned(), []);
  });

  it("are asked about first, for who wants that", async () => {
    useDictationSettings.setState({ learnWords: "ask" });
    looks = ["I use sono lect.", "I use Sonolect."];
    paste("I use sono lect.");
    await pause();
    assert.deepEqual(learned(), ["Sonolect"]);
    assert.equal(useLearnedWords.getState().asks, true);
    assert.deepEqual(words(), ["Ada"], "not without an answer");

    rememberLearnedWords();
    assert.deepEqual(words(), ["Ada", "Sonolect"]);
    // It says so, and can be taken back like one that was just learned.
    assert.equal(useLearnedWords.getState().asks, false);
    assert.deepEqual(learned(), ["Sonolect"]);
    rememberLearnedWords();
    assert.deepEqual(words(), ["Ada", "Sonolect"]);
    forgetLearnedWords();
    assert.deepEqual(words(), ["Ada"]);
  });

  it("are gone without an answer when the next dictation starts", async () => {
    useDictationSettings.setState({ learnWords: "ask" });
    looks = ["I use sono lect.", "I use Sonolect."];
    paste("I use sono lect.");
    await pause();
    useDesktopStore.setState({ recordingState: "requesting-permission" });
    assert.deepEqual(learned(), []);
    rememberLearnedWords();
    assert.deepEqual(words(), ["Ada"]);
  });

  it("are left alone when the user does not want it", async () => {
    useDictationSettings.setState({ learnWords: "off" });
    looks = ["I use sono lect.", "I use Sonolect."];
    paste("I use sono lect.");
    await pause();
    assert.deepEqual(words(), ["Ada"]);
  });
});

describe("words learned from a transcript that was corrected", () => {
  const long = Array.from({ length: 80 }, (_, at) => ({
    startMs: at * 5000,
    text: `And then we went on with part number ${at} of the plan.`,
  }));
  const corrected = (...changes: [at: number, text: string][]) => {
    const segments = long.map((part, at) => ({
      ...part,
      text: changes.find(([place]) => place === at)?.[1] ?? part.text,
    }));
    return { segments, transcript: segments.map((one) => one.text).join(" ") };
  };
  beforeEach(() => {
    useDictationSettings.setState({ learnWords: "learn" });
    useDesktopStore.setState({
      dictionaryEntries: [{ id: "a", spoken: "Ada", replacement: "Ada" }],
    });
  });

  it("come from its parts, far from each other", () => {
    const before = corrected(
      [2, "We write it with sono lect today."],
      [70, "I asked kuber netties about it."],
    );
    const after = corrected(
      [2, "We write it with Sonolect today."],
      [70, "I asked Kubernetes about it."],
    );
    const learned = learnFromTranscript(before, after);
    assert.deepEqual(learned?.words, ["Sonolect", "Kubernetes"]);
    assert.deepEqual(words(), ["Ada", "Sonolect", "Kubernetes"]);
    // Nothing new the second time.
    assert.equal(learnFromTranscript(before, after), undefined);
    learned?.undo?.();
    assert.deepEqual(words(), ["Ada"]);
  });

  it("come from a text without parts too", () => {
    assert.deepEqual(
      learnFromTranscript(
        { transcript: "I use sono lect." },
        { transcript: "I use Sonolect.", segments: [] },
      )?.words,
      ["Sonolect"],
    );
  });

  it("come from the right place in a text without times", () => {
    const parts = (...texts: string[]) => ({
      segments: texts.map((text) => ({ startMs: 0, text })),
      transcript: texts.join(" "),
    });
    assert.deepEqual(
      learnFromTranscript(
        parts("I use sono lect.", "Grace asked Linus."),
        parts("I use Sonolect.", "Grace asked Linus."),
      )?.words,
      ["Sonolect"],
    );
  });

  it("are asked about first, for who wants that", () => {
    useDictationSettings.setState({ learnWords: "ask" });
    const found = learnFromTranscript(
      { transcript: "I use sono lect." },
      { transcript: "I use Sonolect." },
    );
    assert.deepEqual(found?.words, ["Sonolect"]);
    assert.equal(found?.undo, undefined);
    assert.deepEqual(words(), ["Ada"]);
    const learned = found?.remember?.();
    assert.deepEqual(words(), ["Ada", "Sonolect"]);
    learned?.undo?.();
    assert.deepEqual(words(), ["Ada"]);
  });

  it("are left alone when that is switched off, or nothing was corrected", () => {
    const before = corrected([2, "We write it with sono lect today."]);
    const after = corrected([2, "We write it with Sonolect today."]);
    useDictationSettings.setState({ learnWords: "off" });
    assert.equal(learnFromTranscript(before, after), undefined);
    useDictationSettings.setState({ learnWords: "learn" });
    assert.equal(learnFromTranscript(before, before), undefined);
    assert.deepEqual(words(), ["Ada"]);
  });
});
