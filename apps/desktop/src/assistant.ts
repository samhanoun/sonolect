/**
 * The conversation with the assistant: one question at a time, answered by
 * the text model of the settings. It lives in the main window, in memory
 * only: closing the window of the assistant forgets it.
 *
 * What the model asks for goes through `checkCall`. Reading happens by itself
 * when the user allowed it; whatever is added waits for a Yes.
 */
import { createStore } from "zustand/vanilla";
import {
  LONGEST_QUESTION_TOKENS,
  MOST_PROPOSALS,
  MOST_ROUNDS,
  asOneText,
  bestOf,
  checkCall,
  foundIn,
  harmless,
  libraryResult,
  prepare,
  prepareSeen,
  saysNothing,
  searchFor,
  toolsFor,
  withFound,
  withoutHidden,
  withoutMarks,
  wordsToTry,
  type Addition,
  type LibraryCall,
  type LibraryText,
  type Permissions,
} from "./assistantPrompt";
import { mayGoTo, staysHere, type ScreenPicture } from "./screenPicture";
import {
  tokensOf,
  withoutThinking,
  type ChatMessage,
  type ChatReply,
  type ChatRunner,
  type TextRunner,
} from "./textEngine";

export const ASSISTANT_JOB = "assistant";
/** A model without a graphics card may need it. The user can stop it. */
const BUDGET_MS = 300_000;
const ONLINE_BUDGET_MS = 90_000;
/** Older ones leave the window. */
const MOST_TURNS = 12;

export type TextTurn = { question: string; answer: string };

/** Where an answer comes from. */
export type AnswerFrom = {
  /** On this computer, on a server of the user's, or at a provider. */
  place: "here" | "server" | "online";
  /** The provider or the server, for the two others. */
  name: string;
};

export type AssistantPhase =
  /** A dictation comes first. */
  | "waiting"
  | "loading"
  | "reading"
  | "thinking"
  | "writing"
  /** A provider answers in one piece. */
  | "online"
  | "searching"
  /** Something is to be added, if the user says so. */
  | "asking"
  | "done"
  | "stopped"
  | "failed";

const OVER: readonly AssistantPhase[] = ["asking", "done", "stopped", "failed"];
export const isAnswering = (phase: AssistantPhase) => !OVER.includes(phase);

/** Why no model can answer. The window leads to the setting. */
export type Obstacle = "noModel" | "onlyLocal";
export class AssistantObstacle extends Error {
  constructor(readonly obstacle: Obstacle) {
    super(obstacle);
  }
}

/** What the window says in the words of its language. */
export type AssistantFault =
  | Obstacle
  | "tooLong"
  | "empty"
  /** It is asked about a picture, and the model cannot see any. */
  | "blind";

/**
 * Why a picture that was to go with a spoken question did not: the model runs
 * somewhere else, cannot see pictures, has no room for one beside a long
 * question, or none could be taken.
 */
export type Unseen = "elsewhere" | "blind" | "tooLong" | "failed";

export type Proposal = Addition & {
  id: string;
  state:
    | "asked"
    | "adding"
    | "added"
    | "declined"
    | "failed"
    /** Taken back again, or changed since then and left as it is. */
    | "undoing"
    | "undone"
    | "kept";
  /** Once it is added: whether that can be taken back, and could not be. */
  undo?: "can" | "failed";
};

/** Takes one addition back. False when it was changed since. */
export type TakeBack = () => Promise<boolean> | boolean;

/** What a conversation is about, and where its answers can go. */
export type Topic = {
  /** The window that was in front, as the native side remembers it. */
  target?: number | undefined;
  /** The app of that window. */
  app?: string | undefined;
  /** The text that was selected there. */
  selection?: string | undefined;
  /** Something may be selected there, and nobody could look. */
  notRead?: boolean | undefined;
  /** The one text of the library it is about, which the user has chosen. */
  material?: { title: string; text: string } | undefined;
  /** What the user shows of the screen. Never together with a text. */
  picture?: ScreenPicture | undefined;
  /** Why there is no picture, although there was to be one. */
  noPicture?: "elsewhere" | "failed" | undefined;
};

export type AssistantTurn = TextTurn & {
  id: string;
  phase: AssistantPhase;
  /** Epoch ms: since when it works. */
  since: number;
  fault?: AssistantFault | undefined;
  /** What went wrong, as the native side said it. */
  error: string;
  /** The answer got too long. */
  cut: boolean;
  /** Only the beginning of the selection was read, or parts of the material. */
  selectionCut: boolean;
  from?: AnswerFrom | undefined;
  /** The notes and recordings the model has seen for it. */
  read: LibraryText[];
  /**
   * Its answer may hold something of the library, or of a picture that is to
   * stay here: of one it has seen, or of an earlier answer that did. Such an
   * answer stays on this computer.
   */
  fromLibrary: boolean;
  /**
   * The model could have looked into the library and did not. It may say that
   * nothing was found all the same: the window says what is true.
   */
  unread: boolean;
  /** The model knows no tools, so the library stayed closed. */
  withoutTools: boolean;
  /** The user wants the library to be read for it, whatever the model does. */
  looks: boolean;
  /** A part of the question was spoken, and not understood. */
  partly: boolean;
  /** The picture that was taken for it did not go along. */
  unseen?: Unseen | undefined;
  proposals: Proposal[];
  topic: Topic;
};

export type AssistantModel = {
  from: AnswerFrom;
  /** For the online providers, `ask` instead. */
  chat?: ChatRunner;
  ask?: TextRunner;
  /** Whether it can see pictures. Undefined when nobody says so. */
  sees?: boolean | undefined;
  /** Hears how long an answer took that ran to its end. */
  took?: (ms: number) => void;
};

/** Everything around the conversation, so that tests need none of it. */
export type AssistantWorld = {
  /** The model that answers. Fails with an `AssistantObstacle`. */
  model: () => Promise<AssistantModel>;
  permissions: () => Permissions;
  library: (call: LibraryCall) => Promise<unknown>;
  /** Adds something. What it gives back undoes just that. */
  add: (
    addition: Addition,
  ) => Promise<TakeBack | undefined | void> | TakeBack | undefined | void;
  /** Whether a dictation runs. */
  busy: () => boolean;
  /** Tells when that changes. Returns what stops it. */
  onBusy: (listener: () => void) => () => void;
  cancel: (job: string) => Promise<void>;
  now?: () => number;
};

export type Assistant = ReturnType<typeof createAssistant>;

/** Its question was replaced, stopped or forgotten. */
const STALE = new Error("Stale.");

export function createAssistant({ now = Date.now, ...world }: AssistantWorld) {
  const store = createStore<{ turns: AssistantTurn[] }>(() => ({ turns: [] }));
  const { getState, setState } = store;
  /** Counts what was started: only the last one may still say something. */
  let run = 0;
  let made = 0;
  const newId = () => `${(made += 1)}`;
  const takeBacks = new Map<string, TakeBack>();
  /**
   * Questions that a dictation held up, or with a picture: their time says
   * nothing about the next one.
   */
  const heldUp = new Set<string>();
  const find = (id: string) => getState().turns.find((turn) => turn.id === id);
  const update = (id: string, change: Partial<AssistantTurn>) =>
    setState(({ turns }) => ({
      turns: turns.map((turn) =>
        turn.id === id ? { ...turn, ...change } : turn,
      ),
    }));

  const quiet = () =>
    new Promise<void>((resolve) => {
      if (!world.busy()) return resolve();
      const stop = world.onBusy(() => {
        if (world.busy()) return;
        stop();
        resolve();
      });
    });

  /** Stops the model. What it has written stays. */
  const stop = () => {
    const last = getState().turns.at(-1);
    if (!last || !isAnswering(last.phase)) return;
    run += 1;
    void world.cancel(ASSISTANT_JOB);
    update(last.id, { phase: "stopped" });
  };

  /** One answer of the model. A dictation stops it, and it starts again after. */
  const say = async (
    id: string,
    model: AssistantModel & { chat: ChatRunner },
    task: Pick<
      Parameters<ChatRunner>[0],
      "messages" | "tools" | "maxTokens" | "stays"
    >,
    still: () => boolean,
  ): Promise<ChatReply> => {
    // Another computer has nothing else to do.
    const yields = model.from.place === "here";
    for (;;) {
      if (yields && world.busy()) {
        update(id, { phase: "waiting", answer: "" });
        await quiet();
        if (!still()) throw STALE;
        heldUp.add(id);
        update(id, { since: now() });
      }
      update(id, { phase: "reading", answer: "" });
      let interrupted = false;
      let over = false;
      const unwatch = yields
        ? world.onBusy(() => {
            if (interrupted || !world.busy()) return;
            interrupted = true;
            void world.cancel(ASSISTANT_JOB);
          })
        : () => undefined;
      let text = "";
      try {
        return await model.chat(
          { job: ASSISTANT_JOB, budgetMs: BUDGET_MS, ...task },
          (event) => {
            if (over || interrupted || !still()) return;
            if ("doing" in event) {
              // Its first words may be thoughts: they are looked at below.
              if (event.doing !== "writing") update(id, { phase: event.doing });
              return;
            }
            text += event.text;
            const answer = withoutHidden(withoutThinking(text)).trimStart();
            update(id, {
              answer,
              phase: answer || !text.trim() ? "writing" : "thinking",
            });
          },
        );
      } catch (error) {
        if (!still()) throw STALE;
        if (!interrupted) throw error;
      } finally {
        over = true;
        unwatch();
      }
    }
  };

  const work = async (
    id: string,
    still: () => boolean,
    /** Why the picture that was taken for it is left out this time. */
    leftOut?: Unseen,
  ): Promise<void> => {
    const { question, topic, looks } = find(id)!;
    if (tokensOf(question) > LONGEST_QUESTION_TOKENS) {
      update(id, { phase: "failed", fault: "tooLong" });
      return;
    }
    const model = await world.model();
    if (!still()) throw STALE;
    const answered = () => {
      const turn = find(id);
      if (turn && !heldUp.delete(id)) model.took?.(now() - turn.since);
    };
    const here = model.from.place === "here";
    update(id, { from: model.from });
    let { picture } = topic;
    const unseen =
      topic.noPicture ??
      leftOut ??
      (!picture
        ? undefined
        : !mayGoTo(picture, model.from)
          ? "elsewhere"
          : picture.byItself && model.sees === false
            ? "blind"
            : undefined);
    // It is asked without the picture, then, and the window says so.
    if (unseen) {
      picture = undefined;
      update(id, { unseen });
    } else if (picture && model.sees === false) {
      update(id, { phase: "failed", fault: "blind" });
      return;
    }
    // It takes longer with a picture, and that says nothing about the others.
    if (picture) heldUp.add(id);
    // What came out of the library stays on this computer, also as a part of
    // an earlier answer.
    const { turns } = getState();
    const before = turns.slice(
      turns.findIndex((turn) => turn.topic === topic),
      turns.findIndex((turn) => turn.id === id),
    );
    const history = before.filter(
      ({ topic: of, fromLibrary, phase, answer }) =>
        of === topic && phase !== "failed" && answer && (here || !fromLibrary),
    );
    const goesOn =
      (picture && staysHere(picture)) ||
      history.some(({ fromLibrary }) => fromLibrary);
    update(id, { fromLibrary: goesOn });
    const { reads, adds } = world.permissions();
    const task = {
      question,
      history,
      may: { reads: reads && here, adds: adds && Boolean(model.chat) },
      today: new Date(now()),
    };
    const prepared = picture
      ? prepareSeen(picture, task)
      : prepare({
          ...task,
          selection: topic.selection,
          material: topic.material,
        });
    // The question makes sense without a picture that nobody has chosen.
    const without = (why: Unseen) => work(id, still, why);
    if (!prepared) {
      if (picture?.byItself) return without("tooLong");
      update(id, { phase: "failed", fault: "tooLong" });
      return;
    }
    update(id, { selectionCut: prepared.selectionCut });
    const finish = (text: string, complete: boolean) => {
      const answer = withoutHidden(
        withoutMarks(withoutThinking(text), topic.selection),
      ).trim();
      if (answer) answered();
      update(id, {
        answer,
        cut: !complete,
        ...(answer
          ? { phase: "done" as const }
          : { phase: "failed" as const, fault: "empty" as const }),
      });
    };
    const { chat, ask } = model;
    if (!chat) {
      update(id, { phase: "online" });
      const reply = await ask!({
        job: ASSISTANT_JOB,
        ...asOneText(prepared.messages),
        ...(picture ? { picture: picture.id } : {}),
        maxTokens: prepared.maxTokens,
        budgetMs: ONLINE_BUDGET_MS,
      });
      if (still()) finish(reply.text, reply.complete);
      return;
    }

    const { maxTokens } = prepared;
    let { may } = prepared;
    const messages: ChatMessage[] = [...prepared.messages];
    const stays = may.reads || goesOn;
    /** What the model knows as 1, 2 and so on. */
    const known: string[] = [];
    const asked = new Set<string>();
    let { room } = prepared;
    let tools: unknown[] = prepared.tools;
    const read = async (call: LibraryCall) => {
      const found = await lookUp(call, room, known);
      if (!still()) throw STALE;
      const seen = find(id)!.read;
      update(id, {
        ...(found.read.length ? { fromLibrary: true } : {}),
        read: [
          ...seen,
          ...found.read.filter(
            (text) => !seen.some((other) => other.id === text.id),
          ),
        ],
      });
      return found.content;
    };
    /** The library was searched without the model: once at most. */
    let searched = false;
    /**
     * Searches with the words of the question, and puts what was found before
     * it. Models that take no tools can read that too.
     */
    const search = async () => {
      searched = true;
      update(id, { phase: "searching", answer: "" });
      const found = await read(searchFor(question));
      room -= tokensOf(found);
      messages.splice(prepared.messages.length - 1, Infinity, {
        role: "user",
        content: withFound(found, question),
      });
    };
    if (looks && may.reads) await search();
    for (let round = 1; ; round += 1) {
      let reply: ChatReply;
      try {
        reply = await say(
          id,
          { ...model, chat },
          { messages, tools, maxTokens, stays },
          still,
        );
      } catch (error) {
        // Not every server says beforehand that its model takes no pictures.
        const maybeBlind = picture?.byItself && model.sees === undefined;
        if (!maybeBlind || !still() || find(id)!.answer) throw error;
        return without("blind");
      }
      if (!still()) throw STALE;
      if (reply.withoutTools) {
        if (!searched) update(id, { withoutTools: true });
        tools = [];
      }
      if (!reply.calls.length || !tools.length) {
        // A text that is changed, and a question about an answer that came
        // from the library, need none of it.
        const unread =
          may.reads &&
          !searched &&
          asked.size === 0 &&
          !topic.selection &&
          // Unless it cannot look for more by itself.
          (!goesOn || reply.withoutTools);
        const said = [...history, { question }]
          .map((turn) => turn.question)
          .join("\n");
        if (unread && saysNothing(withoutThinking(reply.text), said)) {
          await search();
          continue;
        }
        update(id, { unread });
        finish(reply.text, reply.complete);
        return;
      }
      const checked = reply.calls.map((call) => ({
        call,
        what: checkCall(call, may, known),
      }));
      const additions = checked.flatMap(({ what }) =>
        "adds" in what ? [what.adds] : [],
      );
      const wantsToRead = checked.some(({ what }) => "reads" in what);
      if (additions.length && !wantsToRead) {
        answered();
        update(id, {
          phase: "asking",
          answer: withoutHidden(withoutThinking(reply.text)).trim(),
          proposals: additions.slice(0, MOST_PROPOSALS).map((addition) => ({
            ...addition,
            id: newId(),
            state: "asked",
          })),
        });
        return;
      }
      messages.push({
        role: "assistant",
        content: harmless(withoutThinking(reply.text)).trim(),
        calls: reply.calls,
      });
      room -= tokensOf(JSON.stringify(reply.calls));
      for (const { call, what } of checked) {
        let content: string;
        if ("wrong" in what) content = what.wrong;
        else if ("adds" in what)
          content = "First read what you need, then propose this again.";
        else {
          update(id, { phase: "searching" });
          const same = JSON.stringify(what.reads);
          if (asked.has(same)) content = "You have this already. Answer now.";
          else if (room < 80)
            content = "There is no room for more. Answer now.";
          else {
            asked.add(same);
            content = await read(what.reads);
          }
        }
        room -= tokensOf(content);
        messages.push({
          role: "tool",
          content,
          callId: call.id,
          tool: call.name,
        });
      }
      if (may.reads && room < 80) {
        may = { ...may, reads: false };
        tools = toolsFor(may);
      }
      // It has to come to an end: the last time, there is nothing to ask for.
      if (round >= MOST_ROUNDS) tools = [];
    }
  };

  /**
   * A search wants every word. When that finds nothing, each word is looked
   * for by itself, then the newest texts are shown: the user may ask in
   * another language than the text has, and small models give up at once.
   */
  const lookFor = async (call: LibraryCall): Promise<unknown> => {
    const answer = await world.library(call);
    if (call.tool !== "search_recordings") return answer;
    if (foundIn(answer).length) {
      // Each of them has every word.
      const words = [...new Set(call.query.split(/\s+/).filter(Boolean))];
      return {
        ...(answer as object),
        recordings: bestOf(
          words.map(() => answer),
          words,
        ),
      };
    }
    const words = wordsToTry(call.query);
    const some = bestOf(
      await Promise.all(
        words.map((query) => world.library({ tool: call.tool, query })),
      ),
      words,
    );
    if (some.length) return { recordings: some, instead: "words" };
    const newest = await world.library({ tool: "recent_recordings" });
    return { ...(newest as object), instead: "newest" };
  };

  const lookUp = async (call: LibraryCall, room: number, known: string[]) => {
    // The switch may have been turned off a moment ago.
    if (!world.permissions().reads)
      return { content: "The library is closed.", read: [] };
    try {
      // Two searches and a text that is read have to fit.
      const share = call.tool === "read_recording" ? room : room * 0.45;
      return libraryResult(call, await lookFor(call), share, known);
    } catch {
      return { content: "This could not be read.", read: [] };
    }
  };

  const start = (id: string) => {
    const mine = (run += 1);
    const still = () => mine === run && find(id) !== undefined;
    void work(id, still).catch((error: unknown) => {
      if (!still() || error === STALE) return;
      update(id, {
        phase: "failed",
        ...(error instanceof AssistantObstacle
          ? { fault: error.obstacle }
          : { error: error instanceof Error ? error.message : String(error) }),
      });
    });
  };

  const push = (
    question: string,
    topic: Topic,
    before: AssistantTurn[],
    { partly = false, looks = false } = {},
  ) => {
    const turn: AssistantTurn = {
      id: newId(),
      question: question.trim(),
      answer: "",
      phase: "reading",
      since: now(),
      error: "",
      cut: false,
      selectionCut: false,
      read: [],
      fromLibrary: false,
      unread: false,
      withoutTools: false,
      looks,
      partly,
      proposals: [],
      topic,
    };
    setState({ turns: [...before, turn].slice(-MOST_TURNS) });
    start(turn.id);
  };

  return {
    store,

    /** Asks. Without a `topic` it goes on with the last one. */
    ask: (question: string, topic?: Topic, partly?: boolean) => {
      if (!question.trim()) return;
      stop();
      const { turns } = getState();
      push(question, topic ?? turns.at(-1)?.topic ?? {}, turns, { partly });
    },

    /**
     * Asks a question once more, as it is now. What came after it goes.
     * `looks`: the library is searched for it first.
     */
    again: (id: string, question: string, looks = false) => {
      const { turns } = getState();
      const at = turns.findIndex((turn) => turn.id === id);
      if (at < 0 || !question.trim()) return;
      stop();
      const turn = turns[at]!;
      // What belongs to the question stays with it.
      const same = question.trim() === turn.question;
      push(question, turn.topic, turns.slice(0, at), {
        looks: looks || (same && turn.looks),
        partly: same && turn.partly,
      });
    },

    stop,

    /** Stops the model and forgets everything. */
    close: () => {
      stop();
      run += 1;
      takeBacks.clear();
      heldUp.clear();
      setState({ turns: [] });
    },

    /** The user's Yes or No to something the model wants to add. */
    decide: async (id: string, proposalId: string, yes: boolean) => {
      const proposal = find(id)?.proposals.find(
        (each) => each.id === proposalId,
      );
      // Once: a second click does not add it again.
      if (!proposal || !["asked", "failed"].includes(proposal.state)) return;
      const mark = (state: Proposal["state"], undo?: Proposal["undo"]) => {
        const turn = find(id);
        if (!turn) return;
        const proposals = turn.proposals.map((each) =>
          each.id === proposalId
            ? { ...each, state, ...(undo ? { undo } : {}) }
            : each,
        );
        const open = proposals.some((each) =>
          ["asked", "adding"].includes(each.state),
        );
        update(id, {
          proposals,
          ...(turn.phase === "asking" && !open ? { phase: "done" } : {}),
        });
      };
      if (!yes) return mark("declined");
      mark("adding");
      try {
        const takeBack = await world.add(
          proposal.kind === "note"
            ? { kind: "note", text: proposal.text }
            : {
                kind: "word",
                word: proposal.word,
                heardAs: proposal.heardAs,
              },
        );
        if (takeBack) takeBacks.set(proposalId, takeBack);
        mark("added", takeBack ? "can" : undefined);
      } catch {
        mark("failed");
      }
    },

    /** Takes back what a Yes added, and nothing that happened since. */
    undo: async (id: string, proposalId: string) => {
      const takeBack = takeBacks.get(proposalId);
      const mark = (change: Pick<Proposal, "state" | "undo">) => {
        const turn = find(id);
        if (!turn) return;
        update(id, {
          proposals: turn.proposals.map((each) =>
            each.id === proposalId ? { ...each, ...change } : each,
          ),
        });
      };
      if (!takeBack || !find(id)) return;
      // Once, however often it is pressed.
      takeBacks.delete(proposalId);
      mark({ state: "undoing" });
      try {
        mark({ state: (await takeBack()) ? "undone" : "kept" });
      } catch {
        takeBacks.set(proposalId, takeBack);
        mark({ state: "added", undo: "failed" });
      }
    },
  };
}
