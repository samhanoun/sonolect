/**
 * The little Markdown an answer may have: paragraphs, headings, lists, quotes,
 * code, **bold** and *italic*. It becomes a list of blocks that the window
 * draws as elements. Whatever else there is, HTML and links included, is text.
 *
 * A note of the user's (`as.note`) also has boxes to tick, and links that open
 * when they are clicked.
 */

export type Words = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  /** In a note: the page of the web it leads to. */
  link?: string;
};
export type ListItem = {
  level: number;
  label: string;
  words: Words[];
  /** In a note: a box to tick, and the line of the text it is in. */
  box?: { line: number; ticked: boolean };
};
export type Block =
  | {
      kind: "paragraph" | "heading" | "quote";
      lines: Words[][];
      /** Of a heading in a note: 1 is the largest. */
      level?: number;
    }
  | { kind: "list"; ordered: boolean; items: ListItem[] }
  | { kind: "code"; text: string };

/**
 * What is bold ends before the next sign that can begin something bold, and
 * the parts of a link end where they must: no part of a line is looked at once
 * for each sign in front of it.
 */
const MARKED =
  /`([^`\n]+)`|\*\*(?=\S)((?:(?!\*\*\S)[^\n])*?\S)\*\*|(?<!\w)__(?=\S)((?:(?!(?<!\w)__\S)[^\n])*?\S)__(?!\w)|(?<![\w*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\w*])|(?<!\w)_(?=[^\s_])([^_\n]*?[^\s_])_(?!\w)|!?\[([^[\]\n]{0,300})\]\(([^()\s]{0,2000})(?:\s[^()\n]{0,300})?\)|\\([\\`*_[\]()#+.!>-])/g;

/** A line of honest words is shorter. This one is shown as it is. */
const LONGEST_LINE = 6000;

type As = Pick<Words, "bold" | "italic"> & { note?: boolean };

/** It ends before a link with a name that follows it without a blank. */
const BARE_LINK =
  /\bhttps?:\/\/(?:(?!!?\[[^[\]\n]{0,300}\]\()[^\s<>"“”„«»`*]){1,2000}/gi;

/** In a note, "_" and "__" within an address belong to it. */
const MARKED_OR_LINK = new RegExp(`${MARKED.source}|${BARE_LINK.source}`, "gi");

/** What ends the sentence, or its brackets, is not part of the address. */
function withoutEnd(address: string): string {
  let closes = 0;
  for (const sign of address)
    closes += sign === ")" ? 1 : sign === "(" ? -1 : 0;
  let end = address.length;
  for (; end > 0; end -= 1) {
    const last = address[end - 1]!;
    if (last === ")" && closes > 0) closes -= 1;
    else if (!".,;:!?'’…".includes(last)) break;
  }
  return address.slice(0, end);
}

const isPage = (address: string) =>
  /^https?:\/\/[^/?#\\\s@]+(?:[/?#]|$)/i.test(address);

/**
 * An address as the browser gets it: a letter of another script that only
 * looks like one of these is not shown as that letter.
 */
export function addressOpened(link: string): string {
  try {
    return new URL(link).href;
  } catch {
    return link;
  }
}

/** Addresses in a text, as the user wrote them. */
function withLinks(text: string): Partial<Words>[] {
  const parts: Partial<Words>[] = [];
  let from = 0;
  for (const { 0: found, index } of text.matchAll(BARE_LINK)) {
    const link = withoutEnd(found);
    if (!isPage(link)) continue;
    parts.push({ text: text.slice(from, index) }, { text: link, link });
    from = index + link.length;
  }
  return [...parts, { text: text.slice(from) }];
}

/** Signs that nobody sees, some of which turn the ones after them round. */
const UNSEEN = /\p{Cf}/gu;

/** Those that turn the signs after them round, whatever they are. */
const TURNS = /[\u202A-\u202E\u2066-\u2069]/g;

/** The site an address leads to, without what makes no difference. */
function siteOf(address: string): string | undefined {
  try {
    const { host, username } = new URL(
      /^https?:/i.test(address) ? address : `https://${address}`,
    );
    // What is before an "@" only looks like the site.
    return username ? undefined : host.replace(/^www\./, "");
  } catch {
    return undefined;
  }
}

/** A dot between two letters, and the letters that look like one. */
const DOTTED =
  /[^.。\u06D4\u0701\u0702\uA4F8\uA60E\u{10A50}\u{1D16D}][.。\u06D4\u0701\u0702\uA4F8\uA60E\u{10A50}\u{1D16D}][^.。]/u;

/**
 * The name of a link that looks like an address of its own says where it
 * leads, too: it could name another page.
 */
function nameOf(name: string, link: string): string {
  // What is shown is what was looked at: turned round, it reads as another,
  // and a blank that is too thin to be seen makes one address of two words.
  const wide = name.replace(/\s/g, " ");
  const shown = wide.replace(UNSEEN, "");
  const addresses = shown
    .normalize("NFKC")
    .split(/\s+/)
    .filter((word) => DOTTED.test(word));
  // Some emoji are held together by such signs.
  if (!addresses.length) return wide.replace(TURNS, "");
  const site = siteOf(link);
  return addresses.every((word) => siteOf(word) === site)
    ? shown
    : `${shown} (${addressOpened(link)})`;
}

/** The words of one line, and how they are written. */
export function wordsOf(line: string, { note, ...as }: As = {}): Words[] {
  const words: Words[] = [];
  const put = (text: string, more: Partial<Words> = {}) => {
    const last = words.at(-1);
    if (!text) return;
    if (last && ![last, more].some(({ code, link }) => code || link))
      last.text += text;
    else words.push({ text, ...as, ...more });
  };
  const add = (text: string, more: Partial<Words> = {}) => {
    if (!note || more.code || more.link) return put(text, more);
    for (const { text: part = "", ...rest } of withLinks(text)) put(part, rest);
  };
  if (line.length > LONGEST_LINE) return [{ text: line, ...as }];
  const own = note ? { note } : {};
  let from = 0;
  for (const match of line.matchAll(note ? MARKED_OR_LINK : MARKED)) {
    const [whole, code, bold, bold2, italic, italic2, name, url, sign] = match;
    const before = line.slice(from, match.index);
    from = match.index + whole.length;
    add(before);
    const strong = bold ?? bold2;
    const slanted = italic ?? italic2;
    if (code !== undefined) add(code, { code: true });
    else if (strong !== undefined)
      words.push(...wordsOf(strong, { ...as, bold: true, ...own }));
    else if (slanted !== undefined)
      words.push(...wordsOf(slanted, { ...as, italic: true, ...own }));
    else if (note && url !== undefined && isPage(url))
      add(nameOf(name || url, url), { link: url });
    // Where it leads is said: nobody can be led somewhere else.
    else if (url !== undefined)
      put(name && name !== url ? `${name} (${url})` : url);
    // An address has none of these parts.
    else add(sign ?? whole);
    // What follows is written as before.
    if (strong !== undefined || slanted !== undefined)
      words.push({ text: "", ...as });
  }
  add(line.slice(from));
  return words.filter(({ text }) => text);
}

const FENCE = /^\s*(```|~~~)/;
/** With "s", the rest of a line is all of it: nothing is looked for twice. */
const HEADING = /^\s{0,3}(#{1,6})\s+(\S.*)$/s;
const ITEM = /^(\s*)(?:([-*+•])|(\d{1,3})[.)])\s+(.*)$/s;
const BOX = /^\[([ xX])\](?:\s+(.*))?$/s;
const QUOTE = /^\s{0,3}>\s?(.*)$/s;
const RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;

/** "## Plan ##": such signs at the end belong to it. Those of "C#" do not. */
function withoutSigns(heading: string): string {
  let end = heading.length;
  while (heading[end - 1] === "#") end -= 1;
  const isSign = end > 0 && /\s/.test(heading[end - 1]!);
  return isSign ? heading.slice(0, end).trimEnd() : heading;
}

/** Also of an answer that is still being written: a code block may be open. */
export function blocksOf(
  answer: string,
  { note = false }: { note?: boolean } = {},
): Block[] {
  const blocks: Block[] = [];
  const lines = answer.replace(/\r\n?/g, "\n").split("\n");
  /** The block the next line may belong to. Nothing after an empty line. */
  let open: Block | undefined;
  const start = (block: Block) => {
    blocks.push(block);
    open = block;
  };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    const fence = FENCE.exec(line)?.[1];
    if (fence) {
      const code: string[] = [];
      while (++index < lines.length && !lines[index]!.trim().startsWith(fence))
        code.push(lines[index]!);
      blocks.push({ kind: "code", text: code.join("\n") });
      open = undefined;
      continue;
    }
    if (!line.trim() || RULE.test(line)) {
      // A list goes on after an empty line, as long as items follow.
      if (open?.kind !== "list" || RULE.test(line)) open = undefined;
      continue;
    }
    const [, signs = "", heading] = HEADING.exec(line) ?? [];
    if (heading) {
      blocks.push({
        kind: "heading",
        lines: [wordsOf(withoutSigns(heading.trimEnd()), { note })],
        ...(note ? { level: signs.length } : {}),
      });
      open = undefined;
      continue;
    }
    const item = ITEM.exec(line);
    if (item) {
      const [, indent = "", , number, text = ""] = item;
      const ordered = number !== undefined;
      const [, sign, words] = (note && BOX.exec(text)) || [];
      const entry = {
        level: Math.min(3, Math.floor(indent.replace(/\t/g, "  ").length / 2)),
        label: ordered ? `${number}.` : "•",
        words: wordsOf(sign ? (words ?? "") : text, { note }),
        ...(sign ? { box: { line: index, ticked: sign !== " " } } : {}),
      };
      if (open?.kind === "list" && (entry.level || open.ordered === ordered))
        open.items.push(entry);
      else start({ kind: "list", ordered, items: [entry] });
      continue;
    }
    const quoted = QUOTE.exec(line)?.[1];
    const kind = quoted === undefined ? "paragraph" : "quote";
    const words = wordsOf((quoted ?? line).trim(), { note });
    if (open?.kind === "list" && /^\s/.test(line)) {
      const last = open.items.at(-1);
      last?.words.push({ text: " " }, ...words);
    } else if (open?.kind === kind) open.lines.push(words);
    else start({ kind, lines: [words] });
  }
  return blocks;
}

const written = (words: readonly Words[]) =>
  words.map(({ text }) => text).join("");

/** The answer without its marks, to paste, copy or keep. */
export function plainText(answer: string): string {
  return blocksOf(answer)
    .map((block) => {
      switch (block.kind) {
        case "code":
          return block.text;
        case "list":
          return block.items
            .map(
              ({ level, label, words }) =>
                `${"  ".repeat(level)}${block.ordered || label !== "•" ? label : "-"} ${written(words)}`,
            )
            .join("\n");
        default:
          return block.lines.map(written).join("\n");
      }
    })
    .join("\n\n")
    .trim();
}

/** Signs of code, markup, paths and names: ` and # belong to such a text. */
const CODE = /[\\{}<>=;$|]|^[ \t]+\S|__|\w_\w|\w\(\)/m;
const FENCED = /^[ \t]*(```|~~~)[^\n]*\n([^]*?)\n?[ \t]*\1[ \t]*$/;

/**
 * A changed text, without the few marks a model likes to put on one that had
 * none. Everything else stays: in code, a path or a name such as __init__ the
 * same signs are part of the text.
 */
function likeSelection(answer: string, selection: string): string {
  const code = !/^[ \t]*(?:```|~~~)/m.test(selection) && FENCED.exec(answer);
  if (code) return code[2]!;
  let text = answer;
  if (!selection.includes("**"))
    text = text.replace(
      /(?<![\w*/])\*\*(?=[^\s*/])([^*\n]{0,2000}[^\s*/])\*\*(?![\w*(/])/g,
      "$1",
    );
  if (CODE.test(selection)) return text;
  if (!selection.includes("`"))
    text = text.replace(/`([^`\n]{1,2000})`/g, "$1");
  if (!/^#/m.test(selection)) text = text.replace(/^#{1,6} +(?=\S)/gm, "");
  return text;
}

/** An answer in plain words, to copy or keep. */
export const answerText = (answer: string, selection = "") =>
  selection.trim()
    ? likeSelection(answer.trim(), selection)
    : plainText(answer);

/**
 * What goes to the cursor or over the selection. The space around a selection
 * is the layout of the text: the model does not get it, so it cannot keep it.
 */
export function pasteText(answer: string, selection = ""): string {
  const text = answerText(answer, selection);
  if (!selection.trim()) return text;
  const before = selection.slice(
    0,
    selection.length - selection.trimStart().length,
  );
  return before + text + selection.slice(selection.trimEnd().length);
}
