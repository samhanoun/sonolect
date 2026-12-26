/** How long something that was looked for stays lit up. */
const FOUND_MS = 2200;

let lit: HTMLElement | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Lights up `element` for a moment, so that the eye finds it. */
export function lightUp(element: HTMLElement) {
  clearTimeout(timer);
  lit?.classList.remove("studio-found");
  lit = element;
  element.classList.add("studio-found");
  timer = setTimeout(() => element.classList.remove("studio-found"), FOUND_MS);
}
