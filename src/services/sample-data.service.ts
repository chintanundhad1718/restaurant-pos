import { apiRequest } from "./api-client";

/** Owner only: puts all server data back to the sample data. Staff logins are kept. */
export const sampleDataService = { reset: () => apiRequest<{ message: string; seconds: number }>("/api/sample-data/reset", { method: "POST" }) };

/**
 * Reloads the page once, after a short pause so the message can be read. Both the
 * owner's own screen and the live event can ask for it; only the first call counts.
 */
let reloading = false;
export function reloadAfterReset(delayMs = 1500) {
  if (reloading) return;
  reloading = true;
  window.setTimeout(() => window.location.reload(), delayMs);
}
