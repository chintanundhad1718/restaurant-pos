"use client";

import { useEffect, useState } from "react";

/**
 * Returns the current time, refreshed every `intervalMs`.
 * Returns null during server render and the first client render, so
 * time-based text never causes a hydration mismatch.
 */
export function useNow(intervalMs = 1000): Date | null {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);

  return now;
}
