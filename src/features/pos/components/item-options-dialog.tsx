"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { buildLine, selectionFromLine } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useActiveOrder, usePosStore } from "@/store/pos-store";
import type { AddonGroup, MenuItem } from "@/types/pos";
import { usePosUi } from "../pos-ui-store";
import { DietMark } from "./diet-mark";
import { QtyStepper } from "./qty-stepper";

const QUICK_NOTES = ["Less spicy", "Extra spicy", "No onion", "No garlic", "Jain", "Less oil", "Pack separately"];

function groupRule(g: AddonGroup) {
  if (g.min === 1 && g.max === 1) return "Required · choose 1";
  if (g.min > 0) return `Required · choose ${g.min} to ${g.max}`;
  return `Optional · up to ${g.max}`;
}

function OptionsForm({ item, lineId }: { item: MenuItem; lineId?: string }) {
  const order = useActiveOrder();
  const addLine = usePosStore((s) => s.addLine);
  const replaceLine = usePosStore((s) => s.replaceLine);
  const close = usePosUi((s) => s.close);
  const editing = lineId ? order?.lines.find((l) => l.lineId === lineId) : undefined;

  const initial = editing ? selectionFromLine(editing) : {};
  const [variantId, setVariantId] = useState(initial.variantId ?? item.variants?.[0]?.id);
  const [addons, setAddons] = useState<Record<string, string[]>>(() => {
    if (initial.addons) return initial.addons;
    // Pre-select the first option of required single-choice groups.
    const preset: Record<string, string[]> = {};
    for (const g of item.addonGroups ?? []) if (g.min === 1 && g.max === 1) preset[g.id] = [g.options[0].id];
    return preset;
  });
  const [qty, setQty] = useState(initial.qty ?? 1);
  const [note, setNote] = useState(initial.note ?? "");
  const [submitted, setSubmitted] = useState(false);

  const preview = buildLine(item, { variantId, addons, qty, note });
  const groupErrors = (item.addonGroups ?? []).filter((g) => (addons[g.id]?.length ?? 0) < g.min);

  function toggle(g: AddonGroup, optionId: string) {
    setAddons((prev) => {
      const cur = prev[g.id] ?? [];
      if (g.max === 1) return { ...prev, [g.id]: cur.includes(optionId) && g.min === 0 ? [] : [optionId] };
      if (cur.includes(optionId)) return { ...prev, [g.id]: cur.filter((x) => x !== optionId) };
      if (cur.length >= g.max) return prev;
      return { ...prev, [g.id]: [...cur, optionId] };
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (groupErrors.length) return;
    if (note.length > 140) return;
    if (editing) replaceLine(editing.lineId, { ...preview, sentQty: 0 });
    else addLine(preview);
    close();
  }

  return (
    <form onSubmit={submit} noValidate className="flex max-h-[85dvh] flex-col">
      <DialogHeader className="border-b px-5 pt-5 pb-4">
        <div className="flex items-start gap-2 pr-8">
          <DietMark diet={item.diet} className="mt-1" />
          <div>
            <DialogTitle className="text-lg">{item.name}</DialogTitle>
            <DialogDescription>{item.description}</DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div className="scrollbar-thin min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
        {item.variants && item.variants.length > 1 && (
          <fieldset>
            <legend className="mb-2 flex w-full items-center justify-between text-sm font-semibold">
              Size / portion <span className="text-xs font-normal text-muted-foreground">Required · choose 1</span>
            </legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup">
              {item.variants.map((v) => {
                const on = v.id === variantId;
                return (
                  <button
                    key={v.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setVariantId(v.id)}
                    className={cn(
                      "flex min-h-14 flex-col items-start justify-center rounded-lg border-[1.5px] px-3 py-2 text-left transition-colors",
                      on ? "border-brand bg-brand-soft" : "hover:border-input",
                    )}
                  >
                    <span className="text-sm font-medium">{v.name}</span>
                    <span className="tabular text-xs text-muted-foreground">{formatINR(v.price)}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        {item.addonGroups?.map((g) => {
          const picked = addons[g.id] ?? [];
          const invalid = submitted && picked.length < g.min;
          return (
            <fieldset key={g.id} aria-invalid={invalid || undefined}>
              <legend className="mb-2 flex w-full items-center justify-between text-sm font-semibold">
                {g.name}
                <span className={cn("text-xs font-normal", invalid ? "text-destructive" : "text-muted-foreground")}>
                  {groupRule(g)}
                </span>
              </legend>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {g.options.map((o) => {
                  const on = picked.includes(o.id);
                  const full = !on && g.max > 1 && picked.length >= g.max;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      role={g.max === 1 ? "radio" : "checkbox"}
                      aria-checked={on}
                      disabled={full}
                      onClick={() => toggle(g, o.id)}
                      className={cn(
                        "flex h-11 items-center gap-2.5 rounded-lg border-[1.5px] px-3 text-left text-sm transition-colors disabled:opacity-40",
                        on ? "border-brand bg-brand-soft" : "hover:border-input",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-4 shrink-0 place-items-center border",
                          g.max === 1 ? "rounded-full" : "rounded",
                          on ? "border-brand-strong bg-brand-strong text-white dark:border-brand dark:bg-brand" : "border-input",
                        )}
                      >
                        {on && <Check className="size-3" strokeWidth={3} />}
                      </span>
                      <span className="flex-1">{o.name}</span>
                      <span className="tabular text-xs text-muted-foreground">{o.price ? `+${formatINR(o.price)}` : "Free"}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          );
        })}

        <div>
          <label htmlFor="item-note" className="mb-2 flex items-center justify-between text-sm font-semibold">
            Kitchen note
            <span className={cn("text-xs font-normal", note.length > 140 ? "text-destructive" : "text-muted-foreground")}>
              {note.length}/140
            </span>
          </label>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {QUICK_NOTES.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setNote((prev) => (prev.includes(n) ? prev : prev ? `${prev}, ${n}` : n))}
                className="h-8 rounded-full border px-3 text-xs text-muted-foreground transition-colors hover:border-brand/50 hover:text-foreground"
              >
                {n}
              </button>
            ))}
          </div>
          <Textarea
            id="item-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="For example: well done, sauce on the side"
            rows={2}
            aria-invalid={note.length > 140 || undefined}
          />
        </div>
      </div>

      <DialogFooter className="flex-row items-center gap-3 border-t px-5 py-4 sm:justify-between">
        <QtyStepper size="lg" value={qty} min={1} onDecrement={() => setQty((q) => q - 1)} onIncrement={() => setQty((q) => q + 1)} />
        <Button type="submit" variant="brand" className="h-11 flex-1 text-[15px] sm:flex-none sm:px-6">
          {editing ? "Update item" : "Add to order"} · {formatINR(preview.unitPrice * qty)}
        </Button>
      </DialogFooter>
      {submitted && groupErrors.length > 0 && (
        <p role="alert" className="px-5 pb-3 text-xs text-destructive">
          Please choose: {groupErrors.map((g) => g.name).join(", ")}
        </p>
      )}
    </form>
  );
}

export function ItemOptionsDialog() {
  const dialog = usePosUi((s) => s.dialog);
  const close = usePosUi((s) => s.close);
  const open = dialog?.type === "options";

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="gap-0 p-0 sm:max-w-lg">
        {open && <OptionsForm key={dialog.lineId ?? dialog.item.id} item={dialog.item} lineId={dialog.lineId} />}
      </DialogContent>
    </Dialog>
  );
}
