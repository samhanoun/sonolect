import { create } from "zustand";
import { getT } from "./i18n";
import { localizeNativeMessage } from "./nativeMessages";
import type { NativeCall } from "./privacyControls";
import {
  segmentsToSave,
  singleCaptureId,
  type SegmentToSave,
  type TranscriptSegment,
} from "./segmentEditor";
import type { CaptureVersion, OpenedVersion } from "./store/appStore";

type OpenText = {
  transcript: string;
  transcriptSegments: TranscriptSegment[];
  openedVersion: OpenedVersion | null;
};

/** Whether the open text is being saved. That goes on when its page is left. */
export const useTextSave = create(() => ({ isSaving: false }));

/** As local_history.rs says it. */
export const NOT_IN_LIBRARY = "This recording is no longer in your library.";

/**
 * Where the open text is in the library: the one recording it comes from, or
 * the text of its own that it was saved as. A text of several recordings has
 * no place there before it is saved.
 */
export function homeOf({
  transcriptSegments,
  openedVersion,
}: Omit<OpenText, "transcript">): string | undefined {
  return openedVersion?.own
    ? openedVersion.id
    : singleCaptureId(transcriptSegments);
}

/** Whatever the spacing, as local_history.rs compares them. */
export const sameWords = (one: string | null, other: string) =>
  (one ?? "").split(/\s+/).filter(Boolean).join(" ") ===
  other.split(/\s+/).filter(Boolean).join(" ");

/**
 * Parts of several recordings one after the other. They share no clock, so
 * each lasts as long as it did and its times are only about right.
 */
export function oneAfterTheOther(
  segments: readonly SegmentToSave[],
): SegmentToSave[] {
  let end = 0;
  return segments.map((segment) => {
    const startMs = end;
    end += segment.endMs - segment.startMs;
    return { ...segment, startMs, endMs: end, approx: true };
  });
}

/**
 * The parts of the open text as they are saved. Opened from the library, a
 * text of its own has its times already. In the editor it still has those of
 * the recordings it was made of.
 */
export function partsToSave(
  text: Omit<OpenText, "transcript">,
): SegmentToSave[] {
  const home = homeOf(text);
  const parts = segmentsToSave(text.transcriptSegments);
  return home && singleCaptureId(text.transcriptSegments) === home
    ? parts
    : oneAfterTheOther(parts);
}

export type SavedText = OpenedVersion & { conflictCopy?: string };

/** The version of an entry that was just added, unless it cannot be read. */
export const versionOf = (call: NativeCall, id: string | undefined) =>
  call<{ hlc?: CaptureVersion } | null>("read_sync_note", { id }).then(
    (note) => note?.hlc ?? null,
    () => undefined,
  );

/**
 * Saves the open text to the library: to where it came from, or as a text of
 * its own when it has no place there, or none any more.
 */
export async function saveOpenText(
  call: NativeCall,
  { transcript, transcriptSegments, openedVersion }: OpenText,
): Promise<SavedText> {
  const home = homeOf({ transcriptSegments, openedVersion });
  if (home)
    try {
      // The version the editor opened: if sync changed the recording since,
      // the save keeps that version as a conflict copy.
      const opened = openedVersion?.id === home ? openedVersion : null;
      const saved = await call<{
        hlc?: CaptureVersion;
        conflictCopy?: string;
      } | null>("update_local_capture", {
        ...(opened ? { base: { hlc: opened.hlc } } : {}),
        id: home,
        transcript,
        segments: partsToSave({ transcriptSegments, openedVersion }),
      });
      return {
        id: home,
        hlc: saved?.hlc ?? null,
        ...(openedVersion?.own ? { own: true } : {}),
        ...(saved?.conflictCopy ? { conflictCopy: saved.conflictCopy } : {}),
      };
    } catch (error) {
      // Deleted meanwhile, but the text is still here.
      const message = error instanceof Error ? error.message : String(error);
      if (message !== localizeNativeMessage(NOT_IN_LIBRARY, getT()))
        throw error;
    }
  const own = oneAfterTheOther(segmentsToSave(transcriptSegments));
  const [id] = await call<string[]>("add_local_transcripts", {
    transcripts: [
      {
        title: "",
        createdAtMs: Date.now(),
        durationMs: own.at(-1)?.endMs ?? 0,
        transcript,
        segments: own,
        composed: true,
      },
    ],
  });
  return { id: id!, hlc: (await versionOf(call, id)) ?? null, own: true };
}
