"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, Database, LayoutGrid, type LucideIcon, Percent, Printer, Store, UserCog } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useHydrated } from "@/hooks/use-hydrated";
import { cn } from "@/lib/utils";
import { isApiEnabled } from "@/services/api-client";
import { useSessionStore } from "@/store/session-store";
import { useSettingsStore } from "@/store/settings-store";
import { BranchesSection, DataSection, ServerResetSection, Panel, PrintersSection, RestaurantSection, TablesSection, TaxesSection } from "./settings-sections";

type Section = "restaurant" | "branches" | "taxes" | "printers" | "tables" | "roles" | "data";

const sections: { id: Section; label: string; icon: LucideIcon }[] = [
  { id: "restaurant", label: "Restaurant profile", icon: Store },
  { id: "branches", label: "Branches", icon: Building2 },
  { id: "taxes", label: "Taxes and charges", icon: Percent },
  { id: "printers", label: "Printers and receipts", icon: Printer },
  { id: "tables", label: "Tables and floors", icon: LayoutGrid },
  { id: "roles", label: "Users and roles", icon: UserCog },
];
const dataSection = { id: "data" as const, label: "Sample data", icon: Database };

export function SettingsScreen() {
  const hydrated = useHydrated(useSettingsStore.persist);
  const [section, setSection] = useState<Section>("restaurant");
  // Sample mode: resets the data saved in this browser. API mode: only the owner, where the server allows it.
  const canResetServer = useSessionStore((s) => s.staff.canResetSampleData === true);
  const showData = !isApiEnabled || canResetServer;
  const visible = showData ? [...sections, dataSection] : sections;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 p-4 sm:p-6">
      <PageHeader title="Settings" description="Restaurant profile, branches, taxes, printers and tables." />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="scrollbar-thin flex gap-1 overflow-x-auto lg:flex-col">
          {visible.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              aria-current={section === s.id ? "page" : undefined}
              className={cn(
                "flex h-10 shrink-0 items-center gap-2.5 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors",
                section === s.id ? "bg-card text-foreground shadow-xs ring-1 ring-border" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <s.icon className={cn("size-4", section === s.id && "text-brand-strong dark:text-brand")} />
              {s.label}
            </button>
          ))}
        </nav>

        <div className="min-w-0">
          {!hydrated ? (
            <Skeleton className="h-96 rounded-xl" aria-label="Loading settings" />
          ) : section === "restaurant" ? (
            <RestaurantSection />
          ) : section === "branches" ? (
            <BranchesSection />
          ) : section === "taxes" ? (
            <TaxesSection />
          ) : section === "printers" ? (
            <PrintersSection />
          ) : section === "tables" ? (
            <TablesSection />
          ) : section === "roles" ? (
            <Panel title="Users and roles" description="Employees and what each role can do are managed on the Staff screen.">
              <Button asChild variant="brand">
                <Link href="/staff">
                  Open Staff <ArrowRight />
                </Link>
              </Button>
            </Panel>
          ) : section === "data" && showData ? (
            isApiEnabled ? <ServerResetSection /> : <DataSection />
          ) : (
            <RestaurantSection />
          )}
        </div>
      </div>
    </div>
  );
}
