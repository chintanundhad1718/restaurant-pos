// Sample comparison data. Today's numbers on the dashboard come from real
// orders and payments in the store; only "yesterday" is sample data until the
// Laravel reports API is connected.

/** Yesterday's sales (₹) and order count by hour of day. */
const yesterday: Record<number, { sales: number; orders: number }> = {
  11: { sales: 3240, orders: 4 },
  12: { sales: 7810, orders: 9 },
  13: { sales: 11260, orders: 13 },
  14: { sales: 8640, orders: 10 },
  15: { sales: 3920, orders: 5 },
  16: { sales: 2580, orders: 4 },
  17: { sales: 3460, orders: 5 },
  18: { sales: 6230, orders: 7 },
  19: { sales: 11840, orders: 12 },
  20: { sales: 15420, orders: 16 },
  21: { sales: 13090, orders: 14 },
  22: { sales: 7580, orders: 8 },
  23: { sales: 2410, orders: 3 },
};

export function yesterdayByHour(hour: number) {
  return yesterday[hour] ?? { sales: 0, orders: 0 };
}

export interface PastDay {
  /** YYYY-MM-DD */
  date: string;
  label: string;
  sales: number;
  orders: number;
  dineIn: number;
  takeaway: number;
  delivery: number;
  discounts: number;
  refunds: number;
}

/**
 * Sample totals for the previous `days` days (not including today), with a
 * weekend lift. Used only by the 7 and 30 day report views, and labelled as
 * sample data there.
 */
export function getPastDays(days: number): PastDay[] {
  let seed = 7_202_612;
  const rand = () => {
    // 32-bit LCG with integer maths, so it stays exact and repeatable.
    seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0;
    return (seed % 2_147_483_648) / 2_147_483_648;
  };
  const out: PastDay[] = [];
  for (let d = days; d >= 1; d--) {
    const date = new Date();
    date.setDate(date.getDate() - d);
    const dow = date.getDay();
    const weekend = dow === 0 || dow === 6 ? 1.35 : dow === 5 ? 1.15 : 1;
    const orders = Math.round((88 + rand() * 30) * weekend);
    const avg = 610 + rand() * 120;
    const sales = Math.round(orders * avg);
    const dineShare = 0.5 + rand() * 0.1;
    const takeShare = 0.22 + rand() * 0.06;
    out.push({
      date: date.toLocaleDateString("en-CA"),
      label: date.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
      sales,
      orders,
      dineIn: Math.round(sales * dineShare),
      takeaway: Math.round(sales * takeShare),
      delivery: Math.round(sales * (1 - dineShare - takeShare)),
      discounts: Math.round(sales * (0.02 + rand() * 0.02)),
      refunds: rand() < 0.3 ? Math.round(200 + rand() * 600) : 0,
    });
  }
  return out;
}
