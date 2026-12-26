import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { find, prepare } from "./findText";
import { en } from "./locales/en";
import { fr } from "./locales/fr";
import {
  SETTINGS,
  SETTINGS_GROUPS,
  settingsHere,
  type SettingEntry,
} from "./settingsIndex";

const search = (
  texts: Record<keyof typeof en, string>,
  query: string,
  entries: readonly SettingEntry[] = SETTINGS,
) =>
  find(
    prepare(
      entries.map((entry) => ({
        id: entry.id,
        title: texts[entry.label ?? entry.card],
        words: [entry.card, ...(entry.words ?? [])]
          .map((key) => texts[key])
          .join(" "),
      })),
    ),
    query,
  ).map(({ id }) => id);

describe("the index of the settings", () => {
  it("names every setting once, and fills every group", () => {
    const ids = SETTINGS.map(({ id }) => id);
    assert.equal(new Set(ids).size, ids.length);
    for (const group of SETTINGS_GROUPS)
      assert.ok(
        SETTINGS.some((entry) => entry.group === group),
        group,
      );
  });

  it("finds a setting by other words than its own, in both languages", () => {
    for (const [query, id] of [
      ["hotkey", "shortcuts"],
      ["backup", "setup"],
      ["gpu", "model.card"],
      ["beep", "sounds"],
      ["start with windows", "windows.start"],
      ["ollama", "text-model"],
      ["outlook", "calls.calendar"],
    ] as const)
      assert.ok(search(en, query).slice(0, 3).includes(id), query);
    for (const [query, id] of [
      ["touches", "shortcuts"],
      ["sauvegarde", "setup"],
      ["carte graphique", "model.card"],
      ["bip", "sounds"],
      ["demarrer avec windows", "windows.start"],
      ["ponctuation", "style.punctuation"],
      ["presse papiers", "paste.keep"],
      ["agenda", "calls.calendar"],
    ] as const)
      assert.ok(
        search(fr, query).slice(0, 3).includes(id),
        `${query}: ${search(fr, query).slice(0, 3).join()}`,
      );
  });

  it("finds the shortcut for calls, which only the app has", () => {
    assert.ok(search(en, "record a call").includes("shortcuts.call"));
    const web = settingsHere({ windows: false, app: false, sync: false });
    assert.ok(!web.some(({ id }) => id === "shortcuts.call"));
  });

  it("leaves out what this computer does not have", () => {
    const here = settingsHere({ windows: false, app: false, sync: false });
    assert.ok(!here.some(({ id }) => id.startsWith("windows")));
    assert.ok(!here.some(({ id }) => id === "sync" || id === "model.card"));
    assert.ok(here.some(({ id }) => id === "paste.auto"));
  });
});
