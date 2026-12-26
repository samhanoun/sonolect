/**
 * Keeps music and other apps quiet while a dictation is recorded, if the user
 * wants that. The native side knows what it changed and puts it back.
 */
import { isTauriRuntime, isWindowsPlatform } from "./desktopNative";
import { isDictation } from "./dictationBubble";
import { useCall } from "./callStore";
import type { DictationMoment } from "./dictationSounds";
import { useDictationSettings } from "./dictationSettings";
import { useDesktopStore } from "./store/appStore";

export type MediaWhileDictating = "off" | "pause" | "mute";

/** Whether the microphone listens for a dictation, or is about to. */
export function listensForDictation({
  recordingState,
  dictationSource,
}: Pick<DictationMoment, "recordingState" | "dictationSource">): boolean {
  return (
    isDictation(dictationSource) &&
    (recordingState === "requesting-permission" ||
      recordingState === "recording")
  );
}

/** Runs in the main window. Only Windows can do this. Returns what stops it. */
export function startQuietMedia(): () => void {
  if (!isTauriRuntime() || !isWindowsPlatform()) return () => undefined;
  const core = import("@tauri-apps/api/core");
  const send = (command: string, args?: Record<string, unknown>) => {
    void core
      .then(({ invoke }) => invoke(command, args))
      .catch(() => undefined);
  };
  let quiet = false;
  const restore = () => {
    quiet = false;
    send("media_restore");
  };
  // The page was loaded anew in the middle of a dictation.
  restore();
  const stop = useDesktopStore.subscribe((state) => {
    const listening = listensForDictation(state);
    if (listening === quiet) return;
    if (!listening) {
      restore();
      return;
    }
    const how = useDictationSettings.getState().mediaWhileDictating;
    // During a call the sound of the computer is what the others say.
    if (how === "off" || useCall.getState().phase === "recording") return;
    quiet = true;
    send("media_quiet", { how });
  });
  return () => {
    stop();
    if (quiet) restore();
  };
}
