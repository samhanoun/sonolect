import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  startCallMicrophone,
  withoutEcho,
  type CallMicrophone,
} from "./callMicrophone";
import type { CallMicProblem } from "./calls";
import type { PcmSource } from "./liveCaptureNative";

type Block = (samples: Float32Array, rate: number) => void;

// One that is still open tries again for ever, also after a failed test.
let opened: CallMicrophone[] = [];
afterEach(async () => {
  await Promise.all(opened.map((microphone) => microphone.stop()));
  opened = [];
});

/** A microphone that never was: it can be unplugged, muted or refused. */
function fakes({ refuse }: { refuse?: () => string | undefined } = {}) {
  const asked: MediaStreamConstraints[] = [];
  const tracks: FakeTrack[] = [];
  const blocks: ((loud: number, rate?: number) => void)[] = [];
  const problems: (CallMicProblem | undefined)[] = [];
  const refusals: string[] = [];
  const sent: number[] = [];
  /** The loudest sample of each piece. */
  const loud: number[] = [];
  let aside = false;
  let changed: (() => void) | undefined;
  let chosen: (() => void) | undefined;

  class FakeTrack extends EventTarget {
    muted = false;
    stopped = false;
    readonly kind = "audio";
    readonly label = `Microphone ${tracks.length + 1}`;
    stop() {
      this.stopped = true;
    }
    getSettings() {
      return { deviceId: "one" };
    }
  }

  const devices = {
    async getUserMedia(constraints: MediaStreamConstraints) {
      asked.push(constraints);
      const name = refuse?.();
      if (name) throw new DOMException("no", name);
      const track = new FakeTrack();
      tracks.push(track);
      return {
        getTracks: () => [track],
        getAudioTracks: () => [track],
      } as unknown as MediaStream;
    },
    enumerateDevices: async () => [],
    addEventListener: (_: string, listener: () => void) => {
      changed = listener;
    },
    removeEventListener: () => {
      changed = undefined;
    },
  };
  const open = async (_: MediaStream, onBlock: unknown): Promise<PcmSource> => {
    const give = onBlock as unknown as Block;
    blocks.push((loud, rate = 48_000) =>
      give(new Float32Array(rate / 10).fill(loud), rate),
    );
    return {
      sampleRate: 48_000,
      kind: "worklet",
      close: async () => undefined,
    };
  };
  let refusesSound = "";
  const microphone = (againMs = 10, noSoundMs = 10_000) => {
    const made = startCallMicrophone({
      send: async (pcm) => {
        if (refusesSound) throw new Error(refusesSound);
        sent.push(pcm.byteLength);
        const { buffer, byteOffset, byteLength } = pcm;
        const samples = new Int16Array(buffer, byteOffset, byteLength / 2);
        loud.push(samples.reduce((most, one) => Math.max(most, one), 0));
      },
      isAside: () => aside,
      onProblem: (problem) => problems.push(problem),
      onRefused: (message) => refusals.push(message),
      devices: devices as never,
      order: () => [],
      followChoice: (listener) => {
        chosen = listener;
        return () => {
          chosen = undefined;
        };
      },
      open: open as never,
      againMs,
      noSoundMs,
    });
    opened.push(made);
    return made;
  };
  return {
    microphone,
    asked,
    tracks,
    blocks,
    problems,
    refusals,
    sent,
    loud,
    speakAside: (now: boolean) => {
      aside = now;
    },
    change: () => changed?.(),
    choose: () => chosen?.(),
    listens: () => Boolean(changed || chosen),
    refuseSound: (message: string) => {
      refusesSound = message;
    },
  };
}

const wait = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));

test("the echo is asked to be taken out, and nothing else changes", () => {
  assert.deepEqual(withoutEcho({ audio: { deviceId: { exact: "a" } } }), {
    audio: { deviceId: { exact: "a" }, echoCancellation: { ideal: "all" } },
  });
  assert.deepEqual(withoutEcho({ audio: true }), {
    audio: { echoCancellation: { ideal: "all" } },
  });
});

test("sends what it hears at the rate of the recorder, to the last piece", async () => {
  const fake = fakes();
  const call = fake.microphone();
  await wait();
  for (let block = 0; block < 12; block += 1) fake.blocks[0]!(0.2);
  await call.stop();
  const samples = fake.sent.reduce((sum, bytes) => sum + bytes, 0) / 2;
  // 1.2 seconds at 16 kHz.
  assert.ok(Math.abs(samples - 19_200) < 100, String(samples));
  assert.equal(fake.tracks[0]!.stopped, true);
  assert.equal(fake.listens(), false);
  assert.ok(
    fake.asked.every(
      ({ audio }) =>
        typeof audio === "object" && "echoCancellation" in (audio ?? {}),
    ),
  );
});

test("what is said to Sonolect is silence in the call, of the same length", async () => {
  const fake = fakes();
  const call = fake.microphone();
  await wait();
  const speak = () => {
    for (let block = 0; block < 10; block += 1) fake.blocks[0]!(0.5, 16_000);
  };
  speak();
  fake.speakAside(true);
  speak();
  fake.speakAside(false);
  // Its last words may still be on their way.
  speak();
  await wait(350);
  speak();
  await call.stop();
  assert.equal(
    fake.sent.reduce((sum, bytes) => sum + bytes, 0),
    4 * 16_000 * 2,
  );
  assert.deepEqual(
    fake.loud.map((most) => most > 0),
    [true, true, false, false, false, false, true, true],
  );
});

test("an unplugged microphone is said, and the next one is used", async () => {
  const fake = fakes();
  const call = fake.microphone();
  await wait();
  fake.blocks[0]!(0.2);
  fake.tracks[0]!.dispatchEvent(new Event("ended"));
  await wait();
  assert.equal(fake.tracks.length, 2);
  // Another rate is no matter.
  fake.blocks[1]!(0.2, 16_000);
  assert.deepEqual(fake.problems, ["gone", undefined]);
  // What the old one still says is not mixed in.
  const before = fake.sent.length;
  fake.blocks[0]!(0.9);
  assert.equal(fake.sent.length, before);
  await call.stop();
});

test("one that is busy is tried again, one that is not allowed is not", async () => {
  let why: string | undefined = "NotReadableError";
  const fake = fakes({ refuse: () => why });
  const call = fake.microphone();
  await wait(60);
  assert.equal(fake.problems.at(-1), "busy");
  assert.ok(fake.asked.length > 2, String(fake.asked.length));
  why = "NotAllowedError";
  await wait(40);
  assert.equal(fake.problems.at(-1), "blocked");
  const asked = fake.asked.length;
  await wait(40);
  assert.equal(fake.asked.length, asked);
  // The user allowed it and pressed the button.
  why = undefined;
  call.retry();
  await wait();
  fake.blocks[0]!(0.2);
  assert.equal(fake.problems.at(-1), undefined);
  await call.stop();
});

test("the switch of a headset is said while it is off", async () => {
  const fake = fakes();
  const call = fake.microphone();
  await wait();
  fake.blocks[0]!(0.2);
  fake.tracks[0]!.dispatchEvent(new Event("mute"));
  fake.blocks[0]!(0);
  assert.equal(fake.problems.at(-1), "muted");
  fake.tracks[0]!.dispatchEvent(new Event("unmute"));
  assert.equal(fake.problems.at(-1), undefined);
  await call.stop();
});

test("one that gives no blocks at all is opened again", async () => {
  const fake = fakes();
  const call = fake.microphone(10, 20);
  await wait(50);
  assert.equal(fake.problems[0], "failed");
  assert.ok(fake.tracks.length > 1);
  await call.stop();
});

test("another choice in the settings is used at once", async () => {
  const fake = fakes();
  const call = fake.microphone();
  await wait();
  fake.blocks[0]!(0.2);
  fake.choose();
  await wait();
  assert.equal(fake.tracks.length, 2);
  assert.equal(fake.tracks[0]!.stopped, true);
  // A device that comes while all is well changes nothing.
  fake.blocks[1]!(0.2);
  fake.change();
  await wait();
  assert.equal(fake.tracks.length, 2);
  await call.stop();
});

test("once the recorder refuses, nothing more is sent, and it is said once", async () => {
  const fake = fakes();
  const call = fake.microphone();
  await wait();
  fake.refuseSound("The call reached its longest length.");
  for (let block = 0; block < 30; block += 1) fake.blocks[0]!(0.2);
  await wait();
  assert.deepEqual(fake.refusals, ["The call reached its longest length."]);
  assert.deepEqual(fake.sent, []);
  await call.stop();
});
