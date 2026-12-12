import {
  BarChart3,
  Boxes,
  ChefHat,
  CreditCard,
  LayoutDashboard,
  LayoutGrid,
  type LucideIcon,
  ReceiptText,
  Settings,
  ShoppingCart,
  UserCog,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import type { Permission } from "@/types/backoffice";

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  description: string;
  /** Keyboard shortcut digit used with Alt (Alt+1, Alt+2 ...) */
  shortcut?: string;
  /** Build phase in which the screen is delivered */
  phase: number;
  /** Permission needed to open the screen. No value means every logged in staff member can open it. */
  permission?: Permission;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const navGroups: NavGroup[] = [
  {
    label: "Operations",
    items: [
      {
        title: "Dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
        description: "Today's sales, orders and live restaurant activity",
        shortcut: "1",
        phase: 3,
      },
      {
        title: "POS / New Order",
        href: "/pos",
        icon: ShoppingCart,
        description: "Take dine-in, takeaway and delivery orders and bill them",
        shortcut: "2",
        phase: 2,
        permission: "pos.billing",
      },
      {
        title: "Tables",
        href: "/tables",
        icon: LayoutGrid,
        description: "Floor layout, table status, merge and transfer",
        shortcut: "3",
        phase: 3,
        permission: "pos.billing",
      },
      {
        title: "Kitchen Display",
        href: "/kitchen",
        icon: ChefHat,
        description: "Live kitchen tickets from new to ready",
        shortcut: "4",
        phase: 3,
        permission: "kitchen.view",
      },
      {
        title: "Orders",
        href: "/orders",
        icon: ReceiptText,
        description: "Active, completed and cancelled orders",
        shortcut: "5",
        phase: 4,
        permission: "pos.billing",
      },
    ],
  },
  {
    label: "Management",
    items: [
      {
        title: "Menu",
        href: "/menu",
        icon: UtensilsCrossed,
        description: "Categories, items, variants, add-ons and taxes",
        phase: 4,
        permission: "menu.edit",
      },
      {
        title: "Inventory",
        href: "/inventory",
        icon: Boxes,
        description: "Ingredient stock, suppliers and purchases",
        phase: 4,
        permission: "inventory.edit",
      },
      {
        title: "Customers",
        href: "/customers",
        icon: Users,
        description: "Customer profiles, order history and loyalty",
        phase: 4,
        permission: "pos.billing",
      },
      {
        title: "Staff",
        href: "/staff",
        icon: UserCog,
        description: "Employees, roles, shifts and cashier activity",
        phase: 4,
        permission: "staff.manage",
      },
      {
        title: "Payments",
        href: "/payments",
        icon: CreditCard,
        description: "Payment history, refunds and settlements",
        phase: 2,
        permission: "pos.billing",
      },
    ],
  },
  {
    label: "Insights",
    items: [
      {
        title: "Sales & Reports",
        href: "/reports",
        icon: BarChart3,
        description: "Sales, products, taxes and reconciliation reports",
        phase: 4,
        permission: "reports.view",
      },
    ],
  },
];

export const settingsNavItem: NavItem = {
  title: "Settings",
  href: "/settings",
  icon: Settings,
  description: "Restaurant profile, branches, taxes, printers and roles",
  phase: 4,
  permission: "settings.edit",
};

export const allNavItems: NavItem[] = [...navGroups.flatMap((g) => g.items), settingsNavItem];

export function findNavItem(pathname: string): NavItem | undefined {
  return allNavItems.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
}
