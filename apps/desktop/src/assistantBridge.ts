/**
 * Main-window side of the assistant: starts a question by voice from the
 * shortcut, the tray or the palette, keeps the small window in sync and does
 * what is chosen there.
 */
import { noteAnswer, useAnswerPace, usualMs } from "./answerPace";
import { onSystemLook, useAppearance } from "./appearance";
import {
  AssistantObstacle,
  createAssistant,
  type AnswerFrom,
  type AssistantModel,
  type Obstacle,
  type TakeBack,
  type Topic,
} from "./assistant";
import type { DictationPlace } from "./appText";
import { answerText, pasteText } from "./assistantMarkdown";
import { systemPrompt, type Addition } from "./assistantPrompt";
import {
  ASSISTANT_ACTION_EVENT,
  ASSISTANT_READY_EVENT,
  ASSISTANT_STATE_EVENT,
  ASSISTANT_WINDOW_LABEL,
  aboutText,
  insertOf,
  lookOf,
  parseAssistantAction,
  turnsAsShown,
  type AssistantAction,
  type AssistantNotice,
  type AssistantView,
  type Hearing,
} from "./assistantWindow";
import { isMacPlatform, isTauriRuntime } from "./desktopNative";
import { bubbleDetailFor, displayAccelerator } from "./dictationBubble";
import { dictationComesFirst } from "./dictationBusy";
import { noticeText, useDictationNotice } from "./dictationNotices";
import { useDictationSettings } from "./dictationSettings";
import { takenFrom } from "./dictionaryForms";
import { withoutChange } from "./dictionaryUndo";
import { getLocale, getT, useI18nStore } from "./i18n";
import { liveTextOf } from "./liveText";
import {
  copyText,
  pasteDictation,
  copiedNote,
  readSelection,
  rememberTarget,
  type DictationTarget,
  type PasteReason,
} from "./pasteTarget";
import { beforeDeletingAll } from "./privacyControls";
import { nativeProviderCall, providerName } from "./providerSettings";
import { askIn } from "./questionField";
import { noteForDictation, useScratchpad } from "./scratchpad";
import { askForSetting } from "./settingsPage";
import { isOnThisComputer } from "./speechServices";
import { pasteKeys, shortcutKeyNames } from "./shortcuts";
import { useDesktopStore } from "./store/appStore";
import {
  cancelTextTask,
  chatRunner,
  isOnlineSource,
  runsHere,
  textEngineStatus,
  textModelFrom,
  textRunner,
  warmTextModel,
  type EngineStatus,
  type TextModelChoice,
} from "./textEngine";

/** Often enough to read along, and no more. */
const FRAME_MS = 80;
/** How long the window says that something was copied or saved. */
const NOTICE_MS = 4000;

const store = () => useDesktopStore.getState();
const cloudAllowed = () => store().privacyLevel === "cloud";
const choiceNow = () => textModelFrom(useDictationSettings.getState());
const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** Why no model can answer, as far as the settings say. */
export function obstacleNow(): Obstacle | undefined {
  const { model, source } = choiceNow();
  if (!model) return "noModel";
  return isOnlineSource(source) && !cloudAllowed() ? "onlyLocal" : undefined;
}

/** The server of the user's, as its address names it. */
function hostOf(address: string): string {
  try {
    return new URL(address.includes("://") ? address : `http://${address}`)
      .hostname;
  } catch {
    return address;
  }
}

async function modelNow(): Promise<AssistantModel> {
  const obstacle = obstacleNow();
  if (obstacle) throw new AssistantObstacle(obstacle);
  const choice = choiceNow();
  const { source } = choice;
  const took = (ms: number) => noteAnswer(choice, ms);
  if (isOnlineSource(source))
    return {
      from: {
        place: "online",
        name: providerName(source as "openrouter" | "opencode"),
      },
      ask: textRunner(choice, cloudAllowed),
      took,
    };
  // Asked each time. Without an answer, and for a model that is not there, it
  // counts as one on another computer.
  const status = await textEngineStatus(choice).catch(() => undefined);
  return {
    from: placeOf(status, choice),
    chat: chatRunner(choice, cloudAllowed),
    took,
  };
}

function placeOf(
  status: EngineStatus | undefined,
  { address, model }: TextModelChoice,
): AnswerFrom {
  if (status && runsHere(status, model)) return { place: "here", name: "" };
  // An Ollama on this computer hands the question on to its own servers.
  if (
    status &&
    isOnThisComputer(status.address) &&
    status.models.some(({ id, online }) => id === model && online)
  )
    return { place: "online", name: "Ollama" };
  return {
    place: "server",
    name: hostOf(address || status?.address || "Ollama"),
  };
}

async function add(addition: Addition): Promise<TakeBack | undefined> {
  if (addition.kind === "word") {
    const { word, heardAs } = addition;
    const before = store().dictionaryEntries;
    store().addDictionaryEntry(heardAs || word, word);
    const after = store().dictionaryEntries;
    // It was there already.
    if (JSON.stringify(before) === JSON.stringify(after)) return undefined;
    return () => {
      const list = withoutChange(store().dictionaryEntries, before, after);
      if (list) store().setDictionaryEntries(list);
      return list !== undefined;
    };
  }
  const { text } = addition;
  const id = await addNote(text);
  return id === undefined ? undefined : () => removeNote(id, text);
}

/** The notes made from this conversation: their text, and their id. */
const written = new Map<string, string>();

/**
 * A new note, unless the same one was just made and is still there. Gives the
 * id of a new one.
 */
async function addNote(text: string): Promise<string | undefined> {
  const { notes, keep } = useScratchpad.getState();
  const id = written.get(text);
  if (id && notes.some((note) => note.id === id && note.text === text))
    return undefined;
  const made = await keep(text);
  written.set(text, made);
  return made;
}

/** Deletes a note that is as it was made, without a tag. False when not. */
async function removeNote(id: string, text: string): Promise<boolean> {
  const { notes, deleted, remove } = useScratchpad.getState();
  const note = notes.find((one) => one.id === id);
  if (note?.text !== text || note.tags?.length) return false;
  await remove(id);
  // The notes page still offers to bring back what was deleted there.
  useScratchpad.setState({ deleted });
  // A problem that is said there may be one with another note.
  const { notes: left, error } = useScratchpad.getState();
  if (left.some((one) => one.id === id)) throw new Error(error);
  return true;
}

export const assistant = createAssistant({
  model: modelNow,
  permissions: () => {
    const { assistantReads, assistantAdds } = useDictationSettings.getState();
    return { reads: assistantReads, adds: assistantAdds };
  },
  library: ({ tool, ...args }) =>
    nativeProviderCall("assistant_library", { tool, arguments: args }),
  add,
  busy: () => dictationComesFirst(store()),
  onBusy: (listener) => {
    let before = dictationComesFirst(store());
    return useDesktopStore.subscribe((state) => {
      const now = dictationComesFirst(state);
      if (now === before) return;
      before = now;
      listener();
    });
  },
  cancel: cancelTextTask,
});

let isOpen = false;
let session = 0;
/** What the window was told last. */
let told = "";
/** The window that was just closed is told that nothing is left. */
let emptied = false;
let notice: AssistantNotice | undefined;
let noticeTimer: ReturnType<typeof setTimeout> | undefined;
/** The microphone was asked for, and has something else to record. */
let taken = false;
/** An answer is on its way into an app or a note. */
let works = false;
/** What the next question is about, when the user has said it beforehand. */
let about: Topic | undefined;
/** Draws the window anew. Nothing until the bridge runs. */
let push: () => void = () => undefined;
/** The same without waiting for the next frame. */
let pushNow: () => void = () => undefined;

function say(next: AssistantNotice | undefined) {
  clearTimeout(noticeTimer);
  notice = next;
  if (next && next.kind !== "problem")
    noticeTimer = setTimeout(() => say(undefined), NOTICE_MS);
  push();
}

async function show(focus = true) {
  isOpen = true;
  told = "";
  push();
  try {
    await nativeProviderCall("assistant_show", { focus });
  } catch (error) {
    isOpen = false;
    store().addToast(messageOf(error));
  }
}

/** The cursor is in a field of the window: a dictation is a question there. */
let leaveField: () => void = () => undefined;
function setWriting(on: boolean) {
  leaveField();
  leaveField = on
    ? askIn(() =>
        isOpen && !obstacleNow() ? questionTo(undefined) : undefined,
      )
    : () => undefined;
}

/** Closed is closed: the model stops, and nothing is left of it. */
function close() {
  const { dictationAsks, queuedAsks, cancelVoiceCapture, queueCapture } =
    store();
  setWriting(false);
  if (queuedAsks) queueCapture(undefined);
  if (dictationAsks && isRecording()) cancelVoiceCapture({ undo: false });
  isOpen = false;
  emptied = true;
  session += 1;
  taken = false;
  about = undefined;
  written.clear();
  assistant.close();
  say(undefined);
  pushNow();
  if (isTauriRuntime())
    void nativeProviderCall("assistant_hide").catch(() => undefined);
}

/** Loads the model while the user still speaks. */
function warm() {
  const choice = choiceNow();
  if (isOnlineSource(choice.source)) return;
  const { assistantReads, assistantAdds } = useDictationSettings.getState();
  void warmTextModel(
    textRunner(choice, cloudAllowed),
    systemPrompt({
      reads: assistantReads,
      adds: assistantAdds,
      selection: false,
      today: new Date(),
    }),
    choice.model,
  );
}

/** A paste there never takes the place of what is marked. */
const pastesBeside = ({ app }: DictationTarget) =>
  app?.kind === "terminal" || app?.kind === "shell";

/**
 * The window the user is in, and what is selected there. Not when a dictation
 * is about to be pasted: both go through the clipboard.
 */
function lookAround(readsSelection: boolean) {
  const target = rememberTarget();
  const selection = target
    .then(() => (readsSelection ? readSelection() : undefined))
    // Nothing is selected, or this app gives nothing away.
    .catch(() => undefined);
  return async (): Promise<Topic> => {
    const [where, selected] = await Promise.all([target, selection]);
    if (selected?.text.trim())
      return {
        target: selected.target,
        app: selected.app?.name,
        selection: selected.text,
      };
    return {
      target: where?.id,
      app: where?.app?.name,
      ...(where && !selected && !pastesBeside(where) ? { notRead: true } : {}),
    };
  };
}

/** Opens the window to type a question. */
export function openAssistant(): void {
  if (!isTauriRuntime()) {
    store().addToast("provider.previewOnly");
    return;
  }
  void show();
}

/**
 * Opens the window for a question about one text of the library. Nothing else
 * of the library is read for it.
 */
export function askAboutText(material: { title: string; text: string }): void {
  if (!isTauriRuntime()) {
    store().addToast("provider.previewOnly");
    return;
  }
  about = { material };
  void show();
}

/** The text the next question is about: said once, it is used once. */
function takeAbout(): Topic | undefined {
  const topic = about;
  about = undefined;
  return topic;
}

/**
 * Where a spoken question goes: to the window, about what `topic` finds, or on
 * with the last one.
 */
const questionTo = (
  topic: (() => Promise<Topic>) | undefined,
): DictationPlace => ({
  target: Promise.resolve(undefined),
  atStart: Promise.resolve(undefined),
  ask: (question, partly) => {
    void (async () => {
      assistant.ask(question, takeAbout() ?? (await topic?.()), partly);
      say(undefined);
      await show();
    })();
  },
  warm,
});

/** Whether something is recorded or transcribed, or about to be. */
const isRecording = () =>
  ["requesting-permission", "recording", "uploading"].includes(
    store().recordingState,
  );

/** Somebody speaks for something else: a question can still be typed. */
async function typeInstead() {
  taken = true;
  await show();
}

let starting = false;

/**
 * The shortcut: records a question, or ends the one that is being recorded.
 * Another dictation is left alone; a question asked behind one waits.
 */
export async function askByVoice(): Promise<void> {
  if (!isTauriRuntime()) {
    store().addToast("provider.previewOnly");
    return;
  }
  const {
    dictationAsks,
    queuedCapture,
    queuedAsks,
    queuedEnded,
    recordingState,
    startCancelled,
  } = store();
  taken = false;
  const records =
    recordingState === "recording" ||
    (recordingState === "requesting-permission" && !startCancelled);
  if (records && dictationAsks) return store().stopVoiceCapture();
  // It ends, or goes on when it was ended already.
  if (queuedCapture && queuedAsks)
    return queuedEnded
      ? store().queueCapture("hotkey", { expires: true, goesOn: true })
      : store().finishQueuedCapture();
  if (starting) return;
  if (records || queuedCapture) return await typeInstead();
  if (obstacleNow()) return void (await show());
  starting = true;
  try {
    // Asked in the window itself, it goes on with what was asked there.
    const goesOn =
      isOpen &&
      (await nativeProviderCall<boolean>("assistant_in_front").catch(
        () => false,
      ));
    // In Sonolect there is nothing to paste into, and nothing to read.
    const topic =
      goesOn || document.hasFocus() || noteForDictation()
        ? undefined
        : lookAround(!dictationComesFirst(store()));
    const place = questionTo(
      goesOn ? undefined : (topic ?? (async () => ({}))),
    );
    const { recordingState: now } = store();
    if (now === "uploading") {
      store().queueCapture("hotkey", { expires: true, place });
      // Behind a recording of the Studio nothing waits.
      if (!store().queuedAsks) await typeInstead();
      return;
    }
    if (now === "completed" || now === "error") store().resetVoiceCapture();
    void store().startVoiceCapture("hotkey", false, place);
  } finally {
    starting = false;
  }
}

const turnOf = (id: string) =>
  assistant.store.getState().turns.find((turn) => turn.id === id);

/**
 * Why the answer must not go there, although it could: a paste takes the place
 * of whatever is selected by now. Nothing when it may.
 */
async function whyNot({
  target,
  selection,
  notRead,
}: Topic): Promise<string | undefined> {
  if (!selection && !notRead) return undefined;
  const t = getT();
  const key = pasteKeys(t);
  let now: string;
  try {
    now = (await readSelection(target)).text;
  } catch (error) {
    // The window is closed, or did not come to the front.
    const reason = messageOf(error) as PasteReason;
    return (
      copiedNote({ reason }, t, key) ?? t("assistant.insert.unchecked", { key })
    );
  }
  if (now === (selection ?? "")) return undefined;
  return t(
    selection ? "assistant.insert.changed" : "assistant.insert.selected",
    { key },
  );
}

/** One at a time: a second click does not paste or save it twice. */
async function onlyOnce(work: () => Promise<void>): Promise<void> {
  if (works) return;
  works = true;
  push();
  try {
    await work();
  } finally {
    works = false;
    push();
  }
}

async function insert(id: string) {
  const turn = turnOf(id);
  if (!turn) return;
  const how = insertOf(turn);
  if (how !== "cursor" && how !== "selection") return;
  const { topic } = turn;
  const mine = session;
  const text = pasteText(turn.answer, topic.selection);
  const failed = async (problem: string) => {
    // It was closed meanwhile, and stays closed.
    if (mine !== session) return;
    say({ turn: id, kind: "problem", text: problem });
    await show();
  };
  const reason = await whyNot(topic);
  if (mine !== session) return;
  if (reason)
    return await failed(
      (await copyText(text)) ? reason : getT()("assistant.insert.failed"),
    );
  const { keepOnClipboard, appRules } = useDictationSettings.getState();
  const outcome = await pasteDictation(
    { text, pressEnter: false },
    {
      target: topic.target,
      autoPaste: true,
      keepOnClipboard,
      // Read before it is sent: no Enter by itself.
      rules: appRules.map((rule) => ({ ...rule, enter: "none" })),
    },
  );
  if (outcome.kind === "inserted" && !outcome.note)
    return mine === session ? close() : undefined;
  const t = getT();
  await failed(
    outcome.kind === "error"
      ? // An answer is kept nowhere, as a dictation is.
        t("assistant.insert.failed")
      : "note" in outcome && outcome.note
        ? outcome.note
        : t("bubble.copiedDetail", { key: pasteKeys(t) }),
  );
}

/** The answer as it is copied or kept. */
function textOf(id: string): string {
  const turn = turnOf(id);
  return turn ? answerText(turn.answer, turn.topic.selection) : "";
}

/** Another question is asked: why the spoken one failed is no news any more. */
function forgetTrouble() {
  taken = false;
  say(undefined);
  const { dictationAsks, recordingState, resetVoiceCapture } = store();
  if (dictationAsks && ["completed", "error"].includes(recordingState))
    resetVoiceCapture();
}

async function carryOut(action: AssistantAction) {
  switch (action.do) {
    case "ask":
      forgetTrouble();
      return assistant.ask(action.question, takeAbout());
    case "again":
      forgetTrouble();
      return assistant.again(action.turn, action.question);
    case "look": {
      forgetTrouble();
      const turn = turnOf(action.turn);
      return turn && assistant.again(turn.id, turn.question, true);
    }
    case "writing":
      return setWriting(action.on);
    case "stop":
      return assistant.stop();
    case "close":
      return close();
    case "speak":
      return await askByVoice();
    case "yes":
    case "no":
      return await assistant.decide(
        action.turn,
        action.proposal,
        action.do === "yes",
      );
    case "undo":
      return await assistant.undo(action.turn, action.proposal);
    case "insert":
      return await onlyOnce(() => insert(action.turn));
    case "copy": {
      const answer = textOf(action.turn);
      if (!answer) return;
      const done = await copyText(answer);
      return say(
        done
          ? { turn: action.turn, kind: "copied" }
          : {
              turn: action.turn,
              kind: "problem",
              text: getT()("studio.tray.notCopied"),
            },
      );
    }
    case "save": {
      const answer = textOf(action.turn);
      if (!answer) return;
      return await onlyOnce(async () => {
        try {
          await addNote(answer);
          say({ turn: action.turn, kind: "saved" });
        } catch (error) {
          say({ turn: action.turn, kind: "problem", text: messageOf(error) });
        }
      });
    }
    case "settings": {
      askForSetting(obstacleNow() === "onlyLocal" ? "online" : "text-model");
      store().setActiveView("settings");
      await nativeProviderCall("bubble_open_main").catch(() => undefined);
      // It would stay above the settings, and has nothing else to show.
      if (!assistant.store.getState().turns.length) close();
    }
  }
}

function hearingNow(): Hearing {
  const { dictationAsks, queuedAsks, queuedEnded, recordingState } = store();
  // Behind a dictation that is still being written, it listens already.
  if (queuedAsks) return queuedEnded ? "transcribing" : "listening";
  if (!dictationAsks) return "no";
  switch (recordingState) {
    case "requesting-permission":
      return "starting";
    case "recording":
      return "listening";
    case "uploading":
      return "transcribing";
    default:
      return "no";
  }
}

/** Why the question that was spoken last did not come, as the bubble says it. */
function troubleNow(): string {
  const t = getT();
  const {
    dictationAsks,
    dictationOutcome,
    queuedCapture,
    recordingState,
    voiceError,
  } = store();
  if (taken && (queuedCapture || isRecording()))
    return t("assistant.speak.taken");
  const empty =
    recordingState === "completed" && dictationOutcome?.kind === "empty";
  if (!dictationAsks || (recordingState !== "error" && !empty)) return "";
  const { notice } = useDictationNotice.getState();
  if (
    notice &&
    (notice.tone === "problem" || (empty && notice.code !== "micOther"))
  )
    return noticeText(notice, t);
  return bubbleDetailFor("error", dictationOutcome, voiceError, t) ?? "";
}

export function viewNow(): AssistantView {
  const t = getT();
  const hearing = hearingNow();
  const accelerator = store().shortcuts.assistant;
  return {
    session,
    look: lookOf(
      useAppearance.getState(),
      window.matchMedia?.("(prefers-color-scheme: light)").matches ?? false,
    ),
    locale: getLocale(),
    turns: turnsAsShown(assistant.store.getState().turns, (heard, word) =>
      takenFrom(store().dictionaryEntries, heard, word),
    ),
    obstacle: obstacleNow(),
    hearing,
    heard:
      hearing === "listening" && !store().queuedAsks ? liveTextOf(store()) : "",
    trouble: troubleNow(),
    notice,
    works,
    about: about?.material && aboutText(about.material),
    keys: accelerator
      ? displayAccelerator(accelerator, isMacPlatform(), shortcutKeyNames(t))
      : "",
    usualMs: usualMs(useAnswerPace.getState(), choiceNow()),
  };
}

/** Keeps the window in sync. Returns what stops it. */
export function startAssistantBridge(): () => void {
  if (!isTauriRuntime()) return () => undefined;
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cleanups: (() => void)[] = [];
  void (async () => {
    const { emitTo, listen } = await import("@tauri-apps/api/event");
    if (disposed) return;
    const send = () => {
      timer = undefined;
      if (disposed || (!isOpen && !emptied)) return;
      emptied = false;
      const view = viewNow();
      const now = JSON.stringify(view);
      if (now === told) return;
      told = now;
      void emitTo(ASSISTANT_WINDOW_LABEL, ASSISTANT_STATE_EVENT, view).catch(
        () => {
          // It does not know, so it is told again with the next change.
          if (told !== now) return;
          told = "";
          if (!isOpen) emptied = true;
        },
      );
    };
    // The first change at once, then as often as the eye can follow.
    let last = 0;
    push = () => {
      if (timer !== undefined) return;
      const wait = Math.max(0, last + FRAME_MS - Date.now());
      timer = setTimeout(() => {
        last = Date.now();
        send();
      }, wait);
    };
    pushNow = () => {
      clearTimeout(timer);
      last = Date.now();
      send();
    };
    const stops = await Promise.all([
      listen<unknown>(ASSISTANT_ACTION_EVENT, ({ payload }) => {
        const action = parseAssistantAction(payload);
        // What closes the window from outside comes when it is hidden already.
        if (action) void carryOut(action).catch(() => undefined);
      }),
      listen(ASSISTANT_READY_EVENT, () => {
        told = "";
        push();
      }),
    ]);
    cleanups.push(...stops);
    if (disposed) return cleanups.forEach((stop) => stop());
    cleanups.push(
      assistant.store.subscribe(() => push()),
      useDesktopStore.subscribe(() => push()),
      useDictationSettings.subscribe(() => push()),
      useDictationNotice.subscribe(() => push()),
      // The page starts anew after it, and this window would keep its texts.
      beforeDeletingAll(close),
      useAppearance.subscribe(() => push()),
      onSystemLook(() => push()),
      useAnswerPace.subscribe(() => push()),
      useI18nStore.subscribe(() => push()),
    );
    push();
  })().catch(() => undefined);
  return () => {
    disposed = true;
    clearTimeout(timer);
    push = () => undefined;
    pushNow = () => undefined;
    cleanups.forEach((stop) => stop());
  };
}
