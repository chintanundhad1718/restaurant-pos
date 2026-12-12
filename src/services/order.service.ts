import type { AppNotification, Shift } from "@/types/restaurant";
import type { KitchenStation, KotStatus, Order, Payment } from "@/types/pos";
import { apiRequest } from "./api-client";

/**
 * Orders, KOTs, payments and notifications on the Laravel API (API mode only).
 *
 * This file only talks to the API. The POS store decides when to call it,
 * see the order sync part of src/store/pos-store.ts.
 */

/** An order with all its payments, as the server sends it after every change. */
export interface OrderUpdate {
  order: Order;
  payments: Payment[];
}

/** Everything the screens need at start: open orders plus the orders closed today. */
export interface PosSnapshot {
  branch: string;
  businessDate: string;
  nextOrderNumber: number;
  nextKotNumber: number;
  /** Open cash drawer shifts of the branch, one per terminal. */
  cashShifts: Shift[];
  orders: Order[];
  payments: Payment[];
}

export type KotChange =
  | { action: "status"; status: KotStatus }
  | { action: "item"; index: number; done: boolean }
  | { action: "priority"; priority: boolean }
  | { action: "station"; station: KitchenStation };

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});
const q = (branchId?: string) => (branchId ? `?branchId=${encodeURIComponent(branchId)}` : "");
const id = (value: string) => encodeURIComponent(value);

export const orderService = {
  load: (branchId?: string) => apiRequest<PosSnapshot>(`/api/pos${q(branchId)}`),

  /** Creates the order or saves its current state. The server keeps prices, sent quantities and numbers. */
  save: (order: Order, branchId: string, voidKotId?: string) =>
    apiRequest<OrderUpdate>(
      `/api/orders/${id(order.id)}`,
      json("PUT", {
        branchId,
        type: order.type,
        tableId: order.tableId ?? null,
        guests: order.guests,
        waiterId: order.waiterId || null,
        customer: order.customer,
        channel: order.channel,
        lines: order.lines.map((l) => ({
          lineId: l.lineId,
          itemId: l.itemId,
          variantId: l.variant?.id ?? null,
          addons: l.addons.map((a) => ({ groupId: a.groupId, optionId: a.optionId })),
          qty: l.qty,
          note: l.note,
        })),
        discount: order.discount ?? null,
        serviceCharge: order.serviceCharge,
        held: order.held,
        status: order.status === "billing" ? "billing" : "open",
        splitPlan: order.splitPlan ?? null,
        voidKotId: voidKotId ?? null,
      }),
    ),

  remove: (orderId: string) => apiRequest<void>(`/api/orders/${id(orderId)}`, json("DELETE")),

  sendKot: (orderId: string, kotId: string) => apiRequest<OrderUpdate>(`/api/orders/${id(orderId)}/kots`, json("POST", { id: kotId })),

  merge: (targetId: string, sourceId: string) =>
    apiRequest<{ target: OrderUpdate; source: OrderUpdate }>(`/api/orders/${id(targetId)}/merge`, json("POST", { sourceId })),

  cancel: (orderId: string, reason: string) => apiRequest<OrderUpdate>(`/api/orders/${id(orderId)}/cancel`, json("POST", { reason })),

  complete: (orderId: string) => apiRequest<OrderUpdate>(`/api/orders/${id(orderId)}/complete`, json("POST")),

  pay: (payment: Payment) =>
    apiRequest<OrderUpdate & { payment: Payment }>(
      `/api/orders/${id(payment.orderId)}/payments`,
      json("POST", {
        id: payment.id,
        method: payment.method,
        amount: payment.amount,
        tip: payment.tip,
        tendered: payment.tendered ?? null,
        reference: payment.reference ?? null,
        status: payment.status === "failed" ? "failed" : "paid",
      }),
    ),

  refund: (paymentId: string, amount: number, reason: string) =>
    apiRequest<OrderUpdate>(`/api/payments/${id(paymentId)}/refund`, json("POST", { amount, reason })),

  kot: (kotId: string, change: KotChange) => apiRequest<OrderUpdate>(`/api/kots/${id(kotId)}`, json("PATCH", change)),

  notifications: (branchId?: string) => apiRequest<AppNotification[]>(`/api/notifications${q(branchId)}`),
  readNotification: (notificationId: string) => apiRequest<void>(`/api/notifications/${id(notificationId)}/read`, json("POST")),
  readAllNotifications: (branchId?: string) => apiRequest<void>("/api/notifications/read-all", json("POST", { branchId })),
};
