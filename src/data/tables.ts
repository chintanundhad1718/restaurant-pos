import type { DiningTable, Floor, TableLayout, TableShape } from "@/types/pos";

// Sample data only.

export const floors: Floor[] = [
  { id: "ground", name: "Ground Floor" },
  { id: "first", name: "First Floor" },
  { id: "terrace", name: "Terrace" },
];

const at = (h: number, m: number) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

/**
 * Size on the floor canvas (percent). The canvas is 16:10, so a square
 * table needs height = width x 1.6.
 */
function L(x: number, y: number, capacity: number, shape: TableShape = "square"): TableLayout {
  if (shape === "rect") {
    const w = capacity >= 10 ? 30 : capacity >= 8 ? 24 : 18;
    return { x, y, w, h: 17.6, shape };
  }
  const w = capacity <= 2 ? 8 : 11;
  return { x, y, w, h: w * 1.6, shape };
}

export function getSampleTables(): DiningTable[] {
  return [
    { id: "T1", name: "T1", floorId: "ground", capacity: 2, layout: L(6, 10, 2) },
    { id: "T2", name: "T2", floorId: "ground", capacity: 4, layout: L(22, 8, 4) },
    { id: "T3", name: "T3", floorId: "ground", capacity: 4, layout: L(40, 8, 4) },
    { id: "T4", name: "T4", floorId: "ground", capacity: 4, layout: L(58, 8, 4, "round") },
    { id: "T5", name: "T5", floorId: "ground", capacity: 6, layout: L(6, 50, 6, "rect") },
    { id: "T6", name: "T6", floorId: "ground", capacity: 2, layout: L(30, 52, 2) },
    { id: "T7", name: "T7", floorId: "ground", capacity: 4, layout: L(46, 50, 4, "round"), reservation: { name: "Rohan Kapoor", guests: 4, time: at(20, 30), phone: "98450 12345" } },
    { id: "T8", name: "T8", floorId: "ground", capacity: 8, layout: L(66, 50, 8, "rect") },
    { id: "F1", name: "F1", floorId: "first", capacity: 4, layout: L(8, 10, 4) },
    { id: "F2", name: "F2", floorId: "first", capacity: 6, layout: L(28, 10, 6, "rect"), reservation: { name: "Mehta family", guests: 6, time: at(20, 0), phone: "99860 44120" } },
    { id: "F3", name: "F3", floorId: "first", capacity: 4, layout: L(54, 10, 4, "round") },
    { id: "F4", name: "F4", floorId: "first", capacity: 2, layout: L(74, 13, 2) },
    { id: "F5", name: "F5", floorId: "first", capacity: 4, layout: L(8, 52, 4) },
    { id: "F6", name: "F6", floorId: "first", capacity: 10, layout: L(30, 52, 10, "rect") },
    { id: "R1", name: "R1", floorId: "terrace", capacity: 2, layout: L(10, 12, 2) },
    { id: "R2", name: "R2", floorId: "terrace", capacity: 4, layout: L(30, 10, 4, "round") },
    { id: "R3", name: "R3", floorId: "terrace", capacity: 4, layout: L(52, 10, 4, "round") },
    { id: "R4", name: "R4", floorId: "terrace", capacity: 6, layout: L(20, 52, 6, "rect") },
  ];
}
