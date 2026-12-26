import { strict as assert } from "node:assert";
import { after, before, beforeEach, describe, it } from "node:test";
import {
  addFiles,
  clearFiles,
  clearFinishedFiles,
  followFiles,
  openFile,
  removeFile,
  retryFile,
  useFileQueue,
} from "./fileQueue";
import { useProviderStore } from "./providerSettings";
import { useDesktopStore } from "./store/appStore";

/** A file being transcribed: the test decides how it ends. */
type Work = {
  id: string;
  wishes: Record<string, unknown>;
  end: (text: string, more?: Record<string, unknown>) => void;
  fail: (reason: string) => void;
};
const works: Work[] = [];
/** What the library holds now. */
let saved: Record<string, unknown> | undefined;
const calls: { command: string; args: Record<string, unknown> }[] = [];
const callbacks = new Map<number, (event: { payload: unknown }) => void>();
const listeners = new Map<string, number>();
let nextId = 1;

const tauri = {
  transformCallback(callback: (event: { payload: unknown }) => void) {
    callbacks.set(nextId, callback);
    return nextId++;
  },
  unregisterCallback: (id: number) => void callbacks.delete(id),
  async invoke(command: string, args: Record<string, unknown> = {}) {
    if (command === "plugin:event|listen") {
      listeners.set(String(args.event), Number(args.handler));
      return nextId++;
    }
    if (command === "plugin:event|unlisten") return undefined;
    calls.push({ command, args });
    if (command === "read_sync_note") return saved;
    if (command !== "audio_file_transcribe") return undefined;
    const id = String(args.id);
    return new Promise((resolve, reject) =>
      works.push({
        id,
        wishes: args.wishes as Record<string, unknown>,
        end: (text, more) =>
          resolve({
            text,
            segments: text ? [{ startMs: 0, endMs: 900, text }] : [],
            captureId: `saved-${id}`,
            durationMs: 1000,
            cut: false,
            ...more,
          }),
        fail: (reason) => reject(reason),
      }),
    );
  },
};
const send = (event: string, payload: unknown) =>
  callbacks.get(listeners.get(event)!)?.({ payload });

const file = (id: string) => ({ id, name: `${id}.mp3`, sizeBytes: 1000 });
const files = () => useFileQueue.getState().files;
const states = () => files().map(({ id, state }) => `${id} ${state}`);
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const editor = () => useDesktopStore.getState().transcript;

describe("files to transcribe", () => {
  const globals = globalThis as unknown as Record<string, unknown>;
  before(() => {
    globals.window = globalThis;
    globals.__TAURI_INTERNALS__ = tauri;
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
  });
  beforeEach(async () => {
    clearFiles();
    works.splice(0).forEach((work) => work.fail("over"));
    await settle();
    calls.length = 0;
    useDesktopStore.setState({
      recordingState: "idle",
      transcript: "",
      transcriptSegments: [],
      privacyLevel: "local",
    });
  });

  it("does one file after the other", async () => {
    addFiles([file("a"), file("b")]);
    await settle();
    assert.deepEqual(states(), ["a working", "b waiting"]);
    addFiles([file("c")]);
    works[0]!.end("First.");
    await settle();
    assert.deepEqual(states(), ["a done", "b working", "c waiting"]);
    works[1]!.fail("This file cannot be read.");
    await settle();
    assert.deepEqual(states(), ["a done", "b failed", "c working"]);
    assert.equal(files()[1]!.error, "This file cannot be read.");
    works[2]!.end("Third.", { cut: true });
    await settle();
    assert.equal(files()[2]!.cut, true);
    // One of several is opened from the list.
    assert.equal(editor(), "");
  });

  it("opens a single file, unless something else is going on", async () => {
    addFiles([file("a")]);
    await settle();
    works.shift()!.end("Hello.");
    await settle();
    assert.equal(editor(), "Hello.");

    // The next batch takes the place of what is done.
    addFiles([file("b")]);
    assert.deepEqual(states(), ["b working"]);
    await settle();
    useDesktopStore.setState({ transcript: "Typed meanwhile." });
    works.shift()!.end("Late.");
    await settle();
    assert.equal(editor(), "Typed meanwhile.");

    addFiles([file("c")]);
    await settle();
    useDesktopStore.setState({ recordingState: "recording" });
    works.shift()!.end("Later.");
    await settle();
    assert.equal(editor(), "Typed meanwhile.");
  });

  it("asks for an online model only when online processing is allowed", async () => {
    const { preferences } = useProviderStore.getState();
    useProviderStore.setState({
      preferences: {
        ...preferences,
        stt: { provider: "openrouter", model: "some-model" },
      },
    });
    addFiles([file("a"), file("b")]);
    await settle();
    assert.equal("provider" in works[0]!.wishes, false);
    useDesktopStore.setState({ privacyLevel: "cloud" });
    works[0]!.end("One.");
    await settle();
    assert.equal(works[1]!.wishes.provider, "openrouter");
    assert.equal(works[1]!.wishes.model, "some-model");
    useProviderStore.setState({ preferences });
  });

  it("stops the file that is taken off the list, and goes on", async () => {
    addFiles([file("a"), file("b")]);
    await settle();
    removeFile("a");
    assert.deepEqual(states(), ["b waiting"]);
    await settle();
    assert.deepEqual(
      calls
        .filter(({ command }) => command.startsWith("audio_file"))
        .slice(1)
        .map(({ command, args }) => [command, args]),
      [
        ["audio_file_cancel", { id: "a" }],
        ["audio_files_forget", { ids: ["a"] }],
      ],
    );
    works[0]!.fail("The transcription was cancelled.");
    await settle();
    assert.deepEqual(states(), ["b working"]);
  });

  it("tries a file again, and clears what has ended", async () => {
    addFiles([file("a"), file("b")]);
    await settle();
    works[0]!.fail("no space");
    await settle();
    retryFile("a");
    assert.deepEqual(states(), ["a waiting", "b working"]);
    works[1]!.end("Two.");
    await settle();
    assert.deepEqual(states(), ["a working", "b done"]);
    clearFinishedFiles();
    assert.deepEqual(states(), ["a working"]);
  });

  it("shows how far a file is, and takes dropped ones", async () => {
    const dropped: number[][] = [];
    const stop = followFiles((...counts) => dropped.push(counts));
    await settle();
    send("audio-files-over", true);
    assert.equal(useFileQueue.getState().over, true);
    send("audio-files-over", false);
    send("audio-files-dropped", { files: [file("a")], others: 2 });
    assert.deepEqual(dropped, [[1, 2]]);
    await settle();
    send("audio-file-started", {
      id: "a",
      captureId: "live-1",
      durationMs: 60_000,
    });
    const segments = [{ startMs: 0, endMs: 12_000, text: "So far." }];
    // Another recording, a dictation say, is none of its business.
    send("capture-partial", { captureId: "live-2", segments });
    assert.equal(files()[0]!.transcribedMs, 0);
    send("capture-partial", { captureId: "live-1", segments });
    assert.deepEqual(
      [files()[0]!.transcribedMs, files()[0]!.durationMs, files()[0]!.heard],
      [12_000, 60_000, "So far."],
    );
    stop();
  });

  it("open as the library has them now", async () => {
    addFiles([file("one"), file("two")]);
    await settle();
    works[0]!.end("As it was heard.");
    await settle();
    saved = {
      id: "saved-one",
      durationMs: 1000,
      transcript: "As it was corrected.",
      segments: [{ startMs: 0, endMs: 900, text: "As it was corrected." }],
      hlc: { t: 5, c: 0, d: "phone" },
    };
    await openFile("one");
    assert.equal(editor(), "As it was corrected.");
    assert.deepEqual(useDesktopStore.getState().openedVersion, {
      id: "saved-one",
      hlc: { t: 5, c: 0, d: "phone" },
    });
    // Gone from the library, or not to be read: what was transcribed.
    saved = undefined;
    await openFile("one");
    assert.equal(editor(), "As it was heard.");
  });
});
