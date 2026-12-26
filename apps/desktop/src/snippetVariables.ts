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
] as const;

export type SnippetVariable = (typeof SNIPPET_VARIABLES)[number];

export type SnippetValues = {
  now: Date;
  /** The language dates are written in. */
  language: string;
  name?: string | undefined;
  email?: string | undefined;
};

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
  { now, language, name, email }: SnippetValues,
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
    return (isVariable(name) && valueOf(name, values)) || whole;
  });
}

/** The names between double braces that stand for nothing. */
export function unknownVariables(body: string): string[] {
  return [...body.matchAll(VARIABLE)]
    .map(([, said = ""]) => said)
    .filter((said) => !isVariable(said.toLowerCase()));
}
