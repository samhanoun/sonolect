/**
 * What was deleted and can still be brought back. The native side keeps it
 * apart from the library and removes it by itself (`local_history/trash.rs`).
 */
import type { CaptureKind } from "./captureStorage";
import {
  loadCaptureRetentionDays,
  type NativeCall,
  type RetentionDays,
} from "./privacyControls";

/** The native side keeps it as long. */
export const TRASH_DAYS = 7;
const DAY_MS = 86_400_000;

/** One line of the trash. */
export type InTrash = {
  id: string;
  /** Absent for a recording from before its kind was kept. */
  kind?: CaptureKind | "note";
  deletedAtMs: number;
  createdAtMs: number;
  addedAtMs?: number;
  pinned: boolean;
  durationMs: number;
  title?: string;
  /** The beginning of its text. */
  text: string;
  app?: string;
  hasAudio: boolean;
  bytes: number;
};

type Chosen = { recordings: string[]; notes: string[] };

const chosen = (items: readonly InTrash[]): Chosen => ({
  recordings: items.filter(({ kind }) => kind !== "note").map(({ id }) => id),
  notes: items.filter(({ kind }) => kind === "note").map(({ id }) => id),
});

/** What is in the trash, what went last first. */
export async function listTrash(call: NativeCall): Promise<InTrash[]> {
  const items = (await call<InTrash[] | null>("list_trash")) ?? [];
  return items.sort((one, other) => other.deletedAtMs - one.deletedAtMs);
}

/** Puts it back where it was. Answers what could not be brought back. */
export const restoreFromTrash = async (
  call: NativeCall,
  items: readonly InTrash[],
): Promise<string[]> =>
  (await call<string[] | null>("restore_from_trash", chosen(items))) ?? [];

/** Deletes it for good. Answers what could not be deleted. */
export const deleteFromTrash = async (
  call: NativeCall,
  items: readonly InTrash[],
): Promise<string[]> =>
  (await call<string[] | null>("delete_from_trash", chosen(items))) ?? [];

export const emptyTrash = (call: NativeCall): Promise<void> =>
  call<void>("empty_trash");

/**
 * When it goes for good: after its days here, or when the user's own limit
 * for recordings is over, whichever comes first.
 */
export function goesAtMs(
  { kind, pinned, deletedAtMs, createdAtMs, addedAtMs }: InTrash,
  limit: RetentionDays = loadCaptureRetentionDays(),
): number {
  const usual = deletedAtMs + TRASH_DAYS * DAY_MS;
  return limit && kind !== "note" && !pinned
    ? Math.min(usual, (addedAtMs ?? createdAtMs) + limit * DAY_MS)
    : usual;
}

/** The days that are left, the one that has begun among them. */
export const daysLeft = (
  item: InTrash,
  nowMs = Date.now(),
  limit?: RetentionDays,
): number => Math.max(1, Math.ceil((goesAtMs(item, limit) - nowMs) / DAY_MS));
