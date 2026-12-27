/** Saves a translation beside its recording, which stays as it is. */
import type { SavedCapture } from "./captureStorage";
import type { Translator } from "./i18n";
import { languageTitle } from "./languageList";
import { localizeNativeMessage } from "./nativeMessages";
import { nativeProviderCall } from "./providerSettings";
import type { useDesktopStore } from "./store/appStore";
import { partsToSave } from "./studioSave";
import type { Translated } from "./translation";

type Editor = Pick<
  ReturnType<typeof useDesktopStore.getState>,
  "transcript" | "transcriptSegments" | "openedVersion" | "setTranslationSaved"
>;

/** How much of a text names a recording that has no name. */
const FIRST_WORDS = 60;

/**
 * The first time as a new entry of the library, on the day of its recording.
 * After that, the same entry is changed, unless it was deleted meanwhile.
 */
export async function saveTranslation(
  {
    transcript,
    transcriptSegments,
    openedVersion,
    setTranslationSaved,
  }: Editor,
  { to, savedAs }: Translated,
  original: SavedCapture | undefined,
  t: Translator,
  call: typeof nativeProviderCall = nativeProviderCall,
): Promise<void> {
  const segments = partsToSave({ transcriptSegments, openedVersion });
  if (savedAs) {
    try {
      await call("update_local_capture", { id: savedAs, transcript, segments });
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (
        message !==
        localizeNativeMessage("This recording is no longer in your library.")
      )
        throw error;
      setTranslationSaved(undefined);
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
      },
    ],
  });
  if (id) setTranslationSaved(id);
}
