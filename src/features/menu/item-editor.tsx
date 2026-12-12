"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Field, Segmented } from "@/components/common/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { DietMark } from "@/features/pos/components/diet-mark";
import { uid } from "@/lib/cart";
import { useMenuStore } from "@/store/menu-store";
import { useSettingsStore } from "@/store/settings-store";
import type { AddonGroup, DietType, MenuItem, MenuVariant } from "@/types/pos";

const num = (v: string) => (v.trim() === "" ? NaN : Number(v));

interface Draft {
  name: string;
  description: string;
  categoryId: string;
  diet: DietType;
  price: string;
  taxClassId: string;
  available: boolean;
  popular: boolean;
  spicy: boolean;
  image: string;
  variants: { id: string; name: string; price: string }[];
  groups: { id: string; name: string; min: string; max: string; options: { id: string; name: string; price: string }[] }[];
}

function toDraft(item: MenuItem | undefined, categoryId: string, taxClassId: string): Draft {
  return {
    name: item?.name ?? "",
    description: item?.description ?? "",
    categoryId: item?.categoryId ?? categoryId,
    diet: item?.diet ?? "veg",
    price: item ? String(item.price) : "",
    taxClassId: item?.taxClassId ?? taxClassId,
    available: item?.available ?? true,
    popular: item?.popular ?? false,
    spicy: item?.spicy ?? false,
    image: item?.image ?? "",
    variants: (item?.variants ?? []).map((v) => ({ id: v.id, name: v.name, price: String(v.price) })),
    groups: (item?.addonGroups ?? []).map((g) => ({
      id: g.id,
      name: g.name,
      min: String(g.min),
      max: String(g.max),
      options: g.options.map((o) => ({ id: o.id, name: o.name, price: String(o.price) })),
    })),
  };
}

function validate(d: Draft, existingNames: string[]) {
  const e: Record<string, string> = {};
  const name = d.name.trim();
  if (name.length < 2 || name.length > 60) e.name = "Name must be 2 to 60 characters.";
  else if (existingNames.includes(name.toLowerCase())) e.name = "Another item already has this name.";
  if (d.variants.length === 0) {
    const p = num(d.price);
    if (!(p > 0) || p > 100000) e.price = "Enter a price between ₹1 and ₹1,00,000.";
  }
  d.variants.forEach((v, i) => {
    if (!v.name.trim()) e[`v${i}`] = "Variant name is required.";
    else if (!(num(v.price) > 0)) e[`v${i}`] = "Variant price must be more than 0.";
  });
  if (d.variants.length === 1) e.variants = "Add at least two variants, or remove the single one and use the base price.";
  d.groups.forEach((g, i) => {
    const min = num(g.min);
    const max = num(g.max);
    if (!g.name.trim()) e[`g${i}`] = "Group name is required.";
    else if (g.options.length === 0) e[`g${i}`] = "Add at least one option.";
    else if (!(min >= 0) || !(max >= 1) || min > max) e[`g${i}`] = "Min must be 0 or more, max at least 1, and min not above max.";
    else if (max > g.options.length) e[`g${i}`] = "Max cannot be more than the number of options.";
    else if (g.options.some((o) => !o.name.trim() || !(num(o.price) >= 0))) e[`g${i}`] = "Every option needs a name and a price of 0 or more.";
  });
  if (d.image && !/^https:\/\/\S+$/i.test(d.image.trim())) e.image = "Use a full https:// image address, or leave it empty.";
  return e;
}

export function ItemEditor({ item, defaultCategoryId, onDone }: { item?: MenuItem; defaultCategoryId: string; onDone: () => void }) {
  const categories = useMenuStore((s) => s.categories);
  const items = useMenuStore((s) => s.items);
  const saveItem = useMenuStore((s) => s.saveItem);
  const taxClasses = useSettingsStore((s) => s.taxClasses);
  const [d, setD] = useState<Draft>(() => toDraft(item, defaultCategoryId, Object.keys(taxClasses)[0]));
  const [submitted, setSubmitted] = useState(false);

  const existingNames = items.filter((i) => i.id !== item?.id).map((i) => i.name.trim().toLowerCase());
  const errors = validate(d, existingNames);
  const err = (k: string) => (submitted ? errors[k] : undefined);
  const patch = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length) {
      toast.error("Please fix the highlighted fields");
      return;
    }
    const variants: MenuVariant[] = d.variants.map((v) => ({ id: v.id, name: v.name.trim(), price: num(v.price) }));
    const addonGroups: AddonGroup[] = d.groups.map((g) => ({
      id: g.id,
      name: g.name.trim(),
      min: num(g.min),
      max: num(g.max),
      options: g.options.map((o) => ({ id: o.id, name: o.name.trim(), price: num(o.price) })),
    }));
    saveItem({
      id: item?.id ?? uid("itm"),
      name: d.name.trim(),
      description: d.description.trim(),
      categoryId: d.categoryId,
      diet: d.diet,
      price: variants.length ? variants[0].price : num(d.price),
      taxClassId: d.taxClassId,
      available: d.available,
      popular: d.popular || undefined,
      spicy: d.spicy || undefined,
      image: d.image.trim() || undefined,
      variants: variants.length ? variants : undefined,
      addonGroups: addonGroups.length ? addonGroups : undefined,
    });
    toast.success(item ? `${d.name.trim()} updated` : `${d.name.trim()} added to the menu`);
    onDone();
  }

  return (
    <form onSubmit={submit} noValidate className="flex h-full flex-col">
      <div className="border-b p-5 pr-12">
        <SheetTitle className="text-lg">{item ? "Edit item" : "New menu item"}</SheetTitle>
        <SheetDescription>Changes show in the POS right away.</SheetDescription>
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
        <Field id="it-name" label="Name" error={err("name")}>
          <Input id="it-name" value={d.name} onChange={(e) => patch({ name: e.target.value })} aria-invalid={!!err("name") || undefined} autoFocus />
        </Field>
        <Field id="it-desc" label="Description" hint="Shown to staff; keep it short.">
          <Textarea id="it-desc" rows={2} value={d.description} onChange={(e) => patch({ description: e.target.value })} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field id="it-cat" label="Category">
            <Select value={d.categoryId} onValueChange={(v) => patch({ categoryId: v })}>
              <SelectTrigger id="it-cat" className="w-full data-[size=default]:h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="it-tax" label="Tax class">
            <Select value={d.taxClassId} onValueChange={(v) => patch({ taxClassId: v })}>
              <SelectTrigger id="it-tax" className="w-full data-[size=default]:h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {Object.values(taxClasses).map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>

        <div className="grid gap-1.5">
          <span className="text-sm font-medium">Food type</span>
          <Segmented
            label="Food type"
            value={d.diet}
            onChange={(v) => patch({ diet: v })}
            options={[
              { value: "veg", label: "Veg" },
              { value: "non_veg", label: "Non-veg" },
              { value: "egg", label: "Contains egg" },
            ]}
            className="w-fit"
          />
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <DietMark diet={d.diet} /> This symbol shows on the POS and receipts.
          </span>
        </div>

        {/* Variants */}
        <section className="space-y-2 rounded-xl border p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">Sizes / variants</p>
              <p className="text-xs text-muted-foreground">For example Half / Full or Regular / Large. Each has its own price.</p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => patch({ variants: [...d.variants, { id: uid("var"), name: "", price: "" }] })}>
              <Plus /> Add
            </Button>
          </div>
          {d.variants.length === 0 ? (
            <Field id="it-price" label="Price (₹)" error={err("price")}>
              <Input id="it-price" inputMode="decimal" value={d.price} onChange={(e) => patch({ price: e.target.value.replace(/[^\d.]/g, "") })} aria-invalid={!!err("price") || undefined} className="tabular w-40" />
            </Field>
          ) : (
            d.variants.map((v, i) => (
              <div key={v.id}>
                <div className="flex gap-2">
                  <Input placeholder="Name" aria-label={`Variant ${i + 1} name`} value={v.name} onChange={(e) => patch({ variants: d.variants.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
                  <Input placeholder="₹" aria-label={`Variant ${i + 1} price`} inputMode="decimal" value={v.price} onChange={(e) => patch({ variants: d.variants.map((x, j) => (j === i ? { ...x, price: e.target.value.replace(/[^\d.]/g, "") } : x)) })} className="tabular w-28" />
                  <Button type="button" variant="ghost" size="icon-lg" aria-label={`Remove variant ${i + 1}`} onClick={() => patch({ variants: d.variants.filter((_, j) => j !== i) })}>
                    <Trash2 />
                  </Button>
                </div>
                {err(`v${i}`) && <p className="mt-1 text-xs text-destructive">{err(`v${i}`)}</p>}
              </div>
            ))
          )}
          {err("variants") && <p className="text-xs text-destructive">{err("variants")}</p>}
        </section>

        {/* Add-on groups */}
        <section className="space-y-3 rounded-xl border p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">Add-ons and modifiers</p>
              <p className="text-xs text-muted-foreground">Set min 1 / max 1 for a required single choice, like spice level.</p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => patch({ groups: [...d.groups, { id: uid("grp"), name: "", min: "0", max: "1", options: [{ id: uid("opt"), name: "", price: "0" }] }] })}
            >
              <Plus /> Group
            </Button>
          </div>
          {d.groups.map((g, i) => {
            const setG = (p: Partial<Draft["groups"][number]>) => patch({ groups: d.groups.map((x, j) => (j === i ? { ...x, ...p } : x)) });
            return (
              <div key={g.id} className="space-y-2 rounded-lg bg-muted/50 p-3">
                <div className="flex gap-2">
                  <Input placeholder="Group name" aria-label={`Group ${i + 1} name`} value={g.name} onChange={(e) => setG({ name: e.target.value })} className="bg-background" />
                  <Input aria-label={`Group ${i + 1} minimum`} title="Minimum choices" value={g.min} onChange={(e) => setG({ min: e.target.value.replace(/\D/g, "") })} className="tabular w-14 bg-background text-center" />
                  <Input aria-label={`Group ${i + 1} maximum`} title="Maximum choices" value={g.max} onChange={(e) => setG({ max: e.target.value.replace(/\D/g, "") })} className="tabular w-14 bg-background text-center" />
                  <Button type="button" variant="ghost" size="icon-lg" aria-label={`Remove group ${i + 1}`} onClick={() => patch({ groups: d.groups.filter((_, j) => j !== i) })}>
                    <Trash2 />
                  </Button>
                </div>
                {g.options.map((o, k) => (
                  <div key={o.id} className="flex gap-2 pl-4">
                    <Input placeholder="Option" aria-label={`Option ${k + 1} name`} value={o.name} onChange={(e) => setG({ options: g.options.map((x, j) => (j === k ? { ...x, name: e.target.value } : x)) })} className="h-8 bg-background" />
                    <Input placeholder="₹" aria-label={`Option ${k + 1} price`} value={o.price} onChange={(e) => setG({ options: g.options.map((x, j) => (j === k ? { ...x, price: e.target.value.replace(/[^\d.]/g, "") } : x)) })} className="tabular h-8 w-24 bg-background" />
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove option ${k + 1}`} onClick={() => setG({ options: g.options.filter((_, j) => j !== k) })}>
                      <Trash2 />
                    </Button>
                  </div>
                ))}
                <Button type="button" variant="ghost" size="sm" className="ml-4" onClick={() => setG({ options: [...g.options, { id: uid("opt"), name: "", price: "0" }] })}>
                  <Plus /> Option
                </Button>
                {err(`g${i}`) && <p className="text-xs text-destructive">{err(`g${i}`)}</p>}
              </div>
            );
          })}
        </section>

        <div className="divide-y rounded-xl border">
          {(
            [
              ["available", "Available to order", "Turn off when the kitchen runs out."],
              ["popular", "Bestseller", "Shows a badge in the POS."],
              ["spicy", "Spicy", "Shows a chilli label for staff."],
            ] as const
          ).map(([k, label, hint]) => (
            <label key={k} className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-3">
              <span>
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-xs text-muted-foreground">{hint}</span>
              </span>
              <Switch checked={d[k]} onCheckedChange={(v) => patch({ [k]: v } as Partial<Draft>)} />
            </label>
          ))}
        </div>

        <Field id="it-img" label="Photo address (optional)" error={err("image")} hint="An https:// link. Without a photo the POS shows a category tile.">
          <Input id="it-img" value={d.image} onChange={(e) => patch({ image: e.target.value })} placeholder="https://…" aria-invalid={!!err("image") || undefined} />
        </Field>
      </div>

      <div className="flex justify-end gap-2 border-t p-4">
        <Button type="button" variant="outline" size="lg" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="brand" size="lg">
          {item ? "Save changes" : "Add item"}
        </Button>
      </div>
    </form>
  );
}
