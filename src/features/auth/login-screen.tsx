"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowUpCircle,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
  LogIn,
  Mail,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthShell } from "@/features/auth/auth-shell";
import { LoginMascot, type MascotMood } from "@/features/auth/login-mascot";
import { ApiError, isApiEnabled } from "@/services/api-client";
import { authService } from "@/services/auth.service";
import { useSessionStore } from "@/store/session-store";
import { useSettingsStore } from "@/store/settings-store";

/** Only allow going back to a page of this app, never to another site. */
function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/login")) {
    return "/dashboard";
  }
  return value;
}

/** Simple shape check only; the server decides if the account exists. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginScreen() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  /** Message from the server (wrong login, locked account, no connection). Shown below the password. */
  const [error, setError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [checking, setChecking] = useState(true);
  const [focus, setFocus] = useState<"email" | "password" | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    // Branch list and restaurant name live in local storage; load them like the app shell does.
    useSettingsStore.persist.rehydrate();
    useSessionStore.persist.rehydrate();

    // Without an API there is nothing to log in to.
    if (!isApiEnabled) {
      router.replace("/dashboard");
      return;
    }

    // Already logged in (for example a second tab): go straight on.
    let active = true;
    authService
      .me()
      .then((user) => {
        if (!active) return;
        useSessionStore.getState().setUser(user);
        router.replace(next);
      })
      .catch(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [next, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;

    const trimmedEmail = email.trim();
    const emailProblem = !trimmedEmail
      ? "Enter your email address."
      : !EMAIL_PATTERN.test(trimmedEmail)
        ? "Enter a valid email address, like name@restaurant.com."
        : null;
    const passwordProblem = password ? null : "Enter your password.";
    setEmailError(emailProblem);
    setPasswordError(passwordProblem);
    setError(null);
    if (emailProblem || passwordProblem) {
      // Put the cursor in the first field that needs fixing.
      (emailProblem ? emailRef : passwordRef).current?.focus();
      return;
    }

    setPending(true);
    try {
      const user = await authService.login(trimmedEmail, password);
      useSessionStore.getState().setUser(user);
      // Give the chef a moment to smile, unless the user asked for less motion.
      setSuccess(true);
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        await new Promise((resolve) => setTimeout(resolve, 450));
      }
      router.replace(next);
    } catch (err) {
      setPassword("");
      setError(
        err instanceof ApiError ? err.message : "Cannot reach the server. Check that the API is running, then try again.",
      );
      setPending(false);
      // The password was cleared, so let the user type it again straight away.
      requestAnimationFrame(() => passwordRef.current?.focus());
    }
  }

  /** Caps Lock state is only known from keyboard events. */
  function trackCapsLock(e: React.KeyboardEvent<HTMLInputElement>) {
    setCapsLock(e.getModifierState("CapsLock"));
  }

  /** Keeps a field "in focus" while focus moves inside its box, for example to the show-password button. */
  function focusHandlers(field: "email" | "password") {
    return {
      onFocus: () => setFocus(field),
      onBlur: (e: React.FocusEvent<HTMLDivElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFocus((f) => (f === field ? null : f));
        }
      },
    };
  }

  const busy = pending || checking;
  const mood: MascotMood = success
    ? "success"
    : error || emailError || passwordError
      ? "error"
      : focus === "password"
        ? showPassword
          ? "peek"
          : "cover"
        : focus === "email"
          ? "email"
          : "idle";
  // Eyes move from left to right as the email gets longer.
  const look = Math.min(email.length, 32) / 16 - 1;

  return (
    <AuthShell>
          <LoginMascot mood={mood} look={look} className="lg-rise mb-4 size-24 self-center sm:size-28" />

          <div className="lg-rise mb-8" style={{ animationDelay: "60ms" }}>
            <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
            <p className="mt-1 text-sm text-muted-foreground">Log in with your staff email to open the POS.</p>
          </div>

          <form
            onSubmit={handleSubmit}
            noValidate
            aria-busy={busy}
            className="lg-rise grid gap-5"
            style={{ animationDelay: "120ms" }}
          >
            <div className="grid gap-2" {...focusHandlers("email")}>
              <label htmlFor="login-email" className="text-sm font-medium">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  ref={emailRef}
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  autoFocus
                  placeholder="name@restaurant.com"
                  value={email}
                  disabled={checking}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setEmailError(null);
                    setError(null);
                  }}
                  aria-invalid={emailError || error ? true : undefined}
                  aria-describedby={emailError ? "login-email-error" : undefined}
                  className="h-11 pl-10 text-base"
                />
              </div>
              {emailError && <FieldMessage id="login-email-error">{emailError}</FieldMessage>}
            </div>

            <div className="grid gap-2" {...focusHandlers("password")}>
              <label htmlFor="login-password" className="text-sm font-medium">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  ref={passwordRef}
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  disabled={checking}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setPasswordError(null);
                    setError(null);
                  }}
                  onKeyDown={trackCapsLock}
                  onKeyUp={trackCapsLock}
                  onBlur={() => setCapsLock(false)}
                  aria-invalid={passwordError || error ? true : undefined}
                  aria-describedby={
                    [passwordError ? "login-password-error" : "", error ? "login-error" : "", capsLock ? "login-caps" : ""]
                      .join(" ")
                      .trim() || undefined
                  }
                  className="h-11 px-10 text-base"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              {passwordError && <FieldMessage id="login-password-error">{passwordError}</FieldMessage>}
              {/* Wrong login or locked account: the server does not say which field is wrong, so it sits after the last field. */}
              {error && <FieldMessage id="login-error">{error}</FieldMessage>}
              {capsLock && (
                <p id="login-caps" className="flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                  <ArrowUpCircle className="size-3.5" />
                  Caps Lock is on
                </p>
              )}
              <Link
                href={email.trim() ? `/forgot-password?email=${encodeURIComponent(email.trim())}` : "/forgot-password"}
                className="justify-self-end rounded text-sm font-medium text-brand-strong outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 dark:text-brand"
              >
                Forgot password?
              </Link>
            </div>

            <Button type="submit" variant="brand" size="lg" disabled={busy} className="h-11 w-full text-base">
              {busy ? <Loader2 className="animate-spin" /> : <LogIn />}
              {checking ? "Checking session…" : pending ? "Logging in…" : "Log in"}
            </Button>
          </form>

          <div className="mt-8 flex gap-3 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" />
            <p>Staff on a shared terminal can switch user with their PIN after logging in.</p>
          </div>
    </AuthShell>
  );
}

/** Red message shown directly under the field it belongs to. */
function FieldMessage({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-1.5 text-sm text-destructive">
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
