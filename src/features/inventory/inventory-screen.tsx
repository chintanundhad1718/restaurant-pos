"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  ClipboardList,
  PackageX,
  Pencil,
  Phone,
  Plus,
  ShoppingCart,
  SlidersHorizontal,
  Trash2,
  Truck,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { DataTable, EmptyState, SearchInput, Segmented, StatCard } from "@/components/common/ui-kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ingredientCategories } from "@/data/backoffice";
import { useHydrated } from "@/hooks/use-hydrated";
import { formatINR, formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useBackofficeReady, useBackofficeStore } from "@/store/backoffice-store";
import type { Ingredient, Supplier } from "@/types/backoffice";
import { AdjustStockDialog, IngredientDialog, PurchaseDialog, SupplierDialog } from "./inventory-dialogs";

type Tab = "stock" | "movements" | "suppliers" | "purchases";
type StockFilter = "all" | "low" | "out";

function stockState(i: Ingredient): "ok" | "low" | "out" {
  if (i.stock <= 0) return "out";
  return i.stock <= i.reorderLevel ? "low" : "ok";
}
const stateMeta = {
  ok: { label: "In stock", className: "bg-available-soft text-available", bar: "bg-available" },
  low: { label: "Low", className: "bg-occupied-soft text-occupied", bar: "bg-occupied" },
  out: { label: "Out of stock", className: "bg-urgent-soft text-urgent", bar: "bg-urgent" },
};
const reasonLabel = { purchase: "Purchase", usage: "Kitchen use", wastage: "Wastage", correction: "Correction", transfer: "Transfer" };
const fmtQty = (n: number) => String(Math.round(n * 1000) / 1000);

export function InventoryScreen() {
  const hydrated = useBackofficeReady(useHydrated(useBackofficeStore.persist));
  const { ingredients, suppliers, movements, purchases, removeSupplier, removeIngredient } = useBackofficeStore();
  const [tab, setTab] = useState<Tab>("stock");
  const [filter, setFilter] = useState<StockFilter>("all");
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [adjusting, setAdjusting] = useState<Ingredient | null>(null);
  const [editing, setEditing] = useState<Ingredient | "new" | null>(null);
  const [supplierEdit, setSupplierEdit] = useState<Supplier | "new" | null>(null);
  const [purchase, setPurchase] = useState<{ supplierId: string; ingredientIds: string[] } | "blank" | null>(null);
  const [removing, setRemoving] = useState<{ kind: "supplier"; item: Supplier } | { kind: "ingredient"; item: Ingredient } | null>(null);

  const supplierName = (id: string) => suppliers.find((s) => s.id === id)?.name ?? "—";
  const low = ingredients.filter((i) => stockState(i) !== "ok");
  const value = ingredients.reduce((s, i) => s + i.stock * i.costPerUnit, 0);

  const q = query.trim().toLowerCase();
  const rows = useMemo(
    () =>
      ingredients
        .filter((i) => filter === "all" || (filter === "out" ? stockState(i) === "out" : stockState(i) !== "ok"))
        .filter((i) => category === "all" || i.category === category)
        .filter((i) => !q || i.name.toLowerCase().includes(q))
        .sort((a, b) => ["out", "low", "ok"].indexOf(stockState(a)) - ["out", "low", "ok"].indexOf(stockState(b)) || a.name.localeCompare(b.name)),
    [ingredients, filter, category, q],
  );

  /** One purchase per supplier, pre-filled with that supplier's low items. */
  function reorderFrom(supplierId: string) {
    setPurchase({ supplierId, ingredientIds: low.filter((i) => i.supplierId === supplierId).map((i) => i.id) });
  }

  if (!hydrated) {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6" aria-busy="true" aria-label="Loading inventory">
        <PageHeader title="Inventory" description="Ingredient stock, suppliers and purchases." />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[92px] rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  const lowBySupplier = [...new Set(low.map((i) => i.supplierId))];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Inventory"
        description="Ingredient stock, suppliers and purchases."
        actions={
          <>
            <Button variant="outline" className="h-10" onClick={() => setPurchase("blank")}>
              <ShoppingCart /> Record purchase
            </Button>
            <Button variant="brand" className="h-10" onClick={() => setEditing("new")}>
              <Plus /> Add ingredient
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Ingredients" value={ingredients.length} icon={Boxes} tint="bg-reserved-soft text-reserved" hint={`${ingredientCategories.length} categories`} />
        <StatCard label="Low stock" value={low.filter((i) => stockState(i) === "low").length} icon={AlertTriangle} tint="bg-occupied-soft text-occupied" hint="At or below reorder level" />
        <StatCard label="Out of stock" value={low.filter((i) => stockState(i) === "out").length} icon={PackageX} tint="bg-urgent-soft text-urgent" hint="Mark linked dishes sold out" />
        <StatCard label="Stock value" value={formatINR(Math.round(value))} icon={Wallet} tint="bg-brand-soft text-brand-strong dark:text-brand" hint="At latest cost" />
      </div>

      {low.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-occupied/30 bg-occupied-soft p-3.5" role="status">
          <AlertTriangle className="size-5 shrink-0 text-occupied" />
          <p className="min-w-0 flex-1 text-sm">
            <strong>{low.length} ingredients need reordering:</strong>{" "}
            <span className="text-muted-foreground">{low.slice(0, 5).map((i) => i.name).join(", ")}{low.length > 5 ? "…" : ""}</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {lowBySupplier.map((sid) => (
              <Button key={sid} size="sm" variant="outline" className="bg-background" onClick={() => reorderFrom(sid)}>
                <Truck /> Reorder from {supplierName(sid).split(" ")[0]}
              </Button>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border bg-card shadow-xs">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <Segmented
            label="Inventory section"
            value={tab}
            onChange={setTab}
            options={[
              { value: "stock", label: "Stock", icon: Boxes },
              { value: "movements", label: "Movements", icon: SlidersHorizontal },
              { value: "suppliers", label: "Suppliers", icon: Truck, count: suppliers.length },
              { value: "purchases", label: "Purchases", icon: ClipboardList, count: purchases.length },
            ]}
          />
          {tab === "stock" && (
            <>
              <Segmented
                label="Stock level"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: "all", label: "All" },
                  { value: "low", label: "Needs reorder", count: low.length },
                  { value: "out", label: "Out", count: low.filter((i) => stockState(i) === "out").length },
                ]}
              />
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="w-44 data-[size=default]:h-10" aria-label="Category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value="all">All categories</SelectItem>
                  {ingredientCategories.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <SearchInput value={query} onChange={setQuery} placeholder="Search ingredients" className="ml-auto w-full sm:w-60" />
            </>
          )}
          {tab === "suppliers" && (
            <Button variant="outline" className="ml-auto h-9" onClick={() => setSupplierEdit("new")}>
              <Plus /> Add supplier
            </Button>
          )}
        </div>

        {tab === "stock" &&
          (rows.length === 0 ? (
            <EmptyState icon={Boxes} title="No ingredients match" description="Change the filters or search." />
          ) : (
            <DataTable
              minWidth={900}
              head={
                <>
                  <th>Ingredient</th>
                  <th>Stock</th>
                  <th>Reorder at</th>
                  <th>Status</th>
                  <th className="text-right">Value</th>
                  <th>Supplier</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </>
              }
            >
              {rows.map((i) => {
                const st = stateMeta[stockState(i)];
                const pct = Math.min(100, (i.stock / Math.max(i.reorderLevel * 2, 0.001)) * 100);
                return (
                  <tr key={i.id}>
                    <td>
                      <p className="font-medium">{i.name}</p>
                      <p className="text-xs text-muted-foreground">{i.category}</p>
                    </td>
                    <td className="w-44">
                      <p className="tabular font-semibold">
                        {fmtQty(i.stock)} <span className="font-normal text-muted-foreground">{i.unit}</span>
                      </p>
                      <div className="mt-1 h-1.5 w-32 overflow-hidden rounded-full bg-muted" aria-hidden>
                        <div className={cn("h-full rounded-full", st.bar)} style={{ width: `${pct}%` }} />
                      </div>
                    </td>
                    <td className="tabular text-muted-foreground">
                      {fmtQty(i.reorderLevel)} {i.unit}
                    </td>
                    <td>
                      <Badge className={st.className}>{st.label}</Badge>
                    </td>
                    <td className="tabular text-right">{formatINR(Math.round(i.stock * i.costPerUnit))}</td>
                    <td className="max-w-[180px] truncate text-muted-foreground">{supplierName(i.supplierId)}</td>
                    <td className="text-right whitespace-nowrap">
                      <Button variant="outline" size="sm" onClick={() => setAdjusting(i)}>
                        <SlidersHorizontal /> Adjust
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${i.name}`} onClick={() => setEditing(i)} className="ml-1">
                        <Pencil />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Delete ${i.name}`} onClick={() => setRemoving({ kind: "ingredient", item: i })}>
                        <Trash2 />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </DataTable>
          ))}

        {tab === "movements" && (
          <DataTable
            minWidth={720}
            head={
              <>
                <th>When</th>
                <th>Ingredient</th>
                <th>Reason</th>
                <th className="text-right">Change</th>
                <th>Note</th>
                <th>By</th>
              </>
            }
          >
            {movements.slice(0, 60).map((m) => {
              const ing = ingredients.find((i) => i.id === m.ingredientId);
              return (
                <tr key={m.id}>
                  <td className="whitespace-nowrap text-muted-foreground">{formatRelativeTime(m.at)}</td>
                  <td className="font-medium">{ing?.name ?? m.name ?? "Deleted ingredient"}</td>
                  <td>
                    <Badge variant="outline">{reasonLabel[m.reason]}</Badge>
                  </td>
                  <td className={cn("tabular text-right font-semibold whitespace-nowrap", m.change > 0 ? "text-available" : "text-urgent")}>
                    <span className="inline-flex items-center gap-0.5">
                      {m.change > 0 ? <ArrowDownLeft className="size-3.5" /> : <ArrowUpRight className="size-3.5" />}
                      {m.change > 0 ? "+" : "−"}
                      {fmtQty(Math.abs(m.change))} {ing?.unit ?? m.unit}
                    </span>
                  </td>
                  <td className="max-w-[220px] truncate text-muted-foreground">{m.note || "—"}</td>
                  <td className="whitespace-nowrap text-muted-foreground">{m.by}</td>
                </tr>
              );
            })}
          </DataTable>
        )}

        {tab === "suppliers" && (
          <div className="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3">
            {suppliers.map((s) => {
              const items = ingredients.filter((i) => i.supplierId === s.id);
              const lowCount = items.filter((i) => stockState(i) !== "ok").length;
              return (
                <div key={s.id} className="flex flex-col rounded-xl border p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{s.name}</p>
                      <p className="text-xs text-muted-foreground">{s.contactPerson || "No contact person"}</p>
                    </div>
                    {lowCount > 0 && <Badge className="bg-occupied-soft text-occupied">{lowCount} low</Badge>}
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">{s.supplies}</p>
                  <dl className="mt-3 space-y-1 text-xs">
                    <div className="flex items-center gap-1.5">
                      <Phone className="size-3.5 text-muted-foreground" />
                      <a href={`tel:${s.phone.replace(/\s/g, "")}`} className="tabular hover:underline">{s.phone}</a>
                    </div>
                    {s.gstin && <div className="text-muted-foreground">GSTIN {s.gstin}</div>}
                    <div className="text-muted-foreground">
                      Delivers in {s.leadTimeDays} day{s.leadTimeDays === 1 ? "" : "s"} · {items.length} ingredients
                    </div>
                  </dl>
                  <div className="mt-auto flex gap-1.5 pt-4">
                    <Button size="sm" variant="outline" onClick={() => (lowCount ? reorderFrom(s.id) : setPurchase({ supplierId: s.id, ingredientIds: [] }))}>
                      <ShoppingCart /> {lowCount ? "Reorder" : "Purchase"}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setSupplierEdit(s)}>
                      <Pencil /> Edit
                    </Button>
                    <Button size="icon-sm" variant="ghost" className="ml-auto" aria-label={`Delete ${s.name}`} onClick={() => setRemoving({ kind: "supplier", item: s })}>
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === "purchases" &&
          (purchases.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No purchases yet" />
          ) : (
            <DataTable
              minWidth={820}
              head={
                <>
                  <th>PO</th>
                  <th>Date</th>
                  <th>Supplier</th>
                  <th>Items</th>
                  <th className="text-right">Total</th>
                  <th>Received by</th>
                </>
              }
            >
              {purchases.map((p) => {
                const sub = p.lines.reduce((s, l) => s + l.qty * l.rate, 0);
                return (
                  <tr key={p.id}>
                    <td>
                      <p className="font-semibold">{p.number}</p>
                      <p className="text-xs text-muted-foreground">Inv. {p.invoiceNo}</p>
                    </td>
                    <td className="whitespace-nowrap text-muted-foreground">
                      {new Date(p.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </td>
                    <td>{suppliers.find((s) => s.id === p.supplierId)?.name ?? p.supplierName ?? "—"}</td>
                    <td className="max-w-[260px] truncate text-muted-foreground">
                      {p.lines.map((l) => `${ingredients.find((i) => i.id === l.ingredientId)?.name ?? l.name ?? "?"} ×${l.qty}`).join(", ")}
                    </td>
                    <td className="tabular text-right font-semibold">
                      {formatINR(sub * (1 + p.gstRate / 100))}
                      {p.gstRate > 0 && <span className="block text-[11px] font-normal text-muted-foreground">incl. {p.gstRate}% GST</span>}
                    </td>
                    <td className="text-muted-foreground">{p.receivedBy}</td>
                  </tr>
                );
              })}
            </DataTable>
          ))}
      </div>

      {adjusting && <AdjustStockDialog ingredient={adjusting} onClose={() => setAdjusting(null)} />}
      {editing && <IngredientDialog ingredient={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {supplierEdit && <SupplierDialog supplier={supplierEdit === "new" ? undefined : supplierEdit} onClose={() => setSupplierEdit(null)} />}
      {purchase && <PurchaseDialog preset={purchase === "blank" ? undefined : purchase} onClose={() => setPurchase(null)} />}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={removing ? `Delete ${removing.item.name}?` : ""}
        description={
          removing?.kind === "supplier" && ingredients.some((i) => i.supplierId === removing.item.id)
            ? "This supplier is linked to ingredients. Change their supplier first."
            : "This cannot be undone. Past purchases keep their records."
        }
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!removing) return;
          let ok: boolean;
          if (removing.kind === "supplier") {
            if (ingredients.some((i) => i.supplierId === removing.item.id)) {
              toast.error("Supplier is still linked to ingredients");
              return;
            }
            ok = await removeSupplier(removing.item.id);
          } else ok = await removeIngredient(removing.item.id);
          if (ok) toast.success(`${removing.item.name} deleted`);
        }}
      />
    </div>
  );
}
