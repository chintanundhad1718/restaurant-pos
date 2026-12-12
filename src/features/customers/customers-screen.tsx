"use client";

import { useMemo, useState } from "react";
import {
  Award,
  Crown,
  Download,
  Gift,
  Mail,
  Pencil,
  Phone,
  Plus,
  ReceiptText,
  StickyNote,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { DataTable, downloadCsv, EmptyState, Field, SearchInput, Segmented, StatCard } from "@/components/common/ui-kit";
import { Badge } from "@/components/ui/badge";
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
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useHydrated } from "@/hooks/use-hydrated";
import { usePermission } from "@/hooks/use-permission";
import { uid } from "@/lib/cart";
import { formatINR, formatRelativeTime, formatTime } from "@/lib/format";
import { orderBill, orderTypeLabel } from "@/lib/order";
import { cn } from "@/lib/utils";
import { formatMobile, isEmail, isMobile } from "@/lib/validators";
import { useBackofficeReady, useBackofficeStore } from "@/store/backoffice-store";
import { usePosStore } from "@/store/pos-store";
import type { Customer } from "@/types/backoffice";
import type { Order } from "@/types/pos";

const TAGS = ["VIP", "Regular", "Family", "Delivery", "Corporate"];
const digits = (p: string) => p.replace(/\D/g, "").slice(-10);

/** Today's non-cancelled orders that match the customer's phone number. */
function ordersFor(c: Customer, orders: Order[]) {
  const d = digits(c.phone);
  return orders.filter((o) => o.status !== "cancelled" && d.length === 10 && digits(o.customer.phone) === d);
}

/* --------------------------------- Dialogs --------------------------------- */

function CustomerDialog({ customer, onClose }: { customer?: Customer; onClose: () => void }) {
  const customers = useBackofficeStore((s) => s.customers);
  const save = useBackofficeStore((s) => s.saveCustomer);
  const [d, setD] = useState({
    name: customer?.name ?? "",
    phone: customer?.phone ?? "",
    email: customer?.email ?? "",
    notes: customer?.notes ?? "",
    tags: customer?.tags ?? [],
  });
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const e: Record<string, string> = {};
  if (d.name.trim().length < 2) e.name = "Enter the customer's name.";
  if (!isMobile(d.phone)) e.phone = "Enter a valid 10-digit mobile number.";
  else if (customers.some((c) => c.id !== customer?.id && digits(c.phone) === digits(d.phone))) e.phone = "Another customer has this number.";
  if (d.email && !isEmail(d.email)) e.email = "Enter a valid email or leave it empty.";
  if (d.notes.length > 300) e.notes = "Keep notes under 300 characters.";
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
            setSaving(true);
            const ok = await save({
              id: customer?.id ?? uid("cus"),
              name: d.name.trim(),
              phone: formatMobile(d.phone),
              email: d.email.trim(),
              notes: d.notes.trim(),
              tags: d.tags,
              loyaltyPoints: customer?.loyaltyPoints ?? 0,
              pastVisits: customer?.pastVisits ?? 0,
              pastSpend: customer?.pastSpend ?? 0,
              lastVisit: customer?.lastVisit,
              createdAt: customer?.createdAt ?? new Date().toISOString(),
            });
            setSaving(false);
            if (!ok) return;
            toast.success(customer ? "Customer updated" : `${d.name.trim()} added`);
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>{customer ? "Edit customer" : "New customer"}</DialogTitle>
            <DialogDescription>Orders are linked to customers by mobile number.</DialogDescription>
          </DialogHeader>
          <Field id="cu-name" label="Name" error={err("name")}>
            <Input id="cu-name" autoFocus value={d.name} onChange={(x) => p({ name: x.target.value })} aria-invalid={!!err("name") || undefined} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="cu-phone" label="Mobile" error={err("phone")}>
              <Input id="cu-phone" inputMode="tel" value={d.phone} onChange={(x) => p({ phone: x.target.value })} className="tabular" aria-invalid={!!err("phone") || undefined} />
            </Field>
            <Field id="cu-email" label="Email (optional)" error={err("email")}>
              <Input id="cu-email" type="email" value={d.email} onChange={(x) => p({ email: x.target.value })} aria-invalid={!!err("email") || undefined} />
            </Field>
          </div>
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">Tags</span>
            <div className="flex flex-wrap gap-1.5">
              {TAGS.map((t) => {
                const on = d.tags.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={on}
                    onClick={() => p({ tags: on ? d.tags.filter((x) => x !== t) : [...d.tags, t] })}
                    className={cn("h-8 rounded-full border px-3 text-xs", on ? "border-brand bg-brand-soft font-medium" : "text-muted-foreground hover:text-foreground")}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>
          <Field id="cu-notes" label="Notes" error={err("notes")} hint="Allergies, preferences, special dates.">
            <Textarea id="cu-notes" rows={3} value={d.notes} onChange={(x) => p({ notes: x.target.value })} />
          </Field>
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

function PointsDialog({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const adjustPoints = useBackofficeStore((s) => s.adjustPoints);
  const [mode, setMode] = useState<"redeem" | "add">("redeem");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const pts = Number(value);
  const error =
    !Number.isInteger(pts) || pts <= 0
      ? "Enter a whole number of points."
      : mode === "redeem" && pts > customer.loyaltyPoints
        ? `Only ${customer.loyaltyPoints} points available.`
        : reason.trim().length < 3
          ? "Enter a reason."
          : null;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={async (ev) => {
            ev.preventDefault();
            setSubmitted(true);
            if (error || saving) return;
            setSaving(true);
            const ok = await adjustPoints(customer.id, mode === "add" ? pts : -pts, reason.trim());
            setSaving(false);
            if (!ok) return;
            toast.success(mode === "add" ? `${pts} points added` : `${pts} points redeemed (worth ${formatINR(pts)})`);
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>Loyalty points</DialogTitle>
            <DialogDescription>
              {customer.name} has {customer.loyaltyPoints} points. 1 point = ₹1 off. Guests earn 1 point per ₹100.
            </DialogDescription>
          </DialogHeader>
          <Segmented
            label="Points action"
            value={mode}
            onChange={setMode}
            options={[
              { value: "redeem", label: "Redeem" },
              { value: "add", label: "Add points" },
            ]}
            className="w-fit"
          />
          <Field id="pts" label="Points" error={submitted ? error : null}>
            <Input id="pts" autoFocus inputMode="numeric" value={value} onChange={(x) => setValue(x.target.value.replace(/\D/g, ""))} className="tabular" />
          </Field>
          <Field id="pts-reason" label="Reason">
            <Input id="pts-reason" value={reason} onChange={(x) => setReason(x.target.value)} placeholder={mode === "redeem" ? "For example: bill #1052" : "For example: birthday bonus"} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" size="lg" disabled={saving}>
              {mode === "redeem" ? "Redeem" : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* --------------------------------- Detail ---------------------------------- */

function CustomerDetail({ customer, todayOrders, onEdit, onDelete }: { customer: Customer; todayOrders: Order[]; onEdit: () => void; onDelete: () => void }) {
  // Select the stable list, then filter (a filtered selector would return a new array every render).
  const allLoyalty = useBackofficeStore((s) => s.loyalty);
  const loyalty = useMemo(() => allLoyalty.filter((l) => l.customerId === customer.id), [allLoyalty, customer.id]);
  const save = useBackofficeStore((s) => s.saveCustomer);
  const { can } = usePermission();
  const [pointsOpen, setPointsOpen] = useState(false);
  const [notes, setNotes] = useState(customer.notes);
  // When the saved notes change (for example from the Edit dialog), show the new text.
  const [shownNotes, setShownNotes] = useState(customer.notes);
  if (customer.notes !== shownNotes) {
    setShownNotes(customer.notes);
    setNotes(customer.notes);
  }
  const todaySpend = todayOrders.reduce((s, o) => s + orderBill(o).total, 0);
  const visits = customer.pastVisits + todayOrders.length;
  const spend = customer.pastSpend + todaySpend;

  return (
    <div className="flex h-full flex-col">
      <div className="border-b p-5 pr-12">
        <SheetTitle className="flex items-center gap-2 text-lg">
          {customer.name}
          {customer.tags.includes("VIP") && <Crown className="size-4 text-amber-500" aria-label="VIP" />}
        </SheetTitle>
        <SheetDescription className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
          <a href={`tel:${digits(customer.phone)}`} className="tabular flex items-center gap-1 hover:underline">
            <Phone className="size-3.5" /> {customer.phone}
          </a>
          {customer.email && (
            <a href={`mailto:${customer.email}`} className="flex items-center gap-1 hover:underline">
              <Mail className="size-3.5" /> {customer.email}
            </a>
          )}
        </SheetDescription>
        {customer.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {customer.tags.map((t) => (
              <Badge key={t} variant="secondary">{t}</Badge>
            ))}
          </div>
        )}
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            ["Visits", String(visits)],
            ["Total spent", formatINR(Math.round(spend))],
            ["Avg. bill", formatINR(visits ? Math.round(spend / visits) : 0)],
          ].map(([l, v]) => (
            <div key={l} className="rounded-lg border p-2.5">
              <p className="tabular text-base font-bold">{v}</p>
              <p className="text-[11px] text-muted-foreground">{l}</p>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between rounded-xl border border-amber-300/50 bg-amber-50 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/10">
          <div className="flex items-center gap-3">
            <Award className="size-6 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="tabular text-lg font-bold">{customer.loyaltyPoints} points</p>
              <p className="text-xs text-muted-foreground">Worth {formatINR(customer.loyaltyPoints)}</p>
            </div>
          </div>
          {/* Points are worth money, so they need the discount permission (the API checks it too). */}
          {can("pos.discount") && (
            <Button size="sm" variant="outline" className="bg-background" onClick={() => setPointsOpen(true)}>
              <Gift /> Redeem / add
            </Button>
          )}
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="cu-detail-notes" className="flex items-center gap-1.5 text-sm font-medium">
            <StickyNote className="size-4 text-muted-foreground" /> Notes
          </label>
          <Textarea id="cu-detail-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value.slice(0, 300))} placeholder="Allergies, seating preferences, special dates" />
          {notes !== customer.notes && (
            <Button
              size="sm"
              variant="brand"
              className="w-fit"
              onClick={async () => {
                if (await save({ ...customer, notes: notes.trim() })) toast.success("Notes saved");
              }}
            >
              Save notes
            </Button>
          )}
        </div>

        <section>
          <h3 className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">Orders today</h3>
          {todayOrders.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No orders today. Last visit {customer.lastVisit ? formatRelativeTime(customer.lastVisit) : "unknown"}.
            </p>
          ) : (
            <ul className="divide-y rounded-lg border text-sm">
              {todayOrders.map((o) => (
                <li key={o.id} className="flex items-center gap-2 px-3 py-2">
                  <ReceiptText className="size-4 text-muted-foreground" />
                  <span className="font-medium">#{o.number}</span>
                  <span className="text-xs text-muted-foreground">
                    {orderTypeLabel[o.type]} · {formatTime(new Date(o.createdAt))}
                  </span>
                  <span className="tabular ml-auto font-medium">{formatINR(orderBill(o).total)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            Earlier: {customer.pastVisits} visits, {formatINR(customer.pastSpend)} (from past records).
          </p>
        </section>

        <section>
          <h3 className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">Points history</h3>
          {loyalty.length === 0 ? (
            <p className="text-sm text-muted-foreground">No points activity yet.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {loyalty.map((l) => (
                <li key={l.id} className="flex items-center gap-2">
                  <span className={cn("tabular w-14 font-semibold", l.points > 0 ? "text-available" : "text-urgent")}>
                    {l.points > 0 ? "+" : ""}
                    {l.points}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{l.reason}</span>
                  <span className="text-xs text-muted-foreground">{formatRelativeTime(l.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="flex gap-2 border-t p-4">
        <Button variant="outline" className="flex-1" onClick={onEdit}>
          <Pencil /> Edit
        </Button>
        <Button variant="outline" className="text-destructive" onClick={onDelete}>
          <Trash2 /> Delete
        </Button>
      </div>
      {pointsOpen && <PointsDialog customer={customer} onClose={() => setPointsOpen(false)} />}
    </div>
  );
}

/* --------------------------------- Screen --------------------------------- */

export function CustomersScreen() {
  const hydrated = useBackofficeReady(useHydrated(useBackofficeStore.persist));
  const customers = useBackofficeStore((s) => s.customers);
  const removeCustomer = useBackofficeStore((s) => s.removeCustomer);
  const orders = usePosStore((s) => s.orders);
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Customer | "new" | null>(null);
  const [deleting, setDeleting] = useState<Customer | null>(null);

  const stats = useMemo(
    () =>
      new Map(
        customers.map((c) => {
          const today = ordersFor(c, orders);
          const spend = c.pastSpend + today.reduce((s, o) => s + orderBill(o).total, 0);
          const last = today.length ? today[today.length - 1].createdAt : c.lastVisit;
          return [c.id, { today, visits: c.pastVisits + today.length, spend, last }];
        }),
      ),
    [customers, orders],
  );

  const q = query.trim().toLowerCase();
  const rows = customers
    .filter((c) => tag === "all" || c.tags.includes(tag))
    .filter((c) => !q || c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q) || digits(c.phone).includes(q.replace(/\D/g, "") || "#"))
    .sort((a, b) => (stats.get(b.id)?.spend ?? 0) - (stats.get(a.id)?.spend ?? 0));
  const open = customers.find((c) => c.id === openId);
  const monthAgo = Date.now() - 30 * 864e5;

  if (!hydrated) {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6" aria-busy="true" aria-label="Loading customers">
        <PageHeader title="Customers" description="Guest profiles, visits and loyalty points." />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Customers"
        description="Guest profiles, visits and loyalty points."
        actions={
          <>
            <Button
              variant="outline"
              className="h-10"
              onClick={() => {
                downloadCsv("customers.csv", [
                  ["Name", "Mobile", "Email", "Tags", "Visits", "Total spent (INR)", "Points"],
                  ...rows.map((c) => [c.name, c.phone, c.email, c.tags.join(" "), stats.get(c.id)?.visits ?? 0, Math.round(stats.get(c.id)?.spend ?? 0), c.loyaltyPoints]),
                ]);
                toast.success(`Exported ${rows.length} customers`);
              }}
            >
              <Download /> Export CSV
            </Button>
            <Button variant="brand" className="h-10" onClick={() => setEditing("new")}>
              <UserPlus /> Add customer
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Customers" value={customers.length} icon={Users} tint="bg-reserved-soft text-reserved" />
        <StatCard label="VIP guests" value={customers.filter((c) => c.tags.includes("VIP")).length} icon={Crown} tint="bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400" />
        <StatCard label="Points outstanding" value={customers.reduce((s, c) => s + c.loyaltyPoints, 0).toLocaleString("en-IN")} icon={Award} tint="bg-billing-soft text-billing" hint="1 point = ₹1" />
        <StatCard label="New in 30 days" value={customers.filter((c) => new Date(c.createdAt).getTime() > monthAgo).length} icon={Plus} tint="bg-available-soft text-available" />
      </div>

      <div className="rounded-xl border bg-card shadow-xs">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <Segmented label="Tag" value={tag} onChange={setTag} options={[{ value: "all", label: "All" }, ...TAGS.map((t) => ({ value: t, label: t, count: customers.filter((c) => c.tags.includes(t)).length }))]} />
          <SearchInput value={query} onChange={setQuery} placeholder="Name, mobile or email" className="ml-auto w-full sm:w-64" />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={Users} title="No customers found" description="Try another search or tag." />
        ) : (
          <DataTable
            minWidth={820}
            head={
              <>
                <th>Customer</th>
                <th>Mobile</th>
                <th className="text-right">Visits</th>
                <th className="text-right">Total spent</th>
                <th className="text-right">Points</th>
                <th>Last visit</th>
              </>
            }
          >
            {rows.map((c) => {
              const st = stats.get(c.id);
              return (
                <tr
                  key={c.id}
                  tabIndex={0}
                  className="cursor-pointer outline-none focus-visible:bg-muted"
                  onClick={() => setOpenId(c.id)}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setOpenId(c.id))}
                >
                  <td>
                    <p className="flex items-center gap-1.5 font-medium">
                      {c.name}
                      {c.tags.includes("VIP") && <Crown className="size-3.5 text-amber-500" aria-label="VIP" />}
                    </p>
                    <p className="text-xs text-muted-foreground">{c.tags.filter((t) => t !== "VIP").join(" · ") || c.email || "—"}</p>
                  </td>
                  <td className="tabular whitespace-nowrap">{c.phone}</td>
                  <td className="tabular text-right">
                    {st?.visits}
                    {st && st.today.length > 0 && <span className="ml-1 text-xs text-available">+{st.today.length} today</span>}
                  </td>
                  <td className="tabular text-right font-medium">{formatINR(Math.round(st?.spend ?? 0))}</td>
                  <td className="tabular text-right">{c.loyaltyPoints}</td>
                  <td className="whitespace-nowrap text-muted-foreground">{st?.last ? formatRelativeTime(st.last) : "—"}</td>
                </tr>
              );
            })}
          </DataTable>
        )}
      </div>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-md">
          {open && (
            <CustomerDetail
              key={open.id}
              customer={open}
              todayOrders={stats.get(open.id)?.today ?? []}
              onEdit={() => setEditing(open)}
              onDelete={() => setDeleting(open)}
            />
          )}
        </SheetContent>
      </Sheet>
      {editing && <CustomerDialog customer={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={deleting ? `Delete ${deleting.name}?` : ""}
        description="Their profile, notes and points are removed. Past bills are kept."
        confirmLabel="Delete customer"
        destructive
        onConfirm={async () => {
          if (!deleting || !(await removeCustomer(deleting.id))) return;
          setOpenId(null);
          toast.success(`${deleting.name} deleted`);
        }}
      />
    </div>
  );
}
