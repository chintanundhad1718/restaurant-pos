"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  BellOff,
  Bike,
  Check,
  ChefHat,
  CircleAlert,
  Clock,
  Flag,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  ShoppingBag,
  StickyNote,
  Utensils,
  Wine,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { waitersById } from "@/data/staff";
import { useNow } from "@/hooks/use-now";
import { formatTime } from "@/lib/format";
import { KOT_LATE_MIN, KOT_WARN_MIN, isKotPending, stationStatus } from "@/lib/kitchen";
import { channelLabel } from "@/lib/order";
import { cn } from "@/lib/utils";
import { usePosHydrated, usePosStore } from "@/store/pos-store";
import type { KitchenStation, Kot, KotStatus, Order } from "@/types/pos";

type Column = "new" | "preparing" | "ready" | "completed";
type StationFilter = "all" | KitchenStation;

const columns: { id: Column; title: string; statuses: KotStatus[]; accent: string }[] = [
  { id: "new", title: "New", statuses: ["new", "accepted"], accent: "bg-reserved" },
  { id: "preparing", title: "Preparing", statuses: ["preparing"], accent: "bg-occupied" },
  { id: "ready", title: "Ready", statuses: ["ready"], accent: "bg-available" },
  { id: "completed", title: "Completed", statuses: ["served"], accent: "bg-muted-foreground" },
];

interface Ticket {
  kot: Kot;
  order: Order;
  tableName?: string;
}

function elapsed(fromIso: string, now: Date | null) {
  if (!now) return { label: "--:--", minutes: 0 };
  const sec = Math.max(0, Math.floor((now.getTime() - new Date(fromIso).getTime()) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return { label: `${m}:${s.toString().padStart(2, "0")}`, minutes: m };
}

/** Short two-tone beep for new tickets (no audio file needed). */
function beep() {
  try {
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    [880, 1175].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.16 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.16 + 0.14);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.16);
      osc.stop(ctx.currentTime + i * 0.16 + 0.15);
    });
    window.setTimeout(() => ctx.close(), 600);
  } catch {
    // Audio can be blocked until the user interacts with the page; ignore.
  }
}

function TicketCard({
  ticket,
  station,
  now,
}: {
  ticket: Ticket;
  station: StationFilter;
  now: Date | null;
}) {
  const { kot, order, tableName } = ticket;
  const setKotStatus = usePosStore((s) => s.setKotStatus);
  const markStationReady = usePosStore((s) => s.markStationReady);
  const toggleKotItem = usePosStore((s) => s.toggleKotItem);
  const toggleKotPriority = usePosStore((s) => s.toggleKotPriority);

  // On the Kitchen or Bar view, "ready" means that station's items are done.
  const shown = stationStatus(kot, station);
  const waitingForOther = shown === "ready" && kot.status === "preparing";
  const otherStation = station === "bar" ? "kitchen" : "bar";

  const done = kot.status === "served";
  const timer = elapsed(kot.createdAt, done ? new Date(kot.servedAt ?? kot.createdAt) : now);
  const pending = isKotPending(kot);
  const late = pending && timer.minutes >= KOT_LATE_MIN;
  const warn = pending && !late && timer.minutes >= KOT_WARN_MIN;
  const cancelled = order.status === "cancelled";
  const fresh = now ? now.getTime() - new Date(kot.createdAt).getTime() < 60_000 && kot.status === "new" : false;

  const items = kot.items.map((item, index) => ({ item, index })).filter(({ item }) => station === "all" || item.station === station);
  const doneCount = items.filter(({ item }) => item.done).length;

  const TypeIcon = order.type === "dine_in" ? Utensils : order.type === "takeaway" ? ShoppingBag : Bike;
  const typeLabel =
    order.type === "dine_in" ? `Table ${tableName ?? "-"}` : order.type === "takeaway" ? "Takeaway" : `Delivery · ${channelLabel[order.channel]}`;

  return (
    <article
      aria-label={`KOT ${kot.number}, ${typeLabel}`}
      className={cn(
        "overflow-hidden rounded-xl border-[1.5px] bg-card shadow-xs transition-shadow",
        late && "border-urgent/60",
        warn && "border-occupied/50",
        kot.priority && !done && "border-urgent ring-2 ring-urgent/25",
        fresh && "animate-in fade-in-0 zoom-in-95 ring-2 ring-reserved/40 duration-500",
        done && "opacity-75",
      )}
    >
      <header
        className={cn(
          "flex items-start justify-between gap-2 px-3.5 py-2.5",
          late ? "bg-urgent text-white" : warn ? "bg-occupied-soft" : "bg-muted/60",
        )}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-lg leading-none font-black tracking-tight">KOT #{kot.number}</span>
            {kot.void && (
              <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold uppercase", late ? "bg-white text-urgent" : "bg-urgent text-white")}>
                Void
              </span>
            )}
            {kot.priority && !kot.void && (
              <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold uppercase", late ? "bg-white text-urgent" : "bg-urgent text-white")}>
                Rush
              </span>
            )}
          </div>
          <p className={cn("mt-1 flex items-center gap-1.5 text-sm font-semibold", late ? "text-white" : "text-foreground")}>
            <TypeIcon className="size-3.5" />
            {typeLabel}
          </p>
          <p className={cn("text-[11px]", late ? "text-white/80" : "text-muted-foreground")}>
            #{order.number} · {waitersById[order.waiterId]?.name.split(" ")[0] ?? "Counter"}
            {now && ` · ${formatTime(new Date(kot.createdAt))}`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className={cn("tabular flex items-center gap-1 text-xl leading-none font-bold", late && "animate-pulse")}>
            <Clock className="size-4" />
            {timer.label}
          </span>
          {!done && (
            <button
              type="button"
              onClick={() => toggleKotPriority(kot.id)}
              aria-pressed={kot.priority}
              aria-label={kot.priority ? "Remove rush flag" : "Mark as rush"}
              className={cn(
                "grid size-8 place-items-center rounded-md transition-colors",
                late ? "hover:bg-white/20" : "hover:bg-background",
                kot.priority && !late && "text-urgent",
              )}
            >
              <Flag className={cn("size-4", kot.priority && "fill-current")} />
            </button>
          )}
        </div>
      </header>

      {(cancelled || kot.void) && !done && (
        <div className="flex items-center gap-2 bg-urgent-soft px-3.5 py-2 text-sm font-semibold text-urgent">
          <CircleAlert className="size-4" />
          {kot.void ? "Removed from the order. Stop preparing these items." : "Order cancelled. Stop preparing."}
        </div>
      )}

      <ul className={cn("divide-y", kot.void && "text-urgent")}>
        {items.map(({ item, index }) => {
          const canTick = kot.status === "preparing" && !kot.void;
          return (
            <li key={index}>
              <button
                type="button"
                disabled={!canTick}
                onClick={() => toggleKotItem(kot.id, index)}
                aria-pressed={item.done}
                className={cn("flex w-full items-start gap-3 px-3.5 py-2.5 text-left", canTick && "hover:bg-muted/50")}
              >
                <span
                  className={cn(
                    "tabular grid h-7 min-w-7 place-items-center rounded-md text-base font-bold",
                    item.done ? "bg-available text-white" : "bg-muted",
                  )}
                >
                  {item.done ? <Check className="size-4" strokeWidth={3} /> : item.qty}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-[15px] leading-snug font-semibold", item.done && "text-muted-foreground line-through")}>
                    {item.done && `${item.qty} × `}
                    {item.name}
                    {station === "all" && item.station === "bar" && (
                      <Wine className="ml-1.5 inline size-3.5 text-reserved" aria-label="Bar item" />
                    )}
                  </span>
                  {(item.variant || item.addons.length > 0) && (
                    <span className="block text-xs text-muted-foreground">{[item.variant, ...item.addons].filter(Boolean).join(" · ")}</span>
                  )}
                  {item.note && (
                    <span className="mt-1 flex items-start gap-1 rounded-md bg-occupied-soft px-2 py-1 text-xs font-semibold text-occupied">
                      <StickyNote className="mt-px size-3 shrink-0" />
                      {item.note}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <footer className="border-t p-2.5">
        {kot.void && !done ? (
          <Button variant="outline" className="h-11 w-full border-urgent/50 text-urgent" onClick={() => setKotStatus(kot.id, "served")}>
            <Check />
            Got it, stopped
          </Button>
        ) : cancelled && !done ? (
          <Button variant="outline" className="h-11 w-full" onClick={() => setKotStatus(kot.id, "served")}>
            Dismiss ticket
          </Button>
        ) : waitingForOther ? (
          <p className="flex h-11 items-center justify-center gap-1.5 text-center text-sm text-muted-foreground">
            <Check className="size-4 text-available" />
            Your items are ready. Waiting for {otherStation}.
          </p>
        ) : kot.status === "new" ? (
          <Button className="h-11 w-full bg-reserved text-white hover:bg-reserved/90" onClick={() => setKotStatus(kot.id, "accepted")}>
            <Check />
            Accept
          </Button>
        ) : kot.status === "accepted" ? (
          <Button className="h-11 w-full bg-occupied text-white hover:bg-occupied/90" onClick={() => setKotStatus(kot.id, "preparing")}>
            <Play />
            Start preparing
          </Button>
        ) : kot.status === "preparing" ? (
          <Button
            variant="brand"
            className="h-11 w-full"
            onClick={() => {
              const mixed = kot.items.some((i) => i.station !== station);
              if (station !== "all" && mixed) {
                // Only this station's part is finished. The ticket waits for the other station.
                markStationReady(kot.id, station);
                toast.success(`${station === "bar" ? "Bar" : "Kitchen"} items of KOT #${kot.number} are ready`, {
                  description: `${typeLabel} · order #${order.number}`,
                });
                return;
              }
              setKotStatus(kot.id, "ready");
              toast.success(`KOT #${kot.number} is ready`, { description: `${typeLabel} · order #${order.number}` });
            }}
          >
            <ChefHat />
            Mark ready
            <span className="tabular text-xs opacity-80">
              {doneCount}/{items.length}
            </span>
          </Button>
        ) : kot.status === "ready" ? (
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Button variant="outline" size="icon-lg" className="h-11 w-11" aria-label="Back to preparing" onClick={() => setKotStatus(kot.id, "preparing")}>
              <RotateCcw />
            </Button>
            <Button variant="outline" className="h-11 border-available/50 text-available" onClick={() => setKotStatus(kot.id, "served")}>
              <Check />
              {order.type === "dine_in" ? "Mark served" : "Mark picked up"}
            </Button>
          </div>
        ) : (
          <Button variant="ghost" className="h-10 w-full text-muted-foreground" onClick={() => setKotStatus(kot.id, "ready")}>
            <RotateCcw />
            Recall
          </Button>
        )}
      </footer>
    </article>
  );
}

export function KitchenScreen() {
  const orders = usePosStore((s) => s.orders);
  const tables = usePosStore((s) => s.tables);
  const now = useNow(1000);
  const [station, setStation] = useState<StationFilter>("all");
  const [sound, setSound] = useState(true);
  const [mobileColumn, setMobileColumn] = useState<Column>("new");
  const [fullscreen, setFullscreen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const tickets = useMemo<Ticket[]>(() => {
    const tableName = new Map(tables.map((t) => [t.id, t.name]));
    return orders.flatMap((order) =>
      order.kots.map((kot) => ({ kot, order, tableName: order.tableId ? tableName.get(order.tableId) : undefined })),
    );
  }, [orders, tables]);

  const visible = tickets.filter((t) => station === "all" || t.kot.items.some((i) => i.station === station));

  const byColumn = (col: (typeof columns)[number]) => {
    const list = visible.filter((t) => col.statuses.includes(stationStatus(t.kot, station)));
    if (col.id === "completed") {
      return list.sort((a, b) => (b.kot.servedAt ?? "").localeCompare(a.kot.servedAt ?? "")).slice(0, 12);
    }
    // Rush tickets first, then oldest first.
    return list.sort((a, b) => Number(b.kot.priority) - Number(a.kot.priority) || a.kot.createdAt.localeCompare(b.kot.createdAt));
  };

  // Beep when a new ticket arrives (also from another tab via live sync).
  const hydrated = usePosHydrated();
  const newCount = tickets.filter((t) => t.kot.status === "new").length;
  const prevNew = useRef<number | null>(null);
  useEffect(() => {
    if (!hydrated) return; // the first load of saved data is not a new ticket
    if (prevNew.current !== null && newCount > prevNew.current) {
      if (sound) beep();
      toast.info("New kitchen ticket", { description: `${newCount} waiting to be accepted` });
    }
    prevNew.current = newCount;
  }, [newCount, sound, hydrated]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await rootRef.current?.requestFullscreen();
    } catch {
      toast.error("Full screen is not available in this browser");
    }
  }

  // Average time from ticket to ready, for tickets that are ready or served.
  const readyTimes = tickets
    .filter((t) => t.kot.readyAt)
    .map((t) => (new Date(t.kot.readyAt!).getTime() - new Date(t.kot.createdAt).getTime()) / 60_000);
  const avgPrep = readyTimes.length ? Math.round(readyTimes.reduce((a, b) => a + b, 0) / readyTimes.length) : null;
  const lateCount = now
    ? visible.filter((t) => isKotPending(t.kot) && (now.getTime() - new Date(t.kot.createdAt).getTime()) / 60_000 >= KOT_LATE_MIN).length
    : 0;

  return (
    <div ref={rootRef} className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-card px-4 py-3">
        <div className="mr-auto">
          <h1 className="flex items-center gap-2 text-lg font-semibold">
            <ChefHat className="size-5 text-brand-strong dark:text-brand" />
            Kitchen Display
          </h1>
          <p className="text-xs text-muted-foreground">
            Avg. prep time {avgPrep !== null ? `${avgPrep} min` : "—"} · Target {KOT_WARN_MIN} min
            {lateCount > 0 && <span className="font-semibold text-urgent"> · {lateCount} late</span>}
          </p>
        </div>

        <div className="flex gap-1 rounded-lg bg-muted p-1" role="tablist" aria-label="Station">
          {(
            [
              { id: "all", label: "All stations", icon: ChefHat },
              { id: "kitchen", label: "Kitchen", icon: Utensils },
              { id: "bar", label: "Bar", icon: Wine },
            ] as const
          ).map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={station === s.id}
              onClick={() => setStation(s.id)}
              className={cn(
                "flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-muted-foreground",
                station === s.id && "bg-card text-foreground shadow-sm",
              )}
            >
              <s.icon className="size-4" />
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon-lg"
            onClick={() => setSound((v) => !v)}
            aria-pressed={sound}
            aria-label={sound ? "Turn sound alerts off" : "Turn sound alerts on"}
          >
            {sound ? <Bell /> : <BellOff />}
          </Button>
          <Button variant="outline" size="lg" className="h-9" onClick={toggleFullscreen}>
            {fullscreen ? <Minimize2 /> : <Maximize2 />}
            <span className="hidden sm:inline">{fullscreen ? "Exit full screen" : "Full screen"}</span>
          </Button>
        </div>
      </div>

      {/* Column switcher on small screens */}
      <div className="grid grid-cols-4 gap-1 border-b bg-card p-2 lg:hidden" role="tablist" aria-label="Ticket status">
        {columns.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={mobileColumn === c.id}
            onClick={() => setMobileColumn(c.id)}
            className={cn(
              "flex h-10 items-center justify-center gap-1.5 rounded-md text-xs font-semibold text-muted-foreground",
              mobileColumn === c.id && "bg-muted text-foreground",
            )}
          >
            <span className={cn("size-2 rounded-full", c.accent)} />
            {c.title}
            <span className="tabular">{byColumn(c).length}</span>
          </button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 gap-3 p-3 lg:grid-cols-4">
        {columns.map((c) => {
          const list = byColumn(c);
          return (
            <section
              key={c.id}
              aria-label={`${c.title} tickets`}
              className={cn("flex min-h-0 flex-col rounded-xl bg-muted/50", mobileColumn !== c.id && "hidden lg:flex")}
            >
              <h2 className="flex items-center gap-2 px-3 pt-3 pb-2 text-sm font-semibold">
                <span className={cn("size-2.5 rounded-full", c.accent)} />
                {c.title}
                <span className="tabular rounded-full bg-card px-2 py-0.5 text-xs">{list.length}</span>
                {c.id === "completed" && <span className="ml-auto text-[11px] font-normal text-muted-foreground">Last 12</span>}
              </h2>
              <div className="scrollbar-thin min-h-0 flex-1 space-y-3 overflow-y-auto px-2.5 pb-3">
                {!hydrated ? (
                  // Tickets are sorted by time, so they render only after saved data loads.
                  Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-44 rounded-xl" />)
                ) : list.length === 0 ? (
                  <div className="flex flex-col items-center px-4 py-10 text-center text-sm text-muted-foreground">
                    <ChefHat className="mb-2 size-7 opacity-60" />
                    {c.id === "new" ? "No new tickets. New KOTs from the POS show here." : "Nothing here"}
                  </div>
                ) : (
                  list.map((t) => <TicketCard key={t.kot.id} ticket={t} station={station} now={now} />)
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
