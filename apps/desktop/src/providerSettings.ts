import { create } from "zustand";
import { isTauriRuntime } from "./desktopNative";
import { noteProblem } from "./diagnostics";
import { getT } from "./i18n";
import { localizeNativeMessage } from "./nativeMessages";
import { prepareLocalAudio } from "./localAudio";
import type { VoiceCaptureMetadata } from "./voiceApi";
import {
  createDesktopWhisperRequest,
  type DesktopWhisperResult,
} from "./desktopWhisper";
import {
  KEY_OWNERS,
  SPEECH_SERVICES,
  goesToService,
  type SpeechService,
} from "./speechServices";

export type ProviderId = "openrouter" | "opencode" | SpeechService;
export type ModelTask = "stt" | "tts" | "text";
export type ModelChoice = { provider: ProviderId | "local"; model: string };
export type ProviderModel = {
  id: string;
  name: string;
  capabilities: string[];
  voices: string[];
  formats?: string[];
};
export type LocalVoice = {
  id: string;
  name: string;
  language: string;
};
export type SpeechFormat = "mp3" | "pcm" | "wav";
export type ProviderPreferences = {
  stt: ModelChoice;
  tts: ModelChoice;
  text: ModelChoice;
  voice: string;
  /** Where the user's own speech server is. */
  speechServer?: string;
};
const PREF_KEY = "sonolect.providers.v1";
export const PROVIDER_NAMES = {
  openrouter: "OpenRouter",
  opencode: "OpenCode Zen",
  openai: "OpenAI",
  groq: "Groq",
  deepgram: "Deepgram",
  server: "Your own server",
  local: "On this computer",
};
/** The brands keep their names; the user's own server has one per language. */
export const providerName = (provider: ProviderId) =>
  provider === "server"
    ? getT()("provider.name.server")
    : PROVIDER_NAMES[provider];

export function parseProviderPreferences(
  raw: string | null,
): ProviderPreferences {
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(raw ?? "{}") ?? {};
  } catch {
    /* default to local */
  }
  const choice = (task: ModelTask, fallback: ModelChoice): ModelChoice => {
    const value = parsed[task] as Partial<ModelChoice> | undefined;
    const allowed = {
      stt: ["local", "openrouter", ...SPEECH_SERVICES],
      tts: ["local", "openrouter"],
      text: ["openrouter", "opencode"],
    }[task];
    if (
      !value ||
      !allowed.includes(value.provider ?? "") ||
      typeof value.model !== "string" ||
      value.model.length > 200
    )
      return fallback;
    return { provider: value.provider!, model: value.model };
  };
  return {
    stt: choice("stt", { provider: "local", model: "" }),
    tts: choice("tts", { provider: "local", model: "" }),
    text: choice("text", { provider: "opencode", model: "" }),
    voice: typeof parsed.voice === "string" ? parsed.voice.slice(0, 200) : "",
    ...(typeof parsed.speechServer === "string" && parsed.speechServer
      ? { speechServer: parsed.speechServer.slice(0, 500) }
      : {}),
  };
}
export function serializeProviderPreferences(preferences: ProviderPreferences) {
  return JSON.stringify({
    stt: preferences.stt,
    tts: preferences.tts,
    text: preferences.text,
    voice: preferences.voice,
    speechServer: preferences.speechServer,
  });
}
export function modelsForTask(models: ProviderModel[], task: ModelTask) {
  return models.filter((model) => model.capabilities.includes(task));
}
function initialPreferences() {
  try {
    return parseProviderPreferences(localStorage.getItem(PREF_KEY));
  } catch {
    return parseProviderPreferences(null);
  }
}

export async function nativeProviderCall<T>(
  command: string,
  args?: Record<string, unknown> | Uint8Array,
  headers?: Record<string, string>,
): Promise<T> {
  if (!isTauriRuntime()) throw new Error(getT()("provider.previewOnly"));
  const { invoke } = await import("@tauri-apps/api/core");
  try {
    return await (headers
      ? invoke<T>(command, args, { headers })
      : invoke<T>(command, args));
  } catch (error) {
    // Native commands fail with an English sentence; show it in the
    // interface language.
    const message = error instanceof Error ? error.message : String(error);
    noteProblem(command, message);
    throw new Error(localizeNativeMessage(message));
  }
}
export async function setProviderMode(enabled: boolean) {
  if (isTauriRuntime())
    await nativeProviderCall("set_online_enabled", { enabled });
}
async function withCloudConsent<T>(
  allowed: () => boolean,
  command: string,
  args: Record<string, unknown> | Uint8Array,
  headers?: Record<string, string>,
): Promise<T> {
  if (!allowed()) throw new Error(getT()("provider.cloudRequired"));
  await setProviderMode(true);
  if (!allowed()) {
    await setProviderMode(false);
    throw new Error(getT()("provider.cloudCancelled"));
  }
  return nativeProviderCall<T>(command, args, headers);
}
export async function transcribeUsingProvider(
  audio: Blob,
  metadata: VoiceCaptureMetadata,
  choice: ModelChoice,
  language: string,
  allowed: () => boolean,
): Promise<DesktopWhisperResult> {
  if (choice.provider === "local" || !choice.model)
    throw new Error(getT()("provider.selectStt"));
  const request = createDesktopWhisperRequest(
    await prepareLocalAudio(audio),
    metadata,
    language,
  );
  return withCloudConsent(allowed, "provider_transcribe", request.body, {
    ...request.headers,
    "x-sonolect-provider": encodeURIComponent(choice.provider),
    "x-sonolect-model": encodeURIComponent(choice.model),
  });
}
/** Whether a recording of this moment goes to the chosen speech service. */
export const usesSpeechService = (cloud: boolean) =>
  goesToService(useProviderStore.getState().preferences, cloud);
/** PCM is wrapped as WAV natively; MP3 and WAV are passed through. */
export function speechMimeType(responseFormat: SpeechFormat) {
  return responseFormat === "mp3" ? "audio/mpeg" : "audio/wav";
}
export async function listLocalVoices(): Promise<LocalVoice[]> {
  return nativeProviderCall<LocalVoice[]>("local_tts_voices");
}
export async function speakLocally(
  text: string,
  voice: string,
  rate = 1.0,
): Promise<Blob> {
  const audio = await nativeProviderCall<ArrayBuffer>("local_tts_synthesize", {
    text,
    voice,
    rate,
  });
  return new Blob([audio], { type: "audio/wav" });
}
export async function speakUsingProvider(
  text: string,
  choice: ModelChoice,
  voice: string,
  allowed: () => boolean,
  responseFormat: SpeechFormat = "mp3",
  sampleRate = 24000,
): Promise<Blob> {
  if (choice.provider !== "openrouter" || !choice.model)
    throw new Error(getT()("provider.selectTts"));
  // The audio comes back as a raw binary response, not a JSON number array.
  const audio = await withCloudConsent<ArrayBuffer>(allowed, "provider_speak", {
    provider: choice.provider,
    model: choice.model,
    text,
    voice,
    responseFormat,
    sampleRate,
  });
  return new Blob([audio], { type: speechMimeType(responseFormat) });
}
export async function rewriteUsingProvider(
  text: string,
  instruction: string,
  choice: ModelChoice,
  allowed: () => boolean,
) {
  if (choice.provider === "local" || !choice.model)
    throw new Error(getT()("provider.selectText"));
  return withCloudConsent<string>(allowed, "provider_rewrite", {
    provider: choice.provider,
    model: choice.model,
    text,
    instruction,
  });
}

type ProviderState = {
  preferences: ProviderPreferences;
  models: Record<ProviderId, ProviderModel[]>;
  keys: Record<ProviderId, boolean>;
  busy: ProviderId | null;
  message: string;
  selectModel: (task: ModelTask, choice: ModelChoice) => void;
  setVoice: (voice: string) => void;
  setSpeechServer: (address: string) => void;
  refreshModels: (provider: ProviderId) => Promise<void>;
  refreshKeyStatus: () => Promise<void>;
  saveKey: (provider: ProviderId, key: string) => Promise<boolean>;
  removeKey: (provider: ProviderId) => Promise<void>;
};
/** The key of the user's own server is saved for its address alone. */
const addressFor = (provider: ProviderId) =>
  provider === "server"
    ? {
        address: useProviderStore.getState().preferences.speechServer ?? "",
      }
    : {};
const forEach = <T>(value: T) =>
  Object.fromEntries(KEY_OWNERS.map((provider) => [provider, value])) as Record<
    ProviderId,
    T
  >;
/** Saves the preferences, and shows them even where they cannot be saved. */
function kept(preferences: ProviderPreferences) {
  try {
    localStorage.setItem(PREF_KEY, serializeProviderPreferences(preferences));
  } catch {
    /* usable in-session */
  }
  return { preferences };
}
export const useProviderStore = create<ProviderState>((set, get) => ({
  preferences: initialPreferences(),
  models: forEach([]),
  keys: forEach(false),
  busy: null,
  message: "",
  selectModel: (task, choice) =>
    set(
      kept(
        parseProviderPreferences(
          JSON.stringify({ ...get().preferences, [task]: choice }),
        ),
      ),
    ),
  setVoice: (voice) => set(kept({ ...get().preferences, voice })),
  // The models of one server are not those of another.
  setSpeechServer: (speechServer) => {
    set(
      kept(
        parseProviderPreferences(
          JSON.stringify({
            ...get().preferences,
            stt: { provider: "server", model: "" },
            speechServer,
          }),
        ),
      ),
    );
    // The key that is saved belongs to the server before.
    void get().refreshKeyStatus();
  },
  refreshKeyStatus: async () => {
    if (!isTauriRuntime()) return;
    const { speechServer } = get().preferences;
    const found = await Promise.all(
      KEY_OWNERS.map(async (provider) => [
        provider,
        await nativeProviderCall<boolean>("provider_key_status", {
          provider,
          ...addressFor(provider),
        }).catch(() => false),
      ]),
    );
    // Another server was chosen meanwhile, and is being asked about.
    if (get().preferences.speechServer !== speechServer) return;
    set({ keys: Object.fromEntries(found) as Record<ProviderId, boolean> });
  },
  refreshModels: async (provider) => {
    set({ busy: provider, message: "" });
    try {
      const models = await nativeProviderCall<ProviderModel[]>(
        "provider_models",
        { provider },
      );
      set({
        models: { ...get().models, [provider]: models },
        message: getT().count("provider.modelsLoaded", models.length, {
          provider: providerName(provider),
        }),
      });
    } catch (error) {
      set({ message: error instanceof Error ? error.message : String(error) });
    } finally {
      set({ busy: null });
    }
  },
  saveKey: async (provider, key) => {
    try {
      await nativeProviderCall("save_provider_key", {
        provider,
        key,
        ...addressFor(provider),
      });
      set({
        keys: { ...get().keys, [provider]: true },
        message: getT()("provider.keySaved", {
          provider: providerName(provider),
        }),
      });
      return true;
    } catch (error) {
      set({ message: error instanceof Error ? error.message : String(error) });
      return false;
    }
  },
  removeKey: async (provider) => {
    try {
      await nativeProviderCall("delete_provider_key", { provider });
      set({
        keys: { ...get().keys, [provider]: false },
        message: getT()("provider.keyRemoved"),
      });
    } catch (error) {
      set({ message: error instanceof Error ? error.message : String(error) });
    }
  },
}));
