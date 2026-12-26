import { strict as assert } from "node:assert";
import { beforeEach, describe, it } from "node:test";
import {
  clearNotice,
  doNoticeAction,
  noticeActionLabel,
  noticeFromWatchdog,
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
