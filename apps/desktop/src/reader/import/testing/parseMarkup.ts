/**
 * A small XML and HTML parser for the tests: node has no `DOMParser`. It
 * knows what the test documents use, and refuses XML that is not well-formed
 * as the real one does. Not for the app.
 */
import type { MarkupElement, MarkupNode, MarkupParsers } from "../markup";

type Node = {
  nodeType: number;
  nodeValue: string | null;
  firstChild: Node | null;
  nextSibling: Node | null;
  last?: Node;
  name?: string;
  localName?: string;
  attributes?: { name: string; localName: string; value: string }[];
};

const TOKEN =
  /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[!?][^>]*>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>|[^<]+|</g;
const ATTRIBUTE = /([\w:.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};
const NO_CONTENT = /^(?:br|hr|img|link|meta|input)$/;

export const testParsers: MarkupParsers = {
  parseXml: (text) => parse(text, false),
  parseHtml: (text) => parse(text, true),
};

class NotWellFormed extends Error {}

function parse(text: string, html: boolean): MarkupElement | null {
  const root = element("#document", "");
  const open = [root];
  try {
    for (const token of text.matchAll(TOKEN)) {
      const [source, data, closing, name = "", attributes = "", empty] = token;
      const parent = open.at(-1)!;
      if (data !== undefined) append(parent, textNode(data));
      else if (/^<[!?]/.test(source)) continue;
      else if (name === "") {
        if (source === "<" && !html) throw new NotWellFormed();
        if (open.length > 1) append(parent, textNode(unescape(source, html)));
      } else if (closing) close(open, name, html);
      else {
        const child = element(name, attributes, html);
        append(parent, child);
        if (html ? !NO_CONTENT.test(name) : !empty) open.push(child);
      }
    }
    if (!html && open.length !== 1) throw new NotWellFormed();
  } catch (error) {
    if (error instanceof NotWellFormed) return null;
    throw error;
  }
  let node: MarkupNode | null = root.firstChild;
  while (node && node.nodeType !== 1) node = node.nextSibling;
  return node as MarkupElement | null;
}

function close(open: Node[], name: string, html: boolean) {
  if (open.at(-1)?.name === name) open.pop();
  else if (!html) throw new NotWellFormed();
  else {
    const at = open.map((one) => one.name).lastIndexOf(name);
    if (at > 0) open.length = at;
  }
}

function append(parent: Node, child: Node) {
  if (parent.last) parent.last.nextSibling = child;
  else parent.firstChild = child;
  parent.last = child;
}

function element(name: string, attributes: string, html = false): Node {
  return {
    nodeType: 1,
    nodeValue: null,
    firstChild: null,
    nextSibling: null,
    name,
    localName: html ? name.toLowerCase() : withoutPrefix(name),
    attributes: [...attributes.matchAll(ATTRIBUTE)].map((found) => ({
      name: found[1] ?? "",
      localName: html ? (found[1] ?? "") : withoutPrefix(found[1] ?? ""),
      value: unescape(found[2] ?? found[3] ?? found[4] ?? "", true),
    })),
  };
}

function textNode(value: string): Node {
  return { nodeType: 3, nodeValue: value, firstChild: null, nextSibling: null };
}

function withoutPrefix(name: string): string {
  return name.slice(name.indexOf(":") + 1);
}

function unescape(text: string, html: boolean): string {
  return text.replace(/&(#?\w+);/g, (source, name: string) => {
    if (name.startsWith("#x")) return character(parseInt(name.slice(2), 16));
    if (name.startsWith("#")) return character(Number(name.slice(1)));
    if (ENTITIES[name]) return ENTITIES[name];
    if (!html) throw new NotWellFormed();
    return name === "nbsp" ? "\u00a0" : source;
  });
}

function character(code: number): string {
  return String.fromCodePoint(code);
}
