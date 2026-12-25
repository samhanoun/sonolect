import type { DictationSource } from "./dictationBubble";
import { useDesktopStore } from "./store/appStore";

/** The push-to-talk key went down. */
export function startPushToTalk(source: DictationSource): void {
  const store = useDesktopStore.getState();
  if (store.recordingState === "uploading") {
    // The last phrase is still being transcribed: this one starts right after
    // it, if the key is still held by then.
    store.queueCapture(source);
    return;
  }
  if (
    store.recordingState === "completed" ||
    store.recordingState === "error"
  ) {
    store.resetVoiceCapture();
  }
  void store.startVoiceCapture(source);
}

/** The push-to-talk key was let go. */
export function stopPushToTalk(): void {
  const { recordingState, queueCapture, stopVoiceCapture } =
    useDesktopStore.getState();
  queueCapture(undefined);
  if (
    recordingState === "recording" ||
    recordingState === "requesting-permission"
  ) {
    stopVoiceCapture();
  }
}
