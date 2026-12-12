"use client";

import { useEffect, useMemo, useState } from "react";
import { yesterdayByHour } from "@/data/analytics";
import { isApiEnabled } from "@/services/api-client";
import { backofficeService, type YesterdayHours } from "@/services/backoffice.service";
import { useSessionStore } from "@/store/session-store";
import { round2 } from "@/lib/billing";
import { isKotPending } from "@/lib/kitchen";
import { isActiveOrder, orderBill, orderTypeLabel } from "@/lib/order";
import { usePosStore } from "@/store/pos-store";
import type { OrderType, Payment, PaymentMethod } from "@/types/pos";

export interface HourPoint {
  hour: number;
  label: string;
  today: number;
  yesterday: number;
  orders: number;
  /** The current hour is still running; yesterday is cut to the same minutes. */
  partial: boolean;
}

export interface Share {
  key: string;
  label: string;
  value: number;
  count: number;
}

export type ActivityKind = "kot" | "ready" | "paid" | "cancelled" | "refund";

export interface Activity {
  id: string;
  kind: ActivityKind;
  title: string;
  detail: string;
  at: string;
}

const hourLabel = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? "am" : "pm"}`;
const isSettled = (p: Payment) => p.status === "paid" || p.status === "partially_refunded" || p.status === "refunded";

type HourTotals = (hour: number) => { sales: number; orders: number };
const noData: HourTotals = () => ({ sales: 0, orders: 0 });

/**
 * Yesterday's sales and orders per hour. API mode: real figures from GET /api/reports/yesterday,
 * zero until they arrive (or when they cannot be loaded). Sample mode: the sample table.
 */
function useYesterday(): HourTotals {
  const branchId = useSessionStore((s) => s.branchId);
  const [data, setData] = useState<{ branchId: string; hours: YesterdayHours["hours"] } | null>(null);
  useEffect(() => {
    if (!isApiEnabled) return;
    let active = true;
    backofficeService
      .yesterday()
      .then((y) => active && setData({ branchId, hours: y.hours }))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [branchId]);

  return useMemo<HourTotals>(() => {
    if (!isApiEnabled) return yesterdayByHour;
    if (!data || data.branchId !== branchId) return noData;
    return (hour) => data.hours[String(hour)] ?? { sales: 0, orders: 0 };
  }, [data, branchId]);
}

/** All dashboard figures, computed from the orders and payments in the store. */
export function useDashboardData(now: Date | null) {
  const orders = usePosStore((s) => s.orders);
  const payments = usePosStore((s) => s.payments);
  const tables = usePosStore((s) => s.tables);
  const yesterdayAt = useYesterday();

  return useMemo(() => {
    const live = orders.filter((o) => o.status !== "cancelled");
    const paidOrders = orders.filter((o) => o.status === "paid");
    const settled = payments.filter(isSettled);
    const refunds = round2(payments.reduce((s, p) => s + p.refundedAmount, 0));
    const sales = round2(settled.reduce((s, p) => s + p.amount, 0) - refunds);
    const paidTotal = paidOrders.reduce((s, o) => s + orderBill(o).total, 0);
    const aov = paidOrders.length ? Math.round(paidTotal / paidOrders.length) : 0;

    const tableIds = new Set(orders.filter((o) => isActiveOrder(o) && o.tableId).map((o) => o.tableId));
    const pendingKots = live.flatMap((o) => o.kots).filter(isKotPending).length;

    /* Hourly series: from opening (11 am) or the first order, to the current hour. */
    const hourOf = (iso: string) => new Date(iso).getHours();
    const currentHour = now ? now.getHours() : 23;
    const minuteShare = now ? now.getMinutes() / 60 : 1;
    const firstHour = Math.min(11, ...orders.map((o) => hourOf(o.createdAt)));
    const hourly: HourPoint[] = [];
    for (let h = firstHour; h <= Math.max(currentHour, firstHour); h++) {
      const partial = h === currentHour;
      hourly.push({
        hour: h,
        label: hourLabel(h),
        today: round2(settled.filter((p) => hourOf(p.createdAt) === h).reduce((s, p) => s + p.amount, 0)),
        // Compare a running hour with the same minutes of yesterday, not the full hour.
        yesterday: Math.round(yesterdayAt(h).sales * (partial ? minuteShare : 1)),
        orders: live.filter((o) => hourOf(o.createdAt) === h).length,
        partial,
      });
    }

    // Same time yesterday: full past hours plus the part of the current hour.
    const ySoFar = hourly.reduce(
      (acc, p) => {
        const y = yesterdayAt(p.hour);
        const f = p.hour === currentHour ? minuteShare : 1;
        return { sales: acc.sales + y.sales * f, orders: acc.orders + y.orders * f };
      },
      { sales: 0, orders: 0 },
    );
    const yAov = ySoFar.orders ? ySoFar.sales / ySoFar.orders : 0;

    /* Shares */
    const types: OrderType[] = ["dine_in", "takeaway", "delivery"];
    const orderTypes: Share[] = types.map((t) => {
      const list = live.filter((o) => o.type === t);
      return { key: t, label: orderTypeLabel[t], count: list.length, value: round2(list.reduce((s, o) => s + orderBill(o).total, 0)) };
    });

    const methods: { key: PaymentMethod; label: string }[] = [
      { key: "upi", label: "UPI" },
      { key: "card", label: "Card" },
      { key: "cash", label: "Cash" },
    ];
    const paymentMethods: Share[] = methods.map(({ key, label }) => {
      const list = settled.filter((p) => p.method === key);
      return { key, label, count: list.length, value: round2(list.reduce((s, p) => s + p.amount - p.refundedAmount, 0)) };
    });

    /* Top items by quantity */
    const itemMap = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const o of live)
      for (const l of o.lines) {
        const cur = itemMap.get(l.itemId) ?? { name: l.name, qty: 0, revenue: 0 };
        cur.qty += l.qty;
        cur.revenue += l.unitPrice * l.qty;
        itemMap.set(l.itemId, cur);
      }
    const topItems = [...itemMap.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, 6);

    /* Recent transactions and live activity */
    const recent = [...payments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);

    const tableName = new Map(tables.map((t) => [t.id, t.name]));
    const where = (o: (typeof orders)[number]) =>
      o.type === "dine_in" ? `Table ${tableName.get(o.tableId ?? "") ?? "-"}` : orderTypeLabel[o.type];
    const activity: Activity[] = [];
    for (const o of orders) {
      for (const k of o.kots) {
        activity.push({ id: `${k.id}-sent`, kind: "kot", title: `KOT #${k.number} sent`, detail: `${where(o)} · ${k.items.reduce((n, i) => n + i.qty, 0)} items`, at: k.createdAt });
        if (k.readyAt) activity.push({ id: `${k.id}-ready`, kind: "ready", title: `KOT #${k.number} ready`, detail: where(o), at: k.readyAt });
      }
      if (o.status === "cancelled")
        activity.push({ id: `${o.id}-cancel`, kind: "cancelled", title: `Order #${o.number} cancelled`, detail: o.cancelReason ?? "", at: o.updatedAt });
    }
    for (const p of settled)
      activity.push({ id: `${p.id}-paid`, kind: "paid", title: `Order #${p.orderNumber} paid`, detail: `${p.method.toUpperCase()} · ₹${p.amount.toLocaleString("en-IN")}`, at: p.createdAt });
    for (const p of payments.filter((x) => x.refundedAmount > 0))
      activity.push({ id: `${p.id}-refund`, kind: "refund", title: `Refund on #${p.orderNumber}`, detail: `₹${p.refundedAmount.toLocaleString("en-IN")}`, at: p.createdAt });
    activity.sort((a, b) => b.at.localeCompare(a.at));

    return {
      kpi: {
        sales,
        salesYesterday: Math.round(ySoFar.sales),
        orders: live.length,
        ordersYesterday: Math.round(ySoFar.orders),
        activeTables: tableIds.size,
        totalTables: tables.length,
        pendingKots,
        aov,
        aovYesterday: Math.round(yAov),
        completed: paidOrders.length,
        activeOrders: orders.filter(isActiveOrder).length,
      },
      hourly,
      orderTypes,
      paymentMethods,
      topItems,
      recent,
      activity: activity.slice(0, 9),
    };
  }, [orders, payments, tables, now, yesterdayAt]);
}
