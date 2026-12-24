import { useSyncExternalStore } from 'react';

// ONE shared ticker for every "Posted 42s ago" label in the app (instead of N per-card intervals).
// Ticks every 1s while anything is subscribed; consumers can coarsen via `granularityMs`.
let now = Date.now();
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!timer) {
    timer = setInterval(() => {
      now = Date.now();
      listeners.forEach((l) => l());
    }, 1000);
  }
  return () => {
    listeners.delete(cb);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

/** Current time, re-rendering at most every `granularityMs` (default 1s). */
export function useNow(granularityMs = 1000): number {
  const snap = useSyncExternalStore(
    subscribe,
    () => Math.floor(now / granularityMs) * granularityMs,
    () => Date.now(),
  );
  return snap;
}
