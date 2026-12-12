"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface QtyStepperProps {
  value: number;
  onDecrement: () => void;
  onIncrement: () => void;
  min?: number;
  max?: number;
  size?: "sm" | "md" | "lg";
  /** Show a trash icon instead of minus when the value is 1 */
  trashAtOne?: boolean;
  /** Turns off the minus (or trash) button, for example on a bill that has a payment */
  decrementDisabled?: boolean;
  label?: string;
  className?: string;
}

const sizes = {
  sm: { box: "h-8", btn: "w-8", icon: "size-3.5", text: "min-w-7 text-sm" },
  md: { box: "h-9", btn: "w-9", icon: "size-4", text: "min-w-8 text-sm" },
  lg: { box: "h-11", btn: "w-11", icon: "size-4", text: "min-w-10 text-base" },
};

export function QtyStepper({
  value,
  onDecrement,
  onIncrement,
  min = 0,
  max = 99,
  size = "md",
  trashAtOne = false,
  decrementDisabled = false,
  label = "quantity",
  className,
}: QtyStepperProps) {
  const s = sizes[size];
  const showTrash = trashAtOne && value <= 1;
  return (
    <div
      className={cn("inline-flex items-center overflow-hidden rounded-lg border bg-background", s.box, className)}
      role="group"
      aria-label={label}
    >
      <button
        type="button"
        onClick={onDecrement}
        disabled={decrementDisabled || (value <= min && !showTrash)}
        aria-label={showTrash ? "Remove" : "Decrease"}
        className={cn(
          "grid h-full place-items-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40",
          showTrash && "hover:text-destructive",
          s.btn,
        )}
      >
        {showTrash ? <Trash2 className={s.icon} /> : <Minus className={s.icon} />}
      </button>
      <span className={cn("tabular text-center font-semibold", s.text)} aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        onClick={onIncrement}
        disabled={value >= max}
        aria-label="Increase"
        className={cn(
          "grid h-full place-items-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40",
          s.btn,
        )}
      >
        <Plus className={s.icon} />
      </button>
    </div>
  );
}
