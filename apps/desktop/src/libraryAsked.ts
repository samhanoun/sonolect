import { create } from "zustand";
import type { LibraryFilter } from "./libraryView";

/** A part of the library that another page or the palette wants to show. */
export type LibraryPart = "trash" | "tags";

type Asked = {
  part: LibraryPart | null;
  /** The recording to go to. */
  capture: string | null;
  filter: LibraryFilter | null;
};

export const useLibraryAsked = create<Asked>(() => ({
  part: null,
  capture: null,
  filter: null,
}));

/** The library shows it, now or as soon as it is opened. */
export const askForLibraryPart = (part: LibraryPart): void =>
  useLibraryAsked.setState({ part });

/** The library goes to this recording, or shows only these. */
export const askForCapture = (capture: string): void =>
  useLibraryAsked.setState({ capture });
export const askForFilter = (filter: LibraryFilter): void =>
  useLibraryAsked.setState({ filter });
