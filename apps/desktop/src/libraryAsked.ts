import { create } from "zustand";

/** A part of the library that another page or the palette wants to show. */
export type LibraryPart = "trash" | "tags";

export const useLibraryAsked = create<{ part: LibraryPart | null }>(() => ({
  part: null,
}));

/** The library shows it, now or as soon as it is opened. */
export const askForLibraryPart = (part: LibraryPart): void =>
  useLibraryAsked.setState({ part });
