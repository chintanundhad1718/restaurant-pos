"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bike,
  ChefHat,
  CornerDownLeft,
  Keyboard,
  type LucideIcon,
  MoonStar,
  Search,
  ShoppingBag,
  Utensils,
} from "lucide-react";
import { useTheme } from "next-themes";
import { Kbd } from "@/components/common/kbd";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { allNavItems } from "@/config/navigation";
import { usePermission } from "@/hooks/use-permission";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/store/ui-store";
import type { Permission } from "@/types/backoffice";

interface SearchEntry {
  id: string;
  group: "Quick actions" | "Go to";
  title: string;
  subtitle: string;
  icon: LucideIcon;
  keywords?: string;
  /** Hidden from staff who do not have this permission. */
  permission?: Permission;
  run: () => void;
}

function matches(entry: SearchEntry, q: string) {
  const hay = `${entry.title} ${entry.subtitle} ${entry.keywords ?? ""}`.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word));
}

export function GlobalSearch() {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const open = useUiStore((s) => s.searchOpen);
  const setOpen = useUiStore((s) => s.setSearchOpen);
  const setShortcutsOpen = useUiStore((s) => s.setShortcutsOpen);
  const { can } = usePermission();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const entries = useMemo<SearchEntry[]>(() => {
    const go = (href: string) => () => router.push(href);
    const list: SearchEntry[] = [
      {
        id: "new-dine-in",
        group: "Quick actions",
        title: "New dine-in order",
        subtitle: "Pick a table and start an order",
        icon: Utensils,
        keywords: "table pos bill",
        permission: "pos.billing",
        run: go("/pos?type=dine-in"),
      },
      {
        id: "new-takeaway",
        group: "Quick actions",
        title: "New takeaway order",
        subtitle: "Counter order for pickup",
        icon: ShoppingBag,
        keywords: "parcel pickup pos",
        permission: "pos.billing",
        run: go("/pos?type=takeaway"),
      },
      {
        id: "new-delivery",
        group: "Quick actions",
        title: "New delivery order",
        subtitle: "Phone or online delivery order",
        icon: Bike,
        keywords: "swiggy zomato pos",
        permission: "pos.billing",
        run: go("/pos?type=delivery"),
      },
      {
        id: "kds",
        group: "Quick actions",
        title: "Open kitchen display",
        subtitle: "See live kitchen tickets",
        icon: ChefHat,
        keywords: "kds kot",
        permission: "kitchen.view",
        run: go("/kitchen"),
      },
      {
        id: "theme",
        group: "Quick actions",
        title: resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode",
        subtitle: "Change the app theme",
        icon: MoonStar,
        keywords: "theme dark light",
        run: () => setTheme(resolvedTheme === "dark" ? "light" : "dark"),
      },
      {
        id: "shortcuts",
        group: "Quick actions",
        title: "Keyboard shortcuts",
        subtitle: "See all shortcuts",
        icon: Keyboard,
        keywords: "keys hotkeys help",
        run: () => setShortcutsOpen(true),
      },
      ...allNavItems.map<SearchEntry>((item) => ({
        id: `nav-${item.href}`,
        group: "Go to",
        title: item.title,
        subtitle: item.description,
        icon: item.icon,
        permission: item.permission,
        run: go(item.href),
      })),
    ];
    return list.filter((entry) => can(entry.permission));
  }, [router, resolvedTheme, setTheme, setShortcutsOpen, can]);

  const results = useMemo(
    () => (query.trim() ? entries.filter((e) => matches(e, query)) : entries),
    [entries, query],
  );
  const safeIndex = Math.min(activeIndex, Math.max(results.length - 1, 0));

  function close() {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
  }

  function select(entry: SearchEntry) {
    close();
    entry.run();
  }

  function scrollIntoView(index: number) {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${index}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (results.length === 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const delta = e.key === "ArrowDown" ? 1 : -1;
      const next = (safeIndex + delta + results.length) % results.length;
      setActiveIndex(next);
      scrollIntoView(next);
    } else if (e.key === "Enter") {
      e.preventDefault();
      select(results[safeIndex]);
    }
  }

  let lastGroup: string | null = null;

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <DialogContent
        showCloseButton={false}
        className="top-[12vh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
        onKeyDown={onKeyDown}
      >
        <DialogTitle className="sr-only">Search</DialogTitle>
        <DialogDescription className="sr-only">Search screens and quick actions</DialogDescription>
        <div className="flex items-center gap-3 border-b px-4">
          <Search className="size-5 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search screens and actions…"
            aria-label="Search"
            role="combobox"
            aria-expanded
            aria-controls="global-search-results"
            aria-activedescendant={results[safeIndex] ? `search-${results[safeIndex].id}` : undefined}
            className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
          />
          <Kbd>Esc</Kbd>
        </div>

        <div
          ref={listRef}
          id="global-search-results"
          role="listbox"
          className="scrollbar-thin max-h-[min(420px,60vh)] overflow-y-auto p-2"
        >
          {results.length === 0 && (
            <div className="px-4 py-12 text-center">
              <p className="text-sm font-medium">No results for “{query}”</p>
              <p className="mt-1 text-xs text-muted-foreground">Try a screen name such as “orders” or “menu”.</p>
            </div>
          )}

          {results.map((entry, index) => {
            const showHeader = entry.group !== lastGroup;
            lastGroup = entry.group;
            const Icon = entry.icon;
            const active = index === safeIndex;
            return (
              <div key={entry.id}>
                {showHeader && (
                  <p className="px-2 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    {entry.group}
                  </p>
                )}
                <div
                  id={`search-${entry.id}`}
                  data-index={index}
                  role="option"
                  aria-selected={active}
                  onMouseMove={() => activeIndex !== index && setActiveIndex(index)}
                  onClick={() => select(entry)}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2",
                    active && "bg-muted",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-md border bg-background text-muted-foreground",
                      active && "border-brand/40 text-brand-strong dark:text-brand",
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{entry.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{entry.subtitle}</span>
                  </span>
                  {active && <ArrowRight className="size-4 text-muted-foreground" />}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-4 border-t bg-muted/40 px-4 py-2.5 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> to move
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>
              <CornerDownLeft className="size-3" />
            </Kbd>
            to open
          </span>
          <span className="ml-auto hidden sm:inline">Use the Orders, Menu and Customers screens to search records</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
