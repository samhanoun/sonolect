/**
 * Rewrites what is selected in the app in front, for a shortcut. The bubble
 * shows that it works, and what became of it.
 */
import { create } from "zustand";
import type { DictationOutcome } from "./dictationBubble";
import { useDictationSettings } from "./dictationSettings";
import { getT } from "./i18n";
import { pasteDictation, readSelection } from "./pasteTarget";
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
  | { state: "over"; outcome: DictationOutcome };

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

/** The shortcut of `id` was pressed. A second press while it works is one too many. */
export async function rewriteSelection(id: TransformId): Promise<void> {
  const t = getT();
  const settings = useDictationSettings.getState();
  const name = transformName(id, settings.transforms, t);
  if (!name || useSelectionRewrite.getState().rewrite?.state === "working")
    return;
  const { recordingState, dictationSource, dictationOutcome } =
    useDesktopStore.getState();
  // The user is speaking, or a dictation is about to be pasted.
  if (
    ["requesting-permission", "recording", "uploading"].includes(
      recordingState,
    ) ||
    (recordingState === "completed" &&
      dictationSource !== "app" &&
      !dictationOutcome)
  )
    return;
  const fail = (message: string) =>
    show({ state: "over", outcome: { kind: "error", message } });
  if (document.hasFocus()) return fail(t("bubble.rewrite.here"));
  // Before the clipboard of the user is touched for nothing.
  if (!settings.textModel) return fail(t("native.textChooseModel"));

  const own = ++last;
  show({ state: "working", name, since: Date.now() });
  try {
    const outcome = await transformSelection(
      id,
      {
        own: settings.transforms,
        translateTo: settings.transformLanguage,
        run: textRunner(
          textModelFrom(settings),
          () => useDesktopStore.getState().privacyLevel === "cloud",
        ),
      },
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

/** Esc, or the bubble's ✕: the selection stays as it is. */
export function cancelSelectionRewrite(): void {
  if (useSelectionRewrite.getState().rewrite?.state !== "working") return;
  last += 1;
  show(undefined);
  void cancelTextTask(SELECTION_JOB);
}

/** What became of the last one was seen. */
export function closeSelectionRewrite(): void {
  if (useSelectionRewrite.getState().rewrite?.state === "over") show(undefined);
}
