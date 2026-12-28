import { highlight, type TextPart } from "../libraryView";
import "../styles/highlighted.css";

/** A text with what was searched for marked. */
export function Highlighted({
  text,
  terms,
}: {
  text: string;
  terms: readonly string[];
}) {
  const parts: TextPart[] = terms.length
    ? highlight(text, terms)
    : [{ text, hit: false }];
  return parts.map((part, index) =>
    part.hit ? (
      <mark key={index} className="studio-library-hit">
        {part.text}
      </mark>
    ) : (
      part.text
    ),
  );
}
