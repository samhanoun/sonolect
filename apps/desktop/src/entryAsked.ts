import { create } from "zustand";

/** A word or a snippet that another page wants to show, by its id. */
export const useEntryAsked = create<{ id: string | null }>(() => ({
  id: null,
}));

/** The page with the list shows it, now or as soon as it is opened. */
export const askForEntry = (id: string): void => useEntryAsked.setState({ id });
