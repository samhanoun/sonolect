/** Opens a link of a note in the browser of the user, and only on a click. */
import { isTauriRuntime } from "./desktopNative";

export async function openLink(url: string): Promise<void> {
  if (!isTauriRuntime()) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("open_link", { url });
}
