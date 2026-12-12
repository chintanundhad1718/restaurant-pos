"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Loader2, Lock, UserRoundCheck } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ApiError } from "@/services/api-client";
import { authService, type PinStaff } from "@/services/auth.service";
import { useSessionStore } from "@/store/session-store";

/**
 * Lets another staff member of the same branch take over this terminal with their PIN.
 * Step 1: pick a staff tile. Step 2: enter the PIN.
 */
export function SwitchUserDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const currentId = useSessionStore((s) => s.staff.id);
  const [staff, setStaff] = useState<PinStaff[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<PinStaff | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [pending, setPending] = useState(false);

  // Load the staff list each time the dialog opens, so new or removed staff show up.
  useEffect(() => {
    if (!open) return;
    let active = true;
    setStaff(null);
    setLoadError(null);
    setSelected(null);
    setPin("");
    setError(null);
    setLocked(false);
    authService
      .staff()
      .then((list) => active && setStaff(list))
      .catch((err) => active && setLoadError(err instanceof ApiError ? err.message : "Could not load the staff list."));
    return () => {
      active = false;
    };
  }, [open]);

  function pick(member: PinStaff) {
    setSelected(member);
    setPin("");
    setError(null);
    setLocked(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || pending) return;
    if (!/^\d{4,6}$/.test(pin)) {
      setError("The PIN must be 4 to 6 digits.");
      return;
    }

    setPending(true);
    setError(null);
    try {
      const user = await authService.switchWithPin(selected.staff_code, pin);
      useSessionStore.getState().setUser(user);
      toast.success(`Switched to ${user.name}`);
      onOpenChange(false);
    } catch (err) {
      setPin("");
      setLocked(err instanceof ApiError && err.status === 423);
      setError(err instanceof ApiError ? err.message : "Cannot reach the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {selected === null ? (
          <>
            <DialogHeader>
              <DialogTitle>Switch user</DialogTitle>
              <DialogDescription>Choose who is taking over this terminal.</DialogDescription>
            </DialogHeader>

            {loadError ? (
              <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {loadError}
              </p>
            ) : staff === null ? (
              <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground" role="status">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Loading staff…
              </p>
            ) : (
              <ul className="grid max-h-[50vh] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3" aria-label="Staff">
                {staff.map((member) => {
                  const isCurrent = member.staff_code === currentId;
                  const disabled = isCurrent || !member.has_pin;
                  return (
                    <li key={member.id}>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => pick(member)}
                        className={cn(
                          "flex w-full flex-col items-center gap-1.5 rounded-lg border p-3 text-center transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                          disabled ? "cursor-not-allowed opacity-50" : "hover:bg-muted",
                        )}
                      >
                        <Avatar className="size-10">
                          <AvatarFallback className="bg-navy text-xs font-semibold text-white dark:bg-brand/20 dark:text-brand">
                            {member.initials}
                          </AvatarFallback>
                        </Avatar>
                        <span className="line-clamp-1 text-sm font-medium">{member.name}</span>
                        <span className="text-[11px] text-muted-foreground">
                          {isCurrent ? "Current user" : member.has_pin ? member.role_label : "No PIN set"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Enter PIN</DialogTitle>
              <DialogDescription>
                {selected.name} · {selected.role_label}
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-1.5">
              <label htmlFor="switch-pin" className="text-sm font-medium">
                PIN
              </label>
              <Input
                id="switch-pin"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                autoFocus
                value={pin}
                disabled={locked}
                onChange={(e) => {
                  setPin(e.target.value.replace(/\D/g, "").slice(0, 6));
                  setError(null);
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "switch-pin-error" : undefined}
                className="h-11 text-center text-lg tracking-[0.5em] tabular"
              />
              {error && (
                <p id="switch-pin-error" role="alert" className="flex items-center gap-1.5 text-xs text-destructive">
                  {locked && <Lock className="size-3.5" aria-hidden />}
                  {error}
                </p>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" size="lg" onClick={() => setSelected(null)}>
                <ArrowLeft />
                Back
              </Button>
              <Button type="submit" variant="brand" size="lg" disabled={pending || locked || pin.length < 4}>
                {pending ? <Loader2 className="animate-spin" /> : <UserRoundCheck />}
                Switch
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
