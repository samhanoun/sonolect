/**
 * What is dictated where commands are written. One sentence goes in like a
 * command: "git status", not "Git status. ". Several are a message to a coding
 * tool such as Claude Code or Codex, and keep their capitals and full stops:
 * from outside, such a tool looks like any other terminal, and one sentence is
 * as easy to read for it either way. Each dictation tells by itself which of
 * the two it is.
 *
 * No space follows a command. The next dictation starts with one instead.
 */
import type { CursorText } from "./cursorFit";
import type { DictationSettings } from "./dictationSettings";
import type { TargetApp } from "./pasteTarget";

export function writesCommands(
  app: Pick<TargetApp, "kind"> | null | undefined,
  {
    commandsInTerminals,
    commandsInEditors,
  }: Pick<DictationSettings, "commandsInTerminals" | "commandsInEditors">,
): boolean {
  return (
    (app?.kind === "terminal" && commandsInTerminals) ||
    (app?.kind === "editor" && commandsInEditors)
  );
}

/** A window by its number, or an app by its program. */
type Goal = number | string | undefined;

let last: { goal: Goal; text: string } | undefined;

/**
 * Remembers what went into `goal`. Nothing is remembered of a text that was
 * sent off with Enter.
 */
export function wroteCommand(goal: Goal, text: string | undefined) {
  // Line breaks at the end do not get into a terminal.
  const written = text?.replace(/[\r\n]+$/, "");
  last = goal && written ? { goal, text: written } : undefined;
}

/**
 * The text before the cursor, as far as the last dictation tells: a terminal
 * says nothing about it. Without this, "fix the test" and "then run it" would
 * touch, however long the user thinks in between. That the line was sent off
 * by hand is not known, so this decides about the space only: one too many
 * does no harm at a prompt.
 */
export function commandBefore(goal: Goal): CursorText | undefined {
  if (!last || last.goal !== goal) return undefined;
  return {
    before: last.text.slice(-200),
    after: "",
    selected: "",
    oneLine: false,
    spaceOnly: true,
  };
}
