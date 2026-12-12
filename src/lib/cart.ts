import type { CartLine, CartLineAddon, MenuItem } from "@/types/pos";

export interface LineSelection {
  variantId?: string;
  /** Selected add-on option ids keyed by add-on group id */
  addons?: Record<string, string[]>;
  qty?: number;
  note?: string;
}

let counter = 0;
export function uid(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Builds a cart line from a menu item and the chosen variant and add-ons. */
export function buildLine(item: MenuItem, sel: LineSelection = {}): CartLine {
  const variant = item.variants?.find((v) => v.id === sel.variantId) ?? item.variants?.[0];
  const addons: CartLineAddon[] = [];
  for (const group of item.addonGroups ?? []) {
    const picked = sel.addons?.[group.id] ?? [];
    for (const opt of group.options) {
      if (picked.includes(opt.id)) {
        addons.push({ groupId: group.id, optionId: opt.id, name: opt.name, price: opt.price });
      }
    }
  }
  const base = variant ? variant.price : item.price;
  return {
    lineId: uid("ln"),
    itemId: item.id,
    name: item.name,
    diet: item.diet,
    variant: variant ? { id: variant.id, name: variant.name } : undefined,
    addons,
    unitPrice: base + addons.reduce((s, a) => s + a.price, 0),
    qty: sel.qty ?? 1,
    sentQty: 0,
    note: sel.note?.trim() ?? "",
    taxClassId: item.taxClassId,
  };
}

/**
 * Two lines can be merged when they are the same item with the same choices and note,
 * at the same price and tax class. After a price or tax change the new unit gets its own line.
 */
export function sameConfiguration(a: CartLine, b: CartLine): boolean {
  if (a.itemId !== b.itemId || a.variant?.id !== b.variant?.id || a.note !== b.note) return false;
  if (a.unitPrice !== b.unitPrice || a.taxClassId !== b.taxClassId) return false;
  const ka = a.addons.map((x) => x.optionId).sort().join();
  const kb = b.addons.map((x) => x.optionId).sort().join();
  return ka === kb;
}

/** True when an item must open the options dialog before it is added. */
export function needsOptions(item: MenuItem): boolean {
  return (item.variants?.length ?? 0) > 1 || (item.addonGroups?.length ?? 0) > 0;
}

/** Selection object that reproduces an existing line, used when editing. */
export function selectionFromLine(line: CartLine): LineSelection {
  const addons: Record<string, string[]> = {};
  for (const a of line.addons) (addons[a.groupId] ??= []).push(a.optionId);
  return { variantId: line.variant?.id, addons, qty: line.qty, note: line.note };
}
