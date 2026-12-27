import { describe, it, beforeEach } from "node:test";
import { strict as assert } from "node:assert";

// Minimal localStorage polyfill for Node test environment
let store: Record<string, string> = {};
const fakeLocalStorage = {
  getItem: (key: string) => (key in store ? store[key] : null),
  setItem: (key: string, value: string) => {
    store[key] = value;
  },
  removeItem: (key: string) => {
    delete store[key];
  },
};

// Inject before importing module
(globalThis as any).localStorage = fakeLocalStorage;

// Dynamic import so the module sees our polyfill
const {
  saveSettings,
  loadSettings,
  SETTINGS_KEYS,
  saveTranscriptDraft,
  loadTranscriptDraft,
  clearTranscriptDraft,
} = await import("./persistence");

describe("persistence", () => {
  beforeEach(() => {
    store = {};
  });

  it("roundtrips a value through save/load", () => {
    saveSettings(SETTINGS_KEYS.locale, "fr");
    assert.equal(loadSettings(SETTINGS_KEYS.locale), "fr");
  });

  it("returns null for missing key", () => {
    assert.equal(loadSettings("nonexistent.key"), null);
  });

  it("persists sttLanguage, privacyLevel, and Whisper config", () => {
    saveSettings(SETTINGS_KEYS.sttLanguage, "en");
    saveSettings(SETTINGS_KEYS.privacyLevel, "cloud");
    saveSettings(SETTINGS_KEYS.whisperConfig, '{"command":["whisper-cli"]}');
    assert.equal(loadSettings(SETTINGS_KEYS.sttLanguage), "en");
    assert.equal(loadSettings(SETTINGS_KEYS.privacyLevel), "cloud");
    assert.equal(
      loadSettings(SETTINGS_KEYS.whisperConfig),
      '{"command":["whisper-cli"]}',
    );
  });

  it("saves, loads, and clears autosave drafts for crash recovery", () => {
    const draft = {
      activeSessionId: "session-1",
      transcript: "Unsaved edit",
      transcriptSegments: [
        { id: "seg-1", text: "Unsaved edit", startMs: 0, endMs: 1000 },
      ],
      selectedSegmentIds: ["seg-1"],
      savedAt: "2026-05-05T07:00:00.000Z",
    };

    saveTranscriptDraft(draft);
    assert.deepEqual(loadTranscriptDraft(), draft);

    clearTranscriptDraft();
    assert.equal(loadTranscriptDraft(), null);
  });

  it("keeps the version of the recording a draft was opened from", () => {
    const draft = {
      activeSessionId: null,
      transcript: "Edited",
      transcriptSegments: [
        {
          id: "seg-1",
          text: "Edited",
          startMs: 0,
          endMs: 1000,
          captureId: "50-1",
        },
      ],
      selectedSegmentIds: [],
      savedAt: "2026-05-05T07:00:00.000Z",
    };
    const version = { id: "50-1", hlc: { t: 1700, c: 2, d: "desk" } };
    saveTranscriptDraft({ ...draft, openedVersion: version });
    assert.deepEqual(loadTranscriptDraft()?.openedVersion, version);
    // A recording opened before sync was on has no version, which is kept.
    saveTranscriptDraft({ ...draft, openedVersion: { id: "50-1", hlc: null } });
    assert.deepEqual(loadTranscriptDraft()?.openedVersion, {
      id: "50-1",
      hlc: null,
    });
    // A translation stays one: a save must not take the original's place.
    const translated = {
      to: "en",
      savedAs: "20-1",
      savedVersion: version.hlc,
    };
    saveTranscriptDraft({ ...draft, translated });
    assert.deepEqual(loadTranscriptDraft()?.translated, translated);
    // What was said comes back with it, for the way back.
    const original = {
      transcript: "Bonjour.",
      transcriptSegments: [
        { id: "seg-1", text: "Bonjour.", startMs: 0, endMs: 900 },
      ],
      openedVersion: version,
    };
    saveTranscriptDraft({ ...draft, translated: { ...translated, original } });
    assert.deepEqual(loadTranscriptDraft()?.translated, {
      ...translated,
      original,
    });
    saveSettings(
      SETTINGS_KEYS.transcriptDraft,
      JSON.stringify({
        ...draft,
        translated: { ...translated, original: { transcript: "Bonjour." } },
      }),
    );
    assert.deepEqual(loadTranscriptDraft()?.translated, translated, "damaged");
    saveTranscriptDraft({ ...draft, translated: null });
    assert.deepEqual(loadTranscriptDraft(), draft);
    // None, or one that is not a version, is left out.
    saveTranscriptDraft({ ...draft, openedVersion: null });
    assert.deepEqual(loadTranscriptDraft(), draft);
    saveSettings(
      SETTINGS_KEYS.transcriptDraft,
      JSON.stringify({
        ...draft,
        openedVersion: { id: "50-1", hlc: { t: 1 } },
      }),
    );
    assert.deepEqual(loadTranscriptDraft(), draft);
  });

  it("ignores corrupt autosave draft payloads", () => {
    saveSettings(SETTINGS_KEYS.transcriptDraft, "{not-json");
    assert.equal(loadTranscriptDraft(), null);
  });

  it("safe fallback when localStorage is unavailable", () => {
    const original = (globalThis as any).localStorage;
    // Simulate unavailable localStorage
    Object.defineProperty(globalThis, "localStorage", {
      get() {
        throw new Error("localStorage is not available");
      },
      configurable: true,
    });

    // Should not throw
    assert.doesNotThrow(() => saveSettings(SETTINGS_KEYS.locale, "en"));
    assert.equal(loadSettings(SETTINGS_KEYS.locale), null);

    // Restore
    Object.defineProperty(globalThis, "localStorage", {
      value: original,
      configurable: true,
      writable: true,
    });
  });
});
