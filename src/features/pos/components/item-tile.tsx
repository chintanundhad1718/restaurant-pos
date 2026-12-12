import {
  Coffee,
  CookingPot,
  IceCreamCone,
  type LucideIcon,
  Pizza,
  Salad,
  Sandwich,
  UtensilsCrossed,
  Wheat,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { MenuItem } from "@/types/pos";

const categoryStyle: Record<string, { icon: LucideIcon; tile: string }> = {
  starters: { icon: Salad, tile: "from-lime-100 to-emerald-50 text-emerald-600 dark:from-emerald-500/15 dark:to-transparent dark:text-emerald-300" },
  mains: { icon: CookingPot, tile: "from-orange-100 to-amber-50 text-orange-600 dark:from-orange-500/15 dark:to-transparent dark:text-orange-300" },
  breads: { icon: Wheat, tile: "from-amber-100 to-yellow-50 text-amber-700 dark:from-amber-500/15 dark:to-transparent dark:text-amber-300" },
  pizza: { icon: Pizza, tile: "from-red-100 to-orange-50 text-red-600 dark:from-red-500/15 dark:to-transparent dark:text-red-300" },
  burgers: { icon: Sandwich, tile: "from-yellow-100 to-orange-50 text-yellow-700 dark:from-yellow-500/15 dark:to-transparent dark:text-yellow-300" },
  beverages: { icon: Coffee, tile: "from-sky-100 to-cyan-50 text-sky-700 dark:from-sky-500/15 dark:to-transparent dark:text-sky-300" },
  desserts: { icon: IceCreamCone, tile: "from-pink-100 to-rose-50 text-pink-600 dark:from-pink-500/15 dark:to-transparent dark:text-pink-300" },
};

/**
 * Item picture. Uses the item photo when one is set, otherwise a tinted
 * tile with the category icon so the grid stays easy to scan.
 */
export function ItemTile({ item, className }: { item: MenuItem; className?: string }) {
  const style = categoryStyle[item.categoryId] ?? {
    icon: UtensilsCrossed,
    tile: "from-muted to-background text-muted-foreground",
  };
  const Icon = style.icon;

  if (item.image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- image hosts are configured per restaurant
      <img src={item.image} alt="" loading="lazy" className={cn("h-full w-full object-cover", className)} />
    );
  }

  return (
    <div aria-hidden className={cn("grid h-full w-full place-items-center bg-gradient-to-br", style.tile, className)}>
      <Icon className="size-8 opacity-90" strokeWidth={1.6} />
    </div>
  );
}
