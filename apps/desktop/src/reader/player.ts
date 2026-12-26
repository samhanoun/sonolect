/**
 * Reads a document aloud: asks a voice for one piece after the other, a
 * little ahead of what is heard, and plays the pieces without a gap in two
 * audio elements that take turns.
 *
 * No React, no Tauri and nothing of the page in here: everything comes in
 * through `PlayerDeps`. `readerStore.ts` wires it to the app.
 */
import {
  nextParagraph,
  nextSentence,
  piecesFrom,
  previousParagraph,
  previousSentence,
  sentenceAt,
  sentenceSpanAt,
  sentenceText,
} from "./sentences";
import type {
  Block,
  Chapter,
  Position,
  SentenceTiming,
  Span,
  SpeechPiece,
  SpokenPiece,
} from "./types";

/** Speech is asked for until this much audio is ready, and no more. */
export const READ_AHEAD_MS = 60_000;
export const MIN_SPEED = 0.5;
export const MAX_SPEED = 3;
/** A piece that failed is asked for again after this time, once. */
const RETRY_AFTER_MS = 1_000;
/** A time given to an audio element comes back a little different. */
const ROUNDING_MS = 5;
/** After this much of a sentence, "previous" says it again. */
const SAY_AGAIN_AFTER_MS = 2_000;
/**
 * A quotation in another alphabet is passed over in silence. After this many
 * characters in a row it is no quotation: the voice cannot read the text.
 */
const MOST_UNSAID_CHARACTERS = 1_000;
/** About how long a character takes to say, before the audio is there. */
export const MS_PER_CHARACTER = 65;

export type PlayerState =
  /** Nothing was asked yet, or the reading was stopped. */
  | "idle"
  /** The first sound after a start or a jump is not there yet. */
  | "preparing"
  /** There is sound. */
  | "playing"
  | "paused"
  /** All the audio that was ready is played: the voice is behind. */
  | "waiting"
  /** The document is read to its end. */
  | "ended"
  /** The reading stopped at a sentence that cannot be read: see `failure`. */
  | "error";

export type PlayerFailure = {
  /**
   * The voice failed to say the sentence twice, its sound could not be played,
   * or the text is in an alphabet that the voice cannot read.
   */
  kind: "speech" | "sound" | "language";
  /** What was thrown. It never holds the text. */
  cause?: unknown;
};

/** When the reading stops by itself, always at the end of a sentence. */
export type SleepTimer =
  { kind: "minutes"; endsAtMs: number } | { kind: "chapter" };

/** Everything there is to show. A new object at each change. */
export type PlayerSnapshot = {
  state: PlayerState;
  /**
   * The start of the sentence being read, or of the one to read next. After
   * the last sentence, the end of the document. `null` without a document.
   */
  position: Position | null;
  /** The whole of that sentence in the text of its block, to highlight it. */
  sentence: Span | null;
  failure: PlayerFailure | null;
  voice: string;
  speed: number;
  volume: number;
  sleep: SleepTimer | null;
};

/** What the player reads. */
export type PlayerDocument = {
  blocks: readonly Block[];
  chapters: readonly Chapter[];
  language: string | undefined;
};

/** What the player uses of an audio element. */
export type PlayerAudio = {
  src: string;
  currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  readonly ended: boolean;
  /** Not `null` once its source could not be read. */
  readonly error: unknown;
  playbackRate: number;
  defaultPlaybackRate: number;
  preservesPitch: boolean;
  volume: number;
  ontimeupdate: unknown;
  onplaying: unknown;
  onpause: unknown;
  onended: unknown;
  onerror: unknown;
  play(): Promise<void>;
  pause(): void;
  load(): void;
  removeAttribute(name: string): void;
};

export type SpeechRequest = {
  voice: string;
  /** What to say, one text per sentence. */
  sentences: string[];
  generation: number;
};

export type PlayerDeps = {
  /** Makes an audio element. Called twice, at the first start. */
  createAudio(): PlayerAudio;
  speak(request: SpeechRequest): Promise<SpokenPiece>;
  /** Drops the speech asked for with this generation or an earlier one. */
  cancelSpeech(generation: number): void;
  createUrl(audio: Blob): string;
  revokeUrl(url: string): void;
  now(): number;
  setTimer(run: () => void, ms: number): unknown;
  clearTimer(timer: unknown): void;
  /** Called after each change, with the new snapshot. */
  onChange(snapshot: PlayerSnapshot): void;
  /**
   * Generations go up from here. The native side remembers those cancelled
   * before the page was reloaded, so this has to be larger than all of them.
   */
  firstGeneration?: number;
};

export type ReaderPlayer = {
  snapshot(): PlayerSnapshot;
  /** Takes a document, silent, at a position. What was playing stops. */
  open(document: PlayerDocument, position: Position): void;
  /** Stops and lets go of the document. */
  close(): void;
  /**
   * Reads from a position. Without one: goes on after a pause, a stop or an
   * error, and starts again from the top after the end.
   */
  play(position?: Position): void;
  pause(): void;
  /** Stops, and lets go of the audio. The position is kept. */
  stop(): void;
  /** Moves to the sentence at a position: playing if it was, silent if not. */
  seek(position: Position): void;
  nextSentence(): void;
  /** The start of this sentence once it is well under way, else the one before. */
  previousSentence(): void;
  nextParagraph(): void;
  /** The start of this paragraph, then the one before. */
  previousParagraph(): void;
  /** From 0.5 to 3, without a change of pitch and without new speech. */
  setSpeed(speed: number): void;
  /** From 0 to 1. */
  setVolume(volume: number): void;
  /** Another voice takes over at the start of the sentence being read. */
  setVoice(voice: string): void;
  /** Stops after some minutes or at the end of the chapter; `null`: never. */
  setSleep(sleep: { minutes: number } | "chapter" | null): void;
};

/** A piece whose audio is ready. */
type Ready = {
  piece: SpeechPiece;
  url: string;
  /** 0 when the engine did not say. */
  durationMs: number;
  /** Empty when the engine did not say. */
  timings: SentenceTiming[];
  /** The voice had nothing to say: heard as soon as its turn comes. */
  silent: boolean;
};

type Slot = { audio: PlayerAudio; ready: Ready | null };

/** Where the document stops: after everything, so all of it counts as read. */
function endOf(blocks: readonly Block[]): Position {
  const block = Math.max(0, blocks.length - 1);
  return { block, offset: blocks[block]?.text.length ?? 0 };
}

function charactersOf(piece: SpeechPiece): number {
  return piece.sentences.reduce((sum, { start, end }) => sum + end - start, 0);
}

/** The duration shared between the sentences, by their length. */
function sharedTimings(
  sentences: readonly Span[],
  durationMs: number,
): SentenceTiming[] {
  const total = sentences.reduce((sum, { start, end }) => sum + end - start, 0);
  let before = 0;
  return sentences.map(({ start, end }) => {
    const startMs = (before / total) * durationMs;
    before += end - start;
    return { startMs, endMs: (before / total) * durationMs };
  });
}

function samePlace(a: Position | null, b: Position | null) {
  return a?.block === b?.block && a?.offset === b?.offset;
}

const clamp = (value: number, low: number, high: number) =>
  Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : 1;

export function createReaderPlayer(deps: PlayerDeps): ReaderPlayer {
  let book: PlayerDocument | null = null;
  let voice = "";
  let speed = 1;
  let volume = 1;
  let sleep: SleepTimer | null = null;
  let sleepTimer: unknown = null;
  /** The first block of the chapter after this one. */
  let nextChapter = Infinity;

  let position: Position | null = null;
  /** The reading was started, and not stopped since. */
  let started = false;
  /** The user wants to hear it now. */
  let wanted = false;
  let finished = false;
  let failure: PlayerFailure | null = null;
  /** There was sound since the last start or jump. */
  let heard = false;
  /** There is sound, or there will be as soon as the pause ends. */
  let audible = false;
  /** Where a sound that could not be played was asked for a second time. */
  let brokenAt: Position | null = null;

  /**
   * What belongs to one run through the book. A start, a jump or a new
   * voice begins another, with a new generation: a result that comes with an
   * older one is dropped.
   */
  let generation = deps.firstGeneration ?? 1;
  let pieces: Generator<SpeechPiece> | null = null;
  /** The piece being asked for, or the next one to ask for. */
  let upcoming: SpeechPiece | null = null;
  let asking = false;
  let retryTimer: unknown = null;
  let current: Ready | null = null;
  let queue: Ready[] = [];
  let slots: Slot[] = [];
  /** The last pieces, as long as the voice had no sound for their words. */
  let unsaid: SpeechPiece[] = [];
  /** The voice said something since the last start or jump. */
  let hasSaid = false;

  function state(): PlayerState {
    if (failure && !current && !queue.length) return "error";
    if (finished) return "ended";
    if (!started) return "idle";
    if (!wanted) return "paused";
    if (current && audible) return "playing";
    return heard ? "waiting" : "preparing";
  }

  let shown: PlayerSnapshot = snapshotNow();

  function snapshotNow(): PlayerSnapshot {
    const now = state();
    return {
      state: now,
      position,
      sentence:
        book && position && now !== "ended"
          ? sentenceSpanAt(book.blocks, position, book.language)
          : null,
      failure: now === "error" ? failure : null,
      voice,
      speed,
      volume,
      sleep,
    };
  }

  /** Tells what changed, if anything did. */
  function show() {
    const next = snapshotNow();
    const same =
      next.state === shown.state &&
      samePlace(next.position, shown.position) &&
      next.sentence?.end === shown.sentence?.end &&
      next.failure === shown.failure &&
      next.voice === shown.voice &&
      next.speed === shown.speed &&
      next.volume === shown.volume &&
      next.sleep === shown.sleep;
    if (same) return;
    shown = next;
    deps.onChange(next);
  }

  // The two audio elements.

  function openSlots() {
    if (slots.length) return;
    slots = [deps.createAudio(), deps.createAudio()].map((audio) => {
      const slot: Slot = { audio, ready: null };
      const forCurrent = (run: (ready: Ready) => void) => () => {
        if (slot.ready && slot.ready === current) {
          run(slot.ready);
          show();
        }
      };
      audio.ontimeupdate = forCurrent(followTime);
      audio.onended = forCurrent(() => audio.ended && pieceOver());
      audio.onerror = forCurrent((ready) => soundFailed(ready, null));
      audio.onplaying = forCurrent(() => {
        // An event from before a pause may still come after it.
        if (audio.paused) return;
        heard = true;
        audible = true;
        // The play key of a keyboard starts the element without asking us.
        wanted = true;
      });
      audio.onpause = forCurrent(() => {
        // So does its pause key. An element also pauses when it ends.
        if (audio.paused && !audio.ended) wanted = false;
      });
      tune(audio);
      return slot;
    });
  }

  function tune(audio: PlayerAudio) {
    audio.preservesPitch = true;
    // The element goes back to the default rate with each new source.
    audio.defaultPlaybackRate = speed;
    audio.playbackRate = speed;
    audio.volume = volume;
  }

  const slotOf = (ready: Ready | null | undefined) =>
    ready ? slots.find((slot) => slot.ready === ready) : undefined;

  /** The element that holds a piece, given to it now if none does. */
  function load(ready: Ready): Slot | undefined {
    const slot = slotOf(ready) ?? slots.find((other) => !other.ready);
    if (slot && !slot.ready) {
      slot.ready = ready;
      slot.audio.src = ready.url;
      tune(slot.audio);
    }
    return slot;
  }

  /** Lets go of the audio of a piece. */
  function forget(ready: Ready) {
    const slot = slotOf(ready);
    if (slot) {
      slot.ready = null;
      slot.audio.pause();
      slot.audio.removeAttribute("src");
      slot.audio.load();
    }
    deps.revokeUrl(ready.url);
  }

  // Asking for speech.

  /** What a piece lasts, as well as can be known now. */
  function lengthMs(ready: Ready): number {
    if (ready.durationMs) return ready.durationMs;
    const seconds = slotOf(ready)?.audio.duration ?? NaN;
    return Number.isFinite(seconds)
      ? seconds * 1000
      : charactersOf(ready.piece) * MS_PER_CHARACTER;
  }

  /** How much audio is ready and not heard yet. */
  function readyMs(): number {
    const heardMs = (slotOf(current)?.audio.currentTime ?? 0) * 1000;
    const left = current ? Math.max(0, lengthMs(current) - heardMs) : 0;
    return queue.reduce((sum, ready) => sum + lengthMs(ready), left);
  }

  /** Asks for the next piece, if there is one and room for it. */
  function readAhead() {
    if (!pieces || asking || failure) return;
    upcoming ??= pieces.next().value ?? null;
    if (!upcoming) {
      if (unsaid.length && !hasSaid) cannotRead();
      return;
    }
    const ahead = readyMs();
    const more = charactersOf(upcoming) * MS_PER_CHARACTER;
    if (ahead > 0 && ahead + more > READ_AHEAD_MS) return;
    asking = true;
    void ask(upcoming, generation, true);
  }

  async function ask(piece: SpeechPiece, mine: number, mayRetry: boolean) {
    const text = book?.blocks[piece.block]?.text ?? "";
    let spoken: SpokenPiece;
    try {
      spoken = await deps.speak({
        voice,
        sentences: piece.sentences.map((span) => sentenceText(text, span)),
        generation: mine,
      });
    } catch (cause) {
      if (mine !== generation) return;
      if (mayRetry) {
        retryTimer = deps.setTimer(() => {
          retryTimer = null;
          void ask(piece, mine, false);
        }, RETRY_AFTER_MS);
        return;
      }
      asking = false;
      // What is ready is still read: the error shows once it is heard.
      failure = { kind: "speech", cause };
      if (!current && !queue.length) runOut();
      return show();
    }
    if (mine !== generation) return;
    arrived(piece, spoken);
    show();
  }

  /** Stops where the words begin that the voice has no sound for. */
  function cannotRead() {
    const isSilence = ({ piece }: Ready) => unsaid.includes(piece);
    const silences = queue.filter(isSilence);
    queue = queue.filter((ready) => !isSilence(ready));
    if (current && isSilence(current)) {
      silences.push(current);
      current = null;
    }
    silences.forEach(forget);
    upcoming = unsaid[0]!;
    failure = { kind: "language" };
    if (!current && !queue.length) runOut();
  }

  function arrived(
    piece: SpeechPiece,
    { audio, durationMs, sentences, isUnsaid }: SpokenPiece,
  ) {
    asking = false;
    upcoming = null;
    unsaid = isUnsaid ? [...unsaid, piece] : [];
    hasSaid ||= !isUnsaid;
    const characters = unsaid.reduce((sum, one) => sum + charactersOf(one), 0);
    if (characters > MOST_UNSAID_CHARACTERS) return cannotRead();
    const timed = sentences.length === piece.sentences.length;
    queue.push({
      piece,
      url: deps.createUrl(audio),
      durationMs,
      timings: timed ? sentences : [],
      silent: timed && durationMs === 0,
    });
    if (current) preload();
    else next();
    readAhead();
  }

  /** Drops the audio that is ready and the speech in progress. */
  function drop() {
    if (asking) deps.cancelSpeech(generation);
    generation += 1;
    deps.clearTimer(retryTimer);
    retryTimer = null;
    asking = false;
    pieces = null;
    upcoming = null;
    const old = current ? [current, ...queue] : queue;
    current = null;
    queue = [];
    old.forEach(forget);
    unsaid = [];
    hasSaid = false;
    failure = null;
    finished = false;
    heard = false;
    audible = false;
  }

  // Playing.

  /** Starts another run, from the sentence at a position. */
  function begin(from: Position) {
    drop();
    if (!book) return;
    const { blocks, language } = book;
    openSlots();
    position = from;
    pieces = piecesFrom(blocks, from, language, { firstPieceShort: true });
    readAhead();
    if (!asking) finish();
  }

  /** The next piece that is ready takes its turn. */
  function next() {
    do {
      if (current?.silent) forget(current);
      current = null;
      // Whether anything is left is only known once it is asked for.
      if (!queue.length) readAhead();
      current = queue.shift() ?? null;
    } while (current?.silent);
    if (!current) return runOut();
    const { block, sentences } = current.piece;
    position = { block, offset: sentences[0]!.start };
    const slot = load(current);
    if (block >= nextChapter || sleepIsDue()) rest();
    if (wanted && slot) sound(current, slot);
    preload();
  }

  /** There is no more audio: the end, an error, or a voice that is behind. */
  function runOut() {
    audible = false;
    if (!asking && !failure) return finish();
    // The highlight waits on the sentence that is not there yet.
    if (upcoming)
      position = {
        block: upcoming.block,
        offset: upcoming.sentences[0]!.start,
      };
    if (failure) {
      wanted = false;
      pieces = null;
    }
  }

  function finish() {
    finished = true;
    wanted = false;
    pieces = null;
    sleepNever();
    if (book) position = endOf(book.blocks);
  }

  /** The other element takes the piece after this one, to start at once. */
  function preload() {
    if (queue[0] && !queue[0].silent) load(queue[0]);
  }

  function sound(ready: Ready, { audio }: Slot) {
    // It broke while it was waiting for its turn: nothing would tell us again.
    if (audio.error) return soundFailed(ready, audio.error);
    audio.play().catch((cause: unknown) => {
      if (ready !== current || !wanted) return;
      const name = cause instanceof Error ? cause.name : "";
      // A pause or a new source came first: nothing is wrong.
      if (name === "AbortError") return;
      // The web view refuses a sound the user did not ask for: play again.
      if (name === "NotAllowedError") wanted = false;
      else soundFailed(ready, cause);
      show();
    });
  }

  /** Asks for a sound that could not be played again, once. */
  function soundFailed(ready: Ready, cause: unknown) {
    const { block, sentences } = ready.piece;
    const at = position ?? { block, offset: sentences[0]!.start };
    const again = !samePlace(brokenAt, at);
    if (again) {
      begin(at);
      brokenAt = at;
      return;
    }
    drop();
    brokenAt = null;
    wanted = false;
    failure = { kind: "sound", cause };
  }

  function pieceOver() {
    const over = current;
    // The next one starts first: the gap is as short as it can be.
    next();
    if (over) forget(over);
    preload();
    readAhead();
  }

  function timingsOf(ready: Ready): SentenceTiming[] {
    return ready.timings.length
      ? ready.timings
      : sharedTimings(ready.piece.sentences, lengthMs(ready));
  }

  /** Follows the sentences while a piece plays. */
  function followTime(ready: Ready) {
    const slot = slotOf(ready);
    if (!slot || !wanted) return;
    const timeMs = slot.audio.currentTime * 1000;
    const timings = timingsOf(ready);
    let index = timings.length - 1;
    while (index > 0 && timings[index]!.startMs > timeMs + ROUNDING_MS)
      index -= 1;
    const { block, sentences } = ready.piece;
    const at = { block, offset: sentences[index]!.start };
    const moved = !samePlace(at, position);
    position = at;
    if (moved && sleepIsDue()) {
      slot.audio.currentTime = timings[index]!.startMs / 1000;
      rest();
    }
    readAhead();
  }

  // The sleep timer.

  const sleepIsDue = () =>
    sleep?.kind === "minutes" && deps.now() >= sleep.endsAtMs;

  /** The sleep timer pauses the reading, at the start of a sentence. */
  function rest() {
    sleepNever();
    wanted = false;
    slotOf(current)?.audio.pause();
  }

  function sleepNever() {
    deps.clearTimer(sleepTimer);
    sleepTimer = null;
    sleep = null;
    nextChapter = Infinity;
  }

  /** "The end of the chapter" is that of the chapter at the position. */
  function findChapterEnd() {
    const here = position?.block ?? 0;
    const later = (book?.chapters ?? [])
      .map((chapter) => chapter.block)
      .filter((block) => block > here);
    nextChapter = sleep?.kind === "chapter" ? Math.min(...later) : Infinity;
  }

  // Moving.

  /**
   * Moves inside the audio that is ready, when the sentence is in it: at
   * once, and without asking for it again.
   */
  function moveInReady(to: Position): boolean {
    const ready = current ? [current, ...queue] : queue;
    const index = ready.findIndex(
      ({ piece }) =>
        piece.block === to.block &&
        piece.sentences.some(({ start }) => start === to.offset),
    );
    const target = ready[index];
    if (!target) return false;
    const sentence = target.piece.sentences.findIndex(
      ({ start }) => start === to.offset,
    );
    // A shared duration is good enough to follow, not to jump.
    if (sentence > 0 && !target.timings.length) return false;
    if (target !== current) {
      ready.slice(0, index).forEach(forget);
      queue = ready.slice(index + 1);
      current = target;
    }
    position = to;
    const slot = load(target);
    if (!slot) return false;
    slot.audio.currentTime = (target.timings[sentence]?.startMs ?? 0) / 1000;
    if (wanted) sound(target, slot);
    preload();
    readAhead();
    return true;
  }

  /** How much of the sentence at the position was heard. */
  function saidMs(): number {
    const slot = slotOf(current);
    if (!current || !slot) return 0;
    const index = current.piece.sentences.findIndex(
      ({ start }) => start === position?.offset,
    );
    const start = timingsOf(current)[index]?.startMs ?? 0;
    return slot.audio.currentTime * 1000 - start;
  }

  function moveTo(to: Position | null) {
    if (!to) return;
    if (!moveInReady(to)) {
      if (wanted) begin(to);
      else {
        // Nothing is asked for before the user wants to hear it.
        drop();
        position = to;
      }
    }
    findChapterEnd();
    show();
  }

  type Step = typeof nextSentence;
  const step = (move: Step) => () => {
    if (book && position) moveTo(move(book.blocks, position, book.language));
  };

  function sentenceStart(at: Position): Position | null {
    return book && sentenceAt(book.blocks, at, book.language);
  }

  return {
    snapshot: () => shown,

    open(opened, at) {
      drop();
      book = opened;
      started = false;
      wanted = false;
      sleepNever();
      position = sentenceStart(at) ?? endOf(opened.blocks);
      show();
    },

    close() {
      drop();
      book = null;
      position = null;
      started = false;
      wanted = false;
      sleepNever();
      show();
    },

    play(from) {
      if (!book) return;
      if (sleepIsDue()) sleepNever();
      started = true;
      wanted = true;
      const at =
        sentenceStart(from ?? position ?? { block: 0, offset: 0 }) ??
        sentenceStart({ block: 0, offset: 0 });
      const slot = slotOf(current);
      if (!at) finish();
      else if (!pieces || (from && !moveInReady(at))) begin(at);
      else if (!from && current && slot) sound(current, slot);
      if (from) findChapterEnd();
      show();
    },

    pause() {
      if (!wanted) return;
      wanted = false;
      slotOf(current)?.audio.pause();
      show();
    },

    stop() {
      drop();
      started = false;
      wanted = false;
      sleepNever();
      show();
    },

    seek: (to) => moveTo(sentenceStart(to)),
    nextSentence: step(nextSentence),
    previousSentence() {
      if (position && saidMs() > SAY_AGAIN_AFTER_MS) moveTo(position);
      else step(previousSentence)();
    },
    nextParagraph: step(nextParagraph),
    previousParagraph: step(previousParagraph),

    setSpeed(value) {
      speed = clamp(value, MIN_SPEED, MAX_SPEED);
      for (const { audio } of slots) tune(audio);
      show();
    },

    setVolume(value) {
      volume = clamp(value, 0, 1);
      for (const { audio } of slots) tune(audio);
      show();
    },

    setVoice(value) {
      if (value === voice) return;
      voice = value;
      if (position && wanted) begin(position);
      else if (!finished) drop();
      show();
    },

    setSleep(value) {
      sleepNever();
      if (value === "chapter") sleep = { kind: "chapter" };
      else if (value) {
        const ms = Math.max(0, value.minutes) * 60_000;
        sleep = { kind: "minutes", endsAtMs: deps.now() + ms };
        // While it plays, the sentence in progress is finished first. This
        // only clears a timer that ran out during a pause.
        sleepTimer = deps.setTimer(() => {
          if (!wanted) sleepNever();
          show();
        }, ms);
      }
      findChapterEnd();
      show();
    },
  };
}
