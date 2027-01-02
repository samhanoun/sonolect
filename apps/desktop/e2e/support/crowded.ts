import type { Page } from "@playwright/test";

/**
 * Texts that lie over each other, texts without room for a letter, and buttons
 * that stick out of their row. A page that is not too wide can have all three.
 */
export const crowded = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const main = document.querySelector(".studio-main")!;
    const name = (element: Element) =>
      (element.getAttribute("aria-label") ?? element.textContent ?? "")
        .trim()
        .slice(0, 40);
    const seen = (element: Element) =>
      element.checkVisibility({ opacityProperty: true }) &&
      element.getBoundingClientRect().width !== 1 &&
      // Only for a screen reader, and wider than that with large texts.
      getComputedStyle(element).clipPath !== "inset(50%)";
    const texts: { of: Element; box: DOMRect }[] = [];
    const squeezed: string[] = [];
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode;
      const of = text.parentElement!;
      if (!text.textContent?.trim() || !seen(of)) continue;
      if (of.closest("option, textarea, .studio-look-picture")) continue;
      const own = of.getBoundingClientRect();
      if (getComputedStyle(of).display !== "inline" && own.width < 8)
        squeezed.push(`no room: ${name(of)}`);
      const range = document.createRange();
      range.selectNodeContents(text);
      // What a line cuts off with an ellipsis lies over nothing.
      const cut = getComputedStyle(of).overflowX !== "visible";
      for (const { x, y, width, height } of range.getClientRects()) {
        const right = cut ? Math.min(x + width, own.right) : x + width;
        if (right > x)
          texts.push({ of, box: new DOMRect(x, y, right - x, height) });
      }
    }
    const over = texts.flatMap(({ of, box }, index) =>
      texts
        .slice(index + 1)
        .filter(
          (other) =>
            other.of !== of &&
            Math.min(box.right, other.box.right) -
              Math.max(box.left, other.box.left) >
              2 &&
            Math.min(box.bottom, other.box.bottom) -
              Math.max(box.top, other.box.top) >
              4,
        )
        .map((other) => `${name(of)} lies over ${name(other.of)}`),
    );
    const outside = [...main.querySelectorAll("button")]
      .filter(seen)
      .filter(
        (button) =>
          // A row that is moved sideways has more than fits, on purpose.
          getComputedStyle(button.parentElement!).overflowX === "visible" &&
          button.getBoundingClientRect().right >
            button.parentElement!.getBoundingClientRect().right + 1,
      )
      .map((button) => `out of its row: ${name(button)}`);
    return [...new Set([...over, ...squeezed, ...outside])];
  });
