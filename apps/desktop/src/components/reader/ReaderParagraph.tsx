import { memo, type ReactNode } from "react";
import { sentencesOf } from "../../reader/sentences";
import type { Block, Span } from "../../reader/types";

const HEADINGS = ["h2", "h3", "h4"] as const;

/**
 * One block of the document, sentence by sentence. The words are only ever
 * text nodes: nothing of a document is read as HTML.
 */
export const ReaderParagraph = memo(function ReaderParagraph({
  block,
  index,
  language,
  spoken,
  tabStop,
  hint,
  notRead,
}: {
  block: Block;
  index: number;
  language: string | undefined;
  /** The sentence the voice is at, when it is in this block. */
  spoken: Span | null;
  tabStop: boolean;
  /** The id of the text that says what Enter does. */
  hint: string;
  /** Says that a note is not read aloud. */
  notRead: string;
}) {
  const Tag =
    block.kind === "heading" ? HEADINGS[(block.level ?? 1) - 1]! : "p";
  const note = block.kind === "note";
  return (
    <div className="reader-block" data-block={index}>
      <Tag
        className={note ? "reader-aside" : undefined}
        title={note ? notRead : undefined}
        dir="auto"
        tabIndex={tabStop ? 0 : -1}
        aria-describedby={tabStop && !note ? hint : undefined}
      >
        {note ? block.text : sentences(block, language, spoken)}
      </Tag>
    </div>
  );
});

function sentences(
  block: Block,
  language: string | undefined,
  spoken: Span | null,
): ReactNode[] {
  const { text } = block;
  const parts: ReactNode[] = [];
  let end = 0;
  for (const span of sentencesOf(block, language)) {
    if (span.start > end) parts.push(text.slice(end, span.start));
    const here = spoken?.start === span.start;
    parts.push(
      <span
        key={span.start}
        data-start={span.start}
        className={here ? "reader-spoken" : undefined}
        aria-current={here || undefined}
      >
        {text.slice(span.start, span.end)}
      </span>,
    );
    end = span.end;
  }
  if (end < text.length) parts.push(text.slice(end));
  return parts;
}
