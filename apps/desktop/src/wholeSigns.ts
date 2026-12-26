/**
 * The first `length` units of a text, without half a sign at the end. Half an
 * emoji is no text: the native side refuses all of a message that has one.
 */
export function cutAt(text: string, length: number): string {
  const cut = text.slice(0, length);
  return /[\ud800-\udbff]$/.test(cut) ? cut.slice(0, -1) : cut;
}
