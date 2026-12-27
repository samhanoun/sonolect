/**
 * How long each step of a dictation took, for whoever wonders why it was
 * slow. Kept in memory until Sonolect ends. The log gets the same numbers,
 * and never a word of what was said.
 */
import { create } from "zustand";
import { noteSteps } from "./diagnostics";

export const STEPS = [
  "microphone",
  "speaking",
  "lastWord",
  "speechModel",
  "rules",
  "textModel",
  "program",
  "paste",
] as const;
export type Step = (typeof STEPS)[number];

export type Ending = "inserted" | "copied" | "empty" | "error";

export type LastDictation = {
  /** When it was over. */
  at: number;
  ended: Ending;
  steps: { step: Step; ms: number }[];
};

export const useLastDictation = create<{ last: LastDictation | undefined }>(
  () => ({ last: undefined }),
);

/** What passes while somebody speaks is no waiting. */
const WHILE_SPEAKING: ReadonlySet<Step> = new Set(["microphone", "speaking"]);

/** From the last word to the text. */
export const waitedMs = ({ steps }: LastDictation): number =>
  steps.reduce(
    (sum, { step, ms }) => (WHILE_SPEAKING.has(step) ? sum : sum + ms),
    0,
  );

export class DictationSteps {
  private steps: LastDictation["steps"] = [];
  private since: number;

  constructor(private readonly now = () => performance.now()) {
    this.since = now();
  }

  /** `step` is over: it took the time since the one before it. */
  done(step: Step): void {
    const now = this.now();
    const ms = Math.max(0, Math.round(now - this.since));
    this.since = now;
    // A recording that was there already: nobody speaks now.
    if (step === "speaking" && !this.steps.length) return;
    this.steps.push({ step, ms });
  }

  over(ended: Ending): void {
    useLastDictation.setState({
      last: { at: Date.now(), ended, steps: this.steps },
    });
    noteSteps(ended, this.steps);
  }
}

let running: DictationSteps | undefined;

export function beginSteps(): void {
  running = new DictationSteps();
}

export const stepDone = (step: Step): void => running?.done(step);

/** They belong to who took them: the next dictation has its own. */
export function takeSteps(): DictationSteps | undefined {
  const taken = running;
  running = undefined;
  return taken;
}
