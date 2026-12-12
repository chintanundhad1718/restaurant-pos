import { calculateBill, round2, type BillBreakdown } from "@/lib/billing";
import { getSettings } from "@/store/settings-store";
import type { DiningTable, Order, OrderType, Payment, TableStatus } from "@/types/pos";

export const orderTypeLabel: Record<OrderType, string> = {
  dine_in: "Dine-in",
  takeaway: "Takeaway",
  delivery: "Delivery",
};

/** Bill of an order. Closed orders use the bill saved when they were closed. */
export function orderBill(order: Order): BillBreakdown {
  if (order.finalBill && !isActiveOrder(order)) return order.finalBill;
  return liveBill(order);
}

/** Bill worked out from the current tax classes and charge settings. */
export function liveBill(order: Order): BillBreakdown {
  const { taxClasses, billing } = getSettings();
  return calculateBill(order.lines, taxClasses, {
    charges: billing,
    type: order.type,
    discount: order.discount,
    serviceCharge: order.serviceCharge,
    chargeDeliveryFee: order.channel === "direct",
  });
}

/** Payments that were collected on the order, including ones refunded later. */
export function settledPayments(payments: Payment[], orderId: string): Payment[] {
  return payments.filter(
    (p) => p.orderId === orderId && (p.status === "paid" || p.status === "partially_refunded" || p.status === "refunded"),
  );
}

/** Money kept on the order: collected amounts minus refunds. */
export function paidAmount(payments: Payment[], orderId: string): number {
  return round2(settledPayments(payments, orderId).reduce((s, p) => s + p.amount - p.refundedAmount, 0));
}

/** Total refunded on the order. */
export function refundedAmount(payments: Payment[], orderId: string): number {
  return round2(settledPayments(payments, orderId).reduce((s, p) => s + p.refundedAmount, 0));
}

export function unsentCount(order: Order): number {
  return order.lines.reduce((n, l) => n + Math.max(l.qty - l.sentQty, 0), 0);
}

export function isActiveOrder(order: Order): boolean {
  return order.status === "open" || order.status === "billing";
}

/** Minutes before a reservation when the table is held for it */
const RESERVATION_HOLD_MIN = 90;

export function tableStatus(table: DiningTable, order: Order | undefined, now: Date | null): TableStatus {
  if (order) return order.status === "billing" ? "billing" : "occupied";
  if (table.reservation && now) {
    const diff = (new Date(table.reservation.time).getTime() - now.getTime()) / 60_000;
    if (diff <= RESERVATION_HOLD_MIN && diff >= -30) return "reserved";
  } else if (table.reservation) {
    return "reserved";
  }
  return "available";
}

export const tableStatusMeta: Record<TableStatus, { label: string; dot: string; card: string; text: string }> = {
  available: {
    label: "Available",
    dot: "bg-available",
    card: "border-available/30 bg-available-soft/60 hover:border-available/60",
    text: "text-available",
  },
  occupied: {
    label: "Occupied",
    dot: "bg-occupied",
    card: "border-occupied/35 bg-occupied-soft hover:border-occupied/70",
    text: "text-occupied",
  },
  reserved: {
    label: "Reserved",
    dot: "bg-reserved",
    card: "border-reserved/30 bg-reserved-soft hover:border-reserved/60",
    text: "text-reserved",
  },
  billing: {
    label: "Billing",
    dot: "bg-billing",
    card: "border-billing/35 bg-billing-soft hover:border-billing/70",
    text: "text-billing",
  },
};

export const channelLabel = { direct: "Direct", swiggy: "Swiggy", zomato: "Zomato" } as const;
