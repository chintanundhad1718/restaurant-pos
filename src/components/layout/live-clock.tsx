"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useNow } from "@/hooks/use-now";
import { formatDate, formatTime } from "@/lib/format";

export function LiveClock() {
  const now = useNow(1000);

  if (!now) return <Skeleton className="h-9 w-24" />;

  return (
    <div className="flex flex-col items-end leading-tight" aria-live="off">
      <time dateTime={now.toISOString()} className="tabular text-sm font-semibold text-foreground">
        {formatTime(now)}
      </time>
      <span className="text-[11px] text-muted-foreground">{formatDate(now)}</span>
    </div>
  );
}
