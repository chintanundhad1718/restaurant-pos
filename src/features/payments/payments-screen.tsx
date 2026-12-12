"use client";

import { useMemo, useState } from "react";
import {
  Banknote,
  CreditCard,
  HandCoins,
  RotateCcw,
  Search,
  SearchX,
  Smartphone,
  Undo2,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { isApiEnabled } from "@/services/api-client";
import { PageHeader } from "@/components/common/page-header";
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
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { usePermission } from "@/hooks/use-permission";
import { round2 } from "@/lib/billing";
import { formatINR, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { usePosHydrated, usePosStore } from "@/store/pos-store";
import type { Payment, PaymentMethod, PaymentStatus } from "@/types/pos";

const methodMeta: Record<PaymentMethod, { label: string; icon: typeof Banknote }> = {
  cash: { label: "Cash", icon: Banknote },
  upi: { label: "UPI", icon: Smartphone },
  card: { label: "Card", icon: CreditCard },
};

const statusMeta: Record<PaymentStatus, { label: string; className: string }> = {
  pending: { label: "Pending", className: "bg-muted text-muted-foreground" },
  processing: { label: "Processing", className: "bg-reserved-soft text-reserved" },
  paid: { label: "Paid", className: "bg-available-soft text-available" },
  failed: { label: "Failed", className: "bg-urgent-soft text-urgent" },
  refunded: { label: "Refunded", className: "bg-billing-soft text-billing" },
  partially_refunded: { label: "Part refunded", className: "bg-billing-soft text-billing" },
};

const REFUND_REASONS = ["Wrong item served", "Quality complaint", "Charged twice", "Order cancelled", "Overcharged"];

function RefundForm({ payment, onDone }: { payment: Payment; onDone: () => void }) {
  const refundPayment = usePosStore((s) => s.refundPayment);
  const refundable = round2(payment.amount - payment.refundedAmount);
  const [amountStr, setAmountStr] = useState(String(refundable));
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [step, setStep] = useState<"form" | "confirm">("form");
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);

  const amount = Number(amountStr) || 0;
  const error =
    amount <= 0
      ? "Enter the refund amount."
      : amount > refundable + 0.001
        ? `You can refund up to ${formatINR(refundable)}.`
        : !reason
          ? "Choose a reason."
          : null;
  const fullReason = [reason, note.trim()].filter(Boolean).join(" · ");

  async function confirm() {
    if (pending) return;
    setPending(true);
    // Sample mode shows a short wait, like a real refund. API mode waits for the server.
    if (!isApiEnabled) await new Promise((r) => setTimeout(r, 700));
    if (!(await refundPayment(payment.id, amount, fullReason))) {
      setPending(false);
      return;
    }
    toast.success(`Refund of ${formatINR(amount)} recorded`, {
      description:
        payment.method === "cash" ? "Pay the guest from the cash drawer." : `Sent back to the guest's ${methodMeta[payment.method].label}.`,
    });
    onDone();
  }

  if (step === "confirm") {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Confirm refund</DialogTitle>
          <DialogDescription>This cannot be undone.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2 rounded-lg border p-4 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Order</span>
            <span className="font-medium">#{payment.orderNumber}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Refund to</span>
            <span className="font-medium">{payment.method === "cash" ? "Cash from drawer" : `Original ${methodMeta[payment.method].label}`}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Reason</span>
            <span className="max-w-[60%] text-right font-medium">{fullReason}</span>
          </div>
          <div className="flex justify-between border-t pt-2 text-base">
            <span className="font-semibold">Refund amount</span>
            <span className="tabular font-bold">{formatINR(amount)}</span>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" size="lg" onClick={() => setStep("form")} disabled={pending}>
            Back
          </Button>
          <Button size="lg" className="bg-destructive text-white hover:bg-destructive/90" onClick={confirm} disabled={pending}>
            {pending ? "Processing…" : `Refund ${formatINR(amount)}`}
          </Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setSubmitted(true);
        if (!error) setStep("confirm");
      }}
    >
      <DialogHeader>
        <DialogTitle>Refund payment</DialogTitle>
        <DialogDescription>
          Order #{payment.orderNumber} · {methodMeta[payment.method].label} {formatINR(payment.amount)}
          {payment.refundedAmount > 0 && ` · ${formatINR(payment.refundedAmount)} already refunded`}
        </DialogDescription>
      </DialogHeader>
      <label className="grid gap-1.5 text-sm font-medium">
        Refund amount
        <div className="flex gap-2">
          <Input
            inputMode="decimal"
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value.replace(/[^\d.]/g, ""))}
            className="tabular h-11 text-base"
            autoFocus
          />
          <Button type="button" variant="outline" className="h-11" onClick={() => setAmountStr(String(refundable))}>
            Full {formatINR(refundable)}
          </Button>
        </div>
      </label>
      <div className="grid gap-2">
        <p className="text-sm font-medium">Reason</p>
        <div className="flex flex-wrap gap-1.5">
          {REFUND_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setReason(r)}
              aria-pressed={reason === r}
              className={cn(
                "h-8 rounded-full border px-3 text-xs",
                reason === r ? "border-brand bg-brand-soft font-medium" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {r}
            </button>
          ))}
        </div>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Notes (optional)" rows={2} />
      </div>
      {submitted && error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" size="lg" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="brand" size="lg">
          Continue
        </Button>
      </DialogFooter>
    </form>
  );
}

export function PaymentsScreen() {
  const hydrated = usePosHydrated();
  if (!hydrated) {
    // Lists are sorted by time, so they render only in the browser after data loads.
    return (
      <div className="mx-auto w-full max-w-7xl space-y-5 p-4 sm:p-6" aria-busy="true" aria-label="Loading payments">
        <PageHeader title="Payments" description="Today's payments, failed attempts and refunds." />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-[92px] rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }
  return <PaymentsContent />;
}

function PaymentsContent() {
  const payments = usePosStore((s) => s.payments);
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState<"all" | PaymentMethod>("all");
  const [status, setStatus] = useState<"all" | PaymentStatus>("all");
  const [refunding, setRefunding] = useState<Payment | null>(null);
  // Staff without the refund permission still see the list, but get no Refund button.
  const mayRefund = usePermission().can("pos.refund");

  const settled = payments.filter((p) => p.status === "paid" || p.status === "partially_refunded" || p.status === "refunded");
  const sum = (list: Payment[]) => round2(list.reduce((s, p) => s + p.amount, 0));
  const refunds = round2(payments.reduce((s, p) => s + p.refundedAmount, 0));
  const tips = round2(settled.reduce((s, p) => s + p.tip, 0));

  const stats = [
    { label: "Net collected", value: sum(settled) - refunds, icon: Wallet, accent: "text-brand-strong dark:text-brand bg-brand-soft" },
    { label: "Cash", value: sum(settled.filter((p) => p.method === "cash")), icon: Banknote, accent: "text-available bg-available-soft" },
    { label: "UPI", value: sum(settled.filter((p) => p.method === "upi")), icon: Smartphone, accent: "text-reserved bg-reserved-soft" },
    { label: "Card", value: sum(settled.filter((p) => p.method === "card")), icon: CreditCard, accent: "text-billing bg-billing-soft" },
    { label: "Refunds", value: refunds, icon: RotateCcw, accent: "text-urgent bg-urgent-soft" },
    { label: "Tips", value: tips, icon: HandCoins, accent: "text-occupied bg-occupied-soft" },
  ];

  const q = query.trim().toLowerCase().replace(/^#/, "");
  const rows = useMemo(
    () =>
      payments
        .filter((p) => method === "all" || p.method === method)
        .filter((p) => status === "all" || p.status === status)
        .filter((p) => !q || String(p.orderNumber).includes(q) || (p.reference ?? "").toLowerCase().includes(q))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [payments, method, status, q],
  );

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 p-4 sm:p-6">
      <PageHeader title="Payments" description="Today's payments, failed attempts and refunds." />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="rounded-xl border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{s.label}</span>
                <span className={cn("grid size-8 place-items-center rounded-lg", s.accent)}>
                  <Icon className="size-4" />
                </span>
              </div>
              <p className="tabular mt-2 text-xl font-bold tracking-tight">{formatINR(s.value)}</p>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border bg-card shadow-xs">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search order # or reference"
              aria-label="Search payments"
              className="h-10 pl-9"
            />
          </div>
          <div className="flex gap-1 rounded-lg bg-muted p-1">
            {(["all", "cash", "upi", "card"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(m)}
                aria-pressed={method === m}
                className={cn(
                  "h-8 rounded-md px-3 text-xs font-medium text-muted-foreground",
                  method === m && "bg-card text-foreground shadow-sm",
                )}
              >
                {m === "all" ? "All methods" : methodMeta[m].label}
              </button>
            ))}
          </div>
          <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
            <SelectTrigger className="w-40 data-[size=default]:h-10" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="all">All statuses</SelectItem>
              {(Object.keys(statusMeta) as PaymentStatus[]).map((s) => (
                <SelectItem key={s} value={s}>
                  {statusMeta[s].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {rows.length === 0 ? (
          <div className="flex flex-col items-center px-4 py-16 text-center">
            <SearchX className="size-9 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium">No payments match these filters</p>
            <Button
              variant="link"
              onClick={() => {
                setQuery("");
                setMethod("all");
                setStatus("all");
              }}
            >
              Clear filters
            </Button>
          </div>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">Time</th>
                  <th className="px-4 py-2.5 font-medium">Order</th>
                  <th className="px-4 py-2.5 font-medium">Method</th>
                  <th className="px-4 py-2.5 font-medium">Reference</th>
                  <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Cashier</th>
                  <th className="px-4 py-2.5">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((p) => {
                  const M = methodMeta[p.method];
                  const canRefund = mayRefund && (p.status === "paid" || p.status === "partially_refunded") && p.refundedAmount < p.amount;
                  return (
                    <tr key={p.id} className="transition-colors hover:bg-muted/40">
                      <td className="tabular px-4 py-3 whitespace-nowrap text-muted-foreground" suppressHydrationWarning>
                        {formatTime(new Date(p.createdAt))}
                      </td>
                      <td className="px-4 py-3 font-semibold">#{p.orderNumber}</td>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-2">
                          <M.icon className="size-4 text-muted-foreground" />
                          {M.label}
                        </span>
                      </td>
                      <td className="max-w-[260px] truncate px-4 py-3 text-xs text-muted-foreground" title={p.reference}>
                        {p.method === "cash" && p.tendered !== undefined
                          ? `Tendered ${formatINR(p.tendered)} · Change ${formatINR(p.change ?? 0)}`
                          : (p.reference ?? "—")}
                      </td>
                      <td className="tabular px-4 py-3 text-right whitespace-nowrap">
                        <span className={cn("font-semibold", p.status === "failed" && "text-muted-foreground line-through")}>
                          {formatINR(p.amount)}
                        </span>
                        {p.tip > 0 && <span className="block text-[11px] text-muted-foreground">+ {formatINR(p.tip)} tip</span>}
                        {p.refundedAmount > 0 && (
                          <span className="block text-[11px] text-urgent">−{formatINR(p.refundedAmount)} refunded</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge className={statusMeta[p.status].className}>{statusMeta[p.status].label}</Badge>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{p.cashier}</td>
                      <td className="px-4 py-3 text-right">
                        {canRefund && (
                          <Button variant="outline" size="sm" onClick={() => setRefunding(p)}>
                            <Undo2 />
                            Refund
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog open={refunding !== null} onOpenChange={(o) => !o && setRefunding(null)}>
        <DialogContent className="sm:max-w-md">
          {refunding && <RefundForm key={refunding.id} payment={refunding} onDone={() => setRefunding(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
