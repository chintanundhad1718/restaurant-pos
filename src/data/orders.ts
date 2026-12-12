import { buildLine, type LineSelection } from "@/lib/cart";
import { toKotItem } from "@/lib/kitchen";
import { orderBill } from "@/lib/order";
import { menuItems, menuItemsById } from "@/data/menu";
import type { CartLine, Kot, KotStatus, Order, OrderType, Payment, PaymentMethod } from "@/types/pos";

// Sample orders and payments for today. Times are relative to "now", and the
// generated history uses a fixed seed so every reload looks the same.

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

/** Small seeded random generator (mulberry32) for repeatable sample data. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function line(itemId: string, qty: number, sent: boolean, sel: LineSelection = {}): CartLine {
  const l = buildLine(menuItemsById[itemId], { ...sel, qty });
  return { ...l, sentQty: sent ? qty : 0 };
}

function kotFor(orderId: string, number: number, lines: CartLine[], ageMin: number, status: KotStatus, priority = false): Kot {
  const created = Date.now() - ageMin * 60_000;
  const iso = (offsetMin: number) => new Date(created + offsetMin * 60_000).toISOString();
  const reached = (s: KotStatus) =>
    ["new", "accepted", "preparing", "ready", "served"].indexOf(status) >= ["new", "accepted", "preparing", "ready", "served"].indexOf(s);
  return {
    id: `kot_${orderId}_${number}`,
    number,
    orderId,
    createdAt: iso(0),
    items: lines.map((l) => ({ ...toKotItem(l, l.sentQty), done: reached("ready") })),
    status,
    priority,
    acceptedAt: reached("accepted") ? iso(1) : undefined,
    startedAt: reached("preparing") ? iso(2) : undefined,
    // Vary prep (7-17 min) and serve times per ticket so history looks real.
    readyAt: reached("ready") ? iso(Math.min(7 + (number % 11), Math.max(ageMin - 2, 3))) : undefined,
    servedAt: reached("served") ? iso(Math.min(9 + (number % 11) + (number % 3), Math.max(ageMin - 1, 4))) : undefined,
  };
}

function order(
  partial: Partial<Order> & Pick<Order, "id" | "number" | "type" | "lines">,
  ageMin: number,
  kotStatus: KotStatus = "preparing",
  priority = false,
): Order {
  const createdAt = minutesAgo(ageMin);
  const sentLines = partial.lines.filter((l) => l.sentQty > 0);
  return {
    status: "open",
    guests: 2,
    waiterId: "stf_201",
    customer: { name: "", phone: "", address: "" },
    channel: "direct",
    serviceCharge: false,
    held: false,
    kots: sentLines.length
      ? [kotFor(partial.id, partial.number - 1000, sentLines, Math.max(ageMin - 3, 1), kotStatus, priority)]
      : [],
    createdAt,
    updatedAt: createdAt,
    ...partial,
  };
}

/* ------------------------------ Active orders ------------------------------ */

function activeOrders(): Order[] {
  return [
    order(
      {
        id: "ord_1041",
        number: 1041,
        type: "dine_in",
        tableId: "T2",
        guests: 3,
        waiterId: "stf_201",
        lines: [
          line("st_paneer_tikka", 1, true, { addons: { spice: ["medium"] } }),
          line("mn_dal_makhani", 1, true, { variantId: "full" }),
          line("br_butter_naan", 4, true),
          line("bv_fresh_lime", 2, true, { variantId: "salted" }),
        ],
      },
      34,
      "ready",
    ),
    order(
      {
        id: "ord_1044",
        number: 1044,
        type: "dine_in",
        tableId: "T4",
        guests: 4,
        waiterId: "stf_202",
        lines: [
          line("st_chicken_tikka", 1, true, { addons: { spice: ["hot"] }, note: "Extra spicy" }),
          line("mn_butter_chicken", 1, true, { variantId: "full" }),
          line("br_chicken_biryani", 1, true),
          line("br_garlic_naan", 3, true),
          line("bv_coke", 2, true),
        ],
      },
      52,
      "served",
    ),
    order(
      {
        id: "ord_1039",
        number: 1039,
        type: "dine_in",
        tableId: "T5",
        guests: 5,
        waiterId: "stf_203",
        status: "billing",
        serviceCharge: true,
        lines: [
          line("pz_margherita", 1, true, { variantId: "lrg", addons: { pz_crust: ["thin"], pz_top: ["olives"] } }),
          line("bg_paneer", 2, true),
          line("st_crispy_corn", 1, true),
          line("bv_cold_coffee", 3, true),
          line("ds_brownie", 2, true),
        ],
      },
      78,
      "served",
    ),
    order(
      {
        id: "ord_1049",
        number: 1049,
        type: "dine_in",
        tableId: "F1",
        guests: 2,
        waiterId: "stf_204",
        lines: [line("mn_paneer_butter", 1, false, { variantId: "half" }), line("br_tandoori_roti", 4, false)],
      },
      6,
    ),
    order(
      {
        id: "ord_1046",
        number: 1046,
        type: "dine_in",
        tableId: "R2",
        guests: 4,
        waiterId: "stf_202",
        lines: [
          line("st_chicken_65", 1, true),
          line("mn_mutton_rogan", 1, true, { variantId: "full", note: "Less oil" }),
          line("br_laccha", 4, true),
          line("bv_water", 2, true),
        ],
      },
      23,
      "preparing",
      true,
    ),
    order(
      {
        id: "ord_1048",
        number: 1048,
        type: "dine_in",
        tableId: "F3",
        guests: 2,
        waiterId: "stf_204",
        lines: [
          line("pz_bbq_chicken", 1, true, { variantId: "med", addons: { pz_crust: ["stuffed"] } }),
          line("bv_cold_coffee", 2, true),
        ],
      },
      9,
      "accepted",
    ),
    order(
      {
        id: "ord_1047",
        number: 1047,
        type: "dine_in",
        tableId: "T6",
        guests: 2,
        waiterId: "stf_203",
        lines: [
          line("st_hara_kebab", 1, true, { note: "Jain" }),
          line("bv_masala_chai", 2, true),
        ],
      },
      4,
      "new",
    ),
    order(
      {
        id: "ord_1050",
        number: 1050,
        type: "takeaway",
        held: true,
        customer: { name: "Arjun", phone: "98860 33421", address: "" },
        lines: [line("bv_filter_coffee", 2, false), line("ds_gulab_jamun", 1, false)],
      },
      9,
    ),
    order(
      {
        id: "ord_1051",
        number: 1051,
        type: "delivery",
        channel: "swiggy",
        customer: { name: "Kavya S.", phone: "90080 51177", address: "12, 4th Cross, 5th Block, Koramangala" },
        lines: [line("br_chicken_biryani", 2, true), line("st_chicken_65", 1, true), line("ds_kulfi", 2, true)],
      },
      15,
      "preparing",
    ),
  ];
}

/* ----------------------------- Today's history ----------------------------- */

interface History {
  orders: Order[];
  payments: Payment[];
}

const HISTORY_NUMBERS = [...Array.from({ length: 38 }, (_, i) => 1001 + i), 1040, 1042, 1043, 1045];

/** Paid (and one cancelled) orders from earlier today, generated with a fixed seed. */
function history(): History {
  const rand = rng(20261209);
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
  const available = menuItems.filter((i) => i.available);
  const orders: Order[] = [];
  const payments: Payment[] = [];

  // Spread the orders from opening time (11 am) until now, oldest first.
  // Early in the morning there is no "today" yet, so fall back to the last 9.5 hours.
  const open = new Date();
  open.setHours(11, 0, 0, 0);
  const sinceOpen = (Date.now() - open.getTime()) / 60_000;
  const span = sinceOpen > 120 ? Math.min(sinceOpen - 10, 720) : 570;
  HISTORY_NUMBERS.forEach((number, idx) => {
    const t = idx / HISTORY_NUMBERS.length;
    const ageMin = Math.round(span - Math.pow(t, 0.85) * (span - 30) + rand() * 8);
    const r = rand();
    const type: OrderType = r < 0.55 ? "dine_in" : r < 0.8 ? "takeaway" : "delivery";
    const count = 2 + Math.floor(rand() * 4);
    const lines: CartLine[] = [];
    for (let i = 0; i < count; i++) {
      const item = pick(available);
      const qty = item.categoryId === "breads" && !item.variants ? 2 + Math.floor(rand() * 3) : 1 + Math.floor(rand() * 2);
      const addons: Record<string, string[]> = {};
      for (const g of item.addonGroups ?? []) if (g.min > 0) addons[g.id] = [g.options[0].id];
      const variantId = item.variants ? pick(item.variants).id : undefined;
      const l = line(item.id, qty, true, { variantId, addons });
      const same = lines.find((x) => x.itemId === l.itemId && x.variant?.id === l.variant?.id);
      if (same) {
        same.qty += qty;
        same.sentQty += qty;
      } else lines.push(l);
    }
    const id = `ord_${number}`;
    const cancelled = number === 1045;
    const o = order(
      {
        id,
        number,
        type,
        lines,
        status: cancelled ? "cancelled" : "paid",
        cancelReason: cancelled ? "Guest left · Long wait time" : undefined,
        tableId: type === "dine_in" ? pick(["T1", "T2", "T3", "T5", "T8", "F2", "F5", "R1", "R3"]) : undefined,
        guests: type === "dine_in" ? 2 + Math.floor(rand() * 4) : 1,
        waiterId: pick(["stf_201", "stf_202", "stf_203", "stf_204"]),
        channel: type === "delivery" ? pick(["direct", "swiggy", "zomato"] as const) : "direct",
        customer:
          type === "dine_in"
            ? { name: "", phone: "", address: "" }
            : { name: pick(["Neha", "Karthik", "Farah", "Siddharth", "Meera", "Aditya"]), phone: "", address: type === "delivery" ? "HSR Layout, Sector 2" : "" },
      },
      ageMin,
      "served",
    );
    o.updatedAt = minutesAgo(Math.max(ageMin - 25, 1));
    orders.push(o);
    if (cancelled) return;

    const total = orderBill(o).total;
    const paidAt = Math.max(ageMin - 25, 1);
    const mr = rand();
    const method: PaymentMethod = o.channel !== "direct" ? "upi" : mr < 0.5 ? "upi" : mr < 0.75 ? "card" : "cash";
    const base: Payment = {
      id: `pay_${number}`,
      orderId: id,
      orderNumber: number,
      method,
      amount: total,
      tip: 0,
      status: "paid",
      refundedAmount: 0,
      createdAt: minutesAgo(paidAt),
      cashier: "Priya Nair",
      reference:
        method === "upi"
          ? `UPI ${4029 * 100000000 + Math.floor(rand() * 99999999)}`
          : method === "card"
            ? `${pick(["VISA", "MC", "RUPAY"])} •• ${1000 + Math.floor(rand() * 8999)} · AUTH ${100000 + Math.floor(rand() * 899999)}`
            : undefined,
    };
    if (method === "cash") {
      const tendered = Math.ceil(total / 100) * 100;
      Object.assign(base, { tendered, change: tendered - total });
    }

    // A few realistic special cases.
    if (number === 1033) {
      payments.push({ ...base, id: "pay_1033_fail", method: "card", status: "failed", reference: "MC •• 7765 · Declined by bank", createdAt: minutesAgo(paidAt + 2), tendered: undefined, change: undefined });
      payments.push({ ...base, method: "upi", reference: "UPI 402907754120", tendered: undefined, change: undefined });
    } else if (number === 1034) {
      const cash = Math.round(total * 0.6);
      payments.push({ ...base, id: "pay_1034_cash", method: "cash", amount: cash, tendered: cash, change: 0, reference: undefined });
      payments.push({ ...base, id: "pay_1034_card", method: "card", amount: total - cash, reference: "RUPAY •• 9021 · AUTH 553017", tendered: undefined, change: undefined });
    } else if (number === 1037) {
      payments.push({ ...base, method: "card", tip: 100, reference: "VISA •• 4417 · AUTH 718203", tendered: undefined, change: undefined });
    } else if (number === 1032) {
      payments.push({ ...base, status: "partially_refunded", refundedAmount: 149, reference: `${base.reference ?? "Cash"} · Refund: Quality complaint` });
    } else {
      payments.push(base);
    }
  });

  return { orders, payments };
}

/* --------------------------------- Exports --------------------------------- */

export function getSampleData(): { orders: Order[]; payments: Payment[] } {
  const h = history();
  return { orders: [...h.orders, ...activeOrders()], payments: h.payments };
}

/** Next KOT number after the seeded tickets. */
export const SAMPLE_NEXT_KOT = 52;
