import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import type { CallMicrophoneOptions } from "./callMicrophone";
import type { CallEvents, CallNative, CallSettings } from "./callNative";
import type { SavedCapture } from "./captureStorage";
import {
  WAIT_AT_LEAST_MS,
  callGoesOn,
  callIsBusy,
  closeCall,
  discardCall,
  followLibrary,
  keepNotes,
  leaveAgreement,
  notesChangedInLibrary,
  replaceCallNative,
  startCall,
  startCalls,
  stopCall,
  stopWaiting,
  toggleCall,
  useCall,
  writeCallNotes,
} from "./callStore";
import { chooseEvent, useCallCalendar } from "./callCalendar";
import {
  getVoicesModel,
  nameVoice,
  useCallVoices,
  voicesOfCall,
  type VoicesStep,
} from "./callVoices";
import { eventsAt, type CalendarEvent } from "./calendar";
import type { CalendarQuestion } from "./calendarReader";
import { SILENT_SIDE, sideProblem } from "./calls";
import {
  DEFAULT_DICTATION_SETTINGS,
  changeDictationSettings,
  useDictationSettings,
} from "./dictationSettings";
import type { LiveCaptureNativeResult } from "./liveCapture";
import { useNotesChanged } from "./notesChanged";
import { followMicrophonePermission, lookForLocalModel } from "./preflight";
import { deleteAllLocalData } from "./privacyControls";
import { useProviderStore } from "./providerSettings";
import { useReaderStore } from "./reader/readerStore";
import { useDesktopStore } from "./store/appStore";
import { mayRestartNow } from "./updates";

const native: string[] = [];
/** What the commands of the app itself answer. */
const answers: Record<string, unknown> = {};
const saved: Record<string, unknown>[] = [];
/** The titles of the events that a call was given, in their order. */
const given: string[] = [];
const tauri = {
  transformCallback: () => 1,
  unregisterCallback: () => undefined,
  async invoke(command: string, args: Record<string, unknown> = {}) {
    native.push(command);
    if (command === "update_local_capture") saved.push(args);
    if (command === "call_event")
      given.push(
        `${args.id} ${(args.event as { title: string } | null)?.title}`,
      );
    if (command === "plugin:event|listen") return 1;
    const answer = answers[command];
    if (answer instanceof Error) throw answer.message;
    return answer;
  },
};

let begun: CallSettings[] = [];
let calls: string[] = [];
let events: CallEvents | undefined;
let refuse = "";
let result: LiveCaptureNativeResult;
let finish: (() => void) | undefined;
let wait = false;
/** Until when the native side is still beginning. */
let beginning: Promise<void> | undefined;
/** How often the page said that it has nothing left from before. */
let left = 0;
let running: Awaited<ReturnType<CallNative["inProgress"]>> = null;
let microphone: CallMicrophoneOptions | undefined;
/** The limit the native side says holds, when it is not the one asked for. */
let holds: number | undefined;
let restore: () => void;
let stop: () => void = () => undefined;

const fake: CallNative = {
  begin: async (settings) => {
    if (refuse) throw new Error(refuse);
    begun.push(settings);
    await beginning;
    return "9-1";
  },
  append: async () => undefined,
  notes: async (id, notes) => void calls.push(`notes ${id} ${notes}`),
  mayLast: async (id, minutes) => {
    calls.push(`may last ${id} ${minutes}`);
    return holds ?? minutes;
  },
  leaveBehind: async () => void (left += 1),
  inProgress: async () => running,
  finish: async (id) => {
    calls.push(`finish ${id}`);
    if (wait) await new Promise<void>((resolve) => (finish = resolve));
    return result;
  },
  stopWaiting: async (id) => void calls.push(`stop waiting ${id}`),
  discard: async (id) => void calls.push(`discard ${id}`),
  watchForCalls: async (on) => void calls.push(`watch ${on}`),
  listen: async (given) => {
    events = given;
    return () => (events = undefined);
  },
};

const heard = (track: "you" | "others", startMs: number, text: string) => ({
  startMs,
  endMs: startMs + 900,
  text,
  speaker: track === "you" ? "You" : "Others",
  track,
});
const state = (change: Partial<Parameters<CallEvents["onState"]>[0]> = {}) => ({
  captureId: "9-1",
  elapsedMs: 1_000,
  full: false,
  you: { ...SILENT_SIDE, heard: true },
  others: { ...SILENT_SIDE, heard: true },
  ...change,
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

/** Reads calendars as `calendar.worker.ts` does. Node has no such workers. */
class CalendarWorker {
  /** Until when it is still reading. */
  static busy: Promise<void> | undefined;
  onmessage?: (answer: { data: CalendarEvent[] }) => void;
  terminate() {}
  async postMessage({ text, nowMs }: CalendarQuestion) {
    await CalendarWorker.busy;
    this.onmessage?.({ data: eventsAt(text, nowMs) });
  }
}

beforeEach(async () => {
  Object.assign(globalThis, {
    window: {
      __TAURI_INTERNALS__: tauri,
      __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => undefined },
    },
    localStorage: { getItem: () => null, setItem: () => undefined },
    Worker: CalendarWorker,
  });
  native.length = 0;
  saved.length = 0;
  given.length = 0;
  for (const command of Object.keys(answers)) delete answers[command];
  answers.speaker_model_status = { ready: false, sizeBytes: 28_000_000 };
  begun = [];
  calls = [];
  refuse = "";
  running = null;
  holds = undefined;
  wait = false;
  beginning = undefined;
  result = {
    captureId: "9-1",
    text: "Hello.\nHello!",
    language: "en",
    segments: [heard("others", 0, "Hello."), heard("you", 2_000, "Hello!")],
  };
  restore = replaceCallNative(fake, (options) => {
    microphone = options;
    calls.push("microphone on");
    return {
      retry: () => undefined,
      stop: async () => void calls.push("microphone off"),
    };
  });
  useDictationSettings.setState({
    ...DEFAULT_DICTATION_SETTINGS,
    callAgreementRead: true,
  });
  useDesktopStore.setState({ privacyLevel: "local", activeView: "home" });
  useCallVoices.setState({ current: { step: "none" } });
  stop = startCalls();
  await settle();
  calls = [];
});

afterEach(() => {
  stop();
  restore();
});

test("the first time, it says that the others may have to agree", async () => {
  changeDictationSettings({ callAgreementRead: false });
  await startCall();
  assert.equal(useCall.getState().phase, "agreeing");
  assert.equal(useDesktopStore.getState().activeView, "meeting");
  assert.equal(begun.length, 0);
  leaveAgreement();
  assert.equal(useCall.getState().phase, "idle");
  await startCall();
  await startCall(true);
  assert.equal(useCall.getState().phase, "recording");
  assert.equal(useDictationSettings.getState().callAgreementRead, true);
});

test("records both sides here, and says what the native side needs", async () => {
  await startCall();
  assert.deepEqual(begun, [
    {
      language: useDesktopStore.getState().sttLanguage,
      modelPath: undefined,
      you: "You",
      others: "Others",
      longestMinutes: 120,
    },
  ]);
  assert.equal(callIsBusy(), true);
  // A second one is not begun.
  await startCall();
  assert.equal(begun.length, 1);
  events!.onHeard({
    captureId: "9-1",
    segments: [heard("others", 4_000, "Later.")],
  });
  events!.onHeard({ captureId: "9-1", segments: [heard("you", 0, "First.")] });
  // A dictation meanwhile has events of the same name.
  events!.onHeard({ captureId: "8-1", segments: [heard("you", 0, "Not I.")] });
  events!.onPreview({
    captureId: "9-1",
    startMs: 6_000,
    text: "And",
    track: "you",
  });
  assert.deepEqual(
    useCall.getState().segments.map(({ text }) => text),
    ["First.", "Later."],
  );
  assert.equal(useCall.getState().open.you?.text, "And");
});

test("a call ends with its last words, and is in the library", async () => {
  await startCall();
  wait = true;
  const stopped = stopCall();
  await settle();
  assert.equal(useCall.getState().phase, "finishing");
  assert.deepEqual(calls, ["microphone on", "microphone off", "finish 9-1"]);
  finish!();
  await stopped;
  assert.equal(useCall.getState().phase, "done");
  assert.equal(useCall.getState().segments.length, 2);
  assert.equal(callIsBusy(), false);
  closeCall();
  assert.equal(useCall.getState().phase, "idle");
});

test("an error at the end keeps the call, and is said", async () => {
  await startCall();
  result = { ...result, problem: "The model is broken." };
  await stopCall();
  assert.equal(useCall.getState().phase, "done");
  assert.deepEqual(useCall.getState().message, {
    kind: "text",
    text: "The model is broken.",
  });
});

test("the time limit ends the call by itself", async () => {
  await startCall();
  events!.onState(state({ full: true, elapsedMs: 7_200_000 }));
  await settle();
  assert.equal(useCall.getState().phase, "done");
  assert.deepEqual(useCall.getState().message, { kind: "full" });

  closeCall();
  await startCall();
  // The disk is full: what is there is kept.
  microphone!.onRefused("There is not enough space on the disk.");
  await settle();
  assert.equal(useCall.getState().phase, "done");
});

test("it cannot begin without a model, but it can without a microphone", async () => {
  answers.local_model_status = { ready: false };
  await lookForLocalModel(useDesktopStore.getState().whisperConfig.modelPath);
  await startCall();
  assert.deepEqual(useCall.getState().message, {
    kind: "notice",
    code: "noModel",
  });
  assert.equal(useCall.getState().phase, "idle");
  assert.equal(useDesktopStore.getState().activeView, "meeting");
  answers.local_model_status = { ready: true };
  await followMicrophonePermission({
    query: async () => ({ state: "denied" }) as PermissionStatus,
  });
  await startCall();
  await followMicrophonePermission(undefined);
  assert.equal(useCall.getState().phase, "recording");
  microphone!.onProblem("blocked");
  assert.equal(useCall.getState().micProblem, "blocked");
});

test("a refused start says why", async () => {
  refuse = "A call is already being recorded.";
  await startCall();
  assert.equal(useCall.getState().phase, "idle");
  assert.deepEqual(useCall.getState().message, { kind: "text", text: refuse });
});

test("it asks whether the call is over, and never ends it for that", async () => {
  await startCall();
  const quiet = { ...SILENT_SIDE, heard: true, quietMs: 61_000 };
  events!.onState(state({ you: quiet, others: quiet }));
  assert.equal(useCall.getState().silence, "asking");
  callGoesOn();
  events!.onState(state({ you: quiet, others: quiet }));
  assert.equal(useCall.getState().silence, "goesOn");
  assert.equal(useCall.getState().phase, "recording");
});

test("what is said to Sonolect is no silence, and no dead microphone", async () => {
  await startCall();
  const dead = { ...SILENT_SIDE, heard: true, quietMs: 90_000, deadMs: 90_000 };
  const hears = () => {
    events!.onState(state({ you: dead, others: dead }));
    const { you, others, silence } = useCall.getState();
    return [sideProblem("you", you), sideProblem("others", others), silence];
  };
  useDesktopStore.setState({
    recordingState: "recording",
    dictationSource: "hotkey",
  });
  const [mine, , over] = hears();
  assert.deepEqual([mine, over], [undefined, "no"]);
  // Right after it, the microphone has not been heard again yet.
  useDesktopStore.setState({ recordingState: "idle", dictationSource: "app" });
  assert.equal(hears()[0], undefined);
  assert.ok(useCall.getState().you.quietMs < 1_000);
  // Later it counts again.
  const now = Date.now;
  try {
    Date.now = () => now() + 91_000;
    const [later, , asks] = hears();
    assert.deepEqual([later, asks], ["stopped", "asking"]);
  } finally {
    Date.now = now;
  }
});

test("the clock is not set again for every message", async () => {
  await startCall();
  const { startedAt } = useCall.getState();
  events!.onState(state({ elapsedMs: 200 }));
  assert.equal(useCall.getState().startedAt, startedAt);
  // The computer slept: the call is shorter than the clock on the wall.
  events!.onState(state({ elapsedMs: -30_000 }));
  assert.notEqual(useCall.getState().startedAt, startedAt);
});

test("notes are saved with the call before it ends, and after it", async () => {
  await startCall();
  writeCallNotes("Ask A");
  writeCallNotes("Ask Ada");
  await stopCall();
  assert.deepEqual(
    calls.filter((call) => !call.startsWith("microphone")),
    ["notes 9-1 Ask Ada", "finish 9-1"],
  );
  writeCallNotes("Ask Ada again");
  await keepNotes();
  assert.equal(calls.at(-1), "notes 9-1 Ask Ada again");
  await keepNotes();
  assert.equal(calls.filter((call) => call.startsWith("notes")).length, 2);
});

test("a call that is thrown away leaves nothing, not even its notes", async () => {
  await startCall();
  writeCallNotes("Not this");
  await discardCall();
  assert.equal(useCall.getState().phase, "idle");
  assert.equal(useCall.getState().notes, "");
  await keepNotes();
  assert.deepEqual(calls, ["microphone on", "microphone off", "discard 9-1"]);
});

const deleteEverything = () =>
  deleteAllLocalData(async <T>() => 0 as unknown as T);

test("deleting all data ends the call here too, with its notes", async () => {
  await startCall();
  events!.onHeard({ captureId: "9-1", segments: [heard("you", 0, "Secret.")] });
  writeCallNotes("Not this");
  await deleteEverything();
  const { phase, segments, notes, captureId } = useCall.getState();
  assert.deepEqual([phase, segments, notes, captureId], ["idle", [], "", ""]);
  // The native side ends it: nothing is saved, or thrown away once more.
  await keepNotes();
  assert.deepEqual(calls, ["microphone on", "microphone off"]);
  events!.onHeard({ captureId: "9-1", segments: [heard("you", 0, "Late.")] });
  assert.deepEqual(useCall.getState().segments, []);
});

test("the last words of a call do not come back after all data is gone", async () => {
  for (const end of ["text", "error"]) {
    await startCall();
    wait = true;
    const stopped = stopCall();
    await settle();
    await deleteEverything();
    if (end === "error") result = undefined as never;
    finish!();
    await stopped;
    const { phase, segments, message } = useCall.getState();
    assert.deepEqual([phase, segments, message], ["idle", [], undefined]);
  }
});

test("a call that was about to begin ends when all data is deleted", async () => {
  let begins = () => undefined as void;
  beginning = new Promise((resolve) => (begins = resolve));
  const starting = startCall();
  await settle();
  assert.equal(useCall.getState().phase, "starting");
  await deleteEverything();
  begins();
  await starting;
  assert.equal(useCall.getState().phase, "idle");
  assert.deepEqual(calls, ["discard 9-1"]);
});

test("what is read aloud stops before a call listens", async () => {
  const { pause } = useReaderStore.getState();
  useReaderStore.setState({ pause: () => void calls.push("silence") });
  await startCall();
  useReaderStore.setState({ pause });
  assert.deepEqual(calls, ["silence", "microphone on"]);
});

test("an update waits until the last words of a call are there", async () => {
  assert.equal(mayRestartNow(), true);
  await startCall();
  assert.equal(mayRestartNow(), false);
  wait = true;
  const stopped = stopCall();
  await settle();
  assert.equal(mayRestartNow(), false);
  finish!();
  await stopped;
  assert.equal(mayRestartNow(), true);
});

test("one key starts and stops", async () => {
  toggleCall();
  await settle();
  assert.equal(useCall.getState().phase, "recording");
  toggleCall();
  await settle();
  assert.equal(useCall.getState().phase, "done");
});

test("the reminder is asked for, asks, and never begins by itself", async () => {
  events!.onNoticed("Meetings");
  assert.equal(useCall.getState().noticed, undefined);
  changeDictationSettings({ callReminder: true });
  await settle();
  assert.deepEqual(calls, ["watch true"]);
  events!.onNoticed("Meetings");
  assert.equal(useCall.getState().noticed, "Meetings");
  assert.equal(useCall.getState().phase, "idle");
  changeDictationSettings({ callReminder: false });
  assert.equal(useCall.getState().noticed, undefined);
});

test("a call goes on after the page was loaded again", async () => {
  stop();
  running = {
    captureId: "9-1",
    elapsedMs: 90_000,
    segments: [heard("others", 0, "Hello.")],
    ownNotes: "Ask Ada",
    longestMinutes: 60,
    provider: "groq",
  };
  left = 0;
  stop = startCalls();
  await settle();
  // A dictation of the old page would hold up the text of the call for ever.
  assert.equal(left, 1);
  const { phase, notes, segments, longestMinutes, service } =
    useCall.getState();
  assert.deepEqual(
    [phase, notes, segments.length],
    ["recording", "Ask Ada", 1],
  );
  // As the call was begun, whatever the settings say by now.
  assert.deepEqual([longestMinutes, service], [60, "groq"]);
  assert.equal(calls.at(-1), "microphone on");
});

test("the call does not hear what is said to Sonolect", async () => {
  await startCall();
  await settle();
  const hears = (
    change: Partial<ReturnType<typeof useDesktopStore.getState>>,
  ) => {
    useDesktopStore.setState(change);
    return !microphone!.isAside!();
  };
  assert.ok(hears({ recordingState: "idle", dictationSource: "app" }));
  assert.ok(!hears({ recordingState: "recording", dictationSource: "hotkey" }));
  assert.ok(hears({ recordingState: "uploading" }));
  useDesktopStore.setState({ recordingState: "idle", dictationSource: "app" });
});

test("a start from elsewhere shows the question that waits already", async () => {
  changeDictationSettings({ callAgreementRead: false });
  await startCall();
  useDesktopStore.setState({ activeView: "library" });
  native.length = 0;
  toggleCall();
  await settle();
  assert.equal(useCall.getState().phase, "agreeing");
  assert.equal(useDesktopStore.getState().activeView, "meeting");
  assert.ok(native.includes("bubble_open_main"));
});

test("a double click on the end does not cut the last words off", async (t) => {
  await startCall();
  wait = true;
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const stopped = stopCall();
  await stopWaiting();
  t.mock.timers.tick(WAIT_AT_LEAST_MS - 1);
  await stopWaiting();
  assert.ok(!calls.includes("stop waiting 9-1"));
  t.mock.timers.tick(1);
  assert.equal(useCall.getState().canStopWaiting, true);
  await stopWaiting();
  assert.ok(calls.includes("stop waiting 9-1"));
  finish!();
  await stopped;
});

test("a new limit holds for the call that goes on", async () => {
  await startCall();
  changeDictationSettings({ longestCall: 240 });
  await settle();
  assert.equal(calls.at(-1), "may last 9-1 240");
  assert.equal(useCall.getState().longestMinutes, 240);
  // One that is over already changes nothing: the native side says so.
  holds = 240;
  changeDictationSettings({ longestCall: 30 });
  await settle();
  assert.equal(useCall.getState().longestMinutes, 240);
  await stopCall();
  calls = [];
  changeDictationSettings({ longestCall: 60 });
  await settle();
  assert.deepEqual(calls, []);
});

test("a limit that changes while the call begins holds too", async () => {
  let begins = () => undefined as void;
  beginning = new Promise((resolve) => (begins = resolve));
  const starting = startCall();
  await settle();
  changeDictationSettings({ longestCall: 60 });
  begins();
  await starting;
  await settle();
  assert.equal(useCall.getState().longestMinutes, 60);
});

test("the service both sides go to is known from the first moment", async () => {
  const { preferences } = useProviderStore.getState();
  useProviderStore.setState({
    preferences: { ...preferences, stt: { provider: "groq", model: "one" } },
  });
  useDesktopStore.setState({ privacyLevel: "cloud" });
  answers.provider_key_status = true;
  await startCall();
  useProviderStore.setState({ preferences });
  assert.equal(useCall.getState().service, "groq");
  assert.equal(begun[0]?.provider, "groq");
});

// ── What the library does with it afterwards ─────────────────────────

const inLibrary = (change: Partial<SavedCapture> = {}): SavedCapture => ({
  id: "9-1",
  createdAtMs: 1,
  durationMs: 3_000,
  transcript: "Hello.\nHello!",
  error: null,
  language: "en",
  segments: [heard("others", 0, "Hello."), heard("you", 2_000, "Hello!")],
  ...change,
});

test("notes that were changed in the library are the ones to go on from", async () => {
  await startCall();
  writeCallNotes("Ask Ada");
  await stopCall();
  notesChangedInLibrary("9-1", "Ask Ada, and Grace");
  assert.equal(useCall.getState().notes, "Ask Ada, and Grace");
  notesChangedInLibrary("8-1", "Of another call");
  assert.equal(useCall.getState().notes, "Ask Ada, and Grace");
  // What was not saved yet is older than what the library has now.
  writeCallNotes("Ask");
  notesChangedInLibrary("9-1", "Ask Grace");
  calls = [];
  await keepNotes();
  assert.deepEqual(calls, []);
});

test("a call that is deleted in the library is not shown as saved", async () => {
  await startCall();
  await stopCall();
  // The library has not looked yet: that is no deletion.
  followLibrary([]);
  assert.equal(useCall.getState().library, "awaited");
  followLibrary([inLibrary()]);
  assert.equal(useCall.getState().library, "listed");
  followLibrary([inLibrary({ id: "8-1" })]);
  assert.equal(useCall.getState().library, "deleted");
  // Brought back in time.
  followLibrary([inLibrary()]);
  assert.equal(useCall.getState().library, "listed");
  await startCall();
  assert.equal(useCall.getState().library, "awaited");
});

test("a text that is changed in the library is the one of the page", async () => {
  await startCall();
  await stopCall();
  const { segments } = useCall.getState();
  followLibrary([inLibrary()]);
  // Nothing is drawn again for nothing.
  assert.equal(useCall.getState().segments, segments);
  followLibrary([inLibrary({ segments: [heard("others", 0, "Hello, Ada.")] })]);
  assert.deepEqual(
    useCall.getState().segments.map(({ text }) => text),
    ["Hello, Ada."],
  );
});

test("a text that is missing is not taken for silence", async () => {
  // The words were not waited for, or the service did not answer.
  for (const end of ["error", "problem"]) {
    await startCall();
    const whole = result;
    result =
      end === "error"
        ? (undefined as never)
        : { ...whole, segments: [], problem: "No answer." };
    await stopCall();
    result = whole;
    assert.equal(useCall.getState().phase, "done");
    assert.equal(useCall.getState().incomplete, true, end);
    followLibrary([inLibrary({ segments: [], error: "No answer." })]);
    assert.equal(useCall.getState().incomplete, true);
    // Transcribed again there.
    followLibrary([inLibrary()]);
    const { incomplete, message, segments } = useCall.getState();
    assert.deepEqual(
      [incomplete, message, segments.length],
      [false, undefined, 2],
    );
    closeCall();
  }
  result = { ...result, segments: [] };
  await startCall();
  await stopCall();
  assert.equal(useCall.getState().incomplete, false);
});

// ── The voices of the others ─────────────────────────────────────────

const threeOfThem = [
  heard("others", 0, "Hello."),
  heard("you", 1_000, "Hello!"),
  heard("others", 2_000, "Hi."),
  heard("others", 3_000, "Good."),
];

test("without the model, it offers it with its size", async () => {
  result = { ...result, segments: threeOfThem };
  await startCall();
  await stopCall();
  await settle();
  assert.deepEqual(useCallVoices.getState().current, {
    step: "offer",
    sizeBytes: 28_000_000,
  });
  assert.equal(native.includes("download_speaker_model"), false);
});

test("with the model, the others get names and the user keeps theirs", async () => {
  answers.speaker_model_status = { ready: true, sizeBytes: 1 };
  answers.detect_speakers = [
    { startMs: 0, endMs: 1_000, speaker: 1 },
    { startMs: 1_900, endMs: 3_900, speaker: 2 },
  ];
  result = { ...result, segments: threeOfThem };
  await startCall();
  await stopCall();
  await settle();
  const names = useCall.getState().segments.map(({ speaker }) => speaker);
  assert.equal(names[1], "You");
  assert.notEqual(names[0], names[2]);
  assert.equal(names[2], names[3]);
  assert.ok(!names.includes("Others"));
  assert.deepEqual(useCallVoices.getState().current, {
    step: "found",
    voices: 2,
  });
  assert.equal(saved.length, 1);
  assert.equal(saved[0]!.id, "9-1");
  assert.equal(saved[0]!.transcript, "Hello.\nHello!\nHi. Good.");
});

test("one voice stays the others, and one sentence is not looked at", async () => {
  answers.speaker_model_status = { ready: true, sizeBytes: 1 };
  answers.detect_speakers = [{ startMs: 0, endMs: 9_000, speaker: 1 }];
  result = { ...result, segments: threeOfThem };
  await startCall();
  await stopCall();
  await settle();
  assert.equal(saved.length, 0);
  assert.equal(useCall.getState().segments[0]!.speaker, "Others");
  native.length = 0;
  useCall.setState({ segments: useCall.getState().segments.slice(0, 2) });
  await voicesOfCall("9-1");
  assert.equal(native.includes("detect_speakers"), false);
});

const voices = () => useCallVoices.getState().current;

test("the voices of a call do not stay for the next one", async () => {
  const none: VoicesStep = { step: "none" };
  result = { ...result, segments: threeOfThem };
  await startCall();
  await stopCall();
  await settle();
  assert.equal(voices().step, "offer");
  closeCall();
  assert.deepEqual(voices(), none);

  // The next one ends with an error, or is too short to look at.
  await startCall();
  await stopCall();
  await settle();
  assert.equal(voices().step, "offer");
  await startCall();
  assert.deepEqual(voices(), none);
  result = undefined as never;
  await stopCall();
  await settle();
  assert.deepEqual(voices(), none);
});

test("a detection ends with the call it is about", async () => {
  let turns = (_: unknown) => undefined as void;
  answers.speaker_model_status = { ready: true, sizeBytes: 1 };
  answers.detect_speakers = new Promise((resolve) => (turns = resolve));
  result = { ...result, segments: threeOfThem };
  await startCall();
  await stopCall();
  await settle();
  assert.equal(voices().step, "listening");
  closeCall();
  await settle();
  assert.ok(native.includes("cancel_speaker_detection"));
  // The answer comes all the same.
  turns([{ startMs: 0, endMs: 9_000, speaker: 1 }]);
  await settle();
  assert.deepEqual(voices(), { step: "none" });
});

test("a download that goes on says nothing about the next call", async () => {
  let ends = (_: unknown) => undefined as void;
  answers.download_speaker_model = new Promise((resolve) => (ends = resolve));
  result = { ...result, segments: threeOfThem };
  await startCall();
  await stopCall();
  await settle();
  const downloading = getVoicesModel();
  assert.equal(voices().step, "downloading");
  await startCall();
  assert.deepEqual(voices(), { step: "none" });
  ends({ ready: true, sizeBytes: 1 });
  await downloading;
  assert.deepEqual(voices(), { step: "none" });
  assert.ok(!native.includes("detect_speakers"));
});

test("a paused download of the voices is offered again", async () => {
  answers.speaker_model_status = {
    ready: false,
    sizeBytes: 28,
    partialBytes: 0,
  };
  answers.download_speaker_model = null;
  result = { ...result, segments: threeOfThem };
  await startCall();
  await stopCall();
  await settle();
  assert.deepEqual(voices(), { step: "offer", sizeBytes: 28 });
  answers.speaker_model_status = {
    ready: false,
    sizeBytes: 28,
    partialBytes: 11,
  };
  await getVoicesModel();
  assert.deepEqual(voices(), {
    step: "offer",
    sizeBytes: 28,
    partialBytes: 11,
  });
  assert.ok(!native.includes("detect_speakers"));
});

test("a note that is open in the editor gets the names there", async () => {
  answers.speaker_model_status = { ready: true, sizeBytes: 1 };
  answers.detect_speakers = [
    { startMs: 0, endMs: 1_000, speaker: 1 },
    { startMs: 1_900, endMs: 3_900, speaker: 2 },
  ];
  result = { ...result, segments: threeOfThem };
  await startCall();
  useDesktopStore.getState().openCapture(inLibrary({ segments: threeOfThem }));
  await stopCall();
  await settle();
  // Whatever was typed there is not saved for the user.
  assert.equal(saved.length, 0);
  assert.deepEqual(voices(), { step: "found", voices: 2, inEditor: true });
  const { transcriptSegments, undoTranscriptEdit } = useDesktopStore.getState();
  assert.deepEqual(
    transcriptSegments.map(({ speaker }) => speaker),
    ["Speaker 1", "You", "Speaker 2", "Speaker 2"],
  );
  undoTranscriptEdit();
  assert.equal(
    useDesktopStore.getState().transcriptSegments[0]!.speaker,
    "Others",
  );
});

// ── The calendar ──────────────────────────────────────────────────────

const CALENDAR_MS = Date.UTC(2026, 10, 19, 9, 0);
/** A calendar with an hour for each title, the first one just begun. */
const calendarOf = (...titles: string[]) => {
  const utc = (ms: number) =>
    new Date(ms).toISOString().replace(/[-:]|\.\d+/g, "");
  const from = Date.now() - 60_000;
  return [
    "BEGIN:VCALENDAR",
    ...titles.flatMap((title, index) => [
      "BEGIN:VEVENT",
      `DTSTART:${utc(from - index * 600_000)}`,
      `DTEND:${utc(from + 3_600_000)}`,
      `SUMMARY:${title}`,
      "ATTENDEE;CN=Grace Hopper:mailto:grace@example.com",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ].join("\r\n");
};
const calendar = () => {
  const { chosen, fitting, problem } = useCallCalendar.getState();
  return {
    chosen: chosen?.title,
    fitting: fitting.map(({ title }) => title),
    problem,
  };
};
const NO_EVENT = { chosen: undefined, fitting: [], problem: "" };

test("the start of a call does not wait for the calendar", async () => {
  let read = (_: string) => undefined as void;
  answers.calendar_read = new Promise((resolve) => (read = resolve));
  await startCall();
  assert.equal(useCall.getState().phase, "recording");
  assert.ok(calls.includes("microphone on"));
  assert.deepEqual(calendar(), NO_EVENT);
  read(calendarOf("Plan of the week"));
  await settle();
  assert.deepEqual(calendar(), {
    chosen: "Plan of the week",
    fitting: ["Plan of the week"],
    problem: "",
  });
  assert.deepEqual(useCallCalendar.getState().chosen?.people, ["Grace Hopper"]);
  assert.deepEqual(given, ["9-1 Plan of the week"]);
});

test("without a calendar, or an event in it, nothing is invented", async () => {
  await startCall();
  await settle();
  assert.deepEqual(calendar(), NO_EVENT);
  await stopCall();
  answers.calendar_read = calendarOf();
  await startCall();
  await settle();
  assert.deepEqual(calendar(), NO_EVENT);
  assert.deepEqual(given, []);
});

test("a calendar that cannot be read leaves the call alone", async () => {
  answers.calendar_read = new Error("The calendar did not answer.");
  await startCall();
  await settle();
  assert.equal(useCall.getState().phase, "recording");
  assert.equal(useCall.getState().message, undefined);
  assert.deepEqual(calendar(), {
    ...NO_EVENT,
    problem: "The calendar did not answer.",
  });
  await stopCall();
  assert.equal(useCall.getState().phase, "done");
  // The same for an event that could not be kept.
  answers.calendar_read = calendarOf("Lunch");
  answers.call_event = new Error("The disk is full.");
  await startCall();
  await settle();
  assert.deepEqual(calendar(), {
    chosen: undefined,
    fitting: ["Lunch"],
    problem: "The disk is full.",
  });
});

test("the closest event is taken, and the user can take another or none", async () => {
  answers.calendar_read = calendarOf("Plan", "Lunch");
  await startCall();
  await settle();
  const { fitting } = useCallCalendar.getState();
  assert.deepEqual(calendar().fitting, ["Plan", "Lunch"]);
  assert.equal(calendar().chosen, "Plan");
  await chooseEvent(fitting[1]);
  assert.equal(calendar().chosen, "Lunch");
  await chooseEvent(undefined);
  assert.equal(calendar().chosen, undefined);
  // It can be taken again, also once the call is over: the library then
  // shows its title.
  await stopCall();
  const { version } = useNotesChanged.getState();
  await chooseEvent(fitting[0]);
  assert.equal(calendar().chosen, "Plan");
  assert.equal(useNotesChanged.getState().version, version + 1);
  assert.deepEqual(given, [
    "9-1 Plan",
    "9-1 Lunch",
    "9-1 undefined",
    "9-1 Plan",
  ]);
  // A choice that cannot be kept is taken back, and said.
  answers.call_event = new Error("The disk is full.");
  await chooseEvent(undefined);
  assert.equal(calendar().chosen, "Plan");
  assert.equal(calendar().problem, "The disk is full.");
  closeCall();
  assert.deepEqual(calendar(), NO_EVENT);
});

test("choices are kept in the order they were made", async () => {
  answers.calendar_read = calendarOf("Plan", "Lunch");
  await startCall();
  await settle();
  let first = (_: unknown) => undefined as void;
  answers.call_event = new Promise((resolve) => (first = resolve));
  const { fitting } = useCallCalendar.getState();
  const both = [chooseEvent(fitting[1]), chooseEvent(undefined)];
  await settle();
  assert.deepEqual(given, ["9-1 Plan", "9-1 Lunch"]);
  first(null);
  await Promise.all(both);
  assert.deepEqual(given.slice(2), ["9-1 undefined"]);
  assert.equal(calendar().chosen, undefined);
});

test("a call that is gone while the calendar is read gets nothing", async () => {
  let read = (_: string) => undefined as void;
  answers.calendar_read = new Promise((resolve) => (read = resolve));
  await startCall();
  await deleteAllLocalData(async () => 0 as never, undefined);
  read(calendarOf("Plan"));
  await settle();
  assert.deepEqual(calendar(), NO_EVENT);
  assert.deepEqual(given, []);
  // Neither does the one after it get the event of the one before.
  answers.calendar_read = new Promise((resolve) => (read = resolve));
  await startCall();
  await discardCall();
  answers.calendar_read = null;
  await startCall();
  read(calendarOf("Plan"));
  await settle();
  assert.deepEqual(calendar(), NO_EVENT);
  assert.deepEqual(given, []);
  await discardCall();
  // The same when it goes while its event is looked for.
  let found = () => undefined as void;
  CalendarWorker.busy = new Promise((resolve) => (found = resolve));
  answers.calendar_read = calendarOf("Plan");
  await startCall();
  await settle();
  await discardCall();
  found();
  await settle();
  CalendarWorker.busy = undefined;
  assert.deepEqual(calendar(), NO_EVENT);
  assert.deepEqual(given, []);
});

test("after the page was loaded again, a call keeps the event it has", async () => {
  const going = (event: CalendarEvent | null) => ({
    captureId: "7-1",
    elapsedMs: 5_000,
    segments: [],
    longestMinutes: 120,
    event,
  });
  const plan = {
    title: "Plan",
    startMs: CALENDAR_MS,
    endMs: CALENDAR_MS + 1,
    people: ["Ada Lovelace"],
  };
  stop();
  answers.calendar_read = calendarOf("Lunch");
  running = going(plan);
  stop = startCalls();
  await settle();
  assert.deepEqual(calendar(), {
    chosen: "Plan",
    fitting: ["Plan", "Lunch"],
    problem: "",
  });
  await discardCall();
  // The user had taken it away: it does not come back by itself.
  stop();
  running = going(null);
  stop = startCalls();
  await settle();
  assert.deepEqual(calendar(), {
    chosen: undefined,
    fitting: ["Lunch"],
    problem: "",
  });
  assert.deepEqual(given, []);
});

test("a voice of the others gets the name that the user gives it", async () => {
  await startCall();
  await stopCall();
  await nameVoice("Others", "  Grace Hopper ");
  assert.deepEqual(
    (saved[0]!.segments as { speaker: string }[]).map(({ speaker }) => speaker),
    ["Grace Hopper", "You"],
  );
  assert.equal(useCall.getState().segments[0]!.speaker, "Grace Hopper");
  // The side of the user is not one of them, and no name is no change.
  await nameVoice("You", "Ada Lovelace");
  await nameVoice("Grace Hopper", " ");
  assert.equal(useCall.getState().segments[1]!.speaker, "You");
  assert.equal(useCall.getState().segments[0]!.speaker, "Grace Hopper");
});

test("two names given one right after the other are both kept", async () => {
  const names = () =>
    (saved.at(-1)!.segments as { speaker: string }[]).map(
      ({ speaker }) => speaker,
    );
  result.segments = [
    { ...heard("others", 0, "Hello."), speaker: "Speaker 1" },
    { ...heard("others", 2_000, "Hi!"), speaker: "Speaker 2" },
  ];
  await startCall();
  await stopCall();
  await Promise.all([
    nameVoice("Speaker 1", "Ada Lovelace"),
    nameVoice("Speaker 2", "Grace Hopper"),
  ]);
  assert.deepEqual(names(), ["Ada Lovelace", "Grace Hopper"]);
  // Also when the page shows another call before the second one is saved.
  const both = [
    nameVoice("Ada Lovelace", "Speaker 1"),
    nameVoice("Grace Hopper", "Speaker 2"),
  ];
  closeCall();
  await Promise.all(both);
  assert.deepEqual(names(), ["Speaker 1", "Speaker 2"]);
  assert.deepEqual(useCall.getState().segments, []);
});

test("a name corrected before it is saved is the corrected one", async () => {
  result.segments = [
    { ...heard("others", 0, "Hello."), speaker: "Speaker 1" },
    { ...heard("others", 2_000, "Hi!"), speaker: "Speaker 2" },
    { ...heard("others", 4_000, "Shall we begin?"), speaker: "Speaker 1" },
  ];
  await startCall();
  await stopCall();
  // The page shows the old name until the first one is saved.
  await Promise.all([
    nameVoice("Speaker 1", "Ada"),
    nameVoice("Speaker 2", "Ada"),
    nameVoice("Speaker 1", "Ada Lovelace"),
  ]);
  const names = ["Ada Lovelace", "Ada", "Ada Lovelace"];
  assert.deepEqual(
    (saved.at(-1)!.segments as { speaker: string }[]).map(
      ({ speaker }) => speaker,
    ),
    names,
  );
  assert.deepEqual(
    useCall.getState().segments.map(({ speaker }) => speaker),
    names,
  );
});

test("a name that could not be saved does not hold up the next one", async () => {
  await startCall();
  await stopCall();
  answers.update_local_capture = new Error("The disk is full.");
  const first = nameVoice("Others", "Ada Lovelace");
  await assert.rejects(first);
  delete answers.update_local_capture;
  await nameVoice("Others", "Grace Hopper");
  assert.equal(useCall.getState().segments[0]!.speaker, "Grace Hopper");
});
