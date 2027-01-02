import { create } from "zustand";
import { useDictationSettings } from "./dictationSettings";
import { percentOf, watchDownload, type DownloadState } from "./downloadWatch";
import { spokenLanguages, unheard } from "./localModel";
import type { LocaleKeys } from "./locales/en";
import { lookForLocalModel } from "./preflight";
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
  /** What a stopped download has left. The next one goes on from there. */
  partialBytes: number;
  installed: boolean;
  /** The languages it hears; null for all of them. */
  languages?: readonly string[] | null;
  /** Whether it can write down in English what is said in any language. */
  translates?: boolean;
};

export type ModelStatus = { ready: boolean; path: string };

export const MODEL_IDS = [
  "base-q8_0",
  "small-q8_0",
  "parakeet-tdt-0.6b-v3-q4_k",
  "large-v3-turbo-q5_0",
] as const;
export type ModelId = (typeof MODEL_IDS)[number];

/** The one made for computers without a graphics card. */
export const PARAKEET: ModelId = "parakeet-tdt-0.6b-v3-q4_k";
/** The one that hears best, and is slow without a graphics card. */
export const LARGEST: ModelId = "large-v3-turbo-q5_0";

type ModelText = {
  name: LocaleKeys;
  hint: LocaleKeys;
  file: string;
  /** What it cannot do, said before it is downloaded. */
  limits?: LocaleKeys;
  /** Its maker and licence, where the licence asks for them. */
  credit?: LocaleKeys;
};

/** What a model is called, whom it suits, and its name among experts. */
export const MODEL_TEXTS: Record<ModelId, ModelText> = {
  "base-q8_0": {
    name: "studio.firstRun.model.base",
    hint: "studio.firstRun.model.baseHint",
    file: "Whisper Base",
  },
  "small-q8_0": {
    name: "studio.firstRun.model.small",
    hint: "studio.firstRun.model.smallHint",
    file: "Whisper Small",
  },
  [PARAKEET]: {
    name: "studio.firstRun.model.parakeet",
    hint: "studio.firstRun.model.parakeetHint",
    file: "Parakeet TDT 0.6B v3",
    limits: "studio.speechModels.parakeetLimits",
    credit: "studio.speechModels.parakeetCredit",
  },
  "large-v3-turbo-q5_0": {
    name: "studio.firstRun.model.large",
    hint: "studio.firstRun.model.largeHint",
    file: "Whisper Large v3 Turbo",
  },
};

type ModelInstall = DownloadState & {
  models: SpeechModel[];
  /** The model file in use, and whether it is there. */
  status: ModelStatus | null;
  /** The model being downloaded, and how far it is in percent. */
  installing: string | null;
  progress: number;
  /** Why the model could not be looked at. */
  error: string;
  /** What went wrong with a model last. It stays until something works. */
  failed: string;
  /** The model that was installed since Sonolect started. */
  installed: string | null;
};

export const useModelInstall = create<ModelInstall>(() => ({
  models: [],
  status: null,
  installing: null,
  progress: 0,
  doneBytes: 0,
  totalBytes: 0,
  pace: null,
  stalled: false,
  error: "",
  failed: "",
  installed: null,
}));

/** What the user has to know: what went wrong last, or what does now. */
export const modelProblem = ({ failed, error }: ModelInstall): string =>
  failed || error;

const reason = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** Which models are there, and how much of the others. */
async function listModels(): Promise<void> {
  const models = await nativeProviderCall<SpeechModel[]>(
    "list_local_models",
  ).catch(() => undefined);
  if (Array.isArray(models)) useModelInstall.setState({ models });
}

/** Looks at the disk again: which models are there, and the one in use. */
export async function lookForModels(modelPath: string): Promise<void> {
  const [status] = await Promise.all([
    nativeProviderCall<ModelStatus>("local_model_status", {
      modelPath: modelPath || null,
    }).catch((error) => {
      useModelInstall.setState({ error: reason(error) });
      return undefined;
    }),
    listModels(),
  ]);
  if (status) useModelInstall.setState({ status, error: "" });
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
  useModelInstall.setState({ status: { ready: true, path }, failed: "" });
}

/** What came of a download that was stopped goes too. */
let throwAway = false;
/**
 * Names the download that runs, so that a stop is not lost when it arrives
 * first. Later ones have higher numbers, also after the page was loaded again.
 */
let attempt = 0;

type ModelProgress = { preset: string; doneBytes: number; totalBytes: number };

/**
 * Downloads a model and takes it, or goes on with it where it was stopped.
 * One at a time: a second call does nothing.
 */
export async function installModel(id: string): Promise<void> {
  if (useModelInstall.getState().installing) return;
  const before = useModelInstall.getState().models.find((one) => one.id === id);
  const doneBytes = before?.partialBytes ?? 0;
  const totalBytes = before?.sizeBytes ?? 0;
  useModelInstall.setState({
    installing: id,
    progress: percentOf(doneBytes, totalBytes),
    doneBytes,
    totalBytes,
    pace: null,
    stalled: false,
    failed: "",
  });
  throwAway = false;
  attempt = Math.max(attempt + 1, Date.now());
  let ends: (() => void) | undefined;
  try {
    ends = await watchDownload<ModelProgress>(
      "local-model-progress",
      ({ preset }) => preset === id,
      (state) =>
        useModelInstall.setState((before) => {
          const { doneBytes, totalBytes } = { ...before, ...state };
          return { ...state, progress: percentOf(doneBytes, totalBytes) };
        }),
    );
    const status = await nativeProviderCall<ModelStatus | null>(
      "download_local_model",
      { preset: id, attempt },
    );
    if (status) {
      selectModel(id, status.path);
      useModelInstall.setState({ installed: id });
    } else if (throwAway)
      await nativeProviderCall("discard_model_download", { preset: id });
  } catch (error) {
    useModelInstall.setState({ failed: reason(error) });
  } finally {
    ends?.();
    await listModels();
    useModelInstall.setState({ installing: null });
  }
}

/** Stops the download. `keep`: what has come stays, to go on from there. */
export async function stopInstall(keep: boolean): Promise<void> {
  throwAway = !keep;
  await nativeProviderCall("stop_model_download", { attempt });
}

/** Throws away what a stopped download has left. */
export async function discardPart(id: string): Promise<void> {
  try {
    await nativeProviderCall("discard_model_download", { preset: id });
    useModelInstall.setState({ failed: "" });
  } catch (error) {
    useModelInstall.setState({ failed: reason(error) });
  }
  await listModels();
}

/** All languages that the user speaks to Sonolect, as far as it was told. */
export const languagesInUse = (): string[] =>
  spokenLanguages(
    useDesktopStore.getState().sttLanguage,
    useDictationSettings.getState().languages,
  );

/**
 * Deletes a model from this computer. If it was in use, another one that is
 * there takes its place. False if it could not be deleted.
 */
export async function removeModel(id: string): Promise<boolean> {
  const { models, status } = useModelInstall.getState();
  const model = models.find((one) => one.id === id);
  if (!model) return false;
  try {
    await nativeProviderCall("remove_local_model", { preset: id });
    useModelInstall.setState({ failed: "" });
  } catch (error) {
    useModelInstall.setState({ failed: reason(error) });
    return false;
  }
  if (status?.path !== model.path) {
    await listModels();
    return true;
  }
  const others = models.filter((one) => one.installed && one.id !== id);
  const spoken = languagesInUse();
  const next = others.find((one) => !unheard(one, spoken).length) ?? others[0];
  if (next) selectModel(next.id, next.path);
  else {
    const { whisperConfig, setWhisperConfig } = useDesktopStore.getState();
    setWhisperConfig({ ...whisperConfig, modelPath: "" });
  }
  await lookForModels(next?.path ?? "");
  // A dictation must not count on what is gone.
  await lookForLocalModel(useDesktopStore.getState().whisperConfig.modelPath);
  return true;
}

/**
 * Lets the user choose a model file of their own and takes it. `kind` is what
 * the dialog calls such files. False if none was chosen.
 */
export async function chooseOwnModel(kind: string): Promise<boolean> {
  const path = await nativeProviderCall<string | null>("choose_local_model", {
    kind,
  });
  if (!path) return false;
  const { whisperConfig, setWhisperConfig } = useDesktopStore.getState();
  setWhisperConfig({ ...whisperConfig, modelPath: path, command: [] });
  await lookForModels(path);
  return true;
}
