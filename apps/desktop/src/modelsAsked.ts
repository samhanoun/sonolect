import { create } from "zustand";
import { useDesktopStore } from "./store/appStore";

/** The parts of the page "Models & voices", in the order of its tabs. */
export const MODEL_TABS = ["stt", "text", "tts", "providers"] as const;
export type ModelTab = (typeof MODEL_TABS)[number];

/** The part that another page wants to show, once. */
export const useModelsAsked = create<{ tab: ModelTab | null }>(() => ({
  tab: null,
}));

/** Opens the page where the model for this is chosen. */
export function openModels(tab: ModelTab): void {
  useModelsAsked.setState({ tab });
  useDesktopStore.getState().setActiveView("models");
}
