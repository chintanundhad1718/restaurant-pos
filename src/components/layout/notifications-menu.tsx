"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  BellOff,
  CalendarClock,
  CheckCheck,
  ChefHat,
  CreditCard,
  type LucideIcon,
  PackageMinus,
  RotateCw,
  ShoppingBag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requestedBranch } from "@/hooks/use-catalog-sync";
import { onLiveNotification } from "@/services/live";
import { notificationService } from "@/services/notification.service";
import { useSessionStore } from "@/store/session-store";
import type { AppNotification, NotificationType } from "@/types/restaurant";

const typeStyles: Record<NotificationType, { icon: LucideIcon; className: string }> = {
  order_ready: { icon: ChefHat, className: "bg-available-soft text-available" },
  new_order: { icon: ShoppingBag, className: "bg-reserved-soft text-reserved" },
  low_stock: { icon: PackageMinus, className: "bg-occupied-soft text-occupied" },
  reservation: { icon: CalendarClock, className: "bg-billing-soft text-billing" },
  payment_failed: { icon: CreditCard, className: "bg-urgent-soft text-urgent" },
};

type LoadState = "loading" | "ready" | "error";

export function NotificationsMenu() {
  const router = useRouter();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  // The owner can switch branch: show that branch's notifications.
  const branchId = useSessionStore((s) => s.branchId);

  const load = useCallback(async () => {
    setState("loading");
    try {
      setItems(await notificationService.list(requestedBranch()));
      setState("ready");
    } catch {
      setState("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, branchId]);

  // New notifications from other terminals arrive live (API mode with Reverb).
  useEffect(
    () =>
      onLiveNotification((n) =>
        setItems((prev) => (prev.some((x) => x.id === n.id) ? prev : [n, ...prev])),
      ),
    [],
  );

  const unread = items.filter((n) => !n.read).length;

  function open(n: AppNotification) {
    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    if (!n.read) notificationService.markRead(n.id).catch(() => undefined);
    router.push(n.href);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-lg"
          className="relative"
          aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        >
          <Bell className="size-[18px]" />
          {unread > 0 && (
            <span className="absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-urgent px-1 text-[10px] leading-none font-semibold text-white ring-2 ring-background">
              {unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(380px,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Notifications</p>
            <p className="text-xs text-muted-foreground">
              {state === "ready" ? (unread > 0 ? `${unread} unread` : "All caught up") : " "}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            disabled={unread === 0}
            onClick={() => {
              setItems((prev) => prev.map((x) => ({ ...x, read: true })));
              notificationService.markAllRead(requestedBranch()).catch(() => undefined);
            }}
          >
            <CheckCheck />
            Mark all read
          </Button>
        </div>

        <div className="scrollbar-thin max-h-[420px] overflow-y-auto p-1.5">
          {state === "loading" &&
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex gap-3 p-2.5">
                <Skeleton className="size-9 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3 w-full" />
                </div>
              </div>
            ))}

          {state === "error" && (
            <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
              <AlertTriangle className="size-6 text-urgent" />
              <p className="text-sm font-medium">Could not load notifications</p>
              <Button variant="outline" size="sm" onClick={load}>
                <RotateCw />
                Try again
              </Button>
            </div>
          )}

          {state === "ready" && items.length === 0 && (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-muted-foreground">
              <BellOff className="size-6" />
              <p className="text-sm">No notifications yet</p>
            </div>
          )}

          {state === "ready" &&
            items.map((n) => {
              const { icon: Icon, className } = typeStyles[n.type];
              return (
                <DropdownMenuItem
                  key={n.id}
                  onSelect={() => open(n)}
                  className="items-start gap-3 rounded-lg p-2.5"
                >
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", className)}>
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className={cn("truncate text-sm", !n.read && "font-semibold")}>{n.title}</span>
                      {!n.read && <span className="size-2 shrink-0 rounded-full bg-brand" aria-label="Unread" />}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{n.message}</span>
                    <span className="mt-1 block text-[11px] text-muted-foreground/80">
                      {formatRelativeTime(n.createdAt)}
                    </span>
                  </span>
                </DropdownMenuItem>
              );
            })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
