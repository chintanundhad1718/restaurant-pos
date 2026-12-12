"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { connectLive, emitNotification, isLiveEnabled } from "@/services/live";
import { authService } from "@/services/auth.service";
import { reloadAfterReset } from "@/services/sample-data.service";
import { loadBackoffice } from "@/store/backoffice-store";
import { applyOrderRemoved, applyOrderUpdate } from "@/store/pos-store";
import { useSessionStore } from "@/store/session-store";

/**
 * Listens for order, KOT, payment, notification and back office changes made on other
 * terminals of the loaded branch (API mode with Reverb only).
 *
 * After a break in the connection everything is loaded again, because events
 * sent during the break are lost.
 */
export function useLiveUpdates(enabled: boolean, reload: (quiet?: boolean) => Promise<void>) {
  const branchId = useSessionStore((s) => s.branchId);

  useEffect(() => {
    if (!enabled || !isLiveEnabled) return;
    return connectLive(branchId, {
      order: applyOrderUpdate,
      orderRemoved: applyOrderRemoved,
      notification: emitNotification,
      backoffice: (area) => {
        void loadBackoffice();
        // Role permissions changed: load this staff member's own permissions again, so the
        // menu and buttons match what the server now allows.
        if (area === "roles") {
          authService
            .me()
            .then((user) => useSessionStore.getState().setUser(user))
            .catch(() => undefined);
        }
      },
      sampleDataReset: () => {
        toast.info("Sample data was reset", { description: "Loading the fresh data…" });
        reloadAfterReset();
      },
      reconnected: () => void reload(true),
    });
  }, [enabled, branchId, reload]);
}
