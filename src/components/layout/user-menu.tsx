"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Keyboard, KeyRound, LogOut, Monitor, Moon, Sun, UserRound, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { useTheme } from "next-themes";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePermission } from "@/hooks/use-permission";
import { ChangeMyPasswordDialog } from "@/features/auth/password-dialogs";
import { SwitchUserDialog } from "@/features/auth/switch-user-dialog";
import { isApiEnabled } from "@/services/api-client";
import { authService } from "@/services/auth.service";
import { resumeLive, stopLive } from "@/services/live";
import { useSessionStore } from "@/store/session-store";
import { useUiStore } from "@/store/ui-store";

const roleLabel = {
  owner: "Owner",
  manager: "Manager",
  cashier: "Cashier",
  waiter: "Waiter",
  chef: "Chef",
} as const;

export function UserMenu() {
  const staff = useSessionStore((s) => s.staff);
  const setShortcutsOpen = useUiStore((s) => s.setShortcutsOpen);
  const { theme, setTheme } = useTheme();
  const [switchOpen, setSwitchOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const canOpenStaff = usePermission().can("staff.manage");

  async function logout() {
    await stopLive();
    try {
      await authService.logout();
    } catch {
      // The session may already be gone on the server. Log out here anyway.
    }
    useSessionStore.getState().clearUser();
    // Nobody is logged in now, so nothing connects; the next login may connect again.
    resumeLive();
    toast.success("Logged out");
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Account menu for ${staff.name}`}
            className="flex h-10 items-center gap-2.5 rounded-lg pr-1.5 pl-1 transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 aria-expanded:bg-muted"
          >
            <Avatar className="size-8">
              <AvatarFallback className="bg-navy text-xs font-semibold text-white dark:bg-brand/20 dark:text-brand">
                {staff.initials}
              </AvatarFallback>
            </Avatar>
            <span className="hidden text-left leading-tight whitespace-nowrap xl:block">
              <span className="block text-sm font-semibold">{staff.name}</span>
              <span className="block text-[11px] text-muted-foreground">{roleLabel[staff.role]}</span>
            </span>
            <ChevronDown className="hidden size-4 text-muted-foreground xl:block" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="font-normal">
            <p className="text-sm font-semibold text-foreground">{staff.name}</p>
            <p className="truncate text-xs text-muted-foreground">{staff.email}</p>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {canOpenStaff && (
            <DropdownMenuItem asChild>
              <Link href="/staff">
                <UserRound />
                My profile
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setShortcutsOpen(true)}>
            <Keyboard />
            Keyboard shortcuts
            <DropdownMenuShortcut>?</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Sun className="dark:hidden" />
              <Moon className="hidden dark:block" />
              Theme
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
                <DropdownMenuRadioItem value="light">
                  <Sun />
                  Light
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="dark">
                  <Moon />
                  Dark
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="system">
                  <Monitor />
                  System
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          {isApiEnabled && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setPasswordOpen(true)}>
                <KeyRound />
                Change password
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setSwitchOpen(true)}>
                <UsersRound />
                Switch user
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => void logout()}>
                <LogOut />
                Log out
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {isApiEnabled && <SwitchUserDialog open={switchOpen} onOpenChange={setSwitchOpen} />}
      {isApiEnabled && <ChangeMyPasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />}
    </>
  );
}
