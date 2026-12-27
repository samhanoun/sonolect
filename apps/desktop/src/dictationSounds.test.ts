import { strict as assert } from "node:assert";
import { after, beforeEach, describe, it } from "node:test";
import type { DictationOutcome } from "./dictationBubble";
import { useDictationSettings } from "./dictationSettings";
import {
  SOUNDS,
  dictationEnd,
  loudness,
  playSound,
  soundBetween,
  startDictationSounds,
  type DictationMoment,
} from "./dictationSounds";
import { useDesktopStore, type RecordingState } from "./store/appStore";

const moment = (
  recordingState: RecordingState,
  dictationOutcome?: DictationOutcome,
  dictationSource: DictationMoment["dictationSource"] = "hotkey",
): DictationMoment => ({ recordingState, dictationOutcome, dictationSource });

const inserted: DictationOutcome = { kind: "inserted", text: "Hello" };

/** Notes what is asked of it and makes no sound. */
function silentOutput({ resumes = true } = {}) {
  const tones: Array<{ hz: number; from: number; to: number; peak: number }> =
    [];
  let suspended = 0;
  const context = {
    state: "suspended",
    currentTime: 10,
    destination: {},
    resume: async () => {
      if (!resumes) throw new Error("no output");
      context.state = "running";
    },
    suspend: async () => {
      suspended += 1;
      context.state = "suspended";
    },
    createOscillator() {
      const tone = { hz: 0, from: 0, to: 0, peak: 0 };
      tones.push(tone);
      return {
        frequency: {
          set value(hz: number) {
            tone.hz = hz;
          },
        },
        connect: (next: unknown) => next,
        start: (at: number) => void (tone.from = at),
        stop: (at: number) => void (tone.to = at),
      };
    },
    createGain() {
      const tone = tones.at(-1);
      assert.ok(tone);
      return {
        gain: {
          setValueAtTime: () => undefined,
          linearRampToValueAtTime: (peak: number) => void (tone.peak = peak),
          exponentialRampToValueAtTime: () => undefined,
        },
        connect: (next: unknown) => next,
      };
    },
  };
  return {
    open: () => context as unknown as AudioContext,
    tones,
    close: () => void (context.state = "closed"),
    suspended: () => suspended,
  };
}

describe("dictation sounds: which one", () => {
  it("says when to speak, when it stopped and how it ended", () => {
    const steps: Array<[DictationMoment, string | undefined]> = [
      [moment("requesting-permission"), undefined],
      [moment("recording"), "start"],
      [moment("recording"), undefined],
      [moment("uploading"), "stop"],
      [moment("completed"), undefined],
      [moment("completed", inserted), "done"],
      [moment("completed", inserted), undefined],
      [moment("idle", inserted), undefined],
    ];
    let before = moment("idle");
    for (const [now, sound] of steps) {
      assert.equal(soundBetween(before, now), sound, now.recordingState);
      before = now;
    }
  });

  it("tells a cancelled dictation from a finished one", () => {
    const idle = moment("idle");
    assert.equal(soundBetween(moment("recording"), idle), "cancelled");
    assert.equal(soundBetween(moment("uploading"), idle), "cancelled");
    // Before the microphone listened nothing was heard that could end.
    assert.equal(
      soundBetween(moment("requesting-permission"), idle),
      undefined,
    );
    assert.equal(soundBetween(moment("completed", inserted), idle), undefined);
    assert.equal(soundBetween(moment("error"), idle), undefined);
    const tune = (name: "stop" | "cancelled" | "done" | "problem") =>
      SOUNDS[name].map(({ hz }) => hz).join();
    assert.equal(
      new Set(
        (["stop", "cancelled", "done", "problem"] as const).map((name) =>
          tune(name),
        ),
      ).size,
      4,
    );
  });

  it("says that a tap lets it go on without the key", () => {
    const held = { ...moment("recording"), startedByHold: true };
    const free = { ...held, goesOnWithoutKey: true };
    assert.equal(soundBetween(held, free), "locked");
    assert.equal(soundBetween(free, { ...free }), undefined);
    // The key was let go before the microphone was open.
    const opening = {
      ...free,
      recordingState: "requesting-permission",
    } as const;
    assert.equal(soundBetween(opening, free), "startLocked");
    assert.ok(SOUNDS.startLocked.length > SOUNDS.start.length);
    // Left from the last time, for one that another shortcut started.
    const toggled = { ...free, startedByHold: false };
    assert.equal(
      soundBetween({ ...toggled, recordingState: "idle" }, toggled),
      "start",
    );
    // Somebody speaks already.
    assert.ok(
      SOUNDS.locked.every(({ soft, lasts }) => soft! < 1 && lasts < 0.2),
    );
  });

  it("tells a problem from a text that was only to be copied", () => {
    const copied = { kind: "copied", text: "Hello", reason: "copied" } as const;
    assert.equal(dictationEnd(moment("completed", copied)), "done");
    assert.equal(
      dictationEnd(moment("completed", { ...copied, note: "No text field." })),
      "problem",
    );
    assert.equal(
      dictationEnd(moment("completed", { kind: "empty" })),
      "problem",
    );
    assert.equal(
      soundBetween(moment("requesting-permission"), moment("error")),
      "problem",
    );
    // A failure while recording: one sound, not two.
    assert.equal(soundBetween(moment("recording"), moment("error")), "problem");
  });

  it("stays silent for a recording made in the Studio", () => {
    const app = (state: RecordingState) => moment(state, undefined, "app");
    assert.equal(soundBetween(app("idle"), app("recording")), undefined);
    assert.equal(soundBetween(app("recording"), app("uploading")), undefined);
    assert.equal(soundBetween(app("recording"), app("error")), undefined);
  });

  it("follows the store and the switch", () => {
    const played: string[] = [];
    const original = useDesktopStore.getState();
    const stop = startDictationSounds(async (name, volume) => {
      played.push(`${name} ${volume}`);
    });
    useDictationSettings.setState({ sounds: true, soundVolume: 30 });
    useDesktopStore.setState(moment("recording"));
    useDictationSettings.setState({ sounds: false });
    useDesktopStore.setState(moment("uploading"));
    stop();
    useDictationSettings.setState({ sounds: true });
    useDesktopStore.setState(moment("completed", inserted));
    assert.deepEqual(played, ["start 30"]);
    useDesktopStore.setState({
      recordingState: original.recordingState,
      dictationSource: original.dictationSource,
      dictationOutcome: original.dictationOutcome,
    });
  });
});

describe("dictation sounds: playing", () => {
  let output = silentOutput();
  beforeEach(async () => {
    output.close();
    output = silentOutput();
  });
  after(async () => {
    // The last output is let go, so that the test process can end.
    await new Promise((resolve) => setTimeout(resolve, 1600));
    assert.ok(output.suspended() <= 1);
  });

  it("is short and soft, and follows the volume", async () => {
    await playSound("start", 50, output.open);
    assert.deepEqual(
      output.tones.map(({ hz }) => hz),
      SOUNDS.start.map(({ hz }) => hz),
    );
    for (const { from, to, peak } of output.tones) {
      assert.ok(from >= 10 && to > from && to < 10.6);
      assert.equal(peak, loudness(50));
    }
    assert.ok(loudness(100) <= 0.5);
    assert.ok(loudness(50) > loudness(20));
    assert.equal(loudness(Number.NaN), 0);
    assert.equal(loudness(400), loudness(100));
  });

  it("plays nothing at volume 0", async () => {
    await playSound("done", 0, output.open);
    assert.equal(output.tones.length, 0);
  });

  it("survives a computer without an output, and tries anew", async () => {
    await playSound("start", 50, () => {
      throw new Error("no output");
    });
    const broken = silentOutput({ resumes: false });
    await playSound("start", 50, broken.open);
    assert.equal(broken.tones.length, 0);
    await playSound("start", 50, output.open);
    assert.equal(output.tones.length, 2);
  });
});
