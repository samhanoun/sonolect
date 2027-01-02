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

/**
 * Every setting of version 0.3.0. A setting may move to another page, but other
 * parts of Sonolect ask for it by this id, and nobody may look for it in vain.
 */
const KEPT = [
  "start",
  "start.ready",
  "start.tail",
  "start.silence",
  "start.longest",
  "start.quiet",
  "spoken-start",
  "spoken-start.on",
  "speech-language",
  "speech-language.choose",
  "languages",
  "paste",
  "paste.auto",
  "paste.where",
  "paste.keep",
  "paste.rules",
  "text",
  "text.space",
  "text.fit",
  "text.learn",
  "text.terminals",
  "text.editors",
  "bubble",
  "bubble.show",
  "bubble.text",
  "bubble.place",
  "bubble.screen",
  "sounds",
  "sounds.on",
  "sounds.media",
  "calls",
  "calls.longest",
  "calls.reminder",
  "calls.calendar",
  "microphone",
  "microphone.choose",
  "microphone.test",
  "shortcuts",
  "shortcuts.toggle",
  "shortcuts.hold",
  "shortcuts.cancel",
  "shortcuts.navigation",
  "shortcuts.tap",
  "shortcuts.time",
  "shortcuts.retry",
  "shortcuts.undo",
  "shortcuts.call",
  "shortcuts.notesWindow",
  "model",
  "model.choose",
  "model.card",
  "model.file",
  "model.speakers",
  "model.memory",
  "style",
  "style.capitals",
  "style.fillers",
  "style.punctuation",
  "style.lists",
  "style.digits",
  "style.code",
  "style.stop",
  "style.more",
  "cleanup",
  "text-model",
  "limits",
  "limits.seconds",
  "limits.translate",
  "limits.languages",
  "styles",
  "styles.apps",
  "summaries",
  "own-program",
  "ai-tools",
  "ai-tools.read",
  "assistant",
  "assistant.shortcut",
  "assistant.reads",
  "assistant.adds",
  "assistant.sees",
  "sync",
  "online",
  "online.mode",
  "keep",
  "keep.memory",
  "recordings",
  "recordings.days",
  "recordings.sound",
  "recordings.format",
  "recordings.delete",
  "setup",
  "setup.save",
  "setup.load",
  "look",
  "look.theme",
  "look.size",
  "language",
  "language.choose",
  "windows",
  "windows.start",
  "windows.sharing",
  "windows.script",
  "updates",
  "updates.daily",
  "first-steps",
  "report",
];

describe("the index of the settings", () => {
  it("keeps every setting of before, on whichever page", () => {
    const ids = new Set(SETTINGS.map(({ id }) => id));
    assert.deepEqual(
      KEPT.filter((id) => !ids.has(id)),
      [],
    );
  });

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
      // What these groups were called before the settings had pages.
      ["writing and clean-up", "cleanup"],
      ["ai tools and devices", "ai-tools"],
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
      ["ecriture et retouche", "cleanup"],
      ["outils d'ia et appareils", "ai-tools"],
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
