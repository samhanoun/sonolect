/**
 * Listens along with whoever speaks into the microphone and says when
 * something is wrong: a muted or silent microphone, one that went away, or a
 * dictation that was forgotten and would record for hours.
 *
 * It only tells. What happens then is up to the caller.
 */

export type WatchdogLimits = {
  /** Whispered words count as a voice too. */
  quietVoice: boolean;
  /** Ends a dictation after so many seconds without a voice; 0 for never. */
  stopAfterSilence: number;
  /** Ends it after so many minutes in any case; 0 for never. */
  longestMinutes: number;
  /** Words started it, so that a pause ends it. */
  handsFree?: HandsFree | undefined;
};

/** A recording that nobody ends with a key. */
export type HandsFree = {
  /** The pause that ends it, in seconds. */
  pause: number;
  /** How loud it is there while nobody speaks, from 0 to 1. */
  noise: number;
};

/** One of the Studio lasts, and may be silent, as long as it likes. */
export const limitsFor = (
  dictation: boolean,
  settings: {
    quietVoice: boolean;
    stopAfterSilence: number;
    longestDictation: number;
  },
  handsFree?: HandsFree,
): WatchdogLimits => ({
  quietVoice: settings.quietVoice,
  stopAfterSilence: dictation && !handsFree ? settings.stopAfterSilence : 0,
  longestMinutes: dictation || handsFree ? settings.longestDictation : 0,
  ...(handsFree ? { handsFree } : {}),
});

export type WatchdogReport =
  /** The microphone gives nothing at all: its switch is off, most likely. */
  | "muted"
  /** It works, but no voice was heard so far. */
  | "silent"
  /** A voice is heard now, after one of the two above. */
  | "heard"
  /** The dictation ends in a minute, unless the user wants it to go on. */
  | "endsSoon"
  /** Nobody has spoken for as long as the user allows. */
  | "stopSilence"
  | "stopLength"
  /** What was said without a key is over. */
  | "stopPause"
  /** Nothing came after the words that started it. */
  | "stopNothing"
  /** The microphone gives no sound any more. */
  | "gone"
  /** The computer slept in the middle of the dictation. */
  | "slept";

/** Loudness from 0 to 1 under which a block holds nothing at all. */
const NOTHING = 0.00001;
/** About -46 dB: speech at a normal distance is well above it. */
const VOICE = 0.005;
const QUIET_VOICE = 0.0012;
/** A syllable stands out of the quiet around it: a fan hums all the time. */
const SYLLABLE = 2;
/** A third of a second of such syllables is no accident. */
const SOFT_BLOCKS = 5;
/** A click or a key is over sooner; blocks last 64 ms. */
const VOICE_BLOCKS = 3;
const MUTED_AFTER_MS = 2_500;
/** A microphone that worked and gives nothing at all since then. */
const MUTED_LATER_MS = 10_000;
/**
 * Some microphones cut off the noise between sentences themselves: one that
 * came back by itself before has to be still for longer. After it was called
 * muted once, only the system is believed: every long pause would say so.
 */
const CUTS_OFF_MS = 1_000;
const MUTED_AGAIN_MS = 60_000;
/** People think before they speak: the second time it says so again. */
const SILENT_AFTER_MS = [7_000, 20_000];
const WARNING_MS = 60_000;
/** Somebody who has just said the words thinks about what to say. */
const FIRST_WORDS_MS = 6_000;
/** How far a voice stands out of the noise around. */
const STANDS_OUT = 3;
/** Checks without a single block in between: three seconds. */
const GONE_CHECKS = 3;
const CHECK_MS = 1_000;
/**
 * Nothing at all happened for so long. A hidden window has its timers once a
 * minute at times, but the sound of the microphone keeps coming.
 */
const SLEPT_MS = 45_000;

export class CaptureWatchdog {
  private readonly startedAt: number;
  private lastVoiceAt: number;
  private voiceBlocks = 0;
  private heardVoice = false;
  private heardAnything = false;
  private told: WatchdogReport | undefined;
  private silentSaid = 0;
  private endsAt: number | undefined;
  private warned = false;
  private blocksSinceCheck = 0;
  private emptyChecks = 0;
  private checkedAt: number;
  private heardAt: number;
  /** Since when it gives nothing at all, and whether it does so in pauses. */
  private nothingSince: number | undefined;
  private cutsOff = false;
  private calledMuted = false;
  /** Since when the system says that it is muted. */
  private mutedSince: number | undefined;
  private over = false;
  /** The quietest moment so far, and how long something soft stood out. */
  private quietest = 1;
  private softBlocks = 0;

  constructor(
    private readonly limits: WatchdogLimits,
    private readonly report: (what: WatchdogReport) => void,
    now: number,
  ) {
    this.startedAt = now;
    this.lastVoiceAt = now;
    this.checkedAt = now;
    this.heardAt = now;
    if (limits.longestMinutes > 0)
      this.endsAt = now + limits.longestMinutes * 60_000;
  }

  /** One block of sound, with its loudness from 0 to 1. */
  hear(level: number, now: number) {
    if (this.over) return;
    if (this.isLate(now)) return this.end("slept");
    this.heardAt = now;
    this.blocksSinceCheck += 1;
    if (level > NOTHING) {
      this.heardAnything = true;
      if (now - (this.nothingSince ?? now) >= CUTS_OFF_MS) this.cutsOff = true;
      this.nothingSince = undefined;
      this.quietest = Math.min(this.quietest, level);
      if (level > Math.max(QUIET_VOICE, this.quietest * SYLLABLE))
        this.softBlocks += 1;
    } else this.nothingSince ??= now;
    // The timer of a hidden window can be slow.
    if (now - this.checkedAt >= 2 * CHECK_MS) this.check(now);
    const { quietVoice, handsFree } = this.limits;
    const least = quietVoice ? QUIET_VOICE : VOICE;
    const voice = level > Math.max(least, (handsFree?.noise ?? 0) * STANDS_OUT);
    this.voiceBlocks = voice ? this.voiceBlocks + 1 : 0;
    if (this.voiceBlocks < VOICE_BLOCKS) return;
    this.lastVoiceAt = now;
    this.heardVoice = true;
    if (this.told === "muted" || this.told === "silent") this.say("heard");
  }

  /** Whether somebody whispered, and never spoke up. */
  get spokeSoftly(): boolean {
    return !this.heardVoice && this.softBlocks >= SOFT_BLOCKS;
  }

  /** The user wants the dictation to go on. */
  goOn(now: number) {
    this.lastVoiceAt = now;
    this.warned = false;
    if (this.endsAt !== undefined)
      this.endsAt = now + this.limits.longestMinutes * 60_000;
  }

  /** The microphone was unplugged, or taken away. */
  gone() {
    if (!this.over) this.end("gone");
  }

  /** The system says that it is muted, or no longer. */
  muted(on: boolean, now: number) {
    if (on) this.mutedSince ??= now;
    else this.mutedSince = undefined;
  }

  private isLate(now: number) {
    return now - Math.max(this.checkedAt, this.heardAt) > SLEPT_MS;
  }

  /** Called about once a second. */
  check(now: number) {
    if (this.over) return;
    const slept = this.isLate(now);
    this.checkedAt = now;
    if (slept) return this.end("slept");
    this.emptyChecks = this.blocksSinceCheck ? 0 : this.emptyChecks + 1;
    this.blocksSinceCheck = 0;
    if (this.emptyChecks >= GONE_CHECKS) return this.end("gone");
    const bySystem = now - (this.mutedSince ?? now) >= MUTED_AFTER_MS;
    if (bySystem || this.givesNothing(now)) {
      if (this.told !== "muted") this.say("muted");
      if (!bySystem) this.calledMuted = true;
    } else if (this.heardAnything && !this.heardVoice)
      this.checkFirstWords(now - this.startedAt);
    this.checkEnd(now);
  }

  /** Not a sound for so long that somebody must have muted it. */
  private givesNothing(now: number) {
    if (this.calledMuted && this.told !== "muted") return false;
    if (!this.heardAnything) return now - this.startedAt >= MUTED_AFTER_MS;
    const patience = this.cutsOff ? MUTED_AGAIN_MS : MUTED_LATER_MS;
    return now - (this.nothingSince ?? now) >= patience;
  }

  private checkFirstWords(waitedMs: number) {
    const next = SILENT_AFTER_MS[this.silentSaid];
    if (next !== undefined && waitedMs >= next) {
      this.silentSaid += 1;
      this.say("silent");
    }
  }

  private checkEnd(now: number) {
    const { stopAfterSilence, handsFree } = this.limits;
    if (handsFree) {
      const silentMs = now - this.lastVoiceAt;
      if (this.heardVoice && silentMs >= handsFree.pause * 1000)
        return this.end("stopPause");
      if (!this.heardVoice && silentMs >= FIRST_WORDS_MS)
        return this.end("stopNothing");
    }
    const silenceEndsAt =
      stopAfterSilence > 0
        ? this.lastVoiceAt + stopAfterSilence * 1000
        : Number.POSITIVE_INFINITY;
    const lengthEndsAt = this.endsAt ?? Number.POSITIVE_INFINITY;
    if (now >= silenceEndsAt) return this.end("stopSilence");
    if (now >= lengthEndsAt) return this.end("stopLength");
    // Only the time limit comes as a surprise to somebody who is speaking.
    if (!this.warned && lengthEndsAt - now <= WARNING_MS) {
      this.warned = true;
      this.say("endsSoon");
    }
  }

  private say(what: WatchdogReport) {
    this.told = what;
    this.report(what);
  }

  private end(what: WatchdogReport) {
    this.over = true;
    this.report(what);
  }
}

/** What a microphone tells about itself. */
export type WatchedTrack = Pick<
  MediaStreamTrack,
  "readyState" | "muted" | "addEventListener" | "removeEventListener"
>;

export type RunningWatchdog = {
  hear: (level: number) => void;
  /** Listens to what the microphone says about itself too. */
  follow: (track: WatchedTrack | undefined) => void;
  goOn: () => void;
  spokeSoftly: () => boolean;
  stop: () => void;
};

/**
 * Watches a recording until `stop`. The clock is the one of the wall: it goes
 * on while the computer sleeps, which is how a sleep is noticed.
 */
export function watchCapture(
  limits: WatchdogLimits,
  report: (what: WatchdogReport) => void,
  now: () => number = Date.now,
  every: (job: () => void, ms: number) => () => void = (job, ms) => {
    const timer = setInterval(job, ms);
    return () => clearInterval(timer);
  },
): RunningWatchdog {
  const watchdog = new CaptureWatchdog(limits, report, now());
  const stop = every(() => watchdog.check(now()), CHECK_MS);
  let leave = () => {};
  return {
    hear: (level) => watchdog.hear(level, now()),
    follow: (track) => {
      leave();
      leave = track ? listenTo(track, watchdog, now) : () => {};
    },
    goOn: () => watchdog.goOn(now()),
    spokeSoftly: () => watchdog.spokeSoftly,
    stop: () => {
      leave();
      stop();
    },
  };
}

/**
 * An unplugged microphone goes on as silence for a page: only its track says
 * that it ended. One that we end ourselves says nothing.
 */
function listenTo(
  track: WatchedTrack,
  watchdog: CaptureWatchdog,
  now: () => number,
): () => void {
  const ended = () => watchdog.gone();
  const muted = () => watchdog.muted(track.muted, now());
  if (track.readyState === "ended") ended();
  muted();
  track.addEventListener("ended", ended);
  track.addEventListener("mute", muted);
  track.addEventListener("unmute", muted);
  return () => {
    track.removeEventListener("ended", ended);
    track.removeEventListener("mute", muted);
    track.removeEventListener("unmute", muted);
  };
}
