import { useEffect, useState } from "react";
import {
  findBubblePlace,
  putBubble,
  showBubbleAgain,
  useBubblePlace,
  type BubbleFollows,
} from "../bubblePlace";
import {
  BUBBLE_EDGES,
  isBubbleEdge,
  type BubbleEdge,
} from "../dictationBubble";
import { useT } from "../i18n";
import "../styles/bubble-place.css";

/** Where the bubble sits, and the way back when it was put away. */
export function StudioBubblePlace() {
  const t = useT();
  const { placement, hiddenUntil } = useBubblePlace();
  const [problem, setProblem] = useState("");

  useEffect(() => void findBubblePlace().catch(() => undefined), []);

  const put = (to: { edge?: BubbleEdge; follows?: BubbleFollows }) => {
    setProblem("");
    putBubble(to).catch((error: unknown) =>
      setProblem(error instanceof Error ? error.message : String(error)),
    );
  };

  return (
    <>
      {hiddenUntil !== undefined && (
        <p className="studio-notice studio-bubble-hidden" role="status">
          {t("studio.bubble.hidden", {
            time: new Date(hiddenUntil).toLocaleTimeString(t.locale, {
              hour: "numeric",
              minute: "2-digit",
            }),
          })}
          <button
            type="button"
            className="studio-button secondary"
            onClick={showBubbleAgain}
          >
            {t("studio.bubble.showAgain")}
          </button>
        </p>
      )}
      {placement?.movable && (
        <>
          <label>
            {t("studio.bubble.place")}
            <select
              value={placement.edge ?? "own"}
              aria-describedby="bubble-place-hint"
              onChange={({ target }) => {
                if (isBubbleEdge(target.value)) put({ edge: target.value });
              }}
            >
              {placement.edge === null && (
                <option value="own">{t("studio.bubble.place.own")}</option>
              )}
              {BUBBLE_EDGES.map((edge) => (
                <option key={edge} value={edge}>
                  {t(`studio.bubble.place.${edge}`)}
                </option>
              ))}
            </select>
          </label>
          <p className="studio-muted" id="bubble-place-hint">
            {t("studio.bubble.place.hint")}
          </p>
          {placement.follows && (
            <label>
              {t("studio.bubble.screen")}
              <select
                value={placement.follows}
                onChange={({ target }) =>
                  put({ follows: target.value as BubbleFollows })
                }
              >
                <option value="window">
                  {t("studio.bubble.screen.window")}
                </option>
                <option value="mouse">{t("studio.bubble.screen.mouse")}</option>
              </select>
            </label>
          )}
        </>
      )}
      {problem && (
        <p role="alert" className="studio-notice">
          {problem}
        </p>
      )}
    </>
  );
}
