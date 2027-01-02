/**
 * The texts of a language by their keys. A key that is gone is a fault of the
 * test: a search for no name at all would find anything.
 */
export const textIn =
  (texts: Record<string, string>, before = "") =>
  (key: string): string => {
    const text = texts[before + key];
    if (text === undefined) throw new Error(`There is no text ${before}${key}`);
    return text;
  };
