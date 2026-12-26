import type { useDesktopStore } from "./store/appStore";

type Dictation = Pick<
  ReturnType<typeof useDesktopStore.getState>,
  "recordingState" | "dictationSource" | "dictationOutcome"
>;

/**
 * From the start of a recording until its text is where it belongs. One made
 * for another app is "completed" before it is cleaned up and pasted: only its
 * outcome says that this is over.
 */
export const dictationIsBusy = ({
  recordingState,
  dictationSource,
  dictationOutcome,
}: Dictation): boolean =>
  recordingState === "requesting-permission" ||
  recordingState === "recording" ||
  recordingState === "uploading" ||
  (recordingState === "completed" &&
    dictationSource !== "app" &&
    !dictationOutcome);
