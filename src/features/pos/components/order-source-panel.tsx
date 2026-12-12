"use client";

import { useMemo, useState } from "react";
import { Bike, CalendarClock, Clock, PauseCircle, Plus, ShoppingBag, Users, Utensils } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useFloors } from "@/store/settings-store";
import { useNow } from "@/hooks/use-now";
import { formatDuration, formatINR, formatTime } from "@/lib/format";
import {
  channelLabel,
  isActiveOrder,
  orderBill,
  tableStatus,
  tableStatusMeta,
  unsentCount,
} from "@/lib/order";
import { cn } from "@/lib/utils";
import { usePosStore } from "@/store/pos-store";
import type { DiningTable, Order, OrderType, TableStatus } from "@/types/pos";
import { usePosUi } from "../pos-ui-store";

const typeTabs: { type: OrderType; label: string; icon: typeof Utensils }[] = [
  { type: "dine_in", label: "Dine-in", icon: Utensils },
  { type: "takeaway", label: "Takeaway", icon: ShoppingBag },
  { type: "delivery", label: "Delivery", icon: Bike },
];

function TableCard({
  table,
  order,
  status,
  selected,
  now,
  onSelect,
}: {
  table: DiningTable;
  order?: Order;
  status: TableStatus;
  selected: boolean;
  now: Date | null;
  onSelect: () => void;
}) {
  const meta = tableStatusMeta[status];
  const bill = order ? orderBill(order) : null;
  const pending = order ? unsentCount(order) : 0;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`Table ${table.name}, ${meta.label}, ${table.capacity} seats`}
      className={cn(
        "relative flex min-h-[92px] flex-col rounded-xl border-[1.5px] p-2.5 text-left transition-all outline-none",
        "focus-visible:ring-3 focus-visible:ring-ring/40 active:scale-[0.98]",
        meta.card,
        selected && "ring-2 ring-navy ring-offset-2 ring-offset-card dark:ring-brand",
      )}
    >
      <div className="flex items-start justify-between gap-1">
        <span className="text-lg leading-none font-bold tracking-tight">{table.name}</span>
        <span className={cn("flex items-center gap-1 text-[10px] font-semibold tracking-wide uppercase", meta.text)}>
          <span className={cn("size-1.5 rounded-full", meta.dot)} />
          {meta.label}
        </span>
      </div>

      {order ? (
        <div className="mt-auto space-y-0.5 pt-2 text-xs">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="flex items-center gap-1">
              <Users className="size-3" />
              {order.guests}/{table.capacity}
            </span>
            <span className="tabular flex items-center gap-1">
              <Clock className="size-3" />
              {now ? formatDuration(new Date(order.createdAt), now) : "--"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="tabular font-semibold">{bill && formatINR(bill.total)}</span>
            {pending > 0 && (
              <span className="rounded bg-urgent px-1 text-[10px] font-semibold text-white">{pending} new</span>
            )}
          </div>
        </div>
      ) : status === "reserved" && table.reservation ? (
        <div className="mt-auto pt-2 text-xs">
          <p className="truncate font-medium">{table.reservation.name}</p>
          <p className="flex items-center gap-1 text-muted-foreground">
            <CalendarClock className="size-3" />
            {now ? formatTime(new Date(table.reservation.time)) : "--"} · {table.reservation.guests} pax
          </p>
        </div>
      ) : (
        <p className="mt-auto flex items-center gap-1 pt-2 text-xs text-muted-foreground">
          <Users className="size-3" />
          {table.capacity} seats
        </p>
      )}
    </button>
  );
}

function OrderRow({ order, selected, onSelect }: { order: Order; selected: boolean; onSelect: () => void }) {
  const bill = orderBill(order);
  const now = useNow(30_000);
  const sent = order.kots.length > 0;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "w-full rounded-xl border bg-background p-3 text-left transition-colors outline-none hover:border-brand/40 focus-visible:ring-3 focus-visible:ring-ring/40",
        selected && "border-navy ring-1 ring-navy dark:border-brand dark:ring-brand",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">#{order.number}</span>
        <span className="tabular text-sm font-semibold">{formatINR(bill.total)}</span>
      </div>
      <p className="mt-0.5 truncate text-xs text-muted-foreground">
        {order.customer.name || "Walk-in customer"}
        {order.type === "delivery" && ` · ${channelLabel[order.channel]}`}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {order.held && (
          <Badge variant="secondary" className="gap-1">
            <PauseCircle />
            On hold
          </Badge>
        )}
        {sent ? (
          <Badge className="bg-occupied-soft text-occupied">In kitchen</Badge>
        ) : (
          <Badge variant="outline">Not sent</Badge>
        )}
        <span className="tabular ml-auto text-[11px] text-muted-foreground">
          {bill.itemCount} items · {now ? formatDuration(new Date(order.createdAt), now) : "--"}
        </span>
      </div>
    </button>
  );
}

export function OrderSourcePanel({ onPicked }: { onPicked?: () => void }) {
  const floors = useFloors();
  const orderType = usePosStore((s) => s.orderType);
  const setOrderType = usePosStore((s) => s.setOrderType);
  const tables = usePosStore((s) => s.tables);
  const orders = usePosStore((s) => s.orders);
  const activeOrderId = usePosStore((s) => s.activeOrderId);
  const openTable = usePosStore((s) => s.openTable);
  const selectOrder = usePosStore((s) => s.selectOrder);
  const newOrder = usePosStore((s) => s.newOrder);
  const openDialog = usePosUi((s) => s.open);
  const [floor, setFloor] = useState<string>("all");
  const now = useNow(30_000);

  const activeOrders = useMemo(() => orders.filter(isActiveOrder), [orders]);
  const orderByTable = useMemo(
    () => new Map(activeOrders.filter((o) => o.tableId).map((o) => [o.tableId as string, o])),
    [activeOrders],
  );
  const counts = {
    dine_in: activeOrders.filter((o) => o.type === "dine_in").length,
    takeaway: activeOrders.filter((o) => o.type === "takeaway").length,
    delivery: activeOrders.filter((o) => o.type === "delivery").length,
  };
  const activeTableId = orders.find((o) => o.id === activeOrderId)?.tableId;

  const visibleTables = tables.filter((t) => floor === "all" || t.floorId === floor);
  const statusCount = (s: TableStatus) =>
    visibleTables.filter((t) => tableStatus(t, orderByTable.get(t.id), now) === s).length;

  function pickTable(table: DiningTable) {
    if (orderByTable.has(table.id)) {
      openTable(table.id);
      onPicked?.();
    } else {
      openDialog({ type: "guests", tableId: table.id, mode: "new" });
    }
  }

  const listOrders = activeOrders
    .filter((o) => o.type === orderType)
    .sort((a, b) => Number(a.held) - Number(b.held) || b.number - a.number);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b p-3">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1" role="tablist" aria-label="Order type">
          {typeTabs.map(({ type, label, icon: Icon }) => (
            <button
              key={type}
              type="button"
              role="tab"
              aria-selected={orderType === type}
              onClick={() => setOrderType(type)}
              className={cn(
                "flex h-11 flex-col items-center justify-center rounded-lg text-xs font-medium text-muted-foreground transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring",
                orderType === type && "bg-card text-foreground shadow-sm",
              )}
            >
              <span className="flex items-center gap-1.5">
                <Icon className="size-3.5" />
                {label}
              </span>
              <span className="tabular text-[10px] opacity-70">{counts[type]} active</span>
            </button>
          ))}
        </div>
      </div>

      {orderType === "dine_in" ? (
        <>
          <div className="space-y-2.5 border-b px-3 py-2.5">
            <div className="scrollbar-thin flex gap-1.5 overflow-x-auto">
              {[{ id: "all", name: "All floors" }, ...floors].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFloor(f.id)}
                  aria-pressed={floor === f.id}
                  className={cn(
                    "h-8 shrink-0 rounded-full border px-3 text-xs font-medium whitespace-nowrap transition-colors",
                    floor === f.id
                      ? "border-navy bg-navy text-white dark:border-brand dark:bg-brand dark:text-brand-foreground"
                      : "bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  {f.name}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
              {(["available", "occupied", "reserved", "billing"] as TableStatus[]).map((s) => (
                <span key={s} className="flex items-center gap-1">
                  <span className={cn("size-2 rounded-full", tableStatusMeta[s].dot)} />
                  {tableStatusMeta[s].label} <span className="tabular font-semibold text-foreground">{statusCount(s)}</span>
                </span>
              ))}
            </div>
          </div>
          <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-3">
            {floors
              .filter((f) => floor === "all" || f.id === floor)
              .map((f) => {
                const list = tables.filter((t) => t.floorId === f.id);
                return (
                  <section key={f.id} className="mb-4 last:mb-0">
                    {floor === "all" && (
                      <h3 className="mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        {f.name}
                      </h3>
                    )}
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-2">
                      {list.map((t) => {
                        const o = orderByTable.get(t.id);
                        return (
                          <TableCard
                            key={t.id}
                            table={t}
                            order={o}
                            status={tableStatus(t, o, now)}
                            selected={activeTableId === t.id}
                            now={now}
                            onSelect={() => pickTable(t)}
                          />
                        );
                      })}
                    </div>
                  </section>
                );
              })}
          </div>
        </>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="border-b p-3">
            <Button
              variant="brand"
              size="lg"
              className="h-11 w-full"
              onClick={() => {
                newOrder(orderType);
                onPicked?.();
              }}
            >
              <Plus />
              New {orderType === "takeaway" ? "takeaway" : "delivery"} order
            </Button>
          </div>
          <div className="scrollbar-thin min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
            {listOrders.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-12 text-center text-muted-foreground">
                {orderType === "takeaway" ? <ShoppingBag className="size-8" /> : <Bike className="size-8" />}
                <p className="mt-3 text-sm font-medium text-foreground">No active {orderType} orders</p>
                <p className="mt-1 text-xs">New orders will show here until they are paid.</p>
              </div>
            ) : (
              listOrders.map((o) => (
                <OrderRow
                  key={o.id}
                  order={o}
                  selected={o.id === activeOrderId}
                  onSelect={() => {
                    selectOrder(o.id);
                    onPicked?.();
                  }}
                />
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
