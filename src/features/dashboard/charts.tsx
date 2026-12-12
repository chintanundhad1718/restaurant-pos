"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { HourPoint, Share } from "./use-dashboard-data";

const axisTick = { fill: "var(--muted-foreground)", fontSize: 11 };
const compactINR = (v: number) => (v >= 1000 ? `₹${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : `₹${v}`);

function TooltipBox({ title, rows }: { title: string; rows: { color: string; label: string; value: string; dashed?: boolean }[] }) {
  return (
    <div className="min-w-40 rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1.5 font-semibold text-foreground">{title}</p>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2 py-0.5">
          <span
            className={cn("h-0.5 w-3 rounded-full", r.dashed && "border-t-2 border-dashed bg-transparent")}
            style={r.dashed ? { borderColor: r.color } : { background: r.color }}
          />
          <span className="text-muted-foreground">{r.label}</span>
          <span className="tabular ml-auto font-semibold text-foreground">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

/** Today's sales by hour against the same hours yesterday. One y-axis, both in ₹. */
export function SalesTrendChart({ data }: { data: HourPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="todayFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--viz-1)" stopOpacity={0.22} />
            <stop offset="100%" stopColor="var(--viz-1)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
        <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={16} />
        <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={compactINR} width={48} />
        <Tooltip
          cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
          content={({ active, payload, label }: TooltipContentProps<ValueType, NameType>) =>
            active && payload?.length ? (
              <TooltipBox
                title={`${label}${payload[0]?.payload?.partial ? " (so far)" : ""}`}
                rows={[
                  { color: "var(--viz-1)", label: "Today", value: formatINR(Number(payload.find((p) => p.dataKey === "today")?.value ?? 0)) },
                  { color: "var(--viz-muted)", label: "Yesterday", value: formatINR(Number(payload.find((p) => p.dataKey === "yesterday")?.value ?? 0)), dashed: true },
                ]}
              />
            ) : null
          }
        />
        <Area type="monotone" dataKey="yesterday" stroke="var(--viz-muted)" strokeWidth={2} strokeDasharray="5 4" fill="none" dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }} isAnimationActive={false} />
        <Area type="monotone" dataKey="today" stroke="var(--viz-1)" strokeWidth={2} fill="url(#todayFill)" dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)" }} animationDuration={600} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Orders started per hour today. Single series, so no legend. */
export function OrderVolumeChart({ data }: { data: HourPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 16, right: 8, left: 0, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
        <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={12} />
        <YAxis tick={axisTick} tickLine={false} axisLine={false} allowDecimals={false} width={32} />
        <Tooltip
          cursor={{ fill: "var(--muted)", opacity: 0.6 }}
          content={({ active, payload, label }: TooltipContentProps<ValueType, NameType>) =>
            active && payload?.length ? (
              <TooltipBox title={String(label)} rows={[{ color: "var(--viz-2)", label: "Orders", value: String(payload[0].value) }]} />
            ) : null
          }
        />
        <Bar
          dataKey="orders"
          fill="var(--viz-2)"
          radius={[4, 4, 0, 0]}
          maxBarSize={28}
          animationDuration={600}
          label={{ position: "top", fill: "var(--muted-foreground)", fontSize: 10, formatter: (v: unknown) => (Number(v) > 0 ? String(v) : "") }}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

const shareColors = ["var(--viz-1)", "var(--viz-2)", "var(--viz-3)"];

/**
 * Part-to-whole as one segmented bar (2px gaps) with a labelled legend below,
 * so identity never depends on color alone.
 */
export function ShareBar({ data, valueLabel }: { data: Share[]; valueLabel: (s: Share) => string }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div>
      <div className="flex h-3 gap-[2px] overflow-hidden rounded-full bg-muted" role="img" aria-label={data.map((d) => `${d.label} ${total ? Math.round((d.value / total) * 100) : 0}%`).join(", ")}>
        {data.map((d, i) =>
          d.value > 0 ? (
            <div
              key={d.key}
              title={`${d.label}: ${valueLabel(d)}`}
              className="h-full transition-[width] duration-500 first:rounded-l-full last:rounded-r-full"
              style={{ width: `${(d.value / total) * 100}%`, background: shareColors[i] }}
            />
          ) : null,
        )}
      </div>
      <ul className="mt-4 space-y-2.5">
        {data.map((d, i) => (
          <li key={d.key} className="flex items-center gap-2.5 text-sm">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: shareColors[i] }} />
            <span className="font-medium">{d.label}</span>
            <span className="text-xs text-muted-foreground">{d.count}</span>
            <span className="tabular ml-auto font-semibold">{valueLabel(d)}</span>
            <span className="tabular w-10 text-right text-xs text-muted-foreground">
              {total ? Math.round((d.value / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Single-series bar chart (sales per day or hour). No legend for one series. */
export function SimpleBarChart({
  data,
  valueLabel,
  seriesLabel,
  sampleKey,
}: {
  data: { label: string; value: number; sample?: boolean }[];
  valueLabel: (v: number) => string;
  seriesLabel: string;
  /** When set, bars from sample data are drawn lighter and marked in the tooltip. */
  sampleKey?: boolean;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="18%">
        <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
        <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={14} />
        <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={compactINR} width={48} />
        <Tooltip
          cursor={{ fill: "var(--muted)", opacity: 0.6 }}
          content={({ active, payload, label }: TooltipContentProps<ValueType, NameType>) =>
            active && payload?.length ? (
              <TooltipBox
                title={`${label}${sampleKey && payload[0]?.payload?.sample ? " (sample)" : ""}`}
                rows={[{ color: "var(--viz-1)", label: seriesLabel, value: valueLabel(Number(payload[0].value)) }]}
              />
            ) : null
          }
        />
        <Bar
          dataKey="value"
          radius={[4, 4, 0, 0]}
          maxBarSize={32}
          animationDuration={500}
          shape={(props: unknown) => {
            const p = props as { x: number; y: number; width: number; height: number; payload: { sample?: boolean } };
            const r = Math.min(4, p.width / 2, p.height);
            const { x, y, width: w, height: h } = p;
            return (
              <path
                d={`M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`}
                fill="var(--viz-1)"
                fillOpacity={sampleKey && p.payload.sample ? 0.4 : 1}
              />
            );
          }}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
