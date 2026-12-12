"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronUp, LayoutGrid, ShoppingCart, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useMediaQuery } from "@/hooks/use-media-query";
import { formatINR } from "@/lib/format";
import { orderBill, orderTypeLabel } from "@/lib/order";
import { usePosStore, useActiveOrder } from "@/store/pos-store";
import type { OrderType } from "@/types/pos";
import { usePosUi } from "../pos-ui-store";
import { usePosShortcuts } from "../use-pos-shortcuts";
import { CartPanel } from "./cart-panel";
import { ItemOptionsDialog } from "./item-options-dialog";
import { MenuPanel } from "./menu-panel";
import { CancelOrderDialog, DiscountDialog, GuestsDialog, TransferDialog } from "./order-dialogs";
import { OrderSourcePanel } from "./order-source-panel";
import { PaymentDialog } from "./payment-dialog";
import { PrintPreviewDialog } from "./print-preview-dialog";
import { SplitBillDialog } from "./split-bill-dialog";

const typeParam: Record<string, OrderType> = { "dine-in": "dine_in", takeaway: "takeaway", delivery: "delivery" };

/** Button shown on screens narrower than xl, where the tables panel lives in a drawer. */
function ContextButton() {
  const order = useActiveOrder();
  const tables = usePosStore((s) => s.tables);
  const setTablesOpen = usePosUi((s) => s.setTablesOpen);
  const table = tables.find((t) => t.id === order?.tableId);
  // The cart header already shows the order, so the label stays short to leave room for search.
  const current = order ? (table ? `table ${table.name}` : `order #${order.number} ${orderTypeLabel[order.type]}`) : "none";
  return (
    <Button
      variant="outline"
      className="h-11 shrink-0 gap-2 rounded-xl px-3 xl:hidden"
      onClick={() => setTablesOpen(true)}
      aria-label={`Tables and orders (current: ${current})`}
    >
      {table ? <Users /> : <LayoutGrid />}
      <span className="hidden text-sm sm:inline">Tables</span>
    </Button>
  );
}

/** Bottom bar on phones that opens the cart drawer. */
function MobileCartBar() {
  const order = useActiveOrder();
  const setCartOpen = usePosUi((s) => s.setCartOpen);
  if (!order) return null;
  const bill = orderBill(order);
  return (
    <div className="border-t bg-card p-3 md:hidden">
      <Button variant="brand" className="h-12 w-full justify-between px-4 text-base" onClick={() => setCartOpen(true)}>
        <span className="flex items-center gap-2">
          <ShoppingCart className="size-5" />
          {bill.itemCount} item{bill.itemCount === 1 ? "" : "s"} · #{order.number}
        </span>
        <span className="tabular flex items-center gap-1 font-semibold">
          {formatINR(bill.total)}
          <ChevronUp className="size-4" />
        </span>
      </Button>
    </div>
  );
}

export function PosScreen() {
  const searchRef = useRef<HTMLInputElement>(null);
  const searchParams = useSearchParams();
  const tablesOpen = usePosUi((s) => s.tablesOpen);
  const setTablesOpen = usePosUi((s) => s.setTablesOpen);
  const cartOpen = usePosUi((s) => s.cartOpen);
  const setCartOpen = usePosUi((s) => s.setCartOpen);
  // The drawers exist only where the side panels are hidden (below xl / below md).
  const isXl = useMediaQuery("(min-width: 1280px)");
  const isMd = useMediaQuery("(min-width: 768px)");

  usePosShortcuts(searchRef);

  // On wide screens the panels are always visible, so drop any open-drawer request.
  useEffect(() => {
    if (isXl && tablesOpen) setTablesOpen(false);
    if (isMd && cartOpen) setCartOpen(false);
  }, [isXl, isMd, tablesOpen, cartOpen, setTablesOpen, setCartOpen]);

  // Quick actions from global search: /pos?type=takeaway starts a new order.
  const requested = searchParams.get("type");
  useEffect(() => {
    const type = requested ? typeParam[requested] : undefined;
    if (!type) return;
    const run = () => {
      const pos = usePosStore.getState();
      if (type === "dine_in") {
        pos.closeActive();
        pos.setOrderType("dine_in");
        setTablesOpen(true);
      } else {
        pos.newOrder(type);
      }
      window.history.replaceState(null, "", "/pos");
    };
    // Wait until saved orders are loaded, otherwise loading would overwrite the new order.
    if (usePosStore.persist.hasHydrated()) {
      run();
      return;
    }
    const unsub = usePosStore.persist.onFinishHydration(() => {
      unsub();
      run();
    });
    return unsub;
  }, [requested, setTablesOpen]);

  return (
    <div className="flex h-full min-h-0">
      <aside className="hidden w-[300px] shrink-0 border-r bg-card xl:block" aria-label="Tables and orders">
        <OrderSourcePanel />
      </aside>

      <section className="flex min-w-0 flex-1 flex-col" aria-label="Menu">
        <div className="min-h-0 flex-1">
          <MenuPanel ref={searchRef} header={<ContextButton />} />
        </div>
        <MobileCartBar />
      </section>

      <aside className="hidden w-[340px] shrink-0 border-l bg-card md:block xl:w-[380px]" aria-label="Current order">
        <CartPanel />
      </aside>

      {/* Drawers for smaller screens */}
      <Sheet open={tablesOpen && !isXl} onOpenChange={setTablesOpen}>
        <SheetContent side="left" className="w-[340px] gap-0 p-0 sm:max-w-[400px] xl:hidden">
          <SheetTitle className="sr-only">Tables and orders</SheetTitle>
          <SheetDescription className="sr-only">Pick a table or an order</SheetDescription>
          <OrderSourcePanel onPicked={() => setTablesOpen(false)} />
        </SheetContent>
      </Sheet>
      <Sheet open={cartOpen && !isMd} onOpenChange={setCartOpen}>
        <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[400px] md:hidden">
          <SheetTitle className="sr-only">Current order</SheetTitle>
          <SheetDescription className="sr-only">Items, totals and order actions</SheetDescription>
          <CartPanel />
        </SheetContent>
      </Sheet>

      <ItemOptionsDialog />
      <GuestsDialog />
      <DiscountDialog />
      <TransferDialog />
      <CancelOrderDialog />
      <SplitBillDialog />
      <PaymentDialog />
      <PrintPreviewDialog />
    </div>
  );
}
