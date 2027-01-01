import { strict as assert } from "node:assert";
import { after, before, beforeEach, describe, it, mock } from "node:test";
import { noteAnswer, useAnswerPace } from "./answerPace";
import {
  askAboutText,
  askByVoice,
  assistant,
  openAssistant,
  startAssistantBridge,
} from "./assistantBridge";
import {
  insertOf,
  parseAssistantAction,
  turnsAsShown,
  type AssistantView,
} from "./assistantWindow";
import type { AssistantTurn } from "./assistant";
import type { DictationPlace } from "./appText";
import { showNotice, useDictationNotice } from "./dictationNotices";
import { useDictationSettings } from "./dictationSettings";
import { deleteAllLocalData } from "./privacyControls";
import { questionPlace } from "./questionField";
import { useScratchpad } from "./scratchpad";
import { useDesktopStore, type RecordingState } from "./store/appStore";
import { NotesDesk } from "./testing/notesDesk";
import type { ChatReply } from "./textEngine";

/** The native side: a selection, a model that answers, and windows. */
const calls: { command: string; args: Record<string, unknown> }[] = [];
const callbacks = new Map<number, (value: unknown) => void>();
const listeners = new Map<string, number>();
const views: AssistantView[] = [];
let nextId = 1;
let selected = "";
/** Why the selection cannot be read. */
let unreadable = "";
let kind = "app";
/** Commands that fail, and one whose answer waits for `release`. */
const failing = new Set<string>();
let held = "";
let release: () => void = () => undefined;
let inFront = false;
let modelOnline = false;
let sees: boolean | undefined;
let picturesTaken = 0;
let engineAddress = "";
let pasted: Record<string, unknown> = {};
let answer: (tell: (event: unknown) => void) => ChatReply | Promise<ChatReply>;

const said = (text: string): ChatReply => ({
  text,
  complete: true,
  calls: [],
  withoutTools: false,
});
const NOTES = { id: 7, window: 7, app: { exe: "notes.exe", name: "Notes" } };

const desk = new NotesDesk();

const tauri = {
  transformCallback(callback: (value: unknown) => void) {
    callbacks.set(nextId, callback);
    return nextId++;
  },
  unregisterCallback: (id: number) => void callbacks.delete(id),
  async invoke(command: string, args: Record<string, unknown> = {}) {
    if (command === "plugin:event|listen") {
      listeners.set(String(args.event), Number(args.handler));
      return Number(args.handler);
    }
    if (failing.has(command)) throw new Error(`${command} failed.`);
    if (command === held)
      await new Promise<void>((resolve) => (release = resolve));
    if (command === "plugin:event|emit_to") {
      views.push(args.payload as AssistantView);
      return undefined;
    }
    if (command.startsWith("plugin:")) return undefined;
    calls.push({ command, args });
    switch (command) {
      case "assistant_in_front":
        return inFront;
      case "dictation_target_remember":
        return { ...NOTES, app: { ...NOTES.app, kind } };
      case "read_selection":
        if (unreadable) throw new Error(unreadable);
        return { text: selected, app: NOTES.app, target: 8 };
      case "text_engine_status":
        return {
          running: true,
          installed: true,
          address: engineAddress,
          unencrypted: false,
          models: [{ id: "ada-3b", online: modelOnline, sees }],
        };
      case "text_engine_chat": {
        const { id } = args.onEvent as { id: number };
        let index = 0;
        return await answer((message) =>
          callbacks.get(id)?.({ index: index++, message }),
        );
      }
      case "screen_picture_take":
        return {
          id: (picturesTaken += 1),
          what: args.what,
          tokens: 1900,
          target: args.target ?? 9,
          app: NOTES.app,
        };
      case "insert_text_into_active_app":
        return { ok: true, method: "native-insert", status: "", ...pasted };
      case "list_notes":
      case "save_note":
      case "delete_note":
        return desk.answer(command, args);
      default:
        return undefined;
    }
  },
};

const settle = async () => {
  for (let round = 0; round < 6; round += 1)
    await new Promise((resolve) => setTimeout(resolve, 5));
};
const shown = async () => {
  await new Promise((resolve) => setTimeout(resolve, 100));
  const view = views.at(-1);
  assert.ok(view);
  return view;
};
const count = (command: string) =>
  calls.filter((call) => call.command === command).length;
const press = async (action: unknown) => {
  const id = listeners.get("sonolect://assistant/action")!;
  callbacks.get(id)!({ event: "", id, payload: action });
  await settle();
};

const original = useDesktopStore.getState();
const asked: string[] = [];
let place: DictationPlace | undefined;
let focused = false;

function capture(recordingState: RecordingState, dictationAsks = false) {
  useDesktopStore.setState({
    recordingState,
    dictationAsks,
    dictationSource: "hotkey",
    dictationOutcome: undefined,
    queuedCapture: undefined,
    queuedAsks: false,
    startCancelled: false,
  });
}
/** What the store does once a question was understood. */
async function speak(question: string) {
  capture("idle");
  place!.ask!(question);
  await settle();
}

describe("the assistant and its window", () => {
  const globals = globalThis as unknown as Record<string, unknown>;
  let stop: () => void = () => undefined;

  before(async () => {
    globals.window = globalThis;
    globals.document = { hasFocus: () => focused };
    globals.__TAURI_INTERNALS__ = tauri;
    globals.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener: () => undefined,
    };
    useDesktopStore.setState({
      startVoiceCapture: async (source, _hold, where) => {
        asked.push(`start ${source}`);
        place = where;
        capture("recording", Boolean(where?.ask));
        // As the store does once the microphone is asked for.
        where?.warm?.();
      },
      stopVoiceCapture: () => void asked.push("stop"),
      cancelVoiceCapture: (options) =>
        void asked.push(`cancel ${options?.undo === false ? "for good" : ""}`),
      queueCapture: (source, options) => {
        asked.push(`queue ${source}`);
        if (!source) return;
        place = options?.place;
        // Behind a recording of the Studio nothing waits.
        if (useDesktopStore.getState().dictationSource === "app") return;
        useDesktopStore.setState({
          queuedCapture: source,
          queuedAsks: Boolean(place?.ask),
          queuedEnded: false,
        });
      },
      finishQueuedCapture: () => void asked.push("finish queued"),
      setActiveView: (view) => void asked.push(`view ${view}`),
    });
    stop = startAssistantBridge();
    await settle();
  });

  after(async () => {
    stop();
    useDesktopStore.setState(original);
    useDictationSettings.setState({ textModel: "", textSource: "ollama" });
    await settle();
    for (const name of [
      "window",
      "document",
      "__TAURI_INTERNALS__",
      "__TAURI_EVENT_PLUGIN_INTERNALS__",
    ])
      delete globals[name];
  });

  beforeEach(async () => {
    await press({ do: "close" });
    capture("idle");
    useDictationSettings.setState({
      textModel: "ada-3b",
      textSource: "ollama",
      assistantReads: false,
      assistantAdds: false,
      assistantSees: false,
    });
    sees = undefined;
    picturesTaken = 0;
    selected = unreadable = held = "";
    kind = "app";
    failing.clear();
    inFront = modelOnline = focused = false;
    engineAddress = "http://127.0.0.1:11434";
    pasted = {};
    answer = () => said("Four.");
    await settle();
    calls.length = asked.length = views.length = 0;
    place = undefined;
  });

  it("asks what was spoken about what was selected, and puts the answer there", async () => {
    selected = "Two and too";
    await askByVoice();
    assert.deepEqual(asked, ["start hotkey"]);
    assert.equal(count("assistant_show"), 0, "nothing covers the app yet");
    // It is read right away: later, something else may be in front.
    await settle();
    assert.equal(count("read_selection"), 1);
    // The model gets ready while the user speaks.
    assert.equal(count("text_engine_run"), 1);

    await speak("Correct this.");
    const { turns } = await shown();
    assert.equal(turns.length, 1);
    const [turn] = turns;
    assert.equal(turn!.question, "Correct this.");
    assert.equal(turn!.answer, "Four.");
    assert.equal(turn!.insert, "selection");
    assert.deepEqual(turn!.selection, {
      text: "Two and too",
      app: "Notes",
      cut: false,
    });
    assert.deepEqual(turn!.from, { place: "here", name: "" });
    assert.equal(
      calls.find(({ command }) => command === "assistant_show")?.args.focus,
      true,
    );
    assert.equal(count("insert_text_into_active_app"), 0, "not by itself");

    await press({ do: "insert", turn: turn!.id });
    const paste = calls.find(
      ({ command }) => command === "insert_text_into_active_app",
    )!.args;
    assert.equal(paste.text, "Four.");
    assert.equal(paste.pressEnter, false);
    assert.equal((paste.options as { target: number }).target, 8);
    assert.equal(count("assistant_hide"), 1);
    assert.deepEqual(assistant.store.getState().turns, [], "nothing is left");
  });

  const args = (command: string) =>
    calls.filter((call) => call.command === command).map((call) => call.args);
  const lastPicture = () =>
    (
      args("text_engine_chat").at(-1)!.request as {
        messages: { picture?: number }[];
      }
    ).messages.at(-1)!.picture;

  it("shows a picture before it is sent, and forgets the ones of no use", async () => {
    openAssistant();
    await press({ do: "picture", what: "window" });
    const { picture, turns } = await shown();
    assert.deepEqual(picture, {
      id: 1,
      what: "window",
      app: "Notes",
      goesTo: { place: "here", name: "" },
      blind: false,
    });
    assert.equal(turns.length + count("text_engine_chat"), 0);

    // The screen is the one that this window is on.
    await press({ do: "picture", what: "screen", same: true });
    assert.deepEqual(args("screen_picture_take"), [
      { what: "window", target: undefined, byItself: false },
      { what: "screen", target: 9, byItself: false },
    ]);
    assert.deepEqual(args("screen_picture_forget").at(-1), { ids: [1] });
    await press({ do: "ask", question: "What is this?" });
    assert.equal(lastPicture(), 2);
    const { turns: asked, picture: next } = await shown();
    assert.equal(asked[0]!.picture!.id, 2);
    assert.equal(next, undefined);

    // One that is left out again takes nothing else with it. The button looks
    // for the window in front anew.
    await press({ do: "picture", what: "window" });
    await press({ do: "picture", what: "window" });
    assert.equal(args("screen_picture_take").at(-1)!.target, undefined);
    await press({ do: "picture", what: "none" });
    assert.equal((await shown()).picture, undefined);
    assert.deepEqual(args("screen_picture_forget").at(-1), { ids: [4] });
    await press({ do: "close" });
    assert.deepEqual(args("screen_picture_forget").at(-1), { ids: null });
  });

  it("says why there is no picture, and when the model sees none", async () => {
    openAssistant();
    failing.add("screen_picture_take");
    await press({ do: "picture", what: "window" });
    const failed = await shown();
    assert.match(failed.pictureTrouble, /screen_picture_take failed/);
    assert.deepEqual([failed.takes, failed.picture], [false, undefined]);

    failing.clear();
    sees = false;
    await press({ do: "picture", what: "window" });
    const blind = await shown();
    assert.deepEqual([blind.picture!.blind, blind.pictureTrouble], [true, ""]);
    await press({ do: "ask", question: "What is this?" });
    assert.equal((await shown()).turns[0]!.fault, "blind");
    assert.equal(count("text_engine_chat"), 0);
  });

  it("says anew where a picture goes when another model is chosen", async () => {
    openAssistant();
    await press({ do: "picture", what: "window" });
    assert.equal((await shown()).picture!.goesTo!.place, "here");
    modelOnline = true;
    useDictationSettings.setState({ textModel: "ada-3b:cloud" });
    useDictationSettings.setState({ textModel: "ada-3b" });
    await settle();
    assert.equal((await shown()).picture!.goesTo!.place, "online");
    await press({ do: "ask", question: "What is this?" });
    assert.equal(lastPicture(), 1);
    assert.equal(
      (args("text_engine_chat").at(-1)!.request as { stays: boolean }).stays,
      false,
    );
  });

  it("has its picture also when another model was chosen while it was taken", async () => {
    openAssistant();
    held = "screen_picture_take";
    await press({ do: "picture", what: "window" });
    modelOnline = true;
    useDictationSettings.setState({ textModel: "ada-3b:cloud" });
    useDictationSettings.setState({ textModel: "ada-3b" });
    release();
    await settle();
    const { takes, picture } = await shown();
    assert.equal(takes, false);
    assert.equal(picture!.goesTo!.place, "online");
  });

  it("forgets a picture that comes after the window was closed", async () => {
    openAssistant();
    held = "screen_picture_take";
    await press({ do: "picture", what: "window" });
    assert.equal((await shown()).takes, true);
    await press({ do: "close" });
    release();
    await settle();
    assert.equal((await shown()).picture, undefined);
    assert.deepEqual(args("screen_picture_forget").at(-1), { ids: [1] });
  });

  it("forgets a picture that nobody asks about, and no other", async () => {
    const soon = async () => {
      for (let round = 0; round < 40; round += 1)
        await new Promise((resolve) => setImmediate(resolve));
    };
    openAssistant();
    await settle();
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      void press({ do: "picture", what: "window" });
      await soon();
      void press({ do: "ask", question: "What is this?" });
      await soon();
      void press({ do: "picture", what: "window" });
      await soon();
      mock.timers.tick(14 * 60_000);
      assert.equal(count("screen_picture_forget"), 0);
      mock.timers.tick(60_000);
      await soon();
      // The first one belongs to a question.
      assert.deepEqual(args("screen_picture_forget"), [{ ids: [2] }]);
      mock.timers.tick(60 * 60_000);
      assert.equal(count("screen_picture_forget"), 1);
    } finally {
      mock.timers.reset();
    }
  });

  it("keeps one picture at most for questions that were cancelled", async () => {
    useDictationSettings.setState({ assistantSees: true });
    await askByVoice();
    await speak("What is this?");
    // Asked about: it stays, however many follow.
    for (const taken of [2, 3, 4]) {
      await askByVoice();
      await settle();
      assert.equal(count("screen_picture_take"), taken);
      capture("idle");
    }
    assert.deepEqual(args("screen_picture_forget"), [
      { ids: [2] },
      { ids: [3] },
    ]);

    // The question before it is still transcribed, and needs its picture.
    await askByVoice();
    capture("uploading");
    await askByVoice();
    await settle();
    assert.equal(count("screen_picture_take"), 6);
    assert.deepEqual(args("screen_picture_forget").at(-1), { ids: [4] });
  });

  it("takes a picture for a spoken question only if the user wants that", async () => {
    await askByVoice();
    await speak("What is this?");
    assert.equal(count("screen_picture_take"), 0);

    useDictationSettings.setState({ assistantSees: true });
    await press({ do: "close" });
    await askByVoice();
    await settle();
    // While the user speaks: later, something else may be in front.
    assert.deepEqual(args("screen_picture_take"), [
      { what: "window", target: 7, byItself: true },
    ]);
    await speak("What is this?");
    assert.equal(lastPicture(), 1);
    assert.equal(
      (args("text_engine_chat").at(-1)!.request as { stays: boolean }).stays,
      true,
    );

    // A marked text says what the question is about.
    await press({ do: "close" });
    selected = "Two and too";
    await askByVoice();
    await speak("Correct this.");
    assert.equal(count("screen_picture_take"), 1);

    // The desktop itself is no app.
    await press({ do: "close" });
    selected = "";
    kind = "shell";
    await askByVoice();
    await speak("What is this?");
    assert.equal(count("screen_picture_take"), 1);
    assert.equal((await shown()).turns[0]!.unseen, undefined);
  });

  it("takes no picture once the window was closed", async () => {
    useDictationSettings.setState({ assistantSees: true });
    held = "read_selection";
    await askByVoice();
    await settle();
    await press({ do: "close" });
    held = "";
    release();
    await settle();
    assert.equal(count("screen_picture_take"), 0);
  });

  it("sends no picture elsewhere that nobody has looked at", async () => {
    useDictationSettings.setState({ assistantSees: true });
    modelOnline = true;
    await askByVoice();
    await speak("What is this?");
    assert.equal(lastPicture(), undefined);
    assert.equal((await shown()).turns[0]!.unseen, "elsewhere");
    // Nor is it kept for a question to another model later on.
    assert.deepEqual(args("screen_picture_forget").at(-1), { ids: [1] });
    await press({ do: "close" });

    modelOnline = false;
    failing.add("screen_picture_take");
    await askByVoice();
    await speak("What is this?");
    assert.equal((await shown()).turns[0]!.unseen, "failed");
    assert.equal((await shown()).turns[0]!.answer, "Four.");
  });

  it("stops with the second press, and leaves every other recording alone", async () => {
    await askByVoice();
    await askByVoice();
    assert.deepEqual(asked, ["start hotkey", "stop"]);

    asked.length = 0;
    capture("recording");
    await askByVoice();
    assert.deepEqual(asked, []);
    await settle();
    // Something can be typed meanwhile.
    assert.equal(count("assistant_show"), 1);

    capture("uploading");
    calls.length = 0;
    await askByVoice();
    assert.deepEqual(asked, ["queue hotkey"]);
    // The last dictation is about to be pasted: nothing else is copied now.
    assert.equal(count("read_selection"), 0);
    // It needs the text model first: this one gets ready with its question.
    await settle();
    assert.equal(count("text_engine_run"), 0);
    // It listens already, and says so.
    openAssistant();
    assert.equal((await shown()).hearing, "listening");
    await askByVoice();
    assert.deepEqual(asked, ["queue hotkey", "finish queued"]);
    useDesktopStore.setState({ queuedEnded: true });
    assert.equal((await shown()).hearing, "transcribing");
    // Its turn has come.
    place!.warm!();
    await settle();
    assert.equal(count("text_engine_run"), 1);

    asked.length = 0;
    useDesktopStore.setState({ queuedAsks: false });
    await askByVoice();
    assert.deepEqual(asked, [], "a dictation that waits is one");
    assert.equal(
      (await shown()).trouble,
      "Sonolect is busy with another recording. You can type your question.",
    );
  });

  it("says that a question can be typed while the Studio has the microphone", async () => {
    capture("uploading");
    useDesktopStore.setState({ dictationSource: "app" });
    await askByVoice();
    await settle();
    assert.equal(count("assistant_show"), 1);
    assert.equal(count("text_engine_run"), 0, "there is no question yet");
    assert.match((await shown()).trouble, /You can type your question\.$/);
    // It is answered right away: that recording needs no text model soon.
    await press({ do: "ask", question: "Two and two?" });
    const { trouble, turns } = await shown();
    assert.equal(turns[0]!.answer, "Four.");
    assert.equal(trouble, "");
    // One for another app comes first.
    capture("recording");
    await press({ do: "ask", question: "And three?" });
    assert.equal((await shown()).turns[1]!.phase, "waiting");
    capture("idle");
    await settle();
    assert.equal((await shown()).turns[1]!.answer, "Four.");
  });

  it("says why a question did not come", async () => {
    openAssistant();
    capture("error", true);
    useDesktopStore.setState({ voiceError: "The engine stopped." });
    assert.equal((await shown()).trouble, "The engine stopped.");
    // Nothing was heard, and the bubble knows why.
    capture("completed", true);
    useDesktopStore.setState({ dictationOutcome: { kind: "empty" } });
    const nothing = (await shown()).trouble;
    assert.ok(nothing);
    showNotice("micMissing");
    assert.notEqual((await shown()).trouble, nothing);
    useDictationNotice.setState({ notice: undefined });
    // The next question is typed, and it is no news any more.
    await press({ do: "ask", question: "Two and two?" });
    assert.equal((await shown()).trouble, "");
    // What went wrong with a dictation is said by the bubble alone.
    capture("error");
    assert.equal((await shown()).trouble, "");
  });

  it("says that a part of the question was not understood", async () => {
    await askByVoice();
    capture("idle");
    place!.ask!("Two and", true);
    await settle();
    assert.equal((await shown()).turns[0]!.partly, true);
  });

  it("takes a dictation in its own field as a further question", async () => {
    openAssistant();
    await press({ do: "ask", question: "What is a sonnet?" });
    assert.equal(questionPlace(), undefined);
    await press({ do: "writing", on: true });
    questionPlace()!.ask!("And an ode?");
    await settle();
    const { turns } = await shown();
    assert.deepEqual(
      turns.map(({ question, begins }) => `${question} ${begins}`),
      ["What is a sonnet? false", "And an ode? false"],
    );
    await press({ do: "writing", on: false });
    assert.equal(questionPlace(), undefined);
    await press({ do: "writing", on: true });
    await press({ do: "close" });
    assert.equal(questionPlace(), undefined, "the field is gone");
  });

  it("starts once while it looks which window is in front", async () => {
    openAssistant();
    await settle();
    await Promise.all([askByVoice(), askByVoice()]);
    assert.deepEqual(asked, ["start hotkey"]);
  });

  it("says that there is no model instead of listening", async () => {
    useDictationSettings.setState({ textModel: "" });
    await askByVoice();
    assert.deepEqual(asked, []);
    assert.equal((await shown()).obstacle, "noModel");
    await press({ do: "settings" });
    assert.deepEqual(asked, ["view settings"]);
    assert.equal(count("bubble_open_main"), 1);
    assert.equal(count("assistant_hide"), 1);
  });

  it("says where the model runs", async () => {
    const place = async () => {
      openAssistant();
      await press({ do: "ask", question: "How are you?" });
      return (await shown()).turns.at(-1)!.from;
    };
    assert.deepEqual(await place(), { place: "here", name: "" });
    // Another computer, whose models Ollama lists as its own.
    engineAddress = "http://192.168.1.20:11434";
    assert.deepEqual(await place(), { place: "server", name: "192.168.1.20" });
    // Ollama is here, and the model is not.
    engineAddress = "http://127.0.0.1:11434";
    modelOnline = true;
    assert.deepEqual(await place(), { place: "online", name: "Ollama" });
  });

  it("asks no online model while Local only is on", async () => {
    useDictationSettings.setState({ textSource: "openrouter" });
    useDesktopStore.setState({ privacyLevel: "local" });
    openAssistant();
    assert.equal((await shown()).obstacle, "onlyLocal");
    await press({ do: "ask", question: "How are you?" });
    const { turns } = await shown();
    assert.equal(turns[0]!.fault, "onlyLocal");
    assert.equal(count("text_engine_run") + count("text_engine_chat"), 0);
  });

  it("goes on with the same text when it is asked in its own window", async () => {
    selected = "A long letter.";
    await askByVoice();
    await speak("Make it shorter.");
    inFront = true;
    calls.length = 0;
    await askByVoice();
    await speak("Shorter still.");
    assert.equal(count("read_selection"), 0);
    const { turns } = await shown();
    assert.equal(turns.length, 2);
    assert.equal(turns[1]!.begins, false);
    assert.equal(turns[1]!.insert, "selection");

    // From another app it is something new.
    inFront = false;
    selected = "";
    await askByVoice();
    await speak("What is a sonnet?");
    const { turns: all } = await shown();
    assert.equal(all[2]!.begins, true);
    assert.equal(all[2]!.selection, undefined);
    assert.equal(all[2]!.insert, "cursor");
  });

  it("has nowhere to insert when it is asked in Sonolect", async () => {
    focused = true;
    await askByVoice();
    await speak("What is a sonnet?");
    assert.equal(count("dictation_target_remember"), 0);
    assert.equal((await shown()).turns[0]!.insert, "none");
  });

  it("replaces nothing that nobody has read", async () => {
    // A dictation is about to be pasted, or this app gives nothing away.
    unreadable = "This window has administrator rights.";
    await askByVoice();
    await speak("What does this mean?");
    const [turn] = (await shown()).turns;
    assert.equal(turn!.notRead, true);
    assert.equal(turn!.insert, "cursor");
    const insert = async () => {
      calls.length = 0;
      await press({ do: "insert", turn: turn!.id });
      const { notice } = await shown();
      assert.equal(count("assistant_hide"), notice ? 0 : 1);
      return `${notice?.text} ${count("copy_text")} ${count("insert_text_into_active_app")}`;
    };
    assert.match(await insert(), /could not see what is selected.* 1 0$/);
    unreadable = "target-gone";
    assert.match(
      await insert(),
      /The window you dictated into is closed.* 1 0$/,
    );
    unreadable = "";
    selected = "Something";
    assert.match(await insert(), /it would be replaced.* 1 0$/);
    const { args } = calls.find(({ command }) => command === "read_selection")!;
    assert.equal(args.target, 7, "in the window it was asked in");
    selected = "";
    assert.equal(await insert(), "undefined 0 1");
  });

  it("asks for no selection where nothing can be replaced", async () => {
    unreadable = "A selection in a terminal cannot be changed.";
    kind = "terminal";
    await askByVoice();
    await speak("Which command?");
    const [turn] = (await shown()).turns;
    assert.equal(turn!.notRead, false);
    calls.length = 0;
    await press({ do: "insert", turn: turn!.id });
    assert.equal(count("read_selection"), 0);
    assert.equal(count("insert_text_into_active_app"), 1);
  });

  it("reads the selection although a start before was taken back", async () => {
    capture("requesting-permission");
    useDesktopStore.setState({ startCancelled: true });
    selected = "Two and too";
    await askByVoice();
    await settle();
    assert.equal(count("read_selection"), 1);
  });

  it("replaces only what the question was about", async () => {
    selected = "Two and too";
    await askByVoice();
    await speak("Correct this.");
    selected = "Another text";
    const { id } = assistant.store.getState().turns[0]!;
    await press({ do: "insert", turn: id });
    const { notice } = await shown();
    assert.match(notice!.text!, /something else is selected there now/);
    assert.equal(count("insert_text_into_active_app"), 0);
    assert.equal(count("copy_text"), 1);
    // Neither: it is kept nowhere, and the window says so.
    failing.add("copy_text");
    await press({ do: "insert", turn: id });
    const problem = (await shown()).notice!.text;
    assert.match(problem!, /could not be pasted or copied/);
    selected = "Two and too";
    failing.add("insert_text_into_active_app");
    await press({ do: "insert", turn: id });
    assert.equal((await shown()).notice!.text, problem);
  });

  it("pastes and saves an answer once, however often it is pressed", async () => {
    await askByVoice();
    await speak("Two and two?");
    const { id } = assistant.store.getState().turns[0]!;
    held = "insert_text_into_active_app";
    await press({ do: "insert", turn: id });
    assert.equal((await shown()).works, true);
    await press({ do: "insert", turn: id });
    await press({ do: "save", turn: id });
    release();
    await settle();
    assert.equal(count("insert_text_into_active_app"), 1);
    assert.equal(count("save_note"), 0);

    openAssistant();
    await press({ do: "ask", question: "Two and two?" });
    assert.equal((await shown()).works, false);
    const again = assistant.store.getState().turns[0]!.id;
    const saved = () =>
      useScratchpad.getState().notes.filter(({ text }) => text === "Four.");
    const before = saved().length;
    failing.add("save_note");
    await press({ do: "save", turn: again });
    await press({ do: "save", turn: again });
    assert.equal((await shown()).notice?.kind, "problem");
    assert.equal(saved().length, before, "nothing that is not saved");
    failing.clear();
    await press({ do: "save", turn: again });
    await press({ do: "save", turn: again });
    assert.equal((await shown()).notice?.kind, "saved");
    assert.equal(saved().length, before + 1);
    // Deleted meanwhile, it is a new one again.
    useScratchpad.getState().remove(saved()[0]!.id);
    await press({ do: "save", turn: again });
    assert.equal(saved().length, before + 1);
  });

  it("says so when the answer could only be copied", async () => {
    await askByVoice();
    await speak("Two and two?");
    pasted = { ok: false, method: "clipboard-only", reason: "target-gone" };
    const { id } = assistant.store.getState().turns[0]!;
    await press({ do: "insert", turn: id });
    const { notice, turns } = await shown();
    assert.equal(notice?.kind, "problem");
    assert.ok(notice?.text);
    assert.equal(turns.length, 1, "the answer is still there");
    assert.equal(count("assistant_hide"), 0);
  });

  it("says which word of the dictionary a Yes would change", async () => {
    useDictationSettings.setState({ assistantAdds: true });
    useDesktopStore.setState({
      dictionaryEntries: [
        { id: "1", spoken: "ada", replacement: "Ada", heard: ["aida"] },
      ],
    });
    const words = [
      { correct: "Aida", wrong: "aida" },
      { correct: "Ada", wrong: "adah" },
      { correct: "Lovelace" },
    ];
    answer = () => ({
      ...said(""),
      calls: words.map((given, id) => ({
        id: String(id),
        name: "add_word",
        arguments: JSON.stringify(given),
      })),
    });
    openAssistant();
    await press({ do: "ask", question: "Learn these." });
    const [turn] = (await shown()).turns;
    const instead = (view: AssistantView) =>
      view.turns[0]!.proposals.map((one) => one.instead);
    assert.deepEqual(instead(await shown()), ["Ada", undefined, undefined]);
    // Done, it says what is there now.
    const proposal = turn!.proposals[0]!.id;
    await press({ do: "yes", turn: turn!.id, proposal });
    assert.deepEqual(instead(await shown()), [undefined, undefined, undefined]);
    assert.equal(turn!.proposals[1]!.state, "asked");
  });

  it("takes back a word and what it took, but nothing the user changed", async () => {
    useDictationSettings.setState({ assistantAdds: true });
    const before = [
      { id: "1", spoken: "ada", replacement: "Ada", heard: ["aida"] },
    ];
    const list = () => useDesktopStore.getState().dictionaryEntries;
    useDesktopStore.setState({ dictionaryEntries: before });
    answer = () => ({
      ...said(""),
      calls: ["Aida", "Lovelace"].map((correct, id) => ({
        id: String(id),
        name: "add_word",
        arguments: JSON.stringify({ correct, wrong: correct.toLowerCase() }),
      })),
    });
    openAssistant();
    await press({ do: "ask", question: "Learn these." });
    const [turn] = (await shown()).turns;
    const [aida, lovelace] = turn!.proposals;
    const act = (what: "yes" | "undo", proposal: string) =>
      press({ do: what, turn: turn!.id, proposal });
    await act("yes", aida!.id);
    assert.equal(list()[0]!.heard, undefined);
    await act("undo", aida!.id);
    assert.deepEqual(list(), before);
    await act("yes", lovelace!.id);
    const mine = list().map((one) =>
      one.replacement === "Lovelace" ? { ...one, starred: true } : one,
    );
    useDesktopStore.setState({ dictionaryEntries: mine });
    await act("undo", lovelace!.id);
    assert.deepEqual(list(), mine);
    assert.deepEqual(
      (await shown()).turns[0]!.proposals.map(({ state }) => state),
      ["undone", "kept"],
    );
  });

  it("tells how long the chosen model usually takes", async () => {
    useAnswerPace.setState({}, true);
    answer = () => said("Four.");
    openAssistant();
    assert.equal((await shown()).usualMs, undefined);
    const { textSource, textModel } = useDictationSettings.getState();
    for (const ms of [9000, 12_000, 14_000])
      noteAnswer({ source: textSource, model: textModel }, ms);
    assert.equal((await shown()).usualMs, 12_000);
    await press({ do: "ask", question: "Two and two?" });
    const times = Object.values(useAnswerPace.getState())[0]!;
    assert.equal(times.length, 4, "this answer counts too");
  });

  it("tells its window again what did not arrive", async () => {
    openAssistant();
    await shown();
    failing.add("plugin:event|emit_to");
    views.length = 0;
    await press({ do: "ask", question: "Two and two?" });
    await settle();
    assert.equal(views.length, 0);
    failing.clear();
    // Nothing it shows has changed.
    capture("idle");
    assert.equal((await shown()).turns[0]!.answer, "Four.");
  });

  it("leaves a note it added once the user gave it a tag", async () => {
    useDictationSettings.setState({ assistantAdds: true });
    const text = "Buy oat milk";
    answer = () => ({
      ...said(""),
      calls: [
        { id: "1", name: "add_note", arguments: JSON.stringify({ text }) },
      ],
    });
    openAssistant();
    await press({ do: "ask", question: "Remind me to buy oat milk." });
    const { turns } = await shown();
    const it = { turn: turns[0]!.id, proposal: turns[0]!.proposals[0]!.id };
    await press({ ...it, do: "yes" });
    const { notes, tag } = useScratchpad.getState();
    await tag(notes.find((note) => note.text === text)!.id, ["home"]);
    await press({ ...it, do: "undo" });
    assert.equal((await shown()).turns[0]!.proposals[0]!.state, "kept");
    assert.ok(
      useScratchpad.getState().notes.some((note) => note.text === text),
    );
  });

  it("adds a note only after a Yes, and leaves the open one open", async () => {
    useDictationSettings.setState({ assistantAdds: true });
    answer = () => ({
      ...said(""),
      calls: [
        {
          id: "1",
          name: "add_note",
          arguments: JSON.stringify({ text: "Buy bread" }),
        },
      ],
    });
    useScratchpad.getState().add("Open now");
    const { open, deleted } = useScratchpad.getState();
    openAssistant();
    await press({ do: "ask", question: "Remind me to buy bread." });
    const { turns } = await shown();
    const [proposal] = turns[0]!.proposals;
    assert.equal(proposal?.state, "asked");
    const texts = () => useScratchpad.getState().notes.map(({ text }) => text);
    assert.ok(!texts().includes("Buy bread"));
    const yes = { do: "yes", turn: turns[0]!.id, proposal: proposal!.id };
    await press({ ...yes, proposal: "made up" });
    assert.ok(!texts().includes("Buy bread"));
    await press(yes);
    await press(yes);
    assert.equal(texts().filter((text) => text === "Buy bread").length, 1);
    assert.equal(useScratchpad.getState().open, open);
    // Taken back while its file cannot be deleted, then for good.
    const undo = { ...yes, do: "undo" };
    const state = async () => (await shown()).turns[0]!.proposals[0]!;
    failing.add("delete_note");
    await press(undo);
    assert.deepEqual(
      [(await state()).state, (await state()).undo],
      ["added", "failed"],
    );
    assert.ok(texts().includes("Buy bread"));
    failing.clear();
    // What the notes say about another one is no failure of this.
    useScratchpad.setState({ error: "Another note could not be saved." });
    await press(undo);
    assert.equal((await state()).state, "undone");
    assert.ok(!texts().includes("Buy bread"));
    assert.equal(useScratchpad.getState().open, open);
    assert.equal(useScratchpad.getState().deleted, deleted);
  });

  it("is asked about one text of the library, which is said once", async () => {
    selected = "Something else";
    askAboutText({ title: "Weekly planning", text: "We open on the 14th." });
    await settle();
    // The window opens and says what the question is about.
    assert.equal(count("assistant_show"), 1);
    assert.deepEqual((await shown()).about, {
      title: "Weekly planning",
      text: "We open on the 14th.",
      cut: false,
    });
    await press({ do: "ask", question: "When do we open?" });
    const first = (await shown()).turns.at(-1)!;
    assert.equal(first.about?.title, "Weekly planning");
    assert.equal(first.selection, undefined);
    const sent = JSON.stringify(
      calls.find(({ command }) => command === "text_engine_chat")?.args,
    );
    assert.match(sent, /We open on the 14th/);
    assert.doesNotMatch(sent, /search_recordings|Something else/);
    assert.equal((await shown()).about, undefined);
    // A further question stays with it, and shows it no second time.
    await press({ do: "ask", question: "Who said so?" });
    assert.equal((await shown()).turns.at(-1)!.about, undefined);
    assert.match(
      JSON.stringify(
        calls.filter(({ command }) => command === "text_engine_chat").at(-1)
          ?.args,
      ),
      /We open on the 14th/,
    );
    // Closed, the next question is about nothing.
    askAboutText({ title: "Weekly planning", text: "We open on the 14th." });
    await settle();
    await press({ do: "close" });
    await openAssistant();
    await settle();
    assert.equal((await shown()).about, undefined);
    await press({ do: "ask", question: "And now?" });
    assert.equal(
      assistant.store.getState().turns.at(-1)?.topic.material,
      undefined,
    );
  });

  it("stops the model and forgets everything when it is closed", async () => {
    let finish: (reply: ChatReply) => void = () => undefined;
    answer = (tell) => {
      tell({ doing: "writing" });
      tell({ text: "The begin" });
      return new Promise((resolve) => (finish = resolve));
    };
    openAssistant();
    await press({ do: "ask", question: "Tell me a story." });
    const { turns } = await shown();
    assert.equal(turns[0]!.phase, "writing");
    assert.equal(turns[0]!.answer, "The begin");
    calls.length = 0;
    await press({ do: "close" });
    assert.equal(
      calls.find(({ command }) => command === "text_engine_cancel")?.args.job,
      "assistant",
    );
    finish(said("The beginning and the end."));
    // The hidden window shows nothing the next time it opens.
    assert.deepEqual((await shown()).turns, []);
    // A question that is being spoken is thrown away with it.
    capture("recording", true);
    asked.length = 0;
    await press({ do: "close" });
    assert.deepEqual(asked, ["cancel for good"]);
    // Also the one that waits for its turn, and no dictation.
    capture("uploading");
    useDesktopStore.setState({ queuedCapture: "hotkey", queuedAsks: true });
    asked.length = 0;
    await press({ do: "close" });
    assert.deepEqual(asked, ["queue undefined"]);
  });

  it("is empty before anything else is deleted", async () => {
    openAssistant();
    await press({ do: "ask", question: "Two and two?" });
    assert.equal((await shown()).turns.length, 1);
    let empty: number | undefined;
    await deleteAllLocalData(async () => {
      // The page starts anew right after: later would be never.
      empty ??= views.at(-1)?.turns.length;
      return undefined as never;
    });
    assert.equal(empty, 0);
    assert.deepEqual(assistant.store.getState().turns, []);
    assert.equal(count("assistant_hide"), 1);
  });
});

describe("what the window of the assistant is told", () => {
  const turn = (change: Partial<AssistantTurn> = {}): AssistantTurn => ({
    id: "1",
    question: "And?",
    answer: "So.",
    phase: "done",
    since: 0,
    error: "",
    cut: false,
    selectionCut: false,
    read: [],
    fromLibrary: false,
    unread: false,
    withoutTools: false,
    looks: false,
    partly: false,
    proposals: [],
    topic: { target: 7 },
    ...change,
  });

  it("replaces a selection only by a whole answer about all of it", () => {
    const topic = { target: 7, selection: "Words" };
    assert.equal(insertOf(turn()), "cursor");
    assert.equal(insertOf(turn({ topic })), "selection");
    for (const change of [
      { selectionCut: true },
      { cut: true },
      { phase: "stopped" as const },
    ])
      assert.equal(insertOf(turn({ topic, ...change })), "blocked");
    // Without a selection, half an answer takes nothing away.
    assert.equal(insertOf(turn({ phase: "stopped" })), "cursor");
    assert.equal(insertOf(turn({ phase: "writing" })), "none");
    assert.equal(insertOf(turn({ topic: {} })), "none");
  });

  it("cuts a long selection between two signs", () => {
    for (const more of ["", "x"]) {
      const selection = more + "\u{1f600}".repeat(400);
      const [view] = turnsAsShown([turn({ topic: { selection } })]);
      assert.equal(view!.selection!.cut, false);
      assert.match(view!.selection!.text, /\u{1f600}…$/u);
      assert.doesNotMatch(view!.selection!.text, /\p{Cs}/u);
    }
  });

  it("warns as long as the texts of others are part of the conversation", () => {
    const first = turn({ read: [{ id: "a", title: "Plans" }] });
    const second = turn({ id: "2", topic: first.topic });
    const other = turn({ id: "3", topic: {} });
    assert.deepEqual(
      turnsAsShown([first, second, other]).map(({ sawTexts }) => sawTexts),
      [true, true, false],
    );
  });

  it("shows a picture with the first question that it went with", () => {
    const picture = {
      id: 4,
      what: "window" as const,
      tokens: 1,
      byItself: true,
    };
    const topic = { target: 7, app: "Maps", notRead: true, picture };
    const shown = turnsAsShown([
      turn({ topic, unseen: "elsewhere" }),
      turn({ id: "2", topic }),
      turn({ id: "3", topic }),
    ]);
    assert.deepEqual(
      shown.map(({ picture, notRead }) => [picture?.id, notRead]),
      [
        [undefined, true],
        [4, false],
        [undefined, false],
      ],
    );
  });

  it("does nothing it cannot read", () => {
    for (const action of [
      undefined,
      "close",
      { do: "delete" },
      { do: "ask" },
      { do: "ask", question: "x".repeat(20_001) },
      { do: "again", question: "And?" },
      { do: "insert", turn: 1 },
      { do: "yes", turn: "1" },
      { do: "writing" },
      { do: "picture" },
      { do: "picture", what: "camera" },
    ])
      assert.equal(parseAssistantAction(action), undefined);
    assert.deepEqual(parseAssistantAction({ do: "close", more: 1 }), {
      do: "close",
    });
  });
});
