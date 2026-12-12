"use client";

import { useEffect, useRef, useState } from "react";
import {
  Banknote,
  CircleAlert,
  CircleCheck,
  CreditCard,
  Loader2,
  Printer,
  QrCode,
  RotateCw,
  Smartphone,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useSettingsStore } from "@/store/settings-store";
import { round2 } from "@/lib/billing";
import { uid } from "@/lib/cart";
import { formatINR, formatTime } from "@/lib/format";
import { isActiveOrder, orderBill, orderTypeLabel, paidAmount, settledPayments, unsentCount } from "@/lib/order";
import { cn } from "@/lib/utils";
import { usePosStore } from "@/store/pos-store";
import { useSessionStore } from "@/store/session-store";
import type { Order, Payment, PaymentMethod } from "@/types/pos";
import { usePosUi } from "../pos-ui-store";

type Phase = "idle" | "processing" | "awaiting_upi" | "failed" | "done";

const methods: { id: PaymentMethod; label: string; icon: typeof Banknote; hint: string }[] = [
  { id: "cash", label: "Cash", icon: Banknote, hint: "Change is calculated" },
  { id: "upi", label: "UPI", icon: Smartphone, hint: "GPay, PhonePe, Paytm" },
  { id: "card", label: "Card", icon: CreditCard, hint: "Debit or credit" },
];

const methodIcon: Record<PaymentMethod, typeof Banknote> = { cash: Banknote, upi: Smartphone, card: CreditCard };

const phaseBadge: Record<Phase, { label: string; className: string }> = {
  idle: { label: "Pending", className: "bg-muted text-muted-foreground" },
  awaiting_upi: { label: "Pending", className: "bg-occupied-soft text-occupied" },
  processing: { label: "Processing", className: "bg-reserved-soft text-reserved" },
  failed: { label: "Failed", className: "bg-urgent-soft text-urgent" },
  done: { label: "Paid", className: "bg-available-soft text-available" },
};

/** Works out which split part is next, based on what has been paid since the plan was made. */
function nextSplit(order: Order, total: number, paid: number) {
  const plan = order.splitPlan;
  if (!plan?.length) return null;
  const before = round2(total - plan.reduce((a, b) => a + b, 0));
  let progress = round2(paid - before);
  for (let i = 0; i < plan.length; i++) {
    if (progress < plan[i] - 0.009) return { index: i, count: plan.length, amount: round2(plan[i] - Math.max(progress, 0)) };
    progress = round2(progress - plan[i]);
  }
  return null;
}

/** Quick cash buttons: exact, then the next round notes above the amount. */
function cashSuggestions(amount: number): number[] {
  const out = new Set<number>([Math.ceil(amount)]);
  for (const step of [50, 100, 500]) out.add(Math.ceil(amount / step) * step);
  for (const note of [500, 1000, 2000]) if (note > amount) out.add(note);
  return [...out].filter((n) => n >= amount).sort((a, b) => a - b).slice(0, 5);
}

function PaymentFlow({ order }: { order: Order }) {
  const payments = usePosStore((s) => s.payments);
  const recordPayment = usePosStore((s) => s.recordPayment);
  const completeOrder = usePosStore((s) => s.completeOrder);
  const staff = useSessionStore((s) => s.staff);
  const billingConfig = useSettingsStore((s) => s.billing);
  const { close, open } = usePosUi();

  const bill = orderBill(order);
  const paid = paidAmount(payments, order.id);
  const due = round2(Math.max(bill.total - paid, 0));
  const split = nextSplit(order, bill.total, paid);
  const defaultAmount = split ? Math.min(split.amount, due) : due;

  const [phase, setPhase] = useState<Phase>(due <= 0 ? "done" : "idle");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [amountStr, setAmountStr] = useState(String(defaultAmount));
  const [tipStr, setTipStr] = useState("0");
  const [tenderedStr, setTenderedStr] = useState("");
  const [utr, setUtr] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [lastChange, setLastChange] = useState(0);
  const [finishing, setFinishing] = useState(false);
  const attemptId = useRef<string>(uid("pay"));
  const timer = useRef<number | null>(null);

  const amount = Number(amountStr) || 0;
  const tip = Number(tipStr) || 0;
  const charge = round2(amount + tip);
  const tendered = Number(tenderedStr) || 0;
  const change = round2(tendered - charge);
  const tenders = settledPayments(payments, order.id);
  const busy = phase === "processing";
  const setPaymentBusy = usePosUi((s) => s.setPaymentBusy);
  const setAwaitingUpi = usePosUi((s) => s.setAwaitingUpi);

  useEffect(() => {
    setPaymentBusy(busy);
  }, [busy, setPaymentBusy]);

  useEffect(() => {
    setAwaitingUpi(phase === "awaiting_upi");
  }, [phase, setAwaitingUpi]);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
      usePosUi.getState().setPaymentBusy(false);
      usePosUi.getState().setAwaitingUpi(false);
    },
    [],
  );

  function validate(): string | null {
    if (amount <= 0) return "Enter the amount to collect.";
    if (amount > due + 0.001) return `Amount cannot be more than the balance due (${formatINR(due)}).`;
    if (tip < 0) return "Tip cannot be negative.";
    if (tip > amount) return "Tip looks too high. Please check.";
    if (method === "cash" && tendered < charge) return `Cash received must be at least ${formatINR(charge)}.`;
    return null;
  }

  async function finishTender(status: Payment["status"], extra: Partial<Payment> = {}) {
    setPhase("processing");
    const payment: Payment = {
      id: attemptId.current,
      orderId: order.id,
      orderNumber: order.number,
      method,
      amount,
      tip,
      status,
      refundedAmount: 0,
      createdAt: new Date().toISOString(),
      cashier: staff.name,
      ...extra,
    };
    // API mode: the server records it first. When it refuses, its message is shown and nothing changes.
    if (!(await recordPayment(payment))) {
      setPhase("idle");
      return;
    }
    attemptId.current = uid("pay"); // a new attempt gets a new id

    if (status === "failed") {
      setPhase("failed");
      return;
    }
    const left = round2(due - amount);
    setLastChange(method === "cash" ? change : 0);
    if (left <= 0) {
      setPhase("done");
    } else {
      toast.success(`${formatINR(amount)} received by ${method.toUpperCase()}`, { description: `${formatINR(left)} still due` });
      setPhase("idle");
      // In a split, the next person pays their own share, not the whole balance.
      const nextPart = nextSplit(order, bill.total, round2(paid + amount));
      setAmountStr(String(nextPart ? Math.min(nextPart.amount, left) : left));
      setTipStr("0");
      setTenderedStr("");
      setUtr("");
    }
  }

  function submit() {
    if (busy) return;
    const err = validate();
    setError(err);
    if (err) return;

    if (method === "upi") {
      setPhase("awaiting_upi");
      return;
    }
    setPhase("processing");
    if (method === "cash") {
      timer.current = window.setTimeout(() => finishTender("paid", { tendered, change }), 400);
    } else {
      timer.current = window.setTimeout(() => {
        const auth = Math.floor(100000 + Math.random() * 900000);
        finishTender("paid", { reference: `VISA •• 4417 · AUTH ${auth}` });
      }, 1800);
    }
  }

  function confirmUpi(received: boolean) {
    if (busy) return;
    if (received && utr && !/^\d{12}$/.test(utr)) {
      setError("UPI reference (UTR) must be 12 digits, or leave it empty.");
      return;
    }
    setError(null);
    if (!received) {
      finishTender("failed", { reference: "UPI · not received" });
      return;
    }
    setPhase("processing");
    timer.current = window.setTimeout(() => finishTender("paid", { reference: utr ? `UPI ${utr}` : "UPI · confirmed by cashier" }), 600);
  }

  function cancelProcessing() {
    if (timer.current) window.clearTimeout(timer.current);
    setPhase("idle");
    toast.info("Card payment cancelled on terminal");
  }

  async function finish(printReceipt: boolean) {
    if (finishing) return;
    setFinishing(true);
    const ok = await completeOrder(order.id);
    setFinishing(false);
    if (!ok) return;
    toast.success(`Order #${order.number} completed`, { description: `${formatINR(bill.total)} paid` });
    if (printReceipt) open({ type: "print", kind: "receipt", orderId: order.id });
    else close();
  }

  const upiUri = `upi://pay?pa=${encodeURIComponent(billingConfig.upiVpa)}&pn=${encodeURIComponent(
    billingConfig.upiPayeeName,
  )}&am=${charge.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Order ${order.number}`)}`;

  /* ------------------------------- Done view ------------------------------- */
  if (phase === "done") {
    return (
      <div className="flex flex-col items-center px-6 py-8 text-center">
        <span className="grid size-16 place-items-center rounded-full bg-available-soft text-available">
          <CircleCheck className="size-9" />
        </span>
        <DialogTitle className="mt-4 text-xl font-semibold">Payment complete</DialogTitle>
        <DialogDescription className="mt-1 text-sm">
          Order #{order.number} · {formatINR(bill.total)} paid
        </DialogDescription>
        {lastChange > 0 && (
          <div className="mt-5 w-full max-w-xs rounded-xl border-2 border-available/40 bg-available-soft px-4 py-3">
            <p className="text-xs font-medium text-available uppercase">Return change</p>
            <p className="tabular text-3xl font-bold text-available">{formatINR(lastChange)}</p>
          </div>
        )}
        <ul className="mt-5 w-full max-w-sm divide-y rounded-lg border text-left text-sm">
          {tenders.map((p) => {
            const Icon = methodIcon[p.method];
            return (
              <li key={p.id} className="flex items-center gap-2 px-3 py-2">
                <Icon className="size-4 text-muted-foreground" />
                <span className="font-medium uppercase">{p.method}</span>
                {p.tip > 0 && <span className="text-xs text-muted-foreground">+ {formatINR(p.tip)} tip</span>}
                <span className="tabular ml-auto font-semibold">{formatINR(p.amount)}</span>
              </li>
            );
          })}
        </ul>
        <div className="mt-6 grid w-full max-w-sm grid-cols-2 gap-2">
          <Button variant="outline" size="lg" className="h-12" disabled={finishing} onClick={() => finish(false)}>
            Finish
          </Button>
          <Button variant="brand" size="lg" className="h-12" disabled={finishing} onClick={() => finish(true)} autoFocus>
            <Printer />
            Print receipt
          </Button>
        </div>
      </div>
    );
  }

  /* ------------------------------ Payment view ----------------------------- */
  return (
    <div className="grid md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      {/* Summary */}
      <div className="border-b bg-muted/40 p-5 md:border-r md:border-b-0">
        <div className="flex items-center justify-between gap-2">
          <DialogTitle className="text-base">Payment · #{order.number}</DialogTitle>
          <Badge className={phaseBadge[phase].className}>{phaseBadge[phase].label}</Badge>
        </div>
        <DialogDescription className="mt-0.5 text-xs">
          {orderTypeLabel[order.type]}
          {order.customer.name && ` · ${order.customer.name}`}
        </DialogDescription>

        <div className="mt-5">
          <p className="text-xs font-medium text-muted-foreground uppercase">Balance due</p>
          <p className="tabular text-4xl font-bold tracking-tight">{formatINR(due)}</p>
          <p className="tabular mt-1 text-xs text-muted-foreground">
            Bill total {formatINR(bill.total)} {paid > 0 && `· Paid ${formatINR(paid)}`}
          </p>
        </div>

        {split && (
          <div className="mt-4 rounded-lg border bg-card p-3">
            <p className="text-xs text-muted-foreground">Split bill</p>
            <div className="mt-2 flex gap-1">
              {Array.from({ length: split.count }, (_, i) => (
                <span
                  key={i}
                  className={cn("h-1.5 flex-1 rounded-full", i < split.index ? "bg-available" : i === split.index ? "bg-brand/50" : "bg-muted")}
                />
              ))}
            </div>
            <p className="mt-2 text-sm font-medium">
              Person {split.index + 1} of {split.count} · {formatINR(split.amount)}
            </p>
          </div>
        )}

        {tenders.length > 0 && (
          <div className="mt-4">
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">Received</p>
            <ul className="space-y-1 text-sm">
              {tenders.map((p) => {
                const Icon = methodIcon[p.method];
                return (
                  <li key={p.id} className="flex items-center gap-2">
                    <Icon className="size-3.5 text-muted-foreground" />
                    <span className="uppercase">{p.method}</span>
                    <span className="text-xs text-muted-foreground">{formatTime(new Date(p.createdAt))}</span>
                    <span className="tabular ml-auto font-medium">{formatINR(p.amount)}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {order.type === "dine_in" && unsentCount(order) > 0 && (
          <p className="mt-4 flex items-start gap-1.5 rounded-lg bg-occupied-soft p-2.5 text-xs text-occupied">
            <CircleAlert className="mt-px size-3.5 shrink-0" />
            {unsentCount(order)} item(s) have not been sent to the kitchen.
          </p>
        )}
      </div>

      {/* Tender */}
      <div className="space-y-4 p-5">
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Payment method">
          {methods.map((m) => {
            const Icon = m.icon;
            const on = method === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={phase !== "idle" && phase !== "failed"}
                onClick={() => {
                  setMethod(m.id);
                  setPhase("idle");
                  setError(null);
                }}
                className={cn(
                  "flex h-[72px] flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] transition-colors disabled:opacity-50",
                  on ? "border-brand bg-brand-soft text-brand-strong dark:text-brand" : "hover:border-input",
                )}
              >
                <Icon className="size-5" />
                <span className="text-sm font-semibold">{m.label}</span>
                <span className="text-[10px] text-muted-foreground">{m.hint}</span>
              </button>
            );
          })}
        </div>

        {phase === "awaiting_upi" ? (
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="rounded-xl border bg-white p-3">
              <QRCodeSVG value={upiUri} size={168} level="M" />
            </div>
            <div>
              <p className="tabular text-2xl font-bold">{formatINR(charge)}</p>
              <p className="text-xs text-muted-foreground">Scan with any UPI app · {billingConfig.upiVpa}</p>
            </div>
            <Input
              value={utr}
              onChange={(e) => setUtr(e.target.value.replace(/\D/g, "").slice(0, 12))}
              placeholder="UPI reference / UTR (optional)"
              inputMode="numeric"
              aria-label="UPI reference number"
              className="tabular h-10 max-w-xs text-center"
            />
            <div className="grid w-full grid-cols-2 gap-2">
              <Button variant="outline" size="lg" className="h-12 text-destructive" onClick={() => confirmUpi(false)}>
                Not received
              </Button>
              <Button variant="brand" size="lg" className="h-12" onClick={() => confirmUpi(true)}>
                <CircleCheck />
                Payment received
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">Check the payment on the guest&apos;s phone or your UPI app before confirming.</p>
          </div>
        ) : phase === "processing" ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center" aria-live="polite">
            <Loader2 className="size-10 animate-spin text-reserved" />
            <p className="text-base font-semibold">
              {method === "card" ? "Waiting for card terminal…" : "Recording payment…"}
            </p>
            {method === "card" && (
              <>
                <p className="text-sm text-muted-foreground">Ask the guest to tap, insert or swipe the card for {formatINR(charge)}.</p>
                <Button variant="ghost" onClick={cancelProcessing}>
                  Cancel on terminal
                </Button>
              </>
            )}
          </div>
        ) : (
          <>
            {phase === "failed" && (
              <div className="flex items-start gap-2 rounded-lg border border-urgent/30 bg-urgent-soft p-3 text-sm text-urgent">
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                <div>
                  <p className="font-semibold">Payment failed</p>
                  <p className="text-xs">Nothing was charged. Try again or choose another method.</p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1.5 text-sm font-medium">
                Amount to collect
                <Input
                  inputMode="decimal"
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value.replace(/[^\d.]/g, ""))}
                  className="tabular h-11 text-base font-semibold"
                />
              </label>
              <div className="grid gap-1.5 text-sm font-medium">
                Tip
                <div className="flex gap-1">
                  {[0, 5, 10].map((p) => {
                    const val = round2((amount * p) / 100);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setTipStr(String(Math.round(val)))}
                        className={cn(
                          "h-11 flex-1 rounded-lg border text-xs font-medium",
                          Number(tipStr) === Math.round(val) ? "border-brand bg-brand-soft" : "hover:border-input",
                        )}
                      >
                        {p === 0 ? "None" : `${p}%`}
                      </button>
                    );
                  })}
                  <Input
                    inputMode="decimal"
                    value={tipStr}
                    onChange={(e) => setTipStr(e.target.value.replace(/[^\d.]/g, ""))}
                    aria-label="Custom tip amount"
                    className="tabular h-11 w-16 px-2 text-center"
                  />
                </div>
              </div>
            </div>
            {amount < due && amount > 0 && (
              <p className="-mt-2 text-xs text-muted-foreground">
                Partial payment. {formatINR(round2(due - amount))} will stay due on this order.
              </p>
            )}

            {method === "cash" && (
              <div className="grid gap-2">
                <label htmlFor="cash-tendered" className="text-sm font-medium">
                  Cash received
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {cashSuggestions(charge).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setTenderedStr(String(n))}
                      className={cn(
                        "tabular h-10 min-w-16 rounded-lg border px-3 text-sm font-semibold",
                        tendered === n ? "border-brand bg-brand-soft" : "hover:border-input",
                      )}
                    >
                      {n === Math.ceil(charge) ? `Exact ${formatINR(n)}` : formatINR(n)}
                    </button>
                  ))}
                </div>
                <Input
                  id="cash-tendered"
                  inputMode="decimal"
                  value={tenderedStr}
                  onChange={(e) => setTenderedStr(e.target.value.replace(/[^\d.]/g, ""))}
                  placeholder="Enter amount received"
                  className="tabular h-11 text-base"
                />
                <div
                  className={cn(
                    "flex items-center justify-between rounded-lg px-3 py-2.5",
                    tenderedStr && change >= 0 ? "bg-available-soft text-available" : "bg-muted text-muted-foreground",
                  )}
                >
                  <span className="text-sm font-medium">Change to return</span>
                  <span className="tabular text-xl font-bold">{tenderedStr && change >= 0 ? formatINR(change) : "—"}</span>
                </div>
              </div>
            )}

            {method === "upi" && (
              <p className="flex items-center gap-2 rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">
                <QrCode className="size-4 shrink-0" />
                A UPI QR for {formatINR(charge)} will be shown to the guest.
              </p>
            )}
            {method === "card" && (
              <p className="flex items-center gap-2 rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">
                <CreditCard className="size-4 shrink-0" />
                {formatINR(charge)} will be sent to the card terminal.
              </p>
            )}

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}

            <Button variant="brand" className="h-14 w-full text-base font-semibold" onClick={submit} disabled={busy}>
              {phase === "failed" && <RotateCw />}
              {method === "cash" ? `Accept cash ${formatINR(charge)}` : method === "upi" ? `Show UPI QR · ${formatINR(charge)}` : `Charge card ${formatINR(charge)}`}
            </Button>
            {paid > 0 && (
              <p className="text-center text-[11px] text-muted-foreground">Closing this window keeps the balance due on the order.</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function PaymentDialog() {
  const dialog = usePosUi((s) => s.dialog);
  const close = usePosUi((s) => s.close);
  const busy = usePosUi((s) => s.paymentBusy);
  const awaitingUpi = usePosUi((s) => s.awaitingUpi);
  const order = usePosStore((s) => s.orders.find((o) => o.id === s.activeOrderId));
  const open = dialog?.type === "payment" && !!order;

  function onOpenChange(next: boolean) {
    if (next || busy) return;
    if (awaitingUpi) {
      // The guest may already be paying. The cashier must confirm one way or the other.
      toast.warning("Confirm the UPI payment first", { description: "Tap Payment received or Not received." });
      return;
    }
    // A fully paid order is completed when the window closes, so it never stays open by mistake.
    const s = usePosStore.getState();
    const current = s.orders.find((o) => o.id === s.activeOrderId);
    if (current && isActiveOrder(current) && current.lines.length > 0) {
      const total = orderBill(current).total;
      if (paidAmount(s.payments, current.id) >= total - 0.001) {
        void s.completeOrder(current.id).then((ok) => {
          if (ok) toast.success(`Order #${current.number} completed`, { description: `${formatINR(total)} paid` });
        });
      }
    }
    close();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-3xl"
        // Do not close by clicking outside while money is being handled.
        onInteractOutside={(e) => e.preventDefault()}
      >
        {open && order && <PaymentFlow key={order.id} order={order} />}
      </DialogContent>
    </Dialog>
  );
}
