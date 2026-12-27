import { create } from "zustand";
import type { SavedCapture } from "./captureStorage";
import { isTauriRuntime } from "./desktopNative";
import { nativeProviderCall } from "./providerSettings";

/** The recordings, for a page that only wants to offer their tags. */
export const useLibraryTags = create<{ captures: readonly SavedCapture[] }>(
  () => ({ captures: [] }),
);

/** Reads them. Without them only the tags of the notes are offered. */
export async function loadLibraryTags(): Promise<void> {
  if (!isTauriRuntime()) return;
  const captures = await nativeProviderCall<SavedCapture[]>(
    "list_local_captures",
  ).catch(() => []);
  useLibraryTags.setState({ captures });
}
