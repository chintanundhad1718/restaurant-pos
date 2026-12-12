"use client";

import { useEffect } from "react";
import { isTypingTarget } from "@/hooks/use-global-shortcuts";
import { useUiStore } from "@/store/ui-store";
import { usePosUi } from "./pos-ui-store";
import { usePosActions } from "./use-pos-actions";

/**
 * POS shortcuts. F-keys were chosen to avoid browser keys (F1, F3, F5-F7, F10-F12).
 *  F2 search menu · F4 send to kitchen · F8 hold · F9 pay
 *  Ctrl+S save order · Ctrl+P print bill
 */
export function usePosShortcuts(searchRef: React.RefObject<HTMLInputElement | null>) {
  const actions = usePosActions();

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const ui = useUiStore.getState();
      // Leave keys alone while any dialog is open.
      if (usePosUi.getState().dialog || ui.searchOpen || ui.shortcutsOpen) return;
      if (document.querySelector('[role="dialog"][data-state="open"], [role="menu"]')) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const run = (fn: () => void) => {
        e.preventDefault();
        if (!e.repeat) fn(); // holding a key down must not repeat an action
      };

      if (e.key === "F2") return run(() => searchRef.current?.focus());

      // While typing in a field (customer name, address, notes), order actions do not run.
      // The menu search box is the exception, so cashiers can search and then press F4 or F9.
      if (isTypingTarget(e.target) && e.target !== searchRef.current) {
        // Stop the browser's own save and print windows, but do nothing else.
        if (mod && (key === "s" || key === "p")) e.preventDefault();
        return;
      }

      if (e.key === "F4") return run(actions.sendToKitchen);
      if (e.key === "F8") return run(actions.hold);
      if (e.key === "F9") return run(actions.pay);
      if (mod && key === "s") return run(actions.save);
      if (mod && key === "p") return run(actions.printBill);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [actions, searchRef]);
}
