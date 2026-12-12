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
import type { Shift, StaffRole } from "@/types/restaurant";
import { useSessionStore } from "@/store/session-store";
import { apiRequest } from "./api-client";

/**
 * Back office endpoints of the Laravel API (Phase 4).
 *
 * Every write answers with a new snapshot, so the screen shows exactly what
 * the server saved (stock after the change, the PO number, and so on).
 * Parts the staff member may not see are left out of the snapshot.
 */
export interface BackofficeSnapshot {
  branch: string;
  rolePermissions: Record<StaffRole, Permission[]>;
  ingredients?: Ingredient[];
  suppliers?: Supplier[];
  movements?: StockMovement[];
  purchases?: Purchase[];
  customers?: Customer[];
  loyalty?: LoyaltyEntry[];
  employees?: Employee[];
  shifts?: ShiftRecord[];
}

export interface ReportDay {
  date: string;
  sales: number;
  orders: number;
  dineIn: number;
  takeaway: number;
  delivery: number;
  discounts: number;
  refunds: number;
}

/** Totals of past business days (today is not included). */
export interface PastReport {
  from: string;
  to: string;
  days: ReportDay[];
  totals: {
    gross: number;
    discounts: number;
    charges: number;
    addedTax: number;
    includedTax: number;
    roundOff: number;
    billed: number;
    orders: number;
    refunds: number;
    collected: number;
  };
  products: { itemId: string; name: string; qty: number; revenue: number }[];
  taxRows: { rate: number; inclusive: boolean; taxable: number; cgst: number; sgst: number }[];
  recon: { method: "cash" | "upi" | "card"; count: number; received: number; tips: number; refunds: number; failed: number }[];
}

export interface YesterdayHours {
  date: string;
  /** Hour of day (0 to 23) to sales and order count. Hours without orders are left out. */
  hours: Record<string, { sales: number; orders: number }>;
}

/** The owner may work on any branch; everybody else always gets their own (no parameter). */
function branchQuery(): string {
  const { staff, branchId } = useSessionStore.getState();
  return staff.role === "owner" && branchId ? `?branchId=${encodeURIComponent(branchId)}` : "";
}

const id = (value: string) => encodeURIComponent(value);
const send = (path: string, method: string, body?: unknown) =>
  apiRequest<BackofficeSnapshot>(`${path}${branchQuery()}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export const backofficeService = {
  load: () => apiRequest<BackofficeSnapshot>(`/api/backoffice${branchQuery()}`),

  saveIngredient: (i: Ingredient) => send(`/api/inventory/ingredients/${id(i.id)}`, "PUT", i),
  removeIngredient: (ingredientId: string) => send(`/api/inventory/ingredients/${id(ingredientId)}`, "DELETE"),
  adjustStock: (ingredientId: string, body: { id: string; change: number; reason: StockReason; note: string }) =>
    send(`/api/inventory/ingredients/${id(ingredientId)}/adjust`, "POST", body),
  saveSupplier: (s: Supplier) => send(`/api/inventory/suppliers/${id(s.id)}`, "PUT", s),
  removeSupplier: (supplierId: string) => send(`/api/inventory/suppliers/${id(supplierId)}`, "DELETE"),
  /** With autoInvoice the server makes the supplier invoice number (INV-YYYYMMDD-NNNN). */
  recordPurchase: (p: Omit<Purchase, "number" | "receivedBy"> & { autoInvoice?: boolean }) =>
    send("/api/inventory/purchases", "POST", p),

  saveCustomer: (c: Customer) => send(`/api/customers/${id(c.id)}`, "PUT", c),
  removeCustomer: (customerId: string) => send(`/api/customers/${id(customerId)}`, "DELETE"),
  adjustPoints: (customerId: string, body: { id: string; points: number; reason: string }) =>
    send(`/api/customers/${id(customerId)}/points`, "POST", body),

  saveEmployee: (e: Employee) => send(`/api/employees/${id(e.id)}`, "PUT", e),
  setPermission: (role: StaffRole, permission: Permission, enabled: boolean) =>
    send(`/api/roles/${id(role)}/permissions/${id(permission)}`, "PUT", { enabled }),
  clockIn: (employeeId: string, shiftId: string) => send(`/api/employees/${id(employeeId)}/clock-in`, "POST", { id: shiftId }),
  clockOut: (employeeId: string) => send(`/api/employees/${id(employeeId)}/clock-out`, "POST"),

  startShift: (terminal: string, openingCash: number) =>
    apiRequest<Shift>(`/api/cash-shifts/start${branchQuery()}`, { method: "POST", body: JSON.stringify({ terminal, openingCash }) }),
  endShift: (terminal: string) =>
    apiRequest<Shift>(`/api/cash-shifts/end${branchQuery()}`, { method: "POST", body: JSON.stringify({ terminal }) }),

  pastReport: (days: number) => {
    const q = branchQuery();
    return apiRequest<PastReport>(`/api/reports${q ? `${q}&` : "?"}days=${days}`);
  },
  yesterday: () => apiRequest<YesterdayHours>(`/api/reports/yesterday${branchQuery()}`),
};
