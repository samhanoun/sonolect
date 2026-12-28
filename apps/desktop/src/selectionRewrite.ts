/**
 * Rewrites what is selected in the app in front, for a shortcut or with a
 * program of the user's own. The bubble shows that it works, and what became
 * of it.
 */
import { create } from "zustand";
import type { Answer } from "./commandLine";
import type { DictationOutcome } from "./dictationBubble";
import { dictationIsBusy } from "./dictationBusy";
import { useDictationSettings } from "./dictationSettings";
import { getT } from "./i18n";
import {
  OWN_PROBLEMS,
  askOwnProgram,
  programName,
  throughOwnProgram,
  useOwnPrograms,
} from "./ownProgram";
import { pasteDictation, readSelection, type Selection } from "./pasteTarget";
import { noteForDictation } from "./scratchpad";
import { useDesktopStore } from "./store/appStore";
import { cancelTextTask, textModelFrom, textRunner } from "./textEngine";
import {
  SELECTION_JOB,
  TRANSFORM_FAULTS,
  TransformError,
  transformName,
  transformSelection,
  type TransformId,
} from "./transforms";

export type Rewrite =
  | { state: "working"; name: string; since: number }
  | {
      state: "over";
      outcome: DictationOutcome;
      /** It is about the last dictation, pasted or copied once more. */
      again?: boolean;
    };

export const useSelectionRewrite = create<{ rewrite: Rewrite | undefined }>(
  () => ({ rewrite: undefined }),
);

const show = (rewrite: Rewrite | undefined) =>
  useSelectionRewrite.setState({ rewrite });

/** Counts the rewrites: one that was cancelled neither pastes nor speaks. */
let last = 0;

const CANCELLED = new Error("Cancelled.");

function whyNot(error: unknown): string {
  const t = getT();
  if (error instanceof TransformError)
    return t(
      error.fault === "empty"
        ? "bubble.rewrite.nothing"
        : TRANSFORM_FAULTS[error.fault],
    );
  return error instanceof Error ? error.message : String(error);
}

/** The user is speaking, or a dictation is about to be pasted. */
export const dictationRuns = () => dictationIsBusy(useDesktopStore.getState());

const isWorking = () =>
  useSelectionRewrite.getState().rewrite?.state === "working";
const fail = (message: string) =>
  show({ state: "over", outcome: { kind: "error", message } });

type Paste = (
  text: string,
  target: number,
  copyOnly: boolean,
) => Promise<DictationOutcome>;

/**
 * Lets `work` change what is selected, under the `name` that the bubble shows.
 * A second one while it works is one too many. `missing` is why it cannot
 * begin: said before the clipboard of the user is touched for nothing.
 */
async function change(
  name: string,
  missing: string | undefined,
  work: (
    read: () => Promise<Selection>,
    paste: Paste,
  ) => Promise<DictationOutcome>,
): Promise<void> {
  if (isWorking() || dictationRuns()) return;
  // The small window for notes is a part of Sonolect, too.
  if (document.hasFocus() || noteForDictation())
    return fail(getT()("bubble.rewrite.here"));
  if (missing) return fail(missing);

  const own = ++last;
  show({ state: "working", name, since: Date.now() });
  try {
    const outcome = await work(
      async () => {
        const selection = await readSelection();
        if (own !== last) throw CANCELLED;
        return selection;
      },
      async (text, target, copyOnly) => {
        if (own !== last) throw CANCELLED;
        const { keepOnClipboard, appRules } = useDictationSettings.getState();
        return await pasteDictation(
          { text, pressEnter: false },
          {
            target,
            onlyInFront: true,
            autoPaste: !copyOnly,
            keepOnClipboard,
            // Nobody has read the new text yet: it is not sent off by itself.
            rules: appRules.map((rule) => ({ ...rule, enter: "none" })),
          },
        );
      },
    );
    if (own === last) show({ state: "over", outcome });
  } catch (error) {
    if (own === last) fail(whyNot(error));
  }
}

/** The shortcut of `id` was pressed. */
export async function rewriteSelection(id: TransformId): Promise<void> {
  const t = getT();
  const settings = useDictationSettings.getState();
  const name = transformName(id, settings.transforms, t);
  if (!name) return;
  await change(
    name,
    settings.textModel ? undefined : t("native.textChooseModel"),
    (read, paste) =>
      transformSelection(
        id,
        {
          own: settings.transforms,
          translateTo: settings.transformLanguage,
          run: textRunner(
            textModelFrom(settings),
            () => useDesktopStore.getState().privacyLevel === "cloud",
          ),
        },
        read,
        paste,
      ),
  );
}

/** The menu of the bubble: a program of the user's own gets the selection. */
export async function selectionThroughProgram(id: string): Promise<void> {
  const program = useOwnPrograms
    .getState()
    .programs.find((one) => one.id === id);
  if (!program) return;
  await change(programName(program), undefined, async (read, paste) => {
    const { text, app, target } = await read();
    // What is pasted there may run.
    if (app?.kind === "terminal") throw new TransformError("terminal");
    if (!text.trim()) throw new Error(getT()("bubble.ownProgram.nothing"));
    const { spoken, problem, changed } = await throughOwnProgram(
      { text, pressEnter: false },
      { app: app?.exe },
      (said, about) => askOwnProgram(said, about, id),
    );
    if (problem)
      throw new Error(
        [getT()(OWN_PROBLEMS[problem.how]), "what" in problem && problem.what]
          .filter(Boolean)
          .join(" "),
      );
    // The same text again would only lose its look.
    if (!changed) return { kind: "inserted", text };
    return await paste(spoken.text, target, false);
  });
}

/**
 * The same for a script. It is told whether the work began: the bubble shows
 * the rest, and why it did not.
 */
export function rewriteForScript(id: TransformId): Answer {
  if (isWorking()) return "failed";
  void rewriteSelection(id);
  return isWorking() ? "done" : "failed";
}

/** Esc, or the bubble's ✕: the selection stays as it is. */
export function cancelSelectionRewrite(): void {
  if (!isWorking()) return;
  last += 1;
  show(undefined);
  void cancelTextTask(SELECTION_JOB);
}

/** What became of the last one was seen. */
export function closeSelectionRewrite(): void {
  if (useSelectionRewrite.getState().rewrite?.state === "over") show(undefined);
}
