"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ApiError, isApiEnabled } from "@/services/api-client";
import { type Catalog, catalogService } from "@/services/catalog.service";
import { orderService } from "@/services/order.service";
import { hasPendingChanges, onSyncError, setSyncBranch, settled } from "@/services/sync";
import { useMenuStore } from "@/store/menu-store";
import { applyPosSnapshot, setPosReloader, usePosStore } from "@/store/pos-store";
import { loadBackoffice } from "@/store/backoffice-store";
import { applyCashShifts, useSessionStore } from "@/store/session-store";
import { useSettingsStore } from "@/store/settings-store";

/** Put the catalog from the API into the stores. setState skips the store actions, so nothing is sent back. */
function applyCatalog(data: Catalog) {
  setSyncBranch(data.branch);
  useSettingsStore.setState({
    restaurant: data.restaurant,
    billing: data.billing,
    receipt: data.receipt,
    branches: data.branches,
    taxClasses: Object.fromEntries(data.taxClasses.map((t) => [t.id, t])),
    printers: data.printers,
    floors: data.floors,
  });
  useMenuStore.setState({ categories: data.categories, items: data.items });
  usePosStore.setState({ tables: data.tables });
  if (useSessionStore.getState().branchId !== data.branch) useSessionStore.setState({ branchId: data.branch });
}

/** Branch to ask for: the owner may pick any branch, everybody else gets their own (no parameter). */
export function requestedBranch(): string | undefined {
  const { staff, branchId } = useSessionStore.getState();
  return staff.role === "owner" ? branchId : undefined;
}

/**
 * Loads menu, settings, tables, orders, payments and back office data from the API (API mode only) once the user is
 * logged in and the saved stores are loaded. Returns whether the first load is
 * done, so the app can wait for it before showing a page.
 */
export function useCatalogSync(enabled: boolean) {
  const [ready, setReady] = useState(!isApiEnabled);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef<string | null>(null);
  const branchId = useSessionStore((s) => s.branchId);

  const load = useCallback(async (quiet = false) => {
    // Changes still on their way must land first, or the reload would show old data.
    await settled();
    try {
      const branch = requestedBranch();
      const [data, pos] = await Promise.all([catalogService.load(branch), orderService.load(branch)]);
      loaded.current = data.branch;
      applyCatalog(data);
      applyPosSnapshot(pos);
      applyCashShifts(pos.cashShifts ?? []);
      // Inventory, customers and staff load beside the page; a failure there does not block the app.
      void loadBackoffice();
      setReady(true);
      setError(null);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Cannot reach the server. Check that the API is running, then try again.";
      if (!quiet) setError(message);
      // A branch the user may not open: go back to the one that was loaded.
      if (err instanceof ApiError && err.status === 403 && loaded.current) {
        toast.error(message);
        useSessionStore.setState({ branchId: loaded.current });
      }
    }
  }, []);

  // First load, and again when the branch changes.
  useEffect(() => {
    if (!isApiEnabled || !enabled) return;
    if (loaded.current === branchId) return;
    void load();
  }, [enabled, branchId, load]);

  useEffect(() => {
    if (!isApiEnabled || !enabled) return;

    // A change the server refused: show why, then show the server's data again.
    onSyncError((err) => {
      toast.error(err instanceof ApiError ? err.message : "A change could not be saved. Check the connection.");
      void load(true);
    });

    // A new business day (tab left open past midnight): load today's orders.
    setPosReloader(() => void load(true));

    // Another terminal may have changed the menu or tables while this tab was hidden.
    function onVisible() {
      if (document.visibilityState === "visible" && !hasPendingChanges()) void load(true);
    }
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      onSyncError(null);
      setPosReloader(null);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, load]);

  const retry = useCallback(() => {
    setError(null);
    void load();
  }, [load]);

  return { ready, error, retry, reload: load };
}
