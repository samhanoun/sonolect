/**
 * Finds the moments at which somebody begins to speak, while nothing is
 * recorded. Only the first words after a silence can start a dictation, so
 * nothing else is looked at: in the middle of a conversation or a film there
 * is nothing to do.
 */
import { mixToMono, pcmLevel, PcmResampler } from "./pcmStream";
import { lengthMs, type Block } from "./warmMicrophone";

/** Nobody spoke for so long before the words. */
const SILENCE_BEFORE_MS = 500;
/** What is kept from before the voice: the breath of an "h" is very soft. */
const BEFORE_MS = 320;
/** A click or a key is over sooner. */
const SHORTEST_VOICE_MS = 250;
/** A pause after the words. */
const PAUSE_MS = 350;
/** Somebody who goes on without a pause has said the words by now. */
const LONG_ENOUGH_MS = 2_200;
/** The words may still come: "Hey ... Sonolect". */
const WAITS_FOR_THE_REST_MS = 4_500;
/** Nobody expects a dictation to begin so long after the words. */
const TOO_LATE_MS = 8_000;
/** About -48 dB. Speech at a normal distance is well above it. */
const VOICE = 0.004;
const QUIET_VOICE = 0.0012;
/** How far a voice stands out of a fan, or of music in the next room. */
const STANDS_OUT = 3;
/** How fast the noise around is believed to grow, for each second. */
const NOISE_GROWS = 1.1;

/** What the speech model found at the beginning of some speech. */
export type Answer = {
  starts: boolean;
  /** The words may still come. */
  goesOn: boolean;
  /** Nothing else was said. */
  alone: boolean;
};

export type Beginning = {
  /** From shortly before the first word until now. */
  blocks: readonly Block[];
  /** Whether a pause follows, and not the rest of a sentence. */
  atPause: boolean;
};

export type Started = {
  /** What the dictation begins with. */
  blocks: readonly Block[];
  /** Whether the words that started it are still in there. */
  hasWords: boolean;
  /** How loud it is here while nobody speaks, from 0 to 1. */
  noise: number;
};

type Phase =
  /** Nobody speaks, or they have not been silent for long enough. */
  | "waits"
  /** Somebody speaks, and may be saying the words. */
  | "collects"
  /** They said something else. */
  | "ignores";

/**
 * Listens to a microphone block by block. `ask` says what the speech model
 * finds in a beginning; `start` is called once when it is the words.
 */
export class SpeechBeginnings {
  private phase: Phase = "waits";
  private blocks: Block[] = [];
  private noise = VOICE;
  /** At the beginning there may be somebody in the middle of a sentence. */
  private silentMs = 0;
  private voiceMs = 0;
  private collectedMs = 0;
  private asking = false;
  /** Asked already, and the words could still come. */
  private askedAtMs: number | undefined;
  /** An answer to what was forgotten meanwhile does not count. */
  private round = 0;

  constructor(
    private readonly parts: {
      quiet: () => boolean;
      ask: (beginning: Beginning) => Promise<Answer | undefined>;
      start: (started: Started) => void;
    },
  ) {}

  /** Nothing of what was heard counts any more. */
  forget() {
    this.round += 1;
    this.phase = "waits";
    this.blocks = [];
    this.silentMs = 0;
    this.voiceMs = 0;
    this.collectedMs = 0;
    this.askedAtMs = undefined;
  }

  readonly hear = (...block: Block) => {
    const ms = lengthMs(block);
    const level = pcmLevel(block[0]);
    const isVoice = this.isVoice(level, ms);
    const wasSilent = this.silentMs >= SILENCE_BEFORE_MS;
    this.silentMs = isVoice ? 0 : this.silentMs + ms;
    if (this.phase === "ignores") {
      if (this.silentMs < SILENCE_BEFORE_MS) return;
      this.phase = "waits";
    }
    // The microphone uses the block again.
    this.blocks.push([block[0].slice(), block[1], block[2]]);
    if (this.phase === "collects") {
      this.collectedMs += ms;
      if (isVoice) this.voiceMs += ms;
      this.askIfReady();
    } else if (isVoice && wasSilent) {
      this.phase = "collects";
      this.collectedMs = ms;
      this.voiceMs = ms;
      this.askedAtMs = undefined;
    } else this.keepTheLast();
  };

  private isVoice(level: number, ms: number) {
    const least = this.parts.quiet() ? QUIET_VOICE : VOICE;
    const isVoice = level > Math.max(least, this.noise * STANDS_OUT);
    // Down at once, and up slowly: a sentence is no noise.
    this.noise =
      level < this.noise
        ? (this.noise + level) / 2
        : Math.min(level, this.noise * NOISE_GROWS ** (ms / 1000));
    return isVoice;
  }

  private keepTheLast() {
    let kept = this.blocks.reduce((sum, one) => sum + lengthMs(one), 0);
    while (kept > BEFORE_MS) kept -= lengthMs(this.blocks.shift()!);
  }

  private askIfReady() {
    const since = this.collectedMs - (this.askedAtMs ?? 0);
    if (this.asking) {
      // Also what was said since an older question that has no answer yet.
      if (since > TOO_LATE_MS) this.forget();
      return;
    }
    const atPause = this.silentMs >= PAUSE_MS;
    if (atPause && this.voiceMs < SHORTEST_VOICE_MS) {
      // It was a click: the silence before it still counts.
      this.phase = "waits";
      this.silentMs = SILENCE_BEFORE_MS;
      return this.keepTheLast();
    }
    const spokeAgain = this.silentMs < since;
    if (this.askedAtMs !== undefined && !spokeAgain) {
      // "Hey ..." and nothing after it.
      if (this.collectedMs >= WAITS_FOR_THE_REST_MS) this.letGo();
      return;
    }
    if (atPause || since >= LONG_ENOUGH_MS) void this.ask(atPause);
  }

  private async ask(atPause: boolean) {
    const { round } = this;
    const asked = this.blocks.length;
    const again = this.askedAtMs !== undefined;
    this.asking = true;
    this.askedAtMs = this.collectedMs;
    const answer = await this.parts
      .ask({ blocks: this.blocks.slice(), atPause })
      .catch(() => undefined);
    this.asking = false;
    if (round !== this.round) return;
    if (answer?.starts) {
      const { noise } = this;
      // After a pause the words are over, and what follows is the dictation.
      const hasWords = !(answer.alone && atPause);
      const blocks = this.blocks.slice(hasWords ? 0 : asked);
      this.forget();
      return this.parts.start({ blocks, hasWords, noise });
    }
    // Once more, when the rest was said.
    if (!answer?.goesOn || again) this.letGo();
  }

  /** It was something else: only what follows a silence counts again. */
  private letGo() {
    this.phase = "ignores";
    this.blocks = [];
  }
}

/** The blocks as the speech model takes them: 16 kHz, one channel. */
export function asSpeech(blocks: readonly Block[]): Float32Array {
  const rate = blocks[0]?.[1];
  if (rate === undefined) return new Float32Array();
  const resampler = new PcmResampler(rate);
  const pieces = blocks.map(([samples, , channels = 1]) =>
    resampler.push(mixToMono(samples, channels)),
  );
  const speech = new Float32Array(
    pieces.reduce((length, piece) => length + piece.length, 0),
  );
  let at = 0;
  for (const piece of pieces) {
    speech.set(piece, at);
    at += piece.length;
  }
  return speech;
}
