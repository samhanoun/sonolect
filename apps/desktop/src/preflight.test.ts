import { strict as assert } from "node:assert";
import { beforeEach, describe, it } from "node:test";
import {
  checkBeforehand,
  followMicrophonePermission,
  localModelReady,
  lookForLocalModel,
  microphonePermission,
  preflight,
  type PreflightFacts,
} from "./preflight";

const local = { provider: "local", model: "" } as PreflightFacts["speech"];
const online = {
  provider: "openrouter",
  model: "",
} as PreflightFacts["speech"];
const facts: PreflightFacts = {
  online: false,
  speech: local,
  localModel: true,
  microphone: "granted",
};
type Call = NonNullable<Parameters<typeof lookForLocalModel>[1]>;

describe("before a dictation starts", () => {
  beforeEach(() => followMicrophonePermission(undefined));

  it("is ready when nothing is known to be missing", () => {
    assert.deepEqual(preflight(facts), { ready: true, asks: false });
    assert.deepEqual(
      preflight({ ...facts, localModel: undefined, microphone: undefined }),
      { ready: true, asks: false },
      "what is not known stops nobody",
    );
    assert.deepEqual(preflight({ ...facts, microphone: "prompt" }), {
      ready: true,
      asks: true,
    });
  });

  it("names what is missing", () => {
    const problem = (change: Partial<PreflightFacts>) => {
      const answer = preflight({ ...facts, ...change });
      return answer.ready ? undefined : answer.problem;
    };
    assert.equal(problem({ localModel: false }), "noModel");
    assert.equal(problem({ microphone: "denied" }), "micBlocked");
    // OpenRouter without a model: the words would be lost.
    assert.equal(problem({ online: true, speech: online }), "noOnlineModel");
    assert.equal(
      problem({
        online: true,
        speech: { ...online, model: "a/b" },
        localModel: false,
      }),
      undefined,
      "it needs no local model",
    );
    // "Local only": the online choice does not count.
    assert.equal(problem({ speech: online, localModel: false }), "noModel");
  });

  it("looks again before it says that there is no model", async () => {
    let ready = false;
    const asked: unknown[] = [];
    const call = (async (_command: string, args: unknown) => {
      asked.push(args);
      return { ready };
    }) as Call;
    assert.equal(localModelReady("a.bin"), undefined);
    await lookForLocalModel("a.bin", call);
    assert.equal(localModelReady("a.bin"), false);
    assert.equal(localModelReady("b.bin"), undefined, "another one");
    const now = () =>
      checkBeforehand({ online: false, speech: local }, "a.bin", call);
    assert.equal((await now()).ready, false);
    ready = true;
    assert.deepEqual(await now(), { ready: true, asks: false });
    assert.equal(asked.length, 3);
    await now();
    assert.equal(asked.length, 3, "a ready model is not asked about again");
  });

  it("says that the model does not hear the language, before a word is lost", async () => {
    const call = (async () => ({
      ready: true,
      languages: ["en", "fr"],
      takesHints: false,
    })) as Call;
    await lookForLocalModel("p.bin", call);
    const start = (language: string, mine: string[] = [], online = false) =>
      checkBeforehand(
        {
          online,
          speech: online
            ? { ...local, provider: "openrouter", model: "m" }
            : local,
          spoken: { language, mine },
        },
        "p.bin",
        call,
      );
    assert.deepEqual(await start("ja"), {
      ready: false,
      problem: "otherLanguage",
    });
    assert.equal((await start("fr", ["ja"])).ready, true);
    assert.equal((await start("auto", ["ja", "en"])).ready, true);
    // A speech service hears it.
    assert.equal((await start("ja", [], true)).ready, true);
  });

  it("follows the permission, where the webview tells it", async () => {
    const status = { state: "prompt" } as { state: PermissionState };
    await followMicrophonePermission({
      query: async () => status as PermissionStatus,
    });
    assert.equal(microphonePermission(), "prompt");
    status.state = "denied";
    assert.equal(microphonePermission(), "denied");
    await followMicrophonePermission({
      query: async () => {
        throw new TypeError("microphone is not a permission name");
      },
    });
    assert.equal(microphonePermission(), undefined);
  });
});
