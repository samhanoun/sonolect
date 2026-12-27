/** Saves a translation beside its recording, which stays as it is. */
import type { SavedCapture } from "./captureStorage";
import type { Translator } from "./i18n";
import { languageTitle } from "./languageList";
import { localizeNativeMessage } from "./nativeMessages";
import { nativeProviderCall } from "./providerSettings";
import {
  newestText,
  type CaptureVersion,
  type useDesktopStore,
} from "./store/appStore";
import { homeOf, partsToSave, saveOpenText, versionOf } from "./studioSave";
import { studioText, textIsSaved } from "./summaryDesk";
import type { Translated } from "./translation";

type Editor = Pick<
  ReturnType<typeof useDesktopStore.getState>,
  | "transcript"
  | "transcriptSegments"
  | "openedVersion"
  | "textNumber"
  | "setOpenedVersion"
  | "setTranslationSaved"
>;

/** How much of a text names a recording that has no name. */
const FIRST_WORDS = 60;

/**
 * The first time as a new entry of the library, on the day of its recording.
 * After that, the same entry is changed, unless it was deleted meanwhile. A
 * text of several recordings, or a typed one, may not be in the library yet:
 * it is saved too. Answers the copy of what sync wrote meanwhile, if any.
 */
export async function saveTranslation(
  {
    transcript,
    transcriptSegments,
    openedVersion,
    textNumber,
    setOpenedVersion,
    setTranslationSaved,
  }: Editor,
  { to, savedAs, savedVersion, original: said }: Translated,
  original: SavedCapture | undefined,
  t: Translator,
  call: typeof nativeProviderCall = nativeProviderCall,
): Promise<{ conflictCopy?: string }> {
  const newest = newestText();
  const segments = partsToSave({ transcriptSegments, openedVersion });
  if (said) {
    const known = openedVersion?.own ? openedVersion : said.openedVersion;
    const { transcriptSegments: parts } = said;
    if (!homeOf({ transcriptSegments: parts, openedVersion: known ?? null })) {
      const from = { ...said, openedVersion: null };
      const { id, hlc, own } = await saveOpenText(call, from);
      setOpenedVersion(id, hlc, own, from);
      if (said.textNumber !== undefined)
        textIsSaved(
          studioText(said.textNumber),
          undefined,
          id,
          said.transcript,
        );
    }
  }
  const text = studioText(textNumber);
  if (savedAs) {
    try {
      const saved = await call<{
        hlc?: CaptureVersion;
        conflictCopy?: string;
      } | null>("update_local_capture", {
        ...(savedVersion !== undefined ? { base: { hlc: savedVersion } } : {}),
        id: savedAs,
        transcript,
        segments,
      });
      const version = saved?.hlc ?? null;
      setTranslationSaved(textNumber, savedAs, version);
      // It can have been opened from the library too, as a text of its own.
      if (savedVersion !== undefined)
        setOpenedVersion(savedAs, version, undefined, {
          transcriptSegments: [],
          openedVersion: { id: savedAs, hlc: savedVersion },
          newest,
        });
      textIsSaved(text, savedAs, savedAs, transcript);
      return saved?.conflictCopy ? { conflictCopy: saved.conflictCopy } : {};
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (
        message !==
        localizeNativeMessage("This recording is no longer in your library.")
      )
        throw error;
    }
  }
  const [id] = await call<string[]>("add_local_transcripts", {
    transcripts: [
      {
        title: t("studio.translation.savedTitle", {
          title:
            original?.title?.trim() ||
            transcript.replace(/\s+/g, " ").trim().slice(0, FIRST_WORDS),
          language: languageTitle(to, t),
        }),
        createdAtMs: original?.createdAtMs ?? Date.now(),
        durationMs: original?.durationMs ?? segments.at(-1)?.endMs ?? 0,
        language: to,
        transcript,
        segments,
        composed: true,
      },
    ],
  });
  if (!id) return {};
  setTranslationSaved(textNumber, id, await versionOf(call, id));
  textIsSaved(text, savedAs, id, transcript);
  return {};
}
