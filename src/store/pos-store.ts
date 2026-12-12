"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { toast } from "sonner";
import { getSampleData, SAMPLE_NEXT_KOT } from "@/data/orders";
import { getSampleTables } from "@/data/tables";
import { round2 } from "@/lib/billing";
import { sameConfiguration, uid } from "@/lib/cart";
import { toKotItem } from "@/lib/kitchen";
import { isActiveOrder, liveBill, paidAmount } from "@/lib/order";
import { ApiError, isApiEnabled } from "@/services/api-client";
import { catalogService } from "@/services/catalog.service";
import { type OrderUpdate, type PosSnapshot, orderService } from "@/services/order.service";
import { clearHeldBack, holdBack, isOrderPending, pushOrder, queueSave, setOrderApplier } from "@/services/order-sync";
import { push, settled, syncBranch } from "@/services/sync";
import { getSettings } from "@/store/settings-store";
import type {
  CartLine,
  CustomerInfo,
  DeliveryChannel,
  DiningTable,
  Discount,
  KitchenStation,
  Kot,
  KotStatus,
  Order,
  OrderType,
  Payment,
  Reservation,
} from "@/types/pos";

const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in local time

interface PosState {
  businessDate: string;
  tables: DiningTable[];
  orders: Order[];
  payments: Payment[];
  activeOrderId: string | null;
  orderType: OrderType;
  nextOrderNumber: number;
  nextKotNumber: number;

  setOrderType: (type: OrderType) => void;
  /** Opens the running order on a table, or starts a new one with the given guest count. */
  openTable: (tableId: string, guests?: number) => void;
  newOrder: (type: Exclude<OrderType, "dine_in">) => void;
  selectOrder: (orderId: string) => void;
  /** Leaves the current order. Empty orders that were never sent are discarded. */
  closeActive: () => void;

  addLine: (line: CartLine) => void;
  replaceLine: (lineId: string, line: CartLine) => void;
  /**
   * Sets quantity. 0 removes the line. Going below the sent quantity voids those
   * units and sends a void ticket to the kitchen, which is returned.
   */
  setQty: (lineId: string, qty: number) => Kot | null;
  removeLine: (lineId: string) => void;
  clearUnsent: () => void;

  setDiscount: (discount: Discount | undefined) => void;
  setServiceCharge: (on: boolean) => void;
  setGuests: (guests: number) => void;
  setWaiter: (waiterId: string) => void;
  setCustomer: (customer: Partial<CustomerInfo>) => void;
  setChannel: (channel: DeliveryChannel) => void;
  setSplitPlan: (plan: number[] | undefined) => void;

  sendToKitchen: () => Kot | null;
  holdActive: () => void;
  markBilling: () => void;
  transferTable: (toTableId: string) => void;
  /*
   * Money actions. In API mode they wait for the server and resolve to false
   * (after showing the server message) when it refuses, so the screen never
   * shows a payment, refund or cancel that did not happen.
   */
  /** Cancels the given order, or the active one when no id is passed. */
  cancelOrder: (reason: string, orderId?: string) => Promise<boolean>;
  recordPayment: (payment: Payment) => Promise<boolean>;
  completeOrder: (orderId: string) => Promise<boolean>;
  refundPayment: (paymentId: string, amount: number, reason: string) => Promise<boolean>;

  /* Kitchen display */
  setKotStatus: (kotId: string, status: KotStatus) => void;
  /** Ticks one station's items. The ticket becomes ready only when every item is done. */
  markStationReady: (kotId: string, station: KitchenStation) => void;
  toggleKotItem: (kotId: string, index: number) => void;
  toggleKotPriority: (kotId: string) => void;

  /* Table management */
  transferOrder: (orderId: string, toTableId: string) => void;
  /** Moves all items and KOTs of the source order into the target order. */
  mergeOrders: (targetOrderId: string, sourceOrderId: string) => void;
  setReservation: (tableId: string, reservation: Reservation | undefined) => void;
  moveTable: (tableId: string, x: number, y: number) => void;
  /** Adds a new table or updates name, floor, capacity and shape of an existing one. */
  saveTable: (table: DiningTable) => void;
  /** Removes a table. Callers must check it has no active order. */
  removeTable: (tableId: string) => void;
  resetLayout: () => void;

  /** Starts a new business day when the date has changed. Open orders are kept. */
  rollOverIfNewDay: () => void;

  resetSampleData: () => void;
}

const KOT_FLOW: KotStatus[] = ["new", "accepted", "preparing", "ready", "served"];

/**
 * Kitchen tickets move one step forward (new -> accepted -> preparing -> ready -> served),
 * or one step back from ready (to preparing) and served (recall to ready).
 * A void ticket, or a ticket of a cancelled order, can be closed from any step.
 */
function kotMoveAllowed(kot: Kot, to: KotStatus, order: Order): boolean {
  const from = KOT_FLOW.indexOf(kot.status);
  const target = KOT_FLOW.indexOf(to);
  if (to === "served" && (kot.void || order.status === "cancelled")) return kot.status !== "served";
  if (target === from + 1) return true;
  return target === from - 1 && (kot.status === "ready" || kot.status === "served");
}

/** True when the table exists and has no open order on it. */
function tableIsFree(s: Pick<PosState, "tables" | "orders">, tableId: string): boolean {
  return s.tables.some((t) => t.id === tableId) && !s.orders.some((o) => o.tableId === tableId && isActiveOrder(o));
}

/** Why an order cannot be merged with another one, or null when it can. */
export function mergeBlocker(order: Order, payments: Payment[]): string | null {
  if (paidAmount(payments, order.id) > 0) return "has a payment";
  if (order.discount) return "has a discount";
  if (order.splitPlan) return "has a split bill";
  return null;
}

/** The part of the state saved in the browser. */
type SavedPos = Pick<PosState, "businessDate" | "tables" | "orders" | "payments" | "nextOrderNumber" | "nextKotNumber">;

/** Saves the bill on an order that is being closed. */
function withFinalBill(order: Order): Order {
  return { ...order, finalBill: liveBill(order) };
}

function seed(tables?: DiningTable[]): SavedPos & { activeOrderId: null } {
  const { orders, payments } = getSampleData();
  return {
    businessDate: today(),
    tables: tables ?? getSampleTables(),
    orders: orders.map((o) => (isActiveOrder(o) ? o : withFinalBill(o))),
    payments,
    activeOrderId: null,
    nextOrderNumber: Math.max(...orders.map((o) => o.number)) + 1,
    nextKotNumber: SAMPLE_NEXT_KOT,
  };
}

/**
 * Moves saved data to a new business day. Tables and open orders (with their
 * payments) are kept, so a bill that runs past midnight is not lost. Closed
 * orders of the old day are cleared. With no open orders, fresh sample data
 * is loaded, as before.
 */
function rollOver(saved: Partial<SavedPos>): SavedPos {
  const open = (saved.orders ?? []).filter(isActiveOrder);
  if (open.length === 0 || !saved.payments) return seed(saved.tables);
  const ids = new Set(open.map((o) => o.id));
  return {
    businessDate: today(),
    tables: saved.tables ?? getSampleTables(),
    orders: open,
    payments: saved.payments.filter((p) => ids.has(p.orderId)),
    nextOrderNumber: saved.nextOrderNumber ?? Math.max(...open.map((o) => o.number)) + 1,
    nextKotNumber: saved.nextKotNumber ?? SAMPLE_NEXT_KOT,
  };
}

const KOT_TIME_FIELD: Partial<Record<KotStatus, keyof Kot>> = {
  accepted: "acceptedAt",
  preparing: "startedAt",
  ready: "readyAt",
  served: "servedAt",
};

/* --------------------------- API mode: order sync --------------------------- */

/** Void tickets made on this screen that the next save must name, so the server uses the same id. */
const pendingVoids = new Map<string, string>();

/** Set by the catalog loader: reloads orders from the server (used at a new business day). */
let posReloader: (() => void) | null = null;
let reloadedForDay = "";

export function setPosReloader(fn: (() => void) | null) {
  posReloader = fn;
}

/** Sends the current state of an order. Empty orders are only saved once the server knows them. */
function saveOrder(orderId: string | null) {
  if (!isApiEnabled || !orderId) return;
  queueSave(orderId, async () => {
    const order = usePosStore.getState().orders.find((o) => o.id === orderId);
    if (!order || !isActiveOrder(order)) return;
    if (!order.version && order.lines.length === 0 && order.kots.length === 0) return;
    const voidKotId = pendingVoids.get(orderId);
    pendingVoids.delete(orderId);
    return orderService.save(order, syncBranch(), voidKotId);
  });
}

/** Removes on the server the empty orders that were dropped from the screen. */
function removeDiscarded(before: Order[], after: Order[]) {
  if (!isApiEnabled) return;
  const left = new Set(after.map((o) => o.id));
  for (const o of before) {
    if (!left.has(o.id) && (o.version || isOrderPending(o.id))) pushOrder([o.id], () => orderService.remove(o.id));
  }
}

/** Runs a money action on the server first. Shows the server message and resolves to false when refused. */
async function serverFirst(send: () => Promise<OrderUpdate>): Promise<boolean> {
  try {
    await settled(); // changes made before must land first
    applyOrderUpdate(await send());
    return true;
  } catch (err) {
    toast.error(err instanceof ApiError ? err.message : "Cannot reach the server. Check the connection and try again.");
    return false;
  }
}

/** Sends a kitchen display change of one ticket. */
function pushKot(kotId: string, change: Parameters<typeof orderService.kot>[1]) {
  const order = usePosStore.getState().orders.find((o) => o.kots.some((k) => k.id === kotId));
  if (order) pushOrder([order.id], () => orderService.kot(kotId, change));
}

function emptyOrder(id: string, number: number, type: OrderType, extra: Partial<Order> = {}): Order {
  const now = new Date().toISOString();
  return {
    id,
    number,
    type,
    status: "open",
    guests: type === "dine_in" ? 2 : 1,
    waiterId: "stf_201",
    customer: { name: "", phone: "", address: "" },
    channel: "direct",
    lines: [],
    serviceCharge: type === "dine_in" && getSettings().billing.serviceChargeDefault,
    held: false,
    kots: [],
    createdAt: now,
    updatedAt: now,
    ...extra,
  };
}

export const usePosStore = create<PosState>()(
  persist(
    (set, get) => {
      /** Applies a change to the active order and bumps updatedAt. In API mode the order is then saved. */
      const patchActive = (fn: (o: Order) => Partial<Order>) => {
        set((s) => ({
          orders: s.orders.map((o) =>
            o.id === s.activeOrderId ? { ...o, ...fn(o), updatedAt: new Date().toISOString() } : o,
          ),
        }));
        saveOrder(get().activeOrderId);
      };

      /**
       * Applies a change that can affect the bill total of the active order.
       * - The bill can never go below the money already taken. The change is
       *   refused and the cashier is told to refund first.
       * - A split plan is made for one total, so it is removed when the total changes.
       */
      const patchBill = (fn: (o: Order) => Partial<Order>) => {
        const before = get().orders;
        applyBill(fn);
        if (get().orders !== before) saveOrder(get().activeOrderId);
      };

      const applyBill = (fn: (o: Order) => Partial<Order>) =>
        set((s) => {
          const current = s.orders.find((o) => o.id === s.activeOrderId);
          if (!current) return {};
          const next: Order = { ...current, ...fn(current), updatedAt: new Date().toISOString() };
          const oldTotal = liveBill(current).total;
          const newTotal = liveBill(next).total;
          const paid = paidAmount(s.payments, current.id);
          if (paid > 0 && newTotal < oldTotal && newTotal < round2(paid - 0.001)) {
            toast.error("The bill cannot go below the amount paid", {
              description: "Refund the payment first, then change the bill.",
            });
            return {};
          }
          if (current.splitPlan && newTotal !== oldTotal) {
            next.splitPlan = undefined;
            toast.info("Split removed", { description: "The bill changed. Split it again before taking payment." });
          }
          return { orders: s.orders.map((o) => (o.id === current.id ? next : o)) };
        });

      /** Merge on this screen; see mergeOrders. */
      const applyMerge = (targetOrderId: string, sourceOrderId: string) =>
        set((s) => {
          const target = s.orders.find((o) => o.id === targetOrderId);
          const source = s.orders.find((o) => o.id === sourceOrderId);
          if (!target || !source || target.id === source.id) return {};
          // A discount, split or payment belongs to one bill. Callers must ask to remove them first.
          if (mergeBlocker(target, s.payments) || mergeBlocker(source, s.payments)) return {};
          const lines = target.lines.map((l) => ({ ...l })); // copies, so state is not mutated
          for (const l of source.lines) {
            const match = lines.find((x) => sameConfiguration(x, l));
            if (match) Object.assign(match, { qty: match.qty + l.qty, sentQty: match.sentQty + l.sentQty });
            else lines.push({ ...l });
          }
          const now = new Date().toISOString();
          return {
            orders: s.orders.map((o) => {
              if (o.id === target.id)
                return {
                  ...o,
                  lines,
                  guests: o.guests + source.guests,
                  kots: [...o.kots, ...source.kots.map((k) => ({ ...k, orderId: target.id }))],
                  status: "open" as const,
                  updatedAt: now,
                };
              if (o.id === source.id)
                return {
                  ...o,
                  finalBill: liveBill({ ...o, lines: [] }),
                  status: "cancelled" as const,
                  lines: [],
                  kots: [],
                  cancelReason: `Merged into order #${target.number}`,
                  updatedAt: now,
                };
              return o;
            }),
            activeOrderId: s.activeOrderId === source.id ? target.id : s.activeOrderId,
          };
        });

      const discardIfEmpty = (s: PosState, orderId: string | null): Order[] =>
        s.orders.filter((o) => !(o.id === orderId && o.lines.length === 0 && o.kots.length === 0 && o.status === "open"));

      return {
        ...seed(),
        orderType: "dine_in",

        setOrderType: (type) => set({ orderType: type }),

        openTable: (tableId, guests) => {
          const before = get().orders;
          const wasHeld = before.find((o) => o.tableId === tableId && isActiveOrder(o))?.held;
          set((s) => {
            const existing = s.orders.find((o) => o.tableId === tableId && isActiveOrder(o));
            const orders = discardIfEmpty(s, s.activeOrderId);
            if (existing) {
              return {
                orders: orders.map((o) => (o.id === existing.id ? { ...o, held: false } : o)),
                activeOrderId: existing.id,
                orderType: "dine_in",
              };
            }
            const order = emptyOrder(uid("ord"), s.nextOrderNumber, "dine_in", { tableId, guests: guests ?? 2 });
            return {
              orders: [...orders, order],
              activeOrderId: order.id,
              nextOrderNumber: s.nextOrderNumber + 1,
              orderType: "dine_in",
            };
          });
          removeDiscarded(before, get().orders);
          if (wasHeld) saveOrder(get().activeOrderId);
        },

        newOrder: (type) => {
          const before = get().orders;
          set((s) => {
            const order = emptyOrder(uid("ord"), s.nextOrderNumber, type);
            return {
              orders: [...discardIfEmpty(s, s.activeOrderId), order],
              activeOrderId: order.id,
              nextOrderNumber: s.nextOrderNumber + 1,
              orderType: type,
            };
          });
          removeDiscarded(before, get().orders);
        },

        selectOrder: (orderId) => {
          const before = get().orders;
          const wasHeld = before.find((o) => o.id === orderId)?.held;
          set((s) => {
            const target = s.orders.find((o) => o.id === orderId);
            if (!target) return {};
            return {
              orders: discardIfEmpty(s, s.activeOrderId === orderId ? null : s.activeOrderId).map((o) =>
                o.id === orderId ? { ...o, held: false } : o,
              ),
              activeOrderId: orderId,
              orderType: target.type,
            };
          });
          removeDiscarded(before, get().orders);
          if (wasHeld) saveOrder(orderId);
        },

        closeActive: () => {
          const before = get().orders;
          set((s) => ({ orders: discardIfEmpty(s, s.activeOrderId), activeOrderId: null }));
          removeDiscarded(before, get().orders);
        },

        addLine: (line) =>
          patchBill((o) => {
            const match = o.lines.find((l) => sameConfiguration(l, line));
            if (match) {
              return { lines: o.lines.map((l) => (l === match ? { ...l, qty: l.qty + line.qty } : l)), status: "open" };
            }
            return { lines: [...o.lines, line], status: "open" };
          }),

        replaceLine: (lineId, line) =>
          patchBill((o) => ({ lines: o.lines.map((l) => (l.lineId === lineId ? { ...line, lineId } : l)) })),

        setQty: (lineId, qty) => {
          const before = get();
          const line = before.orders.find((o) => o.id === before.activeOrderId)?.lines.find((l) => l.lineId === lineId);
          if (!line) return null;
          patchBill((o) => ({
            lines: o.lines
              .map((l) => (l.lineId === lineId ? { ...l, qty, sentQty: Math.min(l.sentQty, qty) } : l))
              .filter((l) => l.qty > 0),
          }));
          const voidQty = line.sentQty - Math.max(qty, 0);
          // Nothing to tell the kitchen, or the change was refused (bill lock).
          if (voidQty <= 0 || get().orders === before.orders) return null;
          const kot: Kot = {
            id: uid("kot"),
            number: get().nextKotNumber,
            orderId: before.activeOrderId!,
            createdAt: new Date().toISOString(),
            items: [toKotItem(line, voidQty)],
            status: "new",
            priority: true,
            void: true,
          };
          set((s) => ({ nextKotNumber: s.nextKotNumber + 1 }));
          // The server makes the void ticket itself when it sees the lower quantity; it keeps this id.
          if (!pendingVoids.has(kot.orderId)) pendingVoids.set(kot.orderId, kot.id);
          patchActive((o) => ({ kots: [...o.kots, kot] }));
          return kot;
        },

        removeLine: (lineId) => patchBill((o) => ({ lines: o.lines.filter((l) => l.lineId !== lineId) })),

        clearUnsent: () =>
          patchBill((o) => ({
            lines: o.lines.map((l) => ({ ...l, qty: l.sentQty })).filter((l) => l.qty > 0),
          })),

        setDiscount: (discount) => patchBill(() => ({ discount })),
        setServiceCharge: (on) => patchBill(() => ({ serviceCharge: on })),
        setGuests: (guests) => patchActive(() => ({ guests })),
        setWaiter: (waiterId) => patchActive(() => ({ waiterId })),
        setCustomer: (customer) => patchActive((o) => ({ customer: { ...o.customer, ...customer } })),
        setChannel: (channel) => patchBill(() => ({ channel })),
        setSplitPlan: (splitPlan) => patchActive(() => ({ splitPlan })),

        sendToKitchen: () => {
          const s = get();
          const order = s.orders.find((o) => o.id === s.activeOrderId);
          if (!order) return null;
          const items = order.lines.filter((l) => l.qty > l.sentQty).map((l) => toKotItem(l, l.qty - l.sentQty));
          if (items.length === 0) return null;
          const kot: Kot = {
            id: uid("kot"),
            number: s.nextKotNumber,
            orderId: order.id,
            createdAt: new Date().toISOString(),
            items,
            status: "new",
            priority: false,
          };
          set({ nextKotNumber: s.nextKotNumber + 1 });
          patchActive((o) => ({
            kots: [...o.kots, kot],
            lines: o.lines.map((l) => ({ ...l, sentQty: l.qty })),
            held: false,
          }));
          // After the save above, the server makes the ticket from the unsent quantities, with this id.
          pushOrder([order.id], () => orderService.sendKot(order.id, kot.id));
          return kot;
        },

        holdActive: () => {
          const id = get().activeOrderId;
          set((s) => ({
            orders: s.orders.map((o) => (o.id === s.activeOrderId ? { ...o, held: true } : o)),
            activeOrderId: null,
          }));
          saveOrder(id);
        },

        markBilling: () => patchActive(() => ({ status: "billing" })),

        transferTable: (toTableId) => {
          if (!tableIsFree(get(), toTableId)) return;
          patchActive(() => ({ tableId: toTableId }));
        },

        transferOrder: (orderId, toTableId) => {
          if (!tableIsFree(get(), toTableId)) return;
          set((s) => ({
            orders: s.orders.map((o) =>
              o.id === orderId ? { ...o, tableId: toTableId, updatedAt: new Date().toISOString() } : o,
            ),
          }));
          saveOrder(orderId);
        },

        mergeOrders: (targetOrderId, sourceOrderId) => {
          const before = get().orders;
          applyMerge(targetOrderId, sourceOrderId);
          if (get().orders === before) return;
          pushOrder([targetOrderId, sourceOrderId], async () => {
            const res = await orderService.merge(targetOrderId, sourceOrderId);
            return [res.source, res.target];
          });
        },

        // Table changes go to the API too (API mode only), for the branch that is loaded.
        setReservation: (tableId, reservation) => {
          set((s) => ({ tables: s.tables.map((t) => (t.id === tableId ? { ...t, reservation } : t)) }));
          const branch = syncBranch();
          push(() =>
            reservation ? catalogService.reserveTable(branch, tableId, reservation) : catalogService.clearReservation(branch, tableId),
          );
        },

        moveTable: (tableId, x, y) => {
          set((s) => ({
            tables: s.tables.map((t) => (t.id === tableId ? { ...t, layout: { ...t.layout, x, y } } : t)),
          }));
          const branch = syncBranch();
          push(() => catalogService.moveTable(branch, tableId, x, y));
        },

        saveTable: (table) => {
          set((s) => ({
            tables: s.tables.some((t) => t.id === table.id)
              ? s.tables.map((t) => (t.id === table.id ? table : t))
              : [...s.tables, table],
          }));
          const branch = syncBranch();
          push(() => catalogService.saveTable(branch, table));
        },

        removeTable: (tableId) => {
          set((s) => ({ tables: s.tables.filter((t) => t.id !== tableId) }));
          const branch = syncBranch();
          push(() => catalogService.removeTable(branch, tableId));
        },

        resetLayout: () => {
          const before = get().tables;
          const defaults = new Map(getSampleTables().map((t) => [t.id, t.layout]));
          const tables = before.map((t) => ({ ...t, layout: defaults.get(t.id) ?? t.layout }));
          set({ tables });
          const branch = syncBranch();
          tables.forEach((t, i) => {
            const old = before[i].layout;
            if (old.x !== t.layout.x || old.y !== t.layout.y) push(() => catalogService.moveTable(branch, t.id, t.layout.x, t.layout.y));
          });
        },

        setKotStatus: (kotId, status) => {
          const before = get().orders;
          set((s) => ({
            orders: s.orders.map((o) => {
              if (!o.kots.some((k) => k.id === kotId)) return o;
              return {
                ...o,
                kots: o.kots.map((k) => {
                  if (k.id !== kotId || !kotMoveAllowed(k, status, o)) return k;
                  const field = KOT_TIME_FIELD[status];
                  const next: Kot = { ...k, status };
                  if (field) (next as unknown as Record<string, string>)[field] = new Date().toISOString();
                  if (status === "ready" && k.status === "preparing") next.items = k.items.map((i) => ({ ...i, done: true }));
                  // Moving back: ready -> preparing clears the ready time and the ticks, so the
                  // kitchen checks each item again. served -> ready (recall) clears the served time.
                  if (status === "preparing" && k.status === "ready") {
                    next.readyAt = undefined;
                    next.items = k.items.map((i) => ({ ...i, done: false }));
                  }
                  if (status === "ready" && k.status === "served") {
                    next.servedAt = undefined;
                    next.readyAt = k.readyAt; // keep the first ready time for prep-time stats
                  }
                  return next;
                }),
              };
            }),
          }));
          if (get().orders !== before) pushKot(kotId, { action: "status", status });
        },

        markStationReady: (kotId, station) => {
          set((s) => ({
            orders: s.orders.map((o) => {
              if (!o.kots.some((k) => k.id === kotId)) return o;
              return {
                ...o,
                kots: o.kots.map((k) => {
                  if (k.id !== kotId) return k;
                  const items = k.items.map((i) => (i.station === station ? { ...i, done: true } : i));
                  const allDone = items.every((i) => i.done);
                  return allDone ? { ...k, items, status: "ready", readyAt: new Date().toISOString() } : { ...k, items };
                }),
              };
            }),
          }));
          pushKot(kotId, { action: "station", station });
        },

        toggleKotItem: (kotId, index) => {
          set((s) => ({
            orders: s.orders.map((o) =>
              o.kots.some((k) => k.id === kotId)
                ? {
                    ...o,
                    kots: o.kots.map((k) =>
                      k.id === kotId ? { ...k, items: k.items.map((i, idx) => (idx === index ? { ...i, done: !i.done } : i)) } : k,
                    ),
                  }
                : o,
            ),
          }));
          // The new value is sent, not "toggle", so a request sent twice is harmless.
          const kot = get().orders.flatMap((o) => o.kots).find((k) => k.id === kotId);
          if (kot?.items[index]) pushKot(kotId, { action: "item", index, done: kot.items[index].done });
        },

        toggleKotPriority: (kotId) => {
          set((s) => ({
            orders: s.orders.map((o) =>
              o.kots.some((k) => k.id === kotId)
                ? { ...o, kots: o.kots.map((k) => (k.id === kotId ? { ...k, priority: !k.priority } : k)) }
                : o,
            ),
          }));
          const kot = get().orders.flatMap((o) => o.kots).find((k) => k.id === kotId);
          if (kot) pushKot(kotId, { action: "priority", priority: kot.priority });
        },

        cancelOrder: async (reason, orderId) => {
          const s = get();
          const id = orderId ?? s.activeOrderId;
          // A reason is required, and money taken must be refunded first.
          if (!id || !reason.trim() || paidAmount(s.payments, id) > 0) return false;
          if (isApiEnabled) {
            const ok = await serverFirst(() => orderService.cancel(id, reason.trim()));
            if (ok && get().activeOrderId === id) set({ activeOrderId: null });
            return ok;
          }
          set((st) => ({
            orders: st.orders.map((o) =>
              o.id === id && isActiveOrder(o)
                ? { ...withFinalBill(o), status: "cancelled", cancelReason: reason.trim(), updatedAt: new Date().toISOString() }
                : o,
            ),
            activeOrderId: st.activeOrderId === id ? null : st.activeOrderId,
          }));
          return true;
        },

        recordPayment: async (payment) => {
          if (isApiEnabled) return serverFirst(() => orderService.pay(payment));
          set((s) => {
            // Same id means the same attempt: never record it twice.
            const exists = s.payments.some((p) => p.id === payment.id);
            return {
              payments: exists
                ? s.payments.map((p) => (p.id === payment.id ? payment : p))
                : [payment, ...s.payments],
            };
          });
          return true;
        },

        completeOrder: async (orderId) => {
          const s = get();
          const order = s.orders.find((o) => o.id === orderId);
          // Only a fully paid order can be completed.
          if (!order || !isActiveOrder(order) || paidAmount(s.payments, orderId) < liveBill(order).total - 0.001) return false;
          if (isApiEnabled) {
            const ok = await serverFirst(() => orderService.complete(orderId));
            if (ok && get().activeOrderId === orderId) set({ activeOrderId: null });
            return ok;
          }
          set((st) => ({
            orders: st.orders.map((o) =>
              o.id === orderId ? { ...withFinalBill(o), status: "paid", held: false, updatedAt: new Date().toISOString() } : o,
            ),
            activeOrderId: st.activeOrderId === orderId ? null : st.activeOrderId,
          }));
          return true;
        },

        refundPayment: async (paymentId, amount, reason) => {
          if (isApiEnabled) return serverFirst(() => orderService.refund(paymentId, amount, reason));
          set((s) => ({
            payments: s.payments.map((p) => {
              if (p.id !== paymentId) return p;
              const refundedAmount = Math.min(p.amount, p.refundedAmount + amount);
              return {
                ...p,
                refundedAmount,
                status: refundedAmount >= p.amount ? "refunded" : "partially_refunded",
                reference: p.reference ? `${p.reference} · Refund: ${reason}` : `Refund: ${reason}`,
              };
            }),
          }));
          return true;
        },

        rollOverIfNewDay: () => {
          // API mode: the server keeps the business day. Load once more when the date changes.
          if (isApiEnabled) {
            if (get().businessDate !== today() && reloadedForDay !== today()) {
              reloadedForDay = today();
              posReloader?.();
            }
            return;
          }
          set((s) => {
            if (s.businessDate === today()) return {};
            const next = rollOver(s);
            const stillOpen = next.orders.some((o) => o.id === s.activeOrderId);
            return { ...next, activeOrderId: stillOpen ? s.activeOrderId : null };
          });
        },

        // Sample mode only. In API mode orders live on the server and Settings hides this reset.
        resetSampleData: () => set({ ...seed() }),
      };
    },
    {
      name: "pos-data",
      // v2 added KOT status and table layout. v3 saves the final bill on closed orders.
      version: 3,
      migrate: (persisted, version) => {
        if (version === 2) {
          // Closed orders from v2 get their bill saved with the current settings.
          const p = persisted as Partial<SavedPos>;
          return { ...p, orders: p.orders?.map((o) => (isActiveOrder(o) || o.finalBill ? o : withFinalBill(o))) } as Partial<PosState>;
        }
        // Anything older is replaced by fresh sample data.
        return {} as Partial<PosState>;
      },
      storage: createJSONStorage(() => localStorage),
      // In API mode orders, payments and tables live on the server, so nothing is saved in the browser.
      partialize: (s) =>
        isApiEnabled
          ? {}
          : {
              businessDate: s.businessDate,
              tables: s.tables,
              orders: s.orders,
              payments: s.payments,
              // activeOrderId and orderType are per screen and are not saved, so two
              // open tabs (for example POS and kitchen) never change each other's selection.
              nextOrderNumber: s.nextOrderNumber,
              nextKotNumber: s.nextKotNumber,
            },
      // Data is tied to one business day. On a new day, open orders carry over.
      merge: (persisted, current) => {
        if (isApiEnabled) return current; // loaded from the server instead
        const p = persisted as Partial<SavedPos> | undefined;
        if (!p?.orders) return { ...current, ...seed() };
        if (p.businessDate !== today()) return { ...current, ...rollOver(p) };
        return { ...current, ...p };
      },
      skipHydration: true,
    },
  ),
);

/** True once saved orders have been loaded from the browser. */
export function usePosHydrated(): boolean {
  return useSyncExternalStore(
    (cb) => usePosStore.persist.onFinishHydration(cb),
    () => usePosStore.persist.hasHydrated(),
    () => false,
  );
}

/** Active order object, or undefined. */
export function useActiveOrder(): Order | undefined {
  return usePosStore((s) => s.orders.find((o) => o.id === s.activeOrderId));
}

/* ------------------------ API mode: data from the server ------------------------ */

const byNewest = (a: Payment, b: Payment) => b.createdAt.localeCompare(a.createdAt);

/**
 * Puts an order and its payments from the server into the store: an answer to
 * this screen's own change, or a live update from another terminal. Skipped
 * while this screen still has newer changes of the order on their way, and
 * when the store already has a newer version.
 */
export function applyOrderUpdate(update: OrderUpdate) {
  const incoming = update.order;
  if (isOrderPending(incoming.id)) {
    holdBack(update);
    return;
  }
  usePosStore.setState((s) => {
    const local = s.orders.find((o) => o.id === incoming.id);
    if (local?.version && (incoming.version ?? 0) < local.version) return {};
    const orders = local ? s.orders.map((o) => (o.id === incoming.id ? incoming : o)) : [...s.orders, incoming];
    const payments = [...update.payments, ...s.payments.filter((p) => p.orderId !== incoming.id)].sort(byNewest);
    // Closed on another screen while open here: leave it.
    const closed = s.activeOrderId === incoming.id && !isActiveOrder(incoming);
    return {
      orders,
      payments,
      activeOrderId: closed ? null : s.activeOrderId,
      nextOrderNumber: Math.max(s.nextOrderNumber, incoming.number + 1),
      nextKotNumber: Math.max(s.nextKotNumber, ...incoming.kots.map((k) => k.number + 1)),
    };
  });
}

/** An empty order was removed on another screen. */
export function applyOrderRemoved(orderId: string) {
  if (isOrderPending(orderId)) return;
  usePosStore.setState((s) => ({
    orders: s.orders.filter((o) => o.id !== orderId),
    activeOrderId: s.activeOrderId === orderId ? null : s.activeOrderId,
  }));
}

/**
 * Replaces orders and payments with a full load from the server. Kept from
 * this screen: orders with changes still on their way, and the empty order
 * just opened here (it is saved once it has items).
 */
export function applyPosSnapshot(snap: PosSnapshot) {
  clearHeldBack();
  usePosStore.setState((s) => {
    const onServer = new Set(snap.orders.map((o) => o.id));
    const orders = snap.orders.map((o) => (isOrderPending(o.id) ? (s.orders.find((x) => x.id === o.id) ?? o) : o));
    for (const o of s.orders) {
      const keep = isOrderPending(o.id) || (o.id === s.activeOrderId && !o.version && o.lines.length === 0);
      if (!onServer.has(o.id) && isActiveOrder(o) && keep) orders.push(o);
    }
    const activeStillOpen = orders.some((o) => o.id === s.activeOrderId && isActiveOrder(o));
    return {
      businessDate: snap.businessDate,
      orders,
      payments: [...snap.payments].sort(byNewest),
      nextOrderNumber: Math.max(snap.nextOrderNumber, ...orders.filter((o) => !o.version).map((o) => o.number + 1)),
      nextKotNumber: snap.nextKotNumber,
      activeOrderId: activeStillOpen ? s.activeOrderId : null,
    };
  });
}

setOrderApplier(applyOrderUpdate);
