import { useEffect, type RefObject } from "react";
import { create } from "zustand";

export type ImportKind = "words" | "snippets" | "transcripts" | "notes";

/** What the command palette was asked to take in: its page picks the files. */
const useImportAsked = create<{ kind: ImportKind | null }>(() => ({
  kind: null,
}));

export const askForImport = (kind: ImportKind): void =>
  useImportAsked.setState({ kind });

/** Opens the file dialog of a page as soon as it is there, when asked. */
export function useImportDialog(
  kind: ImportKind,
  input: RefObject<HTMLElement | null>,
) {
  const asked = useImportAsked((state) => state.kind);
  useEffect(() => {
    // Once: what was asked for may have been done since this was drawn.
    if (asked !== kind || useImportAsked.getState().kind !== kind) return;
    if (!input.current) return;
    useImportAsked.setState({ kind: null });
    input.current.click();
  }, [asked, kind, input]);
}
