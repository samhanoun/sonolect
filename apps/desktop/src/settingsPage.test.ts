import assert from "node:assert/strict";
import { after, it } from "node:test";
import { SETTINGS_GROUPS } from "./settingsIndex";

const globals = globalThis as unknown as Record<string, unknown>;
const before = globals.localStorage;
after(() => {
  globals.localStorage = before;
});

/** The page the settings open on when `saved` was the one used last. */
const opensOn = async (saved: string | null) => {
  globals.localStorage = {
    getItem: (key: string) => (key === "sonolect.settingsGroup" ? saved : null),
    setItem: () => undefined,
    removeItem: () => undefined,
  };
  const { useSettingsPage } = (await import(
    `./settingsPage?${saved}`
  )) as typeof import("./settingsPage");
  return useSettingsPage.getState().group;
};

it("opens the page of the settings that was used last", async () => {
  assert.equal(await opensOn("privacy"), "privacy");
});

it("opens the first page after an update that took the last one away", async () => {
  for (const gone of ["dictation", "tools", "sonolect", null])
    assert.equal(await opensOn(gone), SETTINGS_GROUPS[0]);
});
