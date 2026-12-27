import type { TranscriptSegment } from "./segmentEditor";
import type { Original, Translated } from "./translation";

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
  answerPace: `${KEY_PREFIX}answerPace`,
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
  /** Kept so that a translation does not take the place of the original. */
  translated?: Translated | null;
};

function parseTranslated(value: unknown): Translated | null {
  if (!value || typeof value !== "object") return null;
  const { to, savedAs, savedVersion, original } = value as Record<
    string,
    unknown
  >;
  if (typeof to !== "string" || !to) return null;
  const said = parseOriginal(original);
  const saved = parseOpenedVersion({ id: savedAs, hlc: savedVersion });
  return {
    to,
    ...(typeof savedAs === "string" ? { savedAs } : {}),
    ...(saved ? { savedVersion: saved.hlc } : {}),
    ...(said ? { original: said } : {}),
  };
}

function parseOriginal(value: unknown): Original | null {
  if (!value || typeof value !== "object") return null;
  const { transcript, transcriptSegments, openedVersion } =
    value as Partial<Original>;
  if (typeof transcript !== "string" || !Array.isArray(transcriptSegments))
    return null;
  const version = parseOpenedVersion(openedVersion);
  return {
    transcript,
    transcriptSegments,
    ...(version ? { openedVersion: version } : {}),
  };
}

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

/** What is not to be written over, and what was to be saved there since. */
const held = new Map<string, string | undefined>();

/**
 * Leaves what is saved under `key` as it is. What is to be saved there from
 * now on is only remembered.
 */
export function holdSettings(key: string): void {
  if (!held.has(key)) held.set(key, undefined);
}

/** Lets it be written over again. Returns what was to be saved last. */
export function releaseSettings(key: string): string | undefined {
  const last = held.get(key);
  held.delete(key);
  return last;
}

export function saveSettings(key: string, value: string): void {
  if (closed) return;
  if (held.has(key)) {
    held.set(key, value);
    return;
  }
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
  } catch {
    onSaveFailed();
  }
}

// Not tried out with a write first: a storage that is full can still be read.
export function loadSettings(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function clearSettings(key: string): void {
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
    const translated = parseTranslated(draft.translated);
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
      ...(translated ? { translated } : {}),
    };
  } catch {
    return null;
  }
}

export function clearTranscriptDraft(): void {
  clearSettings(SETTINGS_KEYS.transcriptDraft);
}
