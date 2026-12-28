/** The small windows have no frame: their head is what they are moved by. */
import type { PointerEvent } from "react";

export function dragWindow(event: PointerEvent<HTMLElement>): void {
  if (event.button !== 0 || (event.target as Element).closest("button")) return;
  void import("@tauri-apps/api/window")
    .then(({ getCurrentWindow }) => getCurrentWindow().startDragging())
    .catch(() => undefined);
}
