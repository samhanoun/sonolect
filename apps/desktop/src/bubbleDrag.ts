/**
 * Tells a drag of the bubble from a click. The native side moves the window;
 * the page only says when that starts and ends.
 */
import { isDrag, type BubbleAction } from "./dictationBubble";

type Page = Pick<Window, "addEventListener" | "removeEventListener"> & {
  document: { documentElement: HTMLElement };
};

/** Returns what stops it. */
export function watchDrag(
  page: Page,
  say: (action: Extract<BubbleAction, "drag" | "drop" | "drag-cancel">) => void,
): () => void {
  const root = page.document.documentElement;
  let pressed: { x: number; y: number } | undefined;
  let dragged = false;
  let swallowClick = false;

  const down = (event: PointerEvent) => {
    // A finger does not move the pointer that the native side follows.
    if (event.button === 0 && event.pointerType !== "touch")
      pressed = { x: event.screenX, y: event.screenY };
  };
  const move = (event: PointerEvent) => {
    if (!pressed || dragged) return;
    if (!(event.buttons & 1)) {
      pressed = undefined;
      return;
    }
    if (!isDrag(pressed, { x: event.screenX, y: event.screenY })) return;
    dragged = true;
    // Only now: before, a button under the pointer would lose its click.
    root.setPointerCapture(event.pointerId);
    root.classList.add("is-dragged");
    say("drag");
  };
  const end = (keep: boolean) => {
    pressed = undefined;
    if (!dragged) return;
    dragged = false;
    root.classList.remove("is-dragged");
    // The click that follows was not meant for the button.
    swallowClick = true;
    setTimeout(() => {
      swallowClick = false;
    });
    say(keep ? "drop" : "drag-cancel");
  };
  const up = () => end(true);
  const lost = () => end(false);
  const click = (event: MouseEvent) => {
    if (!swallowClick) return;
    event.preventDefault();
    event.stopPropagation();
  };

  page.addEventListener("pointerdown", down);
  page.addEventListener("pointermove", move);
  page.addEventListener("pointerup", up);
  page.addEventListener("pointercancel", lost);
  page.addEventListener("lostpointercapture", lost);
  page.addEventListener("click", click, true);
  return () => {
    lost();
    page.removeEventListener("pointerdown", down);
    page.removeEventListener("pointermove", move);
    page.removeEventListener("pointerup", up);
    page.removeEventListener("pointercancel", lost);
    page.removeEventListener("lostpointercapture", lost);
    page.removeEventListener("click", click, true);
  };
}
