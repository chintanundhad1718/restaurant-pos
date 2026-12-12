"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BadgePercent,
  Banknote,
  CreditCard,
  Download,
  IndianRupee,
  Landmark,
  Printer,
  ReceiptText,
  RotateCcw,
  Smartphone,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/page-header";
import { DataTable, downloadCsv, Segmented, StatCard } from "@/components/common/ui-kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getPastDays, type PastDay } from "@/data/analytics";
import { SimpleBarChart } from "@/features/dashboard/charts";
import { useHydrated } from "@/hooks/use-hydrated";
import { round2 } from "@/lib/billing";
import { formatINR } from "@/lib/format";
import { orderBill, orderTypeLabel } from "@/lib/order";
import { cn } from "@/lib/utils";
import { ApiError, isApiEnabled } from "@/services/api-client";
import { backofficeService, type PastReport } from "@/services/backoffice.service";
import { useMenuStore } from "@/store/menu-store";
import { usePosStore } from "@/store/pos-store";
import { useSessionStore } from "@/store/session-store";
import { useSettingsStore } from "@/store/settings-store";
import type { OrderType, PaymentMethod } from "@/types/pos";

type Period = "today" | "7d" | "30d";
type ProductSort = "qty" | "revenue";

function Section({ title, description, children, className, action }: { title: string; description?: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return (
    <section className={cn("rounded-xl border bg-card shadow-xs break-inside-avoid", className)}>
      <header className="flex items-start justify-between gap-3 border-b px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function ReportsScreen() {
  const hydrated = useHydrated(usePosStore.persist);
  const orders = usePosStore((s) => s.orders);
  const payments = usePosStore((s) => s.payments);
  const items = useMenuStore((s) => s.items);
  const categories = useMenuStore((s) => s.categories);
  const taxClasses = useSettingsStore((s) => s.taxClasses);
  const [period, setPeriod] = useState<Period>("today");
  const [productSort, setProductSort] = useState<ProductSort>("revenue");

  const today = useMemo(() => {
    const paid = orders.filter((o) => o.status === "paid");
    const bills = paid.map((o) => ({ o, b: orderBill(o) }));
    const sum = (f: (x: (typeof bills)[number]) => number) => round2(bills.reduce((s, x) => s + f(x), 0));
    const settled = payments.filter((p) => p.status !== "failed" && p.status !== "pending" && p.status !== "processing");

    const types: OrderType[] = ["dine_in", "takeaway", "delivery"];
    const byType = types.map((t) => {
      const list = bills.filter((x) => x.o.type === t);
      return { type: t, orders: list.length, sales: round2(list.reduce((s, x) => s + x.b.total, 0)) };
    });

    const products = new Map<string, { itemId: string; name: string; categoryId: string; qty: number; revenue: number }>();
    for (const { o, b } of bills) {
      const ratio = b.subtotal ? (b.subtotal - b.discount) / b.subtotal : 1;
      for (const l of o.lines) {
        const cur = products.get(l.itemId) ?? { itemId: l.itemId, name: l.name, categoryId: items.find((i) => i.id === l.itemId)?.categoryId ?? "", qty: 0, revenue: 0 };
        cur.qty += l.qty;
        cur.revenue += l.unitPrice * l.qty * ratio; // net of discount
        products.set(l.itemId, cur);
      }
    }

    const taxRows = new Map<string, { rate: number; inclusive: boolean; taxable: number; cgst: number; sgst: number }>();
    for (const { b } of bills)
      for (const t of b.taxes) {
        const key = `${t.rate}-${t.inclusive}`;
        const cur = taxRows.get(key) ?? { rate: t.rate, inclusive: t.inclusive, taxable: 0, cgst: 0, sgst: 0 };
        cur.taxable += t.taxable;
        cur.cgst += t.cgst;
        cur.sgst += t.sgst;
        taxRows.set(key, cur);
      }

    const methods: PaymentMethod[] = ["cash", "upi", "card"];
    const recon = methods.map((m) => {
      const list = payments.filter((p) => p.method === m);
      const ok = list.filter((p) => p.status !== "failed");
      return {
        method: m,
        count: ok.length,
        received: round2(ok.reduce((s, p) => s + p.amount, 0)),
        tips: round2(ok.reduce((s, p) => s + p.tip, 0)),
        refunds: round2(ok.reduce((s, p) => s + p.refundedAmount, 0)),
        failed: list.length - ok.length,
      };
    });

    const hourly = new Map<number, number>();
    for (const p of settled) {
      const h = new Date(p.createdAt).getHours();
      hourly.set(h, (hourly.get(h) ?? 0) + p.amount);
    }

    return {
      orders: paid.length,
      gross: sum((x) => x.b.subtotal),
      discounts: sum((x) => x.b.discount),
      charges: sum((x) => x.b.serviceCharge + x.b.packingCharge + x.b.deliveryFee),
      addedTax: sum((x) => x.b.addedTax),
      includedTax: sum((x) => x.b.includedTax),
      roundOff: sum((x) => x.b.roundOff),
      billed: sum((x) => x.b.total),
      refunds: round2(payments.reduce((s, p) => s + p.refundedAmount, 0)),
      collected: round2(settled.reduce((s, p) => s + p.amount, 0)),
      openOrders: orders.filter((o) => o.status === "open" || o.status === "billing").length,
      byType,
      products: [...products.values()],
      taxRows: [...taxRows.values()].sort((a, b) => Number(a.inclusive) - Number(b.inclusive) || a.rate - b.rate),
      discounted: bills.filter((x) => x.b.discount > 0).map((x) => ({ number: x.o.number, reason: x.o.discount?.reason ?? "", amount: x.b.discount })),
      recon,
      hourly: [...hourly.entries()].sort((a, b) => a[0] - b[0]),
    };
  }, [orders, payments, items]);

  const multiDay = period !== "today";
  const pastDays = period === "7d" ? 6 : 29;

  // API mode: days before today come from the server (GET /api/reports). Today always comes from the live orders.
  const branchId = useSessionStore((s) => s.branchId);
  const [report, setReport] = useState<{ key: string; data: PastReport } | null>(null);
  const reportKey = `${branchId}:${pastDays}`;
  const pastReport = isApiEnabled && multiDay && report?.key === reportKey ? report.data : null;
  const pastLoading = isApiEnabled && multiDay && !pastReport;
  useEffect(() => {
    if (!isApiEnabled || !multiDay) return;
    let active = true;
    backofficeService
      .pastReport(pastDays)
      .then((data) => active && setReport({ key: reportKey, data }))
      .catch((err) => active && toast.error(err instanceof ApiError ? err.message : "Could not load past days. Check the connection."));
    return () => {
      active = false;
    };
  }, [multiDay, pastDays, reportKey]);

  const past: PastDay[] = useMemo(() => {
    if (!multiDay) return [];
    if (!isApiEnabled) return getPastDays(pastDays);
    return (pastReport?.days ?? []).map((d) => ({
      ...d,
      label: new Date(`${d.date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
    }));
  }, [multiDay, pastDays, pastReport]);

  /** Product, GST and payment tables: today, plus the past days from the server for 7 and 30 days. */
  const view = useMemo(() => {
    const base = {
      products: today.products,
      taxRows: today.taxRows,
      recon: today.recon,
      tax: round2(today.addedTax + today.includedTax),
      collected: today.collected,
      billed: today.billed,
    };
    if (!pastReport) return base;

    const products = new Map(base.products.map((p) => [p.itemId, { ...p }]));
    for (const p of pastReport.products) {
      const cur = products.get(p.itemId) ?? { itemId: p.itemId, name: p.name, categoryId: items.find((i) => i.id === p.itemId)?.categoryId ?? "", qty: 0, revenue: 0 };
      cur.qty += p.qty;
      cur.revenue += p.revenue;
      products.set(p.itemId, cur);
    }
    const taxRows = new Map(base.taxRows.map((t) => [`${t.rate}-${t.inclusive}`, { ...t }]));
    for (const t of pastReport.taxRows) {
      const key = `${t.rate}-${t.inclusive}`;
      const cur = taxRows.get(key) ?? { rate: t.rate, inclusive: t.inclusive, taxable: 0, cgst: 0, sgst: 0 };
      cur.taxable += t.taxable;
      cur.cgst += t.cgst;
      cur.sgst += t.sgst;
      taxRows.set(key, cur);
    }
    const recon = base.recon.map((r) => {
      const p = pastReport.recon.find((x) => x.method === r.method);
      return p
        ? { ...r, count: r.count + p.count, received: round2(r.received + p.received), tips: round2(r.tips + p.tips), refunds: round2(r.refunds + p.refunds), failed: r.failed + p.failed }
        : r;
    });
    const t = pastReport.totals;
    return {
      products: [...products.values()],
      taxRows: [...taxRows.values()].sort((a, b) => Number(a.inclusive) - Number(b.inclusive) || a.rate - b.rate),
      recon,
      tax: round2(base.tax + t.addedTax + t.includedTax),
      collected: round2(base.collected + t.collected),
      billed: round2(base.billed + t.billed),
    };
  }, [today, pastReport, items]);
  const periodText = period === "today" ? "Today" : period === "7d" ? "Last 7 days" : "Last 30 days";
  /** In sample mode the past days are made up, so the detail tables still cover today only. */
  const tablesText = isApiEnabled ? periodText : "Today";

  const trend =
    period === "today"
      ? today.hourly.map(([h, v]) => ({ label: `${((h + 11) % 12) + 1} ${h < 12 ? "am" : "pm"}`, value: round2(v) }))
      : [...past.map((d) => ({ label: d.label, value: d.sales, sample: !isApiEnabled })), { label: "Today", value: today.billed, sample: false }];

  const totals = {
    sales: today.billed + past.reduce((s, d) => s + d.sales, 0),
    orders: today.orders + past.reduce((s, d) => s + d.orders, 0),
    discounts: today.discounts + past.reduce((s, d) => s + d.discounts, 0),
    refunds: today.refunds + past.reduce((s, d) => s + d.refunds, 0),
  };
  const typeTotals = today.byType.map((t) => ({
    ...t,
    sales: t.sales + past.reduce((s, d) => s + (t.type === "dine_in" ? d.dineIn : t.type === "takeaway" ? d.takeaway : d.delivery), 0),
  }));
  const typeSum = typeTotals.reduce((s, t) => s + t.sales, 0);
  const products = [...view.products].sort((a, b) => (productSort === "qty" ? b.qty - a.qty : b.revenue - a.revenue));
  const productRevenue = products.reduce((s, p) => s + p.revenue, 0);

  function exportCsv() {
    const rows: (string | number)[][] = [
      [`Sales report · ${periodText}`],
      [],
      ["Summary", "Amount (INR)"],
      ["Net sales (billed)", totals.sales],
      ["Orders", totals.orders],
      ["Discounts", totals.discounts],
      ["Refunds", totals.refunds],
      [],
      ["Order type", "Sales (INR)", "Share %"],
      ...typeTotals.map((t) => [orderTypeLabel[t.type], round2(t.sales), typeSum ? Math.round((t.sales / typeSum) * 100) : 0]),
      [],
      ["Daily trend", "Sales (INR)", "Source"],
      ...trend.map((t) => [t.label, t.value, "sample" in t && t.sample ? "sample" : "actual"]),
      [],
      [`Product (${tablesText.toLowerCase()})`, "Qty", "Revenue (INR)"],
      ...products.map((p) => [p.name, p.qty, round2(p.revenue)]),
      [],
      [`GST (${tablesText.toLowerCase()})`, "Taxable (INR)", "CGST", "SGST", "Total GST"],
      ...view.taxRows.map((t) => [`${t.rate}%${t.inclusive ? " (in MRP)" : ""}`, round2(t.taxable), round2(t.cgst), round2(t.sgst), round2(t.cgst + t.sgst)]),
      [],
      [`Payments (${tablesText.toLowerCase()})`, "Count", "Received", "Tips", "Refunds", "Net", "Failed attempts"],
      ...view.recon.map((r) => [r.method.toUpperCase(), r.count, r.received, r.tips, r.refunds, round2(r.received - r.refunds), r.failed]),
    ];
    downloadCsv(`sales-report-${period}-${new Date().toLocaleDateString("en-CA")}.csv`, rows);
    toast.success("Report exported");
  }

  if (!hydrated) {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6" aria-busy="true" aria-label="Loading reports">
        <PageHeader title="Sales & Reports" description="Sales, products, taxes and payment reconciliation." />
        <Skeleton className="h-[92px] rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    );
  }

  const methodIcon = { cash: Banknote, upi: Smartphone, card: CreditCard };
  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? "—";

  return (
    <div className="report-print mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Sales & Reports"
        description="Sales, products, taxes and payment reconciliation."
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Segmented
              label="Report period"
              value={period}
              onChange={setPeriod}
              options={[
                { value: "today", label: "Today" },
                { value: "7d", label: "7 days" },
                { value: "30d", label: "30 days" },
              ]}
            />
            <Button variant="outline" className="h-10" onClick={exportCsv}>
              <Download /> CSV
            </Button>
            <Button variant="outline" className="h-10" onClick={() => window.print()}>
              <Printer /> Print / PDF
            </Button>
          </div>
        }
      />

      {multiDay && !isApiEnabled && (
        <p className="rounded-lg border border-reserved/30 bg-reserved-soft px-3 py-2 text-xs text-reserved">
          Days before today are <strong>sample data</strong> until reports are connected to the API. Product, tax and payment tables cover today only.
        </p>
      )}
      {pastLoading && (
        <p role="status" className="rounded-lg border px-3 py-2 text-xs text-muted-foreground">
          Loading the past {pastDays} days…
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Net sales" value={formatINR(Math.round(totals.sales))} icon={IndianRupee} tint="bg-brand-soft text-brand-strong dark:text-brand" hint={multiDay ? `${past.length + 1} days` : `${today.openOrders} open orders not included`} />
        <StatCard label="Orders" value={totals.orders} icon={ReceiptText} tint="bg-reserved-soft text-reserved" hint={`Avg. ${formatINR(totals.orders ? Math.round(totals.sales / totals.orders) : 0)}`} />
        <StatCard label="Discounts" value={formatINR(Math.round(totals.discounts))} icon={BadgePercent} tint="bg-occupied-soft text-occupied" />
        <StatCard label="GST collected" value={formatINR(view.tax)} icon={Landmark} tint="bg-billing-soft text-billing" hint={tablesText} />
        <StatCard label="Refunds" value={formatINR(Math.round(totals.refunds))} icon={RotateCcw} tint="bg-urgent-soft text-urgent" />
        <StatCard label="Collected" value={formatINR(view.collected)} icon={Wallet} tint="bg-available-soft text-available" hint={`${tablesText}, all methods`} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-3">
        <Section
          title={period === "today" ? "Sales by hour" : "Daily sales"}
          description={multiDay ? (isApiEnabled ? "Bills closed per day" : "Lighter bars are sample data") : "Payments received per hour"}
          className="xl:col-span-2"
        >
          <div className="h-72 p-4" role="img" aria-label={`Bar chart of ${period === "today" ? "hourly" : "daily"} sales`}>
            <SimpleBarChart data={trend} valueLabel={(v) => formatINR(v)} seriesLabel="Sales" sampleKey={multiDay} />
          </div>
        </Section>

        <Section title="Sales by order type">
          <DataTable
            minWidth={0}
            head={
              <>
                <th>Type</th>
                <th className="text-right">Sales</th>
                <th className="text-right">Share</th>
              </>
            }
          >
            {typeTotals.map((t) => (
              <tr key={t.type}>
                <td>
                  <p className="font-medium">{orderTypeLabel[t.type]}</p>
                  {!multiDay && <p className="text-xs text-muted-foreground">{t.orders} orders</p>}
                </td>
                <td className="tabular text-right font-medium">{formatINR(Math.round(t.sales))}</td>
                <td className="w-28 text-right">
                  <span className="tabular text-sm">{typeSum ? Math.round((t.sales / typeSum) * 100) : 0}%</span>
                  <div className="mt-1 ml-auto h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-viz-1" style={{ width: `${typeSum ? (t.sales / typeSum) * 100 : 0}%` }} />
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        </Section>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2">
        <Section
          title="Product performance"
          description={`${tablesText}, revenue after discounts and before tax`}
          action={
            <Segmented
              label="Sort products"
              value={productSort}
              onChange={setProductSort}
              options={[
                { value: "revenue", label: "Revenue" },
                { value: "qty", label: "Quantity" },
              ]}
              className="print:hidden"
            />
          }
        >
          <div className="scrollbar-thin max-h-[420px] overflow-y-auto">
            <DataTable
              minWidth={480}
              head={
                <>
                  <th>Item</th>
                  <th className="text-right">Qty</th>
                  <th className="text-right">Revenue</th>
                  <th className="text-right">Share</th>
                </>
              }
            >
              {products.map((p) => (
                <tr key={p.itemId}>
                  <td>
                    <p className="font-medium">{p.name}</p>
                    <p className="text-xs text-muted-foreground">{categoryName(p.categoryId)}</p>
                  </td>
                  <td className="tabular text-right">{p.qty}</td>
                  <td className="tabular text-right font-medium">{formatINR(round2(p.revenue))}</td>
                  <td className="tabular text-right text-muted-foreground">{productRevenue ? ((p.revenue / productRevenue) * 100).toFixed(1) : 0}%</td>
                </tr>
              ))}
            </DataTable>
          </div>
        </Section>

        <div className="space-y-4">
          <Section title="GST summary" description={`${tablesText}, intra-state (CGST + SGST)`}>
            <DataTable
              minWidth={520}
              head={
                <>
                  <th>Rate</th>
                  <th className="text-right">Taxable value</th>
                  <th className="text-right">CGST</th>
                  <th className="text-right">SGST</th>
                  <th className="text-right">Total</th>
                </>
              }
            >
              {view.taxRows.map((t) => (
                <tr key={`${t.rate}-${t.inclusive}`}>
                  <td>
                    {t.rate}%{" "}
                    {t.inclusive && <Badge variant="outline">in MRP</Badge>}
                  </td>
                  <td className="tabular text-right">{formatINR(round2(t.taxable))}</td>
                  <td className="tabular text-right">{formatINR(round2(t.cgst))}</td>
                  <td className="tabular text-right">{formatINR(round2(t.sgst))}</td>
                  <td className="tabular text-right font-semibold">{formatINR(round2(t.cgst + t.sgst))}</td>
                </tr>
              ))}
            </DataTable>
            <p className="border-t px-4 py-2 text-xs text-muted-foreground">
              Tax classes: {Object.values(taxClasses).map((t) => `${t.name} (HSN/SAC ${t.hsnSac})`).join(" · ")}
            </p>
          </Section>

          <Section title="Discounts" description={`Today · ${today.discounted.length} bills · ${formatINR(today.discounts)}`}>
            {today.discounted.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-muted-foreground">No discounts given today.</p>
            ) : (
              <ul className="divide-y text-sm">
                {today.discounted.map((d) => (
                  <li key={d.number} className="flex items-center gap-3 px-4 py-2">
                    <span className="font-medium">#{d.number}</span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">{d.reason}</span>
                    <span className="tabular font-medium text-available">−{formatINR(d.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>

      <Section title="Payment reconciliation" description={`${tablesText}. Billed amount should equal what was received (tips are extra).`}>
        <DataTable
          minWidth={720}
          head={
            <>
              <th>Method</th>
              <th className="text-right">Payments</th>
              <th className="text-right">Received</th>
              <th className="text-right">Tips</th>
              <th className="text-right">Refunds</th>
              <th className="text-right">Net</th>
              <th className="text-right">Failed attempts</th>
            </>
          }
        >
          {view.recon.map((r) => {
            const Icon = methodIcon[r.method];
            return (
              <tr key={r.method}>
                <td>
                  <span className="flex items-center gap-2 font-medium">
                    <Icon className="size-4 text-muted-foreground" />
                    {r.method.toUpperCase()}
                  </span>
                </td>
                <td className="tabular text-right">{r.count}</td>
                <td className="tabular text-right">{formatINR(r.received)}</td>
                <td className="tabular text-right">{formatINR(r.tips)}</td>
                <td className="tabular text-right text-urgent">{r.refunds ? `−${formatINR(r.refunds)}` : "—"}</td>
                <td className="tabular text-right font-semibold">{formatINR(round2(r.received - r.refunds))}</td>
                <td className="tabular text-right">{r.failed || "—"}</td>
              </tr>
            );
          })}
        </DataTable>
        {(() => {
          // Payments include part payments for orders that are still open.
          const diff = round2(view.collected - view.billed);
          return (
            <p className={cn("border-t px-4 py-2.5 text-sm", Math.abs(diff) < 1 ? "text-available" : "text-occupied")}>
              Bills closed {tablesText === "Today" ? "today" : `(${tablesText.toLowerCase()})`} {formatINR(view.billed)} · Payments received {formatINR(view.collected)} ·{" "}
              {Math.abs(diff) < 1 ? "Matched" : `Difference ${formatINR(diff)} (part payments on open orders or unpaid bills)`}
            </p>
          );
        })()}
      </Section>
    </div>
  );
}
