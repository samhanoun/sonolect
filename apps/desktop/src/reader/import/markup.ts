import { ImportError } from "./errors";
import { MAX_TAGS } from "./limits";
import { tidyHtml } from "./looseHtml";
import type { Steps } from "./steps";
import { decodeText } from "./text";

/**
 * What the importers use of a DOM. The parsers are passed in: the web engine
 * has `DOMParser`, the tests bring their own. A parsed document is only read,
 * never put in the page, so nothing in it can run or load.
 */
export type MarkupNode = {
  readonly nodeType: number;
  readonly nodeValue: string | null;
  readonly firstChild: MarkupNode | null;
  readonly nextSibling: MarkupNode | null;
};

export type MarkupElement = MarkupNode & {
  readonly localName: string;
  readonly attributes: ArrayLike<{
    readonly name: string;
    readonly localName: string;
    readonly value: string;
  }>;
};

export type MarkupParsers = {
  /** The root element, or null when the text is not well-formed. */
  parseXml: (text: string) => MarkupElement | null;
  parseHtml: (text: string) => MarkupElement | null;
};

export const domParsers: MarkupParsers = {
  parseXml(text) {
    const parsed = new DOMParser().parseFromString(text, "application/xml");
    // The error is an element, at the root or inside what was read before it.
    return parsed.getElementsByTagName("parsererror").length > 0
      ? null
      : parsed.documentElement;
  },
  parseHtml(text) {
    return new DOMParser().parseFromString(text, "text/html").documentElement;
  },
};

const ELEMENT = 1;
const TEXT = 3;
const CDATA = 4;

function isElement(node: MarkupNode): node is MarkupElement {
  return node.nodeType === ELEMENT;
}

/** The bytes of an XML or HTML file, in the encoding that the file names. */
export function decodeMarkup(bytes: Uint8Array): string {
  const start = new TextDecoder("windows-1252").decode(bytes.subarray(0, 1024));
  const named =
    /^\s*<\?xml[^>]*\sencoding\s*=\s*["']([\w-]+)["']/i.exec(start)?.[1] ??
    /<meta[^>]*\scharset\s*=\s*["']?([\w-]+)/i.exec(start)?.[1];
  if (named && !/^utf-?(?:8|16)/i.test(named)) {
    try {
      return new TextDecoder(named).decode(bytes);
    } catch {
      // Not the name of an encoding.
    }
  }
  return decodeText(bytes);
}

const TAG = "<".charCodeAt(0);
const ATTRIBUTE = "=".charCodeAt(0);

/**
 * A small archive can hold sixty megabytes of empty tags. An attribute takes
 * the web engine a third of the time of a tag.
 */
function checkTags(text: string) {
  let tags = 0;
  let attributes = 0;
  for (let at = 0; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    if (code === TAG) tags += 1;
    else if (code === ATTRIBUTE) attributes += 1;
  }
  if (tags + attributes / 3 > MAX_TAGS) throw new ImportError("tooLarge");
}

/** The value of an entity, when it is a character or its number. */
function characterOf(value: string): string | undefined {
  if (!value.includes("&")) return value.length <= 3 ? value : undefined;
  const number = /^&#(?:x([\da-f]+)|(\d+));$/i.exec(value);
  if (!number) return undefined;
  const [, hex, decimal = ""] = number;
  const code = hex ? parseInt(hex, 16) : Number(decimal);
  if (code > 0x10ffff) return undefined;
  // The first ones have a meaning in XML, as "<" and "&" do.
  return code < 0x40 ? `&#${code};` : String.fromCodePoint(code);
}

/** Where the declarations of a file begin, after "<!DOCTYPE html [". */
function startOfDeclarations(text: string): number | undefined {
  let at = 0;
  for (;;) {
    while (/\s/.test(text.charAt(at))) at += 1;
    const isComment = text.startsWith("<!--", at);
    if (!isComment && !text.startsWith("<?", at)) break;
    const end = text.indexOf(isComment ? "-->" : "?>", at + 2);
    if (end < 0) return undefined;
    at = end + (isComment ? 3 : 2);
  }
  const doctype = /<!DOCTYPE[^[>]{0,1000}\[/iy;
  doctype.lastIndex = at;
  return doctype.test(text) ? doctype.lastIndex : undefined;
}

/**
 * The text of a file, ready to be parsed. What a file declares goes: entities
 * can expand for ever, and attributes come with every tag without being
 * counted. A short entity is only another way to write a character: put in its
 * place, it makes no tag, no attribute and no longer text.
 */
function markupOf(bytes: Uint8Array): string {
  // Its encoding is the one of the file, no longer the one of this text.
  const text = decodeMarkup(bytes).replace(/^\ufeff?\s*<\?xml[^>]*\?>/i, "");
  checkTags(text);
  const start = startOfDeclarations(text);
  if (!start) return text;
  const end = /\]\s*>/g;
  end.lastIndex = start;
  const close = end.exec(text);
  if (!close) return text;
  const characters = new Map<string, string>();
  for (const [, name = "", , value = ""] of text
    .slice(start, close.index)
    .matchAll(/<!ENTITY\s+([\w.-]+)\s+(["'])([^"'<>=%]{1,9})\2\s*>/g)) {
    const character = characterOf(value);
    if (character) characters.set(name, character);
  }
  const rest = text.slice(close.index + 1);
  return (
    text.slice(0, start - 1) +
    (characters.size > 0
      ? rest.replace(
          /&([\w.-]{1,100});/g,
          (written, name: string) => characters.get(name) ?? written,
        )
      : rest)
  );
}

/** The XML of a file, or null when it is not well-formed. */
function parseSafely(
  text: string,
  parsers: MarkupParsers,
): MarkupElement | null {
  // One that is declared in a way of its own.
  return /<!(?:ENTITY|ATTLIST)/i.test(text) ? null : parsers.parseXml(text);
}

/** XML that the format needs; anything wrong in it is a damaged file. */
export function parseXmlFile(
  bytes: Uint8Array,
  parsers: MarkupParsers,
): MarkupElement {
  const root = parseSafely(markupOf(bytes), parsers);
  if (!root) throw new ImportError("damaged");
  return root;
}

/**
 * A chapter of a book. It should be XML; when it is not quite, it is read as
 * HTML.
 */
export function parseChapter(
  bytes: Uint8Array,
  parsers: MarkupParsers,
): MarkupElement | null {
  const text = markupOf(bytes);
  // XML would take "P" and "TITLE" for tags of another kind.
  const root = /<\/[A-Z]/.test(text) ? null : parseSafely(text, parsers);
  if (root) return root;
  // Counted again: an attribute without a value has no "=" before this.
  const tidy = tidyHtml(text);
  checkTags(tidy);
  return parsers.parseHtml(tidy);
}

/**
 * More than any file has on one tag. The web engine goes through its whole
 * list for each one that is asked for.
 */
const MOST_ATTRIBUTES = 50;

/** An attribute by its name, with or without a prefix ("type", "epub:type"). */
export function attribute(
  element: MarkupElement,
  name: string,
): string | undefined {
  const { attributes } = element;
  const count = Math.min(attributes.length, MOST_ATTRIBUTES);
  for (let at = 0; at < count; at += 1) {
    const one = attributes[at];
    if (one && (one.localName === name || one.name.endsWith(`:${name}`)))
      return one.value;
  }
  return undefined;
}

export function* childElements(
  element: MarkupElement,
  name?: string,
): Generator<MarkupElement> {
  for (let node = element.firstChild; node; node = node.nextSibling)
    if (isElement(node) && (!name || node.localName === name)) yield node;
}

export function childElement(
  element: MarkupElement | undefined,
  name: string,
): MarkupElement | undefined {
  return (element && childElements(element, name).next().value) || undefined;
}

export type MarkupVisitor = {
  /** Returns false to leave the element and what is in it out. */
  enter: (element: MarkupElement) => boolean;
  leave: (element: MarkupElement) => void;
  text: (value: string) => void;
};

/** How many nodes are visited between two pauses. */
const NODES_AT_ONCE = 1_000;

/** Goes through a document in order, without recursion: some nest deeply. */
export function* visitMarkup(
  root: MarkupElement,
  visitor: MarkupVisitor,
): Steps<void> {
  const open: MarkupElement[] = [];
  let node: MarkupNode | null = root;
  let visited = 0;
  while (node) {
    visited += 1;
    if (visited % NODES_AT_ONCE === 0) yield;
    if (node.nodeType === TEXT || node.nodeType === CDATA)
      visitor.text(node.nodeValue ?? "");
    else if (isElement(node) && visitor.enter(node)) {
      if (node.firstChild) {
        open.push(node);
        node = node.firstChild;
        continue;
      }
      visitor.leave(node);
    }
    while (node && !node.nextSibling) {
      const parent = open.pop();
      if (parent) visitor.leave(parent);
      node = parent ?? null;
    }
    // The root's own neighbours are not part of the document.
    node = open.length > 0 ? (node?.nextSibling ?? null) : null;
  }
}

/** The text of an element, on one line, when there is only very little. */
export function shortText(element: MarkupElement): string | undefined {
  let text = "";
  const open: (MarkupNode | null)[] = [element.firstChild];
  for (let nodes = 0; open.length > 0;) {
    const node = open.pop();
    if (!node) continue;
    nodes += 1;
    open.push(node.nextSibling);
    if (isElement(node)) open.push(node.firstChild);
    else if (node.nodeType === TEXT || node.nodeType === CDATA)
      text += node.nodeValue ?? "";
    if (nodes > 50 || text.length > 200) return undefined;
  }
  return text.replace(/\s+/g, " ").trim();
}

/** All the text of an element, on one line. */
export function textOf(element: MarkupElement | undefined): string {
  if (!element) return "";
  let text = "";
  const steps = visitMarkup(element, {
    enter: () => true,
    leave: () => undefined,
    text: (value) => {
      text += value;
    },
  });
  while (!steps.next().done);
  return text.replace(/\s+/g, " ").trim();
}

/** Every element of that name, at any depth, in order. */
export function descendants(
  element: MarkupElement,
  name: string,
): MarkupElement[] {
  const found: MarkupElement[] = [];
  const steps = visitMarkup(element, {
    enter: (one) => {
      if (one.localName === name) found.push(one);
      return true;
    },
    leave: () => undefined,
    text: () => undefined,
  });
  while (!steps.next().done);
  return found;
}
