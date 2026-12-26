import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Mic, X } from "lucide-react";
import { useT } from "../i18n";
import {
  CAPTURE_SOURCES,
  nativeSystemAudio,
  openPcmSource,
  type CaptureSource,
  type PcmSource,
} from "../liveCaptureNative";
import {
  changeMicOrder,
  findMicrophone,
  isBluetoothMicrophone,
  isVirtualMicrophone,
  listMicrophones,
  meterPosition,
  micTestBlocked,
  microphoneName,
  microphoneProblem,
  moveMicrophone,
  openMicrophone,
  preferMicrophone,
  refreshOrder,
  useMicOrder,
  type Microphone,
} from "../microphone";
import { pcmLevel } from "../pcmStream";
import { useDesktopStore } from "../store/appStore";
import { isTauriRuntime } from "../desktopNative";
import "../styles/capture.css";

/** How long a microphone test listens before it stops by itself. */
const TEST_MS = 15_000;
/** How much of the level is left after each block of audio (about 60 ms). */
const LEVEL_DECAY = 0.8;

/** A running test. It has no stream yet while the microphone opens. */
type MicTest = { stream?: MediaStream; source?: PcmSource };

/** Which microphone records when the preferred one is not connected. */
function MicrophoneOrder({
  connected,
  nameOf,
}: {
  connected: readonly Microphone[];
  nameOf: (microphone: Microphone) => string;
}) {
  const t = useT();
  const order = useMicOrder((state) => state.order);
  const others = connected.filter(
    (microphone) => !findMicrophone(microphone, order),
  );
  const isThere = (microphone: Microphone) =>
    !microphone.deviceId || findMicrophone(microphone, connected) !== undefined;
  return (
    <details className="studio-capture-order">
      <summary>{t("studio.mic.order")}</summary>
      <p className="studio-muted">{t("studio.mic.order.effect")}</p>
      <ol>
        {order.map((microphone, index) => {
          const name = nameOf(microphone);
          return (
            <li key={microphone.deviceId}>
              <span>
                {index + 1}. {name}
              </span>
              {!isThere(microphone) && (
                <span className="studio-tag">{t("studio.mic.away")}</span>
              )}
              <button
                type="button"
                aria-label={t("studio.mic.moveUp", { name })}
                disabled={index === 0}
                onClick={() => changeMicOrder(moveMicrophone(order, index, -1))}
              >
                <ArrowUp size={16} />
              </button>
              <button
                type="button"
                aria-label={t("studio.mic.moveDown", { name })}
                disabled={index === order.length - 1}
                onClick={() => changeMicOrder(moveMicrophone(order, index, 1))}
              >
                <ArrowDown size={16} />
              </button>
              <button
                type="button"
                aria-label={t("studio.mic.forget", { name })}
                disabled={!microphone.deviceId}
                onClick={() =>
                  changeMicOrder(order.filter((other) => other !== microphone))
                }
              >
                <X size={16} />
              </button>
            </li>
          );
        })}
      </ol>
      {others.length > 0 && (
        <label>
          {t("studio.mic.add")}
          <select
            value=""
            onChange={(event) => {
              const added = others.find(
                ({ deviceId }) => deviceId === event.target.value,
              );
              if (added) changeMicOrder([...order, added]);
            }}
          >
            <option value="">{t("studio.mic.add.choose")}</option>
            {others.map((microphone) => (
              <option value={microphone.deviceId} key={microphone.deviceId}>
                {nameOf(microphone)}
              </option>
            ))}
          </select>
        </label>
      )}
    </details>
  );
}

/**
 * Settings card for the microphone: which one records, and a level meter to
 * check that it hears you before a dictation depends on it.
 */
export function MicrophoneSettings() {
  const t = useT();
  const order = useMicOrder((state) => state.order);
  const preferred = order[0] ?? { deviceId: "", label: "" };
  const micDeviceId = preferred.deviceId;
  const setMicDeviceId = useDesktopStore((state) => state.setMicDeviceId);
  // The rest of the app knows the preferred one by its identifier.
  useEffect(() => {
    if (useDesktopStore.getState().micDeviceId !== micDeviceId)
      setMicDeviceId(micDeviceId);
  }, [micDeviceId, setMicDeviceId]);
  const recordingState = useDesktopStore((state) => state.recordingState);
  const captureSource = useDesktopStore((state) => state.captureSource);
  const setCaptureSource = useDesktopStore((state) => state.setCaptureSource);
  // Offered where the app can record what is playing on this computer.
  const [systemAudio, setSystemAudio] = useState(false);
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let current = true;
    void nativeSystemAudio.available().then((available) => {
      if (current) setSystemAudio(available);
    });
    return () => {
      current = false;
    };
  }, []);
  const [microphones, setMicrophones] = useState<Microphone[]>([]);
  const [testing, setTesting] = useState(false);
  const [opening, setOpening] = useState(false);
  const [level, setLevel] = useState(0);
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

  const stopTest = useCallback(async () => {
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
  useEffect(() => () => void stopTest(), [stopTest]);
  const busy = micTestBlocked(recordingState, isTauriRuntime());
  useEffect(() => {
    if (busy) void stopTest();
  }, [busy, stopTest]);

  const startTest = async () => {
    // One test at a time, also while the microphone is still opening.
    if (test.current) return;
    const current: MicTest = {};
    test.current = current;
    setOpening(true);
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
      const source = await openPcmSource(stream, (block) => {
        if (test.current !== current) return;
        // Rises at once and falls back gently, like a hardware meter, so
        // short sounds stay visible.
        held.current = Math.max(pcmLevel(block), held.current * LEVEL_DECAY);
        setLevel(held.current);
      });
      if (test.current !== current) {
        await source.close().catch(() => undefined);
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      current.source = source;
      timer.current = setTimeout(() => void stopTest(), TEST_MS);
    } catch (error) {
      // Stopped meanwhile: stopTest already let the microphone go.
      if (test.current !== current) return;
      await stopTest();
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

  const known = microphones.some(
    (microphone) => microphone.deviceId === micDeviceId,
  );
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
  const real = microphones.filter(({ label }) => !isVirtualMicrophone(label));
  const virtual = microphones.filter(({ label }) => isVirtualMicrophone(label));
  const unnamed = microphones.some((microphone) => !microphone.label);
  const percent = Math.round(meterPosition(level) * 100);

  return (
    <section className="studio-card">
      <div className="studio-card-heading">
        <div className="studio-icon">
          <Mic size={25} />
        </div>
        <div>
          <h3>{t("studio.mic.title")}</h3>
          <p>{t("studio.mic.meta")}</p>
        </div>
      </div>
      {(systemAudio || captureSource === "system") && (
        <label>
          {t("studio.source.label")}
          <select
            value={captureSource}
            disabled={busy}
            onChange={(event) =>
              setCaptureSource(event.target.value as CaptureSource)
            }
          >
            {CAPTURE_SOURCES.map((source) => (
              <option value={source} key={source}>
                {t(`studio.source.${source}`)}
              </option>
            ))}
          </select>
        </label>
      )}
      {captureSource === "system" && (
        <p className="studio-muted">{t("studio.source.systemHint")}</p>
      )}
      <label>
        {t("studio.mic.choose")}
        <select
          value={micDeviceId}
          onChange={(event) => {
            void stopTest();
            setMessage("");
            const deviceId = event.target.value;
            changeMicOrder(
              preferMicrophone(order, {
                deviceId,
                label:
                  microphones.find((one) => one.deviceId === deviceId)?.label ??
                  "",
              }),
            );
          }}
        >
          <option value="">{t("studio.mic.systemDefault")}</option>
          {real.map((microphone) => (
            <option value={microphone.deviceId} key={microphone.deviceId}>
              {nameOf(microphone)}
            </option>
          ))}
          {virtual.length > 0 && (
            <optgroup label={t("studio.mic.virtual")}>
              {virtual.map((microphone) => (
                <option value={microphone.deviceId} key={microphone.deviceId}>
                  {nameOf(microphone)}
                </option>
              ))}
            </optgroup>
          )}
          {micDeviceId && !known && (
            <option value={micDeviceId}>{t("studio.mic.notConnected")}</option>
          )}
        </select>
      </label>
      {micDeviceId && !known && (
        <p className="studio-muted">{t("studio.mic.notConnectedHint")}</p>
      )}
      {isBluetoothMicrophone(preferred.label) && (
        <p className="studio-muted">{t("studio.mic.bluetoothHint")}</p>
      )}
      <MicrophoneOrder connected={microphones} nameOf={nameOf} />
      {unnamed && !testing && (
        <p className="studio-muted">{t("studio.mic.namesHint")}</p>
      )}
      <div className="studio-mic-test">
        <button
          className="studio-button secondary"
          disabled={busy || opening}
          onClick={() => void (testing ? stopTest() : startTest())}
        >
          <Mic size={15} />
          {testing ? t("studio.mic.stopTest") : t("studio.mic.test")}
        </button>
        <div
          className={`studio-mic-meter ${testing ? "live" : ""}`}
          role="meter"
          aria-label={t("studio.mic.level")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <i style={{ width: `${percent}%` }} />
        </div>
      </div>
      {testing && <p className="studio-muted">{t("studio.mic.testHint")}</p>}
      {message && <p className="studio-inline-status">{message}</p>}
    </section>
  );
}
