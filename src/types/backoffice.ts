import type { StaffRole } from "./restaurant";

/* -------------------------------- Inventory -------------------------------- */

export type StockUnit = "kg" | "g" | "L" | "ml" | "pcs" | "pack";

export interface Ingredient {
  id: string;
  name: string;
  category: string;
  unit: StockUnit;
  stock: number;
  reorderLevel: number;
  costPerUnit: number;
  supplierId: string;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  gstin: string;
  supplies: string;
  leadTimeDays: number;
}

export type StockReason = "purchase" | "usage" | "wastage" | "correction" | "transfer";

export interface StockMovement {
  id: string;
  ingredientId: string;
  /** Ingredient name and unit when the movement was saved, so history stays readable if it is deleted */
  name?: string;
  unit?: string;
  /** Positive adds stock, negative removes it */
  change: number;
  reason: StockReason;
  note: string;
  at: string;
  by: string;
}

export interface PurchaseLine {
  ingredientId: string;
  /** Ingredient name when the purchase was saved, so the record stays readable if it is deleted */
  name?: string;
  qty: number;
  rate: number;
}

export interface Purchase {
  id: string;
  number: string;
  supplierId: string;
  /** Supplier name when the purchase was saved */
  supplierName?: string;
  invoiceNo: string;
  date: string;
  lines: PurchaseLine[];
  /** GST on the purchase, in percent */
  gstRate: number;
  receivedBy: string;
}

/* -------------------------------- Customers -------------------------------- */

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  notes: string;
  tags: string[];
  loyaltyPoints: number;
  /** Visits and spend before today (from past records) */
  pastVisits: number;
  pastSpend: number;
  lastVisit?: string;
  createdAt: string;
}

export interface LoyaltyEntry {
  id: string;
  customerId: string;
  points: number;
  reason: string;
  at: string;
}

/* ---------------------------------- Staff ---------------------------------- */

export interface Employee {
  id: string;
  name: string;
  initials: string;
  role: StaffRole;
  phone: string;
  email: string;
  active: boolean;
  joinedOn: string;
}

export type Permission =
  | "pos.billing"
  | "pos.discount"
  | "pos.cancel"
  | "pos.refund"
  | "kitchen.view"
  | "menu.edit"
  | "inventory.edit"
  | "reports.view"
  | "staff.manage"
  | "settings.edit";

export interface ShiftRecord {
  id: string;
  employeeId: string;
  clockIn: string;
  clockOut?: string;
}
