"use client";

import { Kbd } from "@/components/common/kbd";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { allNavItems } from "@/config/navigation";
import { usePermission } from "@/hooks/use-permission";
import { useUiStore } from "@/store/ui-store";

const general: { keys: string[]; label: string }[] = [
  { keys: ["Ctrl", "K"], label: "Open search" },
  { keys: ["/"], label: "Open search" },
  { keys: ["Ctrl", "B"], label: "Collapse or expand sidebar" },
  { keys: ["?"], label: "Show this list" },
  { keys: ["Esc"], label: "Close dialog or menu" },
];

const pos: { keys: string[]; label: string }[] = [
  { keys: ["F2"], label: "Search the menu" },
  { keys: ["Enter"], label: "Add first search result" },
  { keys: ["F4"], label: "Send to kitchen (KOT)" },
  { keys: ["F8"], label: "Hold order" },
  { keys: ["F9"], label: "Proceed to payment" },
  { keys: ["Ctrl", "S"], label: "Save order" },
  { keys: ["Ctrl", "P"], label: "Print bill" },
];

export function ShortcutsDialog() {
  const open = useUiStore((s) => s.shortcutsOpen);
  const setOpen = useUiStore((s) => s.setShortcutsOpen);

  const { canOpen } = usePermission();
  const navigation = allNavItems
    .filter((n) => n.shortcut && canOpen(n))
    .map((n) => ({ keys: ["Alt", n.shortcut as string], label: `Go to ${n.title}` }));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Work faster at the counter. POS keys work on the POS screen when no window is open.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 sm:grid-cols-3">
          {[
            { title: "POS billing", rows: pos },
            { title: "General", rows: general },
            { title: "Navigation", rows: navigation },
          ].map((section) => (
            <section key={section.title}>
              <h3 className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                {section.title}
              </h3>
              <ul className="space-y-2">
                {section.rows.map((row) => (
                  <li key={row.label + row.keys.join()} className="flex items-center justify-between gap-3 text-sm">
                    <span>{row.label}</span>
                    <span className="flex gap-1">
                      {row.keys.map((k) => (
                        <Kbd key={k}>{k}</Kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
