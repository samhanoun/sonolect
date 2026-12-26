/**
 * A chapter that is not quite XML, made ready for an HTML parser, which takes
 * a time that grows with the square of what it holds open:
 * - every tag that is opened is closed, and few are open at once;
 * - tags that only change the look of the text go, and so does every attribute
 *   that nobody reads. HTML opens both again in each paragraph until they are
 *   closed: a few hundred that never are make millions out of a small chapter.
 *
 * It goes through the text once, as an HTML parser does, and never back.
 */
export function tidyHtml(text: string): string {
  const open = new OpenTags();
  let tidy = "";
  let at = 0;
  for (;;) {
    const start = text.indexOf("<", at);
    if (start < 0) return tidy + text.slice(at);
    tidy += text.slice(at, start);
    TAG.lastIndex = start;
    const [, slash = "", written = ""] = TAG.exec(text) ?? [];
    if (!written) {
      if (text.startsWith(CDATA, start)) {
        const from = start + CDATA.length;
        const end = text.indexOf("]]>", from);
        at = end < 0 ? text.length : end + 3;
        const data = text.slice(from, end < 0 ? text.length : end);
        tidy += data.replaceAll("<", "&lt;");
        continue;
      }
      // A comment, a declaration, or only a "<".
      const isText = !/[!?/]/.test(text.charAt(start + 1));
      if (isText) tidy += "&lt;";
      at = isText ? start + 1 : endOfDeclaration(text, start);
      continue;
    }
    const tag = readAttributes(text, start + 1 + slash.length + written.length);
    if (!tag) return tidy;
    at = tag.end;
    // "m:math" is a formula too, to be left out with all that is in it.
    const name = written.toLowerCase().replace(/^[\w-]+:(?=(?:math|svg)$)/, "");
    if (UNREAD.has(name)) {
      if (!slash && !tag.isEmpty) at = endOfUnread(text, at, name);
    } else if (NO_CONTENT.has(name) || WHOLE.has(name)) {
      if (!slash) tidy += `<${name}${tag.kept}>`;
    } else if (slash) tidy += open.close(name);
    else {
      tidy += open.add(name, tag.kept);
      if (tag.isEmpty) tidy += open.close(name);
    }
  }
}

const TAG = /<(\/?)([a-z][^\s/>]*)/iy;
const CDATA = "<![CDATA[";

/** The web engine puts what is deeper than 512 side by side. */
const DEEPEST = 400;

const words = (text: string): ReadonlySet<string> => new Set(text.split(" "));
const LOOKS = words(
  "b big code em font i nobr plaintext s small strike strong tt u",
);
/** Their text is no text of the chapter, and can hold a "<" of its own. */
const UNREAD = words("iframe noembed noframes script style textarea title xmp");
const NO_CONTENT = words(
  "area base br col embed hr img input link meta source track wbr",
);
/** There is one of each, and it ends with the chapter. */
const WHOLE = words("body html");

const HEADINGS = words("h1 h2 h3 h4 h5 h6");
/** Tags that start a new paragraph. */
const BLOCKS = words(
  "address article aside blockquote center details dialog dir div dl " +
    "fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup " +
    "li dd dt main menu nav ol p pre section summary table ul",
);
/** What is in one of these ends nothing outside. */
const ROOMS = words("button caption object table td template th");
const BREAKS = new Set([...BLOCKS, ...ROOMS, "tr"]);
/** All that a list item can be in; a `<div>` in it does not end the item. */
const AROUND_ITEMS = new Set(
  [...BREAKS].filter((name) => !/^(?:address|div|p)$/.test(name)),
);

const PARAGRAPH = words("p");
const TABLE = words("table");
/** Their end also ends the cell they are around. */
const ROWS = words("tbody td tfoot th thead tr");
const NOTHING = words("");

const AROUND_HEADINGS = new Set(
  [...BREAKS].filter((name) => !HEADINGS.has(name)),
);

/**
 * Tags that are often left open. HTML closes one where the next of its kind
 * starts, unless one of the second list is between them.
 */
const ENDED_BY_THE_NEXT = new Map(
  (
    [
      ["a", BREAKS],
      ["li", AROUND_ITEMS],
      ["dd dt", AROUND_ITEMS],
      ["td th", TABLE],
      ["tr", TABLE],
      ["tbody tfoot thead", TABLE],
      ["rp rt", words("ruby")],
      ["option", words("select")],
      ["h1 h2 h3 h4 h5 h6", AROUND_HEADINGS],
    ] as const
  ).flatMap(([names, between]) => {
    const rule = { names: words(names), between };
    return [...rule.names].map((name) => [name, rule] as const);
  }),
);

/** How far back an open tag is looked for: nobody leaves more open. */
const FARTHEST = 100;

type OpenTag = {
  name: string;
  /** What stands for it, if anything does. */
  written: string;
  isDeep: boolean;
};

/** The tags that are open, as an HTML parser would hold them. */
class OpenTags {
  private readonly tags: OpenTag[] = [];
  /** How many there are of each name. */
  private readonly named = new Map<string, number>();
  private depth = 0;

  add(name: string, attributes: string): string {
    const count = this.named.get(name) ?? 0;
    const isLook = LOOKS.has(name);
    // One that closes has to find its own.
    if (isLook && !attributes && count === 0) return "";
    const rule = ENDED_BY_THE_NEXT.get(name);
    let written = rule ? this.closeOne(rule.names, rule.between) : "";
    if (BLOCKS.has(name)) written += this.closeOne(PARAGRAPH, ROOMS);
    const isDeep = this.depth >= DEEPEST;
    let tag = isLook ? (attributes ? "span" : "") : name;
    if (tag && isDeep) tag = BREAKS.has(name) ? "p" : "";
    else if (tag) this.depth += 1;
    this.tags.push({ name, written: tag, isDeep: isDeep || tag === "" });
    this.named.set(name, count + 1);
    return tag ? `${written}<${tag}${attributes}>` : written;
  }

  /** Closes the last one of that name, with what was left open inside. */
  close(name: string): string {
    const around = BREAKS.has(name) ? ROOMS : BREAKS;
    const between =
      name === "table" ? NOTHING : ROWS.has(name) ? TABLE : around;
    const closed = this.closeOne(new Set([name]), between);
    // Without a paragraph to end, a browser still starts a new line here.
    return name === "p" && !closed ? "</p>" : closed;
  }

  /** Nothing is closed when one of `between` was opened after it. */
  private closeOne(
    names: ReadonlySet<string>,
    between: ReadonlySet<string>,
  ): string {
    if (![...names].some((name) => this.named.get(name))) return "";
    const last = this.tags.length - 1;
    for (let at = last; at >= 0 && at > last - FARTHEST; at -= 1) {
      const { name } = this.tags[at] ?? { name: "" };
      if (names.has(name)) return this.closeFrom(at);
      if (between.has(name)) return "";
    }
    return "";
  }

  private closeFrom(at: number): string {
    let closed = "";
    for (const { name, written, isDeep } of this.tags.splice(at).reverse()) {
      this.named.set(name, (this.named.get(name) ?? 0) - 1);
      if (written) closed += `</${written}>`;
      if (!isDeep) this.depth -= 1;
    }
    return closed;
  }
}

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
      const written = [...kept].map(([name, value]) =>
        value.includes('"') ? ` ${name}='${value}'` : ` ${name}="${value}"`,
      );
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
    const isUsable =
      value.length < 1_000 && !(value.includes('"') && value.includes("'"));
    if (read && isUsable && !kept.has(read)) kept.set(read, value);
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
