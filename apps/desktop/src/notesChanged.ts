import { create } from "zustand";

/**
 * Bumped whenever notes changed on this device behind the library's back, so
 * that it reloads: sync wrote some, or a cancelled dictation was deleted.
 */
export const useNotesChanged = create<{ version: number; bump: () => void }>(
  (set) => ({
    version: 0,
    bump: () => set((state) => ({ version: state.version + 1 })),
  }),
);
