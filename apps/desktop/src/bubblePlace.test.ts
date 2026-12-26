import { strict as assert } from "node:assert";
import { afterEach, describe, it, mock } from "node:test";
import {
  HIDE_MS,
  hideBubbleForAnHour,
  showBubbleAgain,
  useBubblePlace,
} from "./bubblePlace";

describe("bubble: put away for an hour", () => {
  afterEach(() => {
    showBubbleAgain();
    mock.timers.reset();
  });

  it("comes back by itself", () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    hideBubbleForAnHour(1000);
    assert.equal(useBubblePlace.getState().hiddenUntil, 1000 + HIDE_MS);
    mock.timers.tick(HIDE_MS - 1);
    // Asked again: the hour starts again.
    hideBubbleForAnHour(1000 + HIDE_MS);
    mock.timers.tick(HIDE_MS - 1);
    assert.ok(useBubblePlace.getState().hiddenUntil);
    mock.timers.tick(1);
    assert.equal(useBubblePlace.getState().hiddenUntil, undefined);
  });

  it("is not told twice that it is there", () => {
    let told = 0;
    const stop = useBubblePlace.subscribe(() => (told += 1));
    showBubbleAgain();
    assert.equal(told, 0);
    hideBubbleForAnHour();
    showBubbleAgain();
    showBubbleAgain();
    stop();
    assert.equal(told, 2);
  });
});
