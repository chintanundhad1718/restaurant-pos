"use client";

import Link from "next/link";
import { LayoutDashboard, ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { NavItem } from "@/config/navigation";

/** Shown in place of a screen the logged in staff member is not allowed to open. */
export function NoAccess({ item }: { item: NavItem }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 py-16 text-center">
      <span className="grid size-16 place-items-center rounded-2xl bg-destructive/10 text-destructive">
        <ShieldX className="size-7" aria-hidden />
      </span>
      <h1 className="mt-4 text-lg font-semibold">You cannot open {item.title}</h1>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        Your role does not have access to this screen. Ask a manager or the owner if you need it, or switch to a
        staff member who has access.
      </p>
      <Button asChild variant="outline" size="lg" className="mt-6">
        <Link href="/dashboard">
          <LayoutDashboard />
          Go to dashboard
        </Link>
      </Button>
    </div>
  );
}
