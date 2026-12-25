"use client";

import { useCallback, useEffect, useState } from "react";

type Load<T> = (signal: AbortSignal) => Promise<T>;

export type LoadState<T> =
  | { status: "loading" }
  | { status: "loaded"; data: T }
  | { status: "failed"; error: unknown };

/**
 * Runs a request and tracks its state. `load` must be memoised with useCallback: a new
 * function means a new request, and answers to an old one are cancelled and never shown.
 */
export function useLoad<T>(load: Load<T>): {
  state: LoadState<T>;
  retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<{
    load: Load<T>;
    attempt: number;
    state: LoadState<T>;
  } | null>(null);

  const current =
    answer?.load === load && answer.attempt === attempt ? answer.state : null;
  const hasAnswer = current !== null;

  useEffect(() => {
    if (hasAnswer) return;
    const abort = new AbortController();
    const settle = (state: LoadState<T>) => {
      if (!abort.signal.aborted) setAnswer({ load, attempt, state });
    };
    load(abort.signal).then(
      (data) => settle({ status: "loaded", data }),
      (error: unknown) => settle({ status: "failed", error }),
    );
    return () => abort.abort();
  }, [hasAnswer, load, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { state: current ?? { status: "loading" }, retry };
}
