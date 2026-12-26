import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dictationIsBusy } from "./dictationBusy";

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
