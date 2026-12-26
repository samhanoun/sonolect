/**
 * A field of Sonolect to try a dictation in. While it is there and Sonolect
 * is in front, a dictation made with the shortcut lands in it, as it would in
 * any other app, and nothing is pasted anywhere.
 */
type TakeText = (text: string) => void;

let field: TakeText | undefined;

/** `take` gets the dictations from now on. Returns what ends that. */
export function practiseIn(take: TakeText): () => void {
  field = take;
  return () => {
    if (field === take) field = undefined;
  };
}

/** The field a dictation started now goes to, if there is one. */
export const practiceField = (): TakeText | undefined =>
  field && document.hasFocus() ? field : undefined;
