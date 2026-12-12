"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, Loader2, Mail, MailCheck, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthShell } from "@/features/auth/auth-shell";
import { LoginMascot, type MascotMood } from "@/features/auth/login-mascot";
import { ApiError, fieldErrors, isApiEnabled } from "@/services/api-client";
import { authService } from "@/services/auth.service";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** /forgot-password: asks for the staff email and sends a reset link. */
export function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState(useSearchParams().get("email") ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    // Without an API there are no accounts to reset.
    if (!isApiEnabled) router.replace("/dashboard");
  }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    const value = email.trim();
    const problem = !value ? "Enter your email address." : !EMAIL_PATTERN.test(value) ? "Enter a valid email address, like name@restaurant.com." : null;
    setError(problem);
    if (problem) {
      document.getElementById("forgot-email")?.focus();
      return;
    }
    setPending(true);
    try {
      const res = await authService.forgotPassword(value);
      setSent(res.message);
    } catch (err) {
      setError(fieldErrors(err).email ?? (err instanceof ApiError ? err.message : "Cannot reach the server. Check that the API is running, then try again."));
    } finally {
      setPending(false);
    }
  }

  const mood: MascotMood = sent ? "success" : error ? "error" : focused ? "email" : "idle";
  const look = Math.min(email.length, 32) / 16 - 1;

  return (
    <AuthShell>
      <LoginMascot mood={mood} look={look} className="lg-rise mb-4 size-24 self-center sm:size-28" />

      {sent ? (
        <div className="lg-rise grid gap-5">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <MailCheck className="size-6 text-brand-strong dark:text-brand" />
              Check your email
            </h1>
            <p role="status" className="mt-2 text-sm text-muted-foreground">
              {sent}
            </p>
          </div>
          <p className="text-sm text-muted-foreground">The link works once and expires in 60 minutes. No email after a few minutes? Ask your manager or the owner to change your password on the Staff screen.</p>
          <Button asChild variant="brand" size="lg" className="h-11 w-full text-base">
            <Link href="/login">
              <ArrowLeft /> Back to log in
            </Link>
          </Button>
          <button type="button" onClick={() => setSent(null)} className="justify-self-center rounded text-sm font-medium text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/40">
            Send to a different email
          </button>
        </div>
      ) : (
        <>
          <div className="lg-rise mb-8" style={{ animationDelay: "60ms" }}>
            <h1 className="text-2xl font-semibold tracking-tight">Forgot your password?</h1>
            <p className="mt-1 text-sm text-muted-foreground">Enter your staff email. We will send you a link to set a new password.</p>
          </div>

          <form onSubmit={submit} noValidate aria-busy={pending} className="lg-rise grid gap-5" style={{ animationDelay: "120ms" }}>
            <div className="grid gap-2">
              <label htmlFor="forgot-email" className="text-sm font-medium">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="forgot-email"
                  type="email"
                  autoComplete="username"
                  autoFocus
                  placeholder="name@restaurant.com"
                  value={email}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError(null);
                  }}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? "forgot-email-error" : undefined}
                  className="h-11 pl-10 text-base"
                />
              </div>
              {error && (
                <p id="forgot-email-error" role="alert" className="flex items-start gap-1.5 text-sm text-destructive">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{error}</span>
                </p>
              )}
            </div>

            <Button type="submit" variant="brand" size="lg" disabled={pending} className="h-11 w-full text-base">
              {pending ? <Loader2 className="animate-spin" /> : <Send />}
              {pending ? "Sending…" : "Send reset link"}
            </Button>
          </form>

          <Link href="/login" className="lg-rise mt-6 inline-flex items-center gap-1.5 self-center rounded text-sm font-medium text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/40">
            <ArrowLeft className="size-4" /> Back to log in
          </Link>
        </>
      )}
    </AuthShell>
  );
}
