import { create } from "zustand";
import { useDictationSettings } from "./dictationSettings";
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

type ModelInstall = {
  models: SpeechModel[];
  /** The model file in use, and whether it is there. */
  status: ModelStatus | null;
  /** The model being downloaded, and how far it is in percent. */
  installing: string | null;
  progress: number;
  doneBytes: number;
  totalBytes: number;
  /** Bytes a second over the last seconds, once there is something to say. */
  pace: number | null;
  /** Nothing has come for a while: the connection is away. */
  stalled: boolean;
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
  doneBytes: 0,
  totalBytes: 0,
  pace: null,
  stalled: false,
  error: "",
  installed: null,
}));

const reason = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** What had arrived when. */
export type Arrival = { at: number; bytes: number };

/** A pace over less than this jumps too much to be read. */
const PACE_FROM_MS = 1500;
const PACE_OVER_MS = 6000;
const STALLED_AFTER_MS = 4000;

/** Bytes a second between the first and the last of `arrivals`. */
export function paceOf(arrivals: readonly Arrival[]): number | null {
  const first = arrivals[0];
  const last = arrivals.at(-1);
  if (!first || !last || last.at - first.at < PACE_FROM_MS) return null;
  return ((last.bytes - first.bytes) * 1000) / (last.at - first.at);
}

const percentOf = (done: number, total: number) =>
  total > 0 ? Math.floor((Math.min(done, total) * 100) / total) : 0;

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
  useModelInstall.setState({ status: { ready: true, path } });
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
    error: "",
  });
  throwAway = false;
  attempt = Math.max(attempt + 1, Date.now());
  let arrivals: Arrival[] = [];
  let lastAt = performance.now();
  const watch = setInterval(() => {
    if (performance.now() - lastAt < STALLED_AFTER_MS) return;
    arrivals = [];
    useModelInstall.setState({ stalled: true, pace: null });
  }, 1000);
  let unlisten: (() => void) | undefined;
  try {
    const { listen } = await import("@tauri-apps/api/event");
    unlisten = await listen<ModelProgress>(
      "local-model-progress",
      ({ payload: { preset, doneBytes, totalBytes } }) => {
        if (preset !== id) return;
        lastAt = performance.now();
        arrivals = [
          ...arrivals.filter(({ at }) => lastAt - at <= PACE_OVER_MS),
          { at: lastAt, bytes: doneBytes },
        ];
        useModelInstall.setState({
          progress: percentOf(doneBytes, totalBytes),
          doneBytes,
          totalBytes,
          pace: paceOf(arrivals),
          stalled: false,
        });
      },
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
    useModelInstall.setState({ error: reason(error) });
  } finally {
    clearInterval(watch);
    unlisten?.();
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
    useModelInstall.setState({ error: "" });
  } catch (error) {
    useModelInstall.setState({ error: reason(error) });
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
  } catch (error) {
    useModelInstall.setState({ error: reason(error) });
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
