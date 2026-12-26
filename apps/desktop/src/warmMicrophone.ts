/**
 * Keeps the microphone open for a moment after a dictation, so that the next
 * one starts at once: opening a microphone takes a few tenths of a second,
 * and what is said meanwhile is lost.
 *
 * What a waiting microphone hears stays in memory, a quarter of a second at
 * most, and is overwritten again and again. It is only used when a dictation
 * starts.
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

type Block = Parameters<Parameters<typeof openPcmSource>[1]>;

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

/** What a ready microphone keeps of the moment before the key was pressed. */
const LEAD_IN_MS = 250;
/** What may be said while the last dictation is still transcribed. */
const LONGEST_BACKLOG_MS = 60_000;
/**
 * A microphone that gave nothing for so long has stopped: the computer slept,
 * or the device went away without a word.
 */
const STALE_MS = 400;

export type KeeperParts = {
  open: (wish: MicrophoneWish) => Promise<OpenedMicrophone>;
  prepare: typeof prepareContext;
  read: typeof openPcmSource;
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
  heardAt: number | undefined;
  source: PcmSource | undefined;

  constructor(
    readonly wish: string,
    readonly opened: OpenedMicrophone,
    private readonly now: () => number,
  ) {}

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
    while (this.blocks[0] && this.keptMs > this.limitMs)
      this.keptMs -= lengthMs(this.blocks.shift()!);
  };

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

  works(): boolean {
    return (
      this.track?.readyState !== "ended" &&
      this.heardAt !== undefined &&
      this.now() - this.heardAt < STALE_MS
    );
  }

  shut() {
    this.opened.stream.getTracks().forEach((track) => track.stop());
    void this.source?.close().catch(() => undefined);
  }
}

const lengthMs = ([samples, rate, channels = 1]: Block) =>
  (samples.length / channels / rate) * 1000;

export type MicrophoneKeeper = {
  /** Opens the first microphone of the order that is there, or the ready one. */
  take: (wish: MicrophoneWish) => Promise<Ear>;
  /** How long a microphone stays ready after a dictation. */
  keepFor: (seconds: number) => void;
  /** Lets go of the ready one: another is plugged in, or another is chosen. */
  drop: () => void;
};

export function createMicrophoneKeeper(parts: KeeperParts): MicrophoneKeeper {
  let ready: Listening | undefined;
  let forget = () => {};
  let holdMs = 0;
  /** Counts the changes of the devices, for a microphone that is in use. */
  let changes = 0;

  const letGo = () => {
    forget();
    forget = () => {};
    ready?.shut();
    ready = undefined;
  };

  /** Nothing reads the microphone any more. */
  const giveBack = (listening: Listening, changesBefore: number) => {
    // In a Bluetooth headset, music sounds like a phone call until then.
    const wanted = holdMs > 0 && !isBluetoothMicrophone(listening.opened.label);
    if (!wanted || changes !== changesBefore || !listening.works()) {
      listening.shut();
      return;
    }
    letGo();
    listening.wait();
    ready = listening;
    forget = parts.later(() => {
      if (ready === listening) letGo();
    }, holdMs);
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

  const take = async (wish: MicrophoneWish): Promise<Ear> => {
    const name = JSON.stringify([
      wish.order.map(({ deviceId }) => deviceId),
      wish.quality,
      wish.quietVoice,
    ]);
    const waiting = ready;
    const fits = waiting?.wish === name && waiting.works();
    if (fits) {
      forget();
      forget = () => {};
      ready = undefined;
    } else letGo();
    const changesBefore = changes;
    const listening = fits ? waiting : await open(wish, name);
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
        if (!source) throw new Error("The microphone cannot be read.");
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
      letGo();
    },
    keepFor: (seconds) => {
      holdMs = Math.max(0, seconds) * 1000;
      if (!holdMs) letGo();
    },
  };
}

/** The microphone of the app. */
export const microphoneKeeper = createMicrophoneKeeper({
  open: ({ order, quality, quietVoice }) =>
    openMicrophone(order, undefined, quality, quietVoice),
  prepare: prepareContext,
  read: openPcmSource,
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
