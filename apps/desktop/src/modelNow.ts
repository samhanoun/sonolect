import { create } from "zustand";
import { isTauriRuntime } from "./desktopNative";
import { nativeProviderCall } from "./providerSettings";

/**
 * Which speech model is in memory right now, and what is being done with it,
 * as the native side tells: nothing here loads one.
 */
export type ModelNow = {
  path: string;
  /**
   * "preparing": the driver of the graphics card makes its programs for the
   * model. That takes long once, and again after a new driver.
   */
  state: "loading" | "preparing" | "onCard" | "onProcessor";
};

const EVENT = "speech-model-now";
const STATES: readonly ModelNow["state"][] = [
  "loading",
  "preparing",
  "onCard",
  "onProcessor",
];

export const useModelNow = create<{ now: ModelNow | null }>(() => ({
  now: null,
}));

export function parseModelNow(value: unknown): ModelNow | null {
  if (!value || typeof value !== "object") return null;
  const { path, state } = value as Partial<Record<string, unknown>>;
  const known = STATES.find((one) => one === state);
  return typeof path === "string" && known ? { path, state: known } : null;
}

/** Whether a dictation waits for the graphics card, and not for the model. */
export const cardIsPreparing = (): boolean =>
  useModelNow.getState().now?.state === "preparing";

/** Whether there is a model in memory that could be freed. */
export const modelIsLoaded = (): boolean => {
  const { now } = useModelNow.getState();
  return now?.state === "onCard" || now?.state === "onProcessor";
};

/** Follows the native side, in the main window. Returns what stops it. */
export function followModelNow(): () => void {
  if (!isTauriRuntime()) return () => undefined;
  let stopped = false;
  let told = false;
  let unlisten: (() => void) | undefined;
  void (async () => {
    const [{ listen }, { invoke }] = await Promise.all([
      import("@tauri-apps/api/event"),
      import("@tauri-apps/api/core"),
    ]);
    const off = await listen<unknown>(EVENT, ({ payload }) => {
      told = true;
      useModelNow.setState({ now: parseModelNow(payload) });
    });
    if (stopped) return off();
    unlisten = off;
    const now = parseModelNow(await invoke("speech_model_now"));
    // What was told meanwhile is newer.
    if (!stopped && !told) useModelNow.setState({ now });
  })().catch(() => undefined);
  return () => {
    stopped = true;
    unlisten?.();
  };
}

/** Takes the model out of the memory. The next dictation loads it again. */
export const freeModel = (): Promise<void> =>
  nativeProviderCall<void>("free_local_model");
