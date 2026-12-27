/**
 * The last dictation, to paste or copy it once more: from the tray, the
 * bubble, the command palette or a shortcut. The text itself is only kept as
 * long as Sonolect runs; after a restart it is asked of the Library, which has
 * it unless the user wants nothing of a dictation to stay.
 */
import type { Answer } from "./commandLine";
import type { DictationOutcome } from "./dictationBubble";
import { useDictationSettings } from "./dictationSettings";
import { getT } from "./i18n";
import {
  copyText,
  pasteDictation,
  rememberTarget,
  type PasteOutcome,
} from "./pasteTarget";
import type { NativeCall } from "./privacyControls";
import { nativeProviderCall } from "./providerSettings";
import { noteForDictation } from "./scratchpad";
import { dictationRuns, useSelectionRewrite } from "./selectionRewrite";
import { useDesktopStore } from "./store/appStore";

export type LastDictation = {
  text: () => string | undefined;
  paste: () => Promise<PasteOutcome>;
  copy: () => Promise<boolean>;
};

let last: string | undefined;
/** Everybody asks the same question at the start: it is asked once. */
let asked: Promise<void> | undefined;

function askLibrary(call: NativeCall): Promise<void> {
  return (asked ??= call<string | null>("last_dictation").then(
    (text) => {
      // One made meanwhile is newer.
      last ??= text || undefined;
    },
    () => undefined,
  ));
}

/** `changed` is told when there is one to paste for the first time. */
export function rememberLast(
  changed: () => void = () => undefined,
  call: NativeCall = nativeProviderCall,
): LastDictation & { stop: () => void } {
  const note = () => {
    const { dictationOutcome: outcome } = useDesktopStore.getState();
    if (outcome?.kind !== "inserted" && outcome?.kind !== "copied") return;
    if (!outcome.secret) last = outcome.text;
  };
  note();
  if (last === undefined)
    void askLibrary(call).then(() => {
      if (last !== undefined) changed();
    });
  return {
    stop: useDesktopStore.subscribe(note),
    text: () => last,
    copy: () => copyText(last ?? ""),
    // The tray itself has the focus: the text goes to the window before it.
    // It was asked for, so it is pasted also where dictations are copied.
    paste: async () => {
      const { keepOnClipboard, appRules } = useDictationSettings.getState();
      const target = await rememberTarget();
      return await pasteDictation(
        { text: last ?? "", pressEnter: false },
        {
          target: target?.id,
          autoPaste: true,
          keepOnClipboard,
          rules: appRules,
        },
      );
    },
  };
}

/** What a script is told: it asked for a paste, and a copy is none. */
export const answerOf = ({ kind }: { kind: string }): Answer =>
  kind === "inserted" ? "done" : "failed";

/**
 * A shortcut asks for the last dictation, in whatever app is in front. The
 * bubble says what became of it, as after a dictation. Also from a script,
 * which is told as well.
 */
export async function repeatLast(
  what: "paste" | "copy",
  from: LastDictation = lastForShortcuts(),
): Promise<Answer> {
  if (dictationRuns()) return "failed";
  const t = getT();
  const say = (outcome: DictationOutcome) =>
    useSelectionRewrite.setState({
      rewrite: { state: "over", outcome, again: true },
    });
  const fail = (message: string): Answer => {
    say({ kind: "error", message });
    return "failed";
  };
  await asked;
  const text = from.text();
  if (!text) {
    fail(t("bubble.last.none"));
    return "nothing";
  }
  if (what === "copy") {
    if (!(await from.copy())) return fail(t("studio.tray.notCopied"));
    say({ kind: "copied", text, reason: "" });
    return "done";
  }
  // Sonolect never pastes into its own windows, but into a note it writes.
  const note = noteForDictation();
  if (note) {
    note.insert(text);
    say({ kind: "inserted", text });
    return "done";
  }
  if (document.hasFocus()) return fail(t("bubble.last.here"));
  const outcome = await from.paste();
  // A dictation that began meanwhile has the bubble now.
  if (!dictationRuns()) say(outcome);
  return answerOf(outcome);
}

const sayFailure = (message: string) =>
  useSelectionRewrite.setState({
    rewrite: {
      state: "over",
      outcome: { kind: "error", message },
      again: true,
    },
  });

/** The shortcut that tries the last dictation that failed once more. */
export function retryLast(): void {
  if (dictationRuns()) return;
  const { failed, retryFailed } = useDesktopStore.getState();
  if (!failed) return sayFailure(getT()("bubble.failed.none"));
  if (document.hasFocus() && !noteForDictation())
    return sayFailure(getT()("bubble.last.here"));
  retryFailed();
}

/** Brings back the dictation that was just cancelled. */
export function bringBackLast(): void {
  const { cancelled, undoCancel } = useDesktopStore.getState();
  if (cancelled) return undoCancel();
  if (!dictationRuns()) sayFailure(getT()("bubble.cancelled.none"));
}

let forShortcuts: LastDictation | undefined;
const lastForShortcuts = () => (forShortcuts ??= rememberLast());
