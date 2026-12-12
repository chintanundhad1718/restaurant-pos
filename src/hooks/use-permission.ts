"use client";

import { useCallback } from "react";
import type { NavItem } from "@/config/navigation";
import { useSessionStore } from "@/store/session-store";
import type { Permission } from "@/types/backoffice";

/**
 * Permission checks for the logged in staff member.
 *
 * The list comes from GET /api/me. In sample mode (no API) the staff member has
 * no list, and everything stays allowed, as before.
 *
 * This only hides or disables things in the UI. The API checks the same
 * permission ids again on every request (the `permission:` route middleware).
 */
export function usePermission() {
  const permissions = useSessionStore((s) => s.staff.permissions);

  const can = useCallback((permission: Permission | undefined) => allows(permissions, permission), [permissions]);

  const canOpen = useCallback((item: Pick<NavItem, "permission">) => can(item.permission), [can]);

  return { can, canOpen };
}

/** The same check outside React, for example inside a key handler. */
export function canNow(permission: Permission | undefined): boolean {
  return allows(useSessionStore.getState().staff.permissions, permission);
}

function allows(permissions: string[] | undefined, permission: Permission | undefined): boolean {
  return permission === undefined || permissions === undefined || permissions.includes(permission);
}
