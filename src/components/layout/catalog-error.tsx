"use client";

import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shown in place of the page when the menu, settings and tables could not be loaded from the API. */
export function CatalogError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 py-16 text-center" role="alert">
      <span className="grid size-16 place-items-center rounded-2xl bg-destructive/10 text-destructive">
        <WifiOff className="size-7" aria-hidden />
      </span>
      <h1 className="mt-4 text-lg font-semibold">Could not load the menu and tables</h1>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{message}</p>
      <Button variant="outline" size="lg" className="mt-6" onClick={onRetry}>
        <RefreshCw />
        Try again
      </Button>
    </div>
  );
}
