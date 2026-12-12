"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSettingsStore } from "@/store/settings-store";
import { waitersById } from "@/data/staff";
import { formatINR } from "@/lib/format";
import { channelLabel, orderBill, orderTypeLabel, settledPayments } from "@/lib/order";
import { usePosStore } from "@/store/pos-store";
import { useCurrentBranch, useSessionStore } from "@/store/session-store";
import type { Kot, Order, Payment } from "@/types/pos";
import { usePosUi, type PrintKind } from "../pos-ui-store";

const dt = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

const Rule = () => <div className="my-2 border-t border-dashed border-black/60" />;

function Line({ l, r, bold }: { l: React.ReactNode; r: React.ReactNode; bold?: boolean }) {
  return (
    <div className={`flex justify-between gap-2 ${bold ? "font-bold" : ""}`}>
      <span>{l}</span>
      <span className="tabular shrink-0">{r}</span>
    </div>
  );
}

function KotDoc({ order, kot, tableName }: { order: Order; kot: Kot; tableName?: string }) {
  return (
    <>
      <p className="text-center text-base font-bold">{kot.void ? "*** VOID: STOP PREPARING ***" : "KITCHEN ORDER TICKET"}</p>
      <p className="text-center text-2xl font-black">
        {kot.void ? "VOID " : ""}KOT #{kot.number}
      </p>
      <Rule />
      <Line l={`Order #${order.number}`} r={orderTypeLabel[order.type]} />
      {tableName && <Line l={`Table ${tableName}`} r={`${order.guests} guests`} />}
      {order.type === "delivery" && <Line l="Channel" r={channelLabel[order.channel]} />}
      {useSettingsStore.getState().receipt.showWaiter && <Line l="Waiter" r={waitersById[order.waiterId]?.name ?? "-"} />}
      <Line l="Time" r={dt(kot.createdAt)} />
      <Rule />
      <div className="space-y-2">
        {kot.items.map((i, idx) => (
          <div key={idx}>
            <div className="flex gap-2 text-sm font-bold">
              <span className="w-7 shrink-0">{i.qty} x</span>
              <span>{i.name}</span>
            </div>
            {(i.variant || i.addons.length > 0) && (
              <p className="pl-9">{[i.variant, ...i.addons].filter(Boolean).join(", ")}</p>
            )}
            {i.note && <p className="pl-9 font-bold">** {i.note} **</p>}
          </div>
        ))}
      </div>
      <Rule />
      <p className="text-center">Items: {kot.items.reduce((n, i) => n + i.qty, 0)}</p>
    </>
  );
}

function BillDoc({
  order,
  kind,
  payments,
  tableName,
  cashier,
  branchName,
}: {
  order: Order;
  kind: "bill" | "receipt";
  payments: Payment[];
  tableName?: string;
  cashier: string;
  branchName: string;
}) {
  const bill = orderBill(order);
  const { restaurant, taxClasses, billing: billingConfig, receipt } = useSettingsStore.getState();
  const hsn = [...new Set(order.lines.map((l) => taxClasses[l.taxClassId]?.hsnSac).filter(Boolean))].join(", ");
  return (
    <>
      <p className="text-center text-base font-bold">{restaurant.name}</p>
      <p className="text-center">{restaurant.legalName}</p>
      <p className="text-center">{branchName}</p>
      <p className="text-center">{restaurant.address}</p>
      {receipt.showGstin && <p className="text-center">GSTIN: {restaurant.gstin}</p>}
      {receipt.header && <p className="mt-1 text-center whitespace-pre-line">{receipt.header}</p>}
      <Rule />
      <p className="text-center font-bold">{kind === "bill" ? "BILL (NOT PAID)" : "TAX INVOICE"}</p>
      <Line l={`Bill #${order.number}`} r={dt(kind === "receipt" ? order.updatedAt : new Date().toISOString())} />
      <Line l={orderTypeLabel[order.type] + (tableName ? ` · Table ${tableName}` : "")} r={order.type === "dine_in" ? `Guests ${order.guests}` : ""} />
      {order.customer.name && <Line l="Customer" r={order.customer.name} />}
      <Line l="Cashier" r={cashier} />
      <Rule />
      <div className="flex justify-between font-bold">
        <span>Item</span>
        <span>Amount</span>
      </div>
      <div className="mt-1 space-y-1">
        {order.lines.map((l) => (
          <div key={l.lineId}>
            <Line l={l.name} r={formatINR(l.unitPrice * l.qty)} />
            <p className="text-[11px]">
              {l.qty} x {formatINR(l.unitPrice)}
              {l.variant && ` · ${l.variant.name}`}
              {l.addons.length > 0 && ` · ${l.addons.map((a) => a.name).join(", ")}`}
            </p>
          </div>
        ))}
      </div>
      <Rule />
      <Line l="Subtotal" r={formatINR(bill.subtotal)} />
      {bill.discount > 0 && <Line l={`Discount (${order.discount?.reason})`} r={`-${formatINR(bill.discount)}`} />}
      {bill.serviceCharge > 0 && <Line l={`Service charge ${billingConfig.serviceChargePercent}%`} r={formatINR(bill.serviceCharge)} />}
      {bill.packingCharge > 0 && <Line l="Packing charge" r={formatINR(bill.packingCharge)} />}
      {bill.deliveryFee > 0 && <Line l="Delivery fee" r={formatINR(bill.deliveryFee)} />}
      {bill.taxes
        .filter((t) => !t.inclusive)
        .map((t) => (
          <div key={t.rate}>
            <Line l={`CGST ${t.rate / 2}% on ${formatINR(t.taxable)}`} r={formatINR(t.cgst)} />
            <Line l={`SGST ${t.rate / 2}% on ${formatINR(t.taxable)}`} r={formatINR(t.sgst)} />
          </div>
        ))}
      {bill.roundOff !== 0 && <Line l="Round off" r={bill.roundOff.toFixed(2)} />}
      <Rule />
      <div className="text-base">
        <Line l="TOTAL" r={formatINR(bill.total)} bold />
      </div>
      {bill.includedTax > 0 && <p className="text-[11px]">Includes GST of {formatINR(bill.includedTax)} on MRP items.</p>}
      {kind === "receipt" && payments.length > 0 && (
        <>
          <Rule />
          {payments.map((p) => (
            <div key={p.id}>
              <Line l={`Paid by ${p.method.toUpperCase()}`} r={formatINR(p.amount)} />
              {p.tip > 0 && <Line l="Tip" r={formatINR(p.tip)} />}
              {p.method === "cash" && p.tendered !== undefined && (
                <p className="text-[11px]">
                  Tendered {formatINR(p.tendered)} · Change {formatINR(p.change ?? 0)}
                </p>
              )}
              {p.reference && <p className="text-[11px]">{p.reference}</p>}
            </div>
          ))}
        </>
      )}
      <Rule />
      <p className="text-center text-[11px]">
        {receipt.showHsn && `SAC/HSN: ${hsn} · `}Place of supply: {billingConfig.placeOfSupply}
      </p>
      {receipt.footer && <p className="mt-1 text-center whitespace-pre-line">{receipt.footer}</p>}
    </>
  );
}

const titles: Record<PrintKind, string> = { kot: "Print KOT", bill: "Print bill", receipt: "Print receipt" };

export function PrintPreviewDialog() {
  const dialog = usePosUi((s) => s.dialog);
  const close = usePosUi((s) => s.close);
  const orders = usePosStore((s) => s.orders);
  const tables = usePosStore((s) => s.tables);
  const payments = usePosStore((s) => s.payments);
  const cashier = useSessionStore((s) => s.staff.name);
  const branch = useCurrentBranch();
  const paperWidth = useSettingsStore((s) => s.receipt.paperWidth);

  const d = dialog?.type === "print" ? dialog : null;
  const order = d ? orders.find((o) => o.id === d.orderId) : undefined;
  const kot = d?.kind === "kot" ? order?.kots.find((k) => k.id === d.kotId) : undefined;
  const tableName = tables.find((t) => t.id === order?.tableId)?.name;
  const open = !!d && !!order && (d.kind !== "kot" || !!kot);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[92dvh] gap-4 overflow-hidden sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{d ? titles[d.kind] : "Print"}</DialogTitle>
          <DialogDescription>80 mm thermal printer preview</DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin -mx-2 max-h-[60dvh] overflow-y-auto rounded-lg bg-muted px-2 py-4">
          <div
            className={`print-area mx-auto bg-white p-4 font-mono text-[12px] leading-snug text-black shadow-md ${
              paperWidth === "58" ? "w-[220px]" : "w-[302px]"
            }`}
            data-paper={paperWidth}
          >
            {d && order && d.kind === "kot" && kot && <KotDoc order={order} kot={kot} tableName={tableName} />}
            {d && order && d.kind !== "kot" && (
              <BillDoc
                order={order}
                kind={d.kind}
                payments={settledPayments(payments, order.id)}
                tableName={tableName}
                cashier={cashier}
                branchName={`${branch.name}, ${branch.city}`}
              />
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" size="lg" onClick={close}>
            Close
          </Button>
          <Button variant="brand" size="lg" onClick={() => window.print()} autoFocus>
            <Printer />
            Print
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
