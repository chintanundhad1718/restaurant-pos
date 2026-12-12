"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { allNavItems } from "@/config/navigation";
import { canNow } from "@/hooks/use-permission";
import { useUiStore } from "@/store/ui-store";

/** True when the key press comes from a field the user types in. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

/** True when a dialog, sheet or menu is open on top of the page. */
function overlayOpen(): boolean {
  return !!document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"]');
}

/**
 * App-wide keyboard shortcuts:
 *  Ctrl/Cmd+K  open search      /    open search (when not typing)
 *  Ctrl/Cmd+B  toggle sidebar   ?    show shortcuts
 *  Alt+1..5    jump to a main screen
 */
export function useGlobalShortcuts() {
  const router = useRouter();

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const { setSearchOpen, toggleSidebar, setShortcutsOpen } = useUiStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === "k") {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      // Sidebar and screen jumps would lose what the user is typing or doing in a dialog.
      if (isTypingTarget(e.target) || overlayOpen()) return;

      if (mod && key === "b") {
        e.preventDefault();
        toggleSidebar();
        return;
      }

      if (e.altKey && !mod && /^Digit[1-9]$/.test(e.code)) {
        const item = allNavItems.find((n) => n.shortcut === e.code.slice(5));
        if (item && canNow(item.permission)) {
          e.preventDefault();
          router.push(item.href);
        }
        return;
      }

      if (isTypingTarget(e.target) || mod || e.altKey) return;

      if (e.key === "/") {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen(true);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router]);
}
