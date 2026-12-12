import type { BillBreakdown } from "@/lib/billing";

/* ---------------------------------- Menu ---------------------------------- */

export type DietType = "veg" | "non_veg" | "egg";

export interface TaxClass {
  id: string;
  name: string;
  /** Total GST rate in percent, split equally into CGST and SGST for intra-state sales. */
  rate: number;
  /** True when menu prices already include this tax (for example MRP items). */
  inclusive: boolean;
  hsnSac: string;
}

export interface MenuCategory {
  id: string;
  name: string;
  /** Lucide icon name key used for the image fallback tile */
  icon: string;
}

export interface MenuVariant {
  id: string;
  name: string;
  /** Full price of the item in this variant */
  price: number;
}

export interface AddonOption {
  id: string;
  name: string;
  price: number;
}

export interface AddonGroup {
  id: string;
  name: string;
  min: number;
  max: number;
  options: AddonOption[];
}

export interface MenuItem {
  id: string;
  name: string;
  categoryId: string;
  description: string;
  /** Base price. When the item has variants the first variant price is used. */
  price: number;
  diet: DietType;
  taxClassId: string;
  available: boolean;
  popular?: boolean;
  spicy?: boolean;
  /** Optional photo URL. Cards fall back to an icon tile when missing. */
  image?: string;
  variants?: MenuVariant[];
  addonGroups?: AddonGroup[];
}

/* ---------------------------------- Tables -------------------------------- */

export interface Floor {
  id: string;
  name: string;
}

export interface Reservation {
  name: string;
  guests: number;
  /** ISO timestamp */
  time: string;
  phone: string;
}

export type TableShape = "square" | "round" | "rect";

/** Position on the floor plan, in percent of the floor canvas. */
export interface TableLayout {
  x: number;
  y: number;
  w: number;
  h: number;
  shape: TableShape;
}

export interface DiningTable {
  id: string;
  name: string;
  floorId: string;
  capacity: number;
  layout: TableLayout;
  reservation?: Reservation;
}

export type TableStatus = "available" | "occupied" | "reserved" | "billing";

/* ---------------------------------- Orders -------------------------------- */

export type OrderType = "dine_in" | "takeaway" | "delivery";
export type OrderStatus = "open" | "billing" | "paid" | "cancelled";
export type DeliveryChannel = "direct" | "swiggy" | "zomato";

export interface CartLineAddon {
  groupId: string;
  optionId: string;
  name: string;
  price: number;
}

export interface CartLine {
  lineId: string;
  itemId: string;
  name: string;
  diet: DietType;
  variant?: { id: string; name: string };
  addons: CartLineAddon[];
  /** Price for one unit including variant and add-ons */
  unitPrice: number;
  qty: number;
  /** Quantity already sent to the kitchen on a KOT */
  sentQty: number;
  note: string;
  taxClassId: string;
}

export interface Discount {
  kind: "percent" | "flat";
  value: number;
  reason: string;
}

export interface CustomerInfo {
  name: string;
  phone: string;
  address: string;
}

export type KitchenStation = "kitchen" | "bar";

export interface KotItem {
  itemId: string;
  name: string;
  variant?: string;
  addons: string[];
  qty: number;
  note: string;
  station: KitchenStation;
  /** Ticked off by the kitchen while preparing */
  done: boolean;
}

/** new -> accepted -> preparing -> ready -> served */
export type KotStatus = "new" | "accepted" | "preparing" | "ready" | "served";

export interface Kot {
  id: string;
  number: number;
  orderId: string;
  createdAt: string;
  items: KotItem[];
  status: KotStatus;
  priority: boolean;
  /** A void ticket tells the kitchen to stop preparing items that were removed from the order */
  void?: boolean;
  acceptedAt?: string;
  startedAt?: string;
  readyAt?: string;
  servedAt?: string;
}

export type PaymentMethod = "cash" | "upi" | "card";
export type PaymentStatus = "pending" | "processing" | "paid" | "failed" | "refunded" | "partially_refunded";

export interface Payment {
  id: string;
  orderId: string;
  orderNumber: number;
  method: PaymentMethod;
  /** Amount applied to the bill */
  amount: number;
  tip: number;
  /** Cash only: amount handed over by the guest */
  tendered?: number;
  change?: number;
  reference?: string;
  status: PaymentStatus;
  refundedAmount: number;
  createdAt: string;
  cashier: string;
}

export interface Order {
  id: string;
  number: number;
  type: OrderType;
  status: OrderStatus;
  tableId?: string;
  guests: number;
  waiterId: string;
  customer: CustomerInfo;
  channel: DeliveryChannel;
  lines: CartLine[];
  discount?: Discount;
  serviceCharge: boolean;
  held: boolean;
  kots: Kot[];
  createdAt: string;
  updatedAt: string;
  /** Planned equal or item-wise split amounts, set from the split bill dialog */
  splitPlan?: number[];
  cancelReason?: string;
  /**
   * Bill saved when the order is completed or cancelled, so later changes to
   * tax rates or charges never change a closed bill.
   */
  finalBill?: BillBreakdown;
  /**
   * API mode: goes up on every change saved on the server. A screen ignores live
   * updates older than the version it shows. Missing on orders not saved yet.
   */
  version?: number;
}
