/**
 * The text model that cleans up, rewrites and sums up: on this computer
 * through Ollama or another server, or online if the user chose that. Every
 * request goes through the native side, which keeps "Local only".
 */
import { create } from "zustand";
import { isTauriRuntime } from "./desktopNative";
import { getT } from "./i18n";
import { nativeProviderCall, setProviderMode } from "./providerSettings";
import { isOnThisComputer } from "./speechServices";

export const TEXT_SOURCES = [
  "ollama",
  "server",
  "openrouter",
  "opencode",
] as const;
export type TextSource = (typeof TEXT_SOURCES)[number];

/** How long Ollama may keep a model that is not used, in minutes. */
export const KEEP_MINUTES = [2, 10, 30, 60];

/** Which model, and where it is. */
export type TextModelChoice = {
  source: TextSource;
  /** Of the server. Empty: where Ollama usually is. */
  address: string;
  /** Empty until one is chosen. */
  model: string;
  /** How long Ollama keeps the model in memory after it was used. */
  keepMinutes: number;
};

/** The settings that say which model. */
export type TextModelSettings = {
  textSource: TextSource;
  textAddress: string;
  textModel: string;
  textKeepMinutes: number;
};

export const textModelFrom = (
  settings: TextModelSettings,
): TextModelChoice => ({
  source: settings.textSource,
  address: settings.textAddress,
  model: settings.textModel,
  keepMinutes: settings.textKeepMinutes,
});

export type TextModel = {
  id: string;
  /** 0 when the server does not say. */
  bytes: number;
  parameters: string;
  /** It runs on somebody else's computer. */
  online: boolean;
  loaded: boolean;
  /** How much of a loaded model is on the graphics card, 0 to 100. */
  onCard: number;
  /** Whether it understands pictures, when the server says so. */
  sees?: boolean | null;
};

export type EngineStatus = {
  running: boolean;
  installed: boolean;
  address: string;
  /** Others in the same network could read what is sent there. */
  unencrypted: boolean;
  models: TextModel[];
};

export type TextReply = {
  text: string;
  /** False when the answer was cut because it got too long. */
  complete: boolean;
  ms: number;
};

export type TextTask = {
  /** To cancel it by. A second one of the same name replaces the first. */
  job: string;
  /** What to do. */
  system: string;
  /** What to do it with: never an instruction. */
  text: string;
  /** A picture that goes along (`screenPicture.ts`), to an online provider. */
  picture?: number;
  maxTokens: number;
  budgetMs: number;
};

/** Does one task. A function, so that tests need no model. */
export type TextRunner = (task: TextTask) => Promise<TextReply>;

export const isOnlineSource = (source: TextSource) =>
  source === "openrouter" || source === "opencode";

/**
 * Small models to download with Ollama: good at French and English, free to
 * use at work (Apache 2.0), and small enough to stand beside the speech model
 * on a graphics card with 8 GB.
 */
export const SUGGESTED_MODELS = [
  { id: "qwen3.5:2b-q4_K_M", name: "Qwen3.5 2B", bytes: 1.9e9 },
  { id: "ministral-3:3b", name: "Ministral 3 3B", bytes: 3.0e9 },
  { id: "qwen3.5:4b-q4_K_M", name: "Qwen3.5 4B", bytes: 3.3e9 },
] as const;

/**
 * Roughly how many tokens a text takes. More for scripts without spaces, and
 * for a table of numbers: each digit is one. A request that is longer than the
 * model reads is cut by Ollama without a word, and the question may be lost.
 */
export function tokensOf(text: string): number {
  const count = (pattern: RegExp) => text.match(pattern)?.length ?? 0;
  const dense = count(
    /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/gu,
  );
  const digits = count(/\p{Nd}/gu);
  const signs = count(/[\p{P}\p{S}]/gu);
  const letters = Math.max(0, text.length - dense - digits - signs);
  return Math.ceil(letters / 3.2 + dense * 1.2 + digits + signs * 0.6);
}

export const textEngineStatus = ({
  source,
  address,
}: Pick<TextModelChoice, "source" | "address">) =>
  nativeProviderCall<EngineStatus>("text_engine_status", { source, address });

/**
 * Whether a model runs on this computer: its engine has to be here, and
 * Ollama lists models that run on its own servers too. Undefined for a model
 * that is not there.
 */
export function runsHere(
  { address, models }: Pick<EngineStatus, "address" | "models">,
  model: string,
): boolean | undefined {
  if (!isOnThisComputer(address)) return false;
  const chosen = models.find(({ id }) => id === model);
  return chosen && !chosen.online;
}

/**
 * Whether what the model reads stays on this computer. Undefined when that is
 * not known, as while Ollama is not running.
 */
export async function readsHere({
  source,
  address,
  model,
}: TextModelChoice): Promise<boolean | undefined> {
  if (isOnlineSource(source)) return false;
  try {
    return runsHere(await textEngineStatus({ source, address }), model);
  } catch {
    // Refused, as an address elsewhere is with "Local only".
    return address && !isOnThisComputer(address) ? false : undefined;
  }
}

/**
 * A runner for the chosen model. `cloudAllowed` is asked at each task: online
 * models are for those who left "Local only".
 */
export function textRunner(
  choice: TextModelChoice,
  cloudAllowed: () => boolean,
): TextRunner {
  return async ({ job, ...task }) => {
    if (!choice.model) throw new Error(getT()("studio.textModel.none"));
    // The native side blocks it too. This one says so without asking there.
    if (isOnlineSource(choice.source) && !cloudAllowed())
      throw new Error(getT()("provider.cloudRequired"));
    await setProviderMode(cloudAllowed());
    return nativeProviderCall<TextReply>("text_engine_run", {
      job,
      request: { ...choice, ...task },
    });
  };
}

/** A message of a conversation, as the native side takes it. */
export type ChatMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  /** What the assistant asked for in this message. */
  calls?: ToolCall[];
  /** For the result of a tool: the call it belongs to, and the tool. */
  callId?: string;
  tool?: string;
  /** The picture it is about (`screenPicture.ts`). */
  picture?: number;
};

/** A tool the model asks for. `arguments` is JSON, as the model wrote it. */
export type ToolCall = { id: string; name: string; arguments: string };

export type ChatDoing = "loading" | "reading" | "thinking" | "writing";
export type ChatEvent = { doing: ChatDoing } | { text: string };

export type ChatTask = {
  /** To cancel it by, with `cancelTextTask`. */
  job: string;
  messages: ChatMessage[];
  tools: unknown[];
  maxTokens: number;
  budgetMs: number;
  /** Must not leave this computer, whatever is allowed elsewhere. */
  stays: boolean;
};

export type ChatReply = {
  text: string;
  complete: boolean;
  calls: ToolCall[];
  /** The model takes no tools: it answered without them. */
  withoutTools: boolean;
};

export type ChatRunner = (
  task: ChatTask,
  onEvent: (event: ChatEvent) => void,
) => Promise<ChatReply>;

/**
 * An answer that is told while it is written. For models on this computer or
 * on a server of the user's: the online providers answer in one piece, with
 * `textRunner`.
 */
export function chatRunner(
  choice: TextModelChoice,
  cloudAllowed: () => boolean,
): ChatRunner {
  return async ({ job, ...task }, tell) => {
    if (!choice.model) throw new Error(getT()("studio.textModel.none"));
    if (!isTauriRuntime()) throw new Error(getT()("provider.previewOnly"));
    await setProviderMode(cloudAllowed());
    const { Channel } = await import("@tauri-apps/api/core");
    const onEvent = new Channel<ChatEvent>();
    onEvent.onmessage = tell;
    return await nativeProviderCall<ChatReply>("text_engine_chat", {
      job,
      request: { ...choice, ...task },
      onEvent,
    });
  };
}

/** Stops a task. The one who waits for it hears that it was cancelled. */
export async function cancelTextTask(job: string): Promise<void> {
  if (isTauriRuntime())
    await nativeProviderCall("text_engine_cancel", { job }).catch(
      () => undefined,
    );
}

/** Has the model read `system` alone. Resolves to what went wrong. */
async function load(
  run: TextRunner,
  system: string,
): Promise<string | undefined> {
  try {
    await run({
      job: "warm",
      system,
      text: "",
      maxTokens: 1,
      budgetMs: 240_000,
    });
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

let warming: { of: string; done: Promise<string | undefined> } | undefined;

/**
 * Loads the model, and has it read `system` ahead. Resolves to what went
 * wrong, or to nothing once the model is ready. One at a time: a server that
 * loses the one who asked stops loading, so short dictations one after the
 * other would keep a big model from ever being there.
 */
export function warmTextModel(
  run: TextRunner,
  system: string,
  model = "",
): Promise<string | undefined> {
  const of = `${model}\n${system}`;
  if (warming?.of === of) return warming.done;
  const before = warming?.done ?? Promise.resolve();
  const own = { of, done: before.then(() => load(run, system)) };
  warming = own;
  void own.done.then(() => {
    if (warming === own) warming = undefined;
  });
  return own.done;
}

/** Frees the memory a model takes. Only Ollama can. */
export const unloadTextModel = ({ address, model }: TextModelChoice) =>
  nativeProviderCall<void>("text_engine_unload", { address, model });

export const startOllama = () =>
  nativeProviderCall<void>("text_engine_start_ollama");

type DownloadProgress = { doneBytes: number; totalBytes: number };

const DOWNLOAD_JOB = "text-model-download";

/** The model that is downloaded, here so that it goes on when the page is left. */
export const useTextModelDownload = create<
  DownloadProgress & { model: string; error: string; stopped: boolean }
>(() => ({
  model: "",
  error: "",
  stopped: false,
  doneBytes: 0,
  totalBytes: 0,
}));

/** Has Ollama download a model, one at a time. Says whether it is there. */
export async function downloadTextModel(
  address: string,
  model: string,
): Promise<boolean> {
  const { getState, setState } = useTextModelDownload;
  if (getState().model) return false;
  setState({ model, error: "", stopped: false, doneBytes: 0, totalBytes: 0 });
  try {
    if (!isTauriRuntime()) throw new Error(getT()("provider.previewOnly"));
    const { Channel } = await import("@tauri-apps/api/core");
    const onProgress = new Channel<DownloadProgress>();
    onProgress.onmessage = (progress) => setState(progress);
    await nativeProviderCall<void>("text_engine_download", {
      job: DOWNLOAD_JOB,
      address,
      model,
      onProgress,
    });
    return true;
  } catch (error) {
    if (!getState().stopped)
      setState({
        error: error instanceof Error ? error.message : String(error),
      });
    return false;
  } finally {
    setState({ model: "" });
  }
}

/** Ollama keeps what it has: the next download goes on from there. */
export async function stopTextModelDownload(): Promise<void> {
  useTextModelDownload.setState({ stopped: true });
  await cancelTextTask(DOWNLOAD_JOB);
}

/** What a model thinks aloud before it answers is no part of the answer. */
export const withoutThinking = (answer: string): string =>
  answer
    .replace(/<think(?:ing)?>[^]*?<\/think(?:ing)?>/gi, "")
    // Some servers leave out the start of it.
    .replace(/^[^]*<\/think(?:ing)?>/i, "")
    // A model that was cut while it was thinking has answered nothing.
    .replace(/<think(?:ing)?>[^]*$/i, "");

/** What a model puts around its answer, though it was asked not to. */
export function plainAnswer(answer: string): string {
  let text = withoutThinking(answer)
    .replace(/<\/?(?:dictation|text|output|result)>/gi, "")
    .trim();
  const fenced = /^```[\w-]*\n([^]*?)\n?```$/.exec(text);
  if (fenced) text = fenced[1]!.trim();
  return text;
}
