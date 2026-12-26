/**
 * A chapter that is not quite XML, made ready for an HTML parser. The tags
 * that only change the look of the text go, and so does every attribute that
 * nobody reads. HTML opens both again in each paragraph until they are closed:
 * a few hundred that never are make millions out of a small chapter.
 *
 * It goes through the text once, as an HTML parser does, and never back.
 */
export function tidyHtml(text: string): string {
  let tidy = "";
  let at = 0;
  for (;;) {
    const start = text.indexOf("<", at);
    if (start < 0) return tidy + text.slice(at);
    tidy += text.slice(at, start);
    TAG.lastIndex = start;
    const [, slash = "", written = ""] = TAG.exec(text) ?? [];
    if (!written) {
      // A comment, a declaration, or only a "<".
      const isText = !/[!?/]/.test(text.charAt(start + 1));
      if (isText) tidy += "&lt;";
      at = isText ? start + 1 : endOfDeclaration(text, start);
      continue;
    }
    const tag = readAttributes(text, start + 1 + slash.length + written.length);
    if (!tag) return tidy;
    at = tag.end;
    const name = written.toLowerCase();
    if (LOOKS.has(name) || (slash && UNREAD.has(name))) continue;
    if (slash) {
      tidy += `</${name}>`;
      continue;
    }
    if (UNREAD.has(name)) {
      if (!tag.isEmpty) at = endOfUnread(text, at, name);
      continue;
    }
    tidy += `<${name}${tag.kept}>`;
    // `<p/>` would stay open in HTML.
    if (tag.isEmpty && !NO_CONTENT.has(name)) tidy += `</${name}>`;
  }
}

const TAG = /<(\/?)([a-z][^\s/>]*)/iy;

const LOOKS = new Set(
  "b big code em font i nobr plaintext s small strike strong tt u".split(" "),
);
/** Their text is no text of the chapter, and can hold a "<" of its own. */
const UNREAD = new Set(
  "iframe noembed noframes script style textarea title xmp".split(" "),
);
const NO_CONTENT = new Set(
  "area base br col embed hr img input link meta source track wbr".split(" "),
);
/** By their names without a prefix: a tag keeps five at the most. */
const READ = /^(?:[\w-]+:)?(hidden|href|id|role|type)$/i;

const NAME = /[^\s/>=][^\s/>=]*|=[^\s/>=]*/y;
const BARE_VALUE = /[^\s>]*/y;
const SPACE = /\s*/y;

type Attributes = {
  /** Those that are read, as they are written in a tag. */
  kept: string;
  isEmpty: boolean;
  /** After the ">". */
  end: number;
};

/** The rest of a tag, or undefined when the text ends before it does. */
function readAttributes(text: string, from: number): Attributes | undefined {
  const kept = new Map<string, string>();
  let at = from;
  const take = (pattern: RegExp) => {
    pattern.lastIndex = at;
    const found = pattern.exec(text)?.[0] ?? "";
    at += found.length;
    return found;
  };
  for (;;) {
    take(SPACE);
    const sign = text.charAt(at);
    if (sign === "") return undefined;
    if (sign === ">") {
      const written = [...kept].map(([name, value]) => ` ${name}="${value}"`);
      const isEmpty = at > from && text.charAt(at - 1) === "/";
      return { kept: written.join(""), isEmpty, end: at + 1 };
    }
    if (sign === "/") {
      at += 1;
      continue;
    }
    const name = take(NAME);
    take(SPACE);
    let value = "";
    if (text.charAt(at) === "=") {
      at += 1;
      take(SPACE);
      const quote = text.charAt(at);
      if (quote === '"' || quote === "'") {
        const end = text.indexOf(quote, at + 1);
        if (end < 0) return undefined;
        value = text.slice(at + 1, end);
        at = end + 1;
      } else value = take(BARE_VALUE);
    }
    const read = READ.exec(name)?.[1]?.toLowerCase();
    if (read && value.length < 1_000 && !kept.has(read))
      kept.set(read, value.replaceAll('"', "&quot;"));
  }
}

function endOfDeclaration(text: string, start: number): number {
  const isComment = text.startsWith("<!--", start);
  const end = isComment
    ? text.indexOf("-->", start + 2)
    : text.indexOf(">", start);
  if (end < 0) return text.length;
  return end + (isComment ? 3 : 1);
}

function endOfUnread(text: string, from: number, name: string): number {
  const close = new RegExp(`</${name}(?=[\\s/>])`, "gi");
  close.lastIndex = from;
  return close.exec(text)?.index ?? text.length;
}
