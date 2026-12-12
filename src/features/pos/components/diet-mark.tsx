import { cn } from "@/lib/utils";
import type { DietType } from "@/types/pos";

const meta: Record<DietType, { label: string; border: string; fill: string; triangle?: boolean }> = {
  veg: { label: "Vegetarian", border: "border-green-600", fill: "bg-green-600" },
  non_veg: { label: "Non-vegetarian", border: "border-[#8b3a1e]", fill: "", triangle: true },
  egg: { label: "Contains egg", border: "border-amber-500", fill: "bg-amber-500" },
};

/** Indian food-type symbol: green dot for veg, brown triangle for non-veg, amber dot for egg. */
export function DietMark({ diet, className }: { diet: DietType; className?: string }) {
  const m = meta[diet];
  return (
    <span
      role="img"
      aria-label={m.label}
      title={m.label}
      className={cn(
        "inline-grid size-3.5 shrink-0 place-items-center rounded-[3px] border-[1.5px] bg-white",
        m.border,
        className,
      )}
    >
      {m.triangle ? (
        <span className="size-0 border-x-[3.5px] border-b-[6px] border-x-transparent border-b-[#8b3a1e]" />
      ) : (
        <span className={cn("size-1.5 rounded-full", m.fill)} />
      )}
    </span>
  );
}
