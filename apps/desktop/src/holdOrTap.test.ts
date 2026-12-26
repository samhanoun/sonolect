import { beforeEach, describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  DOUBLE_TAP_MS,
  HOLD_MS,
  createHoldOrTap,
  type TapToLock,
} from "./holdOrTap";

const KEY = "CommandOrControl+Win";

describe("one key to hold or tap", () => {
  let now = 0;
  let lock: TapToLock = "tap";
  let running = false;
  let log: string[] = [];
  let timer: { job: () => void; at: number } | undefined;
  let key = createKey();

  function createKey() {
    return createHoldOrTap({
      start: () => {
        log.push("start");
        running = true;
      },
      running: () => running,
      keep: () => log.push("keep"),
      stop: () => {
        log.push("stop");
        running = false;
      },
      discard: (heldMs) => {
        log.push(`discard ${heldMs}`);
        running = false;
      },
      tapToLock: () => lock,
      now: () => now,
      later: (job, ms) => {
        timer = { job, at: now + ms };
        return () => (timer = undefined);
      },
    });
  }

  const wait = (ms: number) => {
    now += ms;
    if (timer && timer.at <= now) {
      const { job } = timer;
      timer = undefined;
      job();
    }
  };
  const move = (state: "down" | "up" | "cancelled", shortcut = KEY) =>
    key.press(shortcut, { state, atMs: now });
  const press = (ms: number, shortcut = KEY) => {
    move("down", shortcut);
    wait(ms);
    move("up", shortcut);
  };

  beforeEach(() => {
    now = 5000;
    lock = "tap";
    running = false;
    log = [];
    timer = undefined;
    key = createKey();
  });

  it("listens while held", () => {
    press(HOLD_MS);
    assert.deepEqual(log, ["start", "stop"]);
  });

  it("goes on after a tap, until the next press is let go", () => {
    press(120);
    assert.deepEqual(log, ["start", "keep"]);
    wait(60_000);
    move("down");
    assert.deepEqual(log, ["start", "keep"], "the press may be cancelled yet");
    wait(80);
    move("up");
    assert.deepEqual(log, ["start", "keep", "stop"]);
    press(500);
    assert.deepEqual(log.slice(3), ["start", "stop"]);
  });

  it("starts again after a dictation that ended by itself", () => {
    press(120);
    running = false;
    press(400);
    assert.deepEqual(log, ["start", "keep", "start", "stop"]);
  });

  it("stops at once when taps do nothing more", () => {
    lock = "off";
    press(120);
    assert.deepEqual(log, ["start", "stop"]);
  });

  it("goes on after two taps, and drops a single one", () => {
    lock = "doubleTap";
    press(100);
    assert.deepEqual(log, ["start"]);
    wait(DOUBLE_TAP_MS - 1);
    press(100);
    wait(10_000);
    assert.deepEqual(log, ["start", "keep"], "the same dictation goes on");
    press(100);
    assert.deepEqual(log, ["start", "keep", "stop"]);

    log = [];
    press(100);
    wait(DOUBLE_TAP_MS);
    assert.deepEqual(log, ["start", "discard 100"]);
    press(800);
    assert.deepEqual(log.slice(2), ["start", "stop"], "held as usual");
  });

  it("can hold the second press of two", () => {
    lock = "doubleTap";
    press(100);
    wait(200);
    press(2000);
    assert.deepEqual(log, ["start", "stop"]);
  });

  it("throws away a press that was part of another shortcut", () => {
    move("down");
    wait(90);
    move("cancelled");
    move("up");
    assert.deepEqual(log, ["start", "discard 90"]);
  });

  it("does not end a dictation with a press that was cancelled", () => {
    press(100);
    move("down");
    wait(50);
    move("cancelled");
    assert.deepEqual(log, ["start", "keep"]);
    assert.equal(running, true);
  });

  it("listens to one of its shortcuts at a time", () => {
    move("down");
    wait(100);
    press(20, "Mouse 4");
    wait(400);
    move("up");
    assert.deepEqual(log, ["start", "stop"]);
  });

  it("gives way to a shortcut that includes its keys", () => {
    move("down");
    wait(200);
    key.interrupt();
    move("cancelled");
    assert.deepEqual(log, ["start", "discard 0"]);

    log = [];
    move("down");
    wait(1000);
    key.interrupt();
    assert.deepEqual(log, ["start"], "a dictation by then");
    move("up");
    assert.deepEqual(log, ["start", "stop"]);
  });

  it("does nothing for a dictation started otherwise", () => {
    // The key was pressed while another dictation ran: nothing started.
    key = createHoldOrTap({
      start: () => log.push("start"),
      running: () => false,
      keep: () => log.push("keep"),
      stop: () => log.push("stop"),
      discard: () => log.push("discard"),
      tapToLock: () => lock,
      now: () => now,
      later: () => () => undefined,
    });
    press(100);
    press(900);
    assert.deepEqual(log, ["start", "start"]);
  });
});
