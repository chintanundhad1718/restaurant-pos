"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRightLeft,
  CalendarClock,
  CalendarPlus,
  ChefHat,
  Clock,
  Combine,
  Move,
  Pencil,
  Phone,
  RotateCcw,
  ShoppingCart,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useFloors } from "@/store/settings-store";
import { waitersById } from "@/data/staff";
import { QtyStepper } from "@/features/pos/components/qty-stepper";
import { useNow } from "@/hooks/use-now";
import { formatDuration, formatINR, formatTime } from "@/lib/format";
import { isKotPending } from "@/lib/kitchen";
import { isActiveOrder, orderBill, tableStatus, tableStatusMeta, unsentCount } from "@/lib/order";
import { cn } from "@/lib/utils";
import { usePosStore } from "@/store/pos-store";
import type { DiningTable, Order, TableStatus } from "@/types/pos";
import { PickTableDialog, ReservationDialog } from "./table-dialogs";

const SNAP = 1; // percent

/* ------------------------------- Chairs ------------------------------- */

/** Chair positions around a table, as percent offsets inside the table box. */
function chairSpots(table: DiningTable): { left: number; top: number }[] {
  const n = table.capacity;
  if (table.layout.shape === "round") {
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      return { left: 50 + Math.cos(a) * 58, top: 50 + Math.sin(a) * 58 };
    });
  }
  // Split chairs between the long sides (and the short ends for 2-seaters).
  if (n <= 2) return [{ left: 50, top: -9 }, { left: 50, top: 109 }];
  const perSide = Math.ceil(n / 2);
  const spots: { left: number; top: number }[] = [];
  for (let i = 0; i < n; i++) {
    const side = i < perSide ? -9 : 109;
    const idx = i < perSide ? i : i - perSide;
    const count = i < perSide ? perSide : n - perSide;
    spots.push({ left: ((idx + 1) / (count + 1)) * 100, top: side });
  }
  return spots;
}

/* ------------------------------- Table node ------------------------------- */

interface TableNodeProps {
  table: DiningTable;
  order?: Order;
  status: TableStatus;
  selected: boolean;
  editing: boolean;
  now: Date | null;
  canvasRef: React.RefObject<HTMLDivElement | null>;
  onSelect: () => void;
}

function TableNode({ table, order, status, selected, editing, now, canvasRef, onSelect }: TableNodeProps) {
  const moveTable = usePosStore((s) => s.moveTable);
  const meta = tableStatusMeta[status];
  const { x, y, w, h, shape } = table.layout;
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ px: number; py: number; x: number; y: number } | null>(null);

  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);
  const snap = (v: number) => Math.round(v / SNAP) * SNAP;

  function onPointerDown(e: React.PointerEvent) {
    if (!editing) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { px: e.clientX, py: e.clientY, x, y };
    setDrag({ x, y });
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!editing || !start.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const dx = ((e.clientX - start.current.px) / rect.width) * 100;
    const dy = ((e.clientY - start.current.py) / rect.height) * 100;
    setDrag({ x: clamp(snap(start.current.x + dx), 100 - w), y: clamp(snap(start.current.y + dy), 100 - h) });
  }
  function onPointerUp() {
    if (!editing || !start.current) return;
    if (drag && (drag.x !== x || drag.y !== y)) moveTable(table.id, drag.x, drag.y);
    start.current = null;
    setDrag(null);
  }
  function onKeyDown(e: React.KeyboardEvent) {
    if (!editing) return;
    const step = e.shiftKey ? 5 : 1;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    moveTable(table.id, clamp(x + m[0], 100 - w), clamp(y + m[1], 100 - h));
  }

  const pos = drag ?? { x, y };
  const bill = order ? orderBill(order) : null;

  return (
    <button
      type="button"
      onClick={onSelect}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      aria-pressed={selected}
      aria-label={`Table ${table.name}, ${meta.label}, ${table.capacity} seats${editing ? ". Use arrow keys to move" : ""}`}
      style={{ left: `${pos.x}%`, top: `${pos.y}%`, width: `${w}%`, height: `${h}%` }}
      className={cn(
        "group absolute touch-none outline-none select-none",
        editing ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
        drag && "z-20",
      )}
    >
      {chairSpots(table).map((c, i) => (
        <span
          key={i}
          aria-hidden
          style={{ left: `${c.left}%`, top: `${c.top}%` }}
          className="absolute size-[clamp(6px,1.1vw,12px)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-border bg-card"
        />
      ))}
      <span
        className={cn(
          "absolute inset-0 flex flex-col items-center justify-center border-[1.5px] p-1 text-center transition-all",
          shape === "round" ? "rounded-full" : "rounded-xl",
          meta.card,
          selected && "ring-2 ring-navy ring-offset-2 ring-offset-background dark:ring-brand",
          editing && "border-dashed",
          drag && "shadow-lg",
          "group-focus-visible:ring-3 group-focus-visible:ring-ring/50",
        )}
      >
        <span className="text-[clamp(11px,1.3vw,18px)] leading-none font-bold">{table.name}</span>
        <span className={cn("mt-0.5 hidden items-center gap-0.5 text-[10px] font-semibold uppercase sm:flex", meta.text)}>
          <span className={cn("size-1.5 rounded-full", meta.dot)} />
          {meta.label}
        </span>
        {order && bill && (
          <span className="tabular mt-0.5 hidden text-[10px] text-muted-foreground md:block">
            {order.guests}/{table.capacity} · {now ? formatDuration(new Date(order.createdAt), now) : "--"}
          </span>
        )}
        {!order && status === "reserved" && table.reservation && (
          <span className="tabular mt-0.5 hidden text-[10px] text-muted-foreground md:block">
            {now ? formatTime(new Date(table.reservation.time)) : "--"}
          </span>
        )}
        {!order && status === "available" && (
          <span className="mt-0.5 hidden text-[10px] text-muted-foreground md:block">{table.capacity} seats</span>
        )}
        {editing && <Move className="absolute top-1 right-1 size-3 text-muted-foreground" />}
      </span>
    </button>
  );
}

/* ------------------------------- Detail panel ------------------------------- */

function TableDetails({ table, order, status, now, onClose }: { table: DiningTable; order?: Order; status: TableStatus; now: Date | null; onClose: () => void }) {
  const floors = useFloors();
  const router = useRouter();
  const openTable = usePosStore((s) => s.openTable);
  const setReservation = usePosStore((s) => s.setReservation);
  const [guests, setGuests] = useState(Math.min(table.reservation?.guests ?? 2, Math.max(table.capacity, 1)));
  const [pick, setPick] = useState<"transfer" | "merge" | null>(null);
  const [reserveOpen, setReserveOpen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const meta = tableStatusMeta[status];
  const floor = floors.find((f) => f.id === table.floorId);

  function goToPos(guestCount?: number) {
    openTable(table.id, guestCount);
    router.push("/pos");
  }

  const bill = order ? orderBill(order) : null;
  const pendingKots = order?.kots.filter(isKotPending).length ?? 0;
  const readyKots = order?.kots.filter((k) => k.status === "ready").length ?? 0;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-2 border-b p-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">Table {table.name}</h2>
            <Badge className={cn("gap-1", meta.card, meta.text)}>
              <span className={cn("size-1.5 rounded-full", meta.dot)} />
              {meta.label}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {floor?.name} · {table.capacity} seats · {table.layout.shape === "round" ? "Round" : "Square"} table
          </p>
        </div>
        <Button variant="ghost" size="icon-lg" aria-label="Close details" onClick={onClose}>
          <X />
        </Button>
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {order && bill ? (
          <>
            <div className="rounded-xl border p-3.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Order #{order.number}</span>
                <span className="tabular text-lg font-bold">{formatINR(bill.total)}</span>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Guests</dt>
                  <dd className="flex items-center gap-1 font-medium">
                    <Users className="size-3.5" /> {order.guests}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Seated for</dt>
                  <dd className="tabular flex items-center gap-1 font-medium">
                    <Clock className="size-3.5" /> {now ? formatDuration(new Date(order.createdAt), now) : "--"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Waiter</dt>
                  <dd className="font-medium">{waitersById[order.waiterId]?.name ?? "-"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Kitchen</dt>
                  <dd className="flex items-center gap-1 font-medium">
                    <ChefHat className="size-3.5" />
                    {order.kots.length === 0
                      ? "Not sent"
                      : pendingKots > 0
                        ? `${pendingKots} cooking`
                        : readyKots > 0
                          ? `${readyKots} ready to serve`
                          : "All served"}
                  </dd>
                </div>
              </dl>
              {unsentCount(order) > 0 && (
                <p className="mt-3 rounded-md bg-urgent-soft px-2.5 py-1.5 text-xs font-medium text-urgent">
                  {unsentCount(order)} item(s) not sent to the kitchen
                </p>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">Items ({bill.itemCount})</h3>
              <ul className="space-y-1.5 text-sm">
                {order.lines.map((l) => (
                  <li key={l.lineId} className="flex justify-between gap-2">
                    <span className="min-w-0 truncate">
                      {l.qty} × {l.name}
                      {l.variant && <span className="text-muted-foreground"> · {l.variant.name}</span>}
                    </span>
                    <span className="tabular shrink-0 text-muted-foreground">{formatINR(l.unitPrice * l.qty)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : (
          <>
            {table.reservation && (
              <div className="rounded-xl border border-reserved/30 bg-reserved-soft p-3.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-reserved">
                  <CalendarClock className="size-4" />
                  Reserved {now ? `for ${formatTime(new Date(table.reservation.time))}` : ""}
                </div>
                <p className="mt-2 font-semibold">{table.reservation.name}</p>
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Users className="size-3.5" /> {table.reservation.guests} guests
                  <Phone className="ml-2 size-3.5" /> {table.reservation.phone}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button variant="outline" size="sm" className="h-9" onClick={() => setReserveOpen(true)}>
                    <Pencil />
                    Edit
                  </Button>
                  <Button variant="outline" size="sm" className="h-9 text-destructive" onClick={() => setConfirmCancel(true)}>
                    <X />
                    Cancel booking
                  </Button>
                </div>
              </div>
            )}

            <div className="rounded-xl border p-3.5">
              <p className="text-sm font-semibold">{table.reservation ? "Seat the reservation" : "Seat walk-in guests"}</p>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Guests</span>
                <QtyStepper value={guests} min={1} max={30} onDecrement={() => setGuests((g) => g - 1)} onIncrement={() => setGuests((g) => g + 1)} />
              </div>
              {guests > table.capacity && <p className="mt-2 text-xs text-occupied">More guests than seats ({table.capacity}).</p>}
            </div>
          </>
        )}
      </div>

      <div className="space-y-2 border-t p-4">
        {order ? (
          <>
            <Button variant="brand" className="h-12 w-full text-base" onClick={() => goToPos()}>
              <ShoppingCart />
              Open order in POS
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="h-11" onClick={() => setPick("transfer")}>
                <ArrowRightLeft />
                Transfer
              </Button>
              <Button variant="outline" className="h-11" onClick={() => setPick("merge")}>
                <Combine />
                Merge
              </Button>
            </div>
          </>
        ) : (
          <>
            <Button
              variant="brand"
              className="h-12 w-full text-base"
              onClick={() => {
                if (table.reservation) setReservation(table.id, undefined);
                goToPos(guests);
              }}
            >
              <ShoppingCart />
              {table.reservation ? "Seat now and start order" : "Start order"}
            </Button>
            {!table.reservation && (
              <Button variant="outline" className="h-11 w-full" onClick={() => setReserveOpen(true)}>
                <CalendarPlus />
                Add reservation
              </Button>
            )}
          </>
        )}
      </div>

      {order && pick && (
        <PickTableDialog open={!!pick} onOpenChange={(o) => !o && setPick(null)} mode={pick} table={table} order={order} />
      )}
      {reserveOpen && <ReservationDialog key={table.id} open={reserveOpen} onOpenChange={setReserveOpen} table={table} />}
      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title="Cancel this reservation?"
        description={table.reservation ? `${table.reservation.name}, ${table.reservation.guests} guests. Let the guest know by phone.` : ""}
        confirmLabel="Cancel reservation"
        cancelLabel="Keep"
        destructive
        onConfirm={() => {
          setReservation(table.id, undefined);
          toast.success(`Reservation on ${table.name} cancelled`);
        }}
      />
    </div>
  );
}

/* --------------------------------- Screen --------------------------------- */

export function TablesScreen() {
  const floors = useFloors();
  const tables = usePosStore((s) => s.tables);
  const orders = usePosStore((s) => s.orders);
  const resetLayout = usePosStore((s) => s.resetLayout);
  const now = useNow(30_000);
  const [floorId, setFloorId] = useState(floors[0].id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);

  const orderByTable = useMemo(
    () => new Map(orders.filter((o) => isActiveOrder(o) && o.tableId).map((o) => [o.tableId as string, o])),
    [orders],
  );
  const floorTables = tables.filter((t) => t.floorId === floorId);
  const selected = tables.find((t) => t.id === selectedId);
  const statusOf = (t: DiningTable) => tableStatus(t, orderByTable.get(t.id), now);

  const counts = (list: DiningTable[]) =>
    (["available", "occupied", "reserved", "billing"] as TableStatus[]).map((s) => ({ s, n: list.filter((t) => statusOf(t) === s).length }));
  const seatedGuests = floorTables.reduce((n, t) => n + (orderByTable.get(t.id)?.guests ?? 0), 0);
  const seats = floorTables.reduce((n, t) => n + t.capacity, 0);

  const reservations = tables
    .filter((t) => t.reservation)
    .sort((a, b) => a.reservation!.time.localeCompare(b.reservation!.time));

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-3 border-b bg-card px-4 py-3">
          <div className="mr-auto">
            <h1 className="text-lg font-semibold">Tables</h1>
            <p className="tabular text-xs text-muted-foreground">
              {seatedGuests} of {seats} seats in use on this floor
            </p>
          </div>
          <div className="flex gap-1 rounded-lg bg-muted p-1" role="tablist" aria-label="Floor">
            {floors.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={floorId === f.id}
                onClick={() => {
                  setFloorId(f.id);
                  setSelectedId(null);
                }}
                className={cn(
                  "flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap text-muted-foreground",
                  floorId === f.id && "bg-card text-foreground shadow-sm",
                )}
              >
                {f.name}
                <span className="tabular text-xs opacity-60">{tables.filter((t) => t.floorId === f.id).length}</span>
              </button>
            ))}
          </div>
          {editing ? (
            <div className="flex gap-2">
              <Button variant="outline" className="h-9" onClick={() => setConfirmReset(true)}>
                <RotateCcw />
                Reset
              </Button>
              <Button
                variant="brand"
                className="h-9"
                onClick={() => {
                  setEditing(false);
                  toast.success("Floor layout saved");
                }}
              >
                Done
              </Button>
            </div>
          ) : (
            <Button variant="outline" className="h-9" onClick={() => setEditing(true)}>
              <Move />
              Edit layout
            </Button>
          )}
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 border-b bg-card px-4 py-2 text-xs text-muted-foreground">
          {counts(floorTables).map(({ s, n }) => (
            <span key={s} className="flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", tableStatusMeta[s].dot)} />
              {tableStatusMeta[s].label}
              <span className="tabular font-semibold text-foreground">{n}</span>
            </span>
          ))}
          {editing && <span className="ml-auto font-medium text-foreground">Drag tables to move them. Arrow keys move a selected table.</span>}
        </div>

        <div className="scrollbar-thin min-h-0 flex-1 overflow-auto p-4 sm:p-6">
          <div
            ref={canvasRef}
            className={cn(
              "relative mx-auto aspect-[16/10] w-full max-w-5xl min-w-[560px] rounded-2xl border bg-card",
              "bg-[radial-gradient(circle,var(--border)_1px,transparent_1px)] [background-size:24px_24px]",
              editing && "border-dashed border-brand/50",
            )}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedId(null);
            }}
          >
            <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-md border bg-background px-3 py-1 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              {floorId === "ground" ? "Entrance" : floorId === "terrace" ? "Stairs" : "Lift & stairs"}
            </span>
            {floorTables.map((t) => (
              <TableNode
                key={t.id}
                table={t}
                order={orderByTable.get(t.id)}
                status={statusOf(t)}
                selected={selectedId === t.id}
                editing={editing}
                now={now}
                canvasRef={canvasRef}
                onSelect={() => setSelectedId(t.id)}
              />
            ))}
          </div>
        </div>
      </div>

      <aside className="h-[min(520px,55dvh)] shrink-0 border-t bg-card lg:h-auto lg:w-[340px] lg:border-t-0 lg:border-l" aria-label="Table details">
        {selected ? (
          <TableDetails
            key={selected.id}
            table={selected}
            order={orderByTable.get(selected.id)}
            status={statusOf(selected)}
            now={now}
            onClose={() => setSelectedId(null)}
          />
        ) : (
          <div className="flex h-full flex-col">
            <div className="border-b p-4">
              <h2 className="font-semibold">Today&apos;s reservations</h2>
              <p className="text-xs text-muted-foreground">Select a table on the floor plan for details and actions.</p>
            </div>
            <div className="scrollbar-thin min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
              {reservations.length === 0 ? (
                <div className="flex flex-col items-center py-10 text-center text-sm text-muted-foreground">
                  <CalendarClock className="mb-2 size-7" />
                  No reservations for today
                </div>
              ) : (
                reservations.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setFloorId(t.floorId);
                      setSelectedId(t.id);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:border-reserved/50"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-reserved-soft text-sm font-bold text-reserved">
                      {t.name}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{t.reservation!.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {t.reservation!.guests} guests · {floors.find((f) => f.id === t.floorId)?.name}
                      </span>
                    </span>
                    <span className="tabular text-sm font-semibold">{now ? formatTime(new Date(t.reservation!.time)) : "--"}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </aside>

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset floor layout?"
        description="All tables on every floor go back to their default positions."
        confirmLabel="Reset layout"
        destructive
        onConfirm={() => {
          resetLayout();
          toast.success("Layout reset to default");
        }}
      />
    </div>
  );
}
