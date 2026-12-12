import { isApiEnabled } from "./api-client";
import type { OrderUpdate } from "./order.service";
import { push } from "./sync";

/**
 * Keeps the orders on this screen and on the server in step (API mode only).
 *
 * - Changes go out through the ordered push() queue, so they reach the server
 *   in the order they were made.
 * - While this screen still has changes of an order on their way, answers and
 *   live updates for that order are held back. Applying them would undo the
 *   newer changes on the screen. When the last change is answered, the newest
 *   version that came in is applied.
 * - Several saves of one order that are still waiting in the queue become one
 *   save, which sends the order as it is at that moment.
 */

type Applier = (update: OrderUpdate) => void;

let applier: Applier | null = null;
const pending = new Map<string, number>();
const heldBack = new Map<string, OrderUpdate>();
const queuedSaves = new Set<string>();

/** Set once by the POS store: puts a server order into the store. */
export function setOrderApplier(fn: Applier) {
  applier = fn;
}

export function isOrderPending(orderId: string): boolean {
  return (pending.get(orderId) ?? 0) > 0;
}

/** Keeps the newest update of an order that came in while changes were on their way. */
export function holdBack(update: OrderUpdate) {
  const kept = heldBack.get(update.order.id);
  if (!kept || (update.order.version ?? 0) >= (kept.order.version ?? 0)) heldBack.set(update.order.id, update);
}

function done(orderIds: string[], updates: OrderUpdate[]) {
  for (const u of updates) holdBack(u);
  for (const orderId of orderIds) {
    const left = (pending.get(orderId) ?? 1) - 1;
    if (left > 0) {
      pending.set(orderId, left);
      continue;
    }
    pending.delete(orderId);
    const newest = heldBack.get(orderId);
    heldBack.delete(orderId);
    if (newest) applier?.(newest);
  }
}

/**
 * Sends a change of one or more orders. The answer (one update, or several)
 * is applied when no newer change of the same order is still on its way.
 */
export function pushOrder(orderIds: string[], send: () => Promise<OrderUpdate | OrderUpdate[] | void>): void {
  if (!isApiEnabled) return;
  for (const orderId of orderIds) pending.set(orderId, (pending.get(orderId) ?? 0) + 1);
  push(async () => {
    try {
      const result = await send();
      done(orderIds, result ? (Array.isArray(result) ? result : [result]) : []);
    } catch (error) {
      done(orderIds, []);
      throw error; // the sync error handler shows it and reloads
    }
  });
}

/** Queues a save of the order, unless a save of it is already waiting in the queue. */
export function queueSave(orderId: string, send: () => Promise<OrderUpdate | void>): void {
  if (!isApiEnabled || queuedSaves.has(orderId)) return;
  queuedSaves.add(orderId);
  pushOrder([orderId], () => {
    // From here a new change needs a new save, which will send the newer state.
    queuedSaves.delete(orderId);
    return send();
  });
}

/** Called after a full reload from the server: nothing held back is newer any more. */
export function clearHeldBack() {
  heldBack.clear();
}
