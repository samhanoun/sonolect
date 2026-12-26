import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { en } from "./locales/en";
import { fr } from "./locales/fr";

// ── i18n key parity ──────────────────────────────────────────────
describe("i18n key parity", () => {
  const enKeys = Object.keys(en);
  const frKeys = Object.keys(fr);

  it("en and fr have the same keys", () => {
    assert.deepStrictEqual(enKeys.sort(), frKeys.sort());
  });

  const newKeys = [
    "toast.copySuccess",
    "editor.copy",
    "editor.download",
    "palette.searchPlaceholder",
    "palette.noResults",
  ] as const;

  for (const key of newKeys) {
    it(`en has key "${key}"`, () => {
      assert.ok(key in en, `Missing key "${key}" in en locale`);
    });

    it(`fr has key "${key}"`, () => {
      assert.ok(key in fr, `Missing key "${key}" in fr locale`);
    });
  }
});

// ── Command palette filtering logic ──────────────────────────────
describe("command palette search filtering", () => {
  const commands = [
    { label: "New voice capture", hint: "Start the mic overlay" },
    { label: "Open history", hint: "Find a transcription" },
    { label: "Privacy settings", hint: "Local-first, cloud, retention" },
  ];

  function filterCommands(query: string) {
    if (!query.trim()) return commands;
    const q = query.toLowerCase();
    return commands.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.hint.toLowerCase().includes(q),
    );
  }

  it("returns all commands when query is empty", () => {
    assert.strictEqual(filterCommands("").length, 3);
  });

  it("filters by label (case-insensitive)", () => {
    const result = filterCommands("voice");
    assert.strictEqual(result.length, 1);
    assert.strictEqual(result[0]!.label, "New voice capture");
  });

  it("filters by hint (case-insensitive)", () => {
    const result = filterCommands("transcription");
    assert.strictEqual(result.length, 1);
    assert.strictEqual(result[0]!.label, "Open history");
  });

  it("returns empty when nothing matches", () => {
    const result = filterCommands("zzzznotfound");
    assert.strictEqual(result.length, 0);
  });
});
