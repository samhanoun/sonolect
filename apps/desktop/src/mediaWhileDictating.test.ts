import { strict as assert } from "node:assert";
import { afterEach, before, beforeEach, describe, it } from "node:test";
import { useDictationSettings } from "./dictationSettings";
import { startQuietMedia } from "./mediaWhileDictating";
import { useDesktopStore, type RecordingState } from "./store/appStore";
import type { DictationSource } from "./dictationBubble";

const sent: string[] = [];

async function settle() {
  for (let round = 0; round < 4; round += 1)
    await new Promise((resolve) => setTimeout(resolve, 5));
}

function capture(source: DictationSource, recordingState: RecordingState) {
  useDesktopStore.setState({ dictationSource: source, recordingState });
}

describe("other apps during a dictation", () => {
  let stop: () => void = () => undefined;

  before(() => {
    const globals = globalThis as unknown as Record<string, unknown>;
    globals.window = globalThis;
    globals.__TAURI_INTERNALS__ = {
      async invoke(command: string, args: { how?: string } = {}) {
        sent.push(args.how ? `${command} ${args.how}` : command);
      },
    };
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { platform: "Win32" },
    });
  });

  beforeEach(async () => {
    capture("app", "idle");
    useDictationSettings.setState({ mediaWhileDictating: "pause" });
    stop = startQuietMedia();
    await settle();
    // What a page before this one left quiet.
    assert.deepEqual(sent, ["media_restore"]);
    sent.length = 0;
  });
  afterEach(async () => {
    stop();
    await settle();
    sent.length = 0;
  });

  it("are quiet from the start to the end of the recording", async () => {
    capture("hotkey", "requesting-permission");
    capture("hotkey", "recording");
    await settle();
    assert.deepEqual(sent, ["media_quiet pause"]);
    capture("hotkey", "uploading");
    capture("hotkey", "completed");
    await settle();
    assert.deepEqual(sent, ["media_quiet pause", "media_restore"]);
  });

  it("are given back in order when the next one follows at once", async () => {
    capture("bubble", "recording");
    capture("bubble", "idle");
    capture("hotkey", "requesting-permission");
    capture("hotkey", "error");
    await settle();
    assert.deepEqual(sent, [
      "media_quiet pause",
      "media_restore",
      "media_quiet pause",
      "media_restore",
    ]);
  });

  it("are given back although the choice changed meanwhile", async () => {
    capture("hotkey", "recording");
    useDictationSettings.setState({ mediaWhileDictating: "off" });
    capture("hotkey", "uploading");
    await settle();
    assert.deepEqual(sent, ["media_quiet pause", "media_restore"]);
  });

  it("are left alone when it is off, and for a Studio recording", async () => {
    capture("app", "recording");
    capture("app", "uploading");
    useDictationSettings.setState({ mediaWhileDictating: "off" });
    capture("hotkey", "recording");
    capture("hotkey", "uploading");
    await settle();
    assert.deepEqual(sent, []);
  });

  it("are given back when the page goes away", async () => {
    capture("hotkey", "recording");
    stop();
    capture("hotkey", "uploading");
    await settle();
    assert.deepEqual(sent, ["media_quiet pause", "media_restore"]);
  });
});
