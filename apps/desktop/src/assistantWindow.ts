/**
 * What the main window and the small window of the assistant tell each other.
 * The main window does everything; the small one draws what it is told and
 * sends back what the user does, as with the bubble.
 */
import { shownAs, type Appearance } from "./appearance";
import {
  isAnswering,
  type AnswerFrom,
  type Topic,
  type AssistantFault,
  type AssistantPhase,
  type AssistantTurn,
  type Obstacle,
  type Proposal,
  type Unseen,
} from "./assistant";
import type { SupportedLocale } from "./i18n";
import type { PictureOf, ScreenPicture } from "./screenPicture";
import { cutAt } from "./wholeSigns";

export const ASSISTANT_WINDOW_LABEL = "assistant";
/** main → window: everything there is to show, on every change. */
export const ASSISTANT_STATE_EVENT = "sonolect://assistant/state";
/** window → main: what the user does. */
export const ASSISTANT_ACTION_EVENT = "sonolect://assistant/action";
/** window → main: it is there, and wants to know what to show. */
export const ASSISTANT_READY_EVENT = "sonolect://assistant/ready";

/** Something to add, and what a Yes would change beside it. */
export type ProposalView = Proposal & {
  /** So far, what is heard is written as this other word. */
  instead?: string | undefined;
};

/** A text of the library that questions are asked about. */
export type AboutText = {
  title: string;
  /** How it begins. */
  text: string;
  /** Only the parts of it that fit the question were read. */
  cut: boolean;
};

/** A picture as it is shown: the window fetches it by its number. */
export type PictureView = {
  id: number;
  what: PictureOf;
  /** Of the window. Empty when it is not known. */
  app: string;
};

export type TurnView = {
  id: string;
  question: string;
  answer: string;
  phase: AssistantPhase;
  since: number;
  fault?: AssistantFault | undefined;
  error: string;
  cut: boolean;
  from?: AnswerFrom | undefined;
  /** The notes and recordings it comes from, by name. */
  read: string[];
  unread: boolean;
  withoutTools: boolean;
  /** A part of the spoken question is missing. */
  partly: boolean;
  proposals: ProposalView[];
  /** The model saw texts that others may have written. */
  sawTexts: boolean;
  /** It begins a new conversation. */
  begins: boolean;
  /** The selected text it is about, on its first question. */
  selection?: { text: string; app: string; cut: boolean } | undefined;
  /** The text of the library it is about, on its first question. */
  about?: AboutText | undefined;
  /** The picture it is about, on its first question. */
  picture?: PictureView | undefined;
  /** Why it was asked without the picture that was taken for it. */
  unseen?: Unseen | undefined;
  /** A text may have been selected, and was not read. On its first question. */
  notRead: boolean;
  /**
   * What Insert would do. Over a selection of which only a part was read, or
   * with half an answer, it would lose the rest: "blocked".
   */
  insert: "cursor" | "selection" | "blocked" | "none";
  app: string;
};

/** Something that was just done, or could not be. */
export type AssistantNotice = {
  turn: string;
  kind: "copied" | "saved" | "problem";
  text?: string;
};

/** A picture that was taken and is not sent yet. */
export type NextPicture = PictureView & {
  /** Where the model runs that will get it, once that is known. */
  goesTo?: AnswerFrom | undefined;
  /** The chosen model cannot see pictures. */
  blind: boolean;
};

export type Hearing = "no" | "starting" | "listening" | "transcribing";

export type AssistantView = {
  /** Another one each time it is closed: nothing typed there stays either. */
  session: number;
  look: ReturnType<typeof shownAs>;
  locale: SupportedLocale;
  turns: TurnView[];
  /** Why nothing can be answered at the moment. */
  obstacle?: Obstacle | undefined;
  /** A question is being spoken. */
  hearing: Hearing;
  heard: string;
  /** Why the question that was spoken last did not come. Empty when it did. */
  trouble: string;
  notice?: AssistantNotice | undefined;
  /** An answer is being inserted or saved: a second click does nothing. */
  works: boolean;
  /** What the next question is about, when that is a text of the library. */
  about?: AboutText | undefined;
  /** The picture that goes with the next question. */
  picture?: NextPicture | undefined;
  /** One is being taken. */
  takes: boolean;
  /** Why none could be taken. Empty when it could. */
  pictureTrouble: string;
  /** The shortcut of the assistant, as it is shown. Empty without one. */
  keys: string;
  /** What an answer of the chosen model usually takes, once it is known. */
  usualMs?: number | undefined;
};

export type AssistantAction =
  | { do: "ask"; question: string }
  | { do: "again"; turn: string; question: string }
  /** To look into the library for it, which the model did not. */
  | { do: "copy" | "insert" | "save" | "look"; turn: string }
  | { do: "yes" | "no" | "undo"; turn: string; proposal: string }
  /** To show it what is on the screen with the next question, or not to. */
  /** `same`: of the window of the picture that is there already. */
  | { do: "picture"; what: PictureOf | "none"; same: boolean }
  /** The cursor is in a field of the window, or no longer. */
  | { do: "writing"; on: boolean }
  | { do: "speak" | "stop" | "close" | "settings" };

const text = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 20_000;

/** Reads an action: any page of the app could have sent it. */
export function parseAssistantAction(
  value: unknown,
): AssistantAction | undefined {
  if (!value || typeof value !== "object") return undefined;
  const {
    do: what,
    turn,
    question,
    proposal,
    on,
    what: of,
    same,
  } = value as Record<string, unknown>;
  switch (what) {
    case "ask":
      return text(question) ? { do: what, question } : undefined;
    case "again":
      return text(turn) && text(question)
        ? { do: what, turn, question }
        : undefined;
    case "copy":
    case "insert":
    case "save":
    case "look":
      return text(turn) ? { do: what, turn } : undefined;
    case "yes":
    case "no":
    case "undo":
      return text(turn) && text(proposal)
        ? { do: what, turn, proposal }
        : undefined;
    case "writing":
      return typeof on === "boolean" ? { do: what, on } : undefined;
    case "picture":
      return of === "window" || of === "screen" || of === "none"
        ? { do: what, what: of, same: same === true }
        : undefined;
    case "speak":
    case "stop":
    case "close":
    case "settings":
      return { do: what };
    default:
      return undefined;
  }
}

/** What is shown of a selected text: enough to know which one it is. */
const SHOWN_OF_SELECTION = 240;

/** What Insert can do with an answer, and where. */
export function insertOf(turn: AssistantTurn): TurnView["insert"] {
  if (
    !turn.answer ||
    isAnswering(turn.phase) ||
    turn.topic.target === undefined
  )
    return "none";
  if (!turn.topic.selection) return "cursor";
  const partial = turn.selectionCut || turn.cut || turn.phase !== "done";
  return partial ? "blocked" : "selection";
}

const beginning = (text: string) =>
  text.length > SHOWN_OF_SELECTION
    ? `${cutAt(text, SHOWN_OF_SELECTION).trimEnd()}…`
    : text;

export const aboutText = (
  { title, text }: { title: string; text: string },
  cut = false,
): AboutText => ({ title, text: beginning(text.trim()), cut });

export const pictureOf = (
  { id, what }: ScreenPicture,
  app = "",
): PictureView => ({ id, what, app });

export function turnsAsShown(
  turns: readonly AssistantTurn[],
  /** The word that would lose what is heard to this one. */
  taken: (heard: string, word: string) => string | undefined = () => undefined,
): TurnView[] {
  let sawTexts = false;
  /** What the window has shown a picture for: once is enough. */
  const shown = new Set<Topic>();
  return turns.map((turn, index) => {
    const { topic } = turn;
    const first = topic !== turns[index - 1]?.topic;
    const picture =
      topic.picture && !turn.unseen && !shown.has(topic)
        ? pictureOf(topic.picture, topic.app)
        : undefined;
    if (picture) shown.add(topic);
    sawTexts =
      (!first && sawTexts) ||
      turn.read.length > 0 ||
      Boolean(topic.selection || topic.material || topic.picture);
    return {
      id: turn.id,
      question: turn.question,
      answer: turn.answer,
      phase: turn.phase,
      since: turn.since,
      fault: turn.fault,
      error: turn.error,
      cut: turn.cut,
      from: turn.from,
      read: turn.read.map(({ title }) => title).filter(Boolean),
      unread: turn.unread,
      withoutTools: turn.withoutTools,
      partly: turn.partly,
      proposals: turn.proposals.map((proposal) => {
        const { state } = proposal;
        const open = ["asked", "adding", "failed"].includes(state);
        if (proposal.kind !== "word" || !open) return proposal;
        const { word, heardAs } = proposal;
        return { ...proposal, instead: taken(heardAs || word, word) };
      }),
      sawTexts,
      begins: first && index > 0,
      selection:
        first && topic.selection
          ? {
              text: beginning(topic.selection),
              app: topic.app ?? "",
              cut: turn.selectionCut,
            }
          : undefined,
      about:
        first && topic.material
          ? aboutText(topic.material, turn.selectionCut)
          : undefined,
      picture,
      unseen: turn.unseen,
      // What is selected there can be seen in the picture.
      notRead:
        first && topic.notRead === true && (!topic.picture || !!turn.unseen),
      insert: insertOf(turn),
      app: topic.app ?? "",
    };
  });
}

/** The look of the main window, for one that has no settings of its own. */
export const lookOf = (appearance: Appearance, systemLight: boolean) =>
  shownAs(appearance, systemLight);
