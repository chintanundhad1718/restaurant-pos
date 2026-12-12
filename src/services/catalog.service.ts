import type { BillingSettings, Printer, ReceiptSettings, RestaurantProfile } from "@/store/settings-store";
import type { DiningTable, Floor, MenuCategory, MenuItem, Reservation, TaxClass } from "@/types/pos";
import type { Branch } from "@/types/restaurant";
import { apiRequest } from "./api-client";

/**
 * Menu, settings and tables through the Laravel API (Phase 2).
 *
 * The API uses the same ids and camelCase shapes as the frontend, so most calls
 * send the record as it is. PUT on a record URL creates it when it is new.
 *
 * This file must not import the stores: the stores import it.
 */

/** GET /api/catalog: everything the app loads at start, for one branch. */
export interface Catalog {
  branch: string;
  restaurant: RestaurantProfile;
  billing: BillingSettings;
  receipt: ReceiptSettings;
  branches: Branch[];
  taxClasses: TaxClass[];
  categories: MenuCategory[];
  items: MenuItem[];
  floors: Floor[];
  tables: DiningTable[];
  printers: Printer[];
}

const put = <T>(path: string, body: unknown) => apiRequest<T>(path, { method: "PUT", body: JSON.stringify(body) });
const del = (path: string) => apiRequest<void>(path, { method: "DELETE" });
const id = encodeURIComponent;

export const catalogService = {
  load(branchId?: string): Promise<Catalog> {
    return apiRequest<Catalog>(`/api/catalog${branchId ? `?branch=${id(branchId)}` : ""}`);
  },

  // Settings
  saveRestaurant: (value: RestaurantProfile) => put("/api/settings/restaurant", value),
  saveBilling: (value: BillingSettings) => put("/api/settings/billing", value),
  saveReceipt: (value: ReceiptSettings) => put("/api/settings/receipt", value),
  saveTaxClass: (tax: TaxClass) => put(`/api/tax-classes/${id(tax.id)}`, tax),
  removeTaxClass: (taxId: string) => del(`/api/tax-classes/${id(taxId)}`),
  saveBranch: (branch: Branch) => put(`/api/branches/${id(branch.id)}`, branch),
  removeBranch: (branchId: string) => del(`/api/branches/${id(branchId)}`),
  savePrinter: (branchId: string, printer: Printer) => put(`/api/branches/${id(branchId)}/printers/${id(printer.id)}`, printer),
  removePrinter: (branchId: string, printerId: string) => del(`/api/branches/${id(branchId)}/printers/${id(printerId)}`),

  // Menu
  saveCategory: (category: MenuCategory) => put(`/api/menu/categories/${id(category.id)}`, category),
  removeCategory: (categoryId: string) => del(`/api/menu/categories/${id(categoryId)}`),
  orderCategories: (ids: string[]) => put("/api/menu/category-order", { ids }),
  saveItem: (item: MenuItem) => put(`/api/menu/items/${id(item.id)}`, item),
  bulkItems: (body: { action: "availability" | "price" | "move" | "delete"; ids: string[]; available?: boolean; percent?: number; categoryId?: string }) =>
    apiRequest("/api/menu/items/bulk", { method: "POST", body: JSON.stringify(body) }),

  // Tables of one branch
  saveTable: (branchId: string, table: DiningTable) => put(`/api/branches/${id(branchId)}/tables/${id(table.id)}`, table),
  removeTable: (branchId: string, tableId: string) => del(`/api/branches/${id(branchId)}/tables/${id(tableId)}`),
  moveTable: (branchId: string, tableId: string, x: number, y: number) =>
    apiRequest(`/api/branches/${id(branchId)}/tables/${id(tableId)}/position`, { method: "PATCH", body: JSON.stringify({ x, y }) }),
  reserveTable: (branchId: string, tableId: string, reservation: Reservation) =>
    put(`/api/branches/${id(branchId)}/tables/${id(tableId)}/reservation`, reservation),
  clearReservation: (branchId: string, tableId: string) => del(`/api/branches/${id(branchId)}/tables/${id(tableId)}/reservation`),
};
