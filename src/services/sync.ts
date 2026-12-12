import { isApiEnabled } from "./api-client";

/**
 * Sends local changes to the API, one at a time and in the order they were made.
 *
 * The stores change the screen at once (as in sample mode) and then call push().
 * When the server refuses a change, the error handler shows the server message
 * and reloads the catalog, so the screen goes back to what the server has.
 *
 * In sample mode (no API) push() does nothing.
 */

type ErrorHandler = (error: unknown) => void;

let errorHandler: ErrorHandler | null = null;
let queue: Promise<void> = Promise.resolve();
let pending = 0;

/** Set by the app shell: show the error and reload the catalog. */
export function onSyncError(handler: ErrorHandler | null) {
  errorHandler = handler;
}

export function push(send: () => Promise<unknown>): void {
  if (!isApiEnabled) return;
  pending++;
  queue = queue
    .then(send)
    .then(
      () => undefined,
      (error: unknown) => errorHandler?.(error),
    )
    .finally(() => {
      pending--;
    });
}

/** Resolves when every change sent so far has been answered. Used before reloading the catalog. */
export function settled(): Promise<void> {
  return queue;
}

export function hasPendingChanges(): boolean {
  return pending > 0;
}

/** Branch whose floors, tables and printers are loaded. Set by the catalog loader. */
let branchId = "";

export function setSyncBranch(id: string) {
  branchId = id;
}

export function syncBranch(): string {
  return branchId;
}
