import type { Block, Chapter, DocumentFormat, ImportWarning } from "../types";
import { cleanText, firstCharacters } from "./blocks";

/** What a format's importer found, before the common checks. */
export type ReadDocument = {
  format: DocumentFormat;
  title?: string | undefined;
  author?: string | undefined;
  /** As the file declares it. */
  language?: string | undefined;
  blocks: Block[];
  chapters: Chapter[];
  warnings: ImportWarning[];
};

/** The library refuses a longer one. */
export const MAX_TITLE_CHARACTERS = 300;

const FILE_NAME = /\.(?:docx?|pdf|txt|indd|qxd|qxp|tex|dvi|rtf|odt|pages|ps)$/i;
const NO_TITLE =
  /^(?:untitled|sans titre|unbenannt|sin título|senza titolo|title|titre|document\s?\d*|microsoft word\b.*|présentation powerpoint|powerpoint presentation|unknown|\(anonymous\)|\W*)$/iu;
const NO_AUTHOR =
  /^(?:unknown|inconnu|anonymous|\(anonymous\)|user|admin|administrator|administrateur|owner|author|auteur|microsoft office user|utilisateur (?:windows|microsoft office)|windows user|python-docx|\W*)$/iu;

/** The title in a file's properties, unless a program made it up. */
export function usableTitle(title: string | undefined): string | undefined {
  const text = oneLine(title);
  return NO_TITLE.test(text) || FILE_NAME.test(text) ? undefined : text;
}

export function usableAuthor(author: string | undefined): string | undefined {
  const text = oneLine(author);
  return NO_AUTHOR.test(text) ? undefined : text;
}

function oneLine(text: string | undefined): string {
  return firstCharacters(
    cleanText(text ?? "").replace(/\s+/g, " "),
    MAX_TITLE_CHARACTERS,
  );
}

/** "les_ombres-de-la-ville.pdf": "les ombres-de-la-ville". */
export function titleFromFileName(name: string): string {
  const base = name.replace(/\.[a-z0-9]{1,8}$/i, "");
  return oneLine(base.replace(/_+/g, " "));
}
