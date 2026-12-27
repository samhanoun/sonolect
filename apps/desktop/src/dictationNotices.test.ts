import { strict as assert } from "node:assert";
import { beforeEach, describe, it } from "node:test";
import {
  clearNotice,
  doNoticeAction,
  noticeActionLabel,
  noticeFromWatchdog,
  noticeInBar,
  noticeText,
  showNotice,
  useDictationNotice,
} from "./dictationNotices";

const shown = () => useDictationNotice.getState().notice?.code;
type Call = NonNullable<Parameters<typeof doNoticeAction>[2]>;

describe("what the user is told about a dictation", () => {
  beforeEach(() => clearNotice());

  it("is one thing at a time, with the step that helps", () => {
    showNotice("silent");
    const notice = showNotice("noModel");
    assert.equal(shown(), "noModel");
    assert.equal(notice.tone, "problem");
    assert.equal(notice.action, "getModel");
    assert.ok(noticeText(notice));
    assert.ok(noticeActionLabel(notice));
    assert.equal(noticeActionLabel(showNotice("slept")), undefined);
  });

  it("goes only when it is the one that is meant", () => {
    showNotice("micOther", { name: "Desk microphone" });
    clearNotice("muted", "silent");
    assert.equal(shown(), "micOther");
    clearNotice("micOther");
    assert.equal(shown(), undefined);
  });

  it("follows the watchdog, and tells when the dictation ends", () => {
    assert.equal(noticeFromWatchdog("muted"), false);
    assert.equal(shown(), "muted");
    assert.equal(noticeFromWatchdog("heard"), false);
    assert.equal(shown(), undefined);
    assert.equal(noticeFromWatchdog("endsSoon"), false);
    assert.equal(noticeFromWatchdog("heard"), false);
    assert.equal(shown(), "endsSoon", "still true");
    for (const [report, code] of [
      ["stopSilence", "stoppedSilence"],
      ["stopLength", "stoppedLength"],
      ["gone", "unplugged"],
      ["slept", "slept"],
    ] as const) {
      assert.equal(noticeFromWatchdog(report), true, report);
      assert.equal(shown(), code);
    }
  });

  it("does not call a recording of the Studio a dictation", () => {
    assert.equal(noticeFromWatchdog("slept", false), true);
    assert.equal(shown(), "sleptRecording");
    assert.equal(noticeFromWatchdog("gone", false), true);
    assert.equal(shown(), "unplugged");
  });

  it("is in the recording bar while it helps there", () => {
    const inBar = (
      code: Parameters<typeof showNotice>[0],
      state: Parameters<typeof noticeInBar>[1],
    ) => noticeInBar(showNotice(code), state)?.code;
    assert.equal(inBar("muted", "recording"), "muted");
    assert.equal(inBar("muted", "uploading"), undefined);
    assert.equal(inBar("muted", "completed"), "muted");
    assert.equal(inBar("unplugged", "completed"), "unplugged");
    assert.equal(inBar("unplugged", "recording"), undefined);
    // Its error is there already, and this one has a toast.
    assert.equal(inBar("micBlocked", "error"), undefined);
    assert.equal(inBar("micOther", "recording"), undefined);
    assert.equal(noticeInBar(undefined, "recording"), undefined);
  });

  it("does the step, and opens the app's settings where the system has no page", async () => {
    const done: string[] = [];
    const steps = {
      open: (page: string) => void done.push(page),
      goOn: () => void done.push("on"),
    };
    let works = true;
    const call = (async (command: string) => {
      done.push(command);
      if (!works) throw new Error("no such page");
    }) as Call;
    showNotice("endsSoon");
    await doNoticeAction("goOn", steps, call);
    assert.equal(shown(), undefined);
    await doNoticeAction("getModel", steps, call);
    await doNoticeAction("openLibrary", steps, call);
    await doNoticeAction("openMicSettings", steps, call);
    works = false;
    await doNoticeAction("openMicSettings", steps, call);
    assert.deepEqual(done, [
      "on",
      "models",
      "library",
      "open_microphone_settings",
      "open_microphone_settings",
      "settings",
    ]);
  });
});
