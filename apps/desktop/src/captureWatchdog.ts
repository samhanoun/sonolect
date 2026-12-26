/**
 * Listens along with a dictation and says when something is wrong with it: a
 * muted or silent microphone, one that went away, or a dictation that was
 * forgotten and would record for hours.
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
};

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
  /** The microphone gives no sound any more. */
  | "gone"
  /** The computer slept in the middle of the dictation. */
  | "slept";

/** Loudness from 0 to 1 under which a block holds nothing at all. */
const NOTHING = 0.00001;
/** About -46 dB: speech at a normal distance is well above it. */
const VOICE = 0.005;
const QUIET_VOICE = 0.0012;
/** A click or a key is over sooner; blocks last 64 ms. */
const VOICE_BLOCKS = 3;
const MUTED_AFTER_MS = 2_500;
/** People think before they speak: the second time it says so again. */
const SILENT_AFTER_MS = [7_000, 20_000];
const WARNING_MS = 60_000;
/** Checks without a single block in between: three seconds. */
const GONE_CHECKS = 3;
const CHECK_MS = 1_000;
/** Timers can be late by a few seconds in a hidden window, not by this. */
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
  private over = false;

  constructor(
    private readonly limits: WatchdogLimits,
    private readonly report: (what: WatchdogReport) => void,
    now: number,
  ) {
    this.startedAt = now;
    this.lastVoiceAt = now;
    this.checkedAt = now;
    if (limits.longestMinutes > 0)
      this.endsAt = now + limits.longestMinutes * 60_000;
  }

  /** One block of sound, with its loudness from 0 to 1. */
  hear(level: number, now: number) {
    if (this.over) return;
    this.blocksSinceCheck += 1;
    if (level > NOTHING) this.heardAnything = true;
    const voice = level > (this.limits.quietVoice ? QUIET_VOICE : VOICE);
    this.voiceBlocks = voice ? this.voiceBlocks + 1 : 0;
    if (this.voiceBlocks < VOICE_BLOCKS) return;
    this.lastVoiceAt = now;
    this.heardVoice = true;
    if (this.told === "muted" || this.told === "silent") this.say("heard");
  }

  /** The user wants the dictation to go on. */
  goOn(now: number) {
    this.lastVoiceAt = now;
    this.warned = false;
    if (this.endsAt !== undefined)
      this.endsAt = now + this.limits.longestMinutes * 60_000;
  }

  /** Called about once a second. */
  check(now: number) {
    if (this.over) return;
    const slept = now - this.checkedAt > SLEPT_MS;
    this.checkedAt = now;
    if (slept) return this.end("slept");
    this.emptyChecks = this.blocksSinceCheck ? 0 : this.emptyChecks + 1;
    this.blocksSinceCheck = 0;
    if (this.emptyChecks >= GONE_CHECKS) return this.end("gone");
    if (!this.heardVoice) this.checkFirstWords(now - this.startedAt);
    this.checkEnd(now);
  }

  private checkFirstWords(waitedMs: number) {
    if (!this.heardAnything) {
      if (waitedMs >= MUTED_AFTER_MS && this.told !== "muted")
        this.say("muted");
      return;
    }
    const next = SILENT_AFTER_MS[this.silentSaid];
    if (next !== undefined && waitedMs >= next) {
      this.silentSaid += 1;
      this.say("silent");
    }
  }

  private checkEnd(now: number) {
    const { stopAfterSilence } = this.limits;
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

export type RunningWatchdog = {
  hear: (level: number) => void;
  goOn: () => void;
  stop: () => void;
};

/**
 * Watches a dictation until `stop`. The clock is the one of the wall: it goes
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
  return {
    hear: (level) => watchdog.hear(level, now()),
    goOn: () => watchdog.goOn(now()),
    stop,
  };
}
