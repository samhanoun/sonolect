import { useLayoutEffect, type RefObject } from "react";

/**
 * Tells the page how much room a bar takes at the bottom, in `property`. The
 * recording dock then stands above it, and is never covered.
 */
export function useLift(
  bar: RefObject<HTMLElement | null>,
  property: "--reader-bar" | "--reader-mini",
) {
  useLayoutEffect(() => {
    const element = bar.current;
    if (!element) return;
    const { style } = document.documentElement;
    const tell = () =>
      style.setProperty(property, `${Math.ceil(element.offsetHeight)}px`);
    tell();
    const observer = new ResizeObserver(tell);
    observer.observe(element);
    return () => {
      observer.disconnect();
      style.removeProperty(property);
    };
  }, [bar, property]);
}
