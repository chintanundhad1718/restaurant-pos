"use client";

import { useState } from "react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useFloors } from "@/store/settings-store";
import { QtyStepper } from "@/features/pos/components/qty-stepper";
import { normalisePhone } from "@/features/pos/validation";
import { formatINR, formatTime } from "@/lib/format";
import { isActiveOrder, orderBill } from "@/lib/order";
import { cn } from "@/lib/utils";
import { mergeBlocker, usePosStore } from "@/store/pos-store";
import type { DiningTable, Order } from "@/types/pos";

/* ------------------------------- Pick a table ------------------------------ */

interface PickTableDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "transfer" | "merge";
  table: DiningTable;
  order: Order;
}

/** Transfer: choose a free table. Merge: choose another occupied table whose order joins this one. */
export function PickTableDialog({ open, onOpenChange, mode, table, order }: PickTableDialogProps) {
  const floors = useFloors();
  const tables = usePosStore((s) => s.tables);
  const orders = usePosStore((s) => s.orders);
  const payments = usePosStore((s) => s.payments);
  const transferOrder = usePosStore((s) => s.transferOrder);
  const mergeOrders = usePosStore((s) => s.mergeOrders);
  const [target, setTarget] = useState<string | null>(null);

  const orderByTable = new Map(orders.filter((o) => isActiveOrder(o) && o.tableId).map((o) => [o.tableId as string, o]));
  // For a merge, both bills must be plain: no payment, discount or split.
  const targetBlock = mode === "merge" ? mergeBlocker(order, payments) : null;
  const candidates = tables.filter((t) => {
    if (t.id === table.id) return false;
    const o = orderByTable.get(t.id);
    if (mode === "transfer") return !o;
    return !!o;
  });
  const blockOf = (t: DiningTable) => {
    const o = orderByTable.get(t.id);
    return mode === "merge" && o ? mergeBlocker(o, payments) : null;
  };

  function confirm() {
    const to = tables.find((t) => t.id === target);
    if (!to) return;
    if (mode === "transfer") {
      transferOrder(order.id, to.id);
      toast.success(`Order #${order.number} moved`, { description: `Table ${table.name} → ${to.name}` });
    } else {
      const source = orderByTable.get(to.id);
      if (!source) return;
      mergeOrders(order.id, source.id);
      toast.success(`Tables ${table.name} and ${to.name} merged`, {
        description: `Order #${source.number} was added to order #${order.number}`,
      });
    }
    setTarget(null);
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setTarget(null);
        onOpenChange(o);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "transfer" ? `Transfer table ${table.name}` : `Merge into table ${table.name}`}</DialogTitle>
          <DialogDescription>
            {mode === "transfer"
              ? `Move order #${order.number} with its items and KOTs to a free table.`
              : `Pick an occupied table. Its items, KOTs and guests join order #${order.number}, and its own order is closed.`}
          </DialogDescription>
        </DialogHeader>
        {targetBlock && (
          <p role="alert" className="rounded-lg bg-urgent-soft px-3 py-2 text-sm text-urgent">
            Order #{order.number} {targetBlock}. Remove it before merging, so each bill stays correct.
          </p>
        )}
        <div className="scrollbar-thin max-h-[50vh] space-y-4 overflow-y-auto">
          {floors.map((f) => {
            const list = candidates.filter((t) => t.floorId === f.id);
            return (
              <section key={f.id}>
                <h3 className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">{f.name}</h3>
                {list.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{mode === "transfer" ? "No free tables" : "No other occupied tables"}</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {list.map((t) => {
                      const o = orderByTable.get(t.id);
                      const blocked = blockOf(t);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTarget(t.id)}
                          disabled={!!blocked || !!targetBlock}
                          title={blocked ? `Order #${o?.number} ${blocked}. Remove it before merging.` : undefined}
                          aria-pressed={target === t.id}
                          className={cn(
                            "flex h-16 flex-col items-center justify-center rounded-lg border-[1.5px] transition-colors disabled:cursor-not-allowed disabled:opacity-45",
                            target === t.id ? "border-brand bg-brand-soft" : "hover:border-input",
                          )}
                        >
                          <span className="font-bold">{t.name}</span>
                          <span className="tabular text-[11px] text-muted-foreground">
                            {blocked
                              ? blocked.replace("has a ", "")
                              : o
                                ? `#${o.number} · ${formatINR(orderBill(o).total)}`
                                : `${t.capacity} seats${t.reservation ? " · Rsvd" : ""}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
        <DialogFooter>
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="brand" size="lg" disabled={!target} onClick={confirm}>
            {mode === "transfer" ? "Transfer" : "Merge tables"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------- Reservation ------------------------------ */

/** 15-minute slots from the next quarter hour until 11:30 pm today. */
function timeSlots(): Date[] {
  const slots: Date[] = [];
  const d = new Date();
  d.setSeconds(0, 0);
  d.setMinutes(Math.ceil((d.getMinutes() + 1) / 15) * 15);
  const end = new Date();
  end.setHours(23, 30, 0, 0);
  while (d <= end) {
    slots.push(new Date(d));
    d.setMinutes(d.getMinutes() + 15);
  }
  return slots;
}

export function ReservationDialog({
  open,
  onOpenChange,
  table,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  table: DiningTable;
}) {
  const setReservation = usePosStore((s) => s.setReservation);
  const existing = table.reservation;
  const slots = timeSlots();
  const [name, setName] = useState(existing?.name ?? "");
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [guests, setGuests] = useState(existing?.guests ?? Math.min(2, table.capacity));
  const [time, setTime] = useState(existing?.time ?? slots[0]?.toISOString() ?? "");
  const [submitted, setSubmitted] = useState(false);

  const digits = normalisePhone(phone);
  const errors = {
    name: name.trim().length < 2 ? "Enter the guest's name." : null,
    phone: !/^[6-9]\d{9}$/.test(digits) ? "Enter a valid 10-digit mobile number." : null,
    time: !time ? "No time slots left today." : null,
  };
  const invalid = Object.values(errors).some(Boolean);

  // Keep the existing time selectable even if it is now in the past.
  const options = existing && !slots.some((s) => s.toISOString() === existing.time) ? [new Date(existing.time), ...slots] : slots;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(true);
            if (invalid) return;
            setReservation(table.id, { name: name.trim(), phone: digits.replace(/(\d{5})(\d{5})/, "$1 $2"), guests, time });
            toast.success(`Table ${table.name} reserved`, { description: `${name.trim()} · ${guests} guests · ${formatTime(new Date(time))}` });
            onOpenChange(false);
          }}
        >
          <DialogHeader>
            <DialogTitle>{existing ? "Edit reservation" : "Reserve table"} {table.name}</DialogTitle>
            <DialogDescription>{table.capacity} seats · today</DialogDescription>
          </DialogHeader>
          <label className="grid gap-1.5 text-sm font-medium">
            Guest name
            <Input value={name} onChange={(e) => setName(e.target.value)} aria-invalid={submitted && !!errors.name ? true : undefined} autoFocus />
            {submitted && errors.name && <span className="text-xs font-normal text-destructive">{errors.name}</span>}
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Mobile number
            <Input
              value={phone}
              inputMode="tel"
              onChange={(e) => setPhone(e.target.value.replace(/[^\d+\s]/g, "").slice(0, 15))}
              aria-invalid={submitted && !!errors.phone ? true : undefined}
              className="tabular"
            />
            {submitted && errors.phone && <span className="text-xs font-normal text-destructive">{errors.phone}</span>}
          </label>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5 text-sm font-medium">
              Guests
              <QtyStepper value={guests} min={1} max={30} onDecrement={() => setGuests((g) => g - 1)} onIncrement={() => setGuests((g) => g + 1)} className="w-fit" />
            </div>
            <div className="grid gap-1.5 text-sm font-medium">
              Time
              <Select value={time} onValueChange={setTime} disabled={options.length === 0}>
                <SelectTrigger className="w-full data-[size=default]:h-9" aria-label="Reservation time">
                  <SelectValue placeholder="No slots" />
                </SelectTrigger>
                <SelectContent position="popper" className="max-h-64">
                  {options.map((s) => (
                    <SelectItem key={s.toISOString()} value={s.toISOString()}>
                      {formatTime(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {guests > table.capacity && (
            <p className="text-xs text-occupied">
              {guests} guests is more than the {table.capacity} seats. Consider a bigger table or merging tables.
            </p>
          )}
          {submitted && errors.time && <p className="text-xs text-destructive">{errors.time}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" size="lg">
              {existing ? "Save changes" : "Reserve"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
