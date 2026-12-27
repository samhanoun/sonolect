import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { it } from "node:test";

const native = (name: string) =>
  readFileSync(new URL(`../src-tauri/${name}`, import.meta.url), "utf8");

it("the Mac package says why it wants the microphone and the keys", () => {
  // Without a reason, macOS ends an app that opens the microphone.
  const info = native("Info.plist");
  for (const key of [
    "NSMicrophoneUsageDescription",
    "NSAppleEventsUsageDescription",
  ])
    assert.match(
      info,
      new RegExp(`<key>${key}</key>\\s*<string>\\S.+</string>`),
    );
  // A signed app is refused both without a question.
  const conf = JSON.parse(native("tauri.conf.json")) as {
    bundle: { macOS: { entitlements: string; hardenedRuntime?: boolean } };
  };
  const allowed = native(conf.bundle.macOS.entitlements);
  for (const key of ["device.audio-input", "automation.apple-events"])
    assert.match(
      allowed,
      new RegExp(`<key>com\\.apple\\.security\\.${key}</key>\\s*<true/>`),
    );
});
