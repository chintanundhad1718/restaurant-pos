"use client";

import { create } from "zustand";
import { usePosStore } from "@/store/pos-store";
import type { MenuItem } from "@/types/pos";

export type PrintKind = "kot" | "bill" | "receipt";

export type PosDialog =
  | { type: "options"; item: MenuItem; lineId?: string }
  | { type: "guests"; tableId: string; mode: "new" | "edit" }
  | { type: "discount" }
  | { type: "transfer" }
  | { type: "split" }
  | { type: "payment" }
  | { type: "cancel" }
  | { type: "print"; kind: PrintKind; orderId: string; kotId?: string };

interface PosUiState {
  dialog: PosDialog | null;
  /** Tables drawer on screens narrower than xl */
  tablesOpen: boolean;
  /** Cart drawer on phones */
  cartOpen: boolean;
  /** Set to true to show validation errors on customer fields */
  showCustomerErrors: boolean;
  /** True while a payment is processing; the payment dialog cannot be closed then. */
  paymentBusy: boolean;
  setPaymentBusy: (busy: boolean) => void;
  /** True while the UPI QR is shown; closing must wait until the cashier confirms. */
  awaitingUpi: boolean;
  setAwaitingUpi: (awaiting: boolean) => void;
  open: (dialog: PosDialog) => void;
  close: () => void;
  setTablesOpen: (open: boolean) => void;
  setCartOpen: (open: boolean) => void;
  setShowCustomerErrors: (show: boolean) => void;
}

export const usePosUi = create<PosUiState>()((set) => ({
  dialog: null,
  tablesOpen: false,
  cartOpen: false,
  showCustomerErrors: false,
  paymentBusy: false,
  setPaymentBusy: (paymentBusy) => set({ paymentBusy }),
  awaitingUpi: false,
  setAwaitingUpi: (awaitingUpi) => set({ awaitingUpi }),
  open: (dialog) => set({ dialog }),
  close: () => set({ dialog: null }),
  setTablesOpen: (tablesOpen) => set({ tablesOpen }),
  setCartOpen: (cartOpen) => set({ cartOpen }),
  setShowCustomerErrors: (showCustomerErrors) => set({ showCustomerErrors }),
}));

// Customer field errors belong to one order. Hide them when the cashier moves to another order.
usePosStore.subscribe((s, prev) => {
  if (s.activeOrderId !== prev.activeOrderId && usePosUi.getState().showCustomerErrors) {
    usePosUi.getState().setShowCustomerErrors(false);
  }
});
