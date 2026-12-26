/**
 * Whether a dictation can work, asked before anything is said: without a
 * speech model, or with a blocked microphone, the words would be lost.
 *
 * It answers from what is known already. A dictation never waits for it, and
 * what is not known does not stop it.
 */
import type { NoticeCode } from "./dictationNotices";
import type { ModelChoice } from "./providerSettings";
import { nativeProviderCall } from "./providerSettings";

export type PreflightFacts = {
  /** Whether what is said may go to an online model. */
  online: boolean;
  /** The speech model the user chose. */
  speech: ModelChoice;
  /** Whether the local speech model is there; undefined when not known yet. */
  localModel: boolean | undefined;
  microphone: PermissionState | undefined;
};

export type PreflightAnswer =
  /** `asks`: the system asks for the microphone now. */
  { ready: true; asks: boolean } | { ready: false; problem: NoticeCode };

export function preflight(facts: PreflightFacts): PreflightAnswer {
  if (facts.online && facts.speech.provider !== "local") {
    if (!facts.speech.model.trim())
      return { ready: false, problem: "noOnlineModel" };
  } else if (facts.localModel === false)
    return { ready: false, problem: "noModel" };
  // A permission that was refused stays refused: asking again shows nothing.
  if (facts.microphone === "denied")
    return { ready: false, problem: "micBlocked" };
  return { ready: true, asks: facts.microphone === "prompt" };
}

type ModelStatus = { ready: boolean };

let localModel: { path: string; ready: boolean } | undefined;
let microphone: PermissionStatus | undefined;

/** What is known about the local model at `path`. */
export const localModelReady = (path: string): boolean | undefined =>
  localModel?.path === path ? localModel.ready : undefined;

/**
 * Looks whether the local model is there: when the app starts, when another
 * is chosen, and after a download or a removal.
 */
export async function lookForLocalModel(
  path: string,
  call: typeof nativeProviderCall = nativeProviderCall,
): Promise<void> {
  try {
    const { ready } = await call<ModelStatus>("local_model_status", {
      modelPath: path.trim() || undefined,
    });
    localModel = { path, ready };
  } catch {
    localModel = undefined;
  }
}

/**
 * The answer for the dictation that starts now. A model that was missing may
 * have come since, so that a "no" is looked up again before it counts.
 */
export async function checkBeforehand(
  facts: Pick<PreflightFacts, "online" | "speech">,
  modelPath: string,
  call: typeof nativeProviderCall = nativeProviderCall,
): Promise<PreflightAnswer> {
  const answer = () =>
    preflight({
      ...facts,
      localModel: localModelReady(modelPath),
      microphone: microphonePermission(),
    });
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
