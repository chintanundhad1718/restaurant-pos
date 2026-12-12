import type {
  Customer,
  Employee,
  Ingredient,
  LoyaltyEntry,
  Permission,
  Purchase,
  ShiftRecord,
  StockMovement,
  Supplier,
} from "@/types/backoffice";
import type { StaffRole } from "@/types/restaurant";

// Sample data only. Dates are relative to "now".

const daysAgo = (d: number, h = 10) => {
  const x = new Date();
  x.setDate(x.getDate() - d);
  x.setHours(h, 0, 0, 0);
  return x.toISOString();
};
const todayAt = (h: number, m = 0) => {
  const x = new Date();
  x.setHours(h, m, 0, 0);
  return x.toISOString();
};

/* -------------------------------- Inventory -------------------------------- */

export const ingredientCategories = ["Dairy", "Vegetables", "Meat & Seafood", "Grains & Flour", "Spices & Oils", "Beverages", "Packaging"];

export function getSampleSuppliers(): Supplier[] {
  return [
    { id: "sup_1", name: "Nandini Dairy Distributors", contactPerson: "Ravi Kumar", phone: "98451 22001", email: "orders@nandinidist.example", gstin: "29AAACN1234B1Z2", supplies: "Milk, paneer, curd, butter, cream", leadTimeDays: 1 },
    { id: "sup_2", name: "Fresh Fields Produce", contactPerson: "Lakshmi Devi", phone: "99000 45120", email: "sales@freshfields.example", gstin: "29AAFCF5678K1Z9", supplies: "Vegetables, herbs, fruit", leadTimeDays: 1 },
    { id: "sup_3", name: "Coastal Meats & Seafood", contactPerson: "Imran Sheikh", phone: "98860 77231", email: "imran@coastalmeats.example", gstin: "29AAGCC4321M1Z4", supplies: "Chicken, mutton, fish", leadTimeDays: 1 },
    { id: "sup_4", name: "Metro Wholesale", contactPerson: "Accounts desk", phone: "080 4567 8900", email: "b2b@metro.example", gstin: "29AABCM9876Q1Z1", supplies: "Rice, flour, oil, spices, beverages", leadTimeDays: 2 },
    { id: "sup_5", name: "GreenPack Solutions", contactPerson: "Sunil Rao", phone: "97400 11882", email: "hello@greenpack.example", gstin: "29AAICG1122P1Z7", supplies: "Takeaway boxes, bags, cutlery", leadTimeDays: 4 },
  ];
}

export function getSampleIngredients(): Ingredient[] {
  const i = (id: string, name: string, category: string, unit: Ingredient["unit"], stock: number, reorderLevel: number, costPerUnit: number, supplierId: string): Ingredient => ({ id, name, category, unit, stock, reorderLevel, costPerUnit, supplierId });
  return [
    i("ing_paneer", "Paneer", "Dairy", "kg", 2.5, 5, 380, "sup_1"),
    i("ing_milk", "Full cream milk", "Dairy", "L", 18, 10, 64, "sup_1"),
    i("ing_butter", "Butter (unsalted)", "Dairy", "kg", 3.2, 2, 520, "sup_1"),
    i("ing_cream", "Fresh cream", "Dairy", "L", 1.5, 3, 240, "sup_1"),
    i("ing_curd", "Curd", "Dairy", "kg", 6, 4, 90, "sup_1"),
    i("ing_mozz", "Mozzarella", "Dairy", "kg", 4, 3, 560, "sup_1"),
    i("ing_onion", "Onion", "Vegetables", "kg", 22, 15, 38, "sup_2"),
    i("ing_tomato", "Tomato", "Vegetables", "kg", 14, 12, 32, "sup_2"),
    i("ing_capsicum", "Capsicum", "Vegetables", "kg", 3, 4, 80, "sup_2"),
    i("ing_spinach", "Spinach", "Vegetables", "kg", 0, 3, 60, "sup_2"),
    i("ing_ginger", "Ginger-garlic paste", "Vegetables", "kg", 2.8, 2, 150, "sup_2"),
    i("ing_chicken", "Chicken (boneless)", "Meat & Seafood", "kg", 11, 8, 290, "sup_3"),
    i("ing_mutton", "Mutton (curry cut)", "Meat & Seafood", "kg", 3.5, 4, 780, "sup_3"),
    i("ing_basa", "Basa fillet", "Meat & Seafood", "kg", 0, 2, 420, "sup_3"),
    i("ing_basmati", "Basmati rice", "Grains & Flour", "kg", 42, 20, 115, "sup_4"),
    i("ing_maida", "Maida", "Grains & Flour", "kg", 25, 15, 42, "sup_4"),
    i("ing_atta", "Whole wheat atta", "Grains & Flour", "kg", 18, 15, 48, "sup_4"),
    i("ing_oil", "Sunflower oil", "Spices & Oils", "L", 30, 20, 155, "sup_4"),
    i("ing_garam", "Garam masala", "Spices & Oils", "kg", 1.2, 1, 640, "sup_4"),
    i("ing_saffron", "Saffron", "Spices & Oils", "g", 6, 5, 320, "sup_4"),
    i("ing_coke", "Coca-Cola 300 ml can", "Beverages", "pcs", 36, 48, 28, "sup_4"),
    i("ing_water", "Packaged water 1 L", "Beverages", "pcs", 60, 48, 12, "sup_4"),
    i("ing_coffee", "Filter coffee powder", "Beverages", "kg", 2.4, 2, 720, "sup_4"),
    i("ing_box", "Takeaway box (750 ml)", "Packaging", "pcs", 140, 200, 9, "sup_5"),
    i("ing_bag", "Paper carry bag", "Packaging", "pcs", 310, 150, 6, "sup_5"),
  ];
}

export function getSampleMovements(): StockMovement[] {
  return [
    { id: "mv_1", ingredientId: "ing_paneer", change: -1.5, reason: "usage", note: "Lunch service", at: todayAt(15, 10), by: "Chef Arun" },
    { id: "mv_2", ingredientId: "ing_spinach", change: -0.8, reason: "wastage", note: "Wilted, not usable", at: todayAt(11, 20), by: "Chef Arun" },
    { id: "mv_3", ingredientId: "ing_chicken", change: 10, reason: "purchase", note: "PO-0412", at: todayAt(9, 30), by: "Priya Nair" },
    { id: "mv_4", ingredientId: "ing_onion", change: 20, reason: "purchase", note: "PO-0411", at: todayAt(9, 15), by: "Priya Nair" },
    { id: "mv_5", ingredientId: "ing_coke", change: -12, reason: "correction", note: "Count after audit", at: daysAgo(1, 22), by: "Manoj Shetty" },
  ];
}

export function getSamplePurchases(): Purchase[] {
  return [
    { id: "po_412", number: "PO-0412", supplierId: "sup_3", invoiceNo: "CMS/24/8812", date: todayAt(9, 30), lines: [{ ingredientId: "ing_chicken", qty: 10, rate: 290 }], gstRate: 0, receivedBy: "Priya Nair" },
    { id: "po_411", number: "PO-0411", supplierId: "sup_2", invoiceNo: "FF-30981", date: todayAt(9, 15), lines: [{ ingredientId: "ing_onion", qty: 20, rate: 38 }, { ingredientId: "ing_tomato", qty: 10, rate: 32 }], gstRate: 0, receivedBy: "Priya Nair" },
    { id: "po_410", number: "PO-0410", supplierId: "sup_4", invoiceNo: "MW-INV-77120", date: daysAgo(1, 16), lines: [{ ingredientId: "ing_basmati", qty: 25, rate: 115 }, { ingredientId: "ing_oil", qty: 15, rate: 155 }, { ingredientId: "ing_coke", qty: 48, rate: 28 }], gstRate: 5, receivedBy: "Manoj Shetty" },
    { id: "po_409", number: "PO-0409", supplierId: "sup_1", invoiceNo: "NDD/1187", date: daysAgo(2, 8), lines: [{ ingredientId: "ing_paneer", qty: 8, rate: 380 }, { ingredientId: "ing_milk", qty: 30, rate: 64 }], gstRate: 5, receivedBy: "Manoj Shetty" },
    { id: "po_408", number: "PO-0408", supplierId: "sup_5", invoiceNo: "GPS-2291", date: daysAgo(5, 12), lines: [{ ingredientId: "ing_box", qty: 500, rate: 9 }, { ingredientId: "ing_bag", qty: 300, rate: 6 }], gstRate: 18, receivedBy: "Manoj Shetty" },
  ];
}

/* -------------------------------- Customers -------------------------------- */

export function getSampleCustomers(): Customer[] {
  const c = (id: string, name: string, phone: string, email: string, pastVisits: number, pastSpend: number, loyaltyPoints: number, lastVisitDays: number, tags: string[], notes = ""): Customer => ({
    id, name, phone, email, pastVisits, pastSpend, loyaltyPoints, tags, notes,
    lastVisit: daysAgo(lastVisitDays, 20),
    createdAt: daysAgo(lastVisitDays + pastVisits * 9, 19),
  });
  return [
    c("cus_1", "Arjun Menon", "98860 33421", "arjun.m@example.com", 14, 18640, 186, 6, ["Regular"], "Prefers filter coffee without sugar."),
    c("cus_2", "Kavya S.", "90080 51177", "kavya.s@example.com", 8, 9320, 93, 11, ["Delivery"]),
    c("cus_3", "Rohan Kapoor", "98450 12345", "rohan.k@example.com", 22, 41210, 412, 3, ["VIP", "Regular"], "Birthday in March. Likes the corner table T7."),
    c("cus_4", "Mehta family", "99860 44120", "", 5, 12880, 128, 24, ["Family"], "Needs a high chair for a toddler."),
    c("cus_5", "Neha Gupta", "97311 20456", "neha.g@example.com", 3, 2140, 21, 40, []),
    c("cus_6", "Farah Khan", "96866 77001", "farah.k@example.com", 11, 15730, 157, 9, ["Regular"], "Jain food only."),
    c("cus_7", "Siddharth Rao", "98455 90210", "", 1, 860, 8, 65, []),
    c("cus_8", "Meera Iyer", "99459 31313", "meera.i@example.com", 17, 26450, 264, 2, ["VIP"], "Allergic to peanuts."),
  ];
}

export function getSampleLoyalty(): LoyaltyEntry[] {
  return [
    { id: "ly_1", customerId: "cus_3", points: 41, reason: "Earned on bill #0988", at: daysAgo(3, 21) },
    { id: "ly_2", customerId: "cus_3", points: -100, reason: "Redeemed for dessert", at: daysAgo(10, 21) },
    { id: "ly_3", customerId: "cus_1", points: 12, reason: "Earned on bill #0961", at: daysAgo(6, 13) },
    { id: "ly_4", customerId: "cus_8", points: 50, reason: "Goodwill for late order", at: daysAgo(2, 20) },
  ];
}

/* ---------------------------------- Staff ---------------------------------- */

export function getSampleEmployees(): Employee[] {
  const e = (id: string, name: string, role: StaffRole, phone: string, joinedDays: number, active = true): Employee => ({
    id, name, role, phone, active,
    initials: name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase(),
    email: `${name.split(" ")[0].toLowerCase()}@saffrontable.example`,
    joinedOn: daysAgo(joinedDays),
  });
  return [
    e("stf_101", "Kiran Bhat", "owner", "98450 00101", 1460),
    e("stf_102", "Manoj Shetty", "manager", "98450 00102", 980),
    e("stf_104", "Priya Nair", "cashier", "98450 00104", 410),
    e("stf_105", "Deepak Joshi", "cashier", "98450 00105", 120),
    e("stf_201", "Rahul Verma", "waiter", "98450 00201", 300),
    e("stf_202", "Anjali Rao", "waiter", "98450 00202", 250),
    e("stf_203", "Vikram Singh", "waiter", "98450 00203", 190),
    e("stf_204", "Sneha Iyer", "waiter", "98450 00204", 75),
    e("stf_301", "Arun Kumar", "chef", "98450 00301", 700),
    e("stf_302", "Joseph D'Souza", "chef", "98450 00302", 520),
    e("stf_303", "Faizal Ahmed", "chef", "98450 00303", 60, false),
  ];
}

export const allPermissions: { id: Permission; label: string; group: string }[] = [
  { id: "pos.billing", label: "Take orders and payments", group: "POS" },
  { id: "pos.discount", label: "Give discounts", group: "POS" },
  { id: "pos.cancel", label: "Cancel orders and void items", group: "POS" },
  { id: "pos.refund", label: "Issue refunds", group: "POS" },
  { id: "kitchen.view", label: "Use kitchen display", group: "Kitchen" },
  { id: "menu.edit", label: "Edit menu and prices", group: "Back office" },
  { id: "inventory.edit", label: "Adjust stock and purchases", group: "Back office" },
  { id: "reports.view", label: "View sales reports", group: "Back office" },
  { id: "staff.manage", label: "Manage staff and roles", group: "Admin" },
  { id: "settings.edit", label: "Change settings", group: "Admin" },
];

export function getDefaultRolePermissions(): Record<StaffRole, Permission[]> {
  const all = allPermissions.map((p) => p.id);
  return {
    owner: all,
    manager: all.filter((p) => p !== "settings.edit"),
    cashier: ["pos.billing", "pos.discount", "kitchen.view"],
    waiter: ["pos.billing", "kitchen.view"],
    chef: ["kitchen.view", "inventory.edit"],
  };
}

export function getSampleShifts(): ShiftRecord[] {
  return [
    { id: "sh_1", employeeId: "stf_104", clockIn: todayAt(9, 0) },
    { id: "sh_2", employeeId: "stf_102", clockIn: todayAt(10, 0) },
    { id: "sh_3", employeeId: "stf_201", clockIn: todayAt(11, 0) },
    { id: "sh_4", employeeId: "stf_202", clockIn: todayAt(11, 5) },
    { id: "sh_5", employeeId: "stf_203", clockIn: todayAt(11, 0) },
    { id: "sh_6", employeeId: "stf_204", clockIn: todayAt(12, 30) },
    { id: "sh_7", employeeId: "stf_301", clockIn: todayAt(10, 30) },
    { id: "sh_8", employeeId: "stf_302", clockIn: todayAt(7, 0), clockOut: todayAt(13, 0) },
    { id: "sh_9", employeeId: "stf_105", clockIn: todayAt(7, 0), clockOut: todayAt(11, 0) },
  ];
}
