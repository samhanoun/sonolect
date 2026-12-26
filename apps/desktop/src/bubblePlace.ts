/**
 * Where the bubble sits, and whether it was put away for a while. The native
 * side keeps the place of each screen; this is what the main window knows.
 */
import { create } from "zustand";
import { isTauriRuntime } from "./desktopNative";
import type { BubbleEdge } from "./dictationBubble";
import { nativeProviderCall } from "./providerSettings";

export const HIDE_MS = 60 * 60_000;

export type BubblePlacement = {
  /** False where windows cannot be placed, as on Wayland. */
  movable: boolean;
  /** The same edge on every screen, or null once the bubble was dragged. */
  edge: BubbleEdge | null;
};

export const useBubblePlace = create<{
  placement: BubblePlacement | undefined;
  /** The bubble is not shown before this moment, dictation or not. */
  hiddenUntil: number | undefined;
}>(() => ({ placement: undefined, hiddenUntil: undefined }));

/** Asks the native side, after it moved the bubble or at the start. */
export async function findBubblePlace(): Promise<void> {
  if (!isTauriRuntime()) return;
  const placement = await nativeProviderCall<BubblePlacement | null>(
    "bubble_place",
  );
  if (placement) useBubblePlace.setState({ placement });
}

/** On every screen in the middle of this edge. Places of its own are over. */
export async function putBubble(edge: BubbleEdge): Promise<void> {
  const placement = await nativeProviderCall<BubblePlacement>("bubble_put", {
    edge,
  });
  useBubblePlace.setState({ placement });
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** Not kept over a restart: whoever starts Sonolect again wants to see it. */
export function hideBubbleForAnHour(now = Date.now()): void {
  clearTimeout(timer);
  timer = setTimeout(showBubbleAgain, HIDE_MS);
  useBubblePlace.setState({ hiddenUntil: now + HIDE_MS });
}

export function showBubbleAgain(): void {
  clearTimeout(timer);
  timer = undefined;
  if (useBubblePlace.getState().hiddenUntil !== undefined)
    useBubblePlace.setState({ hiddenUntil: undefined });
}
