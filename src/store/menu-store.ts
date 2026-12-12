"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { menuCategories, menuItems } from "@/data/menu";
import { catalogService } from "@/services/catalog.service";
import { push } from "@/services/sync";
import type { MenuCategory, MenuItem } from "@/types/pos";

interface MenuState {
  categories: MenuCategory[];
  items: MenuItem[];
  saveItem: (item: MenuItem) => void;
  removeItems: (ids: string[]) => void;
  setAvailability: (ids: string[], available: boolean) => void;
  /** Changes prices (and variant prices) by a percent, rounded to whole rupees. */
  adjustPrices: (ids: string[], percent: number) => void;
  moveItems: (ids: string[], categoryId: string) => void;
  saveCategory: (c: MenuCategory) => void;
  removeCategory: (id: string) => void;
  moveCategory: (id: string, dir: -1 | 1) => void;
  resetMenu: () => void;
}

const roundPrice = (p: number) => Math.max(0, Math.round(p));

export const useMenuStore = create<MenuState>()(
  persist(
    (set, get) => ({
      categories: menuCategories,
      items: menuItems,
      // Each action changes the screen at once, then push() sends it to the API (API mode only).
      saveItem: (item) => {
        set((s) => ({
          items: s.items.some((i) => i.id === item.id) ? s.items.map((i) => (i.id === item.id ? item : i)) : [...s.items, item],
        }));
        push(() => catalogService.saveItem(item));
      },
      removeItems: (ids) => {
        set((s) => ({ items: s.items.filter((i) => !ids.includes(i.id)) }));
        push(() => catalogService.bulkItems({ action: "delete", ids }));
      },
      setAvailability: (ids, available) => {
        set((s) => ({ items: s.items.map((i) => (ids.includes(i.id) ? { ...i, available } : i)) }));
        push(() => catalogService.bulkItems({ action: "availability", ids, available }));
      },
      adjustPrices: (ids, percent) => {
        set((s) => ({
          items: s.items.map((i) => {
            if (!ids.includes(i.id)) return i;
            const f = 1 + percent / 100;
            return {
              ...i,
              price: roundPrice(i.price * f),
              variants: i.variants?.map((v) => ({ ...v, price: roundPrice(v.price * f) })),
            };
          }),
        }));
        push(() => catalogService.bulkItems({ action: "price", ids, percent }));
      },
      moveItems: (ids, categoryId) => {
        set((s) => ({ items: s.items.map((i) => (ids.includes(i.id) ? { ...i, categoryId } : i)) }));
        push(() => catalogService.bulkItems({ action: "move", ids, categoryId }));
      },
      saveCategory: (c) => {
        set((s) => ({
          categories: s.categories.some((x) => x.id === c.id) ? s.categories.map((x) => (x.id === c.id ? c : x)) : [...s.categories, c],
        }));
        push(() => catalogService.saveCategory(c));
      },
      removeCategory: (id) => {
        set((s) => ({ categories: s.categories.filter((c) => c.id !== id) }));
        push(() => catalogService.removeCategory(id));
      },
      moveCategory: (id, dir) => {
        const list = [...get().categories];
        const i = list.findIndex((c) => c.id === id);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= list.length) return;
        [list[i], list[j]] = [list[j], list[i]];
        set({ categories: list });
        const ids = list.map((c) => c.id);
        push(() => catalogService.orderCategories(ids));
      },
      resetMenu: () => set({ categories: menuCategories, items: menuItems }),
    }),
    {
      name: "pos-menu",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ categories: s.categories, items: s.items }),
      skipHydration: true,
    },
  ),
);

/** Lookup that works outside React (KOT station, seeds). */
export function findMenuItem(id: string): MenuItem | undefined {
  return useMenuStore.getState().items.find((i) => i.id === id);
}
