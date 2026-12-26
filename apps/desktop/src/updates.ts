/**
 * Updates of Sonolect. GitHub is asked for the newest version only when the
 * user says so: once now, or once a day. What is found is fetched at once and
 * installed when Sonolect ends, never in the middle of something.
 */
import { create } from "zustand";
import { version } from "../package.json";
import { callIsBusy } from "./callStore";
import { isTauriRuntime, isWindowsPlatform } from "./desktopNative";
import { dictationIsBusy } from "./dictationBusy";
import { useFileQueue, type QueuedFile } from "./fileQueue";
import { loadSettings, saveSettings } from "./persistence";
import { nativeProviderCall } from "./providerSettings";
import { useReaderStore } from "./reader/readerStore";
import { askForSetting } from "./settingsPage";
import { useDesktopStore } from "./store/appStore";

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
};
export type Updates = Choice & {
  step: "idle" | "looking" | "fetching" | "newest" | "unknown";
  percent: number;
  /** Fetched, and installed when Sonolect ends. */
  ready: NewVersion | undefined;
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
  const { daily, answeredAt } = saved;
  return {
    daily: typeof daily === "boolean" ? daily : undefined,
    answeredAt:
      typeof answeredAt === "number" && Number.isFinite(answeredAt)
        ? answeredAt
        : undefined,
  };
}

/** Also when the clock was set back since. */
export const isDue = ({ daily, answeredAt }: Choice, now: number): boolean =>
  daily === true &&
  (answeredAt === undefined || now - answeredAt >= DAY_MS || answeredAt > now);

/** Whether to ask the user, once, if Sonolect may look every day. */
export const asksAboutUpdates = (
  { daily }: Pick<Choice, "daily">,
  recordings: number,
): boolean => daily === undefined && recordings >= RECORDINGS_BEFORE_ASKING;

/** A restart would throw away what is being recorded or written. */
export const canRestart = (
  dictating: boolean,
  files: readonly Pick<QueuedFile, "state">[],
  savingAudio: boolean,
): boolean =>
  !dictating &&
  !savingAudio &&
  !files.some(({ state }) => state === "waiting" || state === "working");

export const useUpdates = create<Updates>(() => ({
  ...parseUpdates(loadSettings(UPDATES_KEY)),
  step: "idle",
  percent: 0,
  ready: undefined,
  problem: "",
}));

function keep(change: Partial<Choice>): void {
  useUpdates.setState(change);
  const { daily, answeredAt } = useUpdates.getState();
  saveSettings(UPDATES_KEY, JSON.stringify({ daily, answeredAt }));
}

const isLooking = ({ step }: Updates) =>
  step === "looking" || step === "fetching";

/** Looks now, and fetches what is newer. One search at a time. */
export async function lookForUpdate(): Promise<void> {
  if (isLooking(useUpdates.getState())) return;
  useUpdates.setState({ step: "looking", percent: 0, problem: "" });
  let unlisten: (() => void) | undefined;
  try {
    const { listen } = await import("@tauri-apps/api/event");
    unlisten = await listen<number>("app-update-progress", ({ payload }) =>
      useUpdates.setState({ step: "fetching", percent: payload }),
    );
    const answer = await nativeProviderCall<Answer>("update_look");
    keep({ answeredAt: Date.now() });
    if (answer.state === "ready") {
      const { version, notes } = answer;
      useUpdates.setState({ step: "idle", ready: { version, notes } });
    } else useUpdates.setState({ step: answer.state });
  } catch (error) {
    useUpdates.setState({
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

/** Whether a restart would interrupt nothing at this moment. */
export const mayRestartNow = (): boolean =>
  canRestart(
    dictationIsBusy(useDesktopStore.getState()) || callIsBusy(),
    useFileQueue.getState().files,
    useReaderStore.getState().exporting !== null,
  );

/** Ends Sonolect, which comes back as the new version. */
export async function restartForUpdate(): Promise<void> {
  if (!mayRestartNow()) return;
  try {
    await nativeProviderCall<null>("update_restart");
  } catch (error) {
    useUpdates.setState({
      problem: error instanceof Error ? error.message : String(error),
    });
  }
}

export function openUpdates(): void {
  askForSetting("updates");
  useDesktopStore.getState().setActiveView("settings");
}

/** Looks once a day, if the user wants that. Returns what stops it. */
export function startUpdates(): () => void {
  if (!updatesHere()) return () => undefined;
  const look = () => {
    if (isDue(useUpdates.getState(), Date.now())) void lookForUpdate();
  };
  const first = setTimeout(look, FIRST_LOOK_MS);
  const next = setInterval(look, NEXT_LOOK_MS);
  return () => {
    clearTimeout(first);
    clearInterval(next);
  };
}
