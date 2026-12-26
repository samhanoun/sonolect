import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  THIS_VERSION,
  asksAboutUpdates,
  canRestart,
  isDue,
  parseUpdates,
} from "./updates";

const NOW = Date.parse("2026-11-20T10:00:00Z");
const HOUR = 60 * 60 * 1000;
const read = (path: string) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as {
    version: string;
    permissions?: unknown[];
  };

describe("updates", () => {
  it("takes only what was really chosen", () => {
    const nothing = { daily: undefined, answeredAt: undefined };
    assert.deepEqual(parseUpdates(null), nothing);
    assert.deepEqual(parseUpdates("{"), nothing);
    assert.deepEqual(parseUpdates("null"), nothing);
    assert.deepEqual(
      parseUpdates('{"daily":"yes","answeredAt":"today"}'),
      nothing,
    );
    assert.deepEqual(parseUpdates('{"daily":false,"answeredAt":5}'), {
      daily: false,
      answeredAt: 5,
    });
  });

  it("asks GitHub once a day, and only with a yes", () => {
    const due = (daily: boolean | undefined, answeredAt?: number) =>
      isDue({ daily, answeredAt }, NOW);
    assert.equal(due(undefined), false);
    assert.equal(due(false), false);
    assert.equal(due(true), true);
    assert.equal(due(true, NOW - 23 * HOUR), false);
    assert.equal(due(true, NOW - 24 * HOUR), true);
    // The clock was wrong then: it must not stop the search for years.
    assert.equal(due(true, NOW + 24 * 365 * HOUR), true);
  });

  it("asks the user once, and not before some use", () => {
    assert.equal(asksAboutUpdates({ daily: undefined }, 4), false);
    assert.equal(asksAboutUpdates({ daily: undefined }, 5), true);
    assert.equal(asksAboutUpdates({ daily: false }, 500), false);
    assert.equal(asksAboutUpdates({ daily: true }, 500), false);
  });

  it("never restarts in the middle of something", () => {
    assert.equal(canRestart(false, [], false), true);
    assert.equal(canRestart(false, [{ state: "done" }], false), true);
    assert.equal(canRestart(true, [], false), false);
    assert.equal(canRestart(false, [{ state: "working" }], false), false);
    assert.equal(canRestart(false, [{ state: "waiting" }], false), false);
    // A book that is being saved as audio.
    assert.equal(canRestart(false, [], true), false);
  });

  it("names the version of the app, and gives the page no way around it", () => {
    assert.equal(THIS_VERSION, read("../src-tauri/tauri.conf.json").version);
    // The updater is only used by the native side.
    assert.doesNotMatch(
      JSON.stringify(
        read("../src-tauri/capabilities/default.json").permissions,
      ),
      /updater/,
    );
  });
});
