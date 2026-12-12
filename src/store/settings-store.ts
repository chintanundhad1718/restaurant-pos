"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { billingConfig } from "@/config/billing";
import { taxClasses as defaultTaxClasses } from "@/data/menu";
import { branches as defaultBranches, restaurant as defaultRestaurant } from "@/data/restaurant";
import { floors as defaultFloors } from "@/data/tables";
import { catalogService } from "@/services/catalog.service";
import { push, syncBranch } from "@/services/sync";
import type { Floor, TaxClass } from "@/types/pos";
import type { Branch } from "@/types/restaurant";

export interface RestaurantProfile {
  name: string;
  legalName: string;
  gstin: string;
  fssai: string;
  phone: string;
  email: string;
  address: string;
}

export interface BillingSettings {
  serviceChargePercent: number;
  serviceChargeDefault: boolean;
  packingCharge: number;
  deliveryFee: number;
  chargesTaxRate: number;
  maxDiscountPercent: number;
  placeOfSupply: string;
  upiVpa: string;
  upiPayeeName: string;
}

export interface ReceiptSettings {
  header: string;
  footer: string;
  showGstin: boolean;
  showWaiter: boolean;
  showHsn: boolean;
  paperWidth: "58" | "80";
}

export type PrinterRole = "receipt" | "kitchen" | "bar";

export interface Printer {
  id: string;
  name: string;
  role: PrinterRole;
  connection: "network" | "usb";
  address: string;
  enabled: boolean;
}

interface SettingsState {
  restaurant: RestaurantProfile;
  branches: Branch[];
  billing: BillingSettings;
  taxClasses: Record<string, TaxClass>;
  receipt: ReceiptSettings;
  printers: Printer[];
  /** Floors of the current branch. Not saved in the browser; they come from the sample data or the API. */
  floors: Floor[];
  setRestaurant: (r: RestaurantProfile) => void;
  saveBranch: (b: Branch) => void;
  removeBranch: (id: string) => void;
  setBilling: (b: BillingSettings) => void;
  saveTaxClass: (t: TaxClass) => void;
  removeTaxClass: (id: string) => void;
  setReceipt: (r: ReceiptSettings) => void;
  savePrinter: (p: Printer) => void;
  removePrinter: (id: string) => void;
}

const defaults = () => ({
  restaurant: {
    name: defaultRestaurant.name,
    legalName: defaultRestaurant.legalName,
    gstin: defaultRestaurant.gstin,
    fssai: "11224999000123",
    phone: "080 4123 5678",
    email: "hello@saffrontable.example",
    address: "80 Feet Road, 4th Block, Koramangala, Bengaluru 560034",
  },
  branches: defaultBranches,
  billing: {
    serviceChargePercent: billingConfig.serviceChargePercent,
    serviceChargeDefault: billingConfig.serviceChargeDefault,
    packingCharge: billingConfig.packingCharge,
    deliveryFee: billingConfig.deliveryFee,
    chargesTaxRate: billingConfig.chargesTaxRate,
    maxDiscountPercent: billingConfig.maxDiscountPercent,
    placeOfSupply: billingConfig.placeOfSupply,
    upiVpa: billingConfig.upiVpa,
    upiPayeeName: billingConfig.upiPayeeName,
  },
  taxClasses: defaultTaxClasses,
  receipt: {
    header: "",
    footer: "Thank you! Visit again.",
    showGstin: true,
    showWaiter: true,
    showHsn: true,
    paperWidth: "80" as const,
  },
  floors: defaultFloors,
  printers: [
    { id: "prn_1", name: "Front counter", role: "receipt" as const, connection: "usb" as const, address: "USB001", enabled: true },
    { id: "prn_2", name: "Main kitchen", role: "kitchen" as const, connection: "network" as const, address: "192.168.1.51", enabled: true },
    { id: "prn_3", name: "Bar", role: "bar" as const, connection: "network" as const, address: "192.168.1.52", enabled: true },
  ],
});

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...defaults(),
      // Each action changes the screen at once, then push() sends it to the API (API mode only).
      setRestaurant: (restaurant) => {
        set({ restaurant });
        push(() => catalogService.saveRestaurant(restaurant));
      },
      saveBranch: (b) => {
        set((s) => ({
          branches: s.branches.some((x) => x.id === b.id) ? s.branches.map((x) => (x.id === b.id ? b : x)) : [...s.branches, b],
        }));
        push(() => catalogService.saveBranch(b));
      },
      removeBranch: (id) => {
        set((s) => ({ branches: s.branches.filter((b) => b.id !== id) }));
        push(() => catalogService.removeBranch(id));
      },
      setBilling: (billing) => {
        set({ billing });
        push(() => catalogService.saveBilling(billing));
      },
      saveTaxClass: (t) => {
        set((s) => ({ taxClasses: { ...s.taxClasses, [t.id]: t } }));
        push(() => catalogService.saveTaxClass(t));
      },
      removeTaxClass: (id) => {
        set((s) => {
          const next = { ...s.taxClasses };
          delete next[id];
          return { taxClasses: next };
        });
        push(() => catalogService.removeTaxClass(id));
      },
      setReceipt: (receipt) => {
        set({ receipt });
        push(() => catalogService.saveReceipt(receipt));
      },
      savePrinter: (p) => {
        set((s) => ({
          printers: s.printers.some((x) => x.id === p.id) ? s.printers.map((x) => (x.id === p.id ? p : x)) : [...s.printers, p],
        }));
        const branch = syncBranch();
        push(() => catalogService.savePrinter(branch, p));
      },
      removePrinter: (id) => {
        set((s) => ({ printers: s.printers.filter((p) => p.id !== id) }));
        const branch = syncBranch();
        push(() => catalogService.removePrinter(branch, id));
      },
    }),
    {
      name: "pos-settings",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        restaurant: s.restaurant,
        branches: s.branches,
        billing: s.billing,
        taxClasses: s.taxClasses,
        receipt: s.receipt,
        printers: s.printers,
      }),
      skipHydration: true,
    },
  ),
);

/** Non-reactive read for plain functions (bill maths, store actions). */
export const getSettings = () => useSettingsStore.getState();

/** Floors of the current branch. */
export function useFloors(): Floor[] {
  return useSettingsStore((s) => s.floors);
}
