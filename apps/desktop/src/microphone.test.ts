import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  MIC_DEVICE_KEY,
  SYSTEM_MICROPHONE,
  isVirtualMicrophone,
  listMicrophones,
  loadMicOrder,
  microphoneConstraints,
  meterPosition,
  micTestBlocked,
  microphoneName,
  microphoneProblem,
  moveMicrophone,
  openMicrophone,
  preferMicrophone,
  refreshOrder,
  saveMicOrder,
} from "./microphone";

const device = (kind: MediaDeviceKind, deviceId: string, label = "") =>
  ({
    kind,
    deviceId,
    label,
    groupId: "g",
    toJSON: () => ({}),
  }) as MediaDeviceInfo;

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
    values,
  };
}

const desk = { deviceId: "desk", label: "Desk microphone" };
const headset = { deviceId: "headset", label: "Headset" };

describe("microphone choice", () => {
  it("lists real microphones once, without the system aliases", async () => {
    const microphones = await listMicrophones({
      enumerateDevices: async () => [
        device("audioinput", "default", "Default - Headset"),
        device("audioinput", "communications", "Communications - Headset"),
        device("audioinput", "abc", " Headset (USB) "),
        device("audioinput", "abc", "Headset (USB)"),
        device("audiooutput", "out", "Speakers"),
        device("videoinput", "cam", "Camera"),
        device("audioinput", "def", ""),
        device("audioinput", "", ""),
      ],
    });
    assert.deepEqual(microphones, [
      { deviceId: "abc", label: "Headset (USB)" },
      { deviceId: "def", label: "" },
    ]);
  });

  it("lists nothing where the webview cannot enumerate devices", async () => {
    assert.deepEqual(await listMicrophones(undefined), []);
  });

  it("names a microphone the system does not name by its position", () => {
    const name = (position: number) => `Microphone ${position}`;
    assert.equal(
      microphoneName({ deviceId: "a", label: "USB mic" }, 0, name),
      "USB mic",
    );
    assert.equal(
      microphoneName({ deviceId: "b", label: "" }, 1, name),
      "Microphone 2",
    );
  });

  it("asks for the exact microphone, or any when none is chosen", () => {
    assert.deepEqual(microphoneConstraints(""), { audio: true });
    assert.deepEqual(microphoneConstraints("abc"), {
      audio: { deviceId: { exact: "abc" } },
    });
  });

  it("asks for 48 kHz stereo in high quality, voice processing left on", () => {
    assert.deepEqual(microphoneConstraints("", "high"), {
      audio: { channelCount: { ideal: 2 }, sampleRate: { ideal: 48000 } },
    });
    assert.deepEqual(microphoneConstraints("abc", "high"), {
      audio: {
        deviceId: { exact: "abc" },
        channelCount: { ideal: 2 },
        sampleRate: { ideal: 48000 },
      },
    });
    // Nothing turns echo cancellation, noise suppression or gain off.
    const audio = microphoneConstraints("abc", "high")
      .audio as MediaTrackConstraints;
    for (const name of [
      "echoCancellation",
      "noiseSuppression",
      "autoGainControl",
    ] as const)
      assert.equal(audio[name], undefined);
    assert.deepEqual(microphoneConstraints("", "speech"), { audio: true });
  });

  it("keeps asking for high quality when it falls back to the default", async () => {
    const asked: MediaStreamConstraints[] = [];
    const opened = await openMicrophone(
      "gone",
      {
        getUserMedia: async (constraints) => {
          asked.push(constraints ?? {});
          if (asked.length === 1)
            throw Object.assign(new Error("gone"), {
              name: "OverconstrainedError",
            });
          return {} as MediaStream;
        },
      },
      "high",
    );
    assert.equal(opened.fellBack, true);
    assert.deepEqual(asked, [
      microphoneConstraints("gone", "high"),
      microphoneConstraints("", "high"),
    ]);
  });

  it("remembers the order, and starts with the one chosen before there was an order", () => {
    const storage = memoryStorage();
    assert.deepEqual(loadMicOrder(storage), [SYSTEM_MICROPHONE]);
    storage.setItem(MIC_DEVICE_KEY, "abc");
    assert.deepEqual(
      loadMicOrder(storage).map(({ deviceId }) => deviceId),
      ["abc", ""],
    );
    const order = [SYSTEM_MICROPHONE, desk, headset];
    saveMicOrder(order, storage);
    assert.deepEqual(loadMicOrder(storage), order);
    storage.setItem("sonolect.micOrder", "{damaged");
    assert.deepEqual(loadMicOrder(storage), [SYSTEM_MICROPHONE]);
    assert.deepEqual(loadMicOrder(undefined), [SYSTEM_MICROPHONE]);
  });

  it("puts the preferred one first and moves the others one place", () => {
    const order = preferMicrophone([SYSTEM_MICROPHONE, desk], headset);
    assert.deepEqual(order, [headset, SYSTEM_MICROPHONE, desk]);
    assert.deepEqual(moveMicrophone(order, 2, -1), [
      headset,
      desk,
      SYSTEM_MICROPHONE,
    ]);
    assert.deepEqual(moveMicrophone(order, 0, -1), order, "already first");
    assert.deepEqual(moveMicrophone(order, 2, 1), order, "already last");
  });

  it("knows a microphone again by its name when its identifier changed", () => {
    const again = { ...headset, deviceId: "headset-new" };
    assert.deepEqual(
      refreshOrder([headset, SYSTEM_MICROPHONE], [desk, again]),
      [again, SYSTEM_MICROPHONE],
    );
  });

  it("opens the next one of the order that is connected", async () => {
    const asked: unknown[] = [];
    const devices = (connected: MediaDeviceInfo[]) => ({
      enumerateDevices: async () => connected,
      getUserMedia: async (constraints?: MediaStreamConstraints) => {
        const { deviceId } = constraints?.audio as MediaTrackConstraints;
        const wanted = (deviceId as { exact: string } | undefined)?.exact;
        asked.push(wanted);
        const found = connected.find((one) => one.deviceId === wanted);
        if (wanted && !found)
          throw Object.assign(new Error(), { name: "OverconstrainedError" });
        return {
          getAudioTracks: () => [{ label: found?.label ?? "System" }],
        } as unknown as MediaStream;
      },
    });
    const order = [headset, desk, SYSTEM_MICROPHONE];
    const opened = await openMicrophone(
      order,
      devices([device("audioinput", desk.deviceId, desk.label)]),
    );
    assert.equal(opened.label, desk.label);
    assert.equal(opened.fellBack, true);
    assert.deepEqual(asked, [headset.deviceId, desk.deviceId]);
    // The preferred one, under another identifier, is no fallback.
    const again = await openMicrophone(
      order,
      devices([device("audioinput", "headset-new", headset.label)]),
    );
    assert.equal(again.label, headset.label);
    assert.equal(again.fellBack, false);
  });

  it("leaves the noise in for a quiet voice, and says why it did not open", () => {
    assert.deepEqual(microphoneConstraints("", "speech", true), {
      audio: { autoGainControl: true, noiseSuppression: false },
    });
    const problems = [
      "NotAllowedError",
      "NotFoundError",
      "NotReadableError",
      "TypeError",
    ].map((name) => microphoneProblem({ name }));
    assert.deepEqual(problems, [
      "micBlocked",
      "micMissing",
      "micBusy",
      undefined,
    ]);
    assert.equal(isVirtualMicrophone("CABLE Output (VB-Audio)"), true);
    assert.equal(isVirtualMicrophone(headset.label), false);
  });

  it("opens the chosen microphone", async () => {
    const asked: MediaStreamConstraints[] = [];
    const stream = {} as MediaStream;
    const opened = await openMicrophone("abc", {
      getUserMedia: async (constraints) => {
        asked.push(constraints ?? {});
        return stream;
      },
    });
    assert.equal(opened.stream, stream);
    assert.equal(opened.fellBack, false);
    assert.deepEqual(asked, [{ audio: { deviceId: { exact: "abc" } } }]);
  });

  it("falls back to the system default when the microphone is unplugged", async () => {
    for (const name of ["OverconstrainedError", "NotFoundError"]) {
      const asked: MediaStreamConstraints[] = [];
      const stream = {} as MediaStream;
      const opened = await openMicrophone("gone", {
        getUserMedia: async (constraints) => {
          asked.push(constraints ?? {});
          if (asked.length === 1)
            throw Object.assign(new Error(name), { name });
          return stream;
        },
      });
      assert.equal(opened.fellBack, true);
      assert.equal(opened.stream, stream);
      assert.deepEqual(asked[1], { audio: true });
    }
  });

  it("does not hide a refused permission behind the fallback", async () => {
    let calls = 0;
    await assert.rejects(
      openMicrophone("abc", {
        getUserMedia: async () => {
          calls += 1;
          throw Object.assign(new Error("denied"), { name: "NotAllowedError" });
        },
      }),
      /denied/,
    );
    assert.equal(calls, 1);
    await assert.rejects(
      openMicrophone("", {
        getUserMedia: async () => {
          throw Object.assign(new Error("none"), { name: "NotFoundError" });
        },
      }),
      /none/,
    );
  });

  it("places loudness on a decibel meter", () => {
    assert.equal(meterPosition(0), 0);
    assert.equal(meterPosition(Number.NaN), 0);
    assert.equal(meterPosition(0.0005), 0);
    assert.equal(meterPosition(1), 1);
    assert.equal(meterPosition(4), 1);
    assert.ok(Math.abs(meterPosition(0.1) - 2 / 3) < 1e-9);
    assert.ok(Math.abs(meterPosition(0.01) - 1 / 3) < 1e-9);
  });

  it("keeps the test off during a dictation, and after a failed one in the app", () => {
    const states = [
      "idle",
      "requesting-permission",
      "recording",
      "uploading",
      "completed",
      "error",
    ] as const;
    const blocked = (native: boolean) =>
      states.filter((state) => micTestBlocked(state, native));
    assert.deepEqual(blocked(true), [
      "requesting-permission",
      "recording",
      "uploading",
      "error",
    ]);
    // The browser preview refuses before the microphone opens: after that
    // refusal, the test is still the way to check a microphone.
    assert.deepEqual(blocked(false), [
      "requesting-permission",
      "recording",
      "uploading",
    ]);
  });
});
