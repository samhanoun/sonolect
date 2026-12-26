import { useMemo } from "react";
import { blocksOf, type Block, type Words } from "../assistantMarkdown";

function Line({ words }: { words: readonly Words[] }) {
  return words.map(({ text, bold, italic, code }, index) => {
    if (code) return <code key={index}>{text}</code>;
    const slanted = italic ? <em>{text}</em> : text;
    return bold ? (
      <strong key={index}>{slanted}</strong>
    ) : (
      <span key={index}>{slanted}</span>
    );
  });
}

function Part({ block }: { block: Block }) {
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
          {block.items.map(({ level, label, words }, index) => (
            <li key={index} data-level={level}>
              {/* As the model numbered them: a list may begin at 3. */}
              <span aria-hidden={!block.ordered}>{label}</span>
              <span>
                <Line words={words} />
              </span>
            </li>
          ))}
        </List>
      );
    }
    default: {
      const lines = block.lines.map((words, index) => (
        <span key={index}>
          {index > 0 && <br />}
          <Line words={words} />
        </span>
      ));
      if (block.kind === "heading")
        return <p className="answer-heading">{lines}</p>;
      return block.kind === "quote" ? (
        <blockquote>{lines}</blockquote>
      ) : (
        <p>{lines}</p>
      );
    }
  }
}

/**
 * What a model wrote, as elements. It is text all the way: nothing in it can
 * become a link, a picture or a script.
 */
export function AnswerText({ text }: { text: string }) {
  const blocks = useMemo(() => blocksOf(text), [text]);
  return (
    <div className="answer-text">
      {blocks.map((block, index) => (
        <Part key={index} block={block} />
      ))}
    </div>
  );
}
