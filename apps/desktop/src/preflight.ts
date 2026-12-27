/**
 * Whether a dictation can work, asked before anything is said: without a
 * speech model, or with a blocked microphone, the words would be lost.
 *
 * It answers from what is known already. A dictation never waits for it, and
 * what is not known does not stop it.
 */
import type { NoticeCode } from "./dictationNotices";
import { hearsNothingOf, useLocalModel, type LocalModel } from "./localModel";
import type { ModelChoice } from "./providerSettings";
import { nativeProviderCall } from "./providerSettings";

export type PreflightFacts = {
  /** Whether what is said goes to a speech service. */
  online: boolean;
  /** The speech model the user chose. */
  speech: ModelChoice;
  /** Whether the local speech model is there; undefined when not known yet. */
  localModel: boolean | undefined;
  /** Whether it does not hear the language that was chosen. */
  otherLanguage?: boolean;
  microphone: PermissionState | undefined;
};

export type PreflightAnswer =
  /** `asks`: the system asks for the microphone now. */
  { ready: true; asks: boolean } | { ready: false; problem: NoticeCode };

export function preflight(facts: PreflightFacts): PreflightAnswer {
  if (facts.online) {
    if (!facts.speech.model.trim())
      return { ready: false, problem: "noOnlineModel" };
  } else if (facts.localModel === false)
    return { ready: false, problem: "noModel" };
  else if (facts.otherLanguage)
    return { ready: false, problem: "otherLanguage" };
  // A permission that was refused stays refused: asking again shows nothing.
  if (facts.microphone === "denied")
    return { ready: false, problem: "micBlocked" };
  return { ready: true, asks: facts.microphone === "prompt" };
}

/** What the native side says of a model. */
type ModelStatus = Pick<LocalModel, "ready"> &
  Partial<
    Pick<LocalModel, "languages" | "takesHints" | "translates" | "layers">
  >;

let microphone: PermissionStatus | undefined;

/** What is known about the local model at `path`. */
export const localModel = (path: string): LocalModel | undefined => {
  const { model } = useLocalModel.getState();
  return model?.path === path ? model : undefined;
};

export const localModelReady = (path: string): boolean | undefined =>
  localModel(path)?.ready;

/**
 * Looks whether the local model is there: when the app starts, when another
 * is chosen, and after a download or a removal.
 */
export async function lookForLocalModel(
  path: string,
  call: typeof nativeProviderCall = nativeProviderCall,
): Promise<void> {
  try {
    const status = await call<ModelStatus>("local_model_status", {
      modelPath: path.trim() || undefined,
    });
    useLocalModel.setState({
      model: {
        path,
        ready: status.ready,
        languages: status.languages ?? null,
        takesHints: status.takesHints ?? true,
        translates: status.translates ?? false,
        layers: status.layers ?? 0,
      },
    });
  } catch {
    useLocalModel.setState({ model: undefined });
  }
}

/**
 * The answer for the dictation that starts now. A model that was missing may
 * have come since, so that a "no" is looked up again before it counts.
 */
export async function checkBeforehand(
  facts: Pick<PreflightFacts, "online" | "speech"> & {
    /** The language of the dictation, and all those that the user speaks. */
    spoken?: { language: string; mine: readonly string[] };
  },
  modelPath: string,
  call: typeof nativeProviderCall = nativeProviderCall,
): Promise<PreflightAnswer> {
  const { online, speech, spoken } = facts;
  const answer = () => {
    const model = localModel(modelPath);
    return preflight({
      online,
      speech,
      localModel: model?.ready,
      otherLanguage:
        model !== undefined &&
        spoken !== undefined &&
        hearsNothingOf(model, spoken.language, spoken.mine),
      microphone: microphonePermission(),
    });
  };
  const first = answer();
  if (first.ready || first.problem !== "noModel") return first;
  await lookForLocalModel(modelPath, call);
  return answer();
}

/** What the system says about the microphone, kept up to date by itself. */
export async function followMicrophonePermission(
  permissions: Pick<Permissions, "query"> | undefined = globalThis.navigator
    ?.permissions,
): Promise<void> {
  try {
    microphone = await permissions?.query({
      name: "microphone" as PermissionName,
    });
  } catch {
    // Some webviews do not know this name: opening the microphone tells.
    microphone = undefined;
  }
}

export const microphonePermission = (): PermissionState | undefined =>
  microphone?.state;
