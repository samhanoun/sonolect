import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Mic, X } from "lucide-react";
import { useT } from "../i18n";
import {
  CAPTURE_SOURCES,
  nativeSystemAudio,
  type CaptureSource,
} from "../liveCaptureNative";
import {
  changeMicOrder,
  findMicrophone,
  isBluetoothMicrophone,
  isVirtualMicrophone,
  moveMicrophone,
  preferMicrophone,
  useMicOrder,
  type Microphone,
} from "../microphone";
import { useDesktopStore } from "../store/appStore";
import { isTauriRuntime } from "../desktopNative";
import { useMicrophoneTest } from "./useMicrophoneTest";
import "../styles/capture.css";

/** How long a microphone test listens before it stops by itself. */
const TEST_MS = 15_000;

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

/** The menu with the microphones, and what to know about the chosen one. */
export function MicrophoneChoice({
  microphones,
  nameOf,
  onChange,
}: {
  microphones: readonly Microphone[];
  nameOf: (microphone: Microphone) => string;
  /** Another one is being chosen. */
  onChange: () => void;
}) {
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
  const known = microphones.some(
    (microphone) => microphone.deviceId === micDeviceId,
  );
  const real = microphones.filter(({ label }) => !isVirtualMicrophone(label));
  const virtual = microphones.filter(({ label }) => isVirtualMicrophone(label));
  return (
    <>
      <label>
        {t("studio.mic.choose")}
        <select
          value={micDeviceId}
          onChange={(event) => {
            onChange();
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
    </>
  );
}

/**
 * Settings card for the microphone: which one records, and a level meter to
 * check that it hears you before a dictation depends on it.
 */
export function MicrophoneSettings() {
  const t = useT();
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
  const {
    microphones,
    nameOf,
    testing,
    opening,
    percent,
    message,
    clearMessage,
    busy,
    start: startTest,
    stop: stopTest,
  } = useMicrophoneTest(TEST_MS);
  const unnamed = microphones.some((microphone) => !microphone.label);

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
      <MicrophoneChoice
        microphones={microphones}
        nameOf={nameOf}
        onChange={() => {
          void stopTest();
          clearMessage();
        }}
      />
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
