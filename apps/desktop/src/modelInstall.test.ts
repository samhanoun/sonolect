import { strict as assert } from "node:assert";
import { after, before, beforeEach, describe, it } from "node:test";
import { installModel, lookForModels, useModelInstall } from "./modelInstall";
import { useDesktopStore } from "./store/appStore";

const SMALL = {
  id: "small-q8_0",
  filename: "ggml-small-q8_0.bin",
  path: "",
  sizeBytes: 264_464_607,
  installed: false,
};

describe("the speech models and their download", () => {
  const globals = globalThis as unknown as Record<string, unknown>;
  const original = useDesktopStore.getState();
  let downloads = 0;
  let finish: (path: string) => void = () => undefined;
  let fail: (error: string) => void = () => undefined;
  let progress: (percent: number) => void = () => undefined;
  let listening = 0;

  before(() => {
    globals.window = globalThis;
    globals.__TAURI_INTERNALS__ = {
      transformCallback: (callback: (value: unknown) => void) => {
        progress = (payload) => callback({ event: "", id: 1, payload });
        return 1;
      },
      invoke: async (command: string) => {
        if (command === "plugin:event|listen") listening += 1;
        if (command === "plugin:event|listen") return 1;
        if (command === "plugin:event|unlisten") listening -= 1;
        if (command === "local_model_status")
          return { ready: false, path: "ggml-base-q8_0.bin" };
        if (command === "list_local_models") return [SMALL];
        if (command !== "download_local_model") return undefined;
        downloads += 1;
        const path = await new Promise((resolve, reject) => {
          finish = resolve;
          fail = (error) => reject(error);
        });
        return { ready: true, path };
      },
    };
    globals.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener: () => undefined,
    };
  });
  after(() => {
    for (const name of [
      "window",
      "__TAURI_INTERNALS__",
      "__TAURI_EVENT_PLUGIN_INTERNALS__",
    ])
      delete globals[name];
    useDesktopStore.setState(original, true);
  });
  beforeEach(async () => {
    downloads = 0;
    useModelInstall.setState({ error: "", installing: null, installed: null });
    await lookForModels("");
  });

  const pause = () => new Promise((resolve) => setTimeout(resolve, 20));
  const state = useModelInstall.getState;

  it("takes the model once it is there, and follows it until then", async () => {
    const done = installModel(SMALL.id);
    await pause();
    progress(42);
    assert.equal(state().installing, SMALL.id);
    assert.equal(state().progress, 42);
    // A second click does not begin a second download.
    await installModel(SMALL.id);
    assert.equal(downloads, 1);

    finish("ggml-small-q8_0.bin");
    await done;
    assert.equal(state().installing, null);
    assert.equal(state().installed, SMALL.id);
    assert.deepEqual(state().status, {
      ready: true,
      path: "ggml-small-q8_0.bin",
    });
    assert.equal(state().models[0]?.installed, true);
    assert.equal(
      useDesktopStore.getState().whisperConfig.modelPath,
      "ggml-small-q8_0.bin",
    );
    assert.equal(listening, 0, "nothing is listened to any more");
  });

  it("says why a download failed, and can be tried again", async () => {
    const done = installModel(SMALL.id);
    await pause();
    fail("The connection was lost.");
    await done;
    assert.equal(state().error, "The connection was lost.");
    assert.equal(state().installing, null);
    assert.equal(state().installed, null);

    const again = installModel(SMALL.id);
    assert.equal(state().error, "");
    await pause();
    finish("ggml-small-q8_0.bin");
    await again;
    assert.equal(downloads, 2);
    assert.equal(state().installed, SMALL.id);
  });
});
