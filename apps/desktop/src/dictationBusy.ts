import type { useDesktopStore } from "./store/appStore";

type State = ReturnType<typeof useDesktopStore.getState>;
type Dictation = Pick<
  State,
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

/**
 * Whether the assistant has to wait: what is dictated into another app needs
 * the text model and the clipboard soon. Not for a recording of the Studio,
 * which needs neither and may take hours, nor for a start that was taken back.
 */
export const dictationComesFirst = (
  state: Dictation & Pick<State, "startCancelled">,
): boolean =>
  state.dictationSource !== "app" &&
  !(state.recordingState === "requesting-permission" && state.startCancelled) &&
  dictationIsBusy(state);

/**
 * Whether the user speaks to Sonolect now: into another app, or a question.
 * That is not meant for the others of a call. A recording of the Studio is
 * something else, it may go on beside a call for hours.
 */
export const speaksToSonolect = ({
  recordingState,
  dictationSource,
  startCancelled,
  startStopped,
  hearsLastWords,
  queuedCapture,
  queuedEnded,
}: Pick<
  State,
  | "recordingState"
  | "dictationSource"
  | "startCancelled"
  | "startStopped"
  | "hearsLastWords"
  | "queuedCapture"
  | "queuedEnded"
>): boolean =>
  (dictationSource !== "app" &&
    (recordingState === "recording" ||
      (recordingState === "requesting-permission" &&
        !startCancelled &&
        !startStopped) ||
      (recordingState === "uploading" && hearsLastWords === true))) ||
  (queuedCapture !== undefined && !queuedEnded);
