"use client";

import { useState } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { PasswordInput } from "@/components/common/password-input";
import { Field } from "@/components/common/ui-kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError, fieldErrors } from "@/services/api-client";
import { authService } from "@/services/auth.service";

export const MIN_PASSWORD = 8;

type Errors = Partial<Record<"current" | "password" | "confirm", string>>;

/** Same checks as the API, so most mistakes are shown before anything is sent. */
export function checkNewPassword(password: string, confirm: string): Errors {
  const e: Errors = {};
  if (!password) e.password = "Enter a new password.";
  else if (password.length < MIN_PASSWORD) e.password = `Password must be at least ${MIN_PASSWORD} characters.`;
  if (password && !confirm) e.confirm = "Type the new password again.";
  else if (password && confirm !== password) e.confirm = "The two passwords are not the same.";
  return e;
}

/** Maps API field names to the boxes of these forms. */
function serverErrors(err: unknown): Errors {
  const f = fieldErrors(err);
  const e: Errors = {};
  if (f.current_password) e.current = f.current_password;
  if (f.password) e.password = f.password;
  if (!e.current && !e.password && err instanceof ApiError && err.status !== 422) e.password = err.message;
  return e;
}

function NewPasswordFields({ password, confirm, errors, onPassword, onConfirm, disabled }: { password: string; confirm: string; errors: Errors; onPassword: (v: string) => void; onConfirm: (v: string) => void; disabled: boolean }) {
  return (
    <>
      <Field id="pw-new" label="New password" error={errors.password} hint={`At least ${MIN_PASSWORD} characters.`}>
        <PasswordInput
          id="pw-new"
          autoComplete="new-password"
          value={password}
          disabled={disabled}
          onChange={(e) => onPassword(e.target.value)}
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={errors.password ? "pw-new-error" : undefined}
        />
      </Field>
      <Field id="pw-confirm" label="Type it again" error={errors.confirm}>
        <PasswordInput
          id="pw-confirm"
          autoComplete="new-password"
          value={confirm}
          disabled={disabled}
          onChange={(e) => onConfirm(e.target.value)}
          aria-invalid={errors.confirm ? true : undefined}
          aria-describedby={errors.confirm ? "pw-confirm-error" : undefined}
        />
      </Field>
    </>
  );
}

/** User menu > Change password. Needs the current password. This device stays logged in. */
export function ChangeMyPasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  function reset(o: boolean) {
    if (saving) return;
    if (!o) {
      setCurrent("");
      setPassword("");
      setConfirm("");
      setErrors({});
    }
    onOpenChange(o);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const found: Errors = { ...(current ? {} : { current: "Enter your current password." }), ...checkNewPassword(password, confirm) };
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(found.current ? "pw-current" : found.password ? "pw-new" : "pw-confirm")?.focus();
      return;
    }
    setSaving(true);
    try {
      const res = await authService.changeMyPassword(current, password);
      toast.success(res.message, { description: "You are logged out on your other devices." });
      setSaving(false);
      reset(false);
    } catch (err) {
      setErrors(serverErrors(err));
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogContent className="sm:max-w-md">
        <form noValidate onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Change my password</DialogTitle>
            <DialogDescription>You stay logged in on this device. Your other devices are logged out.</DialogDescription>
          </DialogHeader>
          <Field id="pw-current" label="Current password" error={errors.current}>
            <PasswordInput
              id="pw-current"
              autoComplete="current-password"
              autoFocus
              value={current}
              disabled={saving}
              onChange={(e) => {
                setCurrent(e.target.value);
                setErrors((x) => ({ ...x, current: undefined }));
              }}
              aria-invalid={errors.current ? true : undefined}
              aria-describedby={errors.current ? "pw-current-error" : undefined}
            />
          </Field>
          <NewPasswordFields
            password={password}
            confirm={confirm}
            errors={errors}
            disabled={saving}
            onPassword={(v) => {
              setPassword(v);
              setErrors((x) => ({ ...x, password: undefined }));
            }}
            onConfirm={(v) => {
              setConfirm(v);
              setErrors((x) => ({ ...x, confirm: undefined }));
            }}
          />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={() => reset(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : <KeyRound />}
              {saving ? "Saving…" : "Change password"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Staff screen: the owner or a manager sets a new password for another staff member. */
export function StaffPasswordDialog({ employee, onClose }: { employee: { id: string; name: string } | null; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  function close() {
    if (saving) return;
    setPassword("");
    setConfirm("");
    setErrors({});
    onClose();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!employee || saving) return;
    const found = checkNewPassword(password, confirm);
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(found.password ? "pw-new" : "pw-confirm")?.focus();
      return;
    }
    setSaving(true);
    try {
      const res = await authService.changeStaffPassword(employee.id, password);
      toast.success(res.message, { description: "Give them the new password in person, not by chat or email." });
      setSaving(false);
      close();
    } catch (err) {
      setErrors(serverErrors(err));
      setSaving(false);
    }
  }

  return (
    <Dialog open={!!employee} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-md">
        <form noValidate onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Change password{employee ? ` for ${employee.name}` : ""}</DialogTitle>
            <DialogDescription>They are logged out on every device and must log in with the new password. They also get an email about the change.</DialogDescription>
          </DialogHeader>
          <NewPasswordFields
            password={password}
            confirm={confirm}
            errors={errors}
            disabled={saving}
            onPassword={(v) => {
              setPassword(v);
              setErrors((x) => ({ ...x, password: undefined }));
            }}
            onConfirm={(v) => {
              setConfirm(v);
              setErrors((x) => ({ ...x, confirm: undefined }));
            }}
          />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={close}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : <KeyRound />}
              {saving ? "Saving…" : "Change password"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
