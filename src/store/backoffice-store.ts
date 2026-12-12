"use client";

import { toast } from "sonner";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  getDefaultRolePermissions,
  getSampleCustomers,
  getSampleEmployees,
  getSampleIngredients,
  getSampleLoyalty,
  getSampleMovements,
  getSamplePurchases,
  getSampleShifts,
  getSampleSuppliers,
} from "@/data/backoffice";
import { uid } from "@/lib/cart";
import { ApiError, isApiEnabled } from "@/services/api-client";
import { type BackofficeSnapshot, backofficeService } from "@/services/backoffice.service";
import type {
  Customer,
  Employee,
  Ingredient,
  LoyaltyEntry,
  Permission,
  Purchase,
  ShiftRecord,
  StockMovement,
  StockReason,
  Supplier,
} from "@/types/backoffice";
import type { StaffRole } from "@/types/restaurant";

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Actions return a promise. In API mode the server saves first and the store
 * then shows the server's answer; the promise resolves to false (after showing
 * the reason) when the server refuses. In sample mode they resolve at once.
 */
interface BackofficeState {
  /** False in API mode until the first snapshot has arrived. */
  loaded: boolean;

  /* Inventory */
  ingredients: Ingredient[];
  suppliers: Supplier[];
  movements: StockMovement[];
  purchases: Purchase[];
  saveIngredient: (i: Ingredient) => Promise<boolean>;
  removeIngredient: (id: string) => Promise<boolean>;
  adjustStock: (ingredientId: string, change: number, reason: StockReason, note: string, by: string) => Promise<boolean>;
  saveSupplier: (s: Supplier) => Promise<boolean>;
  removeSupplier: (id: string) => Promise<boolean>;
  /** Saves the purchase and adds every line to stock. Null when the server refused it. */
  /** autoInvoice: the invoice number is made by the system instead of typed (see autoInvoiceNo). */
  recordPurchase: (p: Omit<Purchase, "id" | "number">, autoInvoice?: boolean) => Promise<Purchase | null>;

  /* Customers */
  customers: Customer[];
  loyalty: LoyaltyEntry[];
  saveCustomer: (c: Customer) => Promise<boolean>;
  removeCustomer: (id: string) => Promise<boolean>;
  adjustPoints: (customerId: string, points: number, reason: string) => Promise<boolean>;

  /* Staff */
  employees: Employee[];
  rolePermissions: Record<StaffRole, Permission[]>;
  shifts: ShiftRecord[];
  saveEmployee: (e: Employee) => Promise<boolean>;
  togglePermission: (role: StaffRole, permission: Permission) => Promise<boolean>;
  clockIn: (employeeId: string) => Promise<boolean>;
  clockOut: (employeeId: string) => Promise<boolean>;

  resetBackoffice: () => void;
}

/** The next PO number as a plain number (PO-0412 gives 413). */
export function nextPoNumber(purchases: Purchase[]): number {
  return Math.max(0, ...purchases.map((x) => Number(x.number.replace(/\D/g, "")) || 0)) + 1;
}

/**
 * Invoice number made by the system when the supplier gave none: INV-YYYYMMDD-NNNN,
 * the purchase date and the PO number. Same format as the API.
 */
export function autoInvoiceNo(date: string | Date, poNumber: number): string {
  const d = new Date(date);
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `INV-${ymd}-${String(poNumber).padStart(4, "0")}`;
}

/** Copies supplier and ingredient names into purchases that do not have them yet. */
function withNames(purchases: Purchase[], ingredients: Ingredient[], suppliers: Supplier[]): Purchase[] {
  return purchases.map((p) => ({
    ...p,
    supplierName: p.supplierName ?? suppliers.find((s) => s.id === p.supplierId)?.name,
    lines: p.lines.map((l) => ({ ...l, name: l.name ?? ingredients.find((i) => i.id === l.ingredientId)?.name })),
  }));
}

/** Copies ingredient name and unit into stock movements that do not have them yet. */
function movementNames(movements: StockMovement[], ingredients: Ingredient[]): StockMovement[] {
  return movements.map((m) => {
    if (m.name) return m;
    const ing = ingredients.find((i) => i.id === m.ingredientId);
    return ing ? { ...m, name: ing.name, unit: ing.unit } : m;
  });
}

const sampleSeed = () => ({
  ingredients: getSampleIngredients(),
  suppliers: getSampleSuppliers(),
  movements: movementNames(getSampleMovements(), getSampleIngredients()),
  purchases: withNames(getSamplePurchases(), getSampleIngredients(), getSampleSuppliers()),
  customers: getSampleCustomers(),
  loyalty: getSampleLoyalty(),
  employees: getSampleEmployees(),
  rolePermissions: getDefaultRolePermissions(),
  shifts: getSampleShifts(),
});

/** In API mode the lists start empty and fill from the server, so sample data never flashes on screen. */
const seed = () =>
  isApiEnabled
    ? { ingredients: [], suppliers: [], movements: [], purchases: [], customers: [], loyalty: [], employees: [], shifts: [], rolePermissions: getDefaultRolePermissions() }
    : sampleSeed();

/** Put a server snapshot in the store. Parts left out (no permission) become empty lists. */
export function applyBackoffice(snap: BackofficeSnapshot) {
  useBackofficeStore.setState({
    loaded: true,
    rolePermissions: snap.rolePermissions,
    ingredients: snap.ingredients ?? [],
    suppliers: snap.suppliers ?? [],
    movements: snap.movements ?? [],
    purchases: snap.purchases ?? [],
    customers: snap.customers ?? [],
    loyalty: snap.loyalty ?? [],
    employees: snap.employees ?? [],
    shifts: snap.shifts ?? [],
  });
}

let loading: Promise<void> | null = null;

/** Loads the back office snapshot (API mode). Calls made while one is running share it. */
export function loadBackoffice(): Promise<void> {
  if (!isApiEnabled) return Promise.resolve();
  loading ??= backofficeService
    .load()
    .then(applyBackoffice)
    .catch(() => {
      // The screens keep what they show; the next focus or live update tries again.
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** Sends a change to the server and shows the snapshot it answers with. False when refused. */
async function serverFirst(send: () => Promise<BackofficeSnapshot>): Promise<boolean> {
  try {
    applyBackoffice(await send());
    return true;
  } catch (err) {
    toast.error(err instanceof ApiError ? err.message : "Cannot reach the server. Check the connection and try again.");
    // Someone else may have changed the same record: show the server's data again.
    if (!(err instanceof ApiError && err.status === 422)) void loadBackoffice();
    return false;
  }
}

const done = <T>(value: T) => Promise.resolve(value);

const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

export const useBackofficeStore = create<BackofficeState>()(
  persist(
    (set, get) => ({
      loaded: !isApiEnabled,
      ...seed(),

      saveIngredient: (i) => {
        if (isApiEnabled) return serverFirst(() => backofficeService.saveIngredient(i));
        set((s) => ({ ingredients: upsert(s.ingredients, i) }));
        return done(true);
      },
      removeIngredient: (id) => {
        if (isApiEnabled) return serverFirst(() => backofficeService.removeIngredient(id));
        set((s) => ({ ingredients: s.ingredients.filter((i) => i.id !== id) }));
        return done(true);
      },
      adjustStock: (ingredientId, change, reason, note, by) => {
        // The server works out the new stock and records who made the change.
        if (isApiEnabled) return serverFirst(() => backofficeService.adjustStock(ingredientId, { id: uid("mv"), change, reason, note }));
        set((s) => {
          const ing = s.ingredients.find((i) => i.id === ingredientId);
          if (!ing) return {};
          // Stock never goes below 0. The log records the change that really happened,
          // so the sum of movements always matches the stock.
          const stock = Math.max(0, round3(ing.stock + change));
          const applied = round3(stock - ing.stock);
          if (applied === 0) return {};
          return {
            ingredients: s.ingredients.map((i) => (i.id === ingredientId ? { ...i, stock } : i)),
            movements: [
              { id: uid("mv"), ingredientId, name: ing.name, unit: ing.unit, change: applied, reason, note, at: new Date().toISOString(), by },
              ...s.movements,
            ],
          };
        });
        return done(true);
      },
      saveSupplier: (sup) => {
        if (isApiEnabled) return serverFirst(() => backofficeService.saveSupplier(sup));
        set((s) => ({ suppliers: upsert(s.suppliers, sup) }));
        return done(true);
      },
      removeSupplier: (id) => {
        if (isApiEnabled) return serverFirst(() => backofficeService.removeSupplier(id));
        set((s) => ({ suppliers: s.suppliers.filter((x) => x.id !== id) }));
        return done(true);
      },
      recordPurchase: async (p, autoInvoice = false) => {
        if (isApiEnabled) {
          // The id is made here, so a retry after a timeout is recorded once. The PO number comes from the server.
          const id = uid("po");
          const ok = await serverFirst(() =>
            backofficeService.recordPurchase({ ...p, id, ...(autoInvoice ? { invoiceNo: "", autoInvoice: true } : {}) }),
          );
          return ok ? (get().purchases.find((x) => x.id === id) ?? null) : null;
        }
        const s = get();
        const next = nextPoNumber(s.purchases);
        const invoiceNo = autoInvoice ? autoInvoiceNo(p.date, next) : p.invoiceNo;
        const [purchase] = withNames(
          [{ ...p, invoiceNo, id: uid("po"), number: `PO-${String(next).padStart(4, "0")}` }],
          s.ingredients,
          s.suppliers,
        );
        const at = new Date().toISOString();
        set({
          purchases: [purchase, ...s.purchases],
          ingredients: s.ingredients.map((i) => {
            const qty = p.lines.filter((l) => l.ingredientId === i.id).reduce((n, l) => n + l.qty, 0);
            // Update stock and keep the latest buying rate as the cost.
            const rate = p.lines.find((l) => l.ingredientId === i.id)?.rate;
            return qty ? { ...i, stock: round3(i.stock + qty), costPerUnit: rate ?? i.costPerUnit } : i;
          }),
          movements: [
            ...movementNames(
              p.lines.map((l) => ({ id: uid("mv"), ingredientId: l.ingredientId, change: l.qty, reason: "purchase" as const, note: purchase.number, at, by: p.receivedBy })),
              s.ingredients,
            ),
            ...s.movements,
          ],
        });
        return purchase;
      },

      saveCustomer: (c) => {
        if (isApiEnabled) return serverFirst(() => backofficeService.saveCustomer(c));
        set((s) => ({ customers: upsert(s.customers, c) }));
        return done(true);
      },
      removeCustomer: (id) => {
        if (isApiEnabled) return serverFirst(() => backofficeService.removeCustomer(id));
        set((s) => ({ customers: s.customers.filter((c) => c.id !== id), loyalty: s.loyalty.filter((l) => l.customerId !== id) }));
        return done(true);
      },
      adjustPoints: (customerId, points, reason) => {
        if (isApiEnabled) return serverFirst(() => backofficeService.adjustPoints(customerId, { id: uid("ly"), points, reason }));
        set((s) => {
          const customer = s.customers.find((c) => c.id === customerId);
          if (!customer) return {};
          // Points never go below 0. The log records the change that really happened.
          const balance = Math.max(0, customer.loyaltyPoints + points);
          const applied = balance - customer.loyaltyPoints;
          if (applied === 0) return {};
          return {
            customers: s.customers.map((c) => (c.id === customerId ? { ...c, loyaltyPoints: balance } : c)),
            loyalty: [{ id: uid("ly"), customerId, points: applied, reason, at: new Date().toISOString() }, ...s.loyalty],
          };
        });
        return done(true);
      },

      saveEmployee: (e) => {
        if (isApiEnabled) return serverFirst(() => backofficeService.saveEmployee(e));
        set((s) => ({ employees: upsert(s.employees, e) }));
        return done(true);
      },
      togglePermission: (role, permission) => {
        const has = get().rolePermissions[role].includes(permission);
        if (isApiEnabled) return serverFirst(() => backofficeService.setPermission(role, permission, !has));
        set((s) => ({
          rolePermissions: {
            ...s.rolePermissions,
            [role]: has ? s.rolePermissions[role].filter((p) => p !== permission) : [...s.rolePermissions[role], permission],
          },
        }));
        return done(true);
      },
      clockIn: (employeeId) => {
        if (isApiEnabled) return serverFirst(() => backofficeService.clockIn(employeeId, uid("sh")));
        set((s) => ({ shifts: [...s.shifts, { id: uid("sh"), employeeId, clockIn: new Date().toISOString() }] }));
        return done(true);
      },
      clockOut: (employeeId) => {
        if (isApiEnabled) return serverFirst(() => backofficeService.clockOut(employeeId));
        set((s) => ({
          shifts: s.shifts.map((sh) => (sh.employeeId === employeeId && !sh.clockOut ? { ...sh, clockOut: new Date().toISOString() } : sh)),
        }));
        return done(true);
      },

      resetBackoffice: () => set(seed()),
    }),
    {
      name: "pos-backoffice",
      // v2 saves supplier and ingredient names on purchases. v3 also on stock movements.
      version: 3,
      migrate: (persisted) => {
        const p = persisted as Partial<BackofficeState>;
        return {
          ...p,
          ...(p.purchases && { purchases: withNames(p.purchases, p.ingredients ?? [], p.suppliers ?? []) }),
          ...(p.movements && { movements: movementNames(p.movements, p.ingredients ?? []) }),
        } as BackofficeState;
      },
      storage: createJSONStorage(() => localStorage),
      // In API mode the server is the only source: nothing is kept in the browser, and an
      // old sample copy saved on this origin is never loaded over the server data.
      partialize: (s) =>
        isApiEnabled
          ? {}
          : {
              ingredients: s.ingredients,
              suppliers: s.suppliers,
              movements: s.movements,
              purchases: s.purchases,
              customers: s.customers,
              loyalty: s.loyalty,
              employees: s.employees,
              rolePermissions: s.rolePermissions,
              shifts: s.shifts,
            },
      merge: (persisted, current) => (isApiEnabled ? current : { ...current, ...(persisted as Partial<BackofficeState>) }),
      skipHydration: true,
    },
  ),
);

/** True when the screens can show back office data: saved data loaded, and in API mode the first snapshot arrived. */
export function useBackofficeReady(hydrated: boolean) {
  const loaded = useBackofficeStore((s) => s.loaded);
  return hydrated && loaded;
}
