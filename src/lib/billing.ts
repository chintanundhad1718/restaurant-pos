import { billingConfig } from "@/config/billing";
import type { CartLine, Discount, OrderType, TaxClass } from "@/types/pos";

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface TaxRow {
  rate: number;
  inclusive: boolean;
  taxable: number;
  cgst: number;
  sgst: number;
}

export interface BillBreakdown {
  /** Sum of line amounts at menu price */
  subtotal: number;
  discount: number;
  serviceCharge: number;
  packingCharge: number;
  deliveryFee: number;
  /** GST rows grouped by rate. Inclusive rows are already inside the menu price. */
  taxes: TaxRow[];
  /** GST added on top of the bill (exclusive rates only) */
  addedTax: number;
  /** GST already inside menu prices */
  includedTax: number;
  roundOff: number;
  total: number;
  itemCount: number;
}

/** Charge rules from Settings > Tax configuration. */
export interface ChargeRules {
  serviceChargePercent: number;
  packingCharge: number;
  deliveryFee: number;
  chargesTaxRate: number;
}

export interface BillOptions {
  type: OrderType;
  /** Defaults to config/billing.ts when not given */
  charges?: ChargeRules;
  discount?: Discount;
  serviceCharge: boolean;
  /** Direct delivery pays a delivery fee; aggregator orders do not */
  chargeDeliveryFee: boolean;
}

export function discountAmount(discount: Discount | undefined, subtotal: number): number {
  if (!discount || subtotal <= 0) return 0;
  const raw = discount.kind === "percent" ? (subtotal * discount.value) / 100 : discount.value;
  return round2(Math.min(Math.max(raw, 0), subtotal));
}

/**
 * Calculates the bill with item-wise GST.
 *
 * - Discount is applied before tax and spread over lines by their share of the subtotal.
 * - Exclusive tax classes add CGST + SGST on top of the discounted line value.
 * - Inclusive tax classes (MRP items) carry their GST inside the price; it is shown, not added.
 * - Service, packing and delivery charges are taxed at charges.chargesTaxRate.
 * - The grand total is rounded to the nearest rupee.
 */
export function calculateBill(
  lines: CartLine[],
  taxClasses: Record<string, TaxClass>,
  opts: BillOptions,
): BillBreakdown {
  const rules: ChargeRules = opts.charges ?? billingConfig;
  const subtotal = round2(lines.reduce((sum, l) => sum + l.unitPrice * l.qty, 0));
  const discount = discountAmount(opts.discount, subtotal);
  const ratio = subtotal > 0 ? (subtotal - discount) / subtotal : 0;

  const rows = new Map<string, TaxRow>();
  const addRow = (rate: number, inclusive: boolean, taxable: number, tax: number) => {
    if (rate <= 0) return;
    const key = `${rate}-${inclusive}`;
    const row = rows.get(key) ?? { rate, inclusive, taxable: 0, cgst: 0, sgst: 0 };
    row.taxable += taxable;
    row.cgst += tax / 2;
    row.sgst += tax / 2;
    rows.set(key, row);
  };

  for (const line of lines) {
    const tc = taxClasses[line.taxClassId];
    if (!tc) continue;
    const net = line.unitPrice * line.qty * ratio;
    if (tc.inclusive) {
      const base = net / (1 + tc.rate / 100);
      addRow(tc.rate, true, base, net - base);
    } else {
      addRow(tc.rate, false, net, (net * tc.rate) / 100);
    }
  }

  const afterDiscount = subtotal - discount;
  const serviceCharge =
    opts.type === "dine_in" && opts.serviceCharge
      ? round2((afterDiscount * rules.serviceChargePercent) / 100)
      : 0;
  const packingCharge = opts.type !== "dine_in" && lines.length > 0 ? rules.packingCharge : 0;
  const deliveryFee =
    opts.type === "delivery" && opts.chargeDeliveryFee && lines.length > 0 ? rules.deliveryFee : 0;

  const charges = serviceCharge + packingCharge + deliveryFee;
  if (charges > 0) addRow(rules.chargesTaxRate, false, charges, (charges * rules.chargesTaxRate) / 100);

  const taxes = [...rows.values()]
    .map((r) => ({ ...r, taxable: round2(r.taxable), cgst: round2(r.cgst), sgst: round2(r.sgst) }))
    .sort((a, b) => Number(a.inclusive) - Number(b.inclusive) || a.rate - b.rate);

  const addedTax = round2(taxes.filter((t) => !t.inclusive).reduce((s, t) => s + t.cgst + t.sgst, 0));
  const includedTax = round2(taxes.filter((t) => t.inclusive).reduce((s, t) => s + t.cgst + t.sgst, 0));

  const exact = round2(afterDiscount + charges + addedTax);
  const total = Math.round(exact);

  return {
    subtotal,
    discount,
    serviceCharge,
    packingCharge,
    deliveryFee,
    taxes,
    addedTax,
    includedTax,
    roundOff: round2(total - exact),
    total,
    itemCount: lines.reduce((n, l) => n + l.qty, 0),
  };
}
