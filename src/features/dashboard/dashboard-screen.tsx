"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Bike,
  CheckCircle2,
  ChefHat,
  CircleX,
  CreditCard,
  IndianRupee,
  LayoutGrid,
  type LucideIcon,
  ReceiptText,
  RotateCcw,
  ShoppingBag,
  Smartphone,
  Table2,
  TrendingUp,
  Utensils,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { isApiEnabled } from "@/services/api-client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useNow } from "@/hooks/use-now";
import { formatINR, formatRelativeTime, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { usePosHydrated } from "@/store/pos-store";
import { useSessionStore } from "@/store/session-store";
import type { PaymentMethod, PaymentStatus } from "@/types/pos";
import { OrderVolumeChart, SalesTrendChart, ShareBar } from "./charts";
import { useDashboardData, type ActivityKind } from "./use-dashboard-data";

/* --------------------------------- Pieces --------------------------------- */

function Card({ title, description, action, children, className }: { title: string; description?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("flex flex-col rounded-xl border bg-card shadow-xs", className)}>
      <header className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </header>
      <div className="flex-1 px-5 pb-5">{children}</div>
    </section>
  );
}

function Delta({ current, previous, invert = false }: { current: number; previous: number; invert?: boolean }) {
  if (!previous) return <span className="text-xs text-muted-foreground">No comparison yet</span>;
  const pct = Math.round(((current - previous) / previous) * 100);
  const up = pct >= 0;
  const good = invert ? !up : up;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="flex items-center gap-1 text-xs">
      <span className={cn("flex items-center gap-0.5 font-semibold", good ? "text-available" : "text-urgent")}>
        <Icon className="size-3.5" />
        {Math.abs(pct)}%
      </span>
      <span className="text-muted-foreground">vs same time yesterday</span>
    </span>
  );
}

function Kpi({ label, value, icon: Icon, tint, footer }: { label: string; value: string; icon: LucideIcon; tint: string; footer: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <span className={cn("grid size-8 place-items-center rounded-lg", tint)}>
          <Icon className="size-4" />
        </span>
      </div>
      <p className="tabular mt-2 text-2xl font-bold tracking-tight">{value}</p>
      <div className="mt-1 min-h-4">{footer}</div>
    </div>
  );
}

function TableToggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex gap-0.5 rounded-md bg-muted p-0.5 text-[11px]">
      {(["Chart", "Table"] as const).map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v === "Table")}
          aria-pressed={on === (v === "Table")}
          className={cn("h-6 rounded px-2 font-medium text-muted-foreground", on === (v === "Table") && "bg-card text-foreground shadow-xs")}
        >
          {v}
        </button>
      ))}
    </div>
  );
}

const methodIcon: Record<PaymentMethod, LucideIcon> = { cash: Banknote, upi: Smartphone, card: CreditCard };
const statusBadge: Record<PaymentStatus, string> = {
  paid: "bg-available-soft text-available",
  failed: "bg-urgent-soft text-urgent",
  refunded: "bg-billing-soft text-billing",
  partially_refunded: "bg-billing-soft text-billing",
  pending: "bg-muted text-muted-foreground",
  processing: "bg-reserved-soft text-reserved",
};
const activityMeta: Record<ActivityKind, { icon: LucideIcon; className: string }> = {
  kot: { icon: ChefHat, className: "bg-occupied-soft text-occupied" },
  ready: { icon: CheckCircle2, className: "bg-available-soft text-available" },
  paid: { icon: IndianRupee, className: "bg-reserved-soft text-reserved" },
  cancelled: { icon: CircleX, className: "bg-urgent-soft text-urgent" },
  refund: { icon: RotateCcw, className: "bg-billing-soft text-billing" },
};

function greeting(now: Date) {
  const h = now.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/* --------------------------------- Screen --------------------------------- */

export function DashboardScreen() {
  const now = useNow(60_000);
  const hydrated = usePosHydrated();
  const staff = useSessionStore((s) => s.staff);
  const d = useDashboardData(now);
  const [salesTable, setSalesTable] = useState(false);
  const [volumeTable, setVolumeTable] = useState(false);
  const ready = now && hydrated;

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            {now ? `${greeting(now)}, ${staff.name.split(" ")[0]}` : "Dashboard"}
          </h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
            Today at a glance
            {/* With the API, "yesterday" is real data from the server. */}
            {!isApiEnabled && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge variant="outline" className="cursor-help">Sample data</Badge>
                </TooltipTrigger>
                <TooltipContent className="max-w-64">
                  Today&apos;s figures come from orders in this POS. The &quot;yesterday&quot; comparison is sample data until reports are connected to the API.
                </TooltipContent>
              </Tooltip>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="brand" className="h-10">
            <Link href="/pos?type=dine-in">
              <Utensils />
              New dine-in
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-10">
            <Link href="/pos?type=takeaway">
              <ShoppingBag />
              Takeaway
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-10">
            <Link href="/pos?type=delivery">
              <Bike />
              Delivery
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-10">
            <Link href="/kitchen">
              <ChefHat />
              Kitchen
            </Link>
          </Button>
        </div>
      </div>

      {!ready ? (
        <div className="space-y-5" aria-busy="true" aria-label="Loading dashboard">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-[118px] rounded-xl" />
            ))}
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <Skeleton className="h-80 rounded-xl xl:col-span-2" />
            <Skeleton className="h-80 rounded-xl" />
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
            <Kpi label="Today's sales" value={formatINR(d.kpi.sales)} icon={Wallet} tint="bg-brand-soft text-brand-strong dark:text-brand" footer={<Delta current={d.kpi.sales} previous={d.kpi.salesYesterday} />} />
            <Kpi label="Total orders" value={String(d.kpi.orders)} icon={ReceiptText} tint="bg-reserved-soft text-reserved" footer={<Delta current={d.kpi.orders} previous={d.kpi.ordersYesterday} />} />
            <Kpi
              label="Active tables"
              value={`${d.kpi.activeTables}/${d.kpi.totalTables}`}
              icon={Table2}
              tint="bg-occupied-soft text-occupied"
              footer={<span className="text-xs text-muted-foreground">{Math.round((d.kpi.activeTables / d.kpi.totalTables) * 100)}% of tables in use</span>}
            />
            <Kpi
              label="Pending kitchen orders"
              value={String(d.kpi.pendingKots)}
              icon={ChefHat}
              tint={d.kpi.pendingKots > 5 ? "bg-urgent-soft text-urgent" : "bg-billing-soft text-billing"}
              footer={
                <Link href="/kitchen" className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
                  Open kitchen display <ArrowRight className="size-3" />
                </Link>
              }
            />
            <Kpi label="Avg. order value" value={formatINR(d.kpi.aov)} icon={TrendingUp} tint="bg-available-soft text-available" footer={<Delta current={d.kpi.aov} previous={d.kpi.aovYesterday} />} />
            <Kpi
              label="Completed orders"
              value={String(d.kpi.completed)}
              icon={CheckCircle2}
              tint="bg-muted text-muted-foreground"
              footer={<span className="text-xs text-muted-foreground">{d.kpi.activeOrders} still open</span>}
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card
              className="xl:col-span-2"
              title="Sales performance"
              description="Payments received per hour. The current hour is compared up to the same minute."
              action={
                <div className="flex items-center gap-4">
                  <div className="hidden items-center gap-3 text-xs sm:flex" aria-hidden>
                    <span className="flex items-center gap-1.5">
                      <span className="h-0.5 w-4 rounded-full bg-viz-1" /> Today
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-4 border-t-2 border-dashed border-viz-muted" /> Yesterday
                    </span>
                  </div>
                  <TableToggle on={salesTable} onChange={setSalesTable} />
                </div>
              }
            >
              {salesTable ? (
                <div className="scrollbar-thin max-h-72 overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="py-2 font-medium">Hour</th>
                        <th className="py-2 text-right font-medium">Today</th>
                        <th className="py-2 text-right font-medium">Yesterday</th>
                      </tr>
                    </thead>
                    <tbody className="tabular divide-y">
                      {d.hourly.map((h) => (
                        <tr key={h.hour}>
                          <td className="py-1.5">
                            {h.label}
                            {h.partial && <span className="text-xs text-muted-foreground"> (so far)</span>}
                          </td>
                          <td className="py-1.5 text-right font-medium">{formatINR(h.today)}</td>
                          <td className="py-1.5 text-right text-muted-foreground">{formatINR(h.yesterday)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="h-72" role="img" aria-label="Line chart of sales per hour, today compared with yesterday">
                  <SalesTrendChart data={d.hourly} />
                </div>
              )}
            </Card>

            <Card title="Order types" description="Share of today's order value">
              <ShareBar data={d.orderTypes} valueLabel={(s) => formatINR(s.value)} />
              <div className="mt-5 grid grid-cols-3 gap-2 border-t pt-4 text-center">
                {d.orderTypes.map((t) => (
                  <div key={t.key}>
                    <p className="tabular text-lg font-bold">{t.count}</p>
                    <p className="text-[11px] text-muted-foreground">{t.label} orders</p>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <Card title="Hourly order volume" description="Orders started per hour" action={<TableToggle on={volumeTable} onChange={setVolumeTable} />}>
              {volumeTable ? (
                <div className="scrollbar-thin max-h-60 overflow-y-auto">
                  <table className="w-full text-sm">
                    <tbody className="tabular divide-y">
                      {d.hourly.map((h) => (
                        <tr key={h.hour}>
                          <td className="py-1.5">{h.label}</td>
                          <td className="py-1.5 text-right font-medium">{h.orders} orders</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="h-60" role="img" aria-label="Bar chart of orders per hour">
                  <OrderVolumeChart data={d.hourly} />
                </div>
              )}
            </Card>

            <Card title="Payment methods" description="Net amount collected today">
              <ShareBar data={d.paymentMethods} valueLabel={(s) => formatINR(s.value)} />
            </Card>

            <Card title="Top-selling items" description="By quantity sold today" className="lg:col-span-2 xl:col-span-1">
              {d.topItems.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">No items sold yet</p>
              ) : (
                <ol className="space-y-3">
                  {d.topItems.map((item, i) => (
                    <li key={item.name}>
                      <div className="flex items-center gap-2 text-sm">
                        <span className="tabular w-4 text-xs text-muted-foreground">{i + 1}</span>
                        <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
                        <span className="tabular text-xs text-muted-foreground">{formatINR(item.revenue)}</span>
                        <span className="tabular w-10 text-right font-semibold">{item.qty}</span>
                      </div>
                      <div className="mt-1 ml-6 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-viz-1" style={{ width: `${(item.qty / d.topItems[0].qty) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card
              title="Recent transactions"
              action={
                <Button asChild variant="ghost" size="sm">
                  <Link href="/payments">
                    View all <ArrowRight />
                  </Link>
                </Button>
              }
            >
              <ul className="divide-y">
                {d.recent.map((p) => {
                  const Icon = methodIcon[p.method];
                  return (
                    <li key={p.id} className="flex items-center gap-3 py-2.5">
                      <span className="grid size-9 place-items-center rounded-lg bg-muted text-muted-foreground">
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">Order #{p.orderNumber}</p>
                        <p className="text-xs text-muted-foreground">
                          {p.method.toUpperCase()} · {formatTime(new Date(p.createdAt))}
                        </p>
                      </div>
                      <Badge className={statusBadge[p.status]}>{p.status === "partially_refunded" ? "Part refunded" : p.status[0].toUpperCase() + p.status.slice(1)}</Badge>
                      <span className={cn("tabular w-20 text-right text-sm font-semibold", p.status === "failed" && "text-muted-foreground line-through")}>
                        {formatINR(p.amount)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Card>

            <Card
              title="Live activity"
              description="Kitchen, payments and orders"
              action={
                <Button asChild variant="ghost" size="sm">
                  <Link href="/tables">
                    <LayoutGrid /> Tables
                  </Link>
                </Button>
              }
            >
              <ol className="relative space-y-3 before:absolute before:top-2 before:bottom-2 before:left-[17px] before:w-px before:bg-border">
                {d.activity.map((a) => {
                  const m = activityMeta[a.kind];
                  return (
                    <li key={a.id} className="relative flex items-start gap-3">
                      <span className={cn("relative z-10 grid size-9 shrink-0 place-items-center rounded-full ring-4 ring-card", m.className)}>
                        <m.icon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1 pt-0.5">
                        <p className="text-sm font-medium">{a.title}</p>
                        <p className="truncate text-xs text-muted-foreground">{a.detail}</p>
                      </div>
                      <span className="pt-1 text-[11px] whitespace-nowrap text-muted-foreground">{formatRelativeTime(a.at, now)}</span>
                    </li>
                  );
                })}
              </ol>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
