"use client";

import { forwardRef, useMemo, useState } from "react";
import { Flame, LayoutGrid, Plus, Search, SearchX, Settings2, Star, X } from "lucide-react";
import { Kbd } from "@/components/common/kbd";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useMenuStore } from "@/store/menu-store";
import { formatINR } from "@/lib/format";
import { needsOptions, sameConfiguration, buildLine } from "@/lib/cart";
import { cn } from "@/lib/utils";
import { useActiveOrder, usePosStore } from "@/store/pos-store";
import type { MenuItem } from "@/types/pos";
import { usePosActions } from "../use-pos-actions";
import { DietMark } from "./diet-mark";
import { ItemTile } from "./item-tile";
import { QtyStepper } from "./qty-stepper";

const POPULAR = "popular";
const ALL = "all";

function MenuItemCard({ item, qtyInCart }: { item: MenuItem; qtyInCart: number }) {
  const { addItem } = usePosActions();
  const order = useActiveOrder();
  const setQty = usePosStore((s) => s.setQty);
  const configurable = needsOptions(item);

  // For simple items the card shows a stepper bound to the unsent line.
  const simpleLine =
    !configurable && order
      ? order.lines.find((l) => sameConfiguration(l, buildLine(item)) && l.qty > l.sentQty)
      : undefined;

  return (
    <div
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition-all",
        item.available ? "hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-md" : "opacity-60",
      )}
    >
      <button
        type="button"
        onClick={() => addItem(item)}
        disabled={!item.available}
        className="flex flex-1 flex-col text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset disabled:cursor-not-allowed"
        aria-label={`Add ${item.name}, ${formatINR(item.price)}${item.available ? "" : ", sold out"}`}
      >
        <div className="relative h-[84px] overflow-hidden">
          <ItemTile item={item} className="transition-transform duration-300 group-hover:scale-105" />
          {item.popular && item.available && (
            <span className="absolute top-2 left-2 flex items-center gap-1 rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 shadow-xs dark:bg-black/60 dark:text-amber-300">
              <Star className="size-3 fill-current" />
              Bestseller
            </span>
          )}
          {!item.available && (
            <span className="absolute inset-0 grid place-items-center bg-background/60 text-xs font-semibold tracking-wide uppercase">
              Sold out
            </span>
          )}
          {qtyInCart > 0 && (
            <span className="tabular absolute top-2 right-2 grid h-6 min-w-6 place-items-center rounded-full bg-navy px-1.5 text-xs font-bold text-white shadow dark:bg-brand dark:text-brand-foreground">
              {qtyInCart}
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1 p-2.5 pb-1">
          <div className="flex items-start gap-1.5">
            <DietMark diet={item.diet} className="mt-0.5" />
            <span className="line-clamp-2 text-[13px] leading-snug font-semibold">{item.name}</span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            {item.spicy && (
              <span className="flex items-center gap-0.5 text-urgent">
                <Flame className="size-3" />
                Spicy
              </span>
            )}
            {configurable && (
              <span className="flex items-center gap-0.5">
                <Settings2 className="size-3" />
                Options
              </span>
            )}
          </div>
        </div>
      </button>

      <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5">
        <span className="tabular text-sm font-bold">
          {item.variants && item.variants.length > 1 && <span className="mr-0.5 text-[10px] font-normal text-muted-foreground">from</span>}
          {formatINR(Math.min(...(item.variants?.map((v) => v.price) ?? [item.price])))}
        </span>
        {simpleLine ? (
          <QtyStepper
            size="sm"
            value={simpleLine.qty - simpleLine.sentQty}
            trashAtOne
            label={`${item.name} quantity`}
            onDecrement={() => setQty(simpleLine.lineId, simpleLine.qty - 1)}
            onIncrement={() => setQty(simpleLine.lineId, simpleLine.qty + 1)}
          />
        ) : (
          <Button
            size="icon-sm"
            variant="outline"
            disabled={!item.available}
            onClick={() => addItem(item)}
            aria-label={`Add ${item.name}`}
            className="rounded-lg border-brand/40 text-brand-strong hover:bg-brand-soft dark:text-brand"
          >
            <Plus />
          </Button>
        )}
      </div>
    </div>
  );
}

interface MenuPanelProps {
  header?: React.ReactNode;
}

export const MenuPanel = forwardRef<HTMLInputElement, MenuPanelProps>(function MenuPanel({ header }, searchRef) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>(ALL);
  const [vegOnly, setVegOnly] = useState(false);
  const order = useActiveOrder();
  const { addItem } = usePosActions();
  const menuItems = useMenuStore((s) => s.items);
  const menuCategories = useMenuStore((s) => s.categories);

  const qtyByItem = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of order?.lines ?? []) map.set(l.itemId, (map.get(l.itemId) ?? 0) + l.qty);
    return map;
  }, [order?.lines]);

  const q = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      menuItems.filter((i) => {
        if (vegOnly && i.diet !== "veg") return false;
        if (q) return `${i.name} ${i.description}`.toLowerCase().includes(q);
        if (category === POPULAR) return i.popular;
        if (category !== ALL) return i.categoryId === category;
        return true;
      }),
    [q, category, vegOnly, menuItems],
  );

  const countFor = (id: string) =>
    menuItems.filter(
      (i) =>
        (!vegOnly || i.diet === "veg") &&
        (id === ALL ? true : id === POPULAR ? i.popular : i.categoryId === id),
    ).length;

  const tabs = [
    { id: ALL, name: "All items", icon: LayoutGrid },
    { id: POPULAR, name: "Bestsellers", icon: Star },
    ...menuCategories.map((c) => ({ id: c.id, name: c.name, icon: undefined })),
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-3 border-b bg-card px-3 pt-3 pb-2.5 sm:px-4">
        <div className="flex items-center gap-2">
          {header}
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted-foreground" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && filtered[0]) {
                  e.preventDefault();
                  // Holding Enter must not add the item again and again.
                  if (!e.repeat) addItem(filtered.find((i) => i.available) ?? filtered[0]);
                } else if (e.key === "Escape" && query) {
                  e.stopPropagation();
                  setQuery("");
                }
              }}
              placeholder="Search dishes, drinks…"
              aria-label="Search menu"
              className="h-11 w-full rounded-xl border bg-background pr-10 pl-11 text-[15px] xl:pr-20 outline-none placeholder:text-muted-foreground focus:border-brand focus:ring-3 focus:ring-brand/20"
            />
            <div className="absolute top-1/2 right-2.5 flex -translate-y-1/2 items-center gap-1">
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted"
                >
                  <X className="size-4" />
                </button>
              ) : (
                <Kbd className="hidden xl:inline-flex">F2</Kbd>
              )}
            </div>
          </div>
          <label className="flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl border bg-background px-3 text-xs font-medium">
            <DietMark diet="veg" />
            <span className="hidden xl:inline">Veg only</span>
            <Switch checked={vegOnly} onCheckedChange={setVegOnly} aria-label="Show veg items only" />
          </label>
        </div>

        <div className="scrollbar-thin -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="tablist" aria-label="Menu categories">
          {tabs.map((t) => {
            const active = !q && category === t.id;
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setCategory(t.id);
                  setQuery("");
                }}
                className={cn(
                  "flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium whitespace-nowrap transition-colors",
                  active
                    ? "border-navy bg-navy text-white dark:border-brand dark:bg-brand dark:text-brand-foreground"
                    : "bg-background text-muted-foreground hover:border-input hover:text-foreground",
                )}
              >
                {Icon && <Icon className="size-3.5" />}
                {t.name}
                <span className={cn("tabular text-[11px]", active ? "opacity-70" : "opacity-60")}>{countFor(t.id)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto bg-background p-3 sm:p-4">
        {q && (
          <p className="mb-3 text-xs text-muted-foreground">
            {filtered.length} result{filtered.length === 1 ? "" : "s"} for “{query}” · press <Kbd>Enter</Kbd> to add the first one
          </p>
        )}
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center px-4 py-16 text-center">
            <SearchX className="size-9 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium">No items found</p>
            <p className="mt-1 text-xs text-muted-foreground">Try another name or turn off the veg-only filter.</p>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
            {filtered.map((item) => (
              <MenuItemCard key={item.id} item={item} qtyInCart={qtyByItem.get(item.id) ?? 0} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
});
