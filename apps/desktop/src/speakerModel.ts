/**
 * The download of the speaker model. It goes on whichever page is open, and
 * the settings, the editor and a call show the same one.
 */
import { create } from "zustand";
import { percentOf, watchDownload, type DownloadState } from "./downloadWatch";
import { nativeProviderCall } from "./providerSettings";
import { speakerModelStatus, type SpeakerModelStatus } from "./speakersNative";

type SpeakerModel = DownloadState & {
  status: SpeakerModelStatus | undefined;
  running: boolean;
};

const NOTHING_YET: DownloadState = {
  doneBytes: 0,
  totalBytes: 0,
  pace: null,
  stalled: false,
};

export const useSpeakerModel = create<SpeakerModel>(() => ({
  ...NOTHING_YET,
  status: undefined,
  running: false,
}));

/** Whether the model is here, and what a stopped download has left of it. */
export async function lookForSpeakerModel(): Promise<SpeakerModelStatus> {
  const status = await speakerModelStatus();
  useSpeakerModel.setState({ status });
  return status;
}

/** How far the download is, in percent. */
export const speakerModelPercent = (): number => {
  const { doneBytes, totalBytes } = useSpeakerModel.getState();
  return percentOf(doneBytes, totalBytes);
};

/** What came of a download that was stopped goes too. */
let throwAway = false;
/** Names the download that runs, as in modelInstall.ts. */
let attempt = 0;
let current: Promise<boolean> | undefined;

/**
 * Downloads the model, or goes on where it was stopped. Whoever asks while it
 * runs waits for the same one. False if it was stopped.
 */
export function getSpeakerModel(
  onPercent?: (percent: number) => void,
): Promise<boolean> {
  current ??= download().finally(() => (current = undefined));
  if (!onPercent) return current;
  let told: number | undefined;
  const stop = useSpeakerModel.subscribe(() => {
    const percent = speakerModelPercent();
    if (percent === told) return;
    told = percent;
    onPercent(percent);
  });
  return current.finally(stop);
}

async function download(): Promise<boolean> {
  const before = useSpeakerModel.getState().status;
  useSpeakerModel.setState({
    ...NOTHING_YET,
    doneBytes: before?.partialBytes ?? 0,
    totalBytes: before?.sizeBytes ?? 0,
    running: true,
  });
  throwAway = false;
  attempt = Math.max(attempt + 1, Date.now());
  let ends: (() => void) | undefined;
  try {
    ends = await watchDownload(
      "speaker-model-progress",
      () => true,
      (state) => useSpeakerModel.setState(state),
    );
    const status = await nativeProviderCall<SpeakerModelStatus | null>(
      "download_speaker_model",
      { attempt },
    );
    if (!status && throwAway)
      await nativeProviderCall("discard_speaker_model_download");
    return Boolean(status);
  } finally {
    ends?.();
    await lookForSpeakerModel().catch(() => undefined);
    useSpeakerModel.setState({ running: false });
  }
}

/** Stops the download. `keep`: what has come stays, to go on from there. */
export async function stopSpeakerModel(keep: boolean): Promise<void> {
  throwAway = !keep;
  await nativeProviderCall("stop_speaker_model_download", { attempt });
}

/** Throws away what a stopped download has left. */
export async function discardSpeakerModelPart(): Promise<void> {
  await nativeProviderCall("discard_speaker_model_download");
  await lookForSpeakerModel();
}
