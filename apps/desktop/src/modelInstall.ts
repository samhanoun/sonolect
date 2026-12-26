import { create } from "zustand";
import type { LocaleKeys } from "./locales/en";
import { nativeProviderCall } from "./providerSettings";
import { useDesktopStore } from "./store/appStore";

/**
 * The speech models Sonolect can download, the one in use, and a download
 * that goes on whichever page is open.
 */

export type SpeechModel = {
  id: string;
  filename: string;
  path: string;
  sizeBytes: number;
  installed: boolean;
};

export type ModelStatus = { ready: boolean; path: string };

export const MODEL_IDS = [
  "base-q8_0",
  "small-q8_0",
  "large-v3-turbo-q5_0",
] as const;
export type ModelId = (typeof MODEL_IDS)[number];

export const MODEL_LABELS: Record<string, LocaleKeys> = {
  "base-q8_0": "studio.settings.whisperPresetBase",
  "small-q8_0": "studio.settings.whisperPresetSmall",
  "large-v3-turbo-q5_0": "studio.settings.whisperPresetTurbo",
};

type ModelInstall = {
  models: SpeechModel[];
  /** The model file in use, and whether it is there. */
  status: ModelStatus | null;
  /** The model being downloaded, and how far it is in percent. */
  installing: string | null;
  progress: number;
  /** The last download failed, or the model could not be looked at. */
  error: string;
  /** The model that was installed since Sonolect started. */
  installed: string | null;
};

export const useModelInstall = create<ModelInstall>(() => ({
  models: [],
  status: null,
  installing: null,
  progress: 0,
  error: "",
  installed: null,
}));

const reason = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** Looks at the disk again: which models are there, and the one in use. */
export async function lookForModels(modelPath: string): Promise<void> {
  const [status, models] = await Promise.all([
    nativeProviderCall<ModelStatus>("local_model_status", {
      modelPath: modelPath || null,
    }).catch((error) => {
      useModelInstall.setState({ error: reason(error) });
      return undefined;
    }),
    nativeProviderCall<SpeechModel[]>("list_local_models").catch(
      () => undefined,
    ),
  ]);
  useModelInstall.setState({
    ...(status ? { status, error: "" } : {}),
    ...(Array.isArray(models) ? { models } : {}),
  });
}

/** Takes the model file at `path` for dictations from now on. */
export function selectModel(id: string, path: string): void {
  const { whisperConfig, setWhisperConfig } = useDesktopStore.getState();
  setWhisperConfig({
    ...whisperConfig,
    modelName: id,
    modelPath: path,
    command: [],
  });
  useModelInstall.setState({ status: { ready: true, path } });
}

/** Downloads a model and takes it. One at a time: a second call does nothing. */
export async function installModel(id: string): Promise<void> {
  if (useModelInstall.getState().installing) return;
  useModelInstall.setState({ installing: id, progress: 0, error: "" });
  let unlisten: (() => void) | undefined;
  try {
    const { listen } = await import("@tauri-apps/api/event");
    unlisten = await listen<number>("local-model-progress", ({ payload }) =>
      useModelInstall.setState({ progress: payload }),
    );
    const { path } = await nativeProviderCall<ModelStatus>(
      "download_local_model",
      { preset: id },
    );
    selectModel(id, path);
    useModelInstall.setState(({ models }) => ({
      installed: id,
      models: models.map((model) =>
        model.id === id ? { ...model, installed: true, path } : model,
      ),
    }));
  } catch (error) {
    useModelInstall.setState({ error: reason(error) });
  } finally {
    unlisten?.();
    useModelInstall.setState({ installing: null });
  }
}
