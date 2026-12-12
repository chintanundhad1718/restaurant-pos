import type { CustomerInfo, Order } from "@/types/pos";

export type CustomerErrors = Partial<Record<keyof CustomerInfo, string>>;

const PHONE_RE = /^[6-9]\d{9}$/;

export function normalisePhone(phone: string): string {
  return phone.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
}

/** Customer details needed before an order can go to the kitchen or be paid. */
export function validateCustomer(order: Order): CustomerErrors {
  const errors: CustomerErrors = {};
  if (order.type === "dine_in") return errors;

  const { name, phone, address } = order.customer;
  const digits = normalisePhone(phone);

  if (order.type === "delivery") {
    if (!name.trim()) errors.name = "Customer name is required for delivery.";
    if (!digits) errors.phone = "Phone number is required for delivery.";
    if (order.channel === "direct" && address.trim().length < 10)
      errors.address = "Enter the full delivery address.";
  }
  if (digits && !PHONE_RE.test(digits)) errors.phone = "Enter a valid 10-digit mobile number.";
  return errors;
}
