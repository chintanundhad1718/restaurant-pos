"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  branches,
  currentStaff,
  DEFAULT_OPENING_CASH,
  DEFAULT_TERMINAL,
} from "@/data/restaurant";
import type { Shift, StaffMember } from "@/types/restaurant";
import { useSettingsStore } from "@/store/settings-store";
import { isApiEnabled } from "@/services/api-client";
import type { ApiUser } from "@/services/auth.service";

/** Sample shift that started at 9:00 AM today. */
function sampleShift(): Shift {
  const start = new Date();
  start.setHours(9, 0, 0, 0);
  return {
    status: "active",
    startedAt: start.toISOString(),
    terminal: DEFAULT_TERMINAL,
    openingCash: DEFAULT_OPENING_CASH,
  };
}

/**
 * checking: asking the API who is logged in (first load only).
 * authenticated: a staff member is logged in. Sample mode (no API) is always authenticated.
 * guest: nobody is logged in, the login page must be shown.
 */
export type AuthStatus = "checking" | "authenticated" | "guest";

interface SessionState {
  authStatus: AuthStatus;
  branchId: string;
  staff: StaffMember;
  shift: Shift;
  /** Store the staff member the API returned after login, PIN switch or /api/me. */
  setUser: (user: ApiUser) => void;
  /** Forget the logged in staff member, after logout or a 401. */
  clearUser: () => void;
  setBranch: (branchId: string) => void;
  /** Opens the cash drawer shift of this terminal. In API mode the server saves it first; false when refused. */
  startShift: (openingCash: number) => Promise<boolean>;
  endShift: () => Promise<boolean>;
}

/** Turn the API user into the StaffMember shape the screens already use. */
function toStaffMember(user: ApiUser): StaffMember {
  return {
    id: user.staff_code,
    name: user.name,
    initials: user.initials,
    role: user.role,
    email: user.email,
    permissions: user.permissions,
    canResetSampleData: user.can_reset_sample_data === true,
  };
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      authStatus: isApiEnabled ? "checking" : "authenticated",
      branchId: branches[0].id,
      staff: currentStaff,
      shift: sampleShift(),
      setUser: (user) =>
        set((s) => {
          // The API branch is matched to the local branch list by its code, for example "BLR-KOR".
          const branch = user.branch
            ? useSettingsStore.getState().branches.find((b) => b.code === user.branch?.code)
            : undefined;
          return {
            authStatus: "authenticated",
            staff: toStaffMember(user),
            branchId: branch?.id ?? s.branchId,
          };
        }),
      clearUser: () => set({ authStatus: "guest", staff: currentStaff }),
      setBranch: (branchId) => set({ branchId }),
      startShift: async (openingCash) => {
        if (isApiEnabled) return shiftOnServer((api, terminal) => api.startShift(terminal, openingCash));
        set((s) => ({
          shift: {
            ...s.shift,
            status: "active",
            startedAt: new Date().toISOString(),
            openingCash,
          },
        }));
        return true;
      },
      endShift: async () => {
        if (isApiEnabled) return shiftOnServer((api, terminal) => api.endShift(terminal));
        set((s) => ({ shift: { ...s.shift, status: "closed", startedAt: null } }));
        return true;
      },
    }),
    {
      name: "pos-session",
      storage: createJSONStorage(() => localStorage),
      // In API mode the shift comes from the server with the orders, so only the branch is kept.
      partialize: (s) => (isApiEnabled ? { branchId: s.branchId } : { branchId: s.branchId, shift: s.shift }),
      skipHydration: true,
    },
  ),
);

/**
 * Sends a shift change and shows the shift the server answers with.
 * The service is loaded on use, because it reads this store (no import loop).
 */
async function shiftOnServer(
  send: (api: typeof import("@/services/backoffice.service").backofficeService, terminal: string) => Promise<Shift>,
): Promise<boolean> {
  const [{ backofficeService }, { ApiError }, { toast }] = await Promise.all([
    import("@/services/backoffice.service"),
    import("@/services/api-client"),
    import("sonner"),
  ]);
  try {
    const shift = await send(backofficeService, useSessionStore.getState().shift.terminal);
    useSessionStore.setState({ shift });
    return true;
  } catch (err) {
    toast.error(err instanceof ApiError ? err.message : "Cannot reach the server. Check the connection and try again.");
    return false;
  }
}

/** Shift of this terminal from the open shifts of the branch (sent with GET /api/pos). */
export function applyCashShifts(open: Shift[]) {
  useSessionStore.setState((s) => {
    const mine = open.find((x) => x.terminal === s.shift.terminal);
    return { shift: mine ?? { ...s.shift, status: "closed", startedAt: null } };
  });
}

export function useCurrentBranch() {
  const branchId = useSessionStore((s) => s.branchId);
  const list = useSettingsStore((s) => s.branches);
  return list.find((b) => b.id === branchId) ?? list[0] ?? branches[0];
}
