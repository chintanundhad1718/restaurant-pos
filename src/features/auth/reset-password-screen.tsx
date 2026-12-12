"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, KeyRound, Loader2, LogIn } from "lucide-react";
import { PasswordInput } from "@/components/common/password-input";
import { Button } from "@/components/ui/button";
import { AuthShell } from "@/features/auth/auth-shell";
import { LoginMascot, type MascotMood } from "@/features/auth/login-mascot";
import { checkNewPassword, MIN_PASSWORD } from "@/features/auth/password-dialogs";
import { ApiError, fieldErrors, isApiEnabled } from "@/services/api-client";
import { authService } from "@/services/auth.service";

type Errors = Partial<Record<"password" | "confirm" | "link", string>>;

/** /reset-password?token=...&email=...: the page the reset email links to. */
export function ResetPasswordScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const email = params.get("email") ?? "";
  const linkMissing = !token || !email;

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [focus, setFocus] = useState<"password" | null>(null);
  const [showing, setShowing] = useState(false);

  useEffect(() => {
    if (!isApiEnabled) router.replace("/dashboard");
  }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending || linkMissing) return;
    const found = checkNewPassword(password, confirm);
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(found.password ? "reset-password" : "reset-confirm")?.focus();
      return;
    }
    setPending(true);
    try {
      await authService.resetPassword(token, email, password);
      setDone(true);
    } catch (err) {
      const f = fieldErrors(err);
      setErrors({ password: f.password, link: f.token ?? f.email ?? (err instanceof ApiError ? (f.password ? undefined : err.message) : "Cannot reach the server. Check that the API is running, then try again.") });
    } finally {
      setPending(false);
    }
  }

  const hasError = Object.values(errors).some(Boolean) || linkMissing;
  const mood: MascotMood = done ? "success" : hasError ? "error" : focus === "password" ? (showing ? "peek" : "cover") : "idle";

  return (
    <AuthShell>
      <LoginMascot mood={mood} className="lg-rise mb-4 size-24 self-center sm:size-28" />

      {done ? (
        <div className="lg-rise grid gap-5">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Password changed</h1>
            <p role="status" className="mt-2 text-sm text-muted-foreground">
              Your password has been reset. You were logged out on all devices. Log in with your new password.
            </p>
          </div>
          <Button asChild variant="brand" size="lg" className="h-11 w-full text-base">
            <Link href={`/login`}>
              <LogIn /> Log in
            </Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="lg-rise mb-8" style={{ animationDelay: "60ms" }}>
            <h1 className="text-2xl font-semibold tracking-tight">Set a new password</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {email ? <>For {email}.</> : null} Choose a password with at least {MIN_PASSWORD} characters.
            </p>
          </div>

          {linkMissing ? (
            <LinkProblem message="This reset link is not complete. Open the link from the email again, or ask for a new one." />
          ) : (
            <form
              onSubmit={submit}
              noValidate
              aria-busy={pending}
              className="lg-rise grid gap-5"
              style={{ animationDelay: "120ms" }}
              onFocus={(e) => setFocus(e.target instanceof HTMLInputElement ? "password" : null)}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(null);
              }}
            >
              {/* Lets password managers save the new password for the right account. */}
              <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />

              <div className="grid gap-2">
                <label htmlFor="reset-password" className="text-sm font-medium">
                  New password
                </label>
                <PasswordInput
                  id="reset-password"
                  withIcon
                  autoFocus
                  autoComplete="new-password"
                  value={password}
                  onVisibleChange={setShowing}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrors((x) => ({ ...x, password: undefined }));
                  }}
                  aria-invalid={errors.password ? true : undefined}
                  aria-describedby={errors.password ? "reset-password-error" : undefined}
                  className="h-11 text-base"
                />
                {errors.password && <Message id="reset-password-error">{errors.password}</Message>}
              </div>

              <div className="grid gap-2">
                <label htmlFor="reset-confirm" className="text-sm font-medium">
                  Type it again
                </label>
                <PasswordInput
                  id="reset-confirm"
                  withIcon
                  autoComplete="new-password"
                  value={confirm}
                  onVisibleChange={setShowing}
                  onChange={(e) => {
                    setConfirm(e.target.value);
                    setErrors((x) => ({ ...x, confirm: undefined }));
                  }}
                  aria-invalid={errors.confirm ? true : undefined}
                  aria-describedby={errors.confirm ? "reset-confirm-error" : undefined}
                  className="h-11 text-base"
                />
                {errors.confirm && <Message id="reset-confirm-error">{errors.confirm}</Message>}
              </div>

              {errors.link && <LinkProblem message={errors.link} />}

              <Button type="submit" variant="brand" size="lg" disabled={pending} className="h-11 w-full text-base">
                {pending ? <Loader2 className="animate-spin" /> : <KeyRound />}
                {pending ? "Saving…" : "Set new password"}
              </Button>
            </form>
          )}

          <Link href="/login" className="lg-rise mt-6 inline-flex items-center gap-1.5 self-center rounded text-sm font-medium text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/40">
            <ArrowLeft className="size-4" /> Back to log in
          </Link>
        </>
      )}
    </AuthShell>
  );
}

function Message({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-1.5 text-sm text-destructive">
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** A link that cannot be used: explain and offer a new one. */
function LinkProblem({ message }: { message: string }) {
  return (
    <div id="reset-link-error" role="alert" className="grid gap-2 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
      <p className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 size-4 shrink-0" />
        <span>{message}</span>
      </p>
      <Link href="/forgot-password" className="justify-self-start font-medium underline underline-offset-2">
        Ask for a new link
      </Link>
    </div>
  );
}
