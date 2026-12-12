"use client";

import { useState } from "react";
import { Clock, LogIn, LogOut, Monitor, Wallet } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useNow } from "@/hooks/use-now";
import { formatDuration, formatINR, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useSessionStore } from "@/store/session-store";
import { DEFAULT_OPENING_CASH } from "@/data/restaurant";

function StartShiftDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const startShift = useSessionStore((s) => s.startShift);
  const [value, setValue] = useState(String(DEFAULT_OPENING_CASH));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const amount = Number(value);
    if (value.trim() === "" || Number.isNaN(amount)) {
      setError("Enter the opening cash amount.");
      return;
    }
    if (amount < 0) {
      setError("Opening cash cannot be negative.");
      return;
    }
    if (amount > 1_000_000) {
      setError("Amount looks too high. Please check and try again.");
      return;
    }
    setSaving(true);
    const ok = await startShift(amount);
    setSaving(false);
    if (!ok) return;
    toast.success("Shift started", { description: `Opening cash ${formatINR(amount)}` });
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) setError(null);
        onOpenChange(o);
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={handleSubmit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Start shift</DialogTitle>
            <DialogDescription>Count the cash drawer and enter the opening amount.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <label htmlFor="opening-cash" className="text-sm font-medium">
              Opening cash (₹)
            </label>
            <Input
              id="opening-cash"
              inputMode="decimal"
              autoFocus
              value={value}
              onChange={(e) => {
                setValue(e.target.value.replace(/[^\d.]/g, ""));
                setError(null);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "opening-cash-error" : undefined}
              className="h-10 text-base tabular"
            />
            {error && (
              <p id="opening-cash-error" className="text-xs text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" size="lg" disabled={saving}>
              <LogIn />
              Start shift
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ShiftIndicator() {
  const shift = useSessionStore((s) => s.shift);
  const endShift = useSessionStore((s) => s.endShift);
  const now = useNow(30_000);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [startOpen, setStartOpen] = useState(false);

  const active = shift.status === "active" && shift.startedAt;
  const startedAt = shift.startedAt ? new Date(shift.startedAt) : null;
  const duration = startedAt && now ? formatDuration(startedAt, now) : null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={active ? `On shift${duration ? ` for ${duration}` : ""}` : "No active shift"}
            className={cn(
              "flex h-9 items-center gap-2 rounded-full border px-3 text-xs font-medium whitespace-nowrap transition-colors outline-none",
              "focus-visible:ring-3 focus-visible:ring-ring/40",
              active
                ? "border-available/25 bg-available-soft text-available hover:border-available/50"
                : "border-border bg-muted text-muted-foreground hover:bg-accent",
            )}
          >
            <span className="relative flex size-2">
              {active && (
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-available opacity-60" />
              )}
              <span
                className={cn(
                  "relative inline-flex size-2 rounded-full",
                  active ? "bg-available" : "bg-muted-foreground/50",
                )}
              />
            </span>
            <span className="hidden sm:inline">{active ? "On shift" : "Shift closed"}</span>
            {active && duration && <span className="tabular hidden opacity-80 xl:inline">· {duration}</span>}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>Shift details</DropdownMenuLabel>
          <div className="grid gap-2 px-2 py-1.5 text-sm">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Clock className="size-4" />
              <span>Started</span>
              <span className="tabular ml-auto font-medium text-foreground">
                {startedAt ? formatTime(startedAt) : "Not started"}
              </span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Monitor className="size-4" />
              <span>Terminal</span>
              <span className="ml-auto font-medium text-foreground">{shift.terminal}</span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Wallet className="size-4" />
              <span>Opening cash</span>
              <span className="tabular ml-auto font-medium text-foreground">
                {active ? formatINR(shift.openingCash) : "—"}
              </span>
            </div>
          </div>
          <DropdownMenuSeparator />
          {active ? (
            <DropdownMenuItem variant="destructive" onSelect={() => setConfirmEnd(true)}>
              <LogOut />
              End shift
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => setStartOpen(true)}>
              <LogIn />
              Start shift
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={confirmEnd}
        onOpenChange={setConfirmEnd}
        title="End this shift?"
        description="Make sure all bills are settled and the cash drawer is counted. You will need to start a new shift to take payments."
        confirmLabel="End shift"
        destructive
        onConfirm={async () => {
          if (!(await endShift())) return;
          toast.success("Shift ended", { description: duration ? `Shift length ${duration}` : undefined });
        }}
      />
      <StartShiftDialog open={startOpen} onOpenChange={setStartOpen} />
    </>
  );
}
