import { UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-lg bg-brand text-white shadow-sm shadow-black/20",
        className,
      )}
    >
      <UtensilsCrossed className="size-[18px]" strokeWidth={2.25} />
    </span>
  );
}
