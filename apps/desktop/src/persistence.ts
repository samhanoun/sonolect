import type { TranscriptSegment } from "./segmentEditor";

/**
 * Settings persistence helpers using localStorage.
 * Safe fallbacks when localStorage is unavailable (SSR/test env).
 */

const KEY_PREFIX = "sonolect.";

export const SETTINGS_KEYS = {
  locale: `${KEY_PREFIX}locale`,
  sttLanguage: `${KEY_PREFIX}sttLanguage`,
  privacyLevel: `${KEY_PREFIX}privacyLevel`,
  whisperConfig: `${KEY_PREFIX}whisperConfig`,
  dictionaryEntries: `${KEY_PREFIX}dictionaryEntries`,
  snippets: `${KEY_PREFIX}snippets`,
  transcriptDraft: `${KEY_PREFIX}transcriptDraft`,
  shortcuts: `${KEY_PREFIX}shortcuts`,
  dictation: `${KEY_PREFIX}dictation.v1`,
  // Read by public/look.js too, before the app itself is loaded.
  theme: `${KEY_PREFIX}theme`,
  textSize: `${KEY_PREFIX}textSize`,
} as const;

/** The saved recording a draft was opened from, at the version it had then. */
export type DraftOpenedVersion = {
  id: string;
  hlc: { t: number; c: number; d: string } | null;
  /** The text is one of its own there, made of several recordings. */
  own?: true;
};

export type TranscriptDraft = {
  activeSessionId: string | null;
  transcript: string;
  transcriptSegments: TranscriptSegment[];
  selectedSegmentIds: string[];
  savedAt: string;
  /**
   * Kept so that a save after a restart still keeps a version that sync
   * wrote meanwhile, as a conflict copy.
   */
  openedVersion?: DraftOpenedVersion | null;
};

function parseOpenedVersion(value: unknown): DraftOpenedVersion | null {
  if (!value || typeof value !== "object") return null;
  const { id, hlc, own } = value as Record<string, unknown>;
  if (typeof id !== "string" || !id) return null;
  const itsOwn = own === true ? { own: true as const } : {};
  if (hlc === null) return { id, hlc: null, ...itsOwn };
  if (!hlc || typeof hlc !== "object") return null;
  const { t, c, d } = hlc as { t?: unknown; c?: unknown; d?: unknown };
  return typeof t === "number" && typeof c === "number" && typeof d === "string"
    ? { id, hlc: { t, c, d }, ...itsOwn }
    : null;
}

function isLocalStorageAvailable(): boolean {
  try {
    const testKey = "__sonolect_ls_test__";
    localStorage.setItem(testKey, "1");
    localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

let onSaveFailed: () => void = () => undefined;
/** Calls `listener` when a setting could not be saved: the storage is full. */
export function whenSaveFails(listener: () => void) {
  onSaveFailed = listener;
}

let closed = false;
/**
 * Nothing is saved from here on, until the page is loaded again: after all
 * data was deleted, a late frame or a last save would bring some of it back.
 */
export function stopSaving() {
  closed = true;
}

export function saveSettings(key: string, value: string): void {
  if (closed) return;
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
  } catch {
    onSaveFailed();
  }
}

export function loadSettings(key: string): string | null {
  if (!isLocalStorageAvailable()) return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function clearSettings(key: string): void {
  if (!isLocalStorageAvailable()) return;
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors.
  }
}

export function saveTranscriptDraft(draft: TranscriptDraft): void {
  saveSettings(SETTINGS_KEYS.transcriptDraft, JSON.stringify(draft));
}

export function loadTranscriptDraft(): TranscriptDraft | null {
  const raw = loadSettings(SETTINGS_KEYS.transcriptDraft);
  if (!raw) return null;
  try {
    const draft = JSON.parse(raw) as Partial<TranscriptDraft>;
    if (
      typeof draft.transcript !== "string" ||
      !Array.isArray(draft.transcriptSegments) ||
      !Array.isArray(draft.selectedSegmentIds) ||
      typeof draft.savedAt !== "string"
    ) {
      return null;
    }
    const openedVersion = parseOpenedVersion(draft.openedVersion);
    return {
      activeSessionId:
        typeof draft.activeSessionId === "string"
          ? draft.activeSessionId
          : null,
      transcript: draft.transcript,
      transcriptSegments: draft.transcriptSegments,
      selectedSegmentIds: draft.selectedSegmentIds.filter(
        (id): id is string => typeof id === "string",
      ),
      savedAt: draft.savedAt,
      ...(openedVersion ? { openedVersion } : {}),
    };
  } catch {
    return null;
  }
}

export function clearTranscriptDraft(): void {
  clearSettings(SETTINGS_KEYS.transcriptDraft);
}
