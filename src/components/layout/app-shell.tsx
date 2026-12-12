"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { LogoMark } from "@/components/common/logo";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import PageLoading from "@/app/(app)/loading";
import { findNavItem } from "@/config/navigation";
import { useCatalogSync } from "@/hooks/use-catalog-sync";
import { useGlobalShortcuts } from "@/hooks/use-global-shortcuts";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { usePermission } from "@/hooks/use-permission";
import { useSessionGate } from "@/hooks/use-session-gate";
import { cn } from "@/lib/utils";
import { isApiEnabled } from "@/services/api-client";
import { usePosStore } from "@/store/pos-store";
import { useBackofficeStore } from "@/store/backoffice-store";
import { useMenuStore } from "@/store/menu-store";
import { useSessionStore } from "@/store/session-store";
import { useSettingsStore } from "@/store/settings-store";
import { useUiStore } from "@/store/ui-store";
import { BranchSelector } from "./branch-selector";
import { CatalogError } from "./catalog-error";
import { NoAccess } from "./no-access";
import { SessionSplash } from "./session-splash";
import { GlobalSearch } from "./global-search";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { SidebarNav } from "./sidebar-nav";
import { Topbar } from "./topbar";

export function AppShell({ children }: { children: React.ReactNode }) {
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const mobileNavOpen = useUiStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen);
  const restaurant = useSettingsStore((s) => s.restaurant);

  useGlobalShortcuts();
  const { authStatus, error: sessionError, retry: retrySession } = useSessionGate();
  const { canOpen } = usePermission();
  const navItem = findNavItem(usePathname());
  const blockedItem = navItem && !canOpen(navItem) ? navItem : null;
  // Pages read saved data (bills use the saved tax and service charge settings). The page is
  // rendered only after every store has loaded it, so the first page render never mixes the
  // defaults used for the server HTML with the saved values.
  const [storesReady, setStoresReady] = useState(false);
  // API mode: menu, settings and tables come from the server once the user is logged in.
  const catalog = useCatalogSync(authStatus === "authenticated" && storesReady);
  const pageReady = storesReady && catalog.ready;
  useLiveUpdates(authStatus === "authenticated" && pageReady, catalog.reload);

  // Load saved preferences after mount so server and client HTML match.
  useEffect(() => {
    let active = true;
    // Settings and menu first: bill totals in the POS store depend on tax settings.
    void Promise.all([
      useSettingsStore.persist.rehydrate(),
      useMenuStore.persist.rehydrate(),
      useUiStore.persist.rehydrate(),
      useSessionStore.persist.rehydrate(),
      usePosStore.persist.rehydrate(),
      useBackofficeStore.persist.rehydrate(),
    ]).finally(() => {
      if (active) setStoresReady(true);
    });

    // Live sync between tabs: a KOT sent from the POS tab shows up on the
    // kitchen display tab at once (and status changes flow back).
    function onStorage(e: StorageEvent) {
      // In API mode orders and back office data come from the server and live updates, not from the browser.
      if (e.key === "pos-data" && !isApiEnabled) usePosStore.persist.rehydrate();
      if (e.key === "pos-session") useSessionStore.persist.rehydrate();
      if (e.key === "pos-settings") useSettingsStore.persist.rehydrate();
      if (e.key === "pos-menu") useMenuStore.persist.rehydrate();
      if (e.key === "pos-backoffice" && !isApiEnabled) useBackofficeStore.persist.rehydrate();
    }
    window.addEventListener("storage", onStorage);

    // A tab left open past midnight moves to the new business day by itself.
    const dayCheck = window.setInterval(() => {
      if (usePosStore.persist.hasHydrated()) usePosStore.getState().rollOverIfNewDay();
    }, 60_000);

    return () => {
      active = false;
      window.removeEventListener("storage", onStorage);
      window.clearInterval(dayCheck);
    };
  }, []);

  if (authStatus !== "authenticated") {
    return <SessionSplash error={sessionError} onRetry={retrySession} />;
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden print:h-auto print:overflow-visible">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>

      <Topbar />

      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            "hidden shrink-0 border-r border-sidebar-border bg-sidebar transition-[width] duration-200 md:block print:hidden",
            collapsed ? "w-[72px]" : "w-[248px]",
          )}
        >
          <SidebarNav collapsed={collapsed} onToggleCollapse={toggleSidebar} />
        </aside>

        <main id="main" className="scrollbar-thin min-w-0 flex-1 overflow-y-auto print:overflow-visible">
          {blockedItem ? (
            <NoAccess item={blockedItem} />
          ) : pageReady ? (
            children
          ) : catalog.error ? (
            <CatalogError message={catalog.error} onRetry={catalog.retry} />
          ) : (
            <PageLoading />
          )}
        </main>
      </div>

      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="left" className="w-[280px] gap-0 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground">
          <div className="flex items-center gap-3 border-b border-sidebar-border px-4 py-4">
            <LogoMark />
            <div className="min-w-0">
              <SheetTitle className="truncate text-[15px] font-semibold text-white">{restaurant.name}</SheetTitle>
              <SheetDescription className="text-[11px] text-sidebar-muted">Restaurant POS</SheetDescription>
            </div>
          </div>
          <div className="border-b border-sidebar-border p-3 lg:hidden">
            <BranchSelector className="w-full" />
          </div>
          <div className="min-h-0 flex-1">
            <SidebarNav onNavigate={() => setMobileNavOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>

      <GlobalSearch />
      <ShortcutsDialog />
    </div>
  );
}
