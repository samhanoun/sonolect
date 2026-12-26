import { useEffect, useState } from "react";

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/**
 * What a server says about itself. It is asked again when `ask` is another
 * function: keep one with useMemo for as long as it asks the same server.
 */
export function useServerStatus<T>(ask: (() => Promise<T>) | undefined) {
  const [round, setRound] = useState(0);
  const [answer, setAnswer] = useState<{
    ask: () => Promise<T>;
    round: number;
    status?: T;
    error?: string;
  }>();
  useEffect(() => {
    if (!ask) return;
    let current = true;
    ask()
      .then((status) => ({ status }))
      .catch((error: unknown) => ({ error: messageOf(error) }))
      .then((found) => {
        if (current) setAnswer({ ask, round, ...found });
      });
    return () => {
      current = false;
    };
  }, [ask, round]);
  // Not what another server said.
  const own = answer && answer.ask === ask ? answer : undefined;
  return {
    status: own?.status,
    error: own?.error,
    looking: ask !== undefined && own?.round !== round,
    look: () => setRound((round) => round + 1),
  };
}
