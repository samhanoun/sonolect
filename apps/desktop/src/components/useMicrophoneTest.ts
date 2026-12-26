import { useCallback, useEffect, useRef, useState } from "react";
import { isTauriRuntime } from "../desktopNative";
import { createHearing } from "../firstRun";
import { useT } from "../i18n";
import { openPcmSource, type PcmSource } from "../liveCaptureNative";
import {
  changeMicOrder,
  listMicrophones,
  meterPosition,
  micTestBlocked,
  microphoneName,
  microphoneProblem,
  openMicrophone,
  refreshOrder,
  useMicOrder,
  type Microphone,
} from "../microphone";
import { pcmLevel } from "../pcmStream";
import { useDesktopStore } from "../store/appStore";

/** How much of the level is left after each block of audio (about 60 ms). */
const LEVEL_DECAY = 0.8;

/** A running test. It has no stream yet while the microphone opens. */
type MicTest = { stream?: MediaStream; source?: PcmSource };

/**
 * The microphones that are connected, and a test of the one in use that
 * records nothing. It stops by itself after `lastsMs`.
 */
export function useMicrophoneTest(lastsMs: number) {
  const t = useT();
  const recordingState = useDesktopStore((state) => state.recordingState);
  const [microphones, setMicrophones] = useState<Microphone[]>([]);
  const [testing, setTesting] = useState(false);
  const [opening, setOpening] = useState(false);
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);
  const [message, setMessage] = useState("");
  const test = useRef<MicTest | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const held = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const connected = await listMicrophones();
      setMicrophones(connected);
      const { order } = useMicOrder.getState();
      const now = refreshOrder(order, connected);
      if (JSON.stringify(now) !== JSON.stringify(order)) changeMicOrder(now);
    } catch {
      setMicrophones([]);
    }
  }, []);

  const stop = useCallback(async () => {
    clearTimeout(timer.current);
    const current = test.current;
    test.current = undefined;
    setTesting(false);
    setOpening(false);
    held.current = 0;
    setLevel(0);
    if (!current) return;
    await current.source?.close().catch(() => undefined);
    current.stream?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    void refresh();
    const devices = navigator.mediaDevices;
    if (!devices?.addEventListener) return;
    const changed = () => void refresh();
    devices.addEventListener("devicechange", changed);
    return () => devices.removeEventListener("devicechange", changed);
  }, [refresh]);

  // A test never outlives the page, and never competes with a dictation.
  useEffect(() => () => void stop(), [stop]);
  const busy = micTestBlocked(recordingState, isTauriRuntime());
  useEffect(() => {
    if (busy) void stop();
  }, [busy, stop]);

  const start = async () => {
    // One test at a time, also while the microphone is still opening.
    if (test.current) return;
    const current: MicTest = {};
    test.current = current;
    setOpening(true);
    setHeard(false);
    setMessage("");
    try {
      const { stream, fellBack } = await openMicrophone(
        useMicOrder.getState().order,
      );
      if (test.current !== current) {
        // Stopped while it opened: the page closed or a dictation started.
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      current.stream = stream;
      setOpening(false);
      setTesting(true);
      if (fellBack) setMessage(t("studio.mic.fellBack"));
      // Names are only given once access is allowed: list again.
      void refresh();
      const hears = createHearing();
      const source = await openPcmSource(stream, (block) => {
        if (test.current !== current) return;
        // Rises at once and falls back gently, like a hardware meter, so
        // short sounds stay visible.
        held.current = Math.max(pcmLevel(block), held.current * LEVEL_DECAY);
        setLevel(held.current);
        if (hears(meterPosition(held.current))) setHeard(true);
      });
      if (test.current !== current) {
        await source.close().catch(() => undefined);
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      current.source = source;
      timer.current = setTimeout(() => void stop(), lastsMs);
    } catch (error) {
      // Stopped meanwhile: `stop` already let the microphone go.
      if (test.current !== current) return;
      await stop();
      const problem = microphoneProblem(error);
      setMessage(
        t(
          problem === "micBusy" || problem === "micMissing"
            ? `notice.${problem}`
            : "error.micPermissionDenied",
        ),
      );
    }
  };

  const nameOf = (microphone: Microphone) =>
    microphone.deviceId
      ? microphone.label ||
        microphoneName(
          microphone,
          Math.max(
            0,
            microphones.findIndex(
              ({ deviceId }) => deviceId === microphone.deviceId,
            ),
          ),
          (position) => t("studio.mic.numbered", { position }),
        )
      : t("studio.mic.systemDefault");

  return {
    microphones,
    nameOf,
    testing,
    opening,
    /** Where the level sits on the meter, in percent. */
    percent: Math.round(meterPosition(level) * 100),
    /** Whether the test has heard a voice. */
    heard,
    message,
    clearMessage: () => setMessage(""),
    /** A dictation needs the microphone. */
    busy,
    start,
    stop,
  };
}
