/**
 * Tells the voices of the others apart once a call is over: by itself when
 * the model for it is here, and otherwise once the user asks for it. The
 * speaker names are saved in the note, and can be changed in the editor.
 */
import { create } from "zustand";
import { callTurns } from "./calls";
import { useCall } from "./callStore";
import { getT } from "./i18n";
import { localizeNativeMessage } from "./nativeMessages";
import { useNotesChanged } from "./notesChanged";
import { nativeProviderCall } from "./providerSettings";
import {
  applySpeakerTurns,
  assignSpeakerLabel,
  segmentsToSave,
  singleCaptureId,
  type TranscriptSegment,
} from "./segmentEditor";
import {
  othersEverywhere,
  speakerLabel,
  speakerLabelsEverywhere,
} from "./speakerDetection";
import { getSpeakerModel, lookForSpeakerModel } from "./speakerModel";
import { cancelSpeakerDetection, detectSpeakerTurns } from "./speakersNative";
import { useDesktopStore } from "./store/appStore";

export type VoicesStep =
  | { step: "none" }
  /**
   * The model is not here: what its download weighs, and what a stopped one
   * has left.
   */
  | {
      step: "offer";
      sizeBytes: number;
      partialBytes?: number;
      problem?: string;
    }
  | { step: "downloading"; percent: number }
  | { step: "listening"; percent: number }
  /**
   * So many voices were found on the side of the others. With `inEditor`, the
   * names are in the note that is open there, and not saved yet.
   */
  | { step: "found"; voices: number; inEditor?: true }
  | { step: "failed"; problem: string };

export const useCallVoices = create<{ current: VoicesStep }>(() => ({
  current: { step: "none" },
}));

/** The call this is about: what comes late for another one is not shown. */
let about = "";
const show = (captureId: string, current: VoicesStep) => {
  if (captureId === about) useCallVoices.setState({ current });
};
const inWords = (error: unknown) =>
  localizeNativeMessage(
    error instanceof Error ? error.message : String(error),
    getT(),
  );

/** Whether the page still shows this call. */
const shown = (captureId: string) =>
  useCall.getState().phase === "done" &&
  useCall.getState().captureId === captureId;

/** Whether the note is open in the editor, whose text may be newer. */
export const inEditor = (captureId: string) =>
  singleCaptureId(useDesktopStore.getState().transcriptSegments) === captureId;

/** What was saved last, for a change that waits while the page goes on. */
let saved = { captureId: "", segments: [] as TranscriptSegment[] };
let saving: Promise<unknown> = Promise.resolve();

/**
 * Saves the call with other names in it. The whole text is written each time,
 * so one change waits for the other, or it would take it back.
 */
function saveSegments(
  captureId: string,
  change: (segments: TranscriptSegment[]) => TranscriptSegment[],
): Promise<void> {
  const before = useCall.getState().segments;
  const latest = () => {
    if (shown(captureId)) return useCall.getState().segments;
    return saved.captureId === captureId ? saved.segments : before;
  };
  const next = saving.then(async () => {
    const segments = change(latest());
    await nativeProviderCall("update_local_capture", {
      id: captureId,
      transcript: callTurns(segments)
        .map(({ text }) => text)
        .join("\n"),
      segments: segmentsToSave(segments),
    });
    saved = { captureId, segments };
    if (!shown(captureId)) return;
    useCall.setState({ segments });
    useNotesChanged.getState().bump();
  });
  saving = next.catch(() => undefined);
  return next;
}

/** Gives a voice of the others its name. The user's own side keeps its. */
export async function nameVoice(from: string, to: string): Promise<void> {
  const { captureId, segments: onPage } = useCall.getState();
  const name = to.trim();
  if (!name || name === from || !shown(captureId)) return;
  // What it said, as the page shows it now: a name given just before this one
  // may be saved first, and the voice is not called `from` any more then.
  const said = onPage.map(
    ({ track, speaker }) => track === "others" && speaker === from,
  );
  await saveSegments(captureId, (segments) =>
    segments.map((segment, at) =>
      said[at] ? assignSpeakerLabel(segment, name) : segment,
    ),
  );
}

/** Its call is not on the page any more: neither are its voices. */
export function forgetVoices(): void {
  const listening = useCallVoices.getState().current.step === "listening";
  about = "";
  useCallVoices.setState({ current: { step: "none" } });
  if (listening) void cancelSpeakerDetection().catch(() => undefined);
}

/** Tells them apart, or offers to get what is needed for it. */
export async function voicesOfCall(captureId: string): Promise<void> {
  about = captureId;
  show(captureId, { step: "none" });
  const others = useCall
    .getState()
    .segments.filter(({ track }) => track === "others");
  // One sentence has one voice.
  if (others.length < 2) return;
  try {
    const offer = await modelOffer();
    if (!shown(captureId)) return;
    if (offer) return show(captureId, offer);
  } catch {
    // Not offered on this system.
    return;
  }
  await listen(captureId);
}

/** What to ask before the download, unless the model is here. */
async function modelOffer(): Promise<
  Extract<VoicesStep, { step: "offer" }> | undefined
> {
  const { ready, sizeBytes, partialBytes } = await lookForSpeakerModel();
  if (ready) return undefined;
  return {
    step: "offer",
    sizeBytes,
    ...(partialBytes ? { partialBytes } : {}),
  };
}

/** Gets the model after the user agreed to, and goes on. */
export async function getVoicesModel(): Promise<void> {
  const { current } = useCallVoices.getState();
  const { captureId } = useCall.getState();
  if (current.step !== "offer") return;
  show(captureId, { step: "downloading", percent: 0 });
  let here = false;
  let problem: { problem?: string } = {};
  try {
    here = await getSpeakerModel((percent) =>
      show(captureId, { step: "downloading", percent }),
    );
  } catch (error) {
    problem = { problem: inWords(error) };
  }
  if (!here) {
    const offer = (await modelOffer().catch(() => undefined)) ?? current;
    return show(captureId, { ...offer, ...problem });
  }
  if (shown(captureId)) await listen(captureId);
}

export async function stopVoices(): Promise<void> {
  if (useCallVoices.getState().current.step !== "listening") return;
  show(about, { step: "none" });
  await cancelSpeakerDetection().catch(() => undefined);
}

async function listen(captureId: string): Promise<void> {
  show(captureId, { step: "listening", percent: 0 });
  const stopped = () =>
    about !== captureId ||
    useCallVoices.getState().current.step !== "listening" ||
    !shown(captureId);
  try {
    const turns = await detectSpeakerTurns(captureId, undefined, (percent) => {
      // One that was cancelled as it began goes on: tell it again.
      if (stopped()) void cancelSpeakerDetection().catch(() => undefined);
      else show(captureId, { step: "listening", percent });
    });
    if (stopped()) return;
    const voices = new Set(turns.map(({ speaker }) => speaker)).size;
    if (voices > 1 && inEditor(captureId)) {
      // Saving is up to the user there, as for every other change.
      useDesktopStore.getState().labelSpeakers(turns);
      return show(captureId, { step: "found", voices, inEditor: true });
    }
    if (voices > 1) {
      await saveSegments(captureId, (segments) =>
        applySpeakerTurns(segments, turns, speakerLabel, {
          otherLabels: speakerLabelsEverywhere,
          everybody: othersEverywhere(),
        }),
      );
    }
    show(captureId, { step: "found", voices });
  } catch (error) {
    if (stopped()) return;
    show(captureId, { step: "failed", problem: inWords(error) });
  }
}
