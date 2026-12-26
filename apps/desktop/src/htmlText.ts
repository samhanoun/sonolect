/** Formatted text from another app, as plain text. */

/** Tags that people write in a text, not in a program. */
const FORMATTED =
  /<\/(?:p|div|span|a|b|i|u|em|strong|li|ul|ol|h[1-6]|td|table)\s*>|<br\s*\/?>/i;

export const looksFormatted = (text: string) => FORMATTED.test(text);

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
  hellip: "…",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  laquo: "«",
  raquo: "»",
};

/** Puts the characters in the place of what stands for them: "&amp;". */
export function withoutEntities(text: string): string {
  return text.replace(
    /&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,8}));/gi,
    (whole, decimal?: string, hex?: string, name?: string) => {
      if (name) return NAMED[name.toLowerCase()] ?? whole;
      const code = decimal ? Number(decimal) : parseInt(hex ?? "", 16);
      return code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)
        ? String.fromCodePoint(code)
        : whole;
    },
  );
}

/** What a tag puts in its place, by its name: an end has a "/" before it. */
const BREAKS: Record<string, string> = {
  li: "\n- ",
  br: "\n",
  "/div": "\n",
  "/tr": "\n",
  "/ul": "\n",
  "/ol": "\n",
  "/p": "\n\n",
  "/table": "\n\n",
  ...Object.fromEntries(
    [1, 2, 3, 4, 5, 6].map((size) => [`/h${size}`, "\n\n"]),
  ),
};

const TAG = /<(\/?)([a-z][a-z0-9]*)\b([^<>]*)>/gi;
const HREF = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/i;

/** The words of a link, and where it leads when they do not say so. */
function linkText(said: string, address: string): string {
  const text = said.replace(/\s+/g, " ").trim();
  if (!/^(?:https?|mailto|tel):/i.test(address)) return text;
  const bare = address.replace(/^(?:mailto|tel):/i, "");
  return !text || text === address || text === bare
    ? bare
    : `${text} (${bare})`;
}

/**
 * The words of an HTML text, with its lines, its lists and its links. It comes
 * from a file of anybody: each step takes time in line with its length.
 */
export function htmlToText(html: string): string {
  const source = html
    .replace(/<!--[^]*?(?:-->|$)/g, "")
    .replace(/<(script|style)\b[^]*?(?:<\/\1\s*>|$)/gi, "")
    .split("\n")
    .map((line) => line.trim())
    .join(" ");
  const pieces: string[] = [];
  let link: { address: string; from: number } | undefined;
  let at = 0;
  for (const tag of source.matchAll(TAG)) {
    const [whole, end = "", name = "", inside = ""] = tag;
    pieces.push(source.slice(at, tag.index));
    at = tag.index + whole.length;
    const known = `${end}${name.toLowerCase()}`;
    if (known === "a") {
      const [, double, single] = HREF.exec(inside) ?? [];
      link = { address: (double ?? single ?? "").trim(), from: pieces.length };
    } else if (known === "/a" && link) {
      const said = pieces.splice(link.from).join("");
      pieces.push(linkText(said, link.address));
      link = undefined;
    } else pieces.push(BREAKS[known] ?? "");
  }
  pieces.push(source.slice(at));
  return withoutEntities(pieces.join(""))
    .split("\n")
    .map((line) => line.trimEnd().replace(/^[ \t]+/, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
