"use client";

import { useMemo, useState } from "react";
import {
  Banknote,
  Clock,
  CreditCard,
  KeyRound,
  LogIn,
  LogOut,
  Pencil,
  ShieldCheck,
  Smartphone,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/page-header";
import { StaffPasswordDialog } from "@/features/auth/password-dialogs";
import { DataTable, Field, Segmented, StatCard } from "@/components/common/ui-kit";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { allPermissions } from "@/data/backoffice";
import { isApiEnabled } from "@/services/api-client";
import { useHydrated } from "@/hooks/use-hydrated";
import { usePermission } from "@/hooks/use-permission";
import { useNow } from "@/hooks/use-now";
import { round2 } from "@/lib/billing";
import { uid } from "@/lib/cart";
import { formatDuration, formatINR, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatMobile, isEmail, isMobile } from "@/lib/validators";
import { useBackofficeReady, useBackofficeStore } from "@/store/backoffice-store";
import { usePosStore } from "@/store/pos-store";
import { useSessionStore } from "@/store/session-store";
import type { Employee, Permission } from "@/types/backoffice";
import type { StaffRole } from "@/types/restaurant";

type Tab = "employees" | "shifts" | "roles" | "activity";
const roles: StaffRole[] = ["owner", "manager", "cashier", "waiter", "chef"];
const roleLabel: Record<StaffRole, string> = { owner: "Owner", manager: "Manager", cashier: "Cashier", waiter: "Waiter", chef: "Chef" };
const roleTint: Record<StaffRole, string> = {
  owner: "bg-navy text-white dark:bg-brand dark:text-brand-foreground",
  manager: "bg-billing-soft text-billing",
  cashier: "bg-reserved-soft text-reserved",
  waiter: "bg-available-soft text-available",
  chef: "bg-occupied-soft text-occupied",
};

/* --------------------------------- Employee -------------------------------- */

function EmployeeDialog({ employee, onClose }: { employee?: Employee; onClose: () => void }) {
  const employees = useBackofficeStore((s) => s.employees);
  const save = useBackofficeStore((s) => s.saveEmployee);
  const [d, setD] = useState({
    name: employee?.name ?? "",
    role: employee?.role ?? ("waiter" as StaffRole),
    phone: employee?.phone ?? "",
    email: employee?.email ?? "",
    active: employee?.active ?? true,
  });
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const myRole = useSessionStore((s) => s.staff.role);
  // Only the owner may appoint an owner (the API checks this too).
  const roleOptions = isApiEnabled && myRole !== "owner" && employee?.role !== "owner" ? roles.filter((r) => r !== "owner") : roles;
  const e: Record<string, string> = {};
  if (d.name.trim().split(/\s+/).length < 2) e.name = "Enter first and last name.";
  if (!isMobile(d.phone)) e.phone = "Enter a valid 10-digit mobile number.";
  else if (employees.some((x) => x.id !== employee?.id && x.phone.replace(/\D/g, "") === d.phone.replace(/\D/g, "").slice(-10))) e.phone = "Another employee has this number.";
  if (!isEmail(d.email)) e.email = "Enter a valid email.";
  // The last active owner can neither change role nor be set inactive.
  const lastActiveOwner = employee?.role === "owner" && employee.active && employees.filter((x) => x.role === "owner" && x.active).length === 1;
  if (lastActiveOwner && d.role !== "owner") e.role = "Keep at least one active owner.";
  if (lastActiveOwner && !d.active) e.active = "Keep at least one active owner. Make someone else owner first.";
  const err = (k: string) => (submitted ? e[k] : undefined);
  const p = (x: Partial<typeof d>) => setD((s) => ({ ...s, ...x }));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={async (ev) => {
            ev.preventDefault();
            setSubmitted(true);
            if (Object.keys(e).length || saving) return;
            const name = d.name.trim().replace(/\s+/g, " ");
            setSaving(true);
            const ok = await save({
              id: employee?.id ?? uid("stf"),
              name,
              initials: name.split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase(),
              role: d.role,
              phone: formatMobile(d.phone),
              email: d.email.trim(),
              active: d.active,
              joinedOn: employee?.joinedOn ?? new Date().toISOString(),
            });
            setSaving(false);
            if (!ok) return;
            toast.success(employee ? "Employee updated" : `${name} added`);
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>{employee ? "Edit employee" : "New employee"}</DialogTitle>
            <DialogDescription>
              The role sets what they can do. See Roles and permissions.
              {isApiEnabled && !employee && " After saving, use Password on their row to set their first password. A PIN is set on the server (php artisan pos:staff-credentials)."}
            </DialogDescription>
          </DialogHeader>
          <Field id="em-name" label="Full name" error={err("name")}>
            <Input id="em-name" autoFocus value={d.name} onChange={(x) => p({ name: x.target.value })} aria-invalid={!!err("name") || undefined} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="em-role" label="Role" error={err("role")}>
              <Select value={d.role} onValueChange={(v) => p({ role: v as StaffRole })}>
                <SelectTrigger id="em-role" className="w-full data-[size=default]:h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  {roleOptions.map((r) => (
                    <SelectItem key={r} value={r}>
                      {roleLabel[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field id="em-phone" label="Mobile" error={err("phone")}>
              <Input id="em-phone" inputMode="tel" value={d.phone} onChange={(x) => p({ phone: x.target.value })} className="tabular" aria-invalid={!!err("phone") || undefined} />
            </Field>
          </div>
          <Field id="em-email" label="Email" error={err("email")}>
            <Input id="em-email" type="email" value={d.email} onChange={(x) => p({ email: x.target.value })} aria-invalid={!!err("email") || undefined} />
          </Field>
          <label className="flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5">
            <span>
              <span className="block text-sm font-medium">Active</span>
              <span className="block text-xs text-muted-foreground">Inactive staff cannot log in or clock in.</span>
            </span>
            <Switch checked={d.active} onCheckedChange={(v) => p({ active: v })} />
          </label>
          {err("active") && (
            <p role="alert" className="-mt-2 text-xs text-destructive">
              {err("active")}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" size="lg" disabled={saving}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------ Cash drawer card ----------------------------- */

function CashDrawer() {
  const shift = useSessionStore((s) => s.shift);
  const payments = usePosStore((s) => s.payments);
  const [counted, setCounted] = useState("");
  const since = shift.startedAt ? new Date(shift.startedAt).getTime() : null;
  const inShift = payments.filter((p) => p.method === "cash" && since !== null && new Date(p.createdAt).getTime() >= since);
  const cashIn = inShift.filter((p) => p.status !== "failed").reduce((s, p) => s + p.amount + p.tip, 0);
  const cashOut = inShift.reduce((s, p) => s + p.refundedAmount, 0);
  const expected = round2(shift.openingCash + cashIn - cashOut);
  const c = Number(counted);
  const variance = counted.trim() === "" || Number.isNaN(c) ? null : round2(c - expected);

  if (shift.status !== "active") {
    return <p className="p-4 text-sm text-muted-foreground">No active shift. Start a shift from the top bar to track the cash drawer.</p>;
  }
  return (
    <div className="grid gap-4 p-4 md:grid-cols-2">
      <dl className="space-y-1.5 text-sm">
        {[
          ["Opening cash", formatINR(shift.openingCash)],
          [`Cash received (${inShift.length} payments, with tips)`, `+${formatINR(cashIn)}`],
          ["Cash refunds", `−${formatINR(cashOut)}`],
        ].map(([l, v]) => (
          <div key={l} className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{l}</dt>
            <dd className="tabular font-medium">{v}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t pt-1.5 text-base">
          <dt className="font-semibold">Expected in drawer</dt>
          <dd className="tabular font-bold">{formatINR(expected)}</dd>
        </div>
      </dl>
      <div className="space-y-2">
        <Field id="counted" label="Counted cash (₹)" hint="Count the drawer and enter the total to check for differences.">
          <Input id="counted" inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value.replace(/[^\d.]/g, ""))} className="tabular h-11 text-base" />
        </Field>
        {variance !== null && (
          <p
            role="status"
            className={cn(
              "rounded-lg px-3 py-2 text-sm font-semibold",
              variance === 0 ? "bg-available-soft text-available" : variance > 0 ? "bg-reserved-soft text-reserved" : "bg-urgent-soft text-urgent",
            )}
          >
            {variance === 0 ? "Drawer matches. No difference." : variance > 0 ? `Excess of ${formatINR(variance)}` : `Short by ${formatINR(Math.abs(variance))}`}
          </p>
        )}
      </div>
    </div>
  );
}

/* --------------------------------- Screen --------------------------------- */

export function StaffScreen() {
  const hydrated = useBackofficeReady(useHydrated(useBackofficeStore.persist));
  const { employees, shifts, rolePermissions, togglePermission, clockIn, clockOut } = useBackofficeStore();
  const myRole = useSessionStore((s) => s.staff.role);
  const myId = useSessionStore((s) => s.staff.id);
  const { can } = usePermission();
  // Same rules as the API: the owner changes anyone else's password, others with staff.manage
  // anyone else's except an owner's. Your own password is changed from the user menu.
  const canChangePassword = (e: Employee) => isApiEnabled && e.id !== myId && (myRole === "owner" || (can("staff.manage") && e.role !== "owner"));
  const [passwordFor, setPasswordFor] = useState<Employee | null>(null);
  /** Row or checkbox waiting for the server. */
  const [busyId, setBusyId] = useState<string | null>(null);
  // Same rules as the API: owners keep everything, nobody edits their own role or gives what they do not have.
  const canToggle = (r: StaffRole, perm: Permission) =>
    r !== "owner" && (!isApiEnabled || (r !== myRole && (rolePermissions[r].includes(perm) || can(perm))));
  const payments = usePosStore((s) => s.payments);
  const now = useNow(60_000);
  const [tab, setTab] = useState<Tab>("employees");
  const [editing, setEditing] = useState<Employee | "new" | null>(null);

  const openShift = (id: string) => shifts.find((s) => s.employeeId === id && !s.clockOut);
  const onShift = employees.filter((e) => openShift(e.id));
  const minutesToday = now
    ? shifts.reduce((m, s) => m + ((s.clockOut ? new Date(s.clockOut) : now).getTime() - new Date(s.clockIn).getTime()) / 60_000, 0)
    : 0;

  const cashiers = useMemo(() => {
    const map = new Map<string, { name: string; count: number; total: number; byMethod: Record<string, number>; refunds: number; failed: number; tips: number }>();
    for (const p of payments) {
      const cur = map.get(p.cashier) ?? { name: p.cashier, count: 0, total: 0, byMethod: { cash: 0, upi: 0, card: 0 }, refunds: 0, failed: 0, tips: 0 };
      if (p.status === "failed") cur.failed += 1;
      else {
        cur.count += 1;
        cur.total += p.amount;
        cur.byMethod[p.method] += p.amount;
        cur.refunds += p.refundedAmount;
        cur.tips += p.tip;
      }
      map.set(p.cashier, cur);
    }
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [payments]);

  if (!hydrated) {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6" aria-busy="true" aria-label="Loading staff">
        <PageHeader title="Staff" description="Employees, roles, shifts and cashier activity." />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Staff"
        description="Employees, roles, shifts and cashier activity."
        actions={
          <Button variant="brand" className="h-10" onClick={() => setEditing("new")}>
            <UserPlus /> Add employee
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Active employees" value={employees.filter((e) => e.active).length} icon={Users} tint="bg-reserved-soft text-reserved" hint={`${employees.length} in total`} />
        <StatCard label="On shift now" value={onShift.length} icon={Clock} tint="bg-available-soft text-available" hint={onShift.map((e) => e.name.split(" ")[0]).slice(0, 3).join(", ")} />
        <StatCard label="Hours today" value={now ? `${Math.floor(minutesToday / 60)}h ${Math.round(minutesToday % 60)}m` : "—"} icon={Clock} tint="bg-occupied-soft text-occupied" hint="All staff, including open shifts" />
        <StatCard label="Collected by cashiers" value={formatINR(Math.round(cashiers.reduce((s, c) => s + c.total - c.refunds, 0)))} icon={Wallet} tint="bg-brand-soft text-brand-strong dark:text-brand" hint="Net of refunds" />
      </div>

      <div className="rounded-xl border bg-card shadow-xs">
        <div className="border-b p-3">
          <Segmented
            label="Staff section"
            value={tab}
            onChange={setTab}
            options={[
              { value: "employees", label: "Employees", icon: Users },
              { value: "shifts", label: "Shifts", icon: Clock },
              { value: "roles", label: "Roles & permissions", icon: ShieldCheck },
              { value: "activity", label: "Cashier activity", icon: Wallet },
            ]}
          />
        </div>

        {tab === "employees" && (
          <DataTable
            minWidth={760}
            head={
              <>
                <th>Employee</th>
                <th>Role</th>
                <th>Mobile</th>
                <th>Status</th>
                <th>Joined</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </>
            }
          >
            {employees.map((e) => {
              const sh = openShift(e.id);
              return (
                <tr key={e.id} className={cn(!e.active && "opacity-60")}>
                  <td>
                    <div className="flex items-center gap-3">
                      <Avatar className="size-9">
                        <AvatarFallback className="text-xs font-semibold">{e.initials}</AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium">{e.name}</p>
                        <p className="text-xs text-muted-foreground">{e.email}</p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <Badge className={roleTint[e.role]}>{roleLabel[e.role]}</Badge>
                  </td>
                  <td className="tabular whitespace-nowrap">{e.phone}</td>
                  <td>
                    {!e.active ? (
                      <Badge variant="outline">Inactive</Badge>
                    ) : sh ? (
                      <Badge className="bg-available-soft text-available">On shift since {formatTime(new Date(sh.clockIn))}</Badge>
                    ) : (
                      <Badge variant="secondary">Off shift</Badge>
                    )}
                  </td>
                  <td className="whitespace-nowrap text-muted-foreground">{new Date(e.joinedOn).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</td>
                  <td className="text-right whitespace-nowrap">
                    {canChangePassword(e) && (
                      <Button variant="ghost" size="sm" onClick={() => setPasswordFor(e)} aria-label={`Change password for ${e.name}`}>
                        <KeyRound /> Password
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => setEditing(e)}>
                      <Pencil /> Edit
                    </Button>
                  </td>
                </tr>
              );
            })}
          </DataTable>
        )}

        {tab === "shifts" && (
          <DataTable
            minWidth={720}
            head={
              <>
                <th>Employee</th>
                <th>Clock in</th>
                <th>Clock out</th>
                <th>Hours</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </>
            }
          >
            {employees
              // Inactive staff still on shift stay listed, so they can be clocked out.
              .filter((e) => e.active || openShift(e.id))
              .map((e) => {
                const list = shifts.filter((s) => s.employeeId === e.id);
                const last = list[list.length - 1];
                const open = openShift(e.id);
                const mins = now ? list.reduce((m, s) => m + ((s.clockOut ? new Date(s.clockOut) : now).getTime() - new Date(s.clockIn).getTime()) / 60_000, 0) : 0;
                return (
                  <tr key={e.id}>
                    <td>
                      <p className="font-medium">{e.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {roleLabel[e.role]}
                        {!e.active && " · Inactive, clock out to close the shift"}
                      </p>
                    </td>
                    <td className="tabular">{last ? formatTime(new Date(last.clockIn)) : "—"}</td>
                    <td className="tabular">{last?.clockOut ? formatTime(new Date(last.clockOut)) : open ? <span className="text-available">Working</span> : "—"}</td>
                    <td className="tabular">{list.length ? (now ? formatDuration(new Date(0), new Date(mins * 60_000)) : "—") : "—"}</td>
                    <td className="text-right">
                      {open ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyId === e.id}
                          onClick={async () => {
                            setBusyId(e.id);
                            if (await clockOut(e.id)) toast.success(`${e.name} clocked out`);
                            setBusyId(null);
                          }}
                        >
                          <LogOut /> Clock out
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyId === e.id || !e.active}
                          onClick={async () => {
                            setBusyId(e.id);
                            if (await clockIn(e.id)) toast.success(`${e.name} clocked in`);
                            setBusyId(null);
                          }}
                        >
                          <LogIn /> Clock in
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
          </DataTable>
        )}

        {tab === "roles" && (
          <div>
            <p className="flex items-center gap-2 border-b px-4 py-2.5 text-xs text-muted-foreground">
              <KeyRound className="size-3.5" />
              {isApiEnabled
                ? "Owners always have every permission. You cannot change your own role, or give a permission you do not have. Changes apply at once."
                : "Owners always have every permission. Changes apply on the next login."}
            </p>
            <DataTable
              minWidth={760}
              head={
                <>
                  <th>Permission</th>
                  {roles.map((r) => (
                    <th key={r} className="text-center">
                      {roleLabel[r]}
                    </th>
                  ))}
                </>
              }
            >
              {allPermissions.map((perm, i) => (
                <tr key={perm.id}>
                  <td>
                    {(i === 0 || allPermissions[i - 1].group !== perm.group) && (
                      <span className="block text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">{perm.group}</span>
                    )}
                    <span className="font-medium">{perm.label}</span>
                  </td>
                  {roles.map((r) => (
                    <td key={r} className="text-center">
                      <Checkbox
                        checked={r === "owner" || rolePermissions[r].includes(perm.id)}
                        disabled={!canToggle(r, perm.id) || busyId === `${r}:${perm.id}`}
                        aria-label={`${roleLabel[r]}: ${perm.label}`}
                        onCheckedChange={async () => {
                          const had = rolePermissions[r].includes(perm.id);
                          setBusyId(`${r}:${perm.id}`);
                          if (await togglePermission(r, perm.id)) toast.success(`${roleLabel[r]} ${had ? "can no longer" : "can now"} ${perm.label.toLowerCase()}`);
                          setBusyId(null);
                        }}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </DataTable>
          </div>
        )}

        {tab === "activity" && (
          <div className="divide-y">
            <section>
              <h3 className="px-4 pt-4 text-sm font-semibold">Cash drawer (current shift)</h3>
              <CashDrawer />
            </section>
            <section>
              <h3 className="px-4 pt-4 pb-2 text-sm font-semibold">Payments by cashier (today)</h3>
              <DataTable
                minWidth={760}
                head={
                  <>
                    <th>Cashier</th>
                    <th className="text-right">Payments</th>
                    <th className="text-right">
                      <Banknote className="inline size-3.5" /> Cash
                    </th>
                    <th className="text-right">
                      <Smartphone className="inline size-3.5" /> UPI
                    </th>
                    <th className="text-right">
                      <CreditCard className="inline size-3.5" /> Card
                    </th>
                    <th className="text-right">Refunds</th>
                    <th className="text-right">Failed</th>
                    <th className="text-right">Net</th>
                  </>
                }
              >
                {cashiers.map((c) => (
                  <tr key={c.name}>
                    <td className="font-medium">{c.name}</td>
                    <td className="tabular text-right">{c.count}</td>
                    <td className="tabular text-right">{formatINR(c.byMethod.cash)}</td>
                    <td className="tabular text-right">{formatINR(c.byMethod.upi)}</td>
                    <td className="tabular text-right">{formatINR(c.byMethod.card)}</td>
                    <td className="tabular text-right text-urgent">{c.refunds ? `−${formatINR(c.refunds)}` : "—"}</td>
                    <td className="tabular text-right">{c.failed || "—"}</td>
                    <td className="tabular text-right font-semibold">{formatINR(round2(c.total - c.refunds))}</td>
                  </tr>
                ))}
              </DataTable>
            </section>
          </div>
        )}
      </div>

      {editing && <EmployeeDialog employee={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      <StaffPasswordDialog employee={passwordFor} onClose={() => setPasswordFor(null)} />
    </div>
  );
}
