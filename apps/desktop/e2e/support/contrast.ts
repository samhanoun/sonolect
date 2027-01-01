import type { Page } from "@playwright/test";

/** A text, an icon or the edge of a field that is hard to see. */
export type Faint = {
  what: string;
  where: string;
  ratio: number;
  needed: number;
  colours: string;
};

/**
 * Measures what is on the page as WCAG AA does: 4.5:1 for texts, 3:1 for large
 * ones, for icons that stand alone and for the edges of fields. What is
 * disabled is left out, as WCAG does.
 */
export function faintThings(page: Page): Promise<Faint[]> {
  return page.evaluate(() => {
    // A colour that is still changing says nothing about the one that stays.
    for (const change of document.getAnimations())
      if (change instanceof CSSTransition) change.finish();
    type Colour = { r: number; g: number; b: number; a: number };
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const brush = canvas.getContext("2d", { willReadFrequently: true })!;
    const read = (css: string): Colour => {
      const plain = /^rgba?\(([^)]+)\)$/.exec(css)?.[1]?.split(/[ ,/]+/);
      if (plain) {
        const [r = 0, g = 0, b = 0, a = 1] = plain.map(Number);
        return { r, g, b, a };
      }
      brush.clearRect(0, 0, 1, 1);
      brush.fillStyle = css;
      brush.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, a = 0] = brush.getImageData(0, 0, 1, 1).data;
      return { r, g, b, a: a / 255 };
    };
    const over = (top: Colour, below: Colour): Colour => ({
      r: top.r * top.a + below.r * (1 - top.a),
      g: top.g * top.a + below.g * (1 - top.a),
      b: top.b * top.a + below.b * (1 - top.a),
      a: 1,
    });
    const light = ({ r, g, b }: Colour) => {
      const [red, green, blue] = [r, g, b].map((channel) => {
        const part = channel / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      }) as [number, number, number];
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    const ratioOf = (one: Colour, other: Colour) => {
      const [a, b] = [light(one), light(other)];
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    const upwards = (element: Element) => {
      const all: Element[] = [];
      for (let at: Element | null = element; at; at = at.parentElement) {
        all.push(at);
        // What is in the top layer has nothing of the page behind it.
        if (at instanceof HTMLDialogElement && at.open) break;
      }
      return all;
    };
    const ground = (element: Element) => {
      let colour = read(
        getComputedStyle(document.documentElement).backgroundColor,
      );
      if (colour.a === 0)
        colour = read(getComputedStyle(document.body).backgroundColor);
      colour = { ...colour, a: 1 };
      for (const each of upwards(element).reverse())
        colour = over(read(getComputedStyle(each).backgroundColor), colour);
      return colour;
    };
    const opacity = (element: Element) =>
      upwards(element).reduce(
        (all, each) => all * Number(getComputedStyle(each).opacity),
        1,
      );
    const shown = (element: Element) =>
      element.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
      }) && element.getClientRects().length > 0;
    const disabled = (element: Element) =>
      element.closest(":disabled, [aria-disabled='true']") !== null ||
      (element.closest("label")?.querySelector(":disabled") ?? null) !== null;
    const hex = ({ r, g, b }: Colour) =>
      `#${[r, g, b].map((part) => Math.round(part).toString(16).padStart(2, "0")).join("")}`;
    const place = (element: Element) =>
      upwards(element)
        .slice(0, 3)
        .map((each) =>
          [
            each.localName,
            ...(each.getAttribute("class")?.split(/\s+/).filter(Boolean) ?? []),
          ].join("."),
        )
        .reverse()
        .join(" > ");

    const found = new Map<string, Faint>();
    const judge = (
      element: Element,
      what: string,
      css: string,
      needed: number,
      behind = ground(element),
    ) => {
      const colour = read(css);
      const seen = over({ ...colour, a: colour.a * opacity(element) }, behind);
      const ratio = Math.round(ratioOf(seen, behind) * 100) / 100;
      if (ratio >= needed) return;
      const where = place(element);
      found.set(`${where} ${what} ${ratio}`, {
        what,
        where,
        ratio,
        needed,
        colours: `${hex(seen)} on ${hex(behind)}`,
      });
    };

    const texts = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    for (let node = texts.nextNode(); node; node = texts.nextNode()) {
      const element = node.parentElement;
      const text = node.textContent?.trim() ?? "";
      if (!element || !text || element.closest("option, script, style"))
        continue;
      if (!shown(element) || disabled(element)) continue;
      const style = getComputedStyle(element);
      const size = parseFloat(style.fontSize);
      const large =
        size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      judge(element, `"${text.slice(0, 40)}"`, style.color, large ? 3 : 4.5);
    }
    for (const field of document.querySelectorAll<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >("input, textarea, select")) {
      if (!shown(field) || disabled(field)) continue;
      const style = getComputedStyle(field);
      // A tick box has no text. A drawn one shows by its knob what it is.
      if (/^(checkbox|radio)$/.test(field.type)) {
        if (style.appearance === "none")
          judge(
            field,
            "knob",
            getComputedStyle(field, "::after").backgroundColor,
            3,
          );
      } else judge(field, "value", style.color, 4.5);
      if ("placeholder" in field && field.placeholder)
        judge(
          field,
          "placeholder",
          getComputedStyle(field, "::placeholder").color,
          4.5,
        );
      // Without an edge, its text is what shows where it is.
      if (read(style.borderTopColor).a > 0 && field.parentElement)
        judge(
          field,
          "edge",
          style.borderTopColor,
          3,
          ground(field.parentElement),
        );
    }
    for (const icon of document.querySelectorAll("button svg, a svg")) {
      const button = icon.closest("button, a")!;
      if (button.textContent?.trim() || !shown(icon) || disabled(button))
        continue;
      judge(icon, "icon", getComputedStyle(icon).color, 3);
    }
    return [...found.values()].sort((a, b) => a.ratio - b.ratio);
  });
}
