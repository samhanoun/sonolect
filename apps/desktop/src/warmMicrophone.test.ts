import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import type { PcmSource } from "./liveCaptureNative";
import {
  createMicrophoneKeeper,
  followMicrophones,
  type Ear,
  type MicrophoneWish,
} from "./warmMicrophone";

type Feed = (block: Float32Array, rate: number, channels?: number) => void;

const wish: MicrophoneWish = {
  order: [{ deviceId: "", label: "" }],
  quality: "speech",
  quietVoice: false,
};
/** 64 ms, as the audio thread gives them; every sample is `value`. */
const block = (value: number) => new Float32Array(1024).fill(value);

/** Microphones that hear what the test says, and a clock it moves. */
function room({
  label = "Desk",
  opens = 200,
  reads = true,
  /** How many times no microphone opens at first. */
  fails = 0,
} = {}) {
  const microphones: { feed: Feed; stopped: boolean; closed: boolean }[] = [];
  const jobs: { at: number; job: () => void }[] = [];
  let clock = 0;
  let discarded = 0;
  const connected = { names: "Headset, Desk" };
  const keeper = createMicrophoneKeeper({
    open: async () => {
      if (fails > 0) {
        fails -= 1;
        throw new Error("busy");
      }
      const microphone = { feed: () => {}, stopped: false, closed: false };
      microphones.push(microphone);
      clock += opens;
      const track = {
        enabled: true,
        readyState: "live",
        stop: () => void (microphone.stopped = true),
      };
      return {
        stream: {
          getTracks: () => [track],
          getAudioTracks: () => [track],
        } as unknown as MediaStream,
        fellBack: false,
        label,
      };
    },
    prepare: async () => ({
      context: {} as AudioContext,
      worklets: true,
      discard: async () => void (discarded += 1),
    }),
    read: async (_stream, onBlock) => {
      if (!reads) throw new Error("no audio");
      const microphone = microphones.at(-1)!;
      microphone.feed = onBlock;
      const source: PcmSource = {
        sampleRate: 16000,
        kind: "worklet",
        close: async () => void (microphone.closed = true),
      };
      return source;
    },
    devices: async () => connected.names,
    now: () => clock,
    later: (job, ms) => {
      const entry = { at: clock + ms, job };
      jobs.push(entry);
      return () => void jobs.splice(jobs.indexOf(entry) >>> 0, 1);
    },
  });
  return {
    keeper,
    microphones,
    connected,
    get discarded() {
      return discarded;
    },
    /** Time goes by, with a block every 64 ms from the last microphone. */
    hear(ms: number, value = 0.1) {
      for (let gone = 0; gone < ms; gone += 64) {
        clock += 64;
        microphones.at(-1)?.feed(block(value), 16000, 1);
        // Each job once, those that were put off not at all.
        for (const due of jobs.filter(({ at }) => at <= clock))
          if (jobs.includes(due)) {
            jobs.splice(jobs.indexOf(due), 1);
            due.job();
          }
      }
    },
    wait: (ms: number) => void (clock += ms),
  };
}

/** Reads an ear; `heard` holds the value of every block. */
async function listen(ear: Ear) {
  const heard: number[] = [];
  const source = await ear.read(ear.stream, (samples) => {
    heard.push(Math.round(samples[0]! * 10) / 10);
  });
  return { heard, source };
}

describe("the ready microphone", () => {
  it("gives everything from the moment it opened, however late it is read", async () => {
    const { keeper, hear } = room();
    const ear = await keeper.take(wish);
    hear(3000, 0.3);
    const { heard, source } = await listen(ear);
    assert.equal(heard.length, 47, "three seconds in blocks of 64 ms");
    hear(64, 0.4);
    assert.equal(heard.at(-1), 0.4);
    await source.close();
  });

  it("starts the next dictation at once, with the moment before the key", async () => {
    const { keeper, microphones, hear } = room();
    keeper.keepFor(30);
    const first = await listen(await keeper.take(wish));
    hear(1000, 0.1);
    await first.source.close();
    // Said between the dictations: none of this is kept.
    hear(5000, 0.2);
    hear(192, 0.3);
    const again = await keeper.take(wish);
    assert.equal(again.ready, true);
    assert.equal(microphones.length, 1, "it was not opened a second time");
    const { heard } = await listen(again);
    assert.deepEqual(heard, [0.3, 0.3, 0.3], "the last quarter of a second");
    hear(64, 0.4);
    assert.equal(first.heard.includes(0.4), false, "only for the new one");
  });

  it("lets go after its time, at once without one, and never holds a Bluetooth headset", async () => {
    for (const [label, seconds, stays] of [
      ["Desk", 30, true],
      ["Desk", 0, false],
      ["Headset (Bluetooth Hands-Free)", 30, false],
    ] as const) {
      const { keeper, microphones, hear } = room({ label });
      keeper.keepFor(seconds);
      const { source } = await listen(await keeper.take(wish));
      hear(200);
      await source.close();
      assert.equal(microphones[0]!.stopped, !stays, `${label} ${seconds}`);
      hear(31_000);
      assert.equal(microphones[0]!.stopped, true);
      assert.equal(microphones[0]!.closed, true);
    }
  });

  it("opens again after a sleep, another choice or another device", async () => {
    for (const change of ["sleep", "wish", "plug", "plug while used"]) {
      const { keeper, microphones, hear, wait } = room();
      keeper.keepFor(30);
      const listeners: (() => void)[] = [];
      followMicrophones(keeper, {
        addEventListener: (_name: string, listener: () => void) =>
          void listeners.push(listener),
        removeEventListener: () => {},
      } as unknown as MediaDevices);
      const { source } = await listen(await keeper.take(wish));
      hear(200);
      if (change === "plug while used") listeners.forEach((tell) => tell());
      await source.close();
      if (change === "sleep") wait(10_000);
      if (change === "plug") listeners.forEach((tell) => tell());
      const next = await keeper.take(
        change === "wish" ? { ...wish, quietVoice: true } : wish,
      );
      assert.equal(next.ready, false, change);
      assert.equal(microphones[0]!.stopped, true, change);
      assert.equal(microphones[1]!.stopped, false, change);
    }
  });

  it("takes nothing in while it is paused", async () => {
    const { keeper, hear } = room();
    const ear = await keeper.take(wish);
    hear(64, 0.1);
    ear.pause();
    hear(640, 0.2);
    ear.resume();
    hear(64, 0.3);
    const { heard } = await listen(ear);
    assert.deepEqual(heard, [0.1, 0.3]);
  });

  it("keeps a minute at most of what nobody reads yet", async () => {
    const { keeper, hear } = room();
    const ear = await keeper.take(wish);
    hear(5000, 0.1);
    hear(60_000, 0.2);
    const { heard } = await listen(ear);
    assert.equal(heard.includes(0.1), false);
    assert.ok(heard.length > 900 && heard.length <= 938, `${heard.length}`);
  });

  it("leaves a silent stream to whoever records in another way, until it is released", async () => {
    const { keeper, microphones } = room();
    keeper.keepFor(30);
    const ear = await keeper.take(wish);
    const { source } = await listen(ear);
    await source.close();
    assert.equal(microphones[0]!.closed, true);
    assert.equal(microphones[0]!.stopped, false);
    ear.release();
    ear.release();
    assert.equal(microphones[0]!.stopped, true);
    // Without audio in the webview, the stream is still there too.
    const mute = room({ reads: false });
    const other = await mute.keeper.take(wish);
    await assert.rejects(listen(other), /error\.micUnavailable/);
    assert.equal(mute.microphones[0]!.stopped, false);
  });

  it("throws the context away when no microphone opens", async () => {
    let discarded = 0;
    const keeper = createMicrophoneKeeper({
      open: async () => {
        throw new Error("denied");
      },
      prepare: async () => ({
        context: {} as AudioContext,
        worklets: true,
        discard: async () => void (discarded += 1),
      }),
      read: async () => assert.fail("nothing to read"),
      devices: async () => "",
      now: () => 0,
      later: () => () => {},
    });
    await assert.rejects(keeper.take(wish), /denied/);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(discarded, 1);
  });
});

describe("somebody who listens while nothing is recorded", () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  /** Who listens, what they heard, and what they were told. */
  function listener(wishes: () => MicrophoneWish = () => wish) {
    const heard: number[] = [];
    const states: string[] = [];
    return {
      heard,
      states,
      standby: {
        wish: wishes,
        hear: (samples: Float32Array) =>
          void heard.push(Math.round(samples[0]! * 10) / 10),
        state: (state: string) => void states.push(state),
      },
    };
  }

  it("hears all the time, but not what a dictation records", async () => {
    const { keeper, microphones, hear } = room();
    const { heard, states, standby } = listener();
    keeper.standBy(standby);
    await settle();
    assert.deepEqual(states, [], "not before there is a sound");
    // Far longer than a microphone stays ready otherwise.
    hear(120_000, 0.1);
    assert.equal(heard.length, 1875);
    assert.deepEqual([...new Set(states)], ["listening"]);
    const ear = await keeper.take(wish);
    assert.equal(ear.ready, true, "the same microphone, at once");
    const dictation = await listen(ear);
    hear(640, 0.5);
    assert.equal(heard.includes(0.5), false);
    await dictation.source.close();
    await settle();
    hear(640, 0.2);
    assert.equal(heard.filter((value) => value === 0.2).length, 10);
    assert.equal(microphones.length, 1);

    keeper.standBy(undefined);
    assert.equal(microphones[0]!.stopped, true);
    hear(640, 0.3);
    assert.equal(heard.includes(0.3), false);
  });

  it("hands over what was said already, and goes on when nobody takes it", async () => {
    const { keeper, hear } = room();
    const { heard, standby } = listener();
    keeper.standBy(standby);
    await settle();
    hear(1000, 0.1);
    keeper.startFrom([
      [block(0.7), 16000, 1],
      [block(0.8), 16000, 1],
    ]);
    hear(128, 0.9);
    const ear = await keeper.take(wish, true);
    const dictation = await listen(ear);
    assert.deepEqual(dictation.heard, [0.7, 0.8, 0.9, 0.9]);
    await dictation.source.close();
    await settle();

    keeper.startFrom([[block(0.7), 16000, 1]]);
    hear(1000, 0.4);
    assert.equal(heard.includes(0.4), false, "it is kept for the dictation");
    hear(5000, 0.4);
    await settle();
    hear(128, 0.6);
    assert.equal(heard.at(-1), 0.6);
    const next = await listen(await keeper.take(wish));
    assert.equal(next.heard.includes(0.7), false);
    assert.ok(next.heard.length <= 4, "the moment before the key only");
  });

  it("finds the microphone again after a sleep, a change or a failure", async () => {
    const { keeper, microphones, hear, wait } = room({ fails: 1 });
    let quietVoice = false;
    const { heard, states, standby } = listener(() => ({
      ...wish,
      quietVoice,
    }));
    keeper.standBy(standby);
    await settle();
    assert.deepEqual(states, ["noMicrophone"]);
    hear(10_100);
    await settle();
    hear(64);
    assert.equal(states.at(-1), "listening");
    assert.equal(microphones.length, 1);

    wait(60_000);
    // The timers of a computer that slept come at once.
    for (const change of ["sleep", "wish", "plug"]) {
      const before: number = microphones.length;
      if (change === "wish") quietVoice = true;
      if (change === "plug") {
        keeper.drop();
        assert.equal(microphones.at(-1)!.stopped, true);
      }
      if (change === "sleep") microphones[0]!.feed = () => {};
      hear(5100);
      await settle();
      assert.equal(microphones.length, before + 1, change);
      assert.equal(microphones[before - 1]!.stopped, true, change);
      heard.length = 0;
      hear(640, 0.2);
      assert.equal(heard.length, 10, change);
    }
  });

  it("says when a microphone gives nothing, and tries less and less often", async () => {
    const { keeper, microphones, hear } = room();
    const { states, standby } = listener();
    keeper.standBy(standby);
    for (let second = 0; second < 300; second += 1) {
      await settle();
      const now = microphones.at(-1);
      if (now) now.feed = () => {};
      hear(1000);
    }
    assert.deepEqual([...new Set(states)], ["noMicrophone"]);
    assert.ok(microphones.length < 12, `${microphones.length}`);
    await settle();
    hear(64);
    assert.equal(states.at(-1), "noMicrophone");
    // Another one is plugged in, and works.
    keeper.drop();
    hear(1100);
    await settle();
    hear(128);
    assert.equal(states.at(-1), "listening");
  });

  it("does not hold a Bluetooth headset, and says so", async () => {
    const { keeper, microphones } = room({
      label: "Headset (Bluetooth Hands-Free)",
    });
    const { states, standby } = listener();
    keeper.standBy(standby);
    await settle();
    assert.deepEqual(states, ["bluetooth"]);
    assert.equal(microphones[0]!.stopped, true);
  });

  it("opens a Bluetooth headset once, until there is something else", async () => {
    const { keeper, microphones, connected, hear } = room({
      label: "Headset (Bluetooth Hands-Free)",
    });
    const { states, standby } = listener();
    keeper.standBy(standby);
    for (let second = 0; second < 300; second += 1) {
      await settle();
      hear(1000);
    }
    assert.equal(microphones.length, 1, "music is not disturbed again");
    assert.deepEqual([...new Set(states)], ["bluetooth"]);
    // The system records with another one now, without a word about it.
    await settle();
    connected.names = "Desk, Headset";
    hear(61_000);
    await settle();
    assert.equal(microphones.length, 2);
    keeper.drop();
    hear(1100);
    await settle();
    assert.equal(microphones.length, 3, "something was plugged in");
  });

  it("gives what the words began only to what the words begin", async () => {
    const { keeper, hear } = room();
    const { heard, standby } = listener();
    keeper.standBy(standby);
    await settle();
    hear(1000, 0.1);
    keeper.startFrom(Array.from({ length: 20 }, () => [block(0.7), 16000, 1]));
    hear(192, 0.3);
    // Nothing came of the words, and a key is pressed.
    const dictation = await listen(await keeper.take(wish));
    assert.deepEqual(dictation.heard, [0.3, 0.3, 0.3]);
    await dictation.source.close();
    await settle();
    hear(64, 0.6);
    assert.equal(heard.at(-1), 0.6, "the words are listened for again");
  });

  it("lets go at once when nobody listens any more, unless a dictation has just ended", async () => {
    const { keeper, microphones, hear } = room();
    const { standby } = listener();
    keeper.keepFor(30);
    keeper.standBy(standby);
    await settle();
    hear(1000);
    keeper.standBy(undefined);
    assert.equal(microphones[0]!.stopped, true);

    keeper.standBy(standby);
    await settle();
    hear(1000);
    const dictation = await listen(await keeper.take(wish));
    hear(1000);
    await dictation.source.close();
    await settle();
    hear(20_000);
    keeper.standBy(undefined);
    assert.equal(microphones[1]!.stopped, false);
    hear(9_000);
    assert.equal(microphones[1]!.stopped, false);
    hear(2_000);
    assert.equal(microphones[1]!.stopped, true, "30 seconds after the end");

    // The user wants none kept ready meanwhile.
    keeper.standBy(standby);
    await settle();
    hear(1000);
    const last = await listen(await keeper.take(wish));
    hear(1000);
    await last.source.close();
    keeper.keepFor(0);
    keeper.standBy(undefined);
    assert.equal(microphones[2]!.stopped, true);
  });

  it("opens one microphone when a dictation starts at the same moment", async () => {
    const { keeper, microphones, hear } = room();
    const { standby } = listener();
    keeper.standBy(standby);
    const ear = await keeper.take(wish);
    assert.equal(microphones.length, 1);
    hear(64, 0.3);
    const dictation = await listen(ear);
    assert.equal(dictation.heard.at(-1), 0.3);
    // It is switched off meanwhile: the dictation goes on.
    keeper.standBy(undefined);
    assert.equal(microphones[0]!.stopped, false);
    await dictation.source.close();
    assert.equal(microphones[0]!.stopped, true);
  });

  it("listens again after a recording that ended its microphone itself", async () => {
    const { keeper, microphones, hear } = room({ reads: false });
    const { standby } = listener();
    const ear = await keeper.take(wish);
    keeper.standBy(standby);
    await settle();
    assert.equal(microphones.length, 1, "not beside a recording");
    const [track] = ear.stream.getTracks();
    Object.assign(track!, { readyState: "ended" });
    hear(5100);
    await settle();
    assert.equal(microphones.length, 2);
  });
});
