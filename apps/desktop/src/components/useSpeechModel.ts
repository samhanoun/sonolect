import { useMemo } from "react";
import { isMacPlatform } from "../desktopNative";
import { useDictationSettings } from "../dictationSettings";
import { recommendedModel } from "../firstRun";
import {
  hearsAll,
  spokenLanguages,
  useLocalModel,
  type LocalModel,
} from "../localModel";
import { PARAKEET, useModelInstall, type ModelId } from "../modelInstall";
import { useProviderStore, usesSpeechService } from "../providerSettings";
import { useDesktopStore } from "../store/appStore";
import type { useGraphicsCards } from "./StudioGraphicsCard";

/** All languages that the user speaks to Sonolect, as far as it was told. */
export function useLanguagesInUse(): string[] {
  const sttLanguage = useDesktopStore((state) => state.sttLanguage);
  const mine = useDictationSettings((state) => state.languages);
  return useMemo(() => spokenLanguages(sttLanguage, mine), [sttLanguage, mine]);
}

/** Whether a speech service hears dictations now, and no model here. */
export function useServiceHears(): boolean {
  const cloud = useDesktopStore((state) => state.privacyLevel === "cloud");
  // Read by `usesSpeechService`: another service is another answer.
  useProviderStore((state) => state.preferences.stt);
  return usesSpeechService(cloud);
}

/** The local model, when it is what hears dictations now. */
export function useModelThatHears(): LocalModel | undefined {
  const service = useServiceHears();
  const model = useLocalModel((state) => state.model);
  return model?.ready && !service ? model : undefined;
}

/**
 * The model that suits this computer and its user best, or undefined while
 * the graphics cards are looked at: it takes a moment.
 */
export function useRecommendedModel({
  cards,
  message,
  inUse,
}: Pick<ReturnType<typeof useGraphicsCards>, "cards" | "message" | "inUse">):
  ModelId | undefined {
  const parakeet = useModelInstall((state) =>
    state.models.find(({ id }) => id === PARAKEET),
  );
  const spoken = useLanguagesInUse();
  if (cards === undefined && message === "") return undefined;
  return recommendedModel({
    mac: isMacPlatform(),
    card: inUse,
    threads: navigator.hardwareConcurrency || 4,
    parakeet: hearsAll(parakeet, spoken, navigator.languages ?? []),
  });
}
