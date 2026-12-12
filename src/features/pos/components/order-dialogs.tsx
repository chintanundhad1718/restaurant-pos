"use client";

import { useState } from "react";
import { ArrowRight, CalendarClock, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useSettingsStore, useFloors } from "@/store/settings-store";
import { discountAmount } from "@/lib/billing";
import { formatINR, formatTime } from "@/lib/format";
import { isActiveOrder, orderBill } from "@/lib/order";
import { cn } from "@/lib/utils";
import { useActiveOrder, usePosStore } from "@/store/pos-store";
import type { Discount } from "@/types/pos";
import { usePosUi } from "../pos-ui-store";
import { QtyStepper } from "./qty-stepper";

function useDialog(type: string) {
  const dialog = usePosUi((s) => s.dialog);
  const close = usePosUi((s) => s.close);
  return { open: dialog?.type === type, dialog, close };
}

/* --------------------------------- Guests ---------------------------------- */

function GuestsForm() {
  const floors = useFloors();
  const { dialog, close } = useDialog("guests");
  const tables = usePosStore((s) => s.tables);
  const openTable = usePosStore((s) => s.openTable);
  const setGuests = usePosStore((s) => s.setGuests);
  const order = useActiveOrder();
  const setTablesOpen = usePosUi((s) => s.setTablesOpen);

  const d = dialog?.type === "guests" ? dialog : null;
  const table = tables.find((t) => t.id === d?.tableId);
  const initial =
    d?.mode === "edit" ? (order?.guests ?? 2) : Math.min(table?.reservation?.guests ?? 2, table?.capacity ?? 2);
  const [guests, setG] = useState(initial);

  if (!d || !table) return null;
  const over = guests > table.capacity;

  function confirm() {
    if (!d || !table) return;
    if (d.mode === "new") {
      openTable(table.id, guests);
      setTablesOpen(false);
      toast.success(`Table ${table.name} opened for ${guests} guest${guests > 1 ? "s" : ""}`);
    } else {
      setGuests(guests);
    }
    close();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {d.mode === "new" ? `Seat guests at ${table.name}` : `Guests at ${table.name}`}
        </DialogTitle>
        <DialogDescription>
          {table.capacity} seats · {floors.find((f) => f.id === table.floorId)?.name}
        </DialogDescription>
      </DialogHeader>

      {d.mode === "new" && table.reservation && (
        <div className="flex items-start gap-2.5 rounded-lg border border-reserved/30 bg-reserved-soft p-3 text-sm">
          <CalendarClock className="mt-0.5 size-4 shrink-0 text-reserved" />
          <p>
            Reserved for <strong>{table.reservation.name}</strong> ({table.reservation.guests} guests) at{" "}
            {formatTime(new Date(table.reservation.time))}. Seat only if this is the reservation or the table will be free in time.
          </p>
        </div>
      )}

      <div className="grid grid-cols-6 gap-2">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setG(n)}
            aria-pressed={guests === n}
            className={cn(
              "tabular h-12 rounded-lg border-[1.5px] text-base font-semibold transition-colors",
              guests === n ? "border-brand bg-brand-soft text-brand-strong dark:text-brand" : "hover:border-input",
              n > table.capacity && guests !== n && "text-muted-foreground",
            )}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          <Users className="size-4" />
          More guests
        </span>
        <QtyStepper value={guests} min={1} max={40} onDecrement={() => setG((g) => g - 1)} onIncrement={() => setG((g) => g + 1)} />
      </div>
      {over && (
        <p className="text-xs text-occupied">
          {guests} guests is more than the {table.capacity} seats at this table. Consider a bigger table or merging tables.
        </p>
      )}

      <DialogFooter>
        <Button variant="outline" size="lg" onClick={close}>
          Cancel
        </Button>
        <Button variant="brand" size="lg" onClick={confirm}>
          {d.mode === "new" ? "Open table" : "Update"}
        </Button>
      </DialogFooter>
    </>
  );
}

export function GuestsDialog() {
  const { open, dialog, close } = useDialog("guests");
  const key = dialog?.type === "guests" ? `${dialog.tableId}-${dialog.mode}` : "x";
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-md">{open && <GuestsForm key={key} />}</DialogContent>
    </Dialog>
  );
}

/* -------------------------------- Discount --------------------------------- */

const DISCOUNT_REASONS = ["Regular guest", "Staff meal", "Service recovery", "Festive offer", "Manager approved"];

function DiscountForm() {
  const order = useActiveOrder();
  const setDiscount = usePosStore((s) => s.setDiscount);
  const close = usePosUi((s) => s.close);
  const [kind, setKind] = useState<Discount["kind"]>(order?.discount?.kind ?? "percent");
  const [value, setValue] = useState(order?.discount ? String(order.discount.value) : "");
  const [reason, setReason] = useState(order?.discount?.reason ?? "");
  const [submitted, setSubmitted] = useState(false);
  const maxDiscountPercent = useSettingsStore((s) => s.billing.maxDiscountPercent);

  if (!order) return null;
  const subtotal = orderBill({ ...order, discount: undefined }).subtotal;
  const num = Number(value);

  let error: string | null = null;
  if (value.trim() === "" || Number.isNaN(num) || num <= 0) error = "Enter a discount value greater than 0.";
  else if (kind === "percent" && num > maxDiscountPercent)
    error = `Cashiers can give up to ${maxDiscountPercent}%. Ask a manager for more.`;
  else if (kind === "flat" && num > subtotal) error = `Discount cannot be more than the subtotal (${formatINR(subtotal)}).`;
  // A flat amount follows the same cashier limit as a percent discount.
  else if (kind === "flat" && (subtotal <= 0 || (num / subtotal) * 100 > maxDiscountPercent + 0.001))
    error = `Cashiers can give up to ${maxDiscountPercent}% (${formatINR(Math.floor((subtotal * maxDiscountPercent) / 100))} on this bill). Ask a manager for more.`;
  else if (!reason.trim()) error = "Choose or type a reason.";

  const amount = error ? 0 : discountAmount({ kind, value: num, reason }, subtotal);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (error) return;
    setDiscount({ kind, value: num, reason: reason.trim() });
    toast.success(`Discount of ${formatINR(amount)} applied`);
    close();
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Apply discount</DialogTitle>
        <DialogDescription>Applied before tax on the subtotal of {formatINR(subtotal)}.</DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
        {(["percent", "flat"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            aria-pressed={kind === k}
            className={cn("h-9 rounded-md text-sm font-medium text-muted-foreground", kind === k && "bg-card text-foreground shadow-sm")}
          >
            {k === "percent" ? "Percent (%)" : "Flat amount (₹)"}
          </button>
        ))}
      </div>

      <div className="grid gap-2">
        {kind === "percent" && (
          <div className="grid grid-cols-5 gap-1.5">
            {[5, 10, 15, 20, 25].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setValue(String(p))}
                className={cn(
                  "h-10 rounded-lg border text-sm font-semibold",
                  value === String(p) ? "border-brand bg-brand-soft" : "hover:border-input",
                )}
              >
                {p}%
              </button>
            ))}
          </div>
        )}
        <Input
          autoFocus
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^\d.]/g, ""))}
          placeholder={kind === "percent" ? "Custom %" : "Amount in ₹"}
          aria-label="Discount value"
          aria-invalid={submitted && !!error && !error.includes("reason") ? true : undefined}
          className="tabular h-11 text-base"
        />
      </div>

      <div className="grid gap-2">
        <p className="text-sm font-medium">Reason</p>
        <div className="flex flex-wrap gap-1.5">
          {DISCOUNT_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setReason(r)}
              className={cn(
                "h-8 rounded-full border px-3 text-xs",
                reason === r ? "border-brand bg-brand-soft font-medium" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {r}
            </button>
          ))}
        </div>
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Or type a reason" aria-label="Discount reason" />
      </div>

      <div className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2.5 text-sm">
        <span className="text-muted-foreground">Discount amount</span>
        <span className="tabular font-semibold text-available">−{formatINR(amount)}</span>
      </div>
      {submitted && error && (
        <p role="alert" className="-mt-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <DialogFooter>
        {order.discount && (
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="mr-auto text-destructive"
            onClick={() => {
              setDiscount(undefined);
              close();
            }}
          >
            Remove discount
          </Button>
        )}
        <Button type="button" variant="outline" size="lg" onClick={close}>
          Cancel
        </Button>
        <Button type="submit" variant="brand" size="lg">
          Apply
        </Button>
      </DialogFooter>
    </form>
  );
}

export function DiscountDialog() {
  const { open, close } = useDialog("discount");
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-md">{open && <DiscountForm />}</DialogContent>
    </Dialog>
  );
}

/* -------------------------------- Transfer --------------------------------- */

function TransferForm() {
  const floors = useFloors();
  const order = useActiveOrder();
  const tables = usePosStore((s) => s.tables);
  const orders = usePosStore((s) => s.orders);
  const transferTable = usePosStore((s) => s.transferTable);
  const close = usePosUi((s) => s.close);
  const [target, setTarget] = useState<string | null>(null);

  if (!order) return null;
  const busy = new Set(orders.filter((o) => isActiveOrder(o) && o.tableId).map((o) => o.tableId));
  const from = tables.find((t) => t.id === order.tableId);

  return (
    <>
      <DialogHeader>
        <DialogTitle>Transfer table</DialogTitle>
        <DialogDescription>
          Move order #{order.number} from table {from?.name} to a free table. KOTs and items move with it.
        </DialogDescription>
      </DialogHeader>
      <div className="scrollbar-thin max-h-[50vh] space-y-4 overflow-y-auto">
        {floors.map((f) => {
          const free = tables.filter((t) => t.floorId === f.id && !busy.has(t.id));
          return (
            <section key={f.id}>
              <h3 className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">{f.name}</h3>
              {free.length === 0 ? (
                <p className="text-xs text-muted-foreground">No free tables</p>
              ) : (
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                  {free.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTarget(t.id)}
                      aria-pressed={target === t.id}
                      className={cn(
                        "flex h-16 flex-col items-center justify-center rounded-lg border-[1.5px] transition-colors",
                        target === t.id ? "border-brand bg-brand-soft" : "border-available/30 hover:border-available/60",
                      )}
                    >
                      <span className="font-bold">{t.name}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {t.capacity} seats{t.reservation ? " · Rsvd" : ""}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
      <DialogFooter>
        <Button variant="outline" size="lg" onClick={close}>
          Cancel
        </Button>
        <Button
          variant="brand"
          size="lg"
          disabled={!target}
          onClick={() => {
            if (!target) return;
            transferTable(target);
            toast.success(`Order #${order.number} moved`, {
              description: `Table ${from?.name} → ${tables.find((t) => t.id === target)?.name}`,
            });
            close();
          }}
        >
          Transfer
          <ArrowRight />
        </Button>
      </DialogFooter>
    </>
  );
}

export function TransferDialog() {
  const { open, close } = useDialog("transfer");
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-lg">{open && <TransferForm />}</DialogContent>
    </Dialog>
  );
}

/* --------------------------------- Cancel ---------------------------------- */

const CANCEL_REASONS = ["Guest left", "Ordered by mistake", "Long wait time", "Item not available", "Duplicate order"];

function CancelForm() {
  const order = useActiveOrder();
  const cancelOrder = usePosStore((s) => s.cancelOrder);
  const close = usePosUi((s) => s.close);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);

  if (!order) return null;
  const sent = order.kots.length > 0;
  const finalReason = [reason, details.trim()].filter(Boolean).join(" · ");

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setSubmitted(true);
        if (!reason || pending) return;
        setPending(true);
        const ok = await cancelOrder(finalReason);
        setPending(false);
        if (!ok) return;
        toast.success(`Order #${order.number} cancelled`, { description: finalReason });
        close();
      }}
    >
      <DialogHeader>
        <DialogTitle>Cancel order #{order.number}?</DialogTitle>
        <DialogDescription>
          {sent
            ? "Items from this order were already sent to the kitchen. The kitchen will be told to stop. This cannot be undone."
            : "The order will be removed from active orders. This cannot be undone."}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap gap-1.5">
        {CANCEL_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setReason(r)}
            aria-pressed={reason === r}
            className={cn(
              "h-9 rounded-full border px-3 text-sm",
              reason === r ? "border-destructive bg-destructive/10 font-medium text-destructive" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {r}
          </button>
        ))}
      </div>
      <Textarea value={details} onChange={(e) => setDetails(e.target.value)} placeholder="More details (optional)" rows={2} />
      {submitted && !reason && (
        <p role="alert" className="-mt-2 text-xs text-destructive">
          Choose a reason to cancel.
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" size="lg" onClick={close}>
          Keep order
        </Button>
        <Button type="submit" size="lg" disabled={pending} className="bg-destructive text-white hover:bg-destructive/90">
          Cancel order
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CancelOrderDialog() {
  const { open, close } = useDialog("cancel");
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-md">{open && <CancelForm />}</DialogContent>
    </Dialog>
  );
}
