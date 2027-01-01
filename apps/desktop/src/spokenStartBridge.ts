/**
 * Starts a dictation, or a question to the assistant, when somebody says the
 * words for it. The microphone stays open while nothing is recorded, and the
 * speech model on this computer writes down the first words after a silence.
 * Nothing of that is kept.
 */
import { create } from "zustand";
import { askByVoice } from "./assistantBridge";
import { callIsBusy, useCall } from "./callStore";
import { isTauriRuntime, isWindowsPlatform } from "./desktopNative";
import { dictationIsBusy } from "./dictationBusy";
import { useDictationSettings } from "./dictationSettings";
import type { StartWords } from "./liveCapture";
import { useLocalModel } from "./localModel";
import { floatToPcm16, pcmBytes } from "./pcmStream";
import { localModelReady } from "./preflight";
import { nativeProviderCall } from "./providerSettings";
import { hotkeySource } from "./pushToTalk";
import { readsAloudNow } from "./reader/readerStore";
import {
  asSpeech,
  SpeechBeginnings,
  type Answer,
  type Beginning,
  type Started,
} from "./spokenStart";
import { microphoneWish, useDesktopStore } from "./store/appStore";
import { microphoneKeeper, type StandbyState } from "./warmMicrophone";

/** What the native side heard. */
export type HeardStart = Answer & {
  /** Empty when it was no voice. */
  text: string;
  /** How far it is from the words, from 0 to 1. */
  far: number;
  /** How the words were written this time. */
  said: string;
  tookMs: number;
};

export type ListeningState =
  | "off"
  | "opens"
  /** A call is recorded. */
  | "inCall"
  /** There is no speech model on this computer. */
  | "noModel"
  | StandbyState;

/** With more than this the words feel as if nobody had heard them. */
const SLOW_MS = 2_500;
const SLOW_TIMES = 3;

export const useSpokenStart = create<{
  state: ListeningState;
  /** This computer takes long for the few words. */
  slow: boolean;
  /** The user tries the words: nothing is started, and what was heard shown. */
  tries: boolean;
  heard: HeardStart | undefined;
  /** Why the speech model could not say what it heard last. */
  problem: string | undefined;
}>(() => ({
  state: "off",
  slow: false,
  tries: false,
  heard: undefined,
  problem: undefined,
}));

/** Only there can Sonolect tell whether the computer is locked. */
export const spokenStartHere = () => isTauriRuntime() && isWindowsPlatform();

const wordsNow = (): StartWords => {
  const { spokenStartWords, spokenStartLearned } =
    useDictationSettings.getState();
  return { words: spokenStartWords, learned: spokenStartLearned };
};

/** Something else has the microphone, the speech model or the loudspeaker. */
function isBusy(): boolean {
  const now = useDesktopStore.getState();
  return (
    dictationIsBusy(now) ||
    now.queuedCapture !== undefined ||
    now.shortcutsSuspended ||
    callIsBusy() ||
    readsAloudNow()
  );
}

/** How long the last answers took. */
let took: number[] = [];
/** How the words were written that start something now. */
let said = "";

const setProblem = (problem: string | undefined) => {
  if (useSpokenStart.getState().problem !== problem)
    useSpokenStart.setState({ problem });
};

async function ask(beginning: Beginning): Promise<Answer | undefined> {
  try {
    const heard = await hear(beginning);
    setProblem(undefined);
    return heard;
  } catch (error) {
    // A dictation that begins with a key stops this.
    if (!isBusy())
      setProblem(error instanceof Error ? error.message : String(error));
    return undefined;
  }
}

async function hear({ blocks }: Beginning): Promise<Answer | undefined> {
  const { sttLanguage, whisperConfig } = useDesktopStore.getState();
  const model = whisperConfig.modelPath.trim();
  const heard = await nativeProviderCall<HeardStart>(
    "spoken_start_hear",
    pcmBytes(floatToPcm16(asSpeech(blocks))),
    {
      "x-sonolect-words": encodeURIComponent(JSON.stringify(wordsNow())),
      ...(model ? { "x-sonolect-model-path": encodeURIComponent(model) } : {}),
      ...(sttLanguage
        ? { "x-sonolect-language": encodeURIComponent(sttLanguage) }
        : {}),
    },
  );
  if (!heard.text) return undefined;
  took = [...took, heard.tookMs].slice(-SLOW_TIMES);
  const slow = took.length === SLOW_TIMES && took.every((ms) => ms > SLOW_MS);
  if (slow !== useSpokenStart.getState().slow)
    useSpokenStart.setState({ slow });
  ({ said } = heard);
  if (!useSpokenStart.getState().tries) return heard;
  // The first half of the words is not shown as what they are.
  if (!heard.goesOn) useSpokenStart.setState({ heard });
  return { ...heard, starts: false };
}

function start({ blocks, hasWords, noise }: Started) {
  if (isBusy()) return;
  const { spokenStartOpens, spokenStartPause } =
    useDictationSettings.getState();
  const { words, learned } = wordsNow();
  const spoken = {
    pause: spokenStartPause,
    noise,
    // The model will write them in the recording as it did just now.
    ...(hasWords
      ? { words: { words, learned: said ? [...learned, said] : learned } }
      : {}),
  };
  microphoneKeeper.startFrom(blocks);
  if (spokenStartOpens === "question") return void askByVoice(spoken);
  const { resetVoiceCapture, startVoiceCapture } = useDesktopStore.getState();
  resetVoiceCapture();
  void startVoiceCapture(hotkeySource(), false, undefined, spoken);
}

/** Listens as long as the settings say. Returns what ends it. */
export function startSpokenStart(): () => void {
  if (!spokenStartHere()) return () => {};
  const beginnings = new SpeechBeginnings({
    quiet: () => useDictationSettings.getState().quietVoice,
    ask,
    start,
  });
  let wasBusy = false;
  let listens = false;
  const standby = {
    wish: () => microphoneWish(),
    hear: (...block: Parameters<SpeechBeginnings["hear"]>) => {
      const busy = isBusy();
      if (busy || wasBusy) beginnings.forget();
      wasBusy = busy;
      if (!busy) beginnings.hear(...block);
    },
    state: (state: StandbyState) => {
      // It hears again, or another one: this is no longer the same sentence.
      beginnings.forget();
      if (listens && useSpokenStart.getState().state !== state)
        useSpokenStart.setState({ state });
    },
  };

  /** Why nobody listens now, or nothing when somebody should. */
  const obstacle = (): ListeningState | undefined => {
    if (!useDictationSettings.getState().spokenStart) return "off";
    const { whisperConfig } = useDesktopStore.getState();
    if (localModelReady(whisperConfig.modelPath) !== true) return "noModel";
    return callIsBusy() ? "inCall" : undefined;
  };
  const follow = () => {
    const why = obstacle();
    if (listens === !why) {
      if (why && useSpokenStart.getState().state !== why)
        useSpokenStart.setState({ state: why });
      return;
    }
    listens = !why;
    beginnings.forget();
    useSpokenStart.setState({ state: why ?? "opens", problem: undefined });
    microphoneKeeper.standBy(why ? undefined : standby);
  };
  const stops = [
    useDictationSettings.subscribe(follow),
    useLocalModel.subscribe(follow),
    useDesktopStore.subscribe((now, before) => {
      if (now.whisperConfig !== before.whisperConfig) follow();
    }),
    useCall.subscribe(follow),
  ];
  follow();
  return () => {
    stops.forEach((stop) => stop());
    listens = false;
    microphoneKeeper.standBy(undefined);
    useSpokenStart.setState({
      state: "off",
      tries: false,
      heard: undefined,
      problem: undefined,
    });
  };
}

/** Shows what is heard instead of starting something, or no longer. */
export const trySpokenStart = (tries: boolean) =>
  useSpokenStart.setState({ tries, heard: undefined });

/** Refuses words that others would say by accident. */
export const checkSpokenStart = (words: string) =>
  nativeProviderCall<void>("spoken_start_check", { words });
