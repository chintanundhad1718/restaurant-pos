import type { Branch, Restaurant, StaffMember } from "@/types/restaurant";

// Sample data only. Replace with API responses once the Laravel backend is connected.

export const restaurant: Restaurant = {
  id: "rst_01",
  name: "Saffron Table",
  legalName: "Saffron Table Hospitality Pvt. Ltd.",
  gstin: "29ABCDE1234F1Z5",
};

export const branches: Branch[] = [
  { id: "br_kor", name: "Koramangala", city: "Bengaluru", code: "BLR-KOR" },
  { id: "br_ind", name: "Indiranagar", city: "Bengaluru", code: "BLR-IND" },
  { id: "br_hsr", name: "HSR Layout", city: "Bengaluru", code: "BLR-HSR" },
  { id: "br_bnd", name: "Bandra West", city: "Mumbai", code: "BOM-BND" },
];

export const currentStaff: StaffMember = {
  id: "stf_104",
  name: "Priya Nair",
  initials: "PN",
  role: "cashier",
  email: "priya.nair@saffrontable.example",
};

export const DEFAULT_TERMINAL = "POS-01";
export const DEFAULT_OPENING_CASH = 5000;
