/**
 * Core domain types shared across the app.
 * Field names use camelCase. The API layer maps Laravel (snake_case)
 * responses into these shapes.
 */

export interface Restaurant {
  id: string;
  name: string;
  legalName: string;
  gstin: string;
}

export interface Branch {
  id: string;
  name: string;
  city: string;
  code: string;
}

export type StaffRole = "owner" | "manager" | "cashier" | "waiter" | "chef";

export interface StaffMember {
  id: string;
  name: string;
  initials: string;
  role: StaffRole;
  email: string;
  /** Set when logged in through the API. Sample mode has no permission list. */
  permissions?: string[];
  /** API mode: the owner may reset the server's sample data from Settings. */
  canResetSampleData?: boolean;
}

export type ShiftStatus = "active" | "closed";

export interface Shift {
  status: ShiftStatus;
  /** ISO timestamp when the shift started. Null when no shift is open. */
  startedAt: string | null;
  terminal: string;
  openingCash: number;
}

export type NotificationType =
  | "order_ready"
  | "new_order"
  | "low_stock"
  | "reservation"
  | "payment_failed";

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  /** ISO timestamp */
  createdAt: string;
  read: boolean;
  /** Route to open when the notification is clicked */
  href: string;
}
