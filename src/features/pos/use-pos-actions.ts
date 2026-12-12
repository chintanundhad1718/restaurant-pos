"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import { buildLine, needsOptions } from "@/lib/cart";
import { orderBill, paidAmount, unsentCount } from "@/lib/order";
import { formatINR } from "@/lib/format";
import { usePosStore } from "@/store/pos-store";
import { useSessionStore } from "@/store/session-store";
import type { MenuItem } from "@/types/pos";
import { usePosUi } from "./pos-ui-store";
import { validateCustomer } from "./validation";

/**
 * All POS actions in one place, so buttons and keyboard shortcuts follow the
 * same rules (validation, empty-cart checks, duplicate protection).
 */
export function usePosActions() {
  const getActive = () => {
    const s = usePosStore.getState();
    return s.orders.find((o) => o.id === s.activeOrderId);
  };

  const ensureCustomer = useCallback((action: string) => {
    const order = getActive();
    if (!order) return false;
    const errors = validateCustomer(order);
    if (Object.keys(errors).length > 0) {
      usePosUi.getState().setShowCustomerErrors(true);
      usePosUi.getState().setCartOpen(true);
      toast.error(`Add customer details to ${action}`, { description: Object.values(errors)[0] });
      return false;
    }
    return true;
  }, []);

  /** Adds an item, opening the options dialog when it has variants or add-ons. */
  const addItem = useCallback((item: MenuItem) => {
    if (!item.available) {
      toast.error(`${item.name} is sold out`);
      return;
    }
    const pos = usePosStore.getState();
    if (!pos.activeOrderId) {
      if (pos.orderType === "dine_in") {
        toast.warning("Select a table first", { description: "Or switch to Takeaway to bill at the counter." });
        usePosUi.getState().setTablesOpen(true);
        return;
      }
      pos.newOrder(pos.orderType);
    }
    if (needsOptions(item)) {
      usePosUi.getState().open({ type: "options", item });
      return;
    }
    usePosStore.getState().addLine(buildLine(item));
  }, []);

  const sendToKitchen = useCallback(() => {
    const order = getActive();
    if (!order) return;
    if (unsentCount(order) === 0) {
      toast.info(order.lines.length ? "All items are already in the kitchen" : "Add items before sending to the kitchen");
      return;
    }
    if (!ensureCustomer("send this order")) return;
    const kot = usePosStore.getState().sendToKitchen();
    if (kot) {
      const qty = kot.items.reduce((n, i) => n + i.qty, 0);
      toast.success(`KOT #${kot.number} sent to kitchen`, {
        description: `${qty} item${qty > 1 ? "s" : ""} for order #${order.number}`,
        action: {
          label: "Print",
          onClick: () => usePosUi.getState().open({ type: "print", kind: "kot", orderId: order.id, kotId: kot.id }),
        },
      });
    }
  }, [ensureCustomer]);

  const printKot = useCallback(() => {
    const order = getActive();
    if (!order) return;
    const last = order.kots.at(-1);
    if (!last) {
      toast.info("No KOT yet", { description: "Send items to the kitchen first." });
      return;
    }
    usePosUi.getState().open({ type: "print", kind: "kot", orderId: order.id, kotId: last.id });
  }, []);

  const printBill = useCallback(() => {
    const order = getActive();
    if (!order) return;
    if (order.lines.length === 0) {
      toast.info("Add items before printing the bill");
      return;
    }
    if (order.type === "dine_in") usePosStore.getState().markBilling();
    usePosUi.getState().open({ type: "print", kind: "bill", orderId: order.id });
  }, []);

  const save = useCallback(() => {
    const order = getActive();
    if (!order) return;
    if (order.lines.length === 0) {
      toast.info("Nothing to save yet");
      return;
    }
    usePosStore.getState().closeActive();
    toast.success(`Order #${order.number} saved`, {
      description: unsentCount(order) > 0 ? `${unsentCount(order)} item(s) not yet sent to the kitchen` : undefined,
    });
  }, []);

  const hold = useCallback(() => {
    const order = getActive();
    if (!order) return;
    if (order.lines.length === 0) {
      toast.info("Add items before putting an order on hold");
      return;
    }
    usePosStore.getState().holdActive();
    toast.success(`Order #${order.number} is on hold`, { description: "Find it in the order list to resume." });
  }, []);

  /** Opens the payment window after the shift and customer checks. Returns false when a check fails. */
  const pay = useCallback((): boolean => {
    const order = getActive();
    if (!order) return false;
    if (order.lines.length === 0) {
      toast.info("Add items before taking payment");
      return false;
    }
    if (useSessionStore.getState().shift.status !== "active") {
      toast.error("No active shift", { description: "Start a shift from the top bar to take payments." });
      return false;
    }
    if (!ensureCustomer("take payment")) return false;
    const due = orderBill(order).total - paidAmount(usePosStore.getState().payments, order.id);
    if (due <= 0) {
      toast.info(`Order #${order.number} is already paid (${formatINR(orderBill(order).total)})`);
    }
    usePosUi.getState().open({ type: "payment" });
    return true;
  }, [ensureCustomer]);

  return { addItem, sendToKitchen, printKot, printBill, save, hold, pay };
}
