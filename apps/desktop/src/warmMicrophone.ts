/**
 * Keeps the microphone open for a moment after a dictation, so that the next
 * one starts at once: opening a microphone takes a few tenths of a second,
 * and what is said meanwhile is lost.
 *
 * What a waiting microphone hears stays in memory, a quarter of a second at
 * most, and is overwritten again and again. It is only used when a dictation
 * starts.
 *
 * When words can start a dictation, a microphone stays open all the time that
 * nothing is recorded, for whoever listens for these words.
 */
import type { CaptureQuality } from "./captureStorage";
import {
  openPcmSource,
  prepareContext,
  type PcmSource,
} from "./liveCaptureNative";
import {
  isBluetoothMicrophone,
  openMicrophone,
  type Microphone,
  type OpenedMicrophone,
} from "./microphone";

export type Block = Parameters<Parameters<typeof openPcmSource>[1]>;

export type MicrophoneWish = {
  order: readonly Microphone[];
  quality: CaptureQuality;
  quietVoice: boolean;
};

/** An open microphone. It listens from the moment it was asked for. */
export type Ear = OpenedMicrophone & {
  /** Whether it was open already. */
  ready: boolean;
  /**
   * Hands over what was heard so far, then every block as it comes. Used in
   * the place of `openPcmSource`; closing it lets the microphone go, or keeps
   * it ready for the next dictation.
   */
  read: typeof openPcmSource;
  /** Takes nothing more in: the key was let go before anything could read. */
  pause: () => void;
  /** Goes on after a pause. */
  resume: () => void;
  /** Lets go of a microphone that nothing reads. */
  release: () => void;
};

/** Why nobody can listen while nothing is recorded, or that somebody does. */
export type StandbyState = "listening" | "bluetooth" | "noMicrophone";

/** Somebody who listens while nothing is recorded. */
export type Standby = {
  wish: () => MicrophoneWish;
  hear: (...block: Block) => void;
  state: (state: StandbyState) => void;
};

/** What a ready microphone keeps of the moment before the key was pressed. */
const LEAD_IN_MS = 250;
/** What may be said while the last dictation is still transcribed. */
const LONGEST_BACKLOG_MS = 60_000;
/**
 * A microphone that gave nothing for so long has stopped: the computer slept,
 * or the device went away without a word.
 */
const STALE_MS = 400;
/** How often a microphone that is listened to is looked after. */
const LOOK_AFTER_MS = 5_000;
/** The same for one that does not open, or gives nothing, again and again. */
const LONGEST_LOOK_AFTER_MS = 60_000;
/** Several devices come and go together. */
const SETTLES_MS = 1_000;
/** How long what was said before a dictation waits for it to begin. */
const STARTS_WITHIN_MS = 5_000;

export type KeeperParts = {
  open: (wish: MicrophoneWish) => Promise<OpenedMicrophone>;
  prepare: typeof prepareContext;
  read: typeof openPcmSource;
  /** The microphones there are, by name. */
  devices: () => Promise<string>;
  now: () => number;
  later: (job: () => void, ms: number) => () => void;
};

/** One open microphone and what it heard last. */
class Listening {
  private blocks: Block[] = [];
  private keptMs = 0;
  private limitMs = LONGEST_BACKLOG_MS;
  private reader: ((...block: Block) => void) | undefined;
  private paused = false;
  /** Hears along while it waits. */
  overhear: ((...block: Block) => void) | undefined;
  heardAt: number | undefined;
  source: PcmSource | undefined;
  private readonly openedAt: number;

  constructor(
    readonly wish: string,
    readonly opened: OpenedMicrophone,
    private readonly now: () => number,
  ) {
    this.openedAt = now();
  }

  readonly hear = (...block: Block) => {
    this.heardAt = this.now();
    if (this.paused) return;
    if (this.reader) {
      this.reader(...block);
      return;
    }
    // The audio thread may use the block again.
    this.blocks.push([block[0].slice(), block[1], block[2]]);
    this.keptMs += lengthMs(block);
    this.shorten();
    this.overhear?.(...block);
  };

  /** A dictation begins with these, and with what is said from now on. */
  startFrom(blocks: readonly Block[]) {
    this.blocks = [...blocks];
    this.keptMs = blocks.reduce((sum, block) => sum + lengthMs(block), 0);
    this.overhear = undefined;
    this.listen();
  }

  /** What a dictation was to begin with is not for the one that begins. */
  keepTheLast() {
    this.limitMs = LEAD_IN_MS;
    this.shorten();
  }

  private shorten() {
    while (this.blocks[0] && this.keptMs > this.limitMs)
      this.keptMs -= lengthMs(this.blocks.shift()!);
  }

  /** Keeps everything from now on, after the moment it kept so far. */
  listen() {
    this.limitMs = LONGEST_BACKLOG_MS;
  }

  readWith(reader: (...block: Block) => void) {
    const heard = this.blocks;
    this.blocks = [];
    this.keptMs = 0;
    for (const block of heard) reader(...block);
    this.reader = reader;
  }

  pause(paused: boolean) {
    this.paused = paused;
  }

  /** Forgets what was said, and keeps the last moment only from here on. */
  wait() {
    this.blocks = [];
    this.keptMs = 0;
    this.limitMs = LEAD_IN_MS;
    this.reader = undefined;
    this.paused = false;
    if (this.track) this.track.enabled = true;
  }

  get track(): MediaStreamTrack | undefined {
    return this.opened.stream.getAudioTracks?.()[0];
  }

  /** One that has just opened has not given anything yet. */
  works(): boolean {
    return (
      this.track?.readyState !== "ended" &&
      this.now() - (this.heardAt ?? this.openedAt) < STALE_MS
    );
  }

  shut() {
    this.opened.stream.getTracks().forEach((track) => track.stop());
    void this.source?.close().catch(() => undefined);
  }
}

export const lengthMs = ([samples, rate, channels = 1]: Block) =>
  (samples.length / channels / rate) * 1000;

export type MicrophoneKeeper = {
  /**
   * Opens the first microphone of the order that is there, or the ready one.
   * `spoken` is the dictation that `startFrom` was called for.
   */
  take: (wish: MicrophoneWish, spoken?: boolean) => Promise<Ear>;
  /** How long a microphone stays ready after a dictation. */
  keepFor: (seconds: number) => void;
  /** Lets go of the ready one: another is plugged in, or another is chosen. */
  drop: () => void;
  /** Keeps one open for somebody who listens, or no longer. */
  standBy: (standby: Standby | undefined) => void;
  /** The dictation that words start begins with these blocks. */
  startFrom: (blocks: readonly Block[]) => void;
};

/** Two wishes for the same microphone, opened in the same way. */
const nameOf = ({ order, quality, quietVoice }: MicrophoneWish) =>
  JSON.stringify([order.map(({ deviceId }) => deviceId), quality, quietVoice]);

export function createMicrophoneKeeper(parts: KeeperParts): MicrophoneKeeper {
  let ready: Listening | undefined;
  let forget = () => {};
  let holdMs = 0;
  /** Counts the changes of the devices, for a microphone that is in use. */
  let changes = 0;
  let standby: Standby | undefined;
  /** Those a recording has, and how many recordings wait for one. */
  const taken = new Set<Listening>();
  let takers = 0;
  /** One opens for who listens. A dictation meanwhile waits for it. */
  let opening: Promise<void> | undefined;
  let leaveAlone = () => {};
  /** Forgets what a dictation was to begin with. */
  let starts: (() => void) | undefined;
  /** How often in a row who listens got no sound. */
  let failures = 0;
  /** A wish that leads to a Bluetooth headset, with the devices there were. */
  let headset: { wish: string; devices: string } | undefined;
  /** Until when the last dictation keeps its microphone ready. */
  let heldUntil = 0;

  const isInUse = () => {
    // A recording in another way ends the track itself.
    for (const one of taken)
      if (one.track?.readyState === "ended") taken.delete(one);
    return takers > 0 || taken.size > 0;
  };

  /** Looks after the microphone of who listens, now or in a moment. */
  const lookAfter = (ms: number) => {
    leaveAlone();
    leaveAlone = standby ? parts.later(() => void attend(), ms) : () => {};
  };

  const letGo = () => {
    forget();
    forget = () => {};
    ready?.shut();
    ready = undefined;
  };

  /** Nothing reads the microphone any more. */
  const giveBack = (listening: Listening, changesBefore: number) => {
    taken.delete(listening);
    // In a Bluetooth headset, music sounds like a phone call until then.
    const wanted =
      (holdMs > 0 || standby) && !isBluetoothMicrophone(listening.opened.label);
    const works = listening.heardAt !== undefined && listening.works();
    if (!wanted || changes !== changesBefore || !works) listening.shut();
    else {
      letGo();
      listening.wait();
      ready = listening;
      heldUntil = parts.now() + holdMs;
      forgetLater(listening, holdMs);
    }
    if (standby) void attend();
  };

  const forgetLater = (listening: Listening, ms: number) => {
    forget();
    forget = parts.later(() => {
      if (ready === listening && !standby) letGo();
    }, ms);
  };

  const open = async (wish: MicrophoneWish, name: string) => {
    // The context is made while the microphone opens, not after it.
    const context = parts.prepare(wish.quality);
    let opened: OpenedMicrophone;
    try {
      opened = await parts.open(wish);
    } catch (error) {
      void context.then((made) => made?.discard()).catch(() => undefined);
      throw error;
    }
    const listening = new Listening(name, opened, parts.now);
    try {
      listening.source = await parts.read(
        opened.stream,
        listening.hear,
        wish.quality,
        await context,
      );
    } catch {
      // Nothing can be read here: the caller records in another way.
    }
    return listening;
  };

  /** Opens the microphone that is wished for, for who listens. */
  const openFor = async (listener: Standby, wish: MicrophoneWish) => {
    const changesBefore = changes;
    const name = nameOf(wish);
    const devices = () => parts.devices().catch(() => "");
    // Music sounds like a phone call for each time it is opened.
    if (headset?.wish === name && headset.devices === (await devices()))
      return listener.state("bluetooth");
    headset = undefined;
    const listening = await open(wish, name).catch(() => undefined);
    // Nobody listens any more, or something was plugged in meanwhile: this is
    // looked after in a moment.
    const isLate = standby !== listener || changes !== changesBefore;
    const bluetooth = isBluetoothMicrophone(listening?.opened.label ?? "");
    if (isLate || bluetooth || !listening?.source) {
      listening?.shut();
      if (isLate) return;
      if (bluetooth) headset = { wish: name, devices: await devices() };
      failures += 1;
      return listener.state(bluetooth ? "bluetooth" : "noMicrophone");
    }
    listening.wait();
    ready = listening;
    letHear(listener, listening);
  };

  /** It counts as listening once there is a sound. */
  const letHear = (listener: Standby, listening: Listening) => {
    let hears = false;
    listening.overhear = (...block) => {
      if (!hears) {
        hears = true;
        failures = 0;
        listener.state("listening");
      }
      listener.hear(...block);
    };
  };

  /** Sees to it that who listens hears the microphone that is wished for. */
  const attend = async (): Promise<void> => {
    const listener = standby;
    if (!listener) return;
    lookAfter(Math.min(LONGEST_LOOK_AFTER_MS, LOOK_AFTER_MS * 2 ** failures));
    if (opening || isInUse()) return;
    const wish = listener.wish();
    const name = nameOf(wish);
    if (ready?.wish === name && ready.works()) {
      // What is kept for a dictation that begins is for that one only.
      if (!starts && !ready.overhear) letHear(listener, ready);
      return;
    }
    if (ready && ready.heardAt === undefined) {
      failures += 1;
      listener.state("noMicrophone");
    }
    letGo();
    opening = openFor(listener, wish);
    await opening;
    opening = undefined;
    const now = standby;
    if (now && (now !== listener || nameOf(now.wish()) !== name))
      return attend();
  };

  const take = async (wish: MicrophoneWish, spoken = false): Promise<Ear> => {
    takers += 1;
    try {
      await opening;
      return await takeNow(wish, spoken);
    } finally {
      takers -= 1;
    }
  };

  const takeNow = async (
    wish: MicrophoneWish,
    spoken: boolean,
  ): Promise<Ear> => {
    const name = nameOf(wish);
    // Words wanted to start something, and a key was faster.
    if (starts && !spoken) ready?.keepTheLast();
    starts?.();
    starts = undefined;
    const waiting = ready;
    const fits = waiting?.wish === name && waiting.works();
    if (fits) {
      waiting.overhear = undefined;
      forget();
      forget = () => {};
      ready = undefined;
    } else letGo();
    const changesBefore = changes;
    const listening = fits ? waiting : await open(wish, name);
    taken.add(listening);
    listening.listen();
    if (listening.track) listening.track.enabled = true;
    let done = false;
    const release = () => {
      if (done) return;
      done = true;
      giveBack(listening, changesBefore);
    };
    return {
      ...listening.opened,
      ready: fits,
      pause: () => listening.pause(true),
      resume: () => listening.pause(false),
      release,
      read: async (_stream, onBlock) => {
        const { source } = listening;
        if (!source) throw new Error("error.micUnavailable");
        listening.readWith(onBlock);
        return {
          ...source,
          close: async () => {
            // Without a sound there is nothing to keep ready. The stream is
            // left open for a recording in another way, until `release`.
            if (listening.heardAt === undefined) await source.close();
            else release();
          },
        };
      },
    };
  };

  return {
    take,
    drop: () => {
      changes += 1;
      headset = undefined;
      letGo();
      lookAfter(SETTLES_MS);
    },
    keepFor: (seconds) => {
      holdMs = Math.max(0, seconds) * 1000;
      heldUntil = Math.min(heldUntil, parts.now() + holdMs);
      if (!holdMs && !standby) letGo();
    },
    standBy: (listener) => {
      standby = listener;
      failures = 0;
      leaveAlone();
      if (ready) ready.overhear = undefined;
      if (listener) return void attend();
      // Only a dictation that has just ended keeps it ready.
      const left = heldUntil - parts.now();
      if (ready && left > 0) forgetLater(ready, left);
      else letGo();
    },
    startFrom: (blocks) => {
      const listening = ready;
      if (!listening) return;
      starts?.();
      listening.startFrom(blocks);
      starts = parts.later(() => {
        starts = undefined;
        if (ready !== listening) return;
        listening.wait();
        void attend();
      }, STARTS_WITHIN_MS);
    },
  };
}

/** The microphone of the app. */
export const microphoneKeeper = createMicrophoneKeeper({
  open: ({ order, quality, quietVoice }) =>
    openMicrophone(order, undefined, quality, quietVoice),
  prepare: prepareContext,
  read: openPcmSource,
  devices: async () => {
    const all = await navigator.mediaDevices.enumerateDevices();
    // With the one that the system records with at the moment.
    return JSON.stringify(
      all
        .filter(({ kind }) => kind === "audioinput")
        .map(({ deviceId, label }) => [deviceId, label]),
    );
  },
  now: () => performance.now(),
  later: (job, ms) => {
    const timer = setTimeout(job, ms);
    return () => clearTimeout(timer);
  },
});

/**
 * Lets the ready microphone go when the devices change: a headset was plugged
 * in, or the system records with another one now. Returns what stops it.
 */
export function followMicrophones(
  keeper: Pick<MicrophoneKeeper, "drop"> = microphoneKeeper,
  devices:
    | Pick<MediaDevices, "addEventListener" | "removeEventListener">
    | undefined = globalThis.navigator?.mediaDevices,
): () => void {
  const changed = () => keeper.drop();
  devices?.addEventListener("devicechange", changed);
  return () => devices?.removeEventListener("devicechange", changed);
}
