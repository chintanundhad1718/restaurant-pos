"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ApiError, isApiEnabled, onUnauthorized } from "@/services/api-client";
import { authService } from "@/services/auth.service";
import { resumeLive, stopLive } from "@/services/live";
import { useSessionStore } from "@/store/session-store";

/**
 * Keeps the app behind the login page when the API is on.
 *
 * - On load (and when the tab comes back into view) it asks the API who is logged in.
 * - Any 401 from the API clears the session.
 * - A guest is sent to /login?next=<current page>.
 *
 * Returns an error message when the API cannot be reached, plus a retry function.
 */
export function useSessionGate() {
  const router = useRouter();
  const pathname = usePathname();
  const authStatus = useSessionStore((s) => s.authStatus);
  const [error, setError] = useState<string | null>(null);

  const check = useCallback(async () => {
    if (!isApiEnabled) return;
    try {
      const user = await authService.me();
      useSessionStore.getState().setUser(user);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        void endSession();
      } else if (useSessionStore.getState().authStatus === "checking") {
        // Only block the screen on the first check. Later checks keep the current session.
        setError("Cannot reach the server. Check that the API is running, then try again.");
      }
    }
  }, []);

  useEffect(() => {
    if (!isApiEnabled) return;

    onUnauthorized(() => void endSession());
    void check();

    // Another tab may have logged out or switched user. The server session is shared, so check again.
    function onVisible() {
      if (document.visibilityState === "visible") void check();
    }
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      onUnauthorized(null);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [check]);

  useEffect(() => {
    if (authStatus === "guest") {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [authStatus, pathname, router]);

  const retry = useCallback(() => {
    setError(null);
    void check();
  }, [check]);

  return { authStatus, error, retry };
}

/**
 * The server ended the session (logout in another tab, or the password was changed).
 * Same order as a normal logout: close live updates and wait for channel logins still
 * on their way, so none reaches the server without a session (419). Then forget the
 * user, and allow live updates again for the next login.
 */
async function endSession(): Promise<void> {
  await stopLive();
  useSessionStore.getState().clearUser();
  resumeLive();
}
