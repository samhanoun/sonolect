import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  CaptureWatchdog,
  limitsFor,
  watchCapture,
  type WatchdogLimits,
  type WatchdogReport,
} from "./captureWatchdog";

const SPEECH = 0.05;
const ROOM = 0.001;

function dictation(limits: Partial<WatchdogLimits> = {}) {
  const reports: WatchdogReport[] = [];
  let clock = 0;
  const watchdog = new CaptureWatchdog(
    { quietVoice: false, stopAfterSilence: 0, longestMinutes: 0, ...limits },
    (report) => reports.push(report),
    0,
  );
  return {
    reports,
    watchdog,
    /** Seconds with this loudness, or without a single block. */
    pass(seconds: number, level?: number) {
      for (let second = 0; second < seconds; second += 1) {
        for (let block = 0; block < 15; block += 1)
          if (level !== undefined) watchdog.hear(level, clock + block * 64);
        clock += 1000;
        watchdog.check(clock);
      }
    },
    sleep: (seconds: number) => void (clock += seconds * 1000),
    now: () => clock,
  };
}

describe("the watchdog of a dictation", () => {
  it("says nothing about one that goes well, pauses included", () => {
    const { reports, pass } = dictation({ stopAfterSilence: 120 });
    pass(3, SPEECH);
    pass(60, ROOM);
    pass(3, SPEECH);
    pass(119, ROOM);
    assert.deepEqual(reports, []);
  });

  it("tells a muted microphone from a silent one, and takes it back", () => {
    const muted = dictation();
    muted.pass(2, 0);
    assert.deepEqual(muted.reports, []);
    muted.pass(8, 0);
    assert.deepEqual(muted.reports, ["muted"], "once");
    muted.pass(1, SPEECH);
    assert.deepEqual(muted.reports, ["muted", "heard"]);

    const silent = dictation();
    silent.pass(6, ROOM);
    assert.deepEqual(silent.reports, []);
    silent.pass(60, ROOM);
    assert.deepEqual(silent.reports, ["silent", "silent"], "twice at most");
  });

  it("takes no click for a voice, and a whisper only where it is expected", () => {
    const clicks = dictation();
    for (let second = 0; second < 8; second += 1) {
      clicks.watchdog.hear(0.3, clicks.now());
      clicks.pass(1, ROOM);
    }
    assert.deepEqual(clicks.reports, ["silent"]);
    for (const quietVoice of [true, false]) {
      const whisper = dictation({ quietVoice });
      whisper.pass(8, 0.002);
      assert.deepEqual(whisper.reports, quietVoice ? [] : ["silent"]);
    }
  });

  it("knows a whisper from a voice, from a fan and from an empty room", () => {
    const softly = (parts: [seconds: number, level: number][]) => {
      const { watchdog, pass } = dictation();
      for (const [seconds, level] of parts) pass(seconds, level);
      return watchdog.spokeSoftly;
    };
    assert.equal(
      softly([
        [1, 0.0004],
        [1, 0.003],
      ]),
      true,
    );
    assert.equal(softly([[5, 0.0004]]), false, "an empty room");
    assert.equal(softly([[5, 0.003]]), false, "a fan");
    assert.equal(
      softly([
        [1, 0.0004],
        [1, 0.003],
        [1, SPEECH],
      ]),
      false,
      "somebody who began softly",
    );
  });

  it("ends a forgotten dictation after the silence that is allowed", () => {
    const { reports, pass } = dictation({ stopAfterSilence: 60 });
    pass(2, SPEECH);
    pass(58, ROOM);
    assert.deepEqual(reports, []);
    pass(30, ROOM);
    assert.deepEqual(reports, ["stopSilence"], "and says nothing after that");
  });

  it("ends after a pause what words have started, and soon when nothing follows", () => {
    const handsFree = { pause: 3, noise: ROOM };
    const spoken = dictation({ handsFree });
    spoken.pass(5, ROOM);
    spoken.pass(2, SPEECH);
    spoken.pass(2, ROOM);
    spoken.pass(4, SPEECH);
    spoken.pass(2, ROOM);
    assert.deepEqual(spoken.reports, []);
    spoken.pass(2, ROOM);
    assert.deepEqual(spoken.reports, ["stopPause"]);

    const nothing = dictation({ handsFree });
    nothing.pass(7, ROOM);
    assert.deepEqual(nothing.reports, ["stopNothing"]);

    // Beside a loud fan, the fan is no voice.
    for (const noise of [0.006, ROOM]) {
      const beside = dictation({ handsFree: { pause: 3, noise } });
      beside.pass(2, SPEECH);
      beside.pass(5, 0.007);
      assert.equal(beside.reports.length, noise === ROOM ? 0 : 1);
    }

    const settings = {
      quietVoice: false,
      stopAfterSilence: 60,
      longestDictation: 30,
    };
    for (const isDictation of [true, false])
      assert.deepEqual(limitsFor(isDictation, settings, handsFree), {
        quietVoice: false,
        stopAfterSilence: 0,
        longestMinutes: 30,
        handsFree,
      });
  });

  it("warns a minute before the time limit, which the user can move", () => {
    const { reports, pass, watchdog, now } = dictation({ longestMinutes: 10 });
    pass(9 * 60, SPEECH);
    assert.deepEqual(reports, ["endsSoon"]);
    watchdog.goOn(now());
    pass(9 * 60 - 1, SPEECH);
    assert.deepEqual(reports, ["endsSoon"]);
    pass(61, SPEECH);
    assert.deepEqual(reports, ["endsSoon", "endsSoon", "stopLength"]);
  });

  it("notices a microphone that is muted later on", () => {
    const { reports, pass } = dictation();
    pass(5, SPEECH);
    pass(9, 0);
    assert.deepEqual(reports, []);
    pass(30, 0);
    assert.deepEqual(reports, ["muted"], "once");
    pass(1, SPEECH);
    assert.deepEqual(reports, ["muted", "heard"]);
  });

  it("knows a microphone that cuts off the noise in every pause", () => {
    const { reports, pass } = dictation();
    pass(5, SPEECH);
    pass(3, 0);
    pass(5, SPEECH);
    pass(50, 0);
    pass(5, SPEECH);
    assert.deepEqual(reports, []);
    pass(70, 0);
    assert.deepEqual(reports, ["muted"]);
  });

  it("says only once that such a microphone is muted, unless the system does", () => {
    const { reports, pass, watchdog, now } = dictation();
    pass(5, SPEECH);
    // The first pause is a long one: nothing tells it from a switch yet.
    pass(12, 0);
    pass(5, SPEECH);
    assert.deepEqual(reports, ["muted", "heard"]);
    for (let pause = 0; pause < 3; pause += 1) {
      pass(90, 0);
      pass(5, SPEECH);
    }
    assert.deepEqual(reports, ["muted", "heard"], "it came back by itself");
    watchdog.muted(true, now());
    pass(5, 0);
    assert.deepEqual(reports, ["muted", "heard", "muted"]);
  });

  it("lets a recording of the Studio last, and hears a quiet voice there too", () => {
    const settings = {
      quietVoice: true,
      stopAfterSilence: 60,
      longestDictation: 10,
      tailMs: 0,
    };
    assert.deepEqual(limitsFor(true, settings), {
      quietVoice: true,
      stopAfterSilence: 60,
      longestMinutes: 10,
    });
    assert.deepEqual(limitsFor(false, settings), {
      quietVoice: true,
      stopAfterSilence: 0,
      longestMinutes: 0,
    });
  });

  it("believes the system that says it is muted", () => {
    const { reports, pass, watchdog, now } = dictation();
    pass(5, SPEECH);
    watchdog.muted(true, now());
    pass(1, ROOM);
    watchdog.muted(false, now());
    pass(5, ROOM);
    assert.deepEqual(reports, [], "a moment is no reason to worry");
    watchdog.muted(true, now());
    pass(5, ROOM);
    assert.deepEqual(reports, ["muted"]);
  });

  it("takes the slow timer of a hidden window for no sleep", () => {
    const reports: WatchdogReport[] = [];
    const watchdog = new CaptureWatchdog(
      { quietVoice: false, stopAfterSilence: 0, longestMinutes: 0 },
      (report) => reports.push(report),
      0,
    );
    for (let ms = 0; ms < 600_000; ms += 64) {
      watchdog.hear(SPEECH, ms);
      if (ms % 60_032 === 0) watchdog.check(ms);
    }
    assert.deepEqual(reports, []);
    for (let ms = 600_000; ms < 620_000; ms += 64) watchdog.hear(0, ms);
    assert.deepEqual(reports, ["muted"], "and it is still watched");
  });

  it("notices a microphone that went away, and a computer that slept", () => {
    const gone = dictation();
    gone.pass(2, SPEECH);
    gone.pass(2);
    assert.deepEqual(gone.reports, []);
    gone.pass(5);
    assert.deepEqual(gone.reports, ["gone"]);

    const slept = dictation();
    slept.pass(2, SPEECH);
    slept.sleep(3600);
    slept.pass(3, SPEECH);
    assert.deepEqual(slept.reports, ["slept"]);
  });

  it("runs with a clock of its own until it is stopped", () => {
    let check = () => {};
    let stopped = false;
    let clock = 0;
    const reports: WatchdogReport[] = [];
    const watching = watchCapture(
      { quietVoice: false, stopAfterSilence: 0, longestMinutes: 0 },
      (report) => reports.push(report),
      () => clock,
      (job) => {
        check = job;
        return () => void (stopped = true);
      },
    );
    for (clock = 1000; clock <= 3000; clock += 1000) {
      watching.hear(0);
      check();
    }
    assert.deepEqual(reports, ["muted"]);
    watching.stop();
    assert.equal(stopped, true);
  });

  it("hears at once from a microphone that was unplugged, and only then", () => {
    const track = Object.assign(new EventTarget(), {
      readyState: "live" as MediaStreamTrackState,
      muted: false,
    });
    const watch = () => {
      const reports: WatchdogReport[] = [];
      const watching = watchCapture(
        { quietVoice: false, stopAfterSilence: 0, longestMinutes: 0 },
        (report) => reports.push(report),
        () => 0,
        () => () => {},
      );
      watching.follow(track);
      return { reports, watching };
    };
    const over = watch();
    over.watching.stop();
    const { reports } = watch();
    track.dispatchEvent(new Event("ended"));
    track.dispatchEvent(new Event("ended"));
    assert.deepEqual(reports, ["gone"]);
    assert.deepEqual(over.reports, [], "this one had ended before");
    track.readyState = "ended";
    assert.deepEqual(watch().reports, ["gone"], "it was gone already");
  });
});
