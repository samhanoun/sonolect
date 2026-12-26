/**
 * Choosing which microphone records: listing the inputs the system offers,
 * remembering which ones the user prefers, and opening the first of them that
 * is there.
 */

import { create } from "zustand";
import type { CaptureQuality } from "./captureStorage";
import type { RecordingState } from "./store/appStore";

/** The microphone chosen before there was an order. Read once. */
export const MIC_DEVICE_KEY = "sonolect.micDeviceId";
/** The microphones the user prefers, best first. */
export const MIC_ORDER_KEY = "sonolect.micOrder";

export type Microphone = {
  /** Empty for the one the system records with. */
  deviceId: string;
  /** The name the system gives it; empty until microphone access is allowed. */
  label: string;
};

export const SYSTEM_MICROPHONE: Microphone = { deviceId: "", label: "" };
/** More than anybody plugs in: the oldest ones leave the list. */
const LONGEST_ORDER = 20;

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): StorageLike | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** Each microphone once, and the one of the system always among them. */
function tidyOrder(microphones: readonly Microphone[]): Microphone[] {
  const order: Microphone[] = [];
  for (const { deviceId, label } of microphones)
    if (!order.some((other) => other.deviceId === deviceId))
      order.push({ deviceId, label });
  if (!order.some(({ deviceId }) => !deviceId)) order.push(SYSTEM_MICROPHONE);
  if (order.length <= LONGEST_ORDER) return order;
  const kept = order.slice(0, LONGEST_ORDER);
  return kept.some(({ deviceId }) => !deviceId)
    ? kept
    : [...kept.slice(0, -1), SYSTEM_MICROPHONE];
}

export function loadMicOrder(
  storage: StorageLike | undefined = browserStorage(),
): Microphone[] {
  try {
    const saved = storage?.getItem(MIC_ORDER_KEY);
    if (!saved) {
      const only = storage?.getItem(MIC_DEVICE_KEY);
      return tidyOrder(only ? [{ deviceId: only, label: "" }] : []);
    }
    const parsed: unknown = JSON.parse(saved);
    return tidyOrder(
      (Array.isArray(parsed) ? parsed : []).flatMap(
        (item: Partial<Microphone> | null) =>
          typeof item?.deviceId === "string"
            ? [
                {
                  deviceId: item.deviceId,
                  label: typeof item.label === "string" ? item.label : "",
                },
              ]
            : [],
      ),
    );
  } catch {
    return [SYSTEM_MICROPHONE];
  }
}

/** Saves the order, and returns it as it is from now on. */
export function saveMicOrder(
  microphones: readonly Microphone[],
  storage: StorageLike | undefined = browserStorage(),
): Microphone[] {
  const order = tidyOrder(microphones);
  try {
    storage?.setItem(MIC_ORDER_KEY, JSON.stringify(order));
    storage?.removeItem(MIC_DEVICE_KEY);
  } catch {
    // The order then lasts for this session only.
  }
  return order;
}

/** The order with this microphone first: the user has just picked it. */
export function preferMicrophone(
  order: readonly Microphone[],
  microphone: Microphone,
): Microphone[] {
  const known = order.find(({ deviceId }) => deviceId === microphone.deviceId);
  return tidyOrder([
    { ...microphone, label: microphone.label || known?.label || "" },
    ...order,
  ]);
}

/** The order after the microphone at `index` went up (-1) or down (1). */
export function moveMicrophone(
  order: readonly Microphone[],
  index: number,
  by: -1 | 1,
): Microphone[] {
  const moved = [...order];
  const [microphone] = moved.splice(index, 1);
  if (microphone) moved.splice(Math.max(0, index + by), 0, microphone);
  return moved;
}

/**
 * The same microphone, where the system has it now. The identifiers change
 * when the web view's data is reset, or for some devices with the port: the
 * name tells it then.
 */
export function findMicrophone(
  wanted: Microphone,
  connected: readonly Microphone[],
): Microphone | undefined {
  return (
    connected.find(({ deviceId }) => deviceId === wanted.deviceId) ??
    (wanted.label
      ? connected.find(({ label }) => label === wanted.label)
      : undefined)
  );
}

/** The order with the names and identifiers that `connected` has now. */
export function refreshOrder(
  order: readonly Microphone[],
  connected: readonly Microphone[],
): Microphone[] {
  return tidyOrder(
    order.map((microphone) => {
      if (!microphone.deviceId) return microphone;
      const now = findMicrophone(microphone, connected);
      return now?.label ? now : microphone;
    }),
  );
}

/** The order as it is now, for the settings and for the next dictation. */
export const useMicOrder = create<{ order: Microphone[] }>(() => ({
  order: loadMicOrder(),
}));

export function changeMicOrder(order: readonly Microphone[]): void {
  useMicOrder.setState({ order: saveMicOrder(order) });
}

/** The microphone the user prefers; empty for the one of the system. */
export function loadMicDeviceId(): string {
  return useMicOrder.getState().order[0]?.deviceId ?? "";
}

/** The user picked one microphone: it comes first from now on. */
export function saveMicDeviceId(deviceId: string): void {
  changeMicOrder(
    preferMicrophone(useMicOrder.getState().order, { deviceId, label: "" }),
  );
}

/** What records the sound of the computer or of a program, not a voice. */
export function isVirtualMicrophone(label: string): boolean {
  return /stereo mix|mixage st[eé]r[eé]o|vb-audio|cable output|voicemeeter|virtual|what u hear|loopback/i.test(
    label,
  );
}

/**
 * Music in a Bluetooth headset sounds like a phone call for as long as its
 * microphone is open.
 */
export function isBluetoothMicrophone(label: string): boolean {
  return /hands-?\s?free|mains[- ]libres|bluetooth|airpods/i.test(label);
}

/**
 * The microphones the system offers. Chromium-based webviews also list
 * "default" and "communications" aliases of real devices; those are left
 * out, since the app has its own "System default" entry.
 */
export async function listMicrophones(
  devices: Pick<MediaDevices, "enumerateDevices"> | undefined = globalThis
    .navigator?.mediaDevices,
): Promise<Microphone[]> {
  if (!devices?.enumerateDevices) return [];
  const all = await devices.enumerateDevices();
  const seen = new Set<string>();
  const microphones: Microphone[] = [];
  for (const device of all) {
    if (device.kind !== "audioinput") continue;
    const id = device.deviceId;
    if (!id || id === "default" || id === "communications" || seen.has(id))
      continue;
    seen.add(id);
    microphones.push({ deviceId: id, label: device.label.trim() });
  }
  return microphones;
}

/**
 * What to ask the browser for: the chosen microphone, or any. A
 * high-quality recording also asks for 48 kHz and two channels where the
 * microphone has them. Echo cancellation, noise suppression and automatic
 * gain stay as the browser sets them (on). For a quiet voice the noise is
 * left in: whispered words are taken for it.
 */
export function microphoneConstraints(
  deviceId: string,
  quality: CaptureQuality = "speech",
  quiet = false,
): MediaStreamConstraints {
  const audio: MediaTrackConstraints = {
    ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
    ...(quality === "high"
      ? { channelCount: { ideal: 2 }, sampleRate: { ideal: 48000 } }
      : {}),
    ...(quiet ? { autoGainControl: true, noiseSuppression: false } : {}),
  };
  return { audio: Object.keys(audio).length ? audio : true };
}

const errorName = (error: unknown) =>
  (error as { name?: unknown } | null | undefined)?.name;

function deviceIsGone(error: unknown): boolean {
  const name = errorName(error);
  return name === "OverconstrainedError" || name === "NotFoundError";
}

export type MicrophoneProblem =
  "micBlocked" | "micMissing" | "micBusy" | undefined;

/** Why a microphone did not open, when the browser's error says so. */
export function microphoneProblem(error: unknown): MicrophoneProblem {
  switch (errorName(error)) {
    case "NotAllowedError":
    case "SecurityError":
      return "micBlocked";
    case "NotFoundError":
    case "OverconstrainedError":
      return "micMissing";
    // Another program has it to itself, or its driver failed.
    case "NotReadableError":
    case "AbortError":
      return "micBusy";
    default:
      return undefined;
  }
}

export type OpenedMicrophone = {
  stream: MediaStream;
  /** Not the one the user prefers: that one is not there. */
  fellBack: boolean;
  /** The microphone that records, as the system names it. */
  label: string;
};

/**
 * Opens the first microphone of the order that is there, so that a recording
 * starts even when the usual one is unplugged. A single `deviceId` is that
 * microphone, or else the one of the system. Any other failure (permission
 * refused, no microphone at all) is thrown.
 */
export async function openMicrophone(
  wanted: string | readonly Microphone[],
  devices: Pick<MediaDevices, "getUserMedia"> &
    Partial<Pick<MediaDevices, "enumerateDevices">> = navigator.mediaDevices,
  quality: CaptureQuality = "speech",
  quiet = false,
): Promise<OpenedMicrophone> {
  const order = tidyOrder(
    typeof wanted === "string" ? [{ deviceId: wanted, label: "" }] : wanted,
  );
  const open = async (deviceId: string, fellBack: boolean) => {
    const stream = await devices.getUserMedia(
      microphoneConstraints(deviceId, quality, quiet),
    );
    const label = stream.getAudioTracks?.()[0]?.label ?? "";
    return { stream, fellBack, label };
  };
  const [first, ...others] = order;
  try {
    // Not looked up first: that would make every dictation wait.
    return await open(first?.deviceId ?? "", false);
  } catch (error) {
    if (!first?.deviceId || !deviceIsGone(error)) throw error;
  }
  const connected = devices.enumerateDevices
    ? await listMicrophones({
        enumerateDevices: () => devices.enumerateDevices!(),
      }).catch(() => [])
    : [];
  const renamed = findMicrophone(first, connected);
  if (renamed && renamed.deviceId !== first.deviceId)
    try {
      return await open(renamed.deviceId, false);
    } catch (error) {
      if (!deviceIsGone(error)) throw error;
    }
  for (const other of others) {
    const there = other.deviceId ? findMicrophone(other, connected) : other;
    if (!there) continue;
    try {
      return await open(there.deviceId, true);
    } catch (error) {
      if (!there.deviceId || !deviceIsGone(error)) throw error;
    }
  }
  return await open("", true);
}

/** The name shown for a microphone, numbered when the system gives none. */
export function microphoneName(
  microphone: Microphone,
  index: number,
  fallback: (position: number) => string,
): string {
  return microphone.label || fallback(index + 1);
}

/**
 * Where a loudness (0 to 1, as `pcmLevel` gives it) sits on a meter that runs
 * from -60 dB to 0 dB, as a fraction from 0 to 1. Quiet speech is around
 * 0.5; a meter of raw loudness would barely move.
 */
export function meterPosition(level: number): number {
  if (!(level > 0)) return 0;
  const decibels = 20 * Math.log10(Math.min(1, level));
  return Math.max(0, Math.min(1, (decibels + 60) / 60));
}

/**
 * Whether a dictation keeps the microphone test from starting. One that is
 * under way always does. In the app, one that failed also does until its
 * message is dismissed. The browser preview refuses before the microphone
 * opens, so its refusal leaves the test free.
 */
export function micTestBlocked(
  recordingState: RecordingState,
  native: boolean,
): boolean {
  if (recordingState === "idle" || recordingState === "completed") return false;
  return recordingState !== "error" || native;
}
