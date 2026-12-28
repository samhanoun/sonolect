import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { useCall } from "./callStore";
import { useCallVoices } from "./callVoices";
import { useFileQueue, type QueuedFile } from "./fileQueue";
import { useNotesFolder } from "./notesFolder";
import { useReaderStore } from "./reader/readerStore";
import { useRetries } from "./retries";
import { useSpeakerDetection } from "./speakerDetection";
import { useDesktopStore } from "./store/appStore";
import { useTextSave } from "./studioSave";
import { useSummaryDesk } from "./summaryDesk";
import { useTranscriptTranslation } from "./transcriptTranslation";
import {
  THIS_VERSION,
  asksAboutUpdates,
  isDue,
  mayRestartNow,
  parseUpdates,
  wasNotInstalled,
  whenRestartChanges,
} from "./updates";

const NOW = Date.parse("2026-11-20T10:00:00Z");
const HOUR = 60 * 60 * 1000;
const ONE_OF_TWO = { done: 1, all: 2 };
const NOTHING_YET = { done: 0, total: 0, skipped: 0 };
const NO_FILES = {
  name: "Notes",
  files: [],
  leftOut: [],
  leftOutCount: 0,
  others: 0,
};
const read = (path: string) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as {
    version: string;
    permissions?: unknown[];
  };

describe("updates", () => {
  it("takes only what was really chosen", () => {
    const nothing = {
      daily: undefined,
      answeredAt: undefined,
      found: undefined,
    };
    assert.deepEqual(parseUpdates(null), nothing);
    assert.deepEqual(parseUpdates("{"), nothing);
    assert.deepEqual(parseUpdates("null"), nothing);
    assert.deepEqual(
      parseUpdates('{"daily":"yes","answeredAt":"today","found":2}'),
      nothing,
    );
    assert.deepEqual(parseUpdates('{"daily":false,"answeredAt":5}'), {
      daily: false,
      answeredAt: 5,
      found: undefined,
    });
  });

  it("looks again at the next start for what was fetched, not installed", () => {
    const again = (daily: boolean | undefined, found?: string) =>
      wasNotInstalled({ daily, found }, "0.2.0");
    assert.equal(again(true, "0.2.1"), true);
    assert.equal(again(true, "0.2.0"), false, "it is this version now");
    assert.equal(again(true), false);
    assert.equal(again(false, "0.2.1"), false, "only with a yes");
    assert.equal(again(undefined, "0.2.1"), false);
  });

  it("asks GitHub once a day, and only with a yes", () => {
    const due = (daily: boolean | undefined, answeredAt?: number) =>
      isDue({ daily, answeredAt }, NOW);
    assert.equal(due(undefined), false);
    assert.equal(due(false), false);
    assert.equal(due(true), true);
    assert.equal(due(true, NOW - 23 * HOUR), false);
    assert.equal(due(true, NOW - 24 * HOUR), true);
    // The clock was wrong then: it must not stop the search for years.
    assert.equal(due(true, NOW + 24 * 365 * HOUR), true);
  });

  it("asks the user once, and not before some use", () => {
    assert.equal(asksAboutUpdates({ daily: undefined }, 4), false);
    assert.equal(asksAboutUpdates({ daily: undefined }, 5), true);
    assert.equal(asksAboutUpdates({ daily: false }, 500), false);
    assert.equal(asksAboutUpdates({ daily: true }, 500), false);
  });

  it("never restarts in the middle of something", () => {
    /** What `begin` is about keeps a restart waiting until `end`. */
    const waitsFor = (what: string, begin: () => void, end: () => void) => {
      const told: boolean[] = [];
      const stop = whenRestartChanges(() => told.push(mayRestartNow()));
      assert.equal(mayRestartNow(), true, `before ${what}`);
      begin();
      assert.equal(mayRestartNow(), false, what);
      end();
      stop();
      assert.equal(mayRestartNow(), true, `after ${what}`);
      assert.deepEqual(told, [false, true], `${what} is told`);
    };
    const file = (state: QueuedFile["state"]) => ({
      files: [{ state } as QueuedFile],
    });
    waitsFor(
      "a dictation",
      () => useDesktopStore.setState({ recordingState: "recording" }),
      () => useDesktopStore.setState({ recordingState: "idle" }),
    );
    waitsFor(
      "a call",
      () => useCall.setState({ phase: "finishing" }),
      () => useCall.setState({ phase: "idle" }),
    );
    waitsFor(
      "a file",
      () => useFileQueue.setState(file("waiting")),
      () => useFileQueue.setState(file("done")),
    );
    waitsFor(
      "a recording that is transcribed again",
      () =>
        useRetries.setState({
          running: { id: "1", percent: 0, waits: false, cleaning: false },
        }),
      () => useRetries.setState({ running: undefined }),
    );
    waitsFor(
      "the voices of a call",
      () =>
        useCallVoices.setState({ current: { step: "listening", percent: 1 } }),
      () => useCallVoices.setState({ current: { step: "none" } }),
    );
    waitsFor(
      "the voices of a recording",
      () =>
        useSpeakerDetection.setState({
          current: { step: "detecting", progress: 1, cancelling: false },
        }),
      () => useSpeakerDetection.setState({ current: { step: "idle" } }),
    );
    waitsFor(
      "a summary",
      () => useSummaryDesk.setState({ held: { 1: { progress: ONE_OF_TWO } } }),
      () => useSummaryDesk.setState({ held: { 1: { progress: undefined } } }),
    );
    waitsFor(
      "a translation",
      () => useTranscriptTranslation.setState({ progress: ONE_OF_TWO }),
      () => useTranscriptTranslation.setState({ progress: undefined }),
    );
    waitsFor(
      "a text that is being saved",
      () => useTextSave.setState({ isSaving: true }),
      () => useTextSave.setState({ isSaving: false }),
    );
    waitsFor(
      "an audiobook",
      () => useReaderStore.setState({ exporting: NOTHING_YET }),
      () => useReaderStore.setState({ exporting: null }),
    );
    waitsFor(
      "a document that is brought in",
      () =>
        useReaderStore.setState({
          importing: { stage: "reading", done: 0, total: 0 },
        }),
      () => useReaderStore.setState({ importing: null }),
    );
    waitsFor(
      "a folder of notes",
      () =>
        useNotesFolder.setState(
          { step: "adding", found: NO_FILES, done: 0, of: 1 },
          true,
        ),
      () => useNotesFolder.setState({ step: "none" }, true),
    );
    waitsFor(
      "a folder of notes that is taken back",
      () => useNotesFolder.setState({ step: "undoing" }, true),
      () => useNotesFolder.setState({ step: "none" }, true),
    );
  });

  it("names the version of the app, and gives the page no way around it", () => {
    assert.equal(THIS_VERSION, read("../src-tauri/tauri.conf.json").version);
    // The updater is only used by the native side.
    assert.doesNotMatch(
      JSON.stringify(
        read("../src-tauri/capabilities/default.json").permissions,
      ),
      /updater/,
    );
  });
});
