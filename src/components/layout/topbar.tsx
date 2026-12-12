"use client";

import { Menu, Search } from "lucide-react";
import { Kbd } from "@/components/common/kbd";
import { LogoMark } from "@/components/common/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCurrentBranch } from "@/store/session-store";
import { useSettingsStore } from "@/store/settings-store";
import { useUiStore } from "@/store/ui-store";
import { BranchSelector } from "./branch-selector";
import { LiveClock } from "./live-clock";
import { NotificationsMenu } from "./notifications-menu";
import { ShiftIndicator } from "./shift-indicator";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

export function Topbar() {
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen);
  const setSearchOpen = useUiStore((s) => s.setSearchOpen);
  const branch = useCurrentBranch();
  const restaurant = useSettingsStore((s) => s.restaurant);

  return (
    <header className="flex h-16 shrink-0 items-stretch border-b bg-card print:hidden">
      {/* Brand block lines up with the sidebar below it */}
      <div
        className={cn(
          "hidden shrink-0 items-center gap-3 bg-sidebar px-[18px] transition-[width] duration-200 md:flex",
          collapsed ? "w-[72px]" : "w-[248px]",
        )}
      >
        <LogoMark />
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[15px] font-semibold text-white">{restaurant.name}</p>
            <p className="truncate text-[11px] text-sidebar-muted">{branch.code} · Restaurant POS</p>
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-2 px-3 sm:gap-3 sm:px-4 lg:px-5">
        <Button
          variant="ghost"
          size="icon-lg"
          className="md:hidden"
          aria-label="Open navigation"
          onClick={() => setMobileNavOpen(true)}
        >
          <Menu className="size-5" />
        </Button>
        <div className="flex items-center gap-2 md:hidden">
          <LogoMark className="size-8" />
          <span className="hidden text-sm font-semibold min-[420px]:inline">{restaurant.name}</span>
        </div>

        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="hidden h-10 w-full max-w-md items-center gap-2.5 rounded-lg border bg-background px-3 text-sm text-muted-foreground transition-colors outline-none hover:border-input hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/40 sm:flex"
        >
          <Search className="size-4" />
          <span className="truncate">Search screens, actions…</span>
          <span className="ml-auto flex gap-1">
            <Kbd>Ctrl</Kbd>
            <Kbd>K</Kbd>
          </span>
        </button>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <Button
            variant="ghost"
            size="icon-lg"
            className="sm:hidden"
            aria-label="Search"
            onClick={() => setSearchOpen(true)}
          >
            <Search className="size-[18px]" />
          </Button>
          <BranchSelector className="hidden lg:flex" />
          <ShiftIndicator />
          <div className="hidden border-x px-3 xl:block">
            <LiveClock />
          </div>
          <ThemeToggle />
          <NotificationsMenu />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
