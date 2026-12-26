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
function room({ label = "Desk", opens = 200, reads = true } = {}) {
  const microphones: { feed: Feed; stopped: boolean; closed: boolean }[] = [];
  const jobs: { at: number; job: () => void }[] = [];
  let clock = 0;
  let discarded = 0;
  const keeper = createMicrophoneKeeper({
    open: async () => {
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
    get discarded() {
      return discarded;
    },
    /** Time goes by, with a block every 64 ms from the last microphone. */
    hear(ms: number, value = 0.1) {
      for (let gone = 0; gone < ms; gone += 64) {
        clock += 64;
        microphones.at(-1)?.feed(block(value), 16000, 1);
      }
      for (const { job } of jobs.filter(({ at }) => at <= clock)) job();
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
      now: () => 0,
      later: () => () => {},
    });
    await assert.rejects(keeper.take(wish), /denied/);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(discarded, 1);
  });
});
