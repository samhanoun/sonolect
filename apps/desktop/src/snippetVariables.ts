/** What a snippet fills in when it is pasted: today's date, the user's name. */

export const SNIPPET_VARIABLES = [
  "date",
  "date:long",
  "date:iso",
  "time",
  "weekday",
  "name",
  "first_name",
  "email",
  "clipboard",
  "cursor",
] as const;

export type SnippetVariable = (typeof SNIPPET_VARIABLES)[number];

export type SnippetValues = {
  now: Date;
  /** The language dates are written in. */
  language: string;
  name?: string | undefined;
  email?: string | undefined;
  /** What was copied last. It is read only for a snippet that asks for it. */
  clipboard?: string | undefined;
  /** What shows the place of the cursor, where nothing is pasted. */
  cursor?: string;
};

/** A private character where the cursor goes, until the text is ready. */
const CURSOR_MARK = "\uE002";

const VARIABLE = /\{\{\s*([a-z_]+(?::[a-z]+)?)\s*\}\}/gi;

const isVariable = (name: string): name is SnippetVariable =>
  (SNIPPET_VARIABLES as readonly string[]).includes(name);

function written(now: Date, language: string, form: object): string {
  try {
    return new Intl.DateTimeFormat(language, form).format(now);
  } catch {
    // No language tag: the system's own.
    return new Intl.DateTimeFormat(undefined, form).format(now);
  }
}

function isoDate(now: Date): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** What stands for a variable, or nothing when it is not known. */
function valueOf(
  variable: SnippetVariable,
  { now, language, name, email, clipboard, cursor }: SnippetValues,
): string | undefined {
  switch (variable) {
    case "date":
      return written(now, language, { dateStyle: "short" });
    case "date:long":
      return written(now, language, { dateStyle: "long" });
    case "date:iso":
      return isoDate(now);
    case "time":
      return written(now, language, { timeStyle: "short" });
    case "weekday":
      return written(now, language, { weekday: "long" });
    case "name":
      return name?.trim() || undefined;
    case "first_name":
      return name?.trim().split(/\s+/)[0] || undefined;
    case "email":
      return email?.trim() || undefined;
    case "clipboard":
      return clipboard?.replaceAll(CURSOR_MARK, "").replaceAll("\r\n", "\n");
    case "cursor":
      return cursor ?? CURSOR_MARK;
  }
}

/**
 * Fills in the variables of a snippet, all in one go, so that what a value
 * holds is never read as a variable. One without a value stays as written:
 * better seen than missing.
 */
export function fillSnippet(body: string, values: SnippetValues): string {
  return body.replace(VARIABLE, (whole, said: string) => {
    const name = said.toLowerCase();
    return (isVariable(name) ? valueOf(name, values) : undefined) ?? whole;
  });
}

/** Whether one of these snippets wants what was copied last. */
export function asksForClipboard(bodies: readonly string[]): boolean {
  return bodies.some((body) =>
    [...body.matchAll(VARIABLE)].some(
      ([, said = ""]) => said.toLowerCase() === "clipboard",
    ),
  );
}

/** What those of them are called that paste what was copied last. */
export const clipboardSnippets = (
  snippets: readonly { trigger: string; body: string }[],
): string[] =>
  snippets
    .filter(({ body }) => asksForClipboard([body]))
    .map(({ trigger }) => trigger);

/** A text without its marks, and the place of the first of them. */
export function takeCursor(text: string): { text: string; cursorAt?: number } {
  const cursorAt = text.indexOf(CURSOR_MARK);
  return cursorAt < 0
    ? { text }
    : { text: text.replaceAll(CURSOR_MARK, ""), cursorAt };
}

/** Where one press of the Left key is not one character of the text. */
const UNEVEN =
  /[\p{M}\u200b-\u200f\u2028-\u202e\u2060-\u2069\p{Emoji_Modifier}\p{Regional_Indicator}\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\r]/u;

/**
 * How often to press Left to get from the end of a text to `cursorAt`.
 * Nothing where that cannot be told: accents set apart, some emoji, and text
 * that runs from right to left.
 */
export function stepsBack(text: string, cursorAt: number): number | undefined {
  const after = text.slice(cursorAt);
  return after && !UNEVEN.test(after) ? [...after].length : undefined;
}

/** The names between double braces that stand for nothing. */
export function unknownVariables(body: string): string[] {
  return [...body.matchAll(VARIABLE)]
    .map(([, said = ""]) => said)
    .filter((said) => !isVariable(said.toLowerCase()));
}
