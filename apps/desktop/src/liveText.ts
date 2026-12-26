/**
 * The text of a recording while it is made: what was transcribed so far, and
 * the words of the piece that is still being spoken. Those are provisional.
 */

type Piece = { text: string; startMs: number; endMs: number };

/** After a longer silence, something new begins. The native side agrees. */
const LONGEST_PAUSE_MS = 3000;

/**
 * Puts the pieces together. A piece that starts in lower case goes on with
 * the sentence before it: the full stop between the two goes, as it does in
 * the finished text.
 */
export function joinPieces(pieces: readonly Piece[]): string {
  return pieces
    .map(({ text, endMs }, index) => {
      const next = pieces[index + 1];
      const goesOn =
        next &&
        next.startMs - endMs < LONGEST_PAUSE_MS &&
        /^\p{Ll}/u.test(next.text);
      return (goesOn && text.replace(/[.…。\s]+$/u, "")) || text;
    })
    .join(" ");
}

/** All of it on one line, for places that do not tell the two apart. */
export function liveTextOf(live: {
  liveTranscript: string;
  liveOpen: string;
}): string {
  return [live.liveTranscript, live.liveOpen].filter(Boolean).join(" ");
}
