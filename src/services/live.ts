import Echo from "laravel-echo";
import Pusher from "pusher-js";
import type { AppNotification } from "@/types/restaurant";
import { apiRequest, isApiEnabled } from "./api-client";
import type { OrderUpdate } from "./order.service";

/**
 * Live updates from the Laravel Reverb WebSocket server (API mode only).
 *
 * Every terminal of a branch listens on the private channel branch.{branch id}.
 * The server sends order, KOT and payment changes and new notifications there.
 * Without NEXT_PUBLIC_REVERB_KEY live updates are off, and screens still catch
 * up when they come back into view.
 */

const KEY = process.env.NEXT_PUBLIC_REVERB_KEY ?? "";
const HOST = process.env.NEXT_PUBLIC_REVERB_HOST || "localhost";
const PORT = Number(process.env.NEXT_PUBLIC_REVERB_PORT || 8080);
const SCHEME = process.env.NEXT_PUBLIC_REVERB_SCHEME || "http";

export const isLiveEnabled = isApiEnabled && KEY.length > 0;

export interface LiveHandlers {
  order: (update: OrderUpdate) => void;
  orderRemoved: (orderId: string) => void;
  notification: (notification: AppNotification) => void;
  /** Inventory, customers, staff or role permissions changed on another screen. */
  backoffice: (area: string) => void;
  /** The owner put all data back to the sample data: the page must reload. */
  sampleDataReset: () => void;
  /** The connection came back after a break: events may have been missed. */
  reconnected: () => void;
}

/* New notifications are also passed on to whoever listens (the bell menu). */
const notificationListeners = new Set<(n: AppNotification) => void>();

export function onLiveNotification(fn: (n: AppNotification) => void): () => void {
  notificationListeners.add(fn);
  return () => notificationListeners.delete(fn);
}

export function emitNotification(n: AppNotification) {
  notificationListeners.forEach((fn) => fn(n));
}

let current: Echo<"reverb"> | null = null;
/** Channel logins on their way to the server. */
const inflight = new Set<Promise<unknown>>();
/** True from the start of logout until nobody is logged in, so a page that finishes loading meanwhile does not connect. */
let paused = false;

/** Allows live connections again. Called at the end of logout, once nobody is logged in. */
export function resumeLive() {
  paused = false;
}

/**
 * Closes the live connection and waits for any channel login still on its way.
 * Called before logout: a channel login that reached the server after the
 * logout would be refused (419) because the session is gone.
 */
export async function stopLive(): Promise<void> {
  paused = true;
  current?.disconnect();
  current = null;
  await Promise.allSettled([...inflight]);
}

/** Connects to the branch channel. Returns a function that disconnects. */
export function connectLive(branchId: string, handlers: LiveHandlers): () => void {
  if (!isLiveEnabled || !branchId || paused) return () => undefined;

  const echo = new Echo({
    broadcaster: "reverb",
    key: KEY,
    wsHost: HOST,
    wsPort: PORT,
    wssPort: PORT,
    forceTLS: SCHEME === "https",
    enabledTransports: ["ws", "wss"],
    Pusher,
    // Channel login uses the same session cookie and CSRF token as every other API call.
    authorizer: (channel: { name: string }) => ({
      authorize: (socketId: string, callback: (error: Error | null, data: { auth: string } | null) => void) => {
        // Stopped (logging out): do not ask the server any more.
        if (current !== echo) return callback(new Error("Live updates stopped."), null);
        const request = apiRequest<{ auth: string }>("/api/broadcasting/auth", {
          method: "POST",
          body: JSON.stringify({ socket_id: socketId, channel_name: channel.name }),
        });
        inflight.add(request);
        request
          .then((data) => callback(null, data))
          .catch((error: Error) => callback(error, null))
          .finally(() => inflight.delete(request));
      },
    }),
  });

  current = echo;
  echo
    .private(`branch.${branchId}`)
    .listen(".order.changed", (data: OrderUpdate) => handlers.order(data))
    .listen(".order.removed", (data: { id: string }) => handlers.orderRemoved(data.id))
    .listen(".notification.created", (data: { notification: AppNotification }) => handlers.notification(data.notification))
    .listen(".backoffice.changed", (data: { area: string }) => handlers.backoffice(data.area))
    .listen(".sample-data.reset", () => handlers.sampleDataReset());

  let connectedBefore = false;
  const connection = (echo.connector as unknown as { pusher: Pusher }).pusher.connection;
  connection.bind("state_change", ({ current }: { current: string }) => {
    if (current !== "connected") return;
    if (connectedBefore) handlers.reconnected();
    connectedBefore = true;
  });

  return () => {
    echo.disconnect();
    if (current === echo) current = null;
  };
}
