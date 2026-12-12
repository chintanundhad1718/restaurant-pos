import type { AppNotification } from "@/types/restaurant";

// Sample data only. Timestamps are generated relative to "now" so the
// relative time labels always look realistic.

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

export function getSampleNotifications(): AppNotification[] {
  return [
    {
      id: "ntf_1",
      type: "order_ready",
      title: "Order #1048 is ready",
      message: "Table T4 · 3 items ready for pickup at the pass",
      createdAt: minutesAgo(2),
      read: false,
      href: "/kitchen",
    },
    {
      id: "ntf_2",
      type: "payment_failed",
      title: "Card payment failed",
      message: "Order #1043 · ₹2,360 declined by the bank. Retry or use another method.",
      createdAt: minutesAgo(9),
      read: false,
      href: "/payments",
    },
    {
      id: "ntf_3",
      type: "low_stock",
      title: "Low stock: Paneer",
      message: "2.5 kg left, below the 5 kg reorder level",
      createdAt: minutesAgo(26),
      read: false,
      href: "/inventory",
    },
    {
      id: "ntf_4",
      type: "reservation",
      title: "Reservation in 30 minutes",
      message: "Mehta family · 6 guests · Table F2",
      createdAt: minutesAgo(41),
      read: true,
      href: "/tables",
    },
    {
      id: "ntf_5",
      type: "new_order",
      title: "New delivery order #1051",
      message: "Swiggy · 4 items · ₹1,184",
      createdAt: minutesAgo(58),
      read: true,
      href: "/orders",
    },
  ];
}
