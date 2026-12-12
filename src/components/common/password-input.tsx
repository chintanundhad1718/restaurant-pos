"use client";

import { forwardRef, useState } from "react";
import { ArrowUpCircle, Eye, EyeOff, Lock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type PasswordInputProps = Omit<React.ComponentProps<"input">, "type"> & {
  /** Shows a lock icon on the left, like the login page. */
  withIcon?: boolean;
  /** Called when the eye button shows or hides the text. */
  onVisibleChange?: (visible: boolean) => void;
};

/**
 * Password box with a show/hide eye button and a Caps Lock warning.
 * The warning has the id `${id}-caps`, so the input can point to it.
 */
export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput({ id, withIcon = false, className, onVisibleChange, onKeyDown, onKeyUp, onBlur, ...props }, ref) {
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  /** Caps Lock state is only known from keyboard events. */
  function trackCapsLock(e: React.KeyboardEvent<HTMLInputElement>) {
    setCapsLock(e.getModifierState("CapsLock"));
  }

  const describedBy = [props["aria-describedby"], capsLock ? `${id}-caps` : ""].filter(Boolean).join(" ") || undefined;

  return (
    <div className="grid gap-1.5">
      <div className="relative">
        {withIcon && <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />}
        <Input
          ref={ref}
          id={id}
          type={visible ? "text" : "password"}
          {...props}
          aria-describedby={describedBy}
          onKeyDown={(e) => {
            trackCapsLock(e);
            onKeyDown?.(e);
          }}
          onKeyUp={(e) => {
            trackCapsLock(e);
            onKeyUp?.(e);
          }}
          onBlur={(e) => {
            setCapsLock(false);
            onBlur?.(e);
          }}
          className={cn(withIcon ? "pl-10" : "", "pr-10", className)}
        />
        <button
          type="button"
          onClick={() => {
            setVisible((v) => !v);
            onVisibleChange?.(!visible);
          }}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {capsLock && (
        <p id={`${id}-caps`} className="flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
          <ArrowUpCircle className="size-3.5" />
          Caps Lock is on
        </p>
      )}
    </div>
  );
});
