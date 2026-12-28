/**
 * Updates of Sonolect. GitHub is asked for the newest version only when the
 * user says so: once now, or once a day. What is found is fetched at once and
 * installed when Sonolect ends, never in the middle of something.
 */
import { create } from "zustand";
import { version } from "../package.json";
import { callIsBusy, useCall } from "./callStore";
import { useCallVoices } from "./callVoices";
import { isTauriRuntime, isWindowsPlatform } from "./desktopNative";
import { dictationIsBusy } from "./dictationBusy";
import { useFileQueue } from "./fileQueue";
import { useNotesFolder } from "./notesFolder";
import { loadSettings, saveSettings } from "./persistence";
import { nativeProviderCall } from "./providerSettings";
import { useReaderStore } from "./reader/readerStore";
import { useRetries } from "./retries";
import { askForSetting } from "./settingsPage";
import { useSpeakerDetection } from "./speakerDetection";
import { useDesktopStore } from "./store/appStore";
import { useTextSave } from "./studioSave";
import { useSummaryDesk } from "./summaryDesk";
import { useTranscriptTranslation } from "./transcriptTranslation";

export const THIS_VERSION: string = version;
/** Only the installer for Windows can take the place of a version so far. */
export const updatesHere = (): boolean =>
  isTauriRuntime() && isWindowsPlatform();
export const UPDATES_KEY = "sonolect.updates";
const DAY_MS = 24 * 60 * 60 * 1000;
/** The start of Sonolect, and of the computer, comes first. */
const FIRST_LOOK_MS = 60_000;
const NEXT_LOOK_MS = 60 * 60 * 1000;
/** Who recorded this often knows whether Sonolect is of use to them. */
const RECORDINGS_BEFORE_ASKING = 5;

export type NewVersion = { version: string; notes: string };
type Choice = {
  /** Undefined until the user has answered. */
  daily: boolean | undefined;
  /** When GitHub answered last. */
  answeredAt: number | undefined;
  /** The new version that was fetched, also after Sonolect was closed. */
  found: string | undefined;
};
export type Updates = Choice & {
  step: "idle" | "looking" | "fetching" | "newest" | "unknown" | "restarting";
  percent: number;
  /** Fetched, and installed when Sonolect ends. */
  ready: NewVersion | undefined;
  /** The version whose notice was put away with "Later". */
  later: string | undefined;
  /** The version that the last restart did not bring. */
  failed: string | undefined;
  problem: string;
};

/** What the native side answers. */
type Answer =
  | { state: "newest" }
  | { state: "unknown" }
  | ({ state: "ready" } & NewVersion);

export function parseUpdates(raw: string | null): Choice {
  let saved: Partial<Record<keyof Choice, unknown>> = {};
  try {
    saved = (JSON.parse(raw ?? "null") ?? {}) as typeof saved;
  } catch {
    // As if nothing had been chosen.
  }
  const { daily, answeredAt, found } = saved;
  return {
    daily: typeof daily === "boolean" ? daily : undefined,
    answeredAt:
      typeof answeredAt === "number" && Number.isFinite(answeredAt)
        ? answeredAt
        : undefined,
    found: typeof found === "string" ? found : undefined,
  };
}

/** Also when the clock was set back since. */
export const isDue = (
  { daily, answeredAt }: Pick<Choice, "daily" | "answeredAt">,
  now: number,
): boolean =>
  daily === true &&
  (answeredAt === undefined || now - answeredAt >= DAY_MS || answeredAt > now);

/**
 * A fetched version is kept in memory only. When the computer was switched off
 * before it was installed, it is looked for at the next start, not a day later.
 */
export const wasNotInstalled = (
  { daily, found }: Pick<Choice, "daily" | "found">,
  thisVersion: string,
): boolean => daily === true && found !== undefined && found !== thisVersion;

/** Whether to ask the user, once, if Sonolect may look every day. */
export const asksAboutUpdates = (
  { daily }: Pick<Choice, "daily">,
  recordings: number,
): boolean => daily === undefined && recordings >= RECORDINGS_BEFORE_ASKING;

export const useUpdates = create<Updates>(() => ({
  ...parseUpdates(loadSettings(UPDATES_KEY)),
  step: "idle",
  percent: 0,
  ready: undefined,
  later: undefined,
  failed: undefined,
  problem: "",
}));

function keep(change: Partial<Choice>): void {
  useUpdates.setState(change);
  const { daily, answeredAt, found } = useUpdates.getState();
  saveSettings(UPDATES_KEY, JSON.stringify({ daily, answeredAt, found }));
}

const isLooking = ({ step }: Updates) =>
  step === "looking" || step === "fetching" || step === "restarting";

/** What a search finds out changes nothing about a restart that has begun. */
const unlessRestarting = (change: Partial<Updates>) =>
  useUpdates.setState(({ step }) => (step === "restarting" ? {} : change));

/** Looks now, and fetches what is newer. One search at a time. */
export async function lookForUpdate(): Promise<void> {
  if (isLooking(useUpdates.getState())) return;
  useUpdates.setState({ step: "looking", percent: 0, problem: "" });
  let unlisten: (() => void) | undefined;
  try {
    const { listen } = await import("@tauri-apps/api/event");
    unlisten = await listen<number>("app-update-progress", ({ payload }) =>
      unlessRestarting({ step: "fetching", percent: payload }),
    );
    const answer = await nativeProviderCall<Answer>("update_look");
    keep({
      answeredAt: Date.now(),
      found: answer.state === "ready" ? answer.version : undefined,
    });
    if (answer.state === "ready") {
      const { version, notes } = answer;
      unlessRestarting({ step: "idle", ready: { version, notes } });
    } else if (answer.state === "newest")
      // What did not come is not offered any more.
      unlessRestarting({ step: "newest", failed: undefined });
    else unlessRestarting({ step: answer.state });
  } catch (error) {
    unlessRestarting({
      step: "idle",
      problem: error instanceof Error ? error.message : String(error),
    });
  } finally {
    unlisten?.();
  }
}

export function lookEveryDay(daily: boolean): void {
  keep({ daily });
  if (daily && !useUpdates.getState().ready) void lookForUpdate();
}

/** All that a restart would cut off. Not a download: that goes on after it. */
const work = () => [
  dictationIsBusy(useDesktopStore.getState()),
  callIsBusy(),
  useFileQueue
    .getState()
    .files.some(({ state }) => state === "waiting" || state === "working"),
  useRetries.getState().running !== undefined,
  useCallVoices.getState().current.step === "listening",
  useSpeakerDetection.getState().current.step === "detecting",
  Object.values(useSummaryDesk.getState().held).some(
    ({ progress }) => progress !== undefined,
  ),
  useTranscriptTranslation.getState().progress !== undefined,
  useTextSave.getState().isSaving,
  useReaderStore.getState().exporting !== null,
  useReaderStore.getState().importing !== null,
  ["adding", "undoing"].includes(useNotesFolder.getState().step),
];

/** Whether a restart would interrupt nothing at this moment. */
export const mayRestartNow = (): boolean => !work().includes(true);

/** Tells when the answer of `mayRestartNow` changes. */
export function whenRestartChanges(tell: () => void): () => void {
  let before = mayRestartNow();
  const look = () => {
    const now = mayRestartNow();
    if (now === before) return;
    before = now;
    tell();
  };
  const stops = [
    useDesktopStore,
    useCall,
    useFileQueue,
    useRetries,
    useCallVoices,
    useSpeakerDetection,
    useSummaryDesk,
    useTranscriptTranslation,
    useTextSave,
    useReaderStore,
    useNotesFolder,
  ].map((store) => store.subscribe(look));
  return () => stops.forEach((stop) => stop());
}

/** Ends Sonolect, which comes back as the new version. */
export async function restartForUpdate(): Promise<void> {
  const { ready, step } = useUpdates.getState();
  if (!ready || step === "restarting" || !mayRestartNow()) return;
  useUpdates.setState({ step: "restarting", problem: "" });
  try {
    await nativeProviderCall<null>("update_restart");
  } catch (error) {
    useUpdates.setState({
      step: "idle",
      problem: error instanceof Error ? error.message : String(error),
    });
    // The card says why.
    openUpdates();
  }
}

/** Puts the notice away. The version is still installed when Sonolect ends. */
export const updateLater = (): void =>
  useUpdates.setState(({ ready, failed }) => ({
    later: ready?.version ?? failed,
  }));

export function openUpdates(): void {
  askForSetting("updates");
  useDesktopStore.getState().setActiveView("settings");
}

/** Looks once a day, if the user wants that. Returns what stops it. */
export function startUpdates(): () => void {
  if (!updatesHere()) return () => undefined;
  // The user clicked, Sonolect was gone for a moment, and nothing is new.
  void nativeProviderCall<string | null>("update_failed")
    .then((failed) => failed && useUpdates.setState({ failed }))
    .catch(() => undefined);
  const look = () => {
    const now = useUpdates.getState();
    if (
      isDue(now, Date.now()) ||
      // Also an hour later, when there was no internet at the start.
      (!now.ready && wasNotInstalled(now, THIS_VERSION))
    )
      void lookForUpdate();
  };
  const first = setTimeout(look, FIRST_LOOK_MS);
  const next = setInterval(look, NEXT_LOOK_MS);
  return () => {
    clearTimeout(first);
    clearInterval(next);
  };
}
