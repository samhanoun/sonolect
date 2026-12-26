/**
 * Names for code, said aloud: "camel case user name" is userName, "main dot
 * tsx" is main.tsx. They go through the rules and the text model as snippets
 * do, so that nothing gives them a capital or a full stop.
 */
import { foldWord } from "./dictationText";
import { DEFAULT_TEXT_RULES } from "./textRules";
import { meant, type PolishOptions, type Snippet } from "./wisprWorkflow";

type Case = (words: string[]) => string;

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const CASES: [said: string, write: Case][] = [
  ["camel", ([first = "", ...rest]) => first + rest.map(capital).join("")],
  ["pascal", (words) => words.map(capital).join("")],
  ["snake", (words) => words.join("_")],
  ["(?:kebab|dash)", (words) => words.join("-")],
  [
    "(?:constant|(?:screaming|upper) snake)",
    (words) => words.join("_").toUpperCase(),
  ],
];
const SAID_CASE = CASES.map(([said]) => said).join("|");

/** Words that go on with the sentence: a name ends before them. */
const GOES_ON =
  "a|an|the|it|this|that|these|those|we|you|i|they|he|she|to|and|or|in|into|" +
  "on|is|are|was|has|have|with|from|for|by|then|should|must|can|will|because|" +
  "which|where|when|equals|as|but|if|not|instead|un|une|le|la|les|l|ce|cette|" +
  "et|ou|dans|sur|est|sont|avec|depuis|puis|doit|pour|par|parce|que|qui|" +
  "quand|vers|à|en|mais|si|égale|dot|point|punkt|punto|ponto|comma|virgule|" +
  "colon|equals";
/** After a pause, some of them begin a name: "camel case, is valid". */
const BEGINS = "is|has|on|to|can|should|with|from|as";
const NOT_A_NAME = `(?:${GOES_ON}|(?:${SAID_CASE})\\s*-?\\s*case)(?![\\p{L}\\p{M}\\p{N}])`;
const WORD = "[\\p{L}\\p{M}\\p{N}]+";
const MOST_WORDS = 6;

/** Kinds of files, by letters that are no word people say after "dot". */
const FILES =
  "tsx ts jsx js mjs cjs json py rs java kt cs cpp hpp rb php html css scss " +
  "md mdx yml yaml toml sql ps1 vue svelte xml csv ini";
/** These could be words. Only where code is written. */
const MORE_FILES = "go sh c h lock swift txt";
/** "t s x" is how it is spelled out. */
const spelled = (kinds: string) =>
  kinds
    .split(" ")
    .map((kind) => (kind.length < 5 ? [...kind].join("\\s?") : kind))
    .join("|");

/** The point in a name, and what tags a file, as each language says them. */
const DOT = "(?:dot|point|punkt|punto|ponto)";
const TAG = "(?:tag|mentionne|arobase|erwähne|menciona|menziona|mencione)";

const before = "(?<![\\p{L}\\p{M}\\p{N}_.])";
const after = "(?![\\p{L}\\p{M}\\p{N}_])";

function patternsFor(files: string, tags: boolean) {
  const ending = `\\s+${DOT}\\s+(?<kind>${spelled(files)})`;
  const words = `(?!${NOT_A_NAME})${WORD}(?:[\\s'’]+(?!${NOT_A_NAME})${WORD}){0,${MOST_WORDS - 1}}`;
  const first = `(?:[,:]\\s*(?:(?:${BEGINS})\\s+)?|\\s+)`;
  const tag = tags ? `(?<tag>${TAG}\\s+)?` : "";
  return {
    named: new RegExp(
      `${before}${tag}(?<style>${SAID_CASE})\\s*-?\\s*case(?<name>${first}${words})(?:${ending})?${after}`,
      "giu",
    ),
    file: new RegExp(
      `${before}${tag}(?<name>[\\p{L}\\p{N}_-]+)${ending}${after}`,
      "giu",
    ),
    hidden: new RegExp(`${before}${DOT}\\s+(env|gitignore)${after}`, "giu"),
    tagged: new RegExp(
      `${before}${TAG}\\s+([\\w./-]+\\.(?:${files.replaceAll(" ", "|")}))${after}`,
      "giu",
    ),
  };
}
const MAYBE = new RegExp(`case|${DOT}|${TAG}`, "i");
const ANYWHERE = patternsFor(FILES, false);
const IN_CODE = patternsFor(`${FILES} ${MORE_FILES}`, true);

/** The names said in a text, each as a snippet of its own. */
export function spokenNames(text: string, inCode = false): Snippet[] {
  // Most dictations have none.
  if (!MAYBE.test(text)) return [];
  const found = new Map<string, string>();
  /** Where names stand already, from and to. */
  const taken: [number, number][] = [];
  const { named, file, hidden, tagged } = inCode ? IN_CODE : ANYWHERE;
  const letters = (kind: string) => kind.replace(/\s/g, "").toLowerCase();
  const add = (said: string, name: string) => {
    if (!found.has(said)) found.set(said, name);
  };
  for (const { 0: said, index, groups = {} } of text.matchAll(named)) {
    taken.push([index, index + said.length]);
    const write = CASES.find(([style]) =>
      new RegExp(`^${style}$`, "i").test(groups.style!),
    )![1];
    const words = groups
      .name!.split(/[^\p{L}\p{M}\p{N}]+/u)
      .filter(Boolean)
      .map(foldWord);
    add(
      said,
      (groups.tag ? "@" : "") +
        write(words) +
        (groups.kind ? `.${letters(groups.kind)}` : ""),
    );
  }
  for (const { 0: said, index, groups = {} } of text.matchAll(file)) {
    // "camel case user profile dot tsx" has its name already.
    if (taken.some(([from, to]) => index >= from && index < to)) continue;
    add(
      said,
      `${groups.tag ? "@" : ""}${groups.name!}.${letters(groups.kind!)}`,
    );
  }
  if (inCode) {
    for (const [said, name = ""] of text.matchAll(hidden))
      add(said, `.${name.toLowerCase()}`);
    for (const [said, name] of text.matchAll(tagged)) add(said, `@${name}`);
  }
  return [...found].map(([trigger, body], index) => ({
    id: `name-${index}`,
    trigger,
    body,
  }));
}

/** The same options, with what is said in `raw` for a name in code. */
export function withSpokenNames(
  raw: string,
  options: PolishOptions,
  inCode = false,
): PolishOptions {
  if (!(options.rules ?? DEFAULT_TEXT_RULES).codeNames) return options;
  const names = spokenNames(meant(raw, options), inCode);
  return names.length
    ? { ...options, snippets: [...(options.snippets ?? []), ...names] }
    : options;
}
