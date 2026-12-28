import { useId, useMemo } from "react";
import {
  blocksOf,
  type Block,
  type ListItem,
  type Words,
} from "../assistantMarkdown";
import "../styles/answer.css";

/** What can be done in a note of the user's. An answer has none of it. */
export type NoteActions = {
  /** Ticks the box in this line of the text, or empties it. */
  onTick: (line: number) => void;
  onLink: (address: string) => void;
  /** What a link does, for its address. */
  linkTitle: (address: string) => string;
};

function Line({
  words,
  note,
}: {
  words: readonly Words[];
  note?: NoteActions;
}) {
  return words.map(({ text, bold, italic, code, link }, index) => {
    if (code) return <code key={index}>{text}</code>;
    const slanted = italic ? <em>{text}</em> : text;
    const said = bold ? <strong>{slanted}</strong> : slanted;
    if (!link || !note) return <span key={index}>{said}</span>;
    // The page itself never goes there: the browser of the user does.
    return (
      <a
        key={index}
        href={link}
        title={note.linkTitle(link)}
        onAuxClick={(event) => event.preventDefault()}
        // The menu of the web view could open or save it in here.
        onContextMenu={(event) => event.preventDefault()}
        onClick={(event) => {
          event.preventDefault();
          note.onLink(link);
        }}
      >
        {said}
      </a>
    );
  });
}

function Item({
  item: { level, label, words, box },
  ordered,
  note,
}: {
  item: ListItem;
  ordered: boolean;
  note: NoteActions | undefined;
}) {
  const id = useId();
  return (
    <li data-level={level}>
      {box ? (
        <input
          type="checkbox"
          checked={box.ticked}
          aria-labelledby={id}
          onChange={() => note?.onTick(box.line)}
        />
      ) : (
        // As the model numbered them: a list may begin at 3.
        <span aria-hidden={!ordered}>{label}</span>
      )}
      <span id={box && id}>
        <Line words={words} {...(note ? { note } : {})} />
      </span>
    </li>
  );
}

function Part({
  block,
  note,
}: {
  block: Block;
  note: NoteActions | undefined;
}) {
  switch (block.kind) {
    case "code":
      return (
        <pre tabIndex={0}>
          <code>{block.text}</code>
        </pre>
      );
    case "list": {
      const List = block.ordered ? "ol" : "ul";
      return (
        <List>
          {block.items.map((item, index) => (
            <Item key={index} item={item} ordered={block.ordered} note={note} />
          ))}
        </List>
      );
    }
    default: {
      const lines = block.lines.map((words, index) => (
        <span key={index}>
          {index > 0 && <br />}
          <Line words={words} {...(note ? { note } : {})} />
        </span>
      ));
      if (block.kind === "heading")
        return block.level ? (
          <p
            className="answer-heading"
            role="heading"
            // The note is a part of the page, with a heading of its own.
            aria-level={Math.min(6, block.level + 1)}
            data-level={block.level}
          >
            {lines}
          </p>
        ) : (
          <p className="answer-heading">{lines}</p>
        );
      return block.kind === "quote" ? (
        <blockquote>{lines}</blockquote>
      ) : (
        <p>{lines}</p>
      );
    }
  }
}

/**
 * What a model or the user wrote, as elements. It is text all the way: nothing
 * in it can become a picture or a script, and only a note has links.
 */
export function AnswerText({
  text,
  note,
}: {
  text: string;
  note?: NoteActions;
}) {
  const blocks = useMemo(
    () => blocksOf(text, { note: note !== undefined }),
    [text, note !== undefined],
  );
  return (
    <div className="answer-text">
      {blocks.map((block, index) => (
        <Part key={index} block={block} note={note} />
      ))}
    </div>
  );
}
