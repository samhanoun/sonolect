import { strict as assert } from "node:assert";
import { after, before, beforeEach, describe, it } from "node:test";
import { whereItFailed } from "./diagnostics";
import { clearNotice, showNotice } from "./dictationNotices";
import { nativeProviderCall } from "./providerSettings";
import { useDesktopStore } from "./store/appStore";
import { watchProblems } from "./watchProblems";

const SAID = "Ada Lovelace meets the bank";
const noted: unknown[] = [];
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe("the log: what the page tells", () => {
  const page = new EventTarget();
  let stop = () => {};

  before(() => {
    const globals = globalThis as unknown as Record<string, unknown>;
    globals.window = globalThis;
    globals.__TAURI_INTERNALS__ = {
      invoke: async (command: string, args: unknown) => {
        if (command !== "diagnostics_note")
          throw "Cannot save recording: disk is full";
        noted.push(args);
      },
    };
    stop = watchProblems(page);
  });
  after(() => stop());
  beforeEach(() => void (noted.length = 0));

  it("names the place and the kind of an error, not what it says", () => {
    const error = new TypeError(`${SAID} notes.js:1:2`);
    error.stack = `TypeError: ${error.message}
    at write (http://tauri.localhost/assets/index-Ab_1-x.js:12:3456)
    at http://tauri.localhost/assets/other.js:1:1`;
    assert.deepEqual(whereItFailed(error), {
      place: "index-Ab_1-x.js:12:3456",
      kind: "TypeError",
    });
    // As WebKit writes it, and as the dev server does.
    error.stack = "write@tauri://localhost/src/store/appStore.ts?t=17:3:4";
    assert.equal(whereItFailed(error).place, "appStore.ts:3:4");
    error.stack = `at ${"long".repeat(20)}.js:1:2`;
    assert.equal(whereItFailed(error).place.length, 48);
    for (const thrown of [SAID, undefined, { message: SAID }])
      assert.deepEqual(whereItFailed(thrown), {
        place: "page",
        kind: "unknown",
      });
    const own = new Error("");
    own.name = SAID;
    assert.equal(whereItFailed(own).kind, "unknown");
  });

  it("hears of errors that nobody caught", async () => {
    page.dispatchEvent(
      Object.assign(new Event("error"), { error: new RangeError(SAID) }),
    );
    page.dispatchEvent(
      Object.assign(new Event("unhandledrejection"), { reason: SAID }),
    );
    await settle();
    assert.equal(noted.length, 2);
    assert.ok(!JSON.stringify(noted).includes("Ada"));
    assert.match(JSON.stringify(noted[0]), /RangeError/);
  });

  it("notes the command that failed, once", async () => {
    await assert.rejects(nativeProviderCall("read_local_capture"));
    await settle();
    assert.deepEqual(noted, [
      {
        place: "read_local_capture",
        error: "Cannot save recording: disk is full",
      },
    ]);
  });

  it("says why a dictation did not work", async () => {
    showNotice("micOther", { name: SAID });
    showNotice("micBusy", { name: SAID });
    clearNotice();
    useDesktopStore.setState({ voiceError: "error.recordingError" });
    useDesktopStore.setState({ voiceError: SAID });
    useDesktopStore.setState({ voiceError: undefined });
    await settle();
    assert.deepEqual(noted, [
      { place: "dictation", error: "micBusy" },
      { place: "dictation", error: "recordingError" },
    ]);
  });
});
