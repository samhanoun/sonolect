import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Bold,
  Eye,
  Heading,
  List,
  ListChecks,
  type LucideIcon,
} from "lucide-react";
import { addressOpened } from "../../assistantMarkdown";
import type { CursorText } from "../../cursorFit";
import { isMacPlatform } from "../../desktopNative";
import { displayAccelerator } from "../../dictationBubble";
import { useT, type LocaleKeys, type Translator } from "../../i18n";
import { localizeNativeMessage } from "../../nativeMessages";
import { mergeTexts, moveCursor } from "../../noteMerge";
import {
  applyEdit,
  difference,
  enterInList,
  nextHeading,
  tickBox,
  toggleBold,
  toggleList,
  type Edit,
} from "../../noteWriting";
import { openLink } from "../../openLink";
import { useScratchpad, type Note } from "../../scratchpad";
import { shortcutKeyNames } from "../../shortcuts";
import { AnswerText } from "../AnswerText";

/** How much of the note a dictation gets to see, to go on from it. */
const CONTEXT = 400;

/** What the window around it does with the text. */
export type NoteTextHandle = {
  /** Ready to type, with the cursor where it was. */
  focus: () => void;
  hasFocus: () => boolean;
  /** Whether the preview is there, and not the text. */
  isRead: () => boolean;
  cursor: () => CursorText;
  /** Puts a dictation where the cursor is, or was when the user left. */
  insert: (spoken: string, cursorAt?: number) => void;
  /** Another text instead, as a step that Ctrl+Z takes back. */
  replace: (text: string) => void;
};

type Format = {
  name: LocaleKeys;
  icon: LucideIcon;
  keys?: string;
  edit: (text: string, start: number, end: number) => Edit;
};

const FORMATS: readonly Format[] = [
  { name: "studio.notes.heading", icon: Heading, edit: nextHeading },
  { name: "studio.notes.bold", icon: Bold, keys: "B", edit: toggleBold },
  {
    name: "studio.notes.bullets",
    icon: List,
    edit: (text, start, end) => toggleList(text, start, end, "bullets"),
  },
  {
    name: "studio.notes.boxes",
    icon: ListChecks,
    edit: (text, start, end) => toggleList(text, start, end, "boxes"),
  },
];

/** "Ctrl+B", or "⌘B", as the keys are called in this language. */
const keysOf = (key: string, t: Translator) =>
  displayAccelerator(
    `CommandOrControl+${key}`,
    isMacPlatform(),
    shortcutKeyNames(t),
  );
export const withKey = (name: string, key: string, t: Translator) =>
  `${name} (${keysOf(key, t)})`;
export const undoKeys = (t: Translator) => keysOf("Z", t);

/**
 * Something done in the field while the user is somewhere else in the window:
 * the focus goes back there, and nothing that is read moves away.
 */
function inField(field: HTMLTextAreaElement, job: () => void): void {
  const before = document.activeElement;
  const places: [Element, number][] = [];
  for (let at: Element | null = field; at; at = at.parentElement)
    places.push([at, at.scrollTop]);
  if (before !== field) field.focus({ preventScroll: true });
  job();
  if (before === field) field.focus({ preventScroll: true });
  else if (before instanceof HTMLElement && before !== document.body)
    before.focus({ preventScroll: true });
  else field.blur();
  for (const [at, top] of places) if (at.scrollTop !== top) at.scrollTop = top;
}

const textNow = (id: string) =>
  useScratchpad.getState().notes.find((note) => note.id === id)?.text;

/**
 * The text of the open note: where it is written, and how it looks when it is
 * read. What the user types stays in the field; what the other window did to
 * the note is put into it, and the cursor stays with its word.
 */
export function NoteText({
  note: { id, text },
  handle,
  say,
  tools,
  instead,
}: {
  note: Note;
  handle: RefObject<NoteTextHandle | null>;
  say: (message: string) => void;
  /** More buttons beside those for the text. */
  tools?: ReactNode;
  /** Shown in place of the text, which waits meanwhile. */
  instead?: ReactNode;
}) {
  const t = useT();
  const [preview, setPreview] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const read = useRef<HTMLDivElement>(null);
  const [first] = useState(text);
  /** What the field and the store last had in common. */
  const drawn = useRef(first);
  /** Letters that an input method is still putting together, here or beside. */
  const composing = useRef(false);
  /** The user wrote in it: there are steps that can be taken back. */
  const hasSteps = useRef(false);
  const drawing = useRef(false);
  const { write } = useScratchpad.getState();

  /** Puts into the field what came from elsewhere. */
  const draw = (next: string) => {
    const field = area.current;
    if (!field || composing.current) return;
    const { value } = field;
    if (value !== next) {
      const select = [field.selectionStart, field.selectionEnd].map((at) =>
        moveCursor(value, next, at),
      ) as [number, number];
      drawing.current = true;
      inField(field, () => {
        // Another value takes all steps away: what the user just wrote over
        // could not be brought back any more. So it is typed.
        if (hasSteps.current)
          applyEdit(field, { ...difference(value, next), select }, () => {});
        else {
          field.value = next;
          field.setSelectionRange(...select);
        }
      });
      drawing.current = false;
    }
    drawn.current = next;
  };
  useLayoutEffect(() => draw(text));
  // A web view starts at the top, and a dictation would go in before the rest.
  useLayoutEffect(() => {
    area.current?.setSelectionRange(first.length, first.length);
  }, [first]);

  const typed = () => {
    if (drawing.current) return;
    hasSteps.current = true;
    const { value } = area.current!;
    const kept = textNow(id);
    const next =
      kept === undefined || kept === drawn.current
        ? value
        : mergeTexts(drawn.current, value, kept);
    drawn.current = value;
    write(id, next);
  };

  const edit = (change: Edit) => {
    const field = area.current;
    if (field) applyEdit(field, change, typed);
  };
  const format = ({ edit: change }: Format) => {
    const field = area.current!;
    edit(change(field.value, field.selectionStart, field.selectionEnd));
  };

  /**
   * The field does it, although the text is only read: so there is one row of
   * steps to take back.
   */
  const tick = (line: number) => {
    const field = area.current!;
    const { value, selectionStart, selectionEnd } = field;
    inField(field, () =>
      edit({
        ...difference(value, tickBox(value, line)),
        select: [selectionStart, selectionEnd],
      }),
    );
  };

  useImperativeHandle(handle, () => {
    const focus = () => {
      setPreview(false);
      area.current?.focus();
    };
    return {
      focus,
      hasFocus: () =>
        document.hasFocus() && document.activeElement === area.current,
      isRead: () => Boolean(read.current),
      cursor: () => {
        const { value, selectionStart, selectionEnd } = area.current ?? {
          value: "",
          selectionStart: 0,
          selectionEnd: 0,
        };
        return {
          before: value.slice(
            Math.max(0, selectionStart - CONTEXT),
            selectionStart,
          ),
          selected: value.slice(selectionStart, selectionEnd),
          after: value.slice(selectionEnd, selectionEnd + CONTEXT),
          oneLine: false,
        };
      },
      insert: (spoken, cursorAt = spoken.length) => {
        // The buttons beside it may have the focus. The cursor stayed.
        focus();
        const field = area.current!;
        const at = field.selectionStart + cursorAt;
        edit({
          from: field.selectionStart,
          to: field.selectionEnd,
          insert: spoken,
          select: [at, at],
        });
      },
      replace: (next) => {
        focus();
        const { length } = area.current!.value;
        edit({ from: 0, to: length, insert: next, select: [0, 0] });
        area.current!.scrollTop = 0;
      },
    };
    // Each of them reads the field, and nothing of this drawing.
  }, []);

  useEffect(() => {
    if (preview) read.current?.focus();
  }, [preview]);

  // In the search or the tags as well: the focus would be taken from there.
  useEffect(() => {
    const begins = () => void (composing.current = true);
    const ends = () => {
      composing.current = false;
      draw(textNow(id) ?? text);
    };
    document.addEventListener("compositionstart", begins);
    document.addEventListener("compositionend", ends);
    return () => {
      document.removeEventListener("compositionstart", begins);
      document.removeEventListener("compositionend", ends);
    };
  });

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    const { value, selectionStart, selectionEnd } = event.currentTarget;
    const command = isMacPlatform() ? event.metaKey : event.ctrlKey;
    if (event.key === "Enter" && !event.shiftKey && !command && !event.altKey) {
      const next = enterInList(value, selectionStart, selectionEnd);
      if (!next) return;
      event.preventDefault();
      edit(next);
    } else if (
      event.key.toLowerCase() === "b" &&
      command &&
      !event.shiftKey &&
      !event.altKey
    ) {
      event.preventDefault();
      edit(toggleBold(value, selectionStart, selectionEnd));
    }
  };
  const isWritten = !preview && !instead;
  return (
    <div className="studio-note">
      <div
        className="studio-note-tools"
        role="group"
        aria-label={t("studio.notes.format")}
      >
        {FORMATS.map((one) => {
          const { name, icon: Icon, keys } = one;
          return (
            <button
              key={name}
              type="button"
              className="studio-note-tool"
              aria-label={t(name)}
              title={keys ? withKey(t(name), keys, t) : t(name)}
              disabled={!isWritten}
              // A click leaves the cursor where it is.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => format(one)}
            >
              <Icon size={16} aria-hidden="true" />
            </button>
          );
        })}
        <button
          type="button"
          className="studio-note-tool with-name"
          title={t("studio.notes.preview")}
          aria-pressed={preview && !instead}
          disabled={Boolean(instead) || (!preview && !text.trim())}
          onClick={() => {
            if (preview) handle.current?.focus();
            else setPreview(true);
          }}
        >
          <Eye size={16} aria-hidden="true" />
          <span>{t("studio.notes.preview")}</span>
        </button>
        {tools}
      </div>
      <textarea
        ref={area}
        dir="auto"
        defaultValue={first}
        className={isWritten ? undefined : "away"}
        aria-hidden={isWritten ? undefined : true}
        tabIndex={isWritten ? undefined : -1}
        aria-label={t("studio.notes.text")}
        placeholder={t("studio.notes.placeholder")}
        onChange={typed}
        onKeyDown={onKeyDown}
      />
      {preview && !instead && (
        <div
          ref={read}
          className="studio-note-preview"
          role="region"
          tabIndex={0}
          dir="auto"
          aria-label={t("studio.notes.preview")}
          onKeyDown={(event) => {
            const command = isMacPlatform() ? event.metaKey : event.ctrlKey;
            const key = event.key.toLowerCase();
            if (key === "escape") {
              // Back to the text. The next one is for the window.
              event.preventDefault();
              event.stopPropagation();
              handle.current?.focus();
              return;
            }
            if (!command || event.altKey || (key !== "z" && key !== "y"))
              return;
            event.preventDefault();
            inField(area.current!, () =>
              document.execCommand(
                key === "y" || event.shiftKey ? "redo" : "undo",
              ),
            );
          }}
        >
          <AnswerText
            text={text}
            note={{
              onTick: tick,
              onLink: (address) =>
                void openLink(address).catch((error: unknown) =>
                  say(localizeNativeMessage(String(error), t)),
                ),
              linkTitle: (link) =>
                t("studio.notes.link", { address: addressOpened(link) }),
            }}
          />
        </div>
      )}
      {instead}
    </div>
  );
}
