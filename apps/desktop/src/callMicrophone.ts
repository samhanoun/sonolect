/**
 * The microphone during a call. It is opened again when it goes away or
 * gives nothing: a call lasts long, and a headset is plugged in or out.
 */
import type { CallMicProblem } from "./calls";
import { openPcmSource, type PcmSource } from "./liveCaptureNative";
import {
  microphoneProblem,
  openMicrophone,
  useMicOrder,
  type Microphone,
} from "./microphone";
import {
  PcmBatcher,
  PcmResampler,
  floatToPcm16,
  mixToMono,
  pcmBytes,
} from "./pcmStream";

type Devices = Pick<MediaDevices, "getUserMedia" | "enumerateDevices"> &
  Partial<Pick<MediaDevices, "addEventListener" | "removeEventListener">>;

/**
 * Takes what the loudspeakers play out of the microphone. Newer webviews can
 * do it for the sound of the whole computer ("all"); an older one takes the
 * word for a yes, and does what it can.
 */
export function withoutEcho(
  constraints: MediaStreamConstraints | undefined,
): MediaStreamConstraints {
  const audio = typeof constraints?.audio === "object" ? constraints.audio : {};
  return {
    audio: {
      ...audio,
      echoCancellation: {
        ideal: "all",
      } as unknown as ConstrainBooleanParameters,
    },
  };
}

const PROBLEM_OF = {
  micBlocked: "blocked",
  micMissing: "missing",
  micBusy: "busy",
} as const;

/** How long until the microphone is tried again. */
const AGAIN_MS = 3_000;
/** Blocks come 15 times a second: without any, the microphone hangs. */
const NO_SOUND_MS = 4_000;
/** The last words said to Sonolect may come a little after its recording. */
const ASIDE_MS = 300;
/** Pieces that may wait to be sent, half a second each. */
const MOST_WAITING = 240;

export type CallMicrophone = {
  /** Tries again at once, after the user did something about a problem. */
  retry: () => void;
  /** Sends what is left and closes the microphone. */
  stop: () => Promise<void>;
};

export type CallMicrophoneOptions = {
  send: (pcm: Uint8Array) => Promise<void>;
  /** Without a problem, the microphone is heard. */
  onProblem: (problem: CallMicProblem | undefined) => void;
  /** The recorder takes no more. */
  onRefused: (message: string) => void;
  onOpened?: (label: string) => void;
  /**
   * Whether the user speaks to Sonolect and not to the others: a dictation, or
   * a question of which nothing is to be kept. The call has silence there, so
   * that its times stay right.
   */
  isAside?: () => boolean;
  devices?: Devices | undefined;
  order?: () => readonly Microphone[];
  /** Hears when the user chooses another microphone, until it is stopped. */
  followChoice?: (chosen: () => void) => () => void;
  open?: typeof openPcmSource;
  againMs?: number;
  noSoundMs?: number;
};

/** The one the user wants most: the others only stand in for it. */
const followChoiceInSettings = (chosen: () => void) =>
  useMicOrder.subscribe((now, before) => {
    if (now.order[0]?.deviceId !== before.order[0]?.deviceId) chosen();
  });

export function startCallMicrophone({
  send,
  onProblem,
  onRefused,
  onOpened,
  isAside = () => false,
  devices = globalThis.navigator?.mediaDevices,
  order = () => useMicOrder.getState().order,
  followChoice = followChoiceInSettings,
  open = openPcmSource,
  againMs = AGAIN_MS,
  noSoundMs = NO_SOUND_MS,
}: CallMicrophoneOptions): CallMicrophone {
  let over = false;
  let refused = false;
  let waiting = 0;
  let queue = Promise.resolve();
  let resampler: PcmResampler | undefined;
  const batcher = new PcmBatcher();
  let stream: MediaStream | undefined;
  let source: PcmSource | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Each attempt has a number: what an older one still says is ignored. */
  let attempt = 0;
  let problem: CallMicProblem | undefined;
  let asideUntil = 0;

  const tell = (next: CallMicProblem | undefined) => {
    if (next === problem) return;
    problem = next;
    onProblem(next);
  };
  const push = (piece: Int16Array) => {
    if (refused) return;
    if (waiting >= MOST_WAITING) return;
    waiting += 1;
    queue = queue.then(async () => {
      try {
        if (!refused) await send(pcmBytes(piece));
      } catch (error) {
        refused = true;
        onRefused(error instanceof Error ? error.message : String(error));
      } finally {
        waiting -= 1;
      }
    });
  };
  const close = async () => {
    clearTimeout(timer);
    const [oldStream, oldSource] = [stream, source];
    stream = undefined;
    source = undefined;
    await oldSource?.close().catch(() => undefined);
    oldStream?.getTracks().forEach((track) => track.stop());
  };
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void begin(), againMs);
  };
  const begin = async () => {
    if (over || refused) return;
    const mine = ++attempt;
    const current = () => mine === attempt && !over;
    await close();
    if (!current()) return;
    if (!devices?.getUserMedia) return tell("missing");
    try {
      const opened = await openMicrophone(order(), {
        getUserMedia: (constraints) =>
          devices.getUserMedia(withoutEcho(constraints)),
        enumerateDevices: () => devices.enumerateDevices(),
      });
      if (!current()) {
        opened.stream.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = opened.stream;
      const track = opened.stream.getAudioTracks()[0];
      const watch = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (!current()) return;
          tell("failed");
          void begin();
        }, noSoundMs);
      };
      track?.addEventListener("ended", () => {
        if (!current()) return;
        tell("gone");
        void begin();
      });
      // The switch of a headset, or the one in the system.
      track?.addEventListener("mute", () => current() && tell("muted"));
      track?.addEventListener("unmute", () => current() && tell(undefined));
      let heard = false;
      const opening = await open(opened.stream, (block, rate, channels = 1) => {
        if (!current()) return;
        if (!heard) {
          heard = true;
          tell(track?.muted ? "muted" : undefined);
        }
        watch();
        if (resampler?.sourceRate !== rate) resampler = new PcmResampler(rate);
        const mono = mixToMono(block, channels);
        if (isAside()) asideUntil = performance.now() + ASIDE_MS;
        const heardHere =
          performance.now() < asideUntil ? new Float32Array(mono.length) : mono;
        batcher.push(floatToPcm16(resampler.push(heardHere))).forEach(push);
      });
      if (!current()) return void opening.close().catch(() => undefined);
      source = opening;
      onOpened?.(opened.label);
      if (!heard) watch();
    } catch (error) {
      if (!current()) return;
      const why = microphoneProblem(error);
      tell(why ? PROBLEM_OF[why] : "failed");
      // Asking again for one that is not allowed changes nothing.
      if (why !== "micBlocked") later();
    }
  };
  const changed = () => {
    if (problem && problem !== "muted") void begin();
  };
  devices?.addEventListener?.("devicechange", changed);
  const forgetChoice = followChoice(() => void begin());
  void begin();

  return {
    retry: () => void begin(),
    stop: async () => {
      if (!over) {
        forgetChoice();
        devices?.removeEventListener?.("devicechange", changed);
        clearTimeout(timer);
        // The last blocks still count, so it is over only after them.
        if (source?.flush)
          await Promise.race([
            source.flush().catch(() => undefined),
            new Promise<void>((resolve) => setTimeout(resolve, 100)),
          ]);
        over = true;
        void close();
        const rest = batcher.flush();
        if (rest) push(rest);
      }
      await queue;
    },
  };
}
