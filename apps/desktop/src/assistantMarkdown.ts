/**
 * The little Markdown an answer may have: paragraphs, headings, lists, quotes,
 * code, **bold** and *italic*. It becomes a list of blocks that the window
 * draws as elements. Whatever else there is, HTML and links included, is text.
 */

export type Words = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
};
export type ListItem = { level: number; label: string; words: Words[] };
export type Block =
  | { kind: "paragraph" | "heading" | "quote"; lines: Words[][] }
  | { kind: "list"; ordered: boolean; items: ListItem[] }
  | { kind: "code"; text: string };

/** The parts of a link end where they must: it is not looked for twice. */
const MARKED =
  /`([^`\n]+)`|\*\*(?=\S)([^\n]*?\S)\*\*|__(?=\S)([^\n]*?\S)__|(?<![\w*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\w*])|(?<!\w)_(?=[^\s_])([^_\n]*?[^\s_])_(?!\w)|!?\[([^[\]\n]{0,300})\]\(([^()\s]{0,2000})(?:\s[^()\n]{0,300})?\)|\\([\\`*_[\]()#+.!>-])/g;

/** A line of honest words is shorter. This one is shown as it is. */
const LONGEST_LINE = 6000;

/** The words of one line, and how they are written. */
export function wordsOf(
  line: string,
  as: Pick<Words, "bold" | "italic"> = {},
): Words[] {
  const words: Words[] = [];
  const add = (text: string, more: Partial<Words> = {}) => {
    const last = words.at(-1);
    if (!text) return;
    if (last && !last.code && !more.code) last.text += text;
    else words.push({ text, ...as, ...more });
  };
  if (line.length > LONGEST_LINE) return [{ text: line, ...as }];
  let from = 0;
  for (const match of line.matchAll(MARKED)) {
    const [whole, code, bold, bold2, italic, italic2, name, url, sign] = match;
    const before = line.slice(from, match.index);
    from = match.index + whole.length;
    add(before);
    const strong = bold ?? bold2;
    const slanted = italic ?? italic2;
    if (code !== undefined) add(code, { code: true });
    else if (strong !== undefined)
      words.push(...wordsOf(strong, { ...as, bold: true }));
    else if (slanted !== undefined)
      words.push(...wordsOf(slanted, { ...as, italic: true }));
    // Where it leads is said: nobody can be led somewhere else.
    else if (url !== undefined)
      add(name && name !== url ? `${name} (${url})` : url);
    else add(sign ?? "");
    // What follows is written as before.
    if (strong !== undefined || slanted !== undefined)
      words.push({ text: "", ...as });
  }
  add(line.slice(from));
  return words.filter(({ text }) => text);
}

const FENCE = /^\s*(```|~~~)/;
const HEADING = /^\s{0,3}#{1,6}\s+(.+?)\s*#*$/;
const ITEM = /^(\s*)(?:([-*+•])|(\d{1,3})[.)])\s+(.*)$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;
const RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;

/** Also of an answer that is still being written: a code block may be open. */
export function blocksOf(answer: string): Block[] {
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
    const heading = HEADING.exec(line)?.[1];
    if (heading) {
      blocks.push({ kind: "heading", lines: [wordsOf(heading)] });
      open = undefined;
      continue;
    }
    const item = ITEM.exec(line);
    if (item) {
      const [, indent = "", , number, text = ""] = item;
      const ordered = number !== undefined;
      const entry = {
        level: Math.min(3, Math.floor(indent.replace(/\t/g, "  ").length / 2)),
        label: ordered ? `${number}.` : "•",
        words: wordsOf(text),
      };
      if (open?.kind === "list" && (entry.level || open.ordered === ordered))
        open.items.push(entry);
      else start({ kind: "list", ordered, items: [entry] });
      continue;
    }
    const quoted = QUOTE.exec(line)?.[1];
    const kind = quoted === undefined ? "paragraph" : "quote";
    const words = wordsOf((quoted ?? line).trim());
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
