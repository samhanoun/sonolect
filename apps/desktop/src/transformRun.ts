import { useEffect, useRef, useState } from "react";
import { useT } from "./i18n";
import { useDesktopStore } from "./store/appStore";
import { cancelTextTask, textRunner, type TextModelChoice } from "./textEngine";
import {
  TRANSFORM_FAULTS,
  TransformError,
  transformText,
  type TransformId,
  type TransformOptions,
} from "./transforms";

/**
 * Rewrites a text for a page, part by part. It says how far it is and what
 * went wrong, can be stopped, and stops when the page is left. `job` is the
 * name of the task.
 */
export function useTransformRun(job: string) {
  const t = useT();
  const [part, setPart] = useState<{ done: number; all: number }>();
  const [message, setMessage] = useState("");
  /** Counts the runs: only the last one may show its result. */
  const run = useRef(0);
  const going = useRef(false);
  const cancel = () => {
    if (!going.current) return;
    going.current = false;
    run.current += 1;
    void cancelTextTask(job);
  };
  const leave = useRef(cancel);
  leave.current = cancel;
  useEffect(() => () => leave.current(), []);

  return {
    working: Boolean(part),
    status: !part
      ? message
      : part.all > 1
        ? t("studio.transforms.part", { part: part.done + 1, all: part.all })
        : t("studio.common.working"),
    say: setMessage,
    stop: () => {
      cancel();
      setPart(undefined);
    },
    /** The new text, or nothing when it failed or was stopped. */
    start: async (
      text: string,
      id: TransformId,
      model: TextModelChoice,
      options: Pick<
        TransformOptions,
        "own" | "translateTo" | "mostWords" | "longestPart"
      >,
    ): Promise<string | undefined> => {
      const own = ++run.current;
      going.current = true;
      setMessage("");
      setPart({ done: 0, all: 1 });
      try {
        const changed = await transformText(text, id, {
          ...options,
          run: textRunner(
            model,
            () => useDesktopStore.getState().privacyLevel === "cloud",
          ),
          job,
          onPart: (done, all) => {
            // Stopped between two parts: the next one is not asked for.
            if (own !== run.current) throw new TransformError("empty");
            setPart({ done, all });
          },
        });
        return own === run.current ? changed : undefined;
      } catch (error) {
        if (own === run.current)
          setMessage(
            error instanceof TransformError
              ? t(TRANSFORM_FAULTS[error.fault])
              : error instanceof Error
                ? error.message
                : String(error),
          );
        return undefined;
      } finally {
        if (own === run.current) {
          going.current = false;
          setPart(undefined);
        }
      }
    },
  };
}
