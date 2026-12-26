import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createReaderPlayer,
  READ_AHEAD_MS,
  type PlayerAudio,
  type PlayerSnapshot,
  type SpeechRequest,
} from "./player";
import { sentencesOf } from "./sentences";
import type { Block, Chapter, Position, SpokenPiece } from "./types";

const settle = () => new Promise((resolve) => setImmediate(resolve));
/** How long the voice of these tests takes to say a text. */
const lasts = (text: string) => text.length * 60;
const STEP_MS = 50;

type Sound = { texts: string[]; startsMs: number[]; durationMs: number };

/** An audio element, as far as the player can tell, on the clock of a test. */
class FakeAudio implements PlayerAudio {
  currentTime = 0;
  paused = true;
  playbackRate = 1;
  defaultPlaybackRate = 1;
  preservesPitch = false;
  volume = 1;
  error: unknown = null;
  ontimeupdate: unknown = null;
  onplaying: unknown = null;
  onpause: unknown = null;
  onended: unknown = null;
  onerror: unknown = null;
  /** What play() rejects with, once. */
  refuse: Error | null = null;
  private url = "";

  constructor(private readonly desk: Desk) {}

  get src() {
    return this.url;
  }
  set src(url: string) {
    assert.ok(this.desk.sounds.has(url), "only a live URL is played");
    this.url = url;
    this.load();
  }
  get sound() {
    return this.desk.sounds.get(this.url);
  }
  get duration() {
    return this.sound ? this.sound.durationMs / 1000 : NaN;
  }
  get ended() {
    return !!this.sound && this.currentTime >= this.duration;
  }
  removeAttribute() {
    this.url = "";
  }
  load() {
    this.currentTime = 0;
    this.paused = true;
    this.error = null;
    this.playbackRate = this.defaultPlaybackRate;
  }
  fire(handler: unknown) {
    queueMicrotask(() => (handler as (() => void) | null)?.());
  }
  async play() {
    const refused = this.refuse;
    this.refuse = null;
    if (refused) throw refused;
    assert.ok(this.sound, "there is something to play");
    if (this.ended) this.currentTime = 0;
    this.paused = false;
    this.fire(this.onplaying);
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.fire(this.onpause);
  }
  /** Plays for some time of the clock. */
  tick(ms: number) {
    const sound = this.sound;
    if (this.paused || !sound) return;
    const from = this.currentTime * 1000;
    const to = Math.min(sound.durationMs, from + ms * this.playbackRate);
    sound.startsMs.forEach((start, index) => {
      if (start >= from - 0.01 && start < to - 0.01)
        this.desk.heard.push(sound.texts[index]!);
    });
    this.currentTime = to / 1000;
    this.fire(this.ontimeupdate);
    if (to < sound.durationMs) return;
    this.paused = true;
    this.fire(this.onpause);
    this.fire(this.onended);
  }
}

type Voice = (request: SpeechRequest) => Promise<SpokenPiece>;

/** A clock, two audio elements, a voice, and what came out of them. */
class Desk {
  nowMs = 0;
  audios: FakeAudio[] = [];
  sounds = new Map<string, Sound>();
  /** Every sentence that was heard, from its start. */
  heard: string[] = [];
  requests: SpeechRequest[] = [];
  cancelled: number[] = [];
  states: string[] = [];
  /** The longest time without sound while the player said "playing". */
  longestGapMs = 0;
  /** The most audio that was ready and not heard yet. */
  mostAheadMs = 0;
  private gapMs = 0;
  private timers = new Map<number, { at: number; run: () => void }>();
  private blobs = new Map<Blob, Sound>();
  private serial = 0;

  /** 4 times faster than real time, with exact timings. */
  voice: Voice = async (request) => {
    await this.wait(request.sentences.reduce((ms, t) => ms + lasts(t), 0) / 4);
    return this.say(request);
  };

  player = createReaderPlayer({
    createAudio: () => {
      const audio = new FakeAudio(this);
      this.audios.push(audio);
      return audio;
    },
    speak: (request) => {
      this.requests.push(request);
      return this.voice(request);
    },
    cancelSpeech: (generation) => void this.cancelled.push(generation),
    createUrl: (blob) => {
      const url = `blob:${(this.serial += 1)}`;
      this.sounds.set(url, this.blobs.get(blob)!);
      return url;
    },
    revokeUrl: (url) => {
      assert.ok(this.sounds.delete(url), "a URL is revoked once");
    },
    now: () => this.nowMs,
    setTimer: (run, ms) => {
      this.timers.set((this.serial += 1), { at: this.nowMs + ms, run });
      return this.serial;
    },
    clearTimer: (timer) => void this.timers.delete(timer as number),
    onChange: ({ state }) => {
      if (this.states.at(-1) !== state) this.states.push(state);
    },
  });

  wait(ms: number) {
    return new Promise<void>((resolve) => {
      this.timers.set((this.serial += 1), {
        at: this.nowMs + ms,
        run: resolve,
      });
    });
  }

  say({ sentences }: SpeechRequest): SpokenPiece {
    let at = 0;
    const timings = sentences.map((text) => {
      const startMs = at;
      at += lasts(text);
      return { startMs, endMs: at };
    });
    const audio = new Blob(["sound"]);
    this.blobs.set(audio, {
      texts: sentences,
      startsMs: timings.map(({ startMs }) => startMs),
      durationMs: at,
    });
    return { audio, durationMs: at, sentences: timings };
  }

  /** What the native side answers when no word has a sound. */
  silence(request: SpeechRequest): SpokenPiece {
    const { audio } = this.say(request);
    const durationMs = request.sentences.length * 300;
    const sentences = request.sentences.map((_, index) => ({
      startMs: index * 300,
      endMs: (index + 1) * 300,
    }));
    const sound = this.blobs.get(audio)!;
    sound.startsMs = sentences.map(({ startMs }) => startMs);
    sound.durationMs = durationMs;
    return { audio, durationMs, sentences, isUnsaid: true };
  }

  get playing() {
    return this.audios.filter((audio) => !audio.paused);
  }
  get state() {
    return this.player.snapshot().state;
  }

  /** Lets some time go by, or less when `until` is met. */
  async run(ms: number, until: () => boolean = () => false) {
    await settle();
    for (const end = this.nowMs + ms; this.nowMs < end && !until();) {
      this.nowMs += STEP_MS;
      for (const [id, timer] of this.timers)
        if (timer.at <= this.nowMs) {
          this.timers.delete(id);
          timer.run();
        }
      const before = this.state;
      const silent = this.playing.length === 0;
      this.gapMs = before === "playing" && silent ? this.gapMs + STEP_MS : 0;
      this.longestGapMs = Math.max(this.longestGapMs, this.gapMs);
      for (const audio of this.playing) audio.tick(STEP_MS);
      await settle();
      assert.ok(this.playing.length <= 1, "never two sounds at once");
      let ahead = 0;
      for (const sound of this.sounds.values()) ahead += sound.durationMs;
      for (const audio of this.audios) ahead -= audio.currentTime * 1000;
      this.mostAheadMs = Math.max(this.mostAheadMs, ahead);
    }
  }
  until(state: string) {
    return this.run(3_600_000, () => this.state === state);
  }
}

const sentence = (name: string) =>
  `This is sentence ${name}, with a few words more to say.`;
const paragraph = (...names: string[]): Block => ({
  kind: "paragraph",
  text: names.map(sentence).join(" "),
});
const names = (from: number, count: number) =>
  Array.from({ length: count }, (_, index) => `${from + index}`);

/** Two chapters, a note, and about four minutes of speech. */
const BLOCKS: Block[] = [
  { kind: "heading", text: "Chapter one", level: 1 },
  paragraph(...names(1, 20)),
  { kind: "note", text: "This note is not read." },
  paragraph(...names(21, 10)),
  { kind: "heading", text: "Chapter two", level: 1 },
  paragraph(...names(31, 40)),
];
const CHAPTERS: Chapter[] = [
  { title: "Chapter one", block: 0 },
  { title: "Chapter two", block: 4 },
];
const EVERYTHING = BLOCKS.flatMap((block) =>
  block.kind === "note"
    ? []
    : sentencesOf(block, "en").map(({ start, end }) =>
        block.text.slice(start, end),
      ),
);
const placeOf = (name: string): Position => {
  const block = BLOCKS.findIndex(({ text }) => text.includes(sentence(name)));
  return { block, offset: BLOCKS[block]!.text.indexOf(sentence(name)) };
};
const from = (name: string) =>
  EVERYTHING.slice(EVERYTHING.indexOf(sentence(name)));

function open(
  blocks = BLOCKS,
  chapters = CHAPTERS,
  at: Position = { block: 0, offset: 0 },
) {
  const desk = new Desk();
  desk.player.setVoice("anna");
  desk.player.open({ blocks, chapters, language: "en" }, at);
  desk.states = [];
  return desk;
}
const saying = ({ sentence, position }: PlayerSnapshot) =>
  sentence && position
    ? BLOCKS[position.block]!.text.slice(sentence.start, sentence.end)
    : null;

describe("reading a document aloud", () => {
  it("starts with one sentence, and plays it before the rest is ready", async () => {
    const desk = open(BLOCKS, CHAPTERS, placeOf("5"));
    desk.player.play();
    assert.equal(desk.state, "preparing");
    assert.deepEqual(desk.requests[0]?.sentences, [sentence("5")]);
    assert.equal(desk.requests.length, 1);
    await desk.until("playing");
    assert.equal(desk.playing.length, 1);
    // Only the time to say this sentence, not the ones after it.
    assert.ok(desk.nowMs <= lasts(sentence("5")) / 4 + 2 * STEP_MS);
    assert.equal(saying(desk.player.snapshot()), sentence("5"));
  });

  it("reads all of it once, in order, without a gap", async () => {
    const desk = open();
    desk.player.play();
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING);
    assert.equal(desk.audios.length, 2);
    assert.ok(desk.audios.every((audio) => audio.src === ""));
    assert.equal(desk.sounds.size, 0, "every URL is revoked");
    assert.deepEqual(desk.player.snapshot().position, {
      block: 5,
      offset: BLOCKS[5]!.text.length,
    });
    assert.equal(desk.player.snapshot().sentence, null);
    // And from the top when asked again.
    desk.heard = [];
    desk.player.play();
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING);
  });

  it("does not stop between two pieces", async () => {
    const desk = open(BLOCKS, CHAPTERS, placeOf("1"));
    desk.player.play();
    await desk.until("ended");
    assert.deepEqual(desk.states, ["preparing", "playing", "ended"]);
    assert.equal(desk.longestGapMs, 0);
  });

  it("has the next piece in the other element before this one ends", async () => {
    const desk = open(BLOCKS, CHAPTERS, placeOf("1"));
    desk.player.play();
    await desk.until("playing");
    let now = desk.playing[0];
    let waiting = "";
    let handovers = 0;
    await desk.run(120_000, () => {
      if (desk.playing[0] !== now) {
        now = desk.playing[0];
        handovers += 1;
        assert.equal(now?.src, waiting);
      }
      waiting = desk.audios.find((audio) => audio !== now)!.src;
      return handovers === 6;
    });
    assert.equal(handovers, 6);
  });

  it("asks for a minute of audio ahead, and no more", async () => {
    const desk = open();
    desk.player.play();
    await desk.run(30_000);
    assert.ok(desk.mostAheadMs > 0.6 * READ_AHEAD_MS);
    // A pause does not let it run away either, nor does a long one.
    desk.player.pause();
    await desk.run(600_000);
    const asked = desk.requests.length;
    assert.ok(desk.mostAheadMs <= READ_AHEAD_MS, `${desk.mostAheadMs} ms`);
    desk.player.play();
    await desk.run(40_000);
    assert.ok(desk.requests.length > asked, "it goes on as it is heard");
    assert.ok(desk.mostAheadMs <= READ_AHEAD_MS, `${desk.mostAheadMs} ms`);
  });

  it("follows the sentences with the timings of the voice", async () => {
    const desk = open();
    const seen: (string | null)[] = [];
    desk.player.play();
    await desk.run(3_600_000, () => {
      const now = saying(desk.player.snapshot());
      if (now && seen.at(-1) !== now) seen.push(now);
      return desk.state === "ended";
    });
    assert.deepEqual(seen, EVERYTHING);
  });

  it("shares the time by length when the voice gives no timings", async () => {
    const desk = open();
    // As online voices do: not even a duration.
    desk.voice = async (request) => {
      const { audio } = desk.say(request);
      return { audio, durationMs: 0, sentences: [] };
    };
    desk.player.play();
    let late = 0;
    await desk.run(3_600_000, () => {
      // The highlight is on what is heard, a step of the clock apart.
      if (saying(desk.player.snapshot()) !== desk.heard.at(-1)) late += 1;
      else late = 0;
      return desk.state === "ended" || late > 2;
    });
    assert.equal(desk.state, "ended");
    assert.deepEqual(desk.heard, EVERYTHING);
    assert.ok(desk.mostAheadMs <= READ_AHEAD_MS);
  });

  it("says it waits when the voice is behind, and goes on", async () => {
    const desk = open();
    desk.voice = async (request) => {
      await desk.wait(20_000);
      return desk.say(request);
    };
    desk.player.play();
    await desk.until("waiting");
    // The sentence that is not there yet is the one shown.
    assert.equal(saying(desk.player.snapshot()), sentence("1"));
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING);
  });

  it("does not trust a wrong duration to know that it is over", async () => {
    const desk = open();
    desk.voice = async (request) => ({
      ...desk.say(request),
      durationMs: 500_000,
    });
    desk.player.play();
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING);
  });

  it("passes over a sentence the voice has no sound for", async () => {
    const desk = open([
      paragraph("1"),
      { kind: "paragraph", text: "你好。" },
      paragraph("2"),
    ]);
    desk.voice = async (request) => {
      const spoken = desk.say(request);
      return request.sentences[0] === "你好。"
        ? { ...spoken, durationMs: 0, sentences: [{ startMs: 0, endMs: 0 }] }
        : spoken;
    };
    desk.player.play();
    await desk.until("ended");
    assert.deepEqual(desk.heard, [sentence("1"), sentence("2")]);
    assert.equal(desk.sounds.size, 0);
  });

  it("is at the end at once when there is nothing to read", async () => {
    const desk = open([{ kind: "note", text: "A note." }], []);
    desk.player.play();
    await settle();
    assert.equal(desk.state, "ended");
    assert.deepEqual(desk.requests, []);
  });
});

describe("silence until the user asks", () => {
  it("makes no sound and asks for nothing before play", async () => {
    const desk = open();
    desk.player.seek(placeOf("7"));
    desk.player.nextSentence();
    desk.player.setSpeed(2);
    desk.player.setVoice("bruno");
    desk.player.setSleep("chapter");
    await desk.run(60_000);
    assert.equal(desk.state, "idle");
    assert.deepEqual(desk.requests, []);
    assert.deepEqual(desk.audios, []);
    assert.equal(saying(desk.player.snapshot()), sentence("8"));
  });

  it("stays silent when the speech comes after a pause", async () => {
    const desk = open();
    desk.player.play();
    desk.player.pause();
    assert.equal(desk.state, "paused");
    await desk.run(30_000);
    assert.deepEqual(desk.heard, []);
    desk.player.play();
    await settle();
    // It was ready: there is sound at once.
    assert.equal(desk.state, "playing");
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING);
  });

  it("moves without a sound during a pause", async () => {
    const desk = open();
    desk.player.play();
    await desk.run(10_000);
    desk.player.pause();
    await settle();
    const heard = desk.heard.length;
    const asked = desk.requests.length;
    desk.player.seek(placeOf("60"));
    await desk.run(30_000);
    assert.equal(desk.state, "paused");
    assert.equal(desk.heard.length, heard);
    assert.equal(desk.requests.length, asked);
    desk.player.play();
    await desk.until("ended");
    assert.deepEqual(desk.heard.slice(heard), from("60"));
  });

  it("goes on in the middle of the sentence after a pause", async () => {
    const desk = open();
    desk.player.play();
    await desk.run(10_000);
    desk.player.pause();
    await settle();
    assert.equal(desk.playing.length, 0);
    await desk.run(10_000);
    desk.player.play();
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING);
  });

  it("keeps the position after a stop, and lets go of the audio", async () => {
    const desk = open();
    desk.player.play();
    await desk.run(20_000);
    const { position } = desk.player.snapshot();
    desk.player.stop();
    assert.equal(desk.state, "idle");
    assert.equal(desk.sounds.size, 0);
    assert.deepEqual(desk.player.snapshot().position, position);
    await desk.run(20_000);
    const said = saying(desk.player.snapshot())!;
    desk.heard = [];
    desk.player.play();
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING.slice(EVERYTHING.indexOf(said)));
  });

  it("lets go of everything when the document is closed", async () => {
    const desk = open();
    desk.player.play();
    await desk.run(20_000);
    desk.player.close();
    await desk.run(20_000);
    assert.equal(desk.playing.length, 0);
    assert.equal(desk.sounds.size, 0);
    assert.equal(desk.player.snapshot().position, null);
    desk.player.play();
    desk.player.nextSentence();
    assert.equal(desk.state, "idle");
  });

  it("follows the pause and play keys of the keyboard", async () => {
    const desk = open();
    desk.player.play();
    await desk.run(5_000);
    const [audio] = desk.playing;
    audio!.pause();
    await settle();
    assert.equal(desk.state, "paused");
    await audio!.play();
    await settle();
    assert.equal(desk.state, "playing");
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING);
  });

  it("is paused when the web view refuses to play", async () => {
    const desk = open();
    desk.player.play();
    const refused = new Error("refused");
    refused.name = "NotAllowedError";
    desk.audios.forEach((audio) => (audio.refuse = refused));
    await desk.until("paused");
    desk.audios.forEach((audio) => (audio.refuse = null));
    desk.player.play();
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING);
  });
});

describe("moving while it plays", () => {
  it("cancels the speech in progress and drops its result", async () => {
    const desk = open();
    // A voice that cannot be stopped: the result comes all the same.
    desk.voice = async (request) => {
      await desk.wait(3_000);
      return desk.say(request);
    };
    desk.player.play();
    await desk.run(1_000);
    const [old] = desk.requests;
    desk.player.seek(placeOf("40"));
    assert.deepEqual(desk.cancelled, [old!.generation]);
    const [, asked] = desk.requests;
    assert.ok(asked!.generation > old!.generation);
    assert.deepEqual(asked!.sentences, [sentence("40")]);
    await desk.run(2_500);
    assert.equal(desk.state, "preparing");
    assert.equal(desk.sounds.size, 0, "the late result made no audio");
    await desk.until("ended");
    assert.deepEqual(desk.heard, from("40"));
  });

  it("drops the late failure of a speech that was cancelled", async () => {
    const desk = open();
    desk.voice = async (request) => {
      await desk.wait(2_000);
      if (request.generation === desk.requests[0]!.generation)
        throw new Error("Reading was cancelled.");
      return desk.say(request);
    };
    desk.player.play();
    await desk.run(500);
    desk.player.seek(placeOf("30"));
    await desk.until("ended");
    assert.deepEqual(desk.heard, from("30"));
    assert.ok(!desk.states.includes("error"));
  });

  it("moves at once inside the audio that is ready", async () => {
    const desk = open(BLOCKS, CHAPTERS, placeOf("1"));
    desk.player.play();
    await desk.run(25_000);
    const asked = desk.requests.length;
    const here = EVERYTHING.indexOf(saying(desk.player.snapshot())!);
    desk.heard = [];
    desk.player.nextSentence();
    desk.player.nextSentence();
    desk.player.nextSentence();
    await settle();
    assert.equal(desk.state, "playing");
    assert.deepEqual(desk.cancelled, []);
    await desk.run(STEP_MS);
    assert.deepEqual(desk.heard, [EVERYTHING[here + 3]]);
    assert.ok(desk.requests.length <= asked + 1);
    desk.player.previousSentence();
    await desk.run(STEP_MS);
    assert.equal(desk.heard.at(-1), EVERYTHING[here + 2]);
    desk.heard = [];
    desk.player.seek(placeOf("21"));
    await desk.until("ended");
    assert.deepEqual(desk.heard, from("21"));
    assert.equal(desk.sounds.size, 0);
  });

  it("says a sentence again before it goes back to the last one", async () => {
    const desk = open(BLOCKS, CHAPTERS, placeOf("1"));
    desk.player.play();
    await desk.until("playing");
    await desk.run(60_000, () => desk.heard.at(-1) === sentence("5"));
    await desk.run(2_500);
    desk.player.previousSentence();
    await desk.run(STEP_MS);
    assert.deepEqual(desk.heard.slice(-2), [sentence("5"), sentence("5")]);
    desk.player.previousSentence();
    await desk.run(1_000, () => desk.heard.at(-1) !== sentence("5"));
    assert.equal(desk.heard.at(-1), sentence("4"));
  });

  it("moves by paragraph", async () => {
    const desk = open();
    desk.player.play(placeOf("23"));
    await desk.until("playing");
    desk.player.previousParagraph();
    assert.equal(saying(desk.player.snapshot()), sentence("21"));
    desk.player.previousParagraph();
    assert.equal(saying(desk.player.snapshot()), sentence("1"));
    desk.player.nextParagraph();
    desk.player.nextParagraph();
    assert.equal(saying(desk.player.snapshot()), "Chapter two");
    desk.player.nextParagraph();
    // The last paragraph: nowhere to go.
    desk.player.nextParagraph();
    assert.equal(saying(desk.player.snapshot()), sentence("31"));
    assert.equal(desk.state, "preparing");
    desk.heard = [];
    await desk.until("ended");
    assert.deepEqual(desk.heard, from("31"));
  });

  it("goes back from the end", async () => {
    const desk = open(BLOCKS, CHAPTERS, placeOf("70"));
    desk.player.play();
    await desk.until("ended");
    desk.player.previousSentence();
    assert.equal(desk.state, "paused");
    assert.equal(saying(desk.player.snapshot()), sentence("70"));
  });

  it("gives the sentence being read to a new voice", async () => {
    const desk = open();
    desk.player.play();
    await desk.run(20_000);
    const said = saying(desk.player.snapshot())!;
    desk.heard = [];
    desk.player.setVoice("bruno");
    assert.equal(desk.playing.length, 0, "the old voice stops");
    assert.equal(desk.sounds.size, 0, "and none of it is left");
    assert.equal(desk.requests.at(-1)?.voice, "bruno");
    assert.deepEqual(desk.requests.at(-1)?.sentences, [said]);
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING.slice(EVERYTHING.indexOf(said)));
  });

  it("changes the speed and the volume without new speech", async () => {
    const desk = open();
    desk.player.setSpeed(2);
    desk.player.setVolume(0.5);
    desk.player.play();
    await desk.until("playing");
    const start = desk.nowMs;
    for (const audio of desk.audios) {
      assert.equal(audio.playbackRate, 2);
      assert.equal(audio.preservesPitch, true);
      assert.equal(audio.volume, 0.5);
    }
    await desk.until("ended");
    const total = EVERYTHING.reduce((ms, text) => ms + lasts(text), 0);
    // Every piece kept the speed, though each has a new source.
    assert.ok(Math.abs(desk.nowMs - start - total / 2) < total / 20);
    assert.deepEqual(desk.heard, EVERYTHING);
    assert.equal(new Set(desk.requests.map((r) => r.generation)).size, 1);
    for (const [asked, given] of [
      [0.1, 0.5],
      [9, 3],
      [NaN, 1],
    ]) {
      desk.player.setSpeed(asked!);
      assert.equal(desk.player.snapshot().speed, given);
    }
  });
});

describe("failures", () => {
  /** Fails the first `times` times it is asked for a sentence. */
  function failing(desk: Desk, name: string, times: number) {
    let failures = 0;
    const voice = desk.voice;
    desk.voice = async (request) => {
      if (request.sentences.includes(sentence(name)) && failures < times) {
        failures += 1;
        throw new Error("The voice stopped.");
      }
      return voice(request);
    };
  }

  it("asks once more for a piece that failed", async () => {
    const desk = open();
    failing(desk, "9", 1);
    desk.player.play();
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING);
    assert.ok(!desk.states.includes("error"));
  });

  it("reads what is ready, then stops at the sentence that failed", async () => {
    const desk = open();
    failing(desk, "9", 2);
    desk.player.play();
    await desk.until("error");
    const { failure, position } = desk.player.snapshot();
    assert.equal(failure?.kind, "speech");
    assert.match(String(failure?.cause), /The voice stopped/);
    // Where it stopped: nothing before it is missing, nothing is skipped.
    const stopped = EVERYTHING.indexOf(saying(desk.player.snapshot())!);
    assert.deepEqual(desk.heard, EVERYTHING.slice(0, stopped));
    assert.ok(stopped <= EVERYTHING.indexOf(sentence("9")));
    assert.ok(position);
    assert.equal(desk.playing.length, 0);
    const asked = desk.requests.length;
    await desk.run(120_000);
    assert.equal(desk.requests.length, asked, "it does not try for ever");
    desk.player.play();
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING);
    assert.equal(desk.player.snapshot().failure, null);
  });

  it("says so when even the first sentence fails", async () => {
    const desk = open();
    desk.voice = () => Promise.reject(new Error("No voice."));
    desk.player.play();
    await desk.until("error");
    assert.deepEqual(desk.player.snapshot().position, { block: 0, offset: 0 });
    // Another voice may do better.
    desk.voice = async (request) => desk.say(request);
    desk.player.setVoice("bruno");
    assert.equal(desk.state, "paused");
    desk.player.play();
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING);
  });

  it("asks again, once, for a sound that cannot be played", async () => {
    const desk = open(BLOCKS, CHAPTERS, placeOf("68"));
    const broken = new Error("no supported source");
    broken.name = "NotSupportedError";
    desk.player.play();
    desk.audios[0]!.refuse = broken;
    await desk.until("playing");
    const asked = desk.requests.filter(
      ({ sentences }) => sentences[0] === sentence("68"),
    );
    assert.equal(asked.length, 2);
    await desk.until("ended");
    assert.deepEqual(desk.heard, from("68"));
  });

  it("stops at a sound that breaks twice, and can go on after", async () => {
    const desk = open(BLOCKS, CHAPTERS, placeOf("65"));
    desk.player.play();
    const breakIt = async () => {
      await desk.until("playing");
      const [audio] = desk.playing;
      audio!.error = { code: 3 };
      audio!.paused = true;
      (audio!.onerror as () => void)();
    };
    await breakIt();
    assert.equal(desk.state, "preparing");
    await breakIt();
    assert.equal(desk.state, "error");
    assert.equal(desk.player.snapshot().failure?.kind, "sound");
    assert.equal(saying(desk.player.snapshot()), sentence("65"));
    assert.equal(desk.sounds.size, 0);
    desk.heard = [];
    desk.player.play();
    await desk.until("ended");
    assert.deepEqual(desk.heard, from("65"));
  });

  it("notices a sound that broke while it waited for its turn", async () => {
    const desk = open(BLOCKS, CHAPTERS, placeOf("60"));
    desk.player.play();
    await desk.until("playing");
    await desk.run(60_000, () => desk.audios.every((audio) => audio.src));
    const waiting = desk.audios.find((audio) => audio.paused)!;
    waiting.error = { code: 3 };
    await desk.until("ended");
    assert.deepEqual(desk.heard, from("60"));
  });
});

describe("words the voice cannot say", () => {
  const GREEK = "Μῆνιν ἄειδε, θεά, Πηληϊάδεω Ἀχιλῆος.";
  const LONG = `${Array(30).fill(GREEK).join(" ")}`;
  const text = (words: string): Block => ({ kind: "paragraph", text: words });

  /** A voice as those of Windows: other alphabets are a short silence. */
  function openLatin(blocks: Block[], at?: Position) {
    const desk = open(blocks, [], at);
    desk.voice = async (request) => {
      await desk.wait(50);
      const isSaid = request.sentences.some((words) => /[a-z]/i.test(words));
      return isSaid ? desk.say(request) : desk.silence(request);
    };
    return desk;
  }
  const stops = (desk: Desk) =>
    desk.run(3_600_000, () => ["ended", "error"].includes(desk.state));

  it("do not stop a book that quotes them", async () => {
    const desk = openLatin([paragraph("1"), text(GREEK), paragraph("2")]);
    desk.player.play();
    await stops(desk);
    assert.equal(desk.state, "ended");
    assert.deepEqual(
      desk.heard.filter((words) => words !== GREEK),
      [sentence("1"), sentence("2")],
    );
  });

  it("do not stop a reading that starts at them", async () => {
    const blocks = [paragraph("1"), text(GREEK), paragraph("2")];
    const desk = openLatin(blocks, { block: 1, offset: 0 });
    desk.player.play();
    await stops(desk);
    assert.equal(desk.state, "ended");
    assert.equal(desk.heard.at(-1), sentence("2"));
  });

  it("stop it where they begin when there is no end of them", async () => {
    const blocks = [paragraph("1"), text(LONG), text(LONG), paragraph("2")];
    const desk = openLatin(blocks);
    desk.player.play();
    await stops(desk);
    assert.equal(desk.state, "error");
    const { failure, position } = desk.player.snapshot();
    assert.equal(failure?.kind, "language");
    assert.deepEqual(position, { block: 1, offset: 0 });
    assert.deepEqual(desk.sounds.size, 0);

    // Another voice goes on from there.
    desk.voice = async (request) => desk.say(request);
    desk.player.setVoice("eleni");
    desk.player.play();
    await stops(desk);
    assert.equal(desk.state, "ended");
    assert.equal(desk.heard.filter((words) => words === GREEK).length, 60);
  });

  it("are an error when they are all there is", async () => {
    const desk = openLatin([text(GREEK), text(GREEK)]);
    desk.player.play();
    await stops(desk);
    assert.equal(desk.state, "error");
    const { failure, position } = desk.player.snapshot();
    assert.equal(failure?.kind, "language");
    assert.deepEqual(position, { block: 0, offset: 0 });
  });
});

describe("the sleep timer", () => {
  it("finishes the sentence, then pauses", async () => {
    const desk = open();
    desk.player.play();
    await desk.until("playing");
    desk.player.setSleep({ minutes: 1 });
    const { sleep } = desk.player.snapshot();
    assert.deepEqual(sleep, { kind: "minutes", endsAtMs: desk.nowMs + 60_000 });
    const start = desk.nowMs;
    await desk.until("paused");
    const longest = Math.max(...EVERYTHING.map(lasts));
    assert.ok(desk.nowMs - start >= 60_000);
    assert.ok(desk.nowMs - start <= 60_000 + longest + STEP_MS);
    assert.equal(desk.playing.length, 0);
    assert.equal(desk.player.snapshot().sleep, null);
    // The next sentence is said whole, whenever that is.
    const said = saying(desk.player.snapshot())!;
    desk.heard = [];
    desk.player.play();
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING.slice(EVERYTHING.indexOf(said)));
  });

  it("stops soon after its time, wherever that is in the audio", async () => {
    const longest = Math.max(...EVERYTHING.map(lasts));
    for (const minutes of [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1.1]) {
      const desk = open();
      desk.player.play();
      await desk.until("playing");
      desk.player.setSleep({ minutes });
      const due = desk.nowMs + minutes * 60_000;
      await desk.until("paused");
      assert.ok(desk.nowMs >= due, `${minutes}: not before`);
      assert.ok(desk.nowMs <= due + longest + STEP_MS, `${minutes}: not late`);
    }
  });

  it("does not stop a reading that starts again after it ran out", async () => {
    const desk = open();
    desk.player.play();
    await desk.until("playing");
    desk.player.setSleep({ minutes: 1 });
    desk.player.pause();
    await desk.run(90_000);
    assert.equal(desk.player.snapshot().sleep, null);
    desk.player.play();
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING);
  });

  it("stops at the end of the chapter", async () => {
    const desk = open();
    desk.player.play();
    desk.player.setSleep("chapter");
    await desk.until("paused");
    assert.equal(desk.heard.at(-1), sentence("30"));
    assert.equal(saying(desk.player.snapshot()), "Chapter two");
    assert.equal(desk.player.snapshot().sleep, null);
    desk.player.play();
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING);
  });

  it("means the chapter the user went to", async () => {
    const desk = open();
    desk.player.play();
    await desk.until("playing");
    desk.player.setSleep("chapter");
    desk.player.seek({ block: 4, offset: 0 });
    await desk.until("playing");
    assert.deepEqual(desk.player.snapshot().sleep, { kind: "chapter" });
    await desk.run(20_000);
    assert.equal(desk.state, "playing");
    // The last chapter ends with the document.
    await desk.until("ended");
    assert.equal(desk.player.snapshot().sleep, null);
  });

  it("can be taken back", async () => {
    const desk = open();
    desk.player.play();
    desk.player.setSleep({ minutes: 1 });
    desk.player.setSleep(null);
    await desk.until("ended");
    assert.deepEqual(desk.heard, EVERYTHING);
  });
});

describe("a line of signs", () => {
  it("is not sent whole: the native side would refuse it", async () => {
    const text = `Name: ${"_".repeat(13_000)}`;
    const desk = open(
      [
        { kind: "paragraph", text },
        { kind: "paragraph", text: "The end." },
      ],
      [],
    );
    desk.player.play();
    await desk.until("ended");
    assert.equal(desk.requests.length, 2, "nothing had to be tried again");
    const [first] = desk.requests[0]!.sentences;
    assert.match(first!, /^Name: _+$/);
    assert.ok(first!.length <= 400);
    assert.equal(desk.heard.at(-1), "The end.");
  });
});

describe("anything in any order", () => {
  it("never plays two sounds, leaks audio or gets stuck", async () => {
    let seed = 11;
    const random = (below: number) => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed % below;
    };
    for (let round = 0; round < 30; round += 1) {
      const desk = open();
      const { player } = desk;
      const voice = desk.voice;
      desk.voice = async (request) => {
        await desk.wait(random(4_000));
        if (random(12) === 0) throw new Error("The voice stopped.");
        return voice(request);
      };
      const actions = [
        () => player.play(),
        () => player.play(),
        () => player.pause(),
        () => player.stop(),
        () => player.nextSentence(),
        () => player.previousSentence(),
        () => player.nextParagraph(),
        () => player.previousParagraph(),
        () => player.seek(placeOf(`${1 + random(70)}`)),
        () => player.play(placeOf(`${1 + random(70)}`)),
        () => player.setVoice(["anna", "bruno"][random(2)]!),
        () => player.setSpeed(1 + random(3)),
        () => player.setSleep([null, "chapter" as const][random(2)]!),
        () => desk.playing[0]?.pause(),
      ];
      for (let action = 0; action < 40; action += 1) {
        actions[random(actions.length)]!();
        assert.ok(desk.sounds.size <= 12, "audio is let go of");
        await desk.run(random(8_000));
      }
      // Whatever happened, it can still read to the end.
      desk.voice = voice;
      player.setSleep(null);
      player.play(placeOf("50"));
      desk.heard = [];
      await desk.run(600_000, () => desk.state === "ended");
      assert.equal(desk.state, "ended");
      assert.deepEqual(desk.heard, from("50"));
      assert.equal(desk.sounds.size, 0);
    }
  });
});
