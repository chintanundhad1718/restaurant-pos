import { menuItemsById } from "@/data/menu";
import { findMenuItem } from "@/store/menu-store";
import type { CartLine, KitchenStation, Kot, KotItem, KotStatus } from "@/types/pos";

/** Beverages go to the bar printer and screen; everything else to the kitchen. */
export function stationFor(itemId: string): KitchenStation {
  const item = findMenuItem(itemId) ?? menuItemsById[itemId];
  return item?.categoryId === "beverages" ? "bar" : "kitchen";
}

export function toKotItem(line: CartLine, qty: number): KotItem {
  return {
    itemId: line.itemId,
    name: line.name,
    variant: line.variant?.name,
    addons: line.addons.map((a) => a.name),
    qty,
    note: line.note,
    station: stationFor(line.itemId),
    done: false,
  };
}

export const kotStatusLabel: Record<KotStatus, string> = {
  new: "New",
  accepted: "Accepted",
  preparing: "Preparing",
  ready: "Ready",
  served: "Completed",
};

/** True while the kitchen still has work on this ticket. A void ticket is only a notice, not work. */
export function isKotPending(kot: Kot): boolean {
  if (kot.void) return false;
  return kot.status === "new" || kot.status === "accepted" || kot.status === "preparing";
}

/**
 * Status of a ticket as one station sees it. When a ticket has kitchen and bar
 * items, the bar can finish its part while the kitchen is still cooking. For the
 * bar the ticket is then "ready", while the ticket itself stays "preparing".
 */
export function stationStatus(kot: Kot, station: KitchenStation | "all"): KotStatus {
  if (station === "all" || kot.status !== "preparing") return kot.status;
  const mine = kot.items.filter((i) => i.station === station);
  return mine.length > 0 && mine.every((i) => i.done) ? "ready" : kot.status;
}

/** Target times in minutes; tickets older than these are flagged. */
export const KOT_WARN_MIN = 12;
export const KOT_LATE_MIN = 20;
