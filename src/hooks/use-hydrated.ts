"use client";

import { useSyncExternalStore } from "react";

interface PersistApi {
  hasHydrated: () => boolean;
  onFinishHydration: (fn: () => void) => () => void;
}

/**
 * True once a persisted zustand store has loaded its saved data. Screens use
 * this to show a skeleton instead of build-time sample data, which avoids
 * server/client mismatches for time-based content.
 */
export function useHydrated(persistApi: PersistApi): boolean {
  return useSyncExternalStore(
    (cb) => persistApi.onFinishHydration(cb),
    () => persistApi.hasHydrated(),
    () => false,
  );
}
