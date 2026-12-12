"use client";

import { useState } from "react";
import { Minus, PenLine, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Field, Segmented } from "@/components/common/ui-kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ingredientCategories } from "@/data/backoffice";
import { uid } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import { isEmail, isGstin, isPhone } from "@/lib/validators";
import { autoInvoiceNo, nextPoNumber, useBackofficeStore } from "@/store/backoffice-store";
import { useSessionStore } from "@/store/session-store";
import type { Ingredient, StockReason, StockUnit, Supplier } from "@/types/backoffice";

const num = (v: string) => (v.trim() === "" ? NaN : Number(v));
const units: StockUnit[] = ["kg", "g", "L", "ml", "pcs", "pack"];

function SelectField({ id, value, onChange, options }: { id: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full data-[size=default]:h-9">
        <SelectValue placeholder="Choose" />
      </SelectTrigger>
      <SelectContent position="popper" className="max-h-64">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/* ------------------------------ Stock adjustment ----------------------------- */

const removeReasons: { value: StockReason; label: string }[] = [
  { value: "usage", label: "Used in kitchen" },
  { value: "wastage", label: "Wastage / spoiled" },
  { value: "transfer", label: "Sent to other branch" },
  { value: "correction", label: "Count correction" },
];
const addReasons: { value: StockReason; label: string }[] = [
  { value: "purchase", label: "Bought without PO" },
  { value: "transfer", label: "Received from branch" },
  { value: "correction", label: "Count correction" },
];

export function AdjustStockDialog({ ingredient, onClose }: { ingredient: Ingredient; onClose: () => void }) {
  const adjustStock = useBackofficeStore((s) => s.adjustStock);
  const by = useSessionStore((s) => s.staff.name);
  const [mode, setMode] = useState<"remove" | "add">("remove");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState<StockReason>("usage");
  const [note, setNote] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const q = num(qty);
  const error = !(q > 0) ? "Enter a quantity greater than 0." : mode === "remove" && q > ingredient.stock ? `Only ${ingredient.stock} ${ingredient.unit} in stock.` : null;
  const after = Math.max(0, ingredient.stock + (mode === "add" ? 1 : -1) * (q > 0 ? q : 0));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setSubmitted(true);
            if (error || saving) return;
            setSaving(true);
            const ok = await adjustStock(ingredient.id, mode === "add" ? q : -q, reason, note.trim(), by);
            setSaving(false);
            if (!ok) return;
            toast.success(`${ingredient.name}: ${mode === "add" ? "+" : "−"}${q} ${ingredient.unit}`, { description: `New stock ${Math.round(after * 1000) / 1000} ${ingredient.unit}` });
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>Adjust stock · {ingredient.name}</DialogTitle>
            <DialogDescription>
              In stock: {ingredient.stock} {ingredient.unit} · reorder at {ingredient.reorderLevel} {ingredient.unit}
            </DialogDescription>
          </DialogHeader>
          <Segmented
            label="Adjustment type"
            value={mode}
            onChange={(m) => {
              setMode(m);
              setReason(m === "add" ? "purchase" : "usage");
            }}
            options={[
              { value: "remove", label: "Remove stock", icon: Minus },
              { value: "add", label: "Add stock", icon: Plus },
            ]}
            className="w-fit"
          />
          <div className="grid grid-cols-2 gap-3">
            <Field id="adj-qty" label={`Quantity (${ingredient.unit})`} error={submitted ? error : null}>
              <Input id="adj-qty" autoFocus inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d.]/g, ""))} className="tabular" aria-invalid={(submitted && !!error) || undefined} />
            </Field>
            <Field id="adj-reason" label="Reason">
              <SelectField id="adj-reason" value={reason} onChange={(v) => setReason(v as StockReason)} options={mode === "add" ? addReasons : removeReasons} />
            </Field>
          </div>
          <Field id="adj-note" label="Note (optional)">
            <Input id="adj-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: dropped crate" />
          </Field>
          <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
            Stock after:{" "}
            <strong className="tabular">
              {Math.round(after * 1000) / 1000} {ingredient.unit}
            </strong>
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" size="lg" disabled={saving}>
              Save adjustment
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* --------------------------------- Ingredient -------------------------------- */

export function IngredientDialog({ ingredient, onClose }: { ingredient?: Ingredient; onClose: () => void }) {
  const suppliers = useBackofficeStore((s) => s.suppliers);
  const ingredients = useBackofficeStore((s) => s.ingredients);
  const save = useBackofficeStore((s) => s.saveIngredient);
  const [d, setD] = useState({
    name: ingredient?.name ?? "",
    category: ingredient?.category ?? ingredientCategories[0],
    unit: ingredient?.unit ?? ("kg" as StockUnit),
    stock: ingredient ? String(ingredient.stock) : "0",
    reorderLevel: ingredient ? String(ingredient.reorderLevel) : "",
    costPerUnit: ingredient ? String(ingredient.costPerUnit) : "",
    supplierId: ingredient?.supplierId ?? suppliers[0]?.id ?? "",
  });
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const e: Record<string, string> = {};
  if (d.name.trim().length < 2) e.name = "Enter a name.";
  else if (ingredients.some((i) => i.id !== ingredient?.id && i.name.toLowerCase() === d.name.trim().toLowerCase())) e.name = "This ingredient already exists.";
  if (!(num(d.stock) >= 0)) e.stock = "Enter 0 or more.";
  if (!(num(d.reorderLevel) >= 0)) e.reorderLevel = "Enter 0 or more.";
  if (!(num(d.costPerUnit) > 0)) e.costPerUnit = "Enter the cost per unit.";
  if (!d.supplierId) e.supplierId = "Choose a supplier.";
  const err = (k: string) => (submitted ? e[k] : undefined);
  const p = (x: Partial<typeof d>) => setD((s) => ({ ...s, ...x }));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={async (ev) => {
            ev.preventDefault();
            setSubmitted(true);
            if (Object.keys(e).length || saving) return;
            setSaving(true);
            const ok = await save({ id: ingredient?.id ?? uid("ing"), name: d.name.trim(), category: d.category, unit: d.unit, stock: num(d.stock), reorderLevel: num(d.reorderLevel), costPerUnit: num(d.costPerUnit), supplierId: d.supplierId });
            setSaving(false);
            if (!ok) return;
            toast.success(ingredient ? "Ingredient updated" : `${d.name.trim()} added`);
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>{ingredient ? "Edit ingredient" : "New ingredient"}</DialogTitle>
            <DialogDescription>{ingredient ? "Use Adjust stock to change quantities with a reason." : "Set the opening stock and reorder level."}</DialogDescription>
          </DialogHeader>
          <Field id="ing-name" label="Name" error={err("name")}>
            <Input id="ing-name" autoFocus value={d.name} onChange={(x) => p({ name: x.target.value })} aria-invalid={!!err("name") || undefined} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="ing-cat" label="Category">
              <SelectField id="ing-cat" value={d.category} onChange={(v) => p({ category: v })} options={ingredientCategories.map((c) => ({ value: c, label: c }))} />
            </Field>
            <Field id="ing-unit" label="Unit">
              <SelectField id="ing-unit" value={d.unit} onChange={(v) => p({ unit: v as StockUnit })} options={units.map((u) => ({ value: u, label: u }))} />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field id="ing-stock" label="Opening stock" error={err("stock")}>
              <Input id="ing-stock" disabled={!!ingredient} inputMode="decimal" value={d.stock} onChange={(x) => p({ stock: x.target.value.replace(/[^\d.]/g, "") })} className="tabular" />
            </Field>
            <Field id="ing-reorder" label="Reorder level" error={err("reorderLevel")}>
              <Input id="ing-reorder" inputMode="decimal" value={d.reorderLevel} onChange={(x) => p({ reorderLevel: x.target.value.replace(/[^\d.]/g, "") })} className="tabular" aria-invalid={!!err("reorderLevel") || undefined} />
            </Field>
            <Field id="ing-cost" label="Cost / unit (₹)" error={err("costPerUnit")}>
              <Input id="ing-cost" inputMode="decimal" value={d.costPerUnit} onChange={(x) => p({ costPerUnit: x.target.value.replace(/[^\d.]/g, "") })} className="tabular" aria-invalid={!!err("costPerUnit") || undefined} />
            </Field>
          </div>
          <Field id="ing-sup" label="Main supplier" error={err("supplierId")}>
            <SelectField id="ing-sup" value={d.supplierId} onChange={(v) => p({ supplierId: v })} options={suppliers.map((s) => ({ value: s.id, label: s.name }))} />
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

/* ---------------------------------- Supplier --------------------------------- */

export function SupplierDialog({ supplier, onClose }: { supplier?: Supplier; onClose: () => void }) {
  const save = useBackofficeStore((s) => s.saveSupplier);
  const [d, setD] = useState({
    name: supplier?.name ?? "",
    contactPerson: supplier?.contactPerson ?? "",
    phone: supplier?.phone ?? "",
    email: supplier?.email ?? "",
    gstin: supplier?.gstin ?? "",
    supplies: supplier?.supplies ?? "",
    leadTimeDays: supplier ? String(supplier.leadTimeDays) : "1",
  });
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const e: Record<string, string> = {};
  if (d.name.trim().length < 2) e.name = "Enter the supplier name.";
  if (!isPhone(d.phone)) e.phone = "Enter a valid phone number.";
  if (d.email && !isEmail(d.email)) e.email = "Enter a valid email or leave it empty.";
  if (d.gstin && !isGstin(d.gstin)) e.gstin = "GSTIN should look like 29ABCDE1234F1Z5.";
  const lead = Number(d.leadTimeDays);
  if (!Number.isInteger(lead) || lead < 0 || lead > 60) e.leadTimeDays = "Enter 0 to 60 days.";
  const err = (k: string) => (submitted ? e[k] : undefined);
  const p = (x: Partial<typeof d>) => setD((s) => ({ ...s, ...x }));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={async (ev) => {
            ev.preventDefault();
            setSubmitted(true);
            if (Object.keys(e).length || saving) return;
            setSaving(true);
            const ok = await save({
              id: supplier?.id ?? uid("sup"),
              name: d.name.trim(),
              contactPerson: d.contactPerson.trim(),
              phone: d.phone.trim(),
              email: d.email.trim(),
              gstin: d.gstin.trim().toUpperCase(),
              supplies: d.supplies.trim(),
              leadTimeDays: lead,
            });
            setSaving(false);
            if (!ok) return;
            toast.success(supplier ? "Supplier updated" : `${d.name.trim()} added`);
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>{supplier ? "Edit supplier" : "New supplier"}</DialogTitle>
            <DialogDescription>Used for purchases and reorder suggestions.</DialogDescription>
          </DialogHeader>
          <Field id="sup-name" label="Business name" error={err("name")}>
            <Input id="sup-name" autoFocus value={d.name} onChange={(x) => p({ name: x.target.value })} aria-invalid={!!err("name") || undefined} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="sup-contact" label="Contact person">
              <Input id="sup-contact" value={d.contactPerson} onChange={(x) => p({ contactPerson: x.target.value })} />
            </Field>
            <Field id="sup-phone" label="Phone" error={err("phone")}>
              <Input id="sup-phone" inputMode="tel" value={d.phone} onChange={(x) => p({ phone: x.target.value })} className="tabular" aria-invalid={!!err("phone") || undefined} />
            </Field>
            <Field id="sup-email" label="Email" error={err("email")}>
              <Input id="sup-email" type="email" value={d.email} onChange={(x) => p({ email: x.target.value })} aria-invalid={!!err("email") || undefined} />
            </Field>
            <Field id="sup-gstin" label="GSTIN" error={err("gstin")}>
              <Input id="sup-gstin" value={d.gstin} onChange={(x) => p({ gstin: x.target.value.toUpperCase() })} className="uppercase" aria-invalid={!!err("gstin") || undefined} />
            </Field>
          </div>
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <Field id="sup-supplies" label="Supplies">
              <Input id="sup-supplies" value={d.supplies} onChange={(x) => p({ supplies: x.target.value })} placeholder="For example: vegetables, herbs" />
            </Field>
            <Field id="sup-lead" label="Lead time (days)" error={err("leadTimeDays")}>
              <Input id="sup-lead" inputMode="numeric" value={d.leadTimeDays} onChange={(x) => p({ leadTimeDays: x.target.value.replace(/\D/g, "") })} className="tabular" />
            </Field>
          </div>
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

/* ---------------------------------- Purchase --------------------------------- */

export function PurchaseDialog({ preset, onClose }: { preset?: { supplierId: string; ingredientIds: string[] }; onClose: () => void }) {
  const suppliers = useBackofficeStore((s) => s.suppliers);
  const ingredients = useBackofficeStore((s) => s.ingredients);
  const recordPurchase = useBackofficeStore((s) => s.recordPurchase);
  const purchases = useBackofficeStore((s) => s.purchases);
  const by = useSessionStore((s) => s.staff.name);
  const [supplierId, setSupplierId] = useState(preset?.supplierId ?? suppliers[0]?.id ?? "");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [invoiceMode, setInvoiceMode] = useState<"manual" | "auto">("manual");
  const [gstRate, setGstRate] = useState("5");
  const [lines, setLines] = useState(() =>
    (preset?.ingredientIds.length ? preset.ingredientIds : [""]).map((id) => {
      const ing = ingredients.find((i) => i.id === id);
      const suggested = ing ? Math.max(ing.reorderLevel * 2 - ing.stock, 1) : 0;
      return { key: uid("pl"), ingredientId: id, qty: ing ? String(Math.ceil(suggested)) : "", rate: ing ? String(ing.costPerUnit) : "" };
    }),
  );
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  const subtotal = lines.reduce((s, l) => s + (num(l.qty) || 0) * (num(l.rate) || 0), 0);
  const gst = (subtotal * (Number(gstRate) || 0)) / 100;
  const e: Record<string, string> = {};
  if (!supplierId) e.supplier = "Choose a supplier.";
  if (invoiceMode === "manual" && invoiceNo.trim().length < 2) e.invoice = "Enter the supplier invoice number.";
  lines.forEach((l, i) => {
    if (!l.ingredientId) e[`l${i}`] = "Choose an ingredient.";
    else if (!(num(l.qty) > 0) || !(num(l.rate) > 0)) e[`l${i}`] = "Quantity and rate must be more than 0.";
  });
  const ids = lines.map((l) => l.ingredientId).filter(Boolean);
  if (new Set(ids).size !== ids.length) e.dup = "Each ingredient should appear once.";
  const err = (k: string) => (submitted ? e[k] : undefined);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={async (ev) => {
            ev.preventDefault();
            setSubmitted(true);
            if (Object.keys(e).length || saving) return;
            setSaving(true);
            const p = await recordPurchase(
              {
                supplierId,
                invoiceNo: invoiceMode === "manual" ? invoiceNo.trim() : "",
                date: new Date().toISOString(),
                gstRate: Number(gstRate),
                receivedBy: by,
                lines: lines.map((l) => ({ ingredientId: l.ingredientId, qty: num(l.qty), rate: num(l.rate) })),
              },
              invoiceMode === "auto",
            );
            setSaving(false);
            if (!p) return;
            toast.success(`${p.number} recorded`, { description: `Invoice ${p.invoiceNo} · ${lines.length} item(s) added to stock · ${formatINR(subtotal + gst)}` });
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>Record purchase</DialogTitle>
            <DialogDescription>Goods received are added to stock, and the cost per unit is updated to the new rate.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-[1fr_110px]">
            <Field id="po-sup" label="Supplier" error={err("supplier")}>
              <SelectField id="po-sup" value={supplierId} onChange={setSupplierId} options={suppliers.map((s) => ({ value: s.id, label: s.name }))} />
            </Field>
            <Field id="po-gst" label="GST %">
              <SelectField id="po-gst" value={gstRate} onChange={setGstRate} options={["0", "5", "12", "18", "28"].map((r) => ({ value: r, label: `${r}%` }))} />
            </Field>
          </div>

          <Field id="po-inv" label="Supplier invoice no." error={err("invoice")} hint={invoiceMode === "auto" ? "The number is made when you save, from today's date and the PO number." : undefined}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Segmented
                label="Invoice number"
                value={invoiceMode}
                onChange={(m) => {
                  setInvoiceMode(m);
                  if (m === "manual") requestAnimationFrame(() => document.getElementById("po-inv")?.focus());
                }}
                options={[
                  { value: "manual", label: "Enter manually", icon: PenLine },
                  { value: "auto", label: "Auto generate", icon: Sparkles },
                ]}
                className="shrink-0"
              />
              <Input
                id="po-inv"
                value={invoiceMode === "auto" ? autoInvoiceNo(new Date(), nextPoNumber(purchases)) : invoiceNo}
                readOnly={invoiceMode === "auto"}
                placeholder="As printed on the supplier's bill"
                onChange={(x) => setInvoiceNo(x.target.value)}
                aria-invalid={!!err("invoice") || undefined}
                aria-describedby={err("invoice") ? "po-inv-error" : undefined}
                className={invoiceMode === "auto" ? "bg-muted font-mono text-muted-foreground" : undefined}
              />
            </div>
          </Field>

          <div className="space-y-2">
            {/* Column titles: tablet and desktop only. On phones each line shows its own labels. */}
            <div className="hidden grid-cols-[1fr_90px_100px_90px_36px] gap-2 text-xs font-medium text-muted-foreground sm:grid">
              <span>Ingredient</span>
              <span>Qty</span>
              <span>Rate (₹)</span>
              <span className="text-right">Amount</span>
              <span />
            </div>
            {lines.map((l, i) => {
              const ing = ingredients.find((x) => x.id === l.ingredientId);
              const set = (x: Partial<typeof l>) => setLines((ls) => ls.map((y, j) => (j === i ? { ...y, ...x } : y)));
              return (
                <div key={l.key}>
                  {/* Phone: ingredient and delete on top, then qty, rate and amount. Bigger screens: one row. */}
                  <div className="grid grid-cols-[1fr_1fr_1fr_36px] items-end gap-2 rounded-lg border p-2 sm:grid-cols-[1fr_90px_100px_90px_36px] sm:items-center sm:rounded-none sm:border-0 sm:p-0">
                    <div className="col-span-3 min-w-0 sm:col-span-1">
                      <SelectField
                        id={`po-ing-${i}`}
                        value={l.ingredientId}
                        onChange={(v) => {
                          const x = ingredients.find((y) => y.id === v);
                          set({ ingredientId: v, rate: x ? String(x.costPerUnit) : l.rate });
                        }}
                        options={ingredients.map((x) => ({ value: x.id, label: `${x.name} (${x.unit})` }))}
                      />
                    </div>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove line ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} className="sm:order-last">
                      <Trash2 />
                    </Button>
                    <div className="grid min-w-0 gap-1">
                      <span className="text-[11px] font-medium text-muted-foreground sm:hidden">Qty{ing ? ` (${ing.unit})` : ""}</span>
                      <Input aria-label={`Line ${i + 1} quantity${ing ? ` in ${ing.unit}` : ""}`} inputMode="decimal" value={l.qty} onChange={(x) => set({ qty: x.target.value.replace(/[^\d.]/g, "") })} className="tabular" />
                    </div>
                    <div className="grid min-w-0 gap-1">
                      <span className="text-[11px] font-medium text-muted-foreground sm:hidden">Rate (₹)</span>
                      <Input aria-label={`Line ${i + 1} rate`} inputMode="decimal" value={l.rate} onChange={(x) => set({ rate: x.target.value.replace(/[^\d.]/g, "") })} className="tabular" />
                    </div>
                    <div className="col-span-2 grid gap-1 text-right sm:col-span-1">
                      <span className="text-[11px] font-medium text-muted-foreground sm:hidden">Amount</span>
                      <span className="tabular flex h-9 items-center justify-end text-sm font-medium sm:h-auto sm:font-normal">{formatINR((num(l.qty) || 0) * (num(l.rate) || 0))}</span>
                    </div>
                  </div>
                  {err(`l${i}`) && <p className="mt-1 text-xs text-destructive">{err(`l${i}`)}</p>}
                </div>
              );
            })}
            {err("dup") && <p className="text-xs text-destructive">{err("dup")}</p>}
            <Button type="button" variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, { key: uid("pl"), ingredientId: "", qty: "", rate: "" }])}>
              <Plus /> Add line
            </Button>
          </div>

          <div className="ml-auto w-full max-w-xs space-y-1 rounded-lg bg-muted/60 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="tabular">{formatINR(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">GST {gstRate}%</span>
              <span className="tabular">{formatINR(gst)}</span>
            </div>
            <div className="flex justify-between border-t pt-1 font-semibold">
              <span>Total</span>
              <span className="tabular">{formatINR(subtotal + gst)}</span>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" size="lg" disabled={saving}>
              Record purchase
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
