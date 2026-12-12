"use client";

import { useCallback, useEffect, useState } from "react";

type LoadState<T> =
  | { status: "loading"; data: null; error: "" }
  | { status: "ready"; data: T; error: "" }
  | { status: "error"; data: null; error: string };

/**
 * Loads data and tracks loading / ready / error, with a retry().
 * `key` describes what to load (e.g. "entry:123:v4"); when it changes, the data reloads,
 * and an older request that finishes late is ignored. Pass key = null to load nothing.
 */
export function useLoad<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>): LoadState<T> & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const fullKey = key === null ? null : `${key}#${attempt}`;
  const [result, setResult] = useState<{ key: string | null; state: LoadState<T> }>({
    key: null,
    state: { status: "loading", data: null, error: "" },
  });

  useEffect(() => {
    if (fullKey === null) return;
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => setResult({ key: fullKey, state: { status: "ready", data, error: "" } }),
      (err) => {
        if (controller.signal.aborted) return;
        setResult({ key: fullKey, state: { status: "error", data: null, error: err?.message ?? "Something went wrong" } });
      }
    );
    return () => controller.abort();
    // `load` is a new function every render; `fullKey` already says when to reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullKey]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  // Until the result for the current key arrives, we're loading.
  const state: LoadState<T> =
    result.key === fullKey ? result.state : { status: "loading", data: null, error: "" };
  return { ...state, retry };
}

/**
 * Debouncing (part of the untaught feature): returns `value`, but only after it has
 * stopped changing for `delay` ms. Typing "useState" quickly sends one search, not eight.
 */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
