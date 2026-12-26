/** What the tests of every format check. Not for the app. */
import { strict as assert } from "node:assert";
import type { ImportedDocument } from "../../types";
import { ImportError, type ImportErrorCode } from "../errors";
import { MAX_BLOCK_CHARACTERS } from "../limits";

const HALF_CHARACTER = /\p{Cs}/u;
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\ufffd]/;

/** For `assert.rejects` and `assert.throws`. */
export function failsWith(code: ImportErrorCode) {
  return (error: unknown) => {
    assert.ok(error instanceof ImportError, String(error));
    assert.equal(error.code, code);
    return true;
  };
}

/**
 * What the library needs to keep a document: whole characters everywhere, a
 * title, no empty block, chapters in order that point to a block.
 */
export function assertCanBeKept(document: ImportedDocument) {
  const { title, author, language, blocks, chapters } = document;
  assert.ok(title.length >= 1 && title.length <= 300, "title length");
  const texts = [
    title,
    author ?? "",
    language ?? "",
    ...blocks.map((block) => block.text),
    ...chapters.map((chapter) => chapter.title),
  ];
  for (const text of texts) {
    assert.doesNotMatch(text, HALF_CHARACTER);
    assert.doesNotMatch(text, CONTROL);
  }
  assert.ok(blocks.length > 0);
  for (const { kind, text, level } of blocks) {
    assert.notEqual(text.trim(), "");
    assert.equal(text, text.trim());
    assert.ok(text.length <= MAX_BLOCK_CHARACTERS);
    assert.equal(level !== undefined, kind === "heading");
  }
  let last = -1;
  for (const chapter of chapters) {
    assert.notEqual(chapter.title, "");
    assert.ok(chapter.block > last && chapter.block < blocks.length);
    last = chapter.block;
  }
}

/** The blocks in short: "# Title", "text", "^ note". */
export function outline({ blocks }: Pick<ImportedDocument, "blocks">) {
  return blocks.map(({ kind, level, text }) =>
    kind === "heading"
      ? `${"#".repeat(level ?? 0)} ${text}`
      : kind === "note"
        ? `^ ${text}`
        : text,
  );
}
