import type { SavedCapture } from "./captureStorage";
import { isTauriRuntime } from "./desktopNative";
import { getT, type LocaleKeys } from "./i18n";
import { savedSummary, summaryOf } from "./savedSummary";
import { saveTextFile } from "./saveTextFile";
import { useDesktopStore } from "./store/appStore";
import { homeOf } from "./studioSave";
import { summaryAsText } from "./summaries";
import { heldAt, placeOf, studioText, useSummaryDesk } from "./summaryDesk";
import {
  exportTranscript,
  type TranscriptExportFormat,
} from "./transcriptExport";

export const EXPORT_FORMATS: {
  id: TranscriptExportFormat;
  label: LocaleKeys;
}[] = [
  { id: "txt", label: "studio.export.txt" },
  { id: "md", label: "studio.export.md" },
  { id: "srt", label: "studio.export.srt" },
  { id: "vtt", label: "studio.export.vtt" },
  { id: "json", label: "studio.export.json" },
];

/**
 * Saves the text open in the editor as a file, with its name in the library
 * and the summary that the page shows for it.
 */
export function exportOpenText(
  format: TranscriptExportFormat,
  captures: readonly SavedCapture[],
): void {
  const state = useDesktopStore.getState();
  const home = isTauriRuntime() ? homeOf(state) : undefined;
  const id = state.translated ? state.translated.savedAs : home;
  const desk = useSummaryDesk.getState();
  const { here } = heldAt(
    desk,
    placeOf(desk, studioText(state.textNumber), id),
  );
  const summary =
    here === undefined
      ? savedSummary(captures.find((capture) => capture.id === id))
      : here;
  const file = exportTranscript({
    ...(summary
      ? {
          summary: {
            heading: getT()("studio.summary.title"),
            text: summaryAsText(summaryOf(summary), getT(), summary.done),
          },
        }
      : {}),
    format,
    transcript: state.transcript,
    segments: state.transcriptSegments,
    title:
      captures.find((capture) => capture.id === home)?.title ||
      getT()("studio.transcribe.exportTitle"),
  });
  saveTextFile(`sonolect-${file.filename}`, file.content, file.mimeType);
}
