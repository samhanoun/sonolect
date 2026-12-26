import type { Chapter } from "../types";
import { BlockList } from "./blocks";
import { ImportError } from "./errors";
import {
  chaptersFrom,
  outlineEntries,
  placeChapters,
  type OutlineItem,
} from "./headings";
import {
  attribute,
  childElement,
  childElements,
  descendants,
  parseChapter,
  parseXmlFile,
  shortText,
  textOf,
  visitMarkup,
  type MarkupElement,
  type MarkupParsers,
} from "./markup";
import type { ReadDocument } from "./metadata";
import { pauses, runInSlices, type ImportProgress, type Steps } from "./steps";
import type { ZipFile } from "./zip";

type Resource = { path: string; type: string; properties: string };

type Package = {
  title: string;
  author: string;
  language: string;
  resources: Map<string, Resource>;
  /** In reading order. */
  spine: { path: string; aside: boolean }[];
  /** Its tables of contents: the new kind first, then the old one. */
  contents: Resource[];
};

export async function readEpub(
  zip: ZipFile,
  parsers: MarkupParsers,
  signal: AbortSignal,
  onProgress: (progress: ImportProgress) => void,
): Promise<ReadDocument> {
  const xml = async (name: string) => {
    const bytes = await zip.read(name, signal);
    return bytes && parseXmlFile(bytes, parsers);
  };
  const container = await xml("META-INF/container.xml");
  const [rootFile] = container ? descendants(container, "rootfile") : [];
  const packagePath = rootFile && attribute(rootFile, "full-path");
  const root = packagePath && (await xml(packagePath));
  if (!root) throw new ImportError("damaged");
  const book = readPackage(root, folderOf(packagePath));
  const locked = encryptedPaths(await xml("META-INF/encryption.xml"));
  if (book.spine.some(({ path }) => locked.has(path.toLowerCase())))
    throw new ImportError("protected");

  const entries = outlineEntries(
    await readContents(book.contents, zip, parsers, signal),
  );
  const places = new Places(entries.map((entry) => entry.target));
  const list = new BlockList();
  let skipped = 0;
  const pause = pauses(signal);
  for (const [at, part] of book.spine.entries()) {
    await pause();
    onProgress({ stage: "reading", done: at, total: book.spine.length });
    const bytes = await readPart(zip, part.path, signal);
    const chapter = bytes && parseChapter(bytes, parsers);
    if (!chapter) {
      skipped += 1;
      continue;
    }
    places.startFile(part.path, list.length);
    await runInSlices(chapterBlocks(chapter, list, places, part.aside), signal);
  }
  const { blocks } = list;
  if (blocks.length === 0 && skipped > 0) throw new ImportError("damaged");
  const found: Chapter[] = entries.flatMap(({ title, target }) => {
    const block = places.find(target);
    return block === undefined ? [] : [{ title, block }];
  });
  const chapters = placeChapters(blocks, found);
  return {
    format: "epub",
    title: book.title,
    author: book.author,
    language: book.language,
    blocks,
    chapters: chapters.length > 0 ? chapters : chaptersFrom(blocks, book.title),
    warnings: skipped > 0 ? [{ code: "partsSkipped", count: skipped }] : [],
  };
}

/** One bad chapter does not make the whole book unreadable. */
async function readPart(
  zip: ZipFile,
  path: string,
  signal: AbortSignal,
): Promise<Uint8Array | undefined> {
  try {
    return await zip.read(path, signal);
  } catch (error) {
    if (error instanceof ImportError && error.code === "damaged")
      return undefined;
    throw error;
  }
}

/** A book has one table of contents, or an old and a new one. */
const MOST_CONTENTS = 4;

function readPackage(root: MarkupElement, folder: string): Package {
  const metadata = childElement(root, "metadata");
  // Old files put the names one level deeper.
  const names = childElement(metadata, "dc-metadata") ?? metadata;
  const manifest = childElement(root, "manifest");
  const spine = childElement(root, "spine");
  if (!manifest || !spine) throw new ImportError("damaged");
  const resources = new Map<string, Resource>();
  for (const item of childElements(manifest, "item")) {
    const href = attribute(item, "href");
    if (!href) continue;
    resources.set(attribute(item, "id") ?? "", {
      path: resolvePath(folder, href).path,
      type: attribute(item, "media-type") ?? "",
      properties: attribute(item, "properties") ?? "",
    });
  }
  const old = resources.get(attribute(spine, "toc") ?? "");
  const contents = new Set([
    ...[...resources.values()].filter(({ properties }) =>
      /(?:^|\s)nav(?:\s|$)/.test(properties),
    ),
    ...(old ? [old] : []),
    ...[...resources.values()].filter(({ type }) => /dtbncx/.test(type)),
  ]);
  const listed = new Set<string>();
  return {
    title: textOf(childElement(names, "title")),
    author: names
      ? [...childElements(names, "creator")].map(textOf).join(", ")
      : "",
    language: textOf(childElement(names, "language")),
    resources,
    contents: [...contents].slice(0, MOST_CONTENTS),
    spine: [...childElements(spine, "itemref")].flatMap((reference) => {
      const item = resources.get(attribute(reference, "idref") ?? "");
      // The table of contents is a list of links; pictures have no text.
      if (!item || contents.has(item) || !isMarkup(item)) return [];
      // Each file has one place in a book.
      if (listed.has(item.path)) return [];
      listed.add(item.path);
      return [
        { path: item.path, aside: attribute(reference, "linear") === "no" },
      ];
    }),
  };
}

function isMarkup({ type, path }: Resource): boolean {
  return /x?html|dtbook/i.test(type) || /\.x?html?$/i.test(path);
}

/** The names of the two ways to hide a font. */
const HIDDEN_FONT =
  /^https?:\/\/(?:www\.idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC)$/;

/** The files behind a copy protection. Hidden fonts are not one. */
function encryptedPaths(root: MarkupElement | undefined): Set<string> {
  const paths = new Set<string>();
  for (const data of root ? childElements(root, "EncryptedData") : []) {
    const method = childElement(data, "EncryptionMethod");
    const algorithm = (method && attribute(method, "Algorithm")) ?? "";
    if (HIDDEN_FONT.test(algorithm)) continue;
    const reference = childElement(
      childElement(data, "CipherData"),
      "CipherReference",
    );
    const uri = reference && attribute(reference, "URI");
    if (uri) paths.add(resolvePath("", uri).path.toLowerCase());
  }
  return paths;
}

type Target = { path: string; id: string };

async function readContents(
  resources: readonly Resource[],
  zip: ZipFile,
  parsers: MarkupParsers,
  signal: AbortSignal,
): Promise<OutlineItem<Target>[]> {
  for (const resource of resources) {
    const items = await readOneContents(resource, zip, parsers, signal);
    if (items.length > 0) return items;
  }
  return [];
}

async function readOneContents(
  resource: Resource,
  zip: ZipFile,
  parsers: MarkupParsers,
  signal: AbortSignal,
): Promise<OutlineItem<Target>[]> {
  const bytes = await readPart(zip, resource.path, signal);
  const root = bytes && parseChapter(bytes, parsers);
  if (!root) return [];
  const folder = folderOf(resource.path);
  const [map] = descendants(root, "navMap");
  if (map) return pointItems(map, folder);
  const navs = descendants(root, "nav");
  const main =
    navs.find((nav) => /\btoc\b/.test(attribute(nav, "type") ?? "")) ?? navs[0];
  const list = childElement(main, "ol");
  return list ? listItems(list, folder) : [];
}

/** The table of contents of EPUB 2. */
function pointItems(
  parent: MarkupElement,
  folder: string,
): OutlineItem<Target>[] {
  return [...childElements(parent, "navPoint")].map((point) => {
    const content = childElement(point, "content");
    const link = content && attribute(content, "src");
    return {
      title: textOf(childElement(point, "navLabel")),
      target: link ? resolvePath(folder, link) : undefined,
      children: pointItems(point, folder),
    };
  });
}

/** The table of contents of EPUB 3. */
function listItems(
  parent: MarkupElement,
  folder: string,
): OutlineItem<Target>[] {
  return [...childElements(parent, "li")].map((item) => {
    const label = childElement(item, "a") ?? childElement(item, "span");
    const link = label && attribute(label, "href");
    const list = childElement(item, "ol");
    return {
      title: textOf(label),
      target: link ? resolvePath(folder, link) : undefined,
      children: list ? listItems(list, folder) : [],
    };
  });
}

/** Where the entries of the table of contents land in the text. */
class Places {
  private readonly wanted = new Set<string>();
  private readonly found = new Map<string, number>();
  private file = "";

  constructor(targets: readonly Target[]) {
    for (const target of targets) this.wanted.add(keyOf(target));
  }

  startFile(path: string, block: number) {
    this.file = path;
    if (!this.found.has(keyOf({ path, id: "" })))
      this.found.set(keyOf({ path, id: "" }), block);
  }

  mark(id: string, block: number) {
    const key = keyOf({ path: this.file, id });
    if (this.wanted.has(key) && !this.found.has(key))
      this.found.set(key, block);
  }

  /** The start of the file when the place inside it does not exist. */
  find(target: Target): number | undefined {
    return (
      this.found.get(keyOf(target)) ??
      this.found.get(keyOf({ path: target.path, id: "" }))
    );
  }
}

function keyOf({ path, id }: Target): string {
  return `${path.toLowerCase()}#${id}`;
}

function folderOf(path: string): string {
  return path.slice(0, path.lastIndexOf("/") + 1);
}

/** The place in the archive that a link names, "../Text/c1.xhtml#p2". */
function resolvePath(folder: string, link: string): Target {
  const [file = "", id = ""] = link.split("#");
  const parts = file.startsWith("/") ? [] : folder.split("/").filter(Boolean);
  for (const part of unescapeUrl(file).split("/")) {
    if (part === "..") parts.pop();
    else if (part !== "" && part !== ".") parts.push(part);
  }
  return { path: parts.join("/"), id: unescapeUrl(id) };
}

function unescapeUrl(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

const HEADINGS: Record<string, 1 | 2 | 3> = {
  h1: 1,
  h2: 2,
  h3: 3,
  h4: 3,
  h5: 3,
  h6: 3,
};

const PARAGRAPHS = new Set(
  (
    "address article aside blockquote body caption center dd details dialog " +
    "div dl dt fieldset figcaption figure footer form header hgroup hr html " +
    "legend li main nav ol p pre section summary table tbody td tfoot th " +
    "thead title tr ul"
  ).split(" "),
);

const LEFT_OUT = new Set(
  (
    "audio button canvas embed head iframe img input map math noscript " +
    "object rp rt script select style svg template textarea video"
  ).split(" "),
);

const NOTE =
  /\b(?:footnotes?|endnotes?|rearnotes?|doc-footnote|doc-endnotes?)\b/;
const PAGE_MARK = /\b(?:pagebreak|doc-pagebreak|page-list|landmarks)\b/;
const NOTE_LINK = /\b(?:noteref|doc-noteref|backlink|doc-backlink)\b/;

/** "3", "[3]", "(b)" or "*": a link to a note and not a word. */
const NOTE_NUMBER = /^[[(]?(?:\d{1,4}|[a-z]|[*†‡§]{1,3})[\])]?$/;

/** The text of a chapter, one block for each paragraph on the page. */
function* chapterBlocks(
  root: MarkupElement,
  list: BlockList,
  places: Places,
  aside: boolean,
): Steps<void> {
  let text = "";
  let level: 1 | 2 | 3 | undefined;
  let notes = aside ? 1 : 0;
  let keptLines = 0;

  const close = () => {
    if (level) list.add({ kind: "heading", level, text });
    else list.add({ kind: notes > 0 ? "note" : "paragraph", text });
    text = "";
  };

  yield* visitMarkup(root, {
    enter(element) {
      const name = element.localName;
      if (LEFT_OUT.has(name)) return false;
      const role = `${attribute(element, "type") ?? ""} ${attribute(element, "role") ?? ""}`;
      if (PARAGRAPHS.has(name) || HEADINGS[name]) close();
      const id = attribute(element, "id");
      if (id) places.mark(id, list.length);
      if (attribute(element, "hidden") !== undefined || PAGE_MARK.test(role))
        return false;
      if (NOTE_LINK.test(role) || isNoteLink(element)) return false;
      if (name === "br") text += "\n";
      if (name === "pre") keptLines += 1;
      if (NOTE.test(role)) notes += 1;
      level = HEADINGS[name] ?? level;
      return true;
    },
    leave(element) {
      const name = element.localName;
      if (PARAGRAPHS.has(name) || HEADINGS[name]) close();
      if (HEADINGS[name]) level = undefined;
      if (name === "pre") keptLines -= 1;
      const role = `${attribute(element, "type") ?? ""} ${attribute(element, "role") ?? ""}`;
      if (NOTE.test(role)) notes -= 1;
    },
    text(value) {
      text += keptLines > 0 ? value : value.replace(/\s+/g, " ");
    },
  });
  close();
}

function isNoteLink(element: MarkupElement): boolean {
  if (element.localName !== "a" && element.localName !== "sup") return false;
  const link = element.localName === "a" ? element : childElement(element, "a");
  if (!link || !attribute(link, "href")?.includes("#")) return false;
  const text = shortText(element);
  if (!text || !NOTE_NUMBER.test(text)) return false;
  // A plain "3" can be a link to chapter 3 in a sentence.
  return (
    element.localName === "sup" ||
    childElement(element, "sup") !== undefined ||
    /^[[(*†‡§]/.test(text)
  );
}
