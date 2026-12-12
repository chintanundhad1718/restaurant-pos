"use client";

import { X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useSettingsStore } from "@/store/settings-store";
import type { BillBreakdown } from "@/lib/billing";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/pos";

function Row({
  label,
  value,
  className,
  children,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3 text-[13px]", className)}>
      <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">{label}</span>
      {children}
      <span className="tabular shrink-0 font-medium">{value}</span>
    </div>
  );
}

interface BillSummaryProps {
  order: Order;
  bill: BillBreakdown;
  paid: number;
  onToggleServiceCharge?: (on: boolean) => void;
  /** True when the bill has a payment, so the service charge cannot be changed */
  serviceChargeLocked?: boolean;
  onRemoveDiscount?: () => void;
  compact?: boolean;
}

export function BillSummary({ order, bill, paid, onToggleServiceCharge, serviceChargeLocked, onRemoveDiscount }: BillSummaryProps) {
  const due = Math.max(bill.total - paid, 0);
  const serviceChargePercent = useSettingsStore((s) => s.billing.serviceChargePercent);
  return (
    <div className="space-y-1.5">
      <Row label={`Subtotal (${bill.itemCount} items)`} value={formatINR(bill.subtotal)} />
      {bill.discount > 0 && order.discount && (
        <Row
          label={
            <>
              <span className="truncate">
                Discount {order.discount.kind === "percent" ? `${order.discount.value}%` : ""} · {order.discount.reason}
              </span>
              {onRemoveDiscount && (
                <button
                  type="button"
                  onClick={onRemoveDiscount}
                  aria-label="Remove discount"
                  className="grid size-5 shrink-0 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-destructive"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </>
          }
          value={<span className="text-available">−{formatINR(bill.discount)}</span>}
        />
      )}
      {order.type === "dine_in" && (
        <Row
          label={
            <label className="flex cursor-pointer items-center gap-2">
              {onToggleServiceCharge && (
                <Switch
                  size="sm"
                  checked={order.serviceCharge}
                  onCheckedChange={onToggleServiceCharge}
                  disabled={serviceChargeLocked}
                  aria-label="Apply service charge"
                />
              )}
              Service charge {serviceChargePercent}%
            </label>
          }
          value={order.serviceCharge ? formatINR(bill.serviceCharge) : "—"}
        />
      )}
      {bill.packingCharge > 0 && <Row label="Packing charge" value={formatINR(bill.packingCharge)} />}
      {bill.deliveryFee > 0 && <Row label="Delivery fee" value={formatINR(bill.deliveryFee)} />}
      {bill.taxes
        .filter((t) => !t.inclusive)
        .map((t) => (
          <div key={t.rate} className="space-y-1.5">
            <Row label={`CGST ${t.rate / 2}%`} value={formatINR(t.cgst)} />
            <Row label={`SGST ${t.rate / 2}%`} value={formatINR(t.sgst)} />
          </div>
        ))}
      {bill.includedTax > 0 && (
        <Row
          className="text-xs"
          label={<span className="text-xs">GST included in MRP items</span>}
          value={<span className="text-xs font-normal text-muted-foreground">{formatINR(bill.includedTax)}</span>}
        />
      )}
      {bill.roundOff !== 0 && (
        <Row label="Round off" value={`${bill.roundOff > 0 ? "+" : "−"}${formatINR(Math.abs(bill.roundOff))}`} />
      )}
      {paid > 0 && <Row label="Paid so far" value={<span className="text-available">−{formatINR(paid)}</span>} />}
      <div className="mt-2 flex items-end justify-between border-t border-dashed pt-2.5">
        <span className="text-sm font-semibold">{paid > 0 ? "Balance due" : "Grand total"}</span>
        <span className="tabular text-2xl font-bold tracking-tight">{formatINR(paid > 0 ? due : bill.total)}</span>
      </div>
    </div>
  );
}
