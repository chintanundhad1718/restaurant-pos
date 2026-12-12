"use client";

import { useState } from "react";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatINR } from "@/lib/format";
import { orderBill, paidAmount } from "@/lib/order";
import { cn } from "@/lib/utils";
import { useActiveOrder, usePosStore } from "@/store/pos-store";
import { usePosUi } from "../pos-ui-store";
import { usePosActions } from "../use-pos-actions";
import { QtyStepper } from "./qty-stepper";

/** Splits an amount into n whole-rupee parts; the last part takes the remainder. */
function equalParts(amount: number, n: number): number[] {
  const each = Math.floor(amount / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? Math.round((amount - each * (n - 1)) * 100) / 100 : each));
}

/** Splits an amount by weights (item subtotals per guest), whole rupees, remainder on the last non-zero part. */
function weightedParts(amount: number, weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total === 0) return weights.map(() => 0);
  const parts = weights.map((w) => Math.floor((amount * w) / total));
  const lastIdx = weights.map((w, i) => (w > 0 ? i : -1)).filter((i) => i >= 0).at(-1) ?? 0;
  parts[lastIdx] = Math.round((amount - parts.reduce((a, b, i) => (i === lastIdx ? a : a + b), 0)) * 100) / 100;
  return parts;
}

function SplitForm() {
  const order = useActiveOrder();
  const payments = usePosStore((s) => s.payments);
  const setSplitPlan = usePosStore((s) => s.setSplitPlan);
  const close = usePosUi((s) => s.close);
  const actions = usePosActions();
  const [mode, setMode] = useState<"equal" | "items">("equal");
  const [people, setPeople] = useState(Math.max(2, Math.min(order?.guests ?? 2, 10)));
  const [assign, setAssign] = useState<Record<string, number>>({});

  if (!order) return null;
  const bill = orderBill(order);
  const due = Math.max(bill.total - paidAmount(payments, order.id), 0);

  const weights = Array.from({ length: people }, (_, p) =>
    order.lines.filter((l) => (assign[l.lineId] ?? 0) === p).reduce((s, l) => s + l.unitPrice * l.qty, 0),
  );
  const parts = mode === "equal" ? equalParts(due, people) : weightedParts(due, weights);
  const emptyGuests = mode === "items" ? weights.filter((w) => w === 0).length : 0;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Split bill</DialogTitle>
        <DialogDescription>
          Order #{order.number} · {formatINR(due)} to split. Each part is paid separately in the next step.
        </DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
        {(["equal", "items"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            aria-pressed={mode === m}
            className={cn("h-9 rounded-md text-sm font-medium text-muted-foreground", mode === m && "bg-card text-foreground shadow-sm")}
          >
            {m === "equal" ? "Split equally" : "Split by items"}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-medium">
          <Users className="size-4 text-muted-foreground" />
          Number of people
        </span>
        <QtyStepper value={people} min={2} max={10} onDecrement={() => setPeople((p) => p - 1)} onIncrement={() => setPeople((p) => p + 1)} />
      </div>

      {mode === "items" && (
        <div className="scrollbar-thin max-h-56 space-y-2 overflow-y-auto rounded-lg border p-2">
          {order.lines.map((l) => (
            <div key={l.lineId} className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">
                  {l.qty} × {l.name}
                </p>
                <p className="tabular text-xs text-muted-foreground">{formatINR(l.unitPrice * l.qty)}</p>
              </div>
              <div className="flex gap-1">
                {Array.from({ length: people }, (_, p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setAssign((a) => ({ ...a, [l.lineId]: p }))}
                    aria-label={`Assign ${l.name} to person ${p + 1}`}
                    aria-pressed={(assign[l.lineId] ?? 0) === p}
                    className={cn(
                      "tabular size-8 rounded-md border text-xs font-semibold",
                      (assign[l.lineId] ?? 0) === p ? "border-navy bg-navy text-white dark:border-brand dark:bg-brand dark:text-brand-foreground" : "text-muted-foreground",
                    )}
                  >
                    {p + 1}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {parts.map((amt, i) => (
          <div key={i} className={cn("rounded-lg border p-2.5", amt === 0 && "opacity-50")}>
            <p className="text-xs text-muted-foreground">Person {i + 1}</p>
            <p className="tabular text-base font-semibold">{formatINR(amt)}</p>
          </div>
        ))}
      </div>
      {mode === "items" && (
        <p className="text-xs text-muted-foreground">
          Taxes and charges are shared in proportion to each person&apos;s items.
          {emptyGuests > 0 && ` ${emptyGuests} person(s) have no items and will be skipped.`}
        </p>
      )}

      <DialogFooter>
        {order.splitPlan && (
          <Button
            variant="ghost"
            size="lg"
            className="mr-auto"
            onClick={() => {
              setSplitPlan(undefined);
              close();
            }}
          >
            Remove split
          </Button>
        )}
        <Button variant="outline" size="lg" onClick={close}>
          Cancel
        </Button>
        <Button
          variant="brand"
          size="lg"
          disabled={due <= 0}
          onClick={() => {
            const previous = order.splitPlan;
            setSplitPlan(parts.filter((p) => p > 0));
            // Same checks as the Pay button (shift, delivery details). On failure keep the old plan.
            if (!actions.pay()) {
              setSplitPlan(previous);
              close();
            }
          }}
        >
          Continue to payment
        </Button>
      </DialogFooter>
    </>
  );
}

export function SplitBillDialog() {
  const dialog = usePosUi((s) => s.dialog);
  const close = usePosUi((s) => s.close);
  const open = dialog?.type === "split";
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-lg">{open && <SplitForm />}</DialogContent>
    </Dialog>
  );
}
