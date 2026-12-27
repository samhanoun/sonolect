import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { sayInBubble, unsay } from "./bubbleMessages";
import { clearNotice, showNotice } from "./dictationNotices";
import { getT } from "./i18n";
import {
  MOST_NOTICES,
  remember,
  saidOf,
  useLastNotices,
  watchNotices,
} from "./lastNotices";
import { useDesktopStore } from "./store/appStore";

const kinds = () => useLastNotices.getState().notices.map(({ kind }) => kind);

describe("what the bubble said last", () => {
  let stop: () => void;
  beforeEach(() => {
    useLastNotices.setState({ notices: [] });
    useDesktopStore.setState({
      dictationSource: "hotkey",
      recordingState: "idle",
      dictationOutcome: undefined,
      voiceError: undefined,
    });
    stop = watchNotices();
  });
  afterEach(() => {
    stop();
    clearNotice();
    unsay("staysInTray");
  });

  it("is remembered with its time, the newest first", () => {
    const before = Date.now();
    showNotice("silent");
    sayInBubble("staysInTray");
    // Gone again: no news.
    clearNotice();
    unsay("staysInTray");
    assert.deepEqual(kinds(), ["staysInTray", "silent"]);
    for (const { at, text } of useLastNotices.getState().notices) {
      assert.ok(at >= before);
      assert.ok(text.length > 10, text);
    }
  });

  it("says why a dictation did not go well", () => {
    const over = (dictationOutcome: object | undefined) =>
      useDesktopStore.setState({ dictationOutcome } as never);
    over({ kind: "inserted", text: "Ada meets the bank" });
    assert.deepEqual(kinds(), []);
    over({ kind: "copied", text: "Ada meets the bank", reason: "No field." });
    over({ kind: "empty" });
    over({ kind: "inserted", text: "Ada", note: "The text model was slow." });
    assert.deepEqual(kinds(), ["insertedWithNote", "nothingHeard", "copied"]);
    // Never what was said.
    assert.ok(
      !/Ada|bank/.test(JSON.stringify(useLastNotices.getState().notices)),
    );
  });

  it("says an error once, and leaves recordings of the Studio out", () => {
    const fails = (voiceError: string) => {
      useDesktopStore.setState({ recordingState: "recording" });
      useDesktopStore.setState({ recordingState: "error", voiceError });
    };
    showNotice("micBusy");
    fails("notice.micBusy");
    assert.deepEqual(kinds(), ["micBusy"]);
    fails("error.recordingError");
    assert.deepEqual(kinds(), ["error", "micBusy"]);
    useDesktopStore.setState({ dictationSource: "app" });
    fails("The disk is full.");
    assert.equal(kinds().length, 2);
  });

  it("keeps the last ones, and the same one once", () => {
    for (let one = 0; one < MOST_NOTICES + 3; one++)
      remember("error", `Error ${one}`);
    remember("error", `Error ${MOST_NOTICES + 2}`, 5);
    const { notices } = useLastNotices.getState();
    assert.equal(notices.length, MOST_NOTICES);
    assert.deepEqual(
      notices.slice(0, 2).map(({ at, text }) => [at === 5, text]),
      [
        [true, `Error ${MOST_NOTICES + 2}`],
        [false, `Error ${MOST_NOTICES + 1}`],
      ],
    );
  });

  it("has nothing to say about a question", () => {
    assert.equal(saidOf({ kind: "asked" }, getT()), undefined);
  });
});
