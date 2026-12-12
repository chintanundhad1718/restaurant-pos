"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CircleSlash,
  CircleCheck,
  FolderInput,
  Pencil,
  Percent,
  Plus,
  RotateCcw,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { DataTable, EmptyState, Field, SearchInput, Segmented } from "@/components/common/ui-kit";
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
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { DietMark } from "@/features/pos/components/diet-mark";
import { ItemTile } from "@/features/pos/components/item-tile";
import { useHydrated } from "@/hooks/use-hydrated";
import { uid } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isApiEnabled } from "@/services/api-client";
import { useMenuStore } from "@/store/menu-store";
import { useSettingsStore } from "@/store/settings-store";
import type { MenuCategory, MenuItem } from "@/types/pos";
import { ItemEditor } from "./item-editor";

type Avail = "all" | "available" | "sold_out";

function priceLabel(i: MenuItem) {
  if (!i.variants?.length) return formatINR(i.price);
  const prices = i.variants.map((v) => v.price);
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  return lo === hi ? formatINR(lo) : `${formatINR(lo)} – ${formatINR(hi)}`;
}

/* ----------------------------- Category dialog ----------------------------- */

function CategoryDialog({ category, onClose }: { category?: MenuCategory; onClose: () => void }) {
  const categories = useMenuStore((s) => s.categories);
  const saveCategory = useMenuStore((s) => s.saveCategory);
  const [name, setName] = useState(category?.name ?? "");
  const [submitted, setSubmitted] = useState(false);
  const clash = categories.some((c) => c.id !== category?.id && c.name.toLowerCase() === name.trim().toLowerCase());
  const error = name.trim().length < 2 ? "Enter a name (at least 2 characters)." : clash ? "A category with this name exists." : null;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(true);
            if (error) return;
            saveCategory({ id: category?.id ?? uid("cat"), name: name.trim(), icon: category?.icon ?? "utensils" });
            toast.success(category ? "Category renamed" : `Category "${name.trim()}" added`);
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>{category ? "Rename category" : "New category"}</DialogTitle>
            <DialogDescription>Categories become tabs on the POS menu.</DialogDescription>
          </DialogHeader>
          <Field id="cat-name" label="Name" error={submitted ? error : null}>
            <Input id="cat-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-invalid={(submitted && !!error) || undefined} />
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

/* ------------------------------- Bulk dialogs ------------------------------ */

function PriceDialog({ count, onApply, onClose }: { count: number; onApply: (pct: number) => void; onClose: () => void }) {
  const [value, setValue] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const pct = Number(value);
  const error = value.trim() === "" || Number.isNaN(pct) || pct === 0 ? "Enter a percent, for example 5 or -10." : pct < -50 || pct > 100 ? "Use a value between -50% and 100%." : null;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(true);
            if (!error) onApply(pct);
          }}
        >
          <DialogHeader>
            <DialogTitle>Change prices</DialogTitle>
            <DialogDescription>{count} item(s). Variant prices change too. Results are rounded to whole rupees.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-1.5">
            {[-10, -5, 5, 10].map((p) => (
              <Button key={p} type="button" variant="outline" size="sm" onClick={() => setValue(String(p))}>
                {p > 0 ? `+${p}` : p}%
              </Button>
            ))}
          </div>
          <Field id="pct" label="Percent change" error={submitted ? error : null}>
            <Input id="pct" autoFocus inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.-]/g, ""))} className="tabular" />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" size="lg">
              Apply
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* --------------------------------- Screen --------------------------------- */

export function MenuScreen() {
  const hydrated = useHydrated(useMenuStore.persist);
  const categories = useMenuStore((s) => s.categories);
  const items = useMenuStore((s) => s.items);
  const store = useMenuStore();
  const taxClasses = useSettingsStore((s) => s.taxClasses);

  const [catId, setCatId] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [avail, setAvail] = useState<Avail>("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<MenuItem | "new" | null>(null);
  const [catDialog, setCatDialog] = useState<MenuCategory | "new" | null>(null);
  const [confirm, setConfirm] = useState<"delete" | "reset" | { removeCat: MenuCategory } | null>(null);
  const [priceOpen, setPriceOpen] = useState(false);

  const q = query.trim().toLowerCase();
  const rows = useMemo(
    () =>
      items
        .filter((i) => catId === "all" || i.categoryId === catId)
        .filter((i) => avail === "all" || (avail === "available" ? i.available : !i.available))
        .filter((i) => !q || `${i.name} ${i.description}`.toLowerCase().includes(q)),
    [items, catId, avail, q],
  );
  const visibleIds = rows.map((r) => r.id);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.includes(id));
  // Bulk actions only touch selected items that are visible with the current filters,
  // so items hidden by another category or search are never changed by surprise.
  const sel = selected.filter((id) => visibleIds.includes(id));

  function bulkDone(msg: string) {
    toast.success(msg);
    setSelected([]);
  }

  if (!hydrated) {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6" aria-busy="true" aria-label="Loading menu">
        <PageHeader title="Menu" description="Categories, items, prices, add-ons and taxes." />
        <Skeleton className="h-[480px] rounded-xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Menu"
        description="Categories, items, prices, add-ons and taxes. Changes show in the POS right away."
        actions={
          <>
            {/* With the API the menu lives on the server, so there is no sample menu to go back to. */}
            {!isApiEnabled && (
              <Button variant="ghost" className="h-10" onClick={() => setConfirm("reset")}>
                <RotateCcw />
                Reset sample menu
              </Button>
            )}
            <Button variant="brand" className="h-10" onClick={() => setEditing("new")}>
              <Plus />
              Add item
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* Categories */}
        <aside className="h-fit rounded-xl border bg-card shadow-xs" aria-label="Categories">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-sm font-semibold">Categories</h2>
            <Button variant="ghost" size="icon-sm" aria-label="Add category" onClick={() => setCatDialog("new")}>
              <Plus />
            </Button>
          </div>
          <ul className="scrollbar-thin flex gap-1 overflow-x-auto p-2 lg:block lg:space-y-0.5">
            {[{ id: "all", name: "All items", icon: "" }, ...categories].map((c, idx) => {
              const count = c.id === "all" ? items.length : items.filter((i) => i.categoryId === c.id).length;
              const real = c.id !== "all";
              return (
                <li key={c.id} className="group/cat shrink-0">
                  <div
                    className={cn(
                      "flex h-9 items-center gap-1 rounded-lg pr-1 text-sm transition-colors",
                      catId === c.id ? "bg-navy text-white dark:bg-brand dark:text-brand-foreground" : "hover:bg-muted",
                    )}
                  >
                    <button type="button" onClick={() => setCatId(c.id)} aria-pressed={catId === c.id} className="flex h-full min-w-0 flex-1 items-center gap-2 px-3 text-left whitespace-nowrap">
                      <span className="truncate font-medium">{c.name}</span>
                      <span className="tabular ml-auto text-xs opacity-60">{count}</span>
                    </button>
                    {/* Actions show on the selected category only, so they work on touch screens too. */}
                    {real && catId === c.id && (
                      <span className="flex items-center">
                        <button type="button" aria-label={`Move ${c.name} up`} disabled={idx === 1} onClick={() => store.moveCategory(c.id, -1)} className="grid size-6 place-items-center rounded disabled:opacity-30 hover:bg-black/10">
                          <ArrowUp className="size-3" />
                        </button>
                        <button type="button" aria-label={`Move ${c.name} down`} disabled={idx === categories.length} onClick={() => store.moveCategory(c.id, 1)} className="grid size-6 place-items-center rounded disabled:opacity-30 hover:bg-black/10">
                          <ArrowDown className="size-3" />
                        </button>
                        <button type="button" aria-label={`Rename ${c.name}`} onClick={() => setCatDialog(c as MenuCategory)} className="grid size-6 place-items-center rounded hover:bg-black/10">
                          <Pencil className="size-3" />
                        </button>
                        <button type="button" aria-label={`Delete ${c.name}`} onClick={() => setConfirm({ removeCat: c as MenuCategory })} className="grid size-6 place-items-center rounded hover:bg-black/10">
                          <Trash2 className="size-3" />
                        </button>
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Items */}
        <section className="min-w-0 rounded-xl border bg-card shadow-xs">
          <div className="flex flex-wrap items-center gap-2 border-b p-3">
            <SearchInput value={query} onChange={setQuery} placeholder="Search items" className="w-full sm:w-64" />
            <Segmented
              label="Availability"
              value={avail}
              onChange={setAvail}
              options={[
                { value: "all", label: "All" },
                { value: "available", label: "Available", count: items.filter((i) => i.available).length },
                { value: "sold_out", label: "Sold out", count: items.filter((i) => !i.available).length },
              ]}
            />
          </div>

          {sel.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b bg-brand-soft/60 px-3 py-2" role="region" aria-label="Bulk actions">
              <span className="mr-1 text-sm font-semibold">{sel.length} selected</span>
              <Button size="sm" variant="outline" onClick={() => (store.setAvailability(sel, true), bulkDone(`${sel.length} item(s) marked available`))}>
                <CircleCheck /> Available
              </Button>
              <Button size="sm" variant="outline" onClick={() => (store.setAvailability(sel, false), bulkDone(`${sel.length} item(s) marked sold out`))}>
                <CircleSlash /> Sold out
              </Button>
              <Button size="sm" variant="outline" onClick={() => setPriceOpen(true)}>
                <Percent /> Price
              </Button>
              <Select
                value=""
                onValueChange={(v) => {
                  store.moveItems(sel, v);
                  bulkDone(`Moved to ${categories.find((c) => c.id === v)?.name}`);
                }}
              >
                <SelectTrigger size="sm" className="h-7 gap-1 bg-background" aria-label="Move to category">
                  <FolderInput className="size-3.5" />
                  <SelectValue placeholder="Move to" />
                </SelectTrigger>
                <SelectContent position="popper">
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button size="sm" variant="outline" className="text-destructive" onClick={() => setConfirm("delete")}>
                <Trash2 /> Delete
              </Button>
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSelected([])}>
                Clear
              </Button>
            </div>
          )}

          {rows.length === 0 ? (
            <EmptyState
              icon={UtensilsCrossed}
              title="No items here"
              description={q ? "Try another search." : "Add the first item to this category."}
              action={
                <Button variant="outline" onClick={() => setEditing("new")}>
                  <Plus /> Add item
                </Button>
              }
            />
          ) : (
            <DataTable
              minWidth={820}
              head={
                <>
                  <th className="w-10">
                    <Checkbox
                      checked={allSelected}
                      onCheckedChange={(v) => setSelected(v ? [...new Set([...selected, ...visibleIds])] : selected.filter((id) => !visibleIds.includes(id)))}
                      aria-label="Select all shown items"
                    />
                  </th>
                  <th>Item</th>
                  <th>Category</th>
                  <th className="text-right">Price</th>
                  <th>Tax</th>
                  <th>Available</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </>
              }
            >
              {rows.map((i) => (
                <tr key={i.id} className={cn(selected.includes(i.id) && "bg-brand-soft/40")}>
                  <td>
                    <Checkbox
                      checked={selected.includes(i.id)}
                      onCheckedChange={(v) => setSelected(v ? [...selected, i.id] : selected.filter((x) => x !== i.id))}
                      aria-label={`Select ${i.name}`}
                    />
                  </td>
                  <td>
                    <div className="flex items-center gap-3">
                      <span className="size-10 shrink-0 overflow-hidden rounded-lg">
                        <ItemTile item={i} className="[&_svg]:size-5" />
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 font-medium">
                          <DietMark diet={i.diet} />
                          <span className="truncate">{i.name}</span>
                          {i.popular && <Badge variant="secondary">Bestseller</Badge>}
                        </span>
                        <span className="block max-w-[320px] truncate text-xs text-muted-foreground">
                          {[i.variants?.length ? `${i.variants.length} variants` : null, i.addonGroups?.length ? `${i.addonGroups.length} add-on groups` : null, i.description].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </div>
                  </td>
                  <td className="whitespace-nowrap text-muted-foreground">{categories.find((c) => c.id === i.categoryId)?.name ?? "—"}</td>
                  <td className="tabular text-right font-medium whitespace-nowrap">{priceLabel(i)}</td>
                  <td className="text-xs whitespace-nowrap text-muted-foreground">
                    {taxClasses[i.taxClassId] ? `${taxClasses[i.taxClassId].rate}%${taxClasses[i.taxClassId].inclusive ? " incl." : ""}` : <span className="text-destructive">Missing</span>}
                  </td>
                  <td>
                    <Switch
                      checked={i.available}
                      aria-label={`${i.name} available`}
                      onCheckedChange={(v) => {
                        store.setAvailability([i.id], v);
                        toast.success(`${i.name} ${v ? "is available" : "marked sold out"}`);
                      }}
                    />
                  </td>
                  <td className="text-right">
                    <Button variant="ghost" size="sm" onClick={() => setEditing(i)}>
                      <Pencil /> Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </section>
      </div>

      <Sheet open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-lg">
          {editing !== null && (
            <ItemEditor
              key={editing === "new" ? "new" : editing.id}
              item={editing === "new" ? undefined : editing}
              defaultCategoryId={catId !== "all" ? catId : (categories[0]?.id ?? "")}
              onDone={() => setEditing(null)}
            />
          )}
        </SheetContent>
      </Sheet>

      {catDialog && <CategoryDialog category={catDialog === "new" ? undefined : catDialog} onClose={() => setCatDialog(null)} />}
      {priceOpen && (
        <PriceDialog
          count={sel.length}
          onClose={() => setPriceOpen(false)}
          onApply={(pct) => {
            store.adjustPrices(sel, pct);
            setPriceOpen(false);
            bulkDone(`Prices changed by ${pct > 0 ? "+" : ""}${pct}% for ${sel.length} item(s)`);
          }}
        />
      )}
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={
          confirm === "delete"
            ? `Delete ${sel.length} item(s)?`
            : confirm === "reset"
              ? "Reset the menu to the sample data?"
              : confirm
                ? `Delete category "${confirm.removeCat.name}"?`
                : ""
        }
        description={
          confirm === "delete"
            ? "They are removed from the POS. Past orders keep their items."
            : confirm === "reset"
              ? "All your menu changes will be lost."
              : confirm && items.some((i) => i.categoryId === confirm.removeCat.id)
                ? "This category still has items. Move or delete them first."
                : "The category tab is removed from the POS."
        }
        confirmLabel={confirm === "reset" ? "Reset menu" : "Delete"}
        destructive
        onConfirm={() => {
          if (confirm === "delete") {
            store.removeItems(sel);
            bulkDone(`${sel.length} item(s) deleted`);
          } else if (confirm === "reset") {
            store.resetMenu();
            setCatId("all");
            toast.success("Menu reset to sample data");
          } else if (confirm) {
            if (items.some((i) => i.categoryId === confirm.removeCat.id)) {
              toast.error("Move or delete the items in this category first");
              return;
            }
            store.removeCategory(confirm.removeCat.id);
            if (catId === confirm.removeCat.id) setCatId("all");
            toast.success("Category deleted");
          }
        }}
      />
    </div>
  );
}
