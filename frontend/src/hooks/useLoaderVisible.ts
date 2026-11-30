import { useEffect, useState } from "react";

/**
 * Keeps the initial loader up long enough to read, but never blocks the app if
 * a dependency hangs: the maximum timeout always wins.
 */
export function useLoaderVisible(ready: boolean, minMs = 650, maxMs = 4500): boolean {
  const [minElapsed, setMinElapsed] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setMinElapsed(true), minMs);
    return () => window.clearTimeout(timer);
  }, [minMs]);

  useEffect(() => {
    const timer = window.setTimeout(() => setTimedOut(true), maxMs);
    return () => window.clearTimeout(timer);
  }, [maxMs]);

  return !timedOut && !(ready && minElapsed);
}
