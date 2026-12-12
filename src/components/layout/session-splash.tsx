"use client";

import { Loader2, RefreshCw, WifiOff } from "lucide-react";
import { LogoMark } from "@/components/common/logo";
import { Button } from "@/components/ui/button";

/** Full screen shown while the login check runs, or when the API cannot be reached. */
export function SessionSplash({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return (
    <div className="grid h-dvh place-items-center bg-background px-4">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center" role="status" aria-live="polite">
        <LogoMark className="size-11" />
        {error ? (
          <>
            <WifiOff className="size-6 text-destructive" aria-hidden />
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" size="lg" onClick={onRetry}>
              <RefreshCw />
              Try again
            </Button>
          </>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Checking your session…
          </p>
        )}
      </div>
    </div>
  );
}
