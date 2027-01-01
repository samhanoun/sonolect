import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  AppWindow,
  BookPlus,
  Camera,
  Check,
  Copy,
  CornerDownLeft,
  Mic,
  Monitor,
  NotebookPen,
  Pencil,
  RotateCcw,
  Search,
  SendHorizontal,
  Settings2,
  Sparkles,
  Square,
  FileText,
  TextSelect,
  Undo2,
  X,
} from "lucide-react";
import { roughly } from "../answerPace";
import { isAnswering, type Obstacle } from "../assistant";
import {
  ASSISTANT_ACTION_EVENT,
  ASSISTANT_READY_EVENT,
  ASSISTANT_STATE_EVENT,
  type AssistantAction,
  type AssistantNotice,
  type AboutText,
  type AssistantView,
  type NextPicture,
  type PictureView,
  type ProposalView,
  type TurnView,
} from "../assistantWindow";
import { isWindowsPlatform } from "../desktopNative";
import { MAIN_WINDOW_LABEL, formatElapsed } from "../dictationBubble";
import {
  getLocale,
  isSupportedLocale,
  setLocale,
  useT,
  type LocaleKeys,
  type Translator,
} from "../i18n";
import { smallPicture } from "../screenPicture";
import { dragWindow } from "../windowDrag";
import { AnswerText } from "./AnswerText";
import "../styles/assistant.css";
import "../styles/readable.css";

/** Shown once it takes this long: a quick answer needs no clock. */
const CLOCK_AFTER_MS = 2500;
/** From then on it says that a smaller model would be faster. */
const SLOW_AFTER_MS = 20_000;

async function send(action: AssistantAction) {
  try {
    const { emitTo } = await import("@tauri-apps/api/event");
    await emitTo(MAIN_WINDOW_LABEL, ASSISTANT_ACTION_EVENT, action);
  } catch {
    // The main window is gone; nothing to do.
  }
}

/**
 * Whether the keyboard is nowhere: the button that was pressed is gone. A text
 * that is being marked stays marked.
 */
const isLost = () =>
  document.activeElement === document.body &&
  (getSelection()?.isCollapsed ?? true);

/** Milliseconds since `since`, counted while `runs`. */
function useElapsed(since: number, runs: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!runs) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [runs]);
  return Math.max(0, now - since);
}

/** What the model is doing, in words. */
function doingText({ phase, from }: TurnView, t: Translator): string {
  switch (phase) {
    case "online":
      return t("assistant.phase.online", { name: from?.name ?? "" });
    case "waiting":
    case "loading":
    case "thinking":
    case "writing":
    case "searching":
      return t(`assistant.phase.${phase}`);
    default:
      return t("assistant.phase.reading");
  }
}

function fromText(turn: TurnView, t: Translator): string {
  switch (turn.from?.place) {
    case "here":
      return t("assistant.from.here");
    case "server":
      return t("assistant.from.server", { name: turn.from.name });
    case "online":
      return t("assistant.from.online", { name: turn.from.name });
    default:
      return "";
  }
}

function Working({
  turn,
  usualMs,
}: {
  turn: TurnView;
  usualMs: number | undefined;
}) {
  const t = useT();
  const waits = turn.phase === "waiting";
  const elapsed = useElapsed(turn.since, !waits);
  return (
    <div className="assistant-working">
      <span className="assistant-pulse" aria-hidden="true" />
      <span>
        {doingText(turn, t)}
        {!waits && elapsed >= CLOCK_AFTER_MS && (
          <time>{formatElapsed(elapsed)}</time>
        )}
        {!waits && elapsed >= CLOCK_AFTER_MS && usualMs !== undefined && (
          <small>
            {t("assistant.usual.short", { time: roughly(usualMs, t.locale) })}
          </small>
        )}
        {!waits && turn.from?.place === "here" && elapsed >= SLOW_AFTER_MS && (
          <small>{t("assistant.slow")}</small>
        )}
      </span>
      <button
        type="button"
        className="studio-button secondary"
        onClick={() => void send({ do: "stop" })}
      >
        <Square size={13} />
        {t("assistant.stop")}
      </button>
    </div>
  );
}

const OBSTACLES: Record<
  Obstacle,
  { title: LocaleKeys; what: LocaleKeys; lead: LocaleKeys }
> = {
  noModel: {
    title: "assistant.noModel.title",
    what: "assistant.noModel.what",
    lead: "assistant.noModel.lead",
  },
  onlyLocal: {
    title: "assistant.onlyLocal.title",
    what: "assistant.onlyLocal.what",
    lead: "assistant.settings",
  },
};

function ObstacleCard({ obstacle }: { obstacle: Obstacle }) {
  const t = useT();
  const { title, what, lead } = OBSTACLES[obstacle];
  return (
    <section className="assistant-card warn" role="alert">
      <h2>{t(title)}</h2>
      <p>{t(what)}</p>
      <div className="assistant-buttons">
        <button
          type="button"
          className="studio-button"
          onClick={() => void send({ do: "settings" })}
        >
          <Settings2 size={15} />
          {t(lead)}
        </button>
      </div>
    </section>
  );
}

/** Something the model wants to add. All of it is shown before the Yes. */
function ProposalCard({
  turn,
  proposal,
}: {
  turn: string;
  proposal: ProposalView;
}) {
  const t = useT();
  const { kind, state, undo } = proposal;
  const decide = (answer: "yes" | "no" | "undo") =>
    void send({ do: answer, turn, proposal: proposal.id });
  const open = state === "asked" || state === "adding" || state === "failed";
  const added = state === "added" || state === "undoing";
  const done = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!open && isLost()) done.current?.focus();
  }, [open, state]);
  return (
    <section
      className="assistant-card"
      data-asks
      aria-labelledby={`proposal-${proposal.id}`}
    >
      <h2 id={`proposal-${proposal.id}`}>
        {kind === "note" ? <NotebookPen size={15} /> : <BookPlus size={15} />}
        {t(`assistant.add.${kind}`)}
      </h2>
      {kind === "note" ? (
        <p className="assistant-content" tabIndex={0}>
          {proposal.text}
        </p>
      ) : (
        <p className="assistant-content">
          <strong>{proposal.word}</strong>
          {proposal.heardAs && (
            <small>
              {t("assistant.add.heardAs", { words: proposal.heardAs })}
            </small>
          )}
        </p>
      )}
      {open ? (
        <>
          {proposal.kind === "word" && proposal.instead && (
            <p className="assistant-warning">
              {t("assistant.add.instead", {
                heard: proposal.heardAs || proposal.word,
                entry: proposal.instead,
                word: proposal.word,
              })}
            </p>
          )}
          {state === "failed" && (
            <p className="assistant-warning" role="alert">
              {t("assistant.add.failed")}
            </p>
          )}
          <div className="assistant-buttons">
            <button
              type="button"
              className="studio-button secondary"
              disabled={state === "adding"}
              onClick={() => decide("no")}
            >
              {t("assistant.add.no")}
            </button>
            <button
              type="button"
              className="studio-button"
              disabled={state === "adding"}
              onClick={() => decide("yes")}
            >
              {t(state === "failed" ? "assistant.again" : "assistant.add.yes")}
            </button>
          </div>
        </>
      ) : (
        <div className="assistant-added">
          <p ref={done} className="assistant-done" role="status" tabIndex={-1}>
            {added && <Check size={14} />}
            {t(
              added
                ? `assistant.added.${kind}`
                : state === "declined"
                  ? "assistant.add.declined"
                  : state === "kept"
                    ? "assistant.undo.kept"
                    : "assistant.undo.done",
            )}
          </p>
          {added && undo && (
            <button
              type="button"
              className="studio-button ghost"
              disabled={state === "undoing"}
              onClick={() => decide("undo")}
            >
              <Undo2 size={14} />
              {t("assistant.undo")}
            </button>
          )}
          {state === "added" && undo === "failed" && (
            <p className="assistant-warning" role="alert">
              {t("assistant.undo.failed")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/** A text to write in that sends with Enter. */
function QuestionField({
  value,
  label,
  placeholder,
  disabled = false,
  fieldRef,
  onChange,
  onSend,
}: {
  value: string;
  label: string;
  placeholder?: string;
  disabled?: boolean;
  fieldRef: React.RefObject<HTMLTextAreaElement | null>;
  onChange: (value: string) => void;
  onSend: () => void;
}) {
  // As high as what is in it, up to the limit of the styles.
  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight + 2}px`;
  }, [fieldRef, value]);
  return (
    <textarea
      ref={fieldRef}
      rows={1}
      value={value}
      aria-label={label}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event: KeyboardEvent) => {
        // Not the Enter that ends a word of an input method.
        if (
          event.key !== "Enter" ||
          event.shiftKey ||
          event.nativeEvent.isComposing
        )
          return;
        event.preventDefault();
        onSend();
      }}
    />
  );
}

function Question({
  turn,
  editing,
  onEdit,
}: {
  turn: TurnView;
  editing: boolean;
  onEdit: (on: boolean) => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState(turn.question);
  const field = useRef<HTMLTextAreaElement>(null);
  const pencil = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (editing) {
      setDraft(turn.question);
      field.current?.focus();
      field.current?.select();
    } else if (wasEditing.current) pencil.current?.focus();
    wasEditing.current = editing;
  }, [editing, turn.question]);
  const ask = () => {
    if (!draft.trim()) return;
    onEdit(false);
    void send({ do: "again", turn: turn.id, question: draft });
  };
  if (editing)
    return (
      <div className="assistant-edit">
        <QuestionField
          fieldRef={field}
          value={draft}
          label={t("assistant.edit")}
          onChange={setDraft}
          onSend={ask}
        />
        <div className="assistant-buttons">
          <button
            type="button"
            className="studio-button ghost"
            onClick={() => onEdit(false)}
          >
            {t("studio.common.cancel")}
          </button>
          <button
            type="button"
            className="studio-button"
            disabled={!draft.trim()}
            onClick={ask}
          >
            {t("assistant.askAgain")}
          </button>
        </div>
      </div>
    );
  return (
    <div className="assistant-question">
      <h2 id={`question-${turn.id}`}>{turn.question}</h2>
      <button
        ref={pencil}
        type="button"
        className="assistant-icon"
        aria-label={t("assistant.edit")}
        title={t("assistant.edit")}
        onClick={() => onEdit(true)}
      >
        <Pencil size={14} />
      </button>
    </div>
  );
}

function Actions({
  turn,
  notice,
  works,
}: {
  turn: TurnView;
  notice: AssistantNotice | undefined;
  works: boolean;
}) {
  const t = useT();
  const did = (kind: AssistantNotice["kind"]) => notice?.kind === kind;
  const button = (
    what: "insert" | "copy" | "save",
    label: ReactNode,
    icon: ReactNode,
    main = false,
  ) => (
    <button
      type="button"
      className={`studio-button ${main ? "" : "secondary"}`}
      // Not "disabled": the keyboard stays where it was.
      aria-disabled={works || undefined}
      onClick={() => {
        if (!works) void send({ do: what, turn: turn.id });
      }}
    >
      {icon}
      {label}
    </button>
  );
  const inserts = turn.insert === "cursor" || turn.insert === "selection";
  return (
    <>
      <div className="assistant-buttons start">
        {inserts &&
          button(
            "insert",
            t(
              turn.insert === "selection"
                ? "assistant.replace"
                : "assistant.insert",
            ),
            <CornerDownLeft size={15} />,
            true,
          )}
        {button(
          "copy",
          did("copied") ? t("assistant.copied") : t("studio.common.copy"),
          did("copied") ? <Check size={15} /> : <Copy size={15} />,
        )}
        {button(
          "save",
          did("saved") ? t("assistant.saved") : t("assistant.save"),
          did("saved") ? <Check size={15} /> : <NotebookPen size={15} />,
        )}
      </div>
      {turn.insert === "blocked" && (
        <p className="assistant-small">{t("assistant.insert.blocked")}</p>
      )}
      {did("problem") && (
        <p className="assistant-warning" role="alert">
          {notice?.text}
        </p>
      )}
    </>
  );
}

function Turn({
  turn,
  notice,
  busy,
  editing,
  last,
  usualMs,
  onEdit,
}: {
  turn: TurnView;
  notice: AssistantNotice | undefined;
  busy: boolean;
  editing: boolean;
  /** Asked again, it takes no later ones with it. */
  last: boolean;
  usualMs: number | undefined;
  onEdit: (on: boolean) => void;
}) {
  const t = useT();
  const works = isAnswering(turn.phase);
  const { fault } = turn;
  const obstacle =
    fault === "noModel" || fault === "onlyLocal" ? fault : undefined;
  const again = () =>
    void send({ do: "again", turn: turn.id, question: turn.question });
  const small = [
    turn.partly && t("assistant.partly"),
    turn.unseen && t(UNSEEN[turn.unseen]),
    turn.cut && t("assistant.cut"),
    turn.withoutTools && t("assistant.withoutTools"),
    turn.phase === "stopped" && t("assistant.stopped"),
  ].filter(Boolean);
  const from =
    !works && (turn.answer || turn.proposals.length) ? fromText(turn, t) : "";
  return (
    <article
      className={`assistant-turn ${turn.begins ? "begins" : ""}`}
      aria-labelledby={editing ? undefined : `question-${turn.id}`}
      aria-busy={works}
    >
      {turn.selection && (
        <div className="assistant-selection">
          <span>
            <TextSelect size={14} />
            {turn.selection.app
              ? t("assistant.selection.in", { app: turn.selection.app })
              : t("assistant.selection")}
          </span>
          <q>{turn.selection.text}</q>
          {turn.selection.cut && <small>{t("assistant.selection.cut")}</small>}
        </div>
      )}
      {turn.about && <About about={turn.about} />}
      {turn.picture && <Picture picture={turn.picture} />}
      {turn.notRead && (
        <p className="assistant-small">{t("assistant.selection.notRead")}</p>
      )}
      <Question turn={turn} editing={editing} onEdit={onEdit} />
      {turn.answer && <AnswerText text={turn.answer} />}
      {works && <Working turn={turn} usualMs={usualMs} />}
      {!works && turn.answer && (
        <Actions turn={turn} notice={notice} works={busy} />
      )}
      {small.map((line) => (
        <p className="assistant-small" key={String(line)}>
          {line}
        </p>
      ))}
      {turn.sawTexts &&
        turn.proposals.some(({ state }) => state === "asked") && (
          <p className="assistant-warning" data-asks>
            {t("assistant.add.warning")}
          </p>
        )}
      {turn.proposals.map((proposal) => (
        <ProposalCard key={proposal.id} turn={turn.id} proposal={proposal} />
      ))}
      {turn.phase === "failed" &&
        (obstacle ? (
          <ObstacleCard obstacle={obstacle} />
        ) : (
          <p className="assistant-warning" role="alert">
            {fault === "tooLong"
              ? // Only there it can read what is selected in an app.
                t(
                  isWindowsPlatform()
                    ? "assistant.fault.tooLong"
                    : "assistant.fault.tooLong.short",
                )
              : fault === "empty"
                ? t("assistant.fault.empty")
                : fault === "blind"
                  ? t("assistant.picture.blind")
                  : turn.error}
          </p>
        ))}
      {(turn.phase === "failed" || turn.phase === "stopped") &&
        !obstacle &&
        fault !== "tooLong" && (
          <div className="assistant-buttons start">
            <button
              type="button"
              className="studio-button secondary"
              onClick={again}
            >
              <RotateCcw size={14} />
              {t("assistant.again")}
            </button>
            {turn.phase === "failed" && (
              <button
                type="button"
                className="studio-button ghost"
                onClick={() => void send({ do: "settings" })}
              >
                <Settings2 size={14} />
                {t("assistant.settings")}
              </button>
            )}
          </div>
        )}
      {from && (
        <p className="assistant-from">
          {from}
          {turn.read.length > 0 &&
            ` ${t("assistant.from.read", { names: turn.read.join(", ") }).replace("….", "…")}`}
          {turn.unread &&
            !turn.withoutTools &&
            ` ${t("assistant.from.unread")}`}
        </p>
      )}
      {from && turn.unread && last && (
        <div className="assistant-buttons start">
          <button
            type="button"
            className="studio-button ghost"
            onClick={() => void send({ do: "look", turn: turn.id })}
          >
            <Search size={14} />
            {t("assistant.look")}
          </button>
        </div>
      )}
    </article>
  );
}

/** The text of the library that is asked about. */
function About({ about: { title, text, cut } }: { about: AboutText }) {
  const t = useT();
  return (
    <div className="assistant-selection">
      <span>
        <FileText size={14} aria-hidden="true" />
        {title
          ? t("assistant.about", { title })
          : t("assistant.about.untitled")}
      </span>
      <q>{text}</q>
      {cut && <small>{t("assistant.about.cut")}</small>}
    </div>
  );
}

/** A picture that the assistant got or will get, and what it is of. */
function Picture({
  picture: { id, what, app },
  children,
}: {
  picture: PictureView;
  children?: ReactNode;
}) {
  const t = useT();
  const [address, setAddress] = useState("");
  useEffect(() => {
    let over = false;
    let made = "";
    void smallPicture(id)
      .then((address) => {
        made = address;
        if (over) URL.revokeObjectURL(made);
        else setAddress(made);
      })
      // Its name is enough to know which one it is.
      .catch(() => undefined);
    return () => {
      over = true;
      URL.revokeObjectURL(made);
      setAddress("");
    };
  }, [id]);
  const of =
    what === "screen"
      ? t("assistant.picture.screen")
      : app
        ? t("assistant.picture.app", { app })
        : t("assistant.picture.window");
  return (
    <div className="assistant-picture">
      {address && <img src={address} alt="" />}
      <div>
        <span>
          {what === "screen" ? (
            <Monitor size={14} aria-hidden="true" />
          ) : (
            <AppWindow size={14} aria-hidden="true" />
          )}
          {of}
        </span>
        {children}
      </div>
    </div>
  );
}

const whereItGoes = (
  goesTo: NonNullable<NextPicture["goesTo"]>,
  t: Translator,
) =>
  goesTo.place === "here"
    ? t("assistant.picture.stays")
    : t("assistant.picture.goesTo", { name: goesTo.name });

/** The one that goes with the next question: the user sees it before. */
function PictureToSend({ picture }: { picture: NextPicture }) {
  const t = useT();
  const { what, goesTo, blind } = picture;
  const other = what === "window" ? "screen" : "window";
  return (
    <div className="assistant-about">
      <Picture picture={picture}>
        {goesTo && !blind && (
          <small className={goesTo.place === "here" ? "" : "away"}>
            {whereItGoes(goesTo, t)}
          </small>
        )}
        {blind && (
          <small className="away" role="alert">
            {t("assistant.picture.blind")}
          </small>
        )}
        <div className="assistant-buttons start">
          {blind && (
            <button
              type="button"
              className="studio-button ghost"
              onClick={() => void send({ do: "settings" })}
            >
              <Settings2 size={14} />
              {t("assistant.settings")}
            </button>
          )}
          <button
            type="button"
            className="studio-button ghost"
            onClick={() =>
              void send({ do: "picture", what: other, same: true })
            }
          >
            {t(
              other === "screen"
                ? "assistant.picture.toScreen"
                : "assistant.picture.toWindow",
            )}
          </button>
        </div>
      </Picture>
      <button
        type="button"
        className="assistant-icon"
        aria-label={t("assistant.picture.remove")}
        title={t("assistant.picture.remove")}
        onClick={() => void send({ do: "picture", what: "none", same: false })}
      >
        <X size={15} />
      </button>
    </div>
  );
}

const UNSEEN: Record<NonNullable<TurnView["unseen"]>, LocaleKeys> = {
  elsewhere: "assistant.unseen.elsewhere",
  blind: "assistant.unseen.blind",
  tooLong: "assistant.unseen.tooLong",
  failed: "assistant.unseen.failed",
};

const HEARING: Record<Exclude<AssistantView["hearing"], "no">, LocaleKeys> = {
  starting: "assistant.hearing.starting",
  listening: "assistant.hearing.listening",
  transcribing: "assistant.hearing.transcribing",
};

function Composer({ view }: { view: AssistantView }) {
  const t = useT();
  const [draft, setDraft] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const state = useRef<HTMLParagraphElement>(null);
  const done = useRef<HTMLButtonElement>(null);
  const { hearing, obstacle, picture, takes, pictureTrouble } = view;
  useEffect(() => {
    // The button that was pressed may be gone, and a question comes next.
    if (picture?.id !== undefined || isLost()) field.current?.focus();
  }, [picture?.id]);
  useEffect(() => {
    if (hearing === "no") field.current?.focus();
    // The field, or the button that was pressed, is gone.
    else if (isLost()) (done.current ?? state.current)?.focus();
  }, [hearing]);
  if (hearing !== "no")
    return (
      <footer className="assistant-composer hearing">
        <span className="assistant-pulse" aria-hidden="true" />
        <p ref={state} tabIndex={-1}>
          {view.heard || t(HEARING[hearing])}
        </p>
        {hearing !== "transcribing" && (
          <button
            ref={done}
            type="button"
            className="studio-button"
            onClick={() => void send({ do: "speak" })}
          >
            {t("assistant.hearing.done")}
          </button>
        )}
      </footer>
    );
  const ask = () => {
    // A picture that is being taken belongs to this question.
    if (!draft.trim() || takes) return;
    void send({ do: "ask", question: draft });
    setDraft("");
  };
  return (
    <footer className="assistant-composer">
      {view.trouble && (
        <p className="assistant-warning" role="alert">
          {view.trouble}
        </p>
      )}
      {pictureTrouble && (
        <p className="assistant-warning" role="alert">
          {pictureTrouble}
        </p>
      )}
      {view.about && (
        <div className="assistant-about">
          <About about={view.about} />
        </div>
      )}
      {picture && <PictureToSend picture={picture} />}
      <QuestionField
        fieldRef={field}
        value={draft}
        label={t("assistant.ask.label")}
        placeholder={t(
          view.about
            ? "assistant.ask.about"
            : picture
              ? "assistant.ask.picture"
              : view.turns.length
                ? "assistant.ask.further"
                : "assistant.ask.first",
        )}
        disabled={obstacle !== undefined}
        onChange={setDraft}
        onSend={ask}
      />
      {isWindowsPlatform() && (
        <button
          type="button"
          className="assistant-icon"
          aria-label={t("assistant.picture.take")}
          title={t("assistant.picture.take.hint")}
          disabled={obstacle !== undefined}
          // Not "disabled": the keyboard stays where it was.
          aria-disabled={takes}
          onClick={() => {
            if (!takes)
              void send({ do: "picture", what: "window", same: false });
          }}
        >
          <Camera size={17} />
        </button>
      )}
      <button
        type="button"
        className="assistant-icon"
        aria-label={t("assistant.speak")}
        title={
          view.keys
            ? `${t("assistant.speak")} (${view.keys})`
            : t("assistant.speak")
        }
        disabled={obstacle !== undefined}
        onClick={() => void send({ do: "speak" })}
      >
        <Mic size={17} />
      </button>
      <button
        type="button"
        className="assistant-icon main"
        aria-label={t("assistant.ask.send")}
        title={t("assistant.ask.send")}
        disabled={!draft.trim() || takes || obstacle !== undefined}
        onClick={ask}
      >
        <SendHorizontal size={16} />
      </button>
    </footer>
  );
}

/** The same of a picture that waits, with where it goes before it is sent. */
function pictureSpoken(picture: NextPicture | undefined, t: Translator) {
  // An alert says that this model sees none.
  if (!picture || picture.blind) return "";
  const { goesTo } = picture;
  const ready = t("assistant.picture.ready");
  return goesTo ? `${ready} ${whereItGoes(goesTo, t)}` : ready;
}

/** What a screen reader hears of it: not each word as it is written. */
function spokenState(view: AssistantView, t: Translator): string {
  if (view.hearing !== "no") return t(HEARING[view.hearing]);
  const turn = view.turns.at(-1);
  if (!turn) return "";
  if (isAnswering(turn.phase)) return doingText(turn, t);
  if (turn.phase === "asking") return t("assistant.ready.asks");
  if (turn.phase === "done" && turn.answer) return t("assistant.ready");
  return "";
}

const NOTHING_YET: AssistantView = {
  session: 0,
  look: { theme: "dark", textSize: "100" },
  locale: getLocale(),
  turns: [],
  hearing: "no",
  heard: "",
  trouble: "",
  works: false,
  takes: false,
  pictureTrouble: "",
  keys: "",
};

/** Whether a question is being written, or spoken, in this window. */
const isWriting = () =>
  document.hasFocus() &&
  Boolean(document.activeElement?.closest("textarea, .hearing"));

/** The page of the small window with the answers. */
export default function AssistantWindow() {
  const t = useT();
  const [view, setView] = useState<AssistantView>();
  const [editing, setEditing] = useState<string>();
  const list = useRef<HTMLDivElement>(null);
  /** Whether the end of the answer is followed: until the user scrolls up. */
  const follows = useRef(true);

  useEffect(() => {
    let disposed = false;
    let stop = () => {};
    void (async () => {
      const { emitTo, listen } = await import("@tauri-apps/api/event");
      const off = await listen<AssistantView>(
        ASSISTANT_STATE_EVENT,
        ({ payload }) => {
          // This window has its own settings store: it follows the main one.
          if (isSupportedLocale(payload.locale)) setLocale(payload.locale);
          Object.assign(document.documentElement.dataset, payload.look);
          setView(payload);
        },
      );
      if (disposed) return off();
      stop = off;
      await emitTo(MAIN_WINDOW_LABEL, ASSISTANT_READY_EVENT).catch(
        () => undefined,
      );
    })();
    return () => {
      disposed = true;
      stop();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      if (editing) setEditing(undefined);
      else void send({ do: "close" });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editing]);

  const shown = view ?? NOTHING_YET;
  const last = shown.turns.at(-1);
  // A dictation made while the cursor is here is a question: it could not be
  // pasted into this window, and would go to the app behind it.
  useEffect(() => {
    let told = false;
    const tell = () => {
      const now = isWriting();
      if (now !== told) void send({ do: "writing", on: now });
      told = now;
    };
    // After the element that gets the focus has it.
    const later = () => void setTimeout(tell);
    const events = ["focusin", "focusout", "focus", "blur"] as const;
    events.forEach((name) => window.addEventListener(name, later));
    later();
    return () =>
      events.forEach((name) => window.removeEventListener(name, later));
  }, [shown.session]);
  useEffect(() => setEditing(undefined), [shown.session]);
  useEffect(() => {
    if (last?.phase && !isAnswering(last.phase) && isLost())
      document
        .querySelector<HTMLElement>(".assistant-composer textarea")
        ?.focus();
  }, [last?.phase]);
  useEffect(() => {
    follows.current = true;
  }, [last?.id]);
  useLayoutEffect(() => {
    const element = list.current;
    if (!element || !follows.current || editing) return;
    element.scrollTop = element.scrollHeight;
    // What waits for a Yes is seen from its beginning.
    if (last?.phase === "asking")
      element
        .querySelector(".assistant-turn:last-child [data-asks]")
        ?.scrollIntoView({ block: "start" });
    // Also when a line comes in under the answer, or above the field.
  }, [
    editing,
    last?.answer,
    last?.id,
    last?.phase,
    shown.notice,
    shown.trouble,
    shown.picture?.id,
    shown.pictureTrouble,
  ]);

  return (
    <main className="assistant" aria-label={t("assistant.title")}>
      <header onPointerDown={dragWindow}>
        <Sparkles size={16} />
        <h1>{t("assistant.title")}</h1>
        <button
          type="button"
          className="assistant-icon"
          aria-label={t("assistant.close")}
          title={t("assistant.close")}
          onClick={() => void send({ do: "close" })}
        >
          <X size={17} />
        </button>
      </header>
      <div
        ref={list}
        className="assistant-list"
        onScroll={({ currentTarget: at }) => {
          follows.current =
            at.scrollHeight - at.scrollTop - at.clientHeight < 40;
        }}
      >
        {shown.turns.map((turn) => (
          <Turn
            key={turn.id}
            turn={turn}
            notice={shown.notice?.turn === turn.id ? shown.notice : undefined}
            busy={shown.works}
            editing={editing === turn.id}
            last={turn.id === last?.id}
            usualMs={shown.usualMs}
            onEdit={(on) => setEditing(on ? turn.id : undefined)}
          />
        ))}
        {view && !last && !shown.obstacle && (
          <div className="assistant-empty">
            <Sparkles size={22} />
            <p>{t("assistant.empty")}</p>
            <small>{t("assistant.empty.kept")}</small>
            {shown.usualMs !== undefined && (
              <small>
                {t("assistant.usual", {
                  time: roughly(shown.usualMs, t.locale),
                })}
              </small>
            )}
          </div>
        )}
        {shown.obstacle && !last?.fault && (
          <ObstacleCard obstacle={shown.obstacle} />
        )}
      </div>
      <Composer key={shown.session} view={shown} />
      <p className="assistant-spoken" role="status">
        {spokenState(shown, t)}
      </p>
      <p className="assistant-spoken" aria-live="polite">
        {pictureSpoken(shown.picture, t)}
      </p>
    </main>
  );
}
