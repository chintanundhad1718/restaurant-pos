"use client";

import { useState } from "react";
import {
  ArrowRightLeft,
  Ban,
  Bike,
  ChefHat,
  CircleCheck,
  MoreVertical,
  Pencil,
  Percent,
  Printer,
  Receipt,
  Save,
  ShoppingBag,
  ShoppingCart,
  Split,
  StickyNote,
  Trash2,
  Users,
  PauseCircle,
  Eraser,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Kbd } from "@/components/common/kbd";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useMenuStore } from "@/store/menu-store";
import { waiters } from "@/data/staff";
import { usePermission } from "@/hooks/use-permission";
import { formatINR, formatTime } from "@/lib/format";
import { channelLabel, orderBill, orderTypeLabel, paidAmount, unsentCount } from "@/lib/order";
import { cn } from "@/lib/utils";
import { useActiveOrder, usePosStore } from "@/store/pos-store";
import type { CartLine, DeliveryChannel, Order } from "@/types/pos";
import { usePosUi } from "../pos-ui-store";
import { usePosActions } from "../use-pos-actions";
import { validateCustomer } from "../validation";
import { BillSummary } from "./bill-summary";
import { DietMark } from "./diet-mark";
import { QtyStepper } from "./qty-stepper";

/* ------------------------------ Customer fields ----------------------------- */

function CustomerFields({ order }: { order: Order }) {
  const setCustomer = usePosStore((s) => s.setCustomer);
  const setChannel = usePosStore((s) => s.setChannel);
  const showErrors = usePosUi((s) => s.showCustomerErrors);
  const errors = showErrors ? validateCustomer(order) : {};
  const isDelivery = order.type === "delivery";

  return (
    <div className="space-y-2 border-b px-4 py-3">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Input
            value={order.customer.name}
            onChange={(e) => setCustomer({ name: e.target.value })}
            placeholder={isDelivery ? "Customer name *" : "Customer name"}
            aria-label="Customer name"
            aria-invalid={errors.name ? true : undefined}
            className="h-9"
          />
        </div>
        <div>
          <Input
            value={order.customer.phone}
            onChange={(e) => setCustomer({ phone: e.target.value.replace(/[^\d+\s]/g, "").slice(0, 15) })}
            placeholder={isDelivery ? "Mobile *" : "Mobile"}
            inputMode="tel"
            aria-label="Customer mobile number"
            aria-invalid={errors.phone ? true : undefined}
            className="tabular h-9"
          />
        </div>
      </div>
      {isDelivery && (
        <>
          <div className="flex gap-1">
            {(Object.keys(channelLabel) as DeliveryChannel[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setChannel(c)}
                aria-pressed={order.channel === c}
                className={cn(
                  "h-8 flex-1 rounded-md border text-xs font-medium transition-colors",
                  order.channel === c ? "border-navy bg-navy text-white dark:border-brand dark:bg-brand dark:text-brand-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {channelLabel[c]}
              </button>
            ))}
          </div>
          {order.channel === "direct" && (
            <Textarea
              value={order.customer.address}
              onChange={(e) => setCustomer({ address: e.target.value })}
              placeholder="Delivery address *"
              aria-label="Delivery address"
              aria-invalid={errors.address ? true : undefined}
              rows={2}
              className="min-h-0 text-sm"
            />
          )}
        </>
      )}
      {Object.values(errors).length > 0 && (
        <p role="alert" className="text-xs text-destructive">
          {Object.values(errors)[0]}
        </p>
      )}
    </div>
  );
}

/* --------------------------------- Line row -------------------------------- */

/** Shown on controls that would lower a bill that already has a payment. */
const LOCKED_HINT = "Bill has a payment. Refund it to remove items.";

function LineRow({
  line,
  locked,
  onVoid,
}: {
  line: CartLine;
  /** True when the order has a payment: items can be added but not lowered or removed. */
  locked: boolean;
  onVoid: (line: CartLine, toQty: number) => void;
}) {
  const setQty = usePosStore((s) => s.setQty);
  const openDialog = usePosUi((s) => s.open);
  const unsent = line.qty - line.sentQty;
  const item = useMenuStore((s) => s.items.find((i) => i.id === line.itemId));

  function change(next: number) {
    if (next < line.sentQty) onVoid(line, next);
    else setQty(line.lineId, next);
  }

  const details = [line.variant?.name, ...line.addons.map((a) => a.name)].filter(Boolean).join(" · ");

  return (
    <li className="group/line px-4 py-3">
      <div className="flex items-start gap-2">
        <DietMark diet={line.diet} className="mt-[3px]" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm leading-snug font-medium">{line.name}</p>
            <p className="tabular shrink-0 text-sm font-semibold">{formatINR(line.unitPrice * line.qty)}</p>
          </div>
          {details && <p className="mt-0.5 text-xs text-muted-foreground">{details}</p>}
          {line.note && (
            <p className="mt-1 flex items-start gap-1 text-xs text-occupied">
              <StickyNote className="mt-px size-3 shrink-0" />
              {line.note}
            </p>
          )}
          <div className="mt-2 flex items-center gap-2">
            <QtyStepper
              size="sm"
              value={line.qty}
              trashAtOne
              decrementDisabled={locked}
              label={`${line.name} quantity`}
              onDecrement={() => change(line.qty - 1)}
              onIncrement={() => change(line.qty + 1)}
            />
            <span className="tabular text-[11px] text-muted-foreground">× {formatINR(line.unitPrice)}</span>
            <span className="ml-auto flex items-center gap-1">
              {line.sentQty > 0 && (
                <Badge variant="secondary" className="gap-1 bg-available-soft text-available">
                  <ChefHat />
                  {unsent > 0 ? `${line.sentQty} sent` : "Sent"}
                </Badge>
              )}
              {unsent > 0 && line.sentQty > 0 && <Badge className="bg-urgent text-white">{unsent} new</Badge>}
              {line.sentQty === 0 && item && !locked && (
                <button
                  type="button"
                  onClick={() => openDialog({ type: "options", item, lineId: line.lineId })}
                  aria-label={`Edit ${line.name}`}
                  className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <Pencil className="size-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => change(0)}
                disabled={locked}
                title={locked ? LOCKED_HINT : undefined}
                aria-label={`Remove ${line.name}`}
                className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:pointer-events-none disabled:opacity-40"
              >
                <Trash2 className="size-3.5" />
              </button>
            </span>
          </div>
        </div>
      </div>
    </li>
  );
}

/* ------------------------------- Action button ------------------------------ */

function ActionButton({
  icon: Icon,
  label,
  shortcut,
  onClick,
  disabled,
  disabledReason,
  destructive,
}: {
  icon: typeof Save;
  label: string;
  shortcut?: string;
  onClick: () => void;
  disabled?: boolean;
  disabledReason?: string;
  destructive?: boolean;
}) {
  const btn = (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-keyshortcuts={shortcut}
      className={cn(
        "flex h-14 w-full flex-col items-center justify-center gap-1 rounded-lg border bg-background text-[11px] font-medium text-foreground transition-colors outline-none",
        "hover:border-input hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40",
        destructive && "text-destructive hover:bg-destructive/10",
      )}
    >
      <Icon className="size-[18px]" />
      {label}
    </button>
  );
  const tip = disabled ? disabledReason : shortcut ? `${label} (${shortcut})` : undefined;
  if (!tip) return btn;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="block">{btn}</span>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );
}

/* --------------------------------- Empty state ------------------------------ */

function NoOrder() {
  const newOrder = usePosStore((s) => s.newOrder);
  const setTablesOpen = usePosUi((s) => s.setTablesOpen);
  return (
    <div className="flex h-full flex-col items-center justify-center px-8 text-center">
      <span className="grid size-16 place-items-center rounded-2xl bg-muted text-muted-foreground">
        <ShoppingCart className="size-7" />
      </span>
      <h2 className="mt-4 text-base font-semibold">No order selected</h2>
      <p className="mt-1 text-sm text-muted-foreground">Pick a table to start a dine-in order, or bill at the counter.</p>
      <div className="mt-6 grid w-full max-w-60 gap-2">
        <Button variant="outline" size="lg" className="h-11 xl:hidden" onClick={() => setTablesOpen(true)}>
          <Users />
          Choose a table
        </Button>
        <Button variant="brand" size="lg" className="h-11" onClick={() => newOrder("takeaway")}>
          <ShoppingBag />
          New takeaway
        </Button>
        <Button variant="outline" size="lg" className="h-11" onClick={() => newOrder("delivery")}>
          <Bike />
          New delivery
        </Button>
      </div>
    </div>
  );
}

/* --------------------------------- Cart panel ------------------------------- */

export function CartPanel() {
  const order = useActiveOrder();
  const payments = usePosStore((s) => s.payments);
  const tables = usePosStore((s) => s.tables);
  const setWaiter = usePosStore((s) => s.setWaiter);
  const setServiceCharge = usePosStore((s) => s.setServiceCharge);
  const setDiscount = usePosStore((s) => s.setDiscount);
  const setQty = usePosStore((s) => s.setQty);
  const clearUnsent = usePosStore((s) => s.clearUnsent);
  const closeActive = usePosStore((s) => s.closeActive);
  const openDialog = usePosUi((s) => s.open);
  const actions = usePosActions();
  const [voiding, setVoiding] = useState<{ line: CartLine; toQty: number } | null>(null);
  const [clearing, setClearing] = useState(false);
  const { can } = usePermission();
  const canDiscount = can("pos.discount");
  const canCancel = can("pos.cancel");

  if (!order) return <NoOrder />;

  const bill = orderBill(order);
  const paid = paidAmount(payments, order.id);
  const pending = unsentCount(order);
  const empty = order.lines.length === 0;
  const table = tables.find((t) => t.id === order.tableId);
  const due = Math.max(bill.total - paid, 0);
  const locked = paid > 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Header */}
      <div className="border-b px-4 py-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold">Order #{order.number}</h2>
              <Badge variant="secondary">{orderTypeLabel[order.type]}</Badge>
              {order.status === "billing" && <Badge className="bg-billing-soft text-billing">Bill printed</Badge>}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground" suppressHydrationWarning>
              Started {formatTime(new Date(order.createdAt))}
              {order.kots.length > 0 && ` · ${order.kots.length} KOT${order.kots.length > 1 ? "s" : ""}`}
            </p>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-lg" aria-label="More order actions">
                <MoreVertical className="size-[18px]" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {order.type === "dine_in" && (
                <DropdownMenuItem onSelect={() => openDialog({ type: "guests", tableId: order.tableId!, mode: "edit" })}>
                  <Users />
                  Change guest count
                </DropdownMenuItem>
              )}
              <DropdownMenuItem disabled={pending === 0 || locked} onSelect={() => setClearing(true)}>
                <Eraser />
                Clear unsent items
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={closeActive}>
                <X />
                Close order view
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" disabled={paid > 0} onSelect={() => openDialog({ type: "cancel" })}>
                <Ban />
                Cancel order
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="mt-2.5 flex items-center gap-2">
          {order.type === "dine_in" && table && (
            <button
              type="button"
              onClick={() => openDialog({ type: "guests", tableId: table.id, mode: "edit" })}
              className="flex h-9 items-center gap-2 rounded-lg border bg-background px-3 text-sm transition-colors hover:bg-muted"
              aria-label={`Table ${table.name}, ${order.guests} guests. Change guest count`}
            >
              <span className="font-semibold">Table {table.name}</span>
              <span className="flex items-center gap-1 text-muted-foreground">
                <Users className="size-3.5" />
                {order.guests}
              </span>
            </button>
          )}
          <Select value={order.waiterId} onValueChange={setWaiter}>
            <SelectTrigger aria-label="Waiter" className="h-9 min-w-0 flex-1 data-[size=default]:h-9">
              <span className="text-xs text-muted-foreground">Waiter</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="end">
              {waiters.map((w) => (
                <SelectItem key={w.id} value={w.id}>
                  {w.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {order.type !== "dine_in" && <CustomerFields order={order} />}

      {/* Lines */}
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        {empty ? (
          <div className="flex h-full min-h-40 flex-col items-center justify-center px-6 py-10 text-center text-muted-foreground">
            <ShoppingCart className="size-8" />
            <p className="mt-3 text-sm font-medium text-foreground">Cart is empty</p>
            <p className="mt-1 text-xs">Tap items in the menu to add them.</p>
          </div>
        ) : (
          <ul className="divide-y">
            {order.lines.map((l) => (
              <LineRow key={l.lineId} line={l} locked={locked} onVoid={(line, toQty) => {
                    if (!canCancel) {
                      toast.error("Your role cannot void items already sent to the kitchen");
                      return;
                    }
                    setVoiding({ line, toQty });
                  }} />
            ))}
          </ul>
        )}
        {locked && !empty && (
          <p className="mx-4 my-3 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">{LOCKED_HINT}</p>
        )}
      </div>

      {/* Totals + actions (sticky) */}
      <div className="border-t bg-card">
        {!empty && (
          <div className="px-4 pt-3 pb-2">
            <BillSummary
              order={order}
              bill={bill}
              paid={paid}
              onToggleServiceCharge={setServiceCharge}
              serviceChargeLocked={locked}
              onRemoveDiscount={order.discount && canDiscount ? () => setDiscount(undefined) : undefined}
            />
          </div>
        )}

        <div className="space-y-2 px-3 pt-1 pb-3">
          <div className="grid grid-cols-4 gap-1.5">
            <ActionButton icon={Save} label="Save" shortcut="Ctrl+S" onClick={actions.save} disabled={empty} disabledReason="Add items first" />
            <ActionButton icon={PauseCircle} label="Hold" shortcut="F8" onClick={actions.hold} disabled={empty} disabledReason="Add items first" />
            <ActionButton icon={Printer} label="Print KOT" onClick={actions.printKot} disabled={order.kots.length === 0} disabledReason="No KOT sent yet" />
            <ActionButton icon={Receipt} label="Print bill" shortcut="Ctrl+P" onClick={actions.printBill} disabled={empty} disabledReason="Add items first" />
            <ActionButton
              icon={ArrowRightLeft}
              label="Transfer"
              onClick={() => openDialog({ type: "transfer" })}
              disabled={order.type !== "dine_in"}
              disabledReason="Only for dine-in orders"
            />
            <ActionButton icon={Split} label="Split bill" onClick={() => openDialog({ type: "split" })} disabled={empty || due <= 0} disabledReason={empty ? "Add items first" : "Nothing left to pay"} />
            <ActionButton
              icon={Percent}
              label="Discount"
              onClick={() => openDialog({ type: "discount" })}
              disabled={!canDiscount || empty || paid > 0}
              disabledReason={!canDiscount ? "Your role cannot give discounts" : empty ? "Add items first" : "Cannot change after a payment"}
            />
            <ActionButton
              icon={Ban}
              label="Cancel"
              destructive
              onClick={() => openDialog({ type: "cancel" })}
              disabled={!canCancel || paid > 0}
              disabledReason={!canCancel ? "Your role cannot cancel orders" : "Refund payments before cancelling"}
            />
          </div>

          <div className="grid grid-cols-[1fr_1.35fr] gap-2">
            <Button
              variant="outline"
              className="relative h-14 flex-col gap-0 border-navy/30 text-sm font-semibold dark:border-input"
              onClick={actions.sendToKitchen}
              disabled={pending === 0}
              aria-keyshortcuts="F4"
            >
              <span className="flex items-center gap-1.5">
                <ChefHat className="size-[18px]" />
                Send to kitchen
              </span>
              <span className="text-[11px] font-normal text-muted-foreground">
                {pending > 0 ? `${pending} new item${pending > 1 ? "s" : ""}` : "All sent"} · <Kbd className="h-4 min-w-4 px-1 text-[10px]">F4</Kbd>
              </span>
              {pending > 0 && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-urgent" />}
            </Button>
            <Button
              variant="brand"
              className="h-14 flex-col gap-0 text-base font-semibold"
              onClick={actions.pay}
              disabled={empty}
              aria-keyshortcuts="F9"
            >
              <span className="flex items-center gap-1.5">
                {due <= 0 && paid > 0 ? <CircleCheck className="size-[18px]" /> : null}
                {due <= 0 && paid > 0 ? "Paid" : `Pay ${formatINR(due)}`}
              </span>
              <span className="text-[11px] font-normal opacity-80">Proceed to payment · F9</span>
            </Button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={voiding !== null}
        onOpenChange={(o) => !o && setVoiding(null)}
        title="Void item already sent to kitchen?"
        description={
          voiding
            ? `${voiding.line.name}: ${voiding.line.sentQty - voiding.toQty} unit(s) were already sent on a KOT. A void ticket will tell the kitchen to stop preparing them.`
            : ""
        }
        confirmLabel="Void item"
        destructive
        onConfirm={() => {
          if (!voiding) return;
          const kot = setQty(voiding.line.lineId, voiding.toQty);
          if (kot) {
            toast.success(`Void KOT #${kot.number} sent to kitchen`, {
              description: `${kot.items[0].qty} × ${kot.items[0].name}: stop preparing`,
              action: { label: "Print", onClick: () => openDialog({ type: "print", kind: "kot", orderId: order.id, kotId: kot.id }) },
            });
          }
        }}
      />

      <ConfirmDialog
        open={clearing}
        onOpenChange={setClearing}
        title="Clear unsent items?"
        description={`${pending} item(s) not yet sent to the kitchen will be removed from order #${order.number}. Items already sent stay on the order.`}
        confirmLabel="Clear items"
        destructive
        onConfirm={clearUnsent}
      />
    </div>
  );
}
