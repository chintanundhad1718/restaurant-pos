"use client";

import { MapPin } from "lucide-react";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { isApiEnabled } from "@/services/api-client";
import { useSessionStore } from "@/store/session-store";
import { useSettingsStore } from "@/store/settings-store";
import { cn } from "@/lib/utils";

export function BranchSelector({ className }: { className?: string }) {
  const branchId = useSessionStore((s) => s.branchId);
  const setBranch = useSessionStore((s) => s.setBranch);
  const branches = useSettingsStore((s) => s.branches);
  const cities = [...new Set(branches.map((b) => b.city))];
  // With the API, only the owner may open other branches. Everybody else works at their own branch.
  const role = useSessionStore((s) => s.staff.role);
  const locked = isApiEnabled && role !== "owner";

  function handleChange(id: string) {
    if (id === branchId) return;
    setBranch(id);
    const branch = branches.find((b) => b.id === id);
    if (branch) toast.success(`Switched to ${branch.name}, ${branch.city}`);
  }

  return (
    <Select value={branchId} onValueChange={handleChange} disabled={locked}>
      <SelectTrigger aria-label="Current branch" className={cn("gap-2 font-medium data-[size=default]:h-9", className)}>
        <MapPin className="size-4 text-brand-strong dark:text-brand" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="start" className="min-w-52">
        {cities.map((city) => (
          <SelectGroup key={city}>
            <SelectLabel>{city}</SelectLabel>
            {branches
              .filter((b) => b.city === city)
              .map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name}
                </SelectItem>
              ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}
