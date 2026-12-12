"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  Bike,
  ChefHat,
  Download,
  Printer,
  ReceiptText,
  ShoppingBag,
  ShoppingCart,
  Utensils,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/page-header";
import { DataTable, downloadCsv, EmptyState, SearchInput, Segmented } from "@/components/common/ui-kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { waitersById } from "@/data/staff";
import { BillSummary } from "@/features/pos/components/bill-summary";
import { PrintPreviewDialog } from "@/features/pos/components/print-preview-dialog";
import { usePosUi } from "@/features/pos/pos-ui-store";
import { useHydrated } from "@/hooks/use-hydrated";
import { usePermission } from "@/hooks/use-permission";
import { formatINR, formatTime } from "@/lib/format";
import { isKotPending, kotStatusLabel } from "@/lib/kitchen";
import { channelLabel, isActiveOrder, orderBill, orderTypeLabel, paidAmount, settledPayments } from "@/lib/order";
import { cn } from "@/lib/utils";
import { usePosStore } from "@/store/pos-store";
import type { Order, OrderType, Payment } from "@/types/pos";

type StatusTab = "active" | "completed" | "cancelled" | "all";
type PayState = "unpaid" | "partial" | "paid" | "part_refunded" | "refunded" | "void";
type Fulfil = "not_sent" | "in_kitchen" | "ready" | "served" | "cancelled";

const typeIcon: Record<OrderType, typeof Utensils> = { dine_in: Utensils, takeaway: ShoppingBag, delivery: Bike };

const payMeta: Record<PayState, { label: string; className: string }> = {
  unpaid: { label: "Unpaid", className: "bg-occupied-soft text-occupied" },
  partial: { label: "Part paid", className: "bg-reserved-soft text-reserved" },
  paid: { label: "Paid", className: "bg-available-soft text-available" },
  part_refunded: { label: "Part refunded", className: "bg-billing-soft text-billing" },
  refunded: { label: "Refunded", className: "bg-billing-soft text-billing" },
  void: { label: "Not charged", className: "bg-muted text-muted-foreground" },
};
const fulfilMeta: Record<Fulfil, { label: string; className: string }> = {
  not_sent: { label: "Not sent", className: "bg-muted text-muted-foreground" },
  in_kitchen: { label: "In kitchen", className: "bg-occupied-soft text-occupied" },
  ready: { label: "Ready", className: "bg-available-soft text-available" },
  served: { label: "Served", className: "bg-secondary text-secondary-foreground" },
  cancelled: { label: "Cancelled", className: "bg-urgent-soft text-urgent" },
};

function payState(order: Order, payments: Payment[]): PayState {
  if (order.status === "cancelled") return "void";
  const list = settledPayments(payments, order.id);
  if (list.length && list.every((p) => p.status === "refunded")) return "refunded";
  const paid = paidAmount(payments, order.id);
  const total = orderBill(order).total;
  // A closed order that gave some money back.
  if (order.status === "paid" && list.some((p) => p.refundedAmount > 0)) return "part_refunded";
  if (paid <= 0) return "unpaid";
  return paid >= total ? "paid" : "partial";
}

function fulfilState(order: Order): Fulfil {
  if (order.status === "cancelled") return "cancelled";
  if (order.kots.length === 0) return "not_sent";
  if (order.kots.some(isKotPending)) return "in_kitchen";
  if (order.kots.some((k) => k.status === "ready")) return "ready";
  return "served";
}

/* ------------------------------ Cancel dialog ------------------------------ */

function CancelDialog({ order, onClose }: { order: Order; onClose: () => void }) {
  const cancelOrder = usePosStore((s) => s.cancelOrder);
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);
  const error = reason.trim().length < 3 ? "Enter a reason (at least 3 characters)." : null;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setSubmitted(true);
            if (error || pending) return;
            setPending(true);
            const ok = await cancelOrder(reason.trim(), order.id);
            setPending(false);
            if (!ok) return;
            toast.success(`Order #${order.number} cancelled`);
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>Cancel order #{order.number}?</DialogTitle>
            <DialogDescription>
              {order.kots.length ? "The kitchen will see a stop message on its tickets. " : ""}This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <Textarea autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for cancelling" aria-invalid={submitted && !!error ? true : undefined} />
          {submitted && error && <p className="-mt-2 text-xs text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Keep order
            </Button>
            <Button type="submit" size="lg" disabled={pending} className="bg-destructive text-white hover:bg-destructive/90">
              Cancel order
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------- Detail sheet ------------------------------ */

function OrderDetail({ order, onClose }: { order: Order; onClose: () => void }) {
  const router = useRouter();
  const payments = usePosStore((s) => s.payments);
  const tables = usePosStore((s) => s.tables);
  const selectOrder = usePosStore((s) => s.selectOrder);
  const openPrint = usePosUi((s) => s.open);
  const [cancelling, setCancelling] = useState(false);
  const canCancel = usePermission().can("pos.cancel");

  const bill = orderBill(order);
  const paid = paidAmount(payments, order.id);
  const orderPayments = payments.filter((p) => p.orderId === order.id);
  const table = tables.find((t) => t.id === order.tableId);
  const active = isActiveOrder(order);
  const TypeIcon = typeIcon[order.type];

  return (
    <div className="flex h-full flex-col">
      <div className="border-b p-5 pr-12">
        <SheetTitle className="text-lg">Order #{order.number}</SheetTitle>
        <SheetDescription className="mt-1 flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary" className="gap-1">
            <TypeIcon /> {orderTypeLabel[order.type]}
            {table && ` · ${table.name}`}
            {order.type === "delivery" && ` · ${channelLabel[order.channel]}`}
          </Badge>
          <Badge className={payMeta[payState(order, payments)].className}>{payMeta[payState(order, payments)].label}</Badge>
          <Badge className={fulfilMeta[fulfilState(order)].className}>{fulfilMeta[fulfilState(order)].label}</Badge>
        </SheetDescription>
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Started</dt>
            <dd className="font-medium">{formatTime(new Date(order.createdAt))}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{order.type === "dine_in" ? "Waiter" : "Customer"}</dt>
            <dd className="font-medium">
              {order.type === "dine_in" ? (waitersById[order.waiterId]?.name ?? "-") : order.customer.name || "Walk-in"}
            </dd>
          </div>
          {order.type === "dine_in" && (
            <div>
              <dt className="text-xs text-muted-foreground">Guests</dt>
              <dd className="font-medium">{order.guests}</dd>
            </div>
          )}
          {order.customer.phone && (
            <div>
              <dt className="text-xs text-muted-foreground">Phone</dt>
              <dd className="tabular font-medium">{order.customer.phone}</dd>
            </div>
          )}
          {order.customer.address && (
            <div className="col-span-2">
              <dt className="text-xs text-muted-foreground">Delivery address</dt>
              <dd className="font-medium">{order.customer.address}</dd>
            </div>
          )}
          {order.cancelReason && (
            <div className="col-span-2 rounded-lg bg-urgent-soft p-2.5 text-urgent">
              <dt className="text-xs">Cancel reason</dt>
              <dd className="font-medium">{order.cancelReason}</dd>
            </div>
          )}
        </dl>

        <section>
          <h3 className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">Items</h3>
          {order.lines.length === 0 ? (
            <p className="text-sm text-muted-foreground">No items</p>
          ) : (
            <ul className="divide-y rounded-lg border text-sm">
              {order.lines.map((l) => (
                <li key={l.lineId} className="flex justify-between gap-3 px-3 py-2">
                  <span>
                    {l.qty} × {l.name}
                    {(l.variant || l.addons.length > 0) && (
                      <span className="block text-xs text-muted-foreground">{[l.variant?.name, ...l.addons.map((a) => a.name)].filter(Boolean).join(" · ")}</span>
                    )}
                    {l.note && <span className="block text-xs text-occupied">{l.note}</span>}
                  </span>
                  <span className="tabular shrink-0 font-medium">{formatINR(l.unitPrice * l.qty)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {order.lines.length > 0 && <BillSummary order={order} bill={bill} paid={paid} />}

        {order.kots.length > 0 && (
          <section>
            <h3 className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">Kitchen tickets</h3>
            <ul className="space-y-1.5 text-sm">
              {order.kots.map((k) => (
                <li key={k.id} className="flex items-center gap-2">
                  <ChefHat className="size-4 text-muted-foreground" />
                  <span className="font-medium">{k.void ? "Void KOT" : "KOT"} #{k.number}</span>
                  <span className="text-xs text-muted-foreground">{formatTime(new Date(k.createdAt))}</span>
                  <Badge variant="outline" className={cn("ml-auto", k.void && "border-urgent/40 text-urgent")}>
                    {k.void ? `${k.items[0]?.qty ?? 0} × ${k.items[0]?.name ?? ""} removed` : kotStatusLabel[k.status]}
                  </Badge>
                </li>
              ))}
            </ul>
          </section>
        )}

        {orderPayments.length > 0 && (
          <section>
            <h3 className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">Payments</h3>
            <ul className="space-y-1.5 text-sm">
              {orderPayments.map((p) => (
                <li key={p.id} className="flex items-center gap-2">
                  <span className="font-medium uppercase">{p.method}</span>
                  <span className="text-xs text-muted-foreground">{formatTime(new Date(p.createdAt))}</span>
                  {p.status !== "paid" && <Badge variant="outline">{p.status.replace("_", " ")}</Badge>}
                  <span className={cn("tabular ml-auto font-medium", p.status === "failed" && "text-muted-foreground line-through")}>{formatINR(p.amount)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <div className="grid gap-2 border-t p-4">
        {active && (
          <Button
            variant="brand"
            className="h-11"
            onClick={() => {
              selectOrder(order.id);
              router.push("/pos");
            }}
          >
            <ShoppingCart />
            Open in POS
          </Button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            className="h-10"
            disabled={order.lines.length === 0}
            onClick={() => openPrint({ type: "print", kind: order.status === "paid" ? "receipt" : "bill", orderId: order.id })}
          >
            <Printer />
            {order.status === "paid" ? "Receipt" : "Print bill"}
          </Button>
          <Button
            variant="outline"
            className="h-10 text-destructive"
            disabled={!canCancel || !active || paid > 0}
            onClick={() => setCancelling(true)}
            title={!canCancel ? "Your role cannot cancel orders" : paid > 0 ? "Refund payments before cancelling" : undefined}
          >
            <Ban />
            Cancel
          </Button>
        </div>
        <Button variant="ghost" className="h-9" onClick={onClose}>
          Close
        </Button>
      </div>
      {cancelling && <CancelDialog order={order} onClose={() => setCancelling(false)} />}
    </div>
  );
}

/* --------------------------------- Screen --------------------------------- */

const PAGE = 25;

export function OrdersScreen() {
  const hydrated = useHydrated(usePosStore.persist);
  const orders = usePosStore((s) => s.orders);
  const payments = usePosStore((s) => s.payments);
  const tables = usePosStore((s) => s.tables);
  const [tab, setTab] = useState<StatusTab>("active");
  const [type, setType] = useState<"all" | OrderType>("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);

  const tableName = useMemo(() => new Map(tables.map((t) => [t.id, t.name])), [tables]);
  const inTab = (o: Order, t: StatusTab) =>
    t === "all" ? true : t === "active" ? isActiveOrder(o) : t === "completed" ? o.status === "paid" : o.status === "cancelled";

  const q = query.trim().toLowerCase().replace(/^#/, "");
  const rows = useMemo(
    () =>
      orders
        .filter((o) => inTab(o, tab))
        .filter((o) => type === "all" || o.type === type)
        .filter(
          (o) =>
            !q ||
            String(o.number).includes(q) ||
            o.customer.name.toLowerCase().includes(q) ||
            o.customer.phone.replace(/\s/g, "").includes(q.replace(/\s/g, "")) ||
            (tableName.get(o.tableId ?? "") ?? "").toLowerCase() === q,
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [orders, tab, type, q, tableName],
  );
  const open = orders.find((o) => o.id === openId);

  function exportCsv() {
    downloadCsv(`orders-${new Date().toLocaleDateString("en-CA")}.csv`, [
      ["Order", "Time", "Type", "Table/Channel", "Items", "Total (INR)", "Paid (INR)", "Payment", "Fulfilment"],
      ...rows.map((o) => [
        o.number,
        new Date(o.createdAt).toLocaleString("en-IN"),
        orderTypeLabel[o.type],
        o.type === "dine_in" ? (tableName.get(o.tableId ?? "") ?? "") : o.type === "delivery" ? channelLabel[o.channel] : "",
        orderBill(o).itemCount,
        orderBill(o).total,
        paidAmount(payments, o.id),
        payMeta[payState(o, payments)].label,
        fulfilMeta[fulfilState(o)].label,
      ]),
    ]);
    toast.success(`Exported ${rows.length} orders`);
  }

  if (!hydrated) {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6" aria-busy="true" aria-label="Loading orders">
        <PageHeader title="Orders" description="Track every order from kitchen to payment." />
        <Skeleton className="h-12 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Orders"
        description="Track every order from kitchen to payment."
        actions={
          <Button variant="outline" className="h-10" onClick={exportCsv} disabled={rows.length === 0}>
            <Download />
            Export CSV
          </Button>
        }
      />

      <div className="rounded-xl border bg-card shadow-xs">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <Segmented
            label="Order status"
            value={tab}
            onChange={(v) => {
              setTab(v);
              setLimit(PAGE);
            }}
            options={(["active", "completed", "cancelled", "all"] as StatusTab[]).map((t) => ({
              value: t,
              label: t === "active" ? "Active" : t === "completed" ? "Completed" : t === "cancelled" ? "Cancelled" : "All",
              count: orders.filter((o) => inTab(o, t)).length,
            }))}
          />
          <Segmented
            label="Order type"
            value={type}
            onChange={setType}
            options={[
              { value: "all", label: "All types" },
              { value: "dine_in", label: "Dine-in", icon: Utensils },
              { value: "takeaway", label: "Takeaway", icon: ShoppingBag },
              { value: "delivery", label: "Delivery", icon: Bike },
            ]}
          />
          <SearchInput value={query} onChange={setQuery} placeholder="Order #, customer, phone or table" className="ml-auto w-full sm:w-72" />
        </div>

        {rows.length === 0 ? (
          <EmptyState icon={ReceiptText} title="No orders found" description="Try another tab, type or search." />
        ) : (
          <>
            <DataTable
              minWidth={880}
              head={
                <>
                  <th>Order</th>
                  <th>Time</th>
                  <th>Type</th>
                  <th>Items</th>
                  <th className="text-right">Total</th>
                  <th>Payment</th>
                  <th>Fulfilment</th>
                </>
              }
            >
              {rows.slice(0, limit).map((o) => {
                const bill = orderBill(o);
                const Icon = typeIcon[o.type];
                const pay = payMeta[payState(o, payments)];
                const ful = fulfilMeta[fulfilState(o)];
                return (
                  <tr
                    key={o.id}
                    tabIndex={0}
                    onClick={() => setOpenId(o.id)}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setOpenId(o.id))}
                    className="cursor-pointer outline-none focus-visible:bg-muted"
                    aria-label={`Order ${o.number}, open details`}
                  >
                    <td className="font-semibold">#{o.number}</td>
                    <td className="tabular whitespace-nowrap text-muted-foreground">{formatTime(new Date(o.createdAt))}</td>
                    <td>
                      <span className="flex items-center gap-1.5 whitespace-nowrap">
                        <Icon className="size-4 text-muted-foreground" />
                        {o.type === "dine_in" ? `Table ${tableName.get(o.tableId ?? "") ?? "-"}` : o.type === "delivery" ? `Delivery · ${channelLabel[o.channel]}` : "Takeaway"}
                      </span>
                    </td>
                    <td className="max-w-[260px]">
                      <span className="block truncate">{o.lines.map((l) => `${l.qty}× ${l.name}`).join(", ") || "—"}</span>
                      <span className="text-xs text-muted-foreground">{bill.itemCount} items</span>
                    </td>
                    <td className="tabular text-right font-semibold">{formatINR(bill.total)}</td>
                    <td>
                      <Badge className={pay.className}>{pay.label}</Badge>
                    </td>
                    <td>
                      <Badge className={ful.className}>{ful.label}</Badge>
                    </td>
                  </tr>
                );
              })}
            </DataTable>
            {rows.length > limit && (
              <div className="border-t p-3 text-center">
                <Button variant="ghost" onClick={() => setLimit((l) => l + PAGE)}>
                  Show more ({rows.length - limit} left)
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-md">
          {open && <OrderDetail key={open.id} order={open} onClose={() => setOpenId(null)} />}
        </SheetContent>
      </Sheet>
      <PrintPreviewDialog />
    </div>
  );
}
