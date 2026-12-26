import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  dictationComesFirst,
  dictationIsBusy,
  speaksToSonolect,
} from "./dictationBusy";

describe("whether a dictation is still going on", () => {
  it("is busy while something is recorded or transcribed", () => {
    for (const recordingState of [
      "requesting-permission",
      "recording",
      "uploading",
    ] as const)
      for (const dictationSource of ["app", "hotkey"] as const)
        assert.equal(
          dictationIsBusy({
            recordingState,
            dictationSource,
            dictationOutcome: undefined,
          }),
          true,
          recordingState,
        );
  });

  it("is over with the text when it was made in the Studio", () => {
    for (const recordingState of ["idle", "completed", "error"] as const)
      assert.equal(
        dictationIsBusy({
          recordingState,
          dictationSource: "app",
          dictationOutcome: undefined,
        }),
        false,
        recordingState,
      );
  });

  it("waits for the paste of one made for another app", () => {
    const written = {
      recordingState: "completed",
      dictationSource: "hotkey",
    } as const;
    assert.equal(
      dictationIsBusy({ ...written, dictationOutcome: undefined }),
      true,
    );
    assert.equal(
      dictationIsBusy({
        ...written,
        dictationOutcome: { kind: "inserted", text: "Hello." },
      }),
      false,
    );
  });
});

describe("whether the assistant waits for it", () => {
  const one = {
    recordingState: "recording",
    dictationSource: "hotkey",
    dictationOutcome: undefined,
    startCancelled: false,
  } as const;

  it("does while the text for another app is still to come", () => {
    assert.equal(dictationComesFirst(one), true);
    assert.equal(
      dictationComesFirst({ ...one, recordingState: "completed" }),
      true,
    );
    assert.equal(
      dictationComesFirst({ ...one, recordingState: "idle" }),
      false,
    );
  });

  it("does not for a recording of the Studio, which may take hours", () => {
    for (const recordingState of ["recording", "uploading"] as const)
      assert.equal(
        dictationComesFirst({ ...one, recordingState, dictationSource: "app" }),
        false,
      );
  });

  it("does not for a start that was taken back", () => {
    const starts = { ...one, recordingState: "requesting-permission" } as const;
    assert.equal(dictationComesFirst(starts), true);
    assert.equal(
      dictationComesFirst({ ...starts, startCancelled: true }),
      false,
    );
  });
});

describe("whether the user speaks to Sonolect", () => {
  const now = {
    recordingState: "recording",
    dictationSource: "hotkey",
    startCancelled: false,
    queuedCapture: undefined,
    queuedEnded: false,
  } as const;

  it("does while a dictation or a question is recorded", () => {
    assert.ok(speaksToSonolect(now));
    const starts = { ...now, recordingState: "requesting-permission" } as const;
    assert.ok(speaksToSonolect(starts));
    assert.ok(!speaksToSonolect({ ...starts, startCancelled: true }));
    // Its microphone is off already.
    assert.ok(!speaksToSonolect({ ...starts, startStopped: true }));
    for (const recordingState of ["idle", "uploading", "completed"] as const)
      assert.ok(!speaksToSonolect({ ...now, recordingState }), recordingState);
  });

  it("does until the last word is in", () => {
    const ends = { ...now, recordingState: "uploading" } as const;
    assert.ok(speaksToSonolect({ ...ends, hearsLastWords: true }));
    assert.ok(!speaksToSonolect({ ...ends, hearsLastWords: false }));
    assert.ok(
      !speaksToSonolect({
        ...ends,
        recordingState: "completed",
        hearsLastWords: true,
      }),
    );
  });

  it("does while one waits that still listens", () => {
    const waits = {
      ...now,
      recordingState: "uploading",
      queuedCapture: "hotkey",
    } as const;
    assert.ok(speaksToSonolect(waits));
    assert.ok(!speaksToSonolect({ ...waits, queuedEnded: true }));
  });

  it("does not in a recording of the Studio, beside a call", () => {
    assert.ok(!speaksToSonolect({ ...now, dictationSource: "app" }));
  });
});
