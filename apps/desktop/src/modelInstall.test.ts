import { strict as assert } from "node:assert";
import { after, before, beforeEach, describe, it } from "node:test";
import { paceOf } from "./downloadWatch";
import {
  discardPart,
  installModel,
  lookForModels,
  modelProblem,
  selectModel,
  removeModel,
  stopInstall,
  useModelInstall,
  type SpeechModel,
} from "./modelInstall";
import { useDesktopStore } from "./store/appStore";

const SMALL = {
  id: "small-q8_0",
  filename: "ggml-small-q8_0.bin",
  path: "",
  sizeBytes: 200,
  partialBytes: 0,
  installed: false,
};
const BASE = {
  id: "base-q8_0",
  filename: "ggml-base-q8_0.bin",
  path: "ggml-base-q8_0.bin",
  sizeBytes: 80,
  partialBytes: 0,
  installed: true,
};

describe("the speech models and their download", () => {
  const globals = globalThis as unknown as Record<string, unknown>;
  const original = useDesktopStore.getState();
  let downloads = 0;
  let models: SpeechModel[] = [];
  let ready = false;
  let removal: string | undefined;
  let asked: string[] = [];
  let finish: (path: string | null) => void = () => undefined;
  let fail: (error: string) => void = () => undefined;
  let progress: (doneBytes: number, preset?: string) => void = () => undefined;
  let listening = 0;

  before(() => {
    globals.window = globalThis;
    globals.__TAURI_INTERNALS__ = {
      transformCallback: (callback: (value: unknown) => void) => {
        progress = (doneBytes, preset = SMALL.id) =>
          callback({
            event: "",
            id: 1,
            payload: { preset, doneBytes, totalBytes: SMALL.sizeBytes },
          });
        return 1;
      },
      invoke: async (
        command: string,
        args?: { preset?: string; modelPath?: string },
      ) => {
        if (args?.preset) asked.push(`${command} ${args.preset}`);
        if (command === "plugin:event|listen") listening += 1;
        if (command === "plugin:event|listen") return 1;
        if (command === "plugin:event|unlisten") listening -= 1;
        if (command === "local_model_status")
          return { ready, path: args?.modelPath ?? "ggml-base-q8_0.bin" };
        if (command === "list_local_models") return models;
        if (command === "stop_model_download") return finish(null);
        if (command === "remove_local_model" && removal) throw removal;
        if (command !== "download_local_model") return undefined;
        downloads += 1;
        const path = await new Promise((resolve, reject) => {
          finish = resolve;
          fail = (error) => reject(error);
        });
        return path && { ready: true, path };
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
    models = [SMALL];
    ready = false;
    removal = undefined;
    asked = [];
    useModelInstall.setState({
      error: "",
      failed: "",
      installing: null,
      installed: null,
    });
    await lookForModels("");
  });

  const pause = () => new Promise((resolve) => setTimeout(resolve, 20));
  const state = useModelInstall.getState;

  it("takes the model once it is there, and follows it until then", async () => {
    const done = installModel(SMALL.id);
    await pause();
    progress(84);
    assert.equal(state().installing, SMALL.id);
    assert.equal(state().progress, 42);
    assert.equal(state().doneBytes, 84);
    // What belongs to another model says nothing about this one.
    progress(10, "base-q8_0");
    assert.equal(state().doneBytes, 84);
    // A second click does not begin a second download.
    await installModel(SMALL.id);
    assert.equal(downloads, 1);

    models = [{ ...SMALL, path: "ggml-small-q8_0.bin", installed: true }];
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
    assert.equal(modelProblem(state()), "The connection was lost.");
    assert.equal(state().installing, null);
    assert.equal(state().installed, null);
    // The page of the models looks at the disk whenever it is opened.
    await lookForModels("");
    assert.equal(modelProblem(state()), "The connection was lost.");

    const again = installModel(SMALL.id);
    assert.equal(modelProblem(state()), "");
    await pause();
    finish("ggml-small-q8_0.bin");
    await again;
    assert.equal(downloads, 2);
    assert.equal(state().installed, SMALL.id);
  });

  it("says no more of a failure once another model is taken", async () => {
    const done = installModel(SMALL.id);
    await pause();
    fail("The connection was lost.");
    await done;
    assert.notEqual(modelProblem(state()), "");
    selectModel("base-q8_0", "ggml-base-q8_0.bin");
    assert.equal(modelProblem(state()), "");
  });

  it("goes on from what a paused download has left", async () => {
    const done = installModel(SMALL.id);
    await pause();
    progress(100);
    models = [{ ...SMALL, partialBytes: 100 }];
    await stopInstall(true);
    await done;
    assert.equal(state().installing, null);
    assert.equal(modelProblem(state()), "");
    assert.equal(state().installed, null, "nothing was taken");
    assert.equal(state().models[0]?.partialBytes, 100);
    assert.ok(!asked.includes(`discard_model_download ${SMALL.id}`));

    const again = installModel(SMALL.id);
    assert.equal(state().progress, 50, "the bar does not go back to zero");
    await pause();
    finish("ggml-small-q8_0.bin");
    await again;
    assert.equal(state().installed, SMALL.id);
  });

  it("leaves nothing of a download that was given up", async () => {
    const done = installModel(SMALL.id);
    await pause();
    await stopInstall(false);
    await done;
    assert.deepEqual(asked, [
      `download_local_model ${SMALL.id}`,
      `discard_model_download ${SMALL.id}`,
    ]);

    // The next one that is paused is kept again.
    asked = [];
    const next = installModel(SMALL.id);
    await pause();
    await stopInstall(true);
    await next;
    assert.deepEqual(asked, [`download_local_model ${SMALL.id}`]);
    await discardPart(SMALL.id);
    assert.equal(asked.at(-1), `discard_model_download ${SMALL.id}`);
  });

  it("names the download that a stop means, also before it has begun", async () => {
    const attempts: unknown[] = [];
    const native = globals.__TAURI_INTERNALS__ as {
      invoke: (command: string, args?: { attempt?: number }) => unknown;
    };
    const { invoke } = native;
    native.invoke = (command, args) => {
      if (args?.attempt) attempts.push(args.attempt);
      // The native side has been told to stop this one already.
      return command === "download_local_model" ? null : invoke(command, args);
    };
    try {
      for (let time = 0; time < 2; time++) {
        const done = installModel(SMALL.id);
        await stopInstall(false);
        await done;
        assert.equal(state().installing, null);
        assert.equal(state().installed, null);
        assert.equal(asked.at(-1), `discard_model_download ${SMALL.id}`);
      }
    } finally {
      native.invoke = invoke;
    }
    const [first, same, next, sameAgain] = attempts as number[];
    assert.equal(first, same);
    assert.equal(next, sameAgain);
    assert.ok(next! > first!);
  });

  it("takes another model when the one in use is removed", async () => {
    const small = { ...SMALL, path: "ggml-small-q8_0.bin", installed: true };
    models = [BASE, small];
    ready = true;
    await lookForModels(small.path);
    assert.equal(await removeModel(small.id), true);
    const config = () => useDesktopStore.getState().whisperConfig;
    assert.equal(config().modelPath, BASE.path);

    // The last one: nothing is in use any more.
    models = [BASE];
    await lookForModels(BASE.path);
    assert.equal(await removeModel(BASE.id), true);
    assert.equal(config().modelPath, "");
  });

  it("takes one that hears the user, if there is one", async () => {
    const european = {
      ...SMALL,
      id: "parakeet-tdt-0.6b-v3-q4_k",
      path: "parakeet.bin",
      installed: true,
      languages: ["en", "fr"],
    };
    const small = { ...SMALL, path: "ggml-small-q8_0.bin", installed: true };
    ready = true;
    const next = async (spoken: string, there: SpeechModel[]) => {
      useDesktopStore.setState({ sttLanguage: spoken });
      models = [BASE, ...there];
      await lookForModels(BASE.path);
      assert.equal(await removeModel(BASE.id), true);
      return useDesktopStore.getState().whisperConfig.modelPath;
    };
    assert.equal(await next("fr", [european, small]), european.path);
    assert.equal(await next("ja", [european, small]), small.path);
    // Better than none: the settings say what it does not hear.
    assert.equal(await next("ja", [european]), european.path);
    useDesktopStore.setState({ sttLanguage: "auto" });
  });

  it("keeps a model that could not be deleted, and says so", async () => {
    models = [BASE];
    ready = true;
    await lookForModels(BASE.path);
    const { whisperConfig } = useDesktopStore.getState();
    removal = "Finish your recording first.";
    assert.equal(await removeModel(BASE.id), false);
    assert.equal(modelProblem(state()), "Finish your recording first.");
    assert.equal(useDesktopStore.getState().whisperConfig, whisperConfig);
  });

  it("tells a pace only from more than a moment", () => {
    assert.equal(paceOf([]), null);
    assert.equal(paceOf([{ at: 0, bytes: 5 }]), null);
    assert.equal(
      paceOf([
        { at: 0, bytes: 0 },
        { at: 900, bytes: 9000 },
      ]),
      null,
    );
    assert.equal(
      paceOf([
        { at: 1000, bytes: 1000 },
        { at: 2000, bytes: 9000 },
        { at: 3000, bytes: 5000 },
      ]),
      2000,
    );
  });
});
