"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, Pencil, Plus, Printer, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { DataTable, Field } from "@/components/common/ui-kit";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { uid } from "@/lib/cart";
import { isActiveOrder } from "@/lib/order";
import { cn } from "@/lib/utils";
import { isEmail, isFssai, isGstin, isHsnSac, isPhone } from "@/lib/validators";
import { ApiError } from "@/services/api-client";
import { reloadAfterReset, sampleDataService } from "@/services/sample-data.service";
import { useBackofficeStore } from "@/store/backoffice-store";
import { useMenuStore } from "@/store/menu-store";
import { usePosStore } from "@/store/pos-store";
import { useSessionStore } from "@/store/session-store";
import { type BillingSettings, type Printer as PrinterT, type ReceiptSettings, type RestaurantProfile, useSettingsStore, useFloors } from "@/store/settings-store";
import type { DiningTable, TableShape, TaxClass } from "@/types/pos";
import type { Branch } from "@/types/restaurant";

const num = (v: string) => (v.trim() === "" ? NaN : Number(v));

/* ------------------------------ Shared pieces ------------------------------ */

export function Panel({ title, description, children, footer }: { title: string; description?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card shadow-xs">
      <header className="border-b px-5 py-4">
        <h2 className="font-semibold">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </header>
      <div className="p-5">{children}</div>
      {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t bg-muted/30 px-5 py-3">{footer}</footer>}
    </section>
  );
}

function SaveBar({ dirty, onDiscard }: { dirty: boolean; onDiscard: () => void }) {
  return (
    <>
      {dirty && <span className="mr-auto text-xs font-medium text-occupied">Unsaved changes</span>}
      <Button type="button" variant="outline" disabled={!dirty} onClick={onDiscard}>
        Discard
      </Button>
      <Button type="submit" variant="brand" disabled={!dirty}>
        Save changes
      </Button>
    </>
  );
}

function SimpleSelect({ id, value, onChange, options }: { id: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full data-[size=default]:h-9">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/* ------------------------------ Restaurant ------------------------------ */

export function RestaurantSection() {
  const saved = useSettingsStore((s) => s.restaurant);
  const setRestaurant = useSettingsStore((s) => s.setRestaurant);
  const [d, setD] = useState<RestaurantProfile>(saved);
  const [submitted, setSubmitted] = useState(false);
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);
  const e: Record<string, string> = {};
  if (d.name.trim().length < 2) e.name = "Enter the restaurant name.";
  if (d.legalName.trim().length < 3) e.legalName = "Enter the registered business name.";
  if (!isGstin(d.gstin)) e.gstin = "GSTIN should look like 29ABCDE1234F1Z5 (15 characters).";
  if (!isFssai(d.fssai)) e.fssai = "FSSAI licence number has 14 digits.";
  if (!isPhone(d.phone)) e.phone = "Enter a valid phone number.";
  if (!isEmail(d.email)) e.email = "Enter a valid email.";
  if (d.address.trim().length < 10) e.address = "Enter the full address.";
  const err = (k: string) => (submitted ? e[k] : undefined);
  const p = (x: Partial<RestaurantProfile>) => setD((s) => ({ ...s, ...x }));

  return (
    <form
      noValidate
      onSubmit={(ev) => {
        ev.preventDefault();
        setSubmitted(true);
        if (Object.keys(e).length) return toast.error("Please fix the highlighted fields");
        setRestaurant({ ...d, gstin: d.gstin.toUpperCase().trim() });
        toast.success("Restaurant profile saved", { description: "Receipts and the top bar now use the new details." });
      }}
    >
      <Panel title="Restaurant profile" description="Printed on bills and tax invoices." footer={<SaveBar dirty={dirty} onDiscard={() => setD(saved)} />}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="r-name" label="Display name" error={err("name")}>
            <Input id="r-name" value={d.name} onChange={(x) => p({ name: x.target.value })} aria-invalid={!!err("name") || undefined} />
          </Field>
          <Field id="r-legal" label="Registered business name" error={err("legalName")}>
            <Input id="r-legal" value={d.legalName} onChange={(x) => p({ legalName: x.target.value })} aria-invalid={!!err("legalName") || undefined} />
          </Field>
          <Field id="r-gstin" label="GSTIN" error={err("gstin")}>
            <Input id="r-gstin" value={d.gstin} onChange={(x) => p({ gstin: x.target.value.toUpperCase() })} className="uppercase" aria-invalid={!!err("gstin") || undefined} />
          </Field>
          <Field id="r-fssai" label="FSSAI licence no." error={err("fssai")}>
            <Input id="r-fssai" inputMode="numeric" value={d.fssai} onChange={(x) => p({ fssai: x.target.value.replace(/\D/g, "").slice(0, 14) })} className="tabular" aria-invalid={!!err("fssai") || undefined} />
          </Field>
          <Field id="r-phone" label="Phone" error={err("phone")}>
            <Input id="r-phone" inputMode="tel" value={d.phone} onChange={(x) => p({ phone: x.target.value })} className="tabular" aria-invalid={!!err("phone") || undefined} />
          </Field>
          <Field id="r-email" label="Email" error={err("email")}>
            <Input id="r-email" type="email" value={d.email} onChange={(x) => p({ email: x.target.value })} aria-invalid={!!err("email") || undefined} />
          </Field>
          <Field id="r-address" label="Address" error={err("address")} className="sm:col-span-2">
            <Textarea id="r-address" rows={2} value={d.address} onChange={(x) => p({ address: x.target.value })} aria-invalid={!!err("address") || undefined} />
          </Field>
        </div>
      </Panel>
    </form>
  );
}

/* ------------------------------- Branches ------------------------------- */

function BranchDialog({ branch, onClose }: { branch?: Branch; onClose: () => void }) {
  const branches = useSettingsStore((s) => s.branches);
  const saveBranch = useSettingsStore((s) => s.saveBranch);
  const [d, setD] = useState({ name: branch?.name ?? "", city: branch?.city ?? "", code: branch?.code ?? "" });
  const [submitted, setSubmitted] = useState(false);
  const e: Record<string, string> = {};
  if (d.name.trim().length < 2) e.name = "Enter the branch name.";
  if (d.city.trim().length < 2) e.city = "Enter the city.";
  if (!/^[A-Z]{3}-[A-Z0-9]{2,5}$/.test(d.code)) e.code = "Use a code like BLR-KOR (city, dash, short name).";
  else if (branches.some((b) => b.id !== branch?.id && b.code === d.code)) e.code = "This code is already used.";
  const err = (k: string) => (submitted ? e[k] : undefined);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            setSubmitted(true);
            if (Object.keys(e).length) return;
            saveBranch({ id: branch?.id ?? uid("br"), name: d.name.trim(), city: d.city.trim(), code: d.code });
            toast.success(branch ? "Branch updated" : `${d.name.trim()} branch added`);
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>{branch ? "Edit branch" : "New branch"}</DialogTitle>
            <DialogDescription>Branches appear in the branch selector in the top bar.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Field id="b-name" label="Branch name" error={err("name")}>
              <Input id="b-name" autoFocus value={d.name} onChange={(x) => setD({ ...d, name: x.target.value })} />
            </Field>
            <Field id="b-city" label="City" error={err("city")}>
              <Input id="b-city" value={d.city} onChange={(x) => setD({ ...d, city: x.target.value })} />
            </Field>
          </div>
          <Field id="b-code" label="Branch code" error={err("code")}>
            <Input id="b-code" value={d.code} onChange={(x) => setD({ ...d, code: x.target.value.toUpperCase() })} className="uppercase" placeholder="BLR-KOR" />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" size="lg">
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function BranchesSection() {
  const branches = useSettingsStore((s) => s.branches);
  const removeBranch = useSettingsStore((s) => s.removeBranch);
  const currentId = useSessionStore((s) => s.branchId);
  const [editing, setEditing] = useState<Branch | "new" | null>(null);
  const [deleting, setDeleting] = useState<Branch | null>(null);

  return (
    <Panel
      title="Branches"
      description="Each branch has its own tables, orders and reports once connected to the API."
      footer={
        <Button variant="brand" onClick={() => setEditing("new")}>
          <Plus /> Add branch
        </Button>
      }
    >
      <ul className="divide-y rounded-lg border">
        {branches.map((b) => (
          <li key={b.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {b.name} {b.id === currentId && <Badge className="ml-1 bg-available-soft text-available">Current</Badge>}
              </p>
              <p className="text-xs text-muted-foreground">
                {b.city} · {b.code}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setEditing(b)}>
              <Pencil /> Edit
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete ${b.name}`}
              disabled={b.id === currentId || branches.length === 1}
              title={b.id === currentId ? "Switch to another branch before deleting this one" : undefined}
              onClick={() => setDeleting(b)}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
      {editing && <BranchDialog branch={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={deleting ? `Delete ${deleting.name} branch?` : ""}
        description="Staff will no longer be able to choose this branch."
        confirmLabel="Delete branch"
        destructive
        onConfirm={() => {
          if (!deleting) return;
          removeBranch(deleting.id);
          toast.success(`${deleting.name} deleted`);
        }}
      />
    </Panel>
  );
}

/* --------------------------- Taxes and charges --------------------------- */

const RATES = [0, 5, 12, 18, 28, 40];

function TaxDialog({ tax, onClose }: { tax?: TaxClass; onClose: () => void }) {
  const saveTaxClass = useSettingsStore((s) => s.saveTaxClass);
  const [d, setD] = useState({ name: tax?.name ?? "", rate: String(tax?.rate ?? 5), inclusive: tax?.inclusive ?? false, hsnSac: tax?.hsnSac ?? "" });
  const [submitted, setSubmitted] = useState(false);
  const e: Record<string, string> = {};
  if (d.name.trim().length < 3) e.name = "Enter a name, for example GST 5% (restaurant).";
  if (!isHsnSac(d.hsnSac)) e.hsnSac = "Enter a 4, 6 or 8 digit HSN/SAC code.";
  const err = (k: string) => (submitted ? e[k] : undefined);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            setSubmitted(true);
            if (Object.keys(e).length) return;
            saveTaxClass({ id: tax?.id ?? uid("tax"), name: d.name.trim(), rate: Number(d.rate), inclusive: d.inclusive, hsnSac: d.hsnSac.trim() });
            toast.success(tax ? "Tax class updated" : "Tax class added", { description: "New bills use it right away." });
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>{tax ? "Edit tax class" : "New tax class"}</DialogTitle>
            <DialogDescription>Assign tax classes to items in the Menu. Confirm rates with your tax advisor.</DialogDescription>
          </DialogHeader>
          <Field id="t-name" label="Name" error={err("name")}>
            <Input id="t-name" autoFocus value={d.name} onChange={(x) => setD({ ...d, name: x.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="t-rate" label="GST rate" hint="Split equally into CGST and SGST.">
              <SimpleSelect id="t-rate" value={d.rate} onChange={(v) => setD({ ...d, rate: v })} options={RATES.map((r) => ({ value: String(r), label: `${r}%` }))} />
            </Field>
            <Field id="t-hsn" label="HSN / SAC" error={err("hsnSac")}>
              <Input id="t-hsn" inputMode="numeric" value={d.hsnSac} onChange={(x) => setD({ ...d, hsnSac: x.target.value.replace(/\D/g, "").slice(0, 8) })} className="tabular" />
            </Field>
          </div>
          <label className="flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5">
            <span>
              <span className="block text-sm font-medium">Price includes tax (MRP)</span>
              <span className="block text-xs text-muted-foreground">For packaged goods sold at MRP. Tax is shown, not added.</span>
            </span>
            <Switch checked={d.inclusive} onCheckedChange={(v) => setD({ ...d, inclusive: v })} />
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" size="lg">
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TaxesSection() {
  const taxClasses = useSettingsStore((s) => s.taxClasses);
  const removeTaxClass = useSettingsStore((s) => s.removeTaxClass);
  const saved = useSettingsStore((s) => s.billing);
  const setBilling = useSettingsStore((s) => s.setBilling);
  const items = useMenuStore((s) => s.items);
  const orders = usePosStore((s) => s.orders);
  const [editing, setEditing] = useState<TaxClass | "new" | null>(null);
  const [deleting, setDeleting] = useState<TaxClass | null>(null);
  const toDraft = (b: BillingSettings) => ({ ...b, serviceChargePercent: String(b.serviceChargePercent), packingCharge: String(b.packingCharge), deliveryFee: String(b.deliveryFee), maxDiscountPercent: String(b.maxDiscountPercent), chargesTaxRate: String(b.chargesTaxRate) });
  const [d, setD] = useState(toDraft(saved));
  const [submitted, setSubmitted] = useState(false);
  const dirty = JSON.stringify(d) !== JSON.stringify(toDraft(saved));

  const e: Record<string, string> = {};
  const sc = num(d.serviceChargePercent);
  if (!(sc >= 0 && sc <= 20)) e.sc = "Use 0 to 20%.";
  if (!(num(d.packingCharge) >= 0 && num(d.packingCharge) <= 500)) e.packing = "Use ₹0 to ₹500.";
  if (!(num(d.deliveryFee) >= 0 && num(d.deliveryFee) <= 1000)) e.delivery = "Use ₹0 to ₹1,000.";
  const md = num(d.maxDiscountPercent);
  if (!(md >= 0 && md <= 100)) e.maxDiscount = "Use 0 to 100%.";
  if (!/^[\w.-]{2,256}@[a-zA-Z]{2,64}$/.test(d.upiVpa.trim())) e.upi = "UPI ID should look like name@bank.";
  if (d.upiPayeeName.trim().length < 2) e.payee = "Enter the payee name.";
  if (d.placeOfSupply.trim().length < 3) e.pos = "Enter the state and code, for example Karnataka (29).";
  const err = (k: string) => (submitted ? e[k] : undefined);
  const p = (x: Partial<typeof d>) => setD((s) => ({ ...s, ...x }));

  return (
    <div className="space-y-4">
      <Panel
        title="Tax classes"
        description="GST rates are set per item through these classes, not one rate for everything."
        footer={
          <Button variant="brand" onClick={() => setEditing("new")}>
            <Plus /> Add tax class
          </Button>
        }
      >
        <div className="-m-5">
          <DataTable
            minWidth={560}
            head={
              <>
                <th>Name</th>
                <th>Rate</th>
                <th>HSN/SAC</th>
                <th>Menu items</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </>
            }
          >
            {Object.values(taxClasses).map((t) => {
              const used = items.filter((i) => i.taxClassId === t.id).length;
              // Open bills keep their own copy of the tax class, so they also block deleting it.
              const openBills = orders.filter((o) => isActiveOrder(o) && o.lines.some((l) => l.taxClassId === t.id)).length;
              const blockReason = used
                ? "Move items to another tax class first"
                : openBills
                  ? `${openBills} open bill(s) use this tax class. Close them first.`
                  : undefined;
              return (
                <tr key={t.id}>
                  <td className="font-medium">{t.name}</td>
                  <td>
                    <span className="tabular">{t.rate}%</span> {t.inclusive && <Badge variant="outline">Inclusive</Badge>}
                    <span className="block text-xs text-muted-foreground">
                      CGST {t.rate / 2}% + SGST {t.rate / 2}%
                    </span>
                  </td>
                  <td className="tabular">{t.hsnSac}</td>
                  <td className="tabular">{used}</td>
                  <td className="text-right whitespace-nowrap">
                    <Button variant="ghost" size="sm" onClick={() => setEditing(t)}>
                      <Pencil /> Edit
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Delete ${t.name}`} disabled={!!blockReason} title={blockReason} onClick={() => setDeleting(t)}>
                      <Trash2 />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </DataTable>
        </div>
      </Panel>

      <form
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault();
          setSubmitted(true);
          if (Object.keys(e).length) return toast.error("Please fix the highlighted fields");
          setBilling({
            ...d,
            serviceChargePercent: sc,
            packingCharge: num(d.packingCharge),
            deliveryFee: num(d.deliveryFee),
            maxDiscountPercent: md,
            chargesTaxRate: num(d.chargesTaxRate),
            upiVpa: d.upiVpa.trim(),
            upiPayeeName: d.upiPayeeName.trim(),
            placeOfSupply: d.placeOfSupply.trim(),
          });
          toast.success("Charges saved", { description: "New and open bills use these values. Closed bills do not change." });
        }}
      >
        <Panel title="Charges, discounts and UPI" footer={<SaveBar dirty={dirty} onDiscard={() => setD(toDraft(saved))} />}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field id="c-sc" label="Service charge %" error={err("sc")} hint="Voluntary in India. Guests can ask to remove it.">
              <Input id="c-sc" inputMode="decimal" value={d.serviceChargePercent} onChange={(x) => p({ serviceChargePercent: x.target.value.replace(/[^\d.]/g, "") })} className="tabular" />
            </Field>
            <Field id="c-pack" label="Packing charge (₹)" error={err("packing")} hint="Takeaway and delivery">
              <Input id="c-pack" inputMode="decimal" value={d.packingCharge} onChange={(x) => p({ packingCharge: x.target.value.replace(/[^\d.]/g, "") })} className="tabular" />
            </Field>
            <Field id="c-del" label="Delivery fee (₹)" error={err("delivery")} hint="Direct delivery only">
              <Input id="c-del" inputMode="decimal" value={d.deliveryFee} onChange={(x) => p({ deliveryFee: x.target.value.replace(/[^\d.]/g, "") })} className="tabular" />
            </Field>
            <Field id="c-ctax" label="GST on charges">
              <SimpleSelect id="c-ctax" value={d.chargesTaxRate} onChange={(v) => p({ chargesTaxRate: v })} options={RATES.map((r) => ({ value: String(r), label: `${r}%` }))} />
            </Field>
            <Field id="c-max" label="Max cashier discount %" error={err("maxDiscount")}>
              <Input id="c-max" inputMode="decimal" value={d.maxDiscountPercent} onChange={(x) => p({ maxDiscountPercent: x.target.value.replace(/[^\d.]/g, "") })} className="tabular" />
            </Field>
            <Field id="c-pos" label="Place of supply" error={err("pos")}>
              <Input id="c-pos" value={d.placeOfSupply} onChange={(x) => p({ placeOfSupply: x.target.value })} />
            </Field>
            <Field id="c-upi" label="UPI ID for QR payments" error={err("upi")}>
              <Input id="c-upi" value={d.upiVpa} onChange={(x) => p({ upiVpa: x.target.value })} />
            </Field>
            <Field id="c-payee" label="UPI payee name" error={err("payee")}>
              <Input id="c-payee" value={d.upiPayeeName} onChange={(x) => p({ upiPayeeName: x.target.value })} />
            </Field>
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 sm:col-span-2 lg:col-span-1">
              <span className="text-sm font-medium">Add service charge by default</span>
              <Switch checked={d.serviceChargeDefault} onCheckedChange={(v) => p({ serviceChargeDefault: v })} />
            </label>
          </div>
        </Panel>
      </form>

      {editing && <TaxDialog tax={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={deleting ? `Delete ${deleting.name}?` : ""}
        description="No menu items use this tax class."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (!deleting) return;
          removeTaxClass(deleting.id);
          toast.success("Tax class deleted");
        }}
      />
    </div>
  );
}

/* -------------------------- Printers and receipts -------------------------- */

const roleText = { receipt: "Bills and receipts", kitchen: "Kitchen KOTs", bar: "Bar KOTs" };

function PrinterDialog({ printer, onClose }: { printer?: PrinterT; onClose: () => void }) {
  const savePrinter = useSettingsStore((s) => s.savePrinter);
  const [d, setD] = useState<Omit<PrinterT, "id">>({ name: printer?.name ?? "", role: printer?.role ?? "kitchen", connection: printer?.connection ?? "network", address: printer?.address ?? "", enabled: printer?.enabled ?? true });
  const [submitted, setSubmitted] = useState(false);
  const e: Record<string, string> = {};
  if (d.name.trim().length < 2) e.name = "Enter a printer name.";
  const ipOk = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(d.address.trim());
  if (d.connection === "network" && !ipOk) e.address = "Enter an IP address like 192.168.1.50.";
  if (d.connection === "usb" && d.address.trim().length < 2) e.address = "Enter the USB port or printer name.";
  const err = (k: string) => (submitted ? e[k] : undefined);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            setSubmitted(true);
            if (Object.keys(e).length) return;
            savePrinter({ ...d, id: printer?.id ?? uid("prn"), name: d.name.trim(), address: d.address.trim() });
            toast.success(printer ? "Printer updated" : "Printer added");
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>{printer ? "Edit printer" : "Add printer"}</DialogTitle>
            <DialogDescription>80 mm or 58 mm thermal printers.</DialogDescription>
          </DialogHeader>
          <Field id="p-name" label="Name" error={err("name")}>
            <Input id="p-name" autoFocus value={d.name} onChange={(x) => setD({ ...d, name: x.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="p-role" label="Prints">
              <SimpleSelect id="p-role" value={d.role} onChange={(v) => setD({ ...d, role: v as PrinterT["role"] })} options={Object.entries(roleText).map(([value, label]) => ({ value, label }))} />
            </Field>
            <Field id="p-conn" label="Connection">
              <SimpleSelect
                id="p-conn"
                value={d.connection}
                onChange={(v) => setD({ ...d, connection: v as PrinterT["connection"] })}
                options={[
                  { value: "network", label: "Network (LAN)" },
                  { value: "usb", label: "USB" },
                ]}
              />
            </Field>
          </div>
          <Field id="p-addr" label={d.connection === "network" ? "IP address" : "USB port"} error={err("address")}>
            <Input id="p-addr" value={d.address} onChange={(x) => setD({ ...d, address: x.target.value })} className="tabular" />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" size="lg">
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TestPrintDialog({ printer, onClose }: { printer: PrinterT; onClose: () => void }) {
  const restaurant = useSettingsStore((s) => s.restaurant);
  const paper = useSettingsStore((s) => s.receipt.paperWidth);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Test page · {printer.name}</DialogTitle>
          <DialogDescription>Opens the browser print window. Choose this printer there.</DialogDescription>
        </DialogHeader>
        <div className="rounded-lg bg-muted p-4">
          <div className={cn("print-area mx-auto bg-white p-4 text-center font-mono text-[12px] text-black shadow-md", paper === "58" ? "w-[220px]" : "w-[302px]")} data-paper={paper}>
            <p className="font-bold">{restaurant.name}</p>
            <p>PRINTER TEST</p>
            <div className="my-2 border-t border-dashed border-black/60" />
            <p>{printer.name}</p>
            <p>{roleText[printer.role]}</p>
            <p>
              {printer.connection.toUpperCase()} · {printer.address}
            </p>
            <p>{paper} mm paper</p>
            <div className="my-2 border-t border-dashed border-black/60" />
            <p>{new Date().toLocaleString("en-IN")}</p>
            <p className="mt-1">₹ 1234567890 ABCDEFGHIJ</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button variant="brand" onClick={() => window.print()}>
            <Printer /> Print
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PrintersSection() {
  const printers = useSettingsStore((s) => s.printers);
  const savePrinter = useSettingsStore((s) => s.savePrinter);
  const removePrinter = useSettingsStore((s) => s.removePrinter);
  const saved = useSettingsStore((s) => s.receipt);
  const setReceipt = useSettingsStore((s) => s.setReceipt);
  const restaurant = useSettingsStore((s) => s.restaurant);
  const [editing, setEditing] = useState<PrinterT | "new" | null>(null);
  const [testing, setTesting] = useState<PrinterT | null>(null);
  const [deleting, setDeleting] = useState<PrinterT | null>(null);
  const [d, setD] = useState<ReceiptSettings>(saved);
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);
  const tooLong = d.header.length > 120 || d.footer.length > 120;

  return (
    <div className="space-y-4">
      <Panel
        title="Printers"
        description="Kitchen and bar KOTs go to their own printers."
        footer={
          <Button variant="brand" onClick={() => setEditing("new")}>
            <Plus /> Add printer
          </Button>
        }
      >
        <ul className="divide-y rounded-lg border">
          {printers.map((pr) => (
            <li key={pr.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Printer className={cn("size-5", pr.enabled ? "text-brand-strong dark:text-brand" : "text-muted-foreground")} />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{pr.name}</p>
                <p className="text-xs text-muted-foreground">
                  {roleText[pr.role]} · {pr.connection === "network" ? "LAN" : "USB"} {pr.address}
                </p>
              </div>
              <Switch
                checked={pr.enabled}
                aria-label={`${pr.name} enabled`}
                onCheckedChange={(v) => {
                  savePrinter({ ...pr, enabled: v });
                  toast.success(`${pr.name} ${v ? "enabled" : "disabled"}`);
                }}
              />
              <Button variant="outline" size="sm" disabled={!pr.enabled} onClick={() => setTesting(pr)}>
                Test print
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label={`Edit ${pr.name}`} onClick={() => setEditing(pr)}>
                <Pencil />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label={`Delete ${pr.name}`} onClick={() => setDeleting(pr)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      </Panel>

      <form
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault();
          if (tooLong) return toast.error("Header and footer must be 120 characters or less");
          setReceipt(d);
          toast.success("Receipt settings saved");
        }}
      >
        <Panel title="Receipt layout" footer={<SaveBar dirty={dirty} onDiscard={() => setD(saved)} />}>
          <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
            <div className="space-y-4">
              <Field id="rc-head" label="Header text (optional)" error={d.header.length > 120 ? "Max 120 characters." : null} hint="For example: Pure veg kitchen · Open 11 am to 11 pm">
                <Textarea id="rc-head" rows={2} value={d.header} onChange={(x) => setD({ ...d, header: x.target.value })} />
              </Field>
              <Field id="rc-foot" label="Footer text" error={d.footer.length > 120 ? "Max 120 characters." : null}>
                <Textarea id="rc-foot" rows={2} value={d.footer} onChange={(x) => setD({ ...d, footer: x.target.value })} />
              </Field>
              <Field id="rc-paper" label="Paper width">
                <SimpleSelect
                  id="rc-paper"
                  value={d.paperWidth}
                  onChange={(v) => setD({ ...d, paperWidth: v as ReceiptSettings["paperWidth"] })}
                  options={[
                    { value: "80", label: "80 mm" },
                    { value: "58", label: "58 mm" },
                  ]}
                />
              </Field>
              <div className="divide-y rounded-lg border">
                {(
                  [
                    ["showGstin", "Show GSTIN on bills"],
                    ["showHsn", "Show HSN/SAC codes"],
                    ["showWaiter", "Show waiter name on KOTs"],
                  ] as const
                ).map(([k, label]) => (
                  <label key={k} className="flex cursor-pointer items-center justify-between px-3 py-2.5 text-sm font-medium">
                    {label}
                    <Switch checked={d[k]} onCheckedChange={(v) => setD({ ...d, [k]: v })} />
                  </label>
                ))}
              </div>
            </div>
            <div className="rounded-xl bg-muted p-4" aria-label="Receipt preview">
              <p className="mb-2 text-center text-xs font-medium text-muted-foreground">Preview</p>
              <div className={cn("mx-auto bg-white p-3 font-mono text-[11px] leading-snug text-black shadow-md", d.paperWidth === "58" ? "w-[200px]" : "w-[270px]")}>
                <p className="text-center font-bold">{restaurant.name}</p>
                <p className="text-center">{restaurant.address}</p>
                {d.showGstin && <p className="text-center">GSTIN: {restaurant.gstin}</p>}
                {d.header && <p className="mt-1 text-center whitespace-pre-line">{d.header}</p>}
                <div className="my-1.5 border-t border-dashed border-black/60" />
                <div className="flex justify-between">
                  <span>2 x Butter Naan</span>
                  <span>₹138</span>
                </div>
                <div className="flex justify-between">
                  <span>CGST 2.5%</span>
                  <span>₹3.45</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>TOTAL</span>
                  <span>₹145</span>
                </div>
                <div className="my-1.5 border-t border-dashed border-black/60" />
                {d.showHsn && <p className="text-center">SAC/HSN: 996331</p>}
                {d.footer && <p className="text-center whitespace-pre-line">{d.footer}</p>}
              </div>
            </div>
          </div>
        </Panel>
      </form>

      {editing && <PrinterDialog printer={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {testing && <TestPrintDialog printer={testing} onClose={() => setTesting(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={deleting ? `Remove ${deleting.name}?` : ""}
        description="KOTs or bills set for this printer will need another printer."
        confirmLabel="Remove printer"
        destructive
        onConfirm={() => {
          if (!deleting) return;
          removePrinter(deleting.id);
          toast.success("Printer removed");
        }}
      />
    </div>
  );
}

/* --------------------------------- Tables --------------------------------- */

function TableDialog({ table, onClose }: { table?: DiningTable; onClose: () => void }) {
  const floors = useFloors();
  const tables = usePosStore((s) => s.tables);
  const saveTable = usePosStore((s) => s.saveTable);
  const [d, setD] = useState({ name: table?.name ?? "", floorId: table?.floorId ?? floors[0].id, capacity: String(table?.capacity ?? 4), shape: table?.layout.shape ?? ("square" as TableShape) });
  const [submitted, setSubmitted] = useState(false);
  const cap = Number(d.capacity);
  const e: Record<string, string> = {};
  if (!/^[A-Z0-9-]{1,6}$/.test(d.name)) e.name = "Use 1 to 6 letters or numbers, for example T9.";
  else if (tables.some((t) => t.id !== table?.id && t.name === d.name)) e.name = "Another table has this name.";
  if (!Number.isInteger(cap) || cap < 1 || cap > 20) e.capacity = "Seats must be 1 to 20.";
  const err = (k: string) => (submitted ? e[k] : undefined);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            setSubmitted(true);
            if (Object.keys(e).length) return;
            const w = d.shape === "rect" ? (cap >= 10 ? 30 : cap >= 8 ? 24 : 18) : cap <= 2 ? 8 : 11;
            const h = d.shape === "rect" ? 17.6 : w * 1.6;
            const layout = table && table.layout.shape === d.shape && table.capacity === cap ? table.layout : { x: table?.layout.x ?? 2, y: table?.layout.y ?? 2, w, h, shape: d.shape };
            saveTable({ id: table?.id ?? uid("tbl"), name: d.name, floorId: d.floorId, capacity: cap, layout, reservation: table?.reservation });
            toast.success(table ? `Table ${d.name} updated` : `Table ${d.name} added`, {
              description: table ? undefined : "Move it into place on the Tables screen (Edit layout).",
            });
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>{table ? `Edit table ${table.name}` : "Add table"}</DialogTitle>
            <DialogDescription>New tables appear in the top-left corner of the floor plan.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Field id="tb-name" label="Table name" error={err("name")}>
              <Input id="tb-name" autoFocus value={d.name} onChange={(x) => setD({ ...d, name: x.target.value.toUpperCase().replace(/\s/g, "") })} className="uppercase" />
            </Field>
            <Field id="tb-cap" label="Seats" error={err("capacity")}>
              <Input id="tb-cap" inputMode="numeric" value={d.capacity} onChange={(x) => setD({ ...d, capacity: x.target.value.replace(/\D/g, "") })} className="tabular" />
            </Field>
            <Field id="tb-floor" label="Floor">
              <SimpleSelect id="tb-floor" value={d.floorId} onChange={(v) => setD({ ...d, floorId: v })} options={floors.map((f) => ({ value: f.id, label: f.name }))} />
            </Field>
            <Field id="tb-shape" label="Shape">
              <SimpleSelect
                id="tb-shape"
                value={d.shape}
                onChange={(v) => setD({ ...d, shape: v as TableShape })}
                options={[
                  { value: "square", label: "Square" },
                  { value: "round", label: "Round" },
                  { value: "rect", label: "Long (rectangle)" },
                ]}
              />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" size="lg">
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TablesSection() {
  const floors = useFloors();
  const tables = usePosStore((s) => s.tables);
  const orders = usePosStore((s) => s.orders);
  const removeTable = usePosStore((s) => s.removeTable);
  const [editing, setEditing] = useState<DiningTable | "new" | null>(null);
  const [deleting, setDeleting] = useState<DiningTable | null>(null);
  const busy = new Set(orders.filter((o) => isActiveOrder(o) && o.tableId).map((o) => o.tableId));

  return (
    <Panel
      title="Tables and floors"
      description="Arrange positions on the Tables screen with Edit layout."
      footer={
        <>
          <Button asChild variant="outline" className="mr-auto">
            <Link href="/tables">
              Open floor plan <ArrowRight />
            </Link>
          </Button>
          <Button variant="brand" onClick={() => setEditing("new")}>
            <Plus /> Add table
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {floors.map((f) => {
          const list = tables.filter((t) => t.floorId === f.id);
          return (
            <section key={f.id}>
              <h3 className="mb-2 text-sm font-semibold">
                {f.name} <span className="font-normal text-muted-foreground">· {list.length} tables, {list.reduce((s, t) => s + t.capacity, 0)} seats</span>
              </h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {list.map((t) => (
                  <div key={t.id} className="flex items-center gap-2 rounded-lg border px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{t.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.capacity} seats · {t.layout.shape === "rect" ? "long" : t.layout.shape}
                      </p>
                    </div>
                    <Button variant="ghost" size="icon-sm" aria-label={`Edit table ${t.name}`} onClick={() => setEditing(t)}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Delete table ${t.name}`} disabled={busy.has(t.id)} title={busy.has(t.id) ? "Table has an open order" : undefined} onClick={() => setDeleting(t)}>
                      <Trash2 />
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      {editing && <TableDialog table={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={deleting ? `Delete table ${deleting.name}?` : ""}
        description={deleting?.reservation ? "This table has a reservation, which will also be removed." : "It is removed from the floor plan and the POS."}
        confirmLabel="Delete table"
        destructive
        onConfirm={() => {
          if (!deleting) return;
          if (busy.has(deleting.id)) return void toast.error("Close the open order first");
          removeTable(deleting.id);
          toast.success(`Table ${deleting.name} deleted`);
        }}
      />
    </Panel>
  );
}

/* ---------------------------------- Data ---------------------------------- */

export function DataSection() {
  const [target, setTarget] = useState<"pos" | "menu" | "backoffice" | null>(null);
  const resets = {
    pos: { label: "Orders, payments and tables", text: "All orders, KOTs, payments and table changes go back to today's sample data.", run: () => usePosStore.getState().resetSampleData() },
    menu: { label: "Menu", text: "All menu items and categories go back to the sample menu.", run: () => useMenuStore.getState().resetMenu() },
    backoffice: { label: "Inventory, customers and staff", text: "Stock, purchases, customers, loyalty points, employees and roles go back to sample data.", run: () => useBackofficeStore.getState().resetBackoffice() },
  } as const;
  // Only shown in sample mode (the settings screen hides this section in API mode).
  const shown = Object.keys(resets) as (keyof typeof resets)[];

  return (
    <Panel title="Sample data" description="This app runs on sample data saved in this browser until it is connected to the Laravel API.">
      <ul className="divide-y rounded-lg border">
        {shown.map((k) => (
          <li key={k} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{resets[k].label}</p>
              <p className="text-xs text-muted-foreground">{resets[k].text}</p>
            </div>
            <Button variant="outline" className="text-destructive" onClick={() => setTarget(k)}>
              <RotateCcw /> Reset
            </Button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={!!target}
        onOpenChange={(o) => !o && setTarget(null)}
        title={target ? `Reset ${resets[target].label.toLowerCase()}?` : ""}
        description={target ? `${resets[target].text} This cannot be undone.` : ""}
        confirmLabel="Reset"
        destructive
        onConfirm={() => {
          if (!target) return;
          resets[target].run();
          toast.success(`${resets[target].label} reset to sample data`);
        }}
      />
    </Panel>
  );
}

/* ------------------------- Sample data on the server ------------------------ */

const RESET_WORD = "RESET";

/** API mode, owner only: puts all server data back to the sample data. Staff logins are kept. */
export function ServerResetSection() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [running, setRunning] = useState(false);
  const ready = typed.trim().toUpperCase() === RESET_WORD;

  async function runReset() {
    if (!ready || running) return;
    setRunning(true);
    try {
      const result = await sampleDataService.reset();
      toast.success("Sample data has been reset", { description: `Done in ${result.seconds} seconds. Loading the fresh data…` });
      reloadAfterReset();
    } catch (err) {
      toast.error("The reset did not run", { description: err instanceof ApiError ? err.message : "Cannot reach the server. Check that the API is running, then try again." });
      setRunning(false);
    }
  }

  return (
    <Panel title="Sample data" description="Put the data on the server back to the sample data, for demos and testing.">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">Reset all data</p>
          <p className="text-xs text-muted-foreground">Menu, tables, printers, orders, payments, inventory, customers, attendance, cash shifts and role permissions go back to the sample data, with 30 days of sample sales.</p>
          <p className="mt-1 text-xs text-muted-foreground">Staff accounts, passwords and PINs are kept, so nobody is logged out.</p>
        </div>
        <Button
          variant="outline"
          className="text-destructive"
          onClick={() => {
            setTyped("");
            setOpen(true);
          }}
        >
          <RotateCcw /> Reset
        </Button>
      </div>

      <Dialog open={open} onOpenChange={(o) => !running && setOpen(o)}>
        <DialogContent className="sm:max-w-md" onInteractOutside={(e) => running && e.preventDefault()} onEscapeKeyDown={(e) => running && e.preventDefault()}>
          <form
            noValidate
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void runReset();
            }}
          >
            <DialogHeader>
              <DialogTitle>Reset all data?</DialogTitle>
              <DialogDescription>Every order, stock change, customer and setting made since the last reset is deleted for all branches. This cannot be undone. Every open screen will reload.</DialogDescription>
            </DialogHeader>
            <Field id="reset-confirm" label={`Type ${RESET_WORD} to confirm`}>
              <Input id="reset-confirm" value={typed} autoComplete="off" autoFocus disabled={running} onChange={(e) => setTyped(e.target.value)} placeholder={RESET_WORD} />
            </Field>
            {running && (
              <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Resetting, this can take up to a minute. Please keep this page open.
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={running} onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={!ready || running}>
                {running ? <Loader2 className="animate-spin" /> : <RotateCcw />}
                {running ? "Resetting…" : "Reset all data"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
