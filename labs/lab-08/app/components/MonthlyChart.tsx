"use client";

import { Bar, BarChart, CartesianGrid, Rectangle, ResponsiveContainer, Tooltip, XAxis, YAxis, type BarShapeProps } from "recharts";
import ChartLegend from "@/app/components/ChartLegend";
import { OTHER_COLOR } from "@/app/lib/category-colors";
import { monthKey, monthLabel, nextMonth } from "@/app/lib/months";
import type { Expense } from "@/app/lib/schema";
import { categoryKey, summarizeByCategory } from "@/app/lib/summarize";

/** At most this many months are shown (the most recent ones). */
const MAX_MONTHS = 12;

const money = (n: number) => `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const round2 = (n: number) => Math.round(n * 100) / 100;

type Series = { key: string; name: string; color: string; categoryKeys: Set<string> };

export type MonthRow = {
  month: string; // "2026-11"
  short: string; // "Nov 2026"
  total: number;
  /** Key of the topmost non-empty segment (gets the rounded end and the total label) */
  topKey: string | null;
  [seriesKey: string]: number | string | null;
};

/**
 * One row per month (no gaps, oldest first) with an amount per series.
 * Series follow the category colors; categories past the 8 colors are folded into one "Other" series.
 */
export function buildMonthly(expenses: Expense[], colors: Map<string, string>) {
  const dated = expenses.filter((e) => monthKey(e.date));
  const byTotal = summarizeByCategory(dated); // biggest overall at the bottom of each stack

  const series: Series[] = [];
  let other: Series | null = null;
  for (const t of byTotal) {
    const key = categoryKey(t.category);
    const color = colors.get(key) ?? OTHER_COLOR;
    if (color === OTHER_COLOR) {
      other ??= { key: "s_other", name: "Other", color: OTHER_COLOR, categoryKeys: new Set() };
      other.categoryKeys.add(key);
    } else {
      series.push({ key: `s${series.length}`, name: t.category, color, categoryKeys: new Set([key]) });
    }
  }
  if (other) series.push(other);
  const seriesOf = new Map<string, string>();
  for (const s of series) for (const k of s.categoryKeys) seriesOf.set(k, s.key);

  const keys = dated.map((e) => monthKey(e.date)).sort();
  if (keys.length === 0) return { series, rows: [] as MonthRow[] };

  // Every month from the first to the last, so empty months show as gaps instead of disappearing
  const allMonths: string[] = [];
  for (let m = keys[0]; m <= keys[keys.length - 1]; m = nextMonth(m)) allMonths.push(m);
  const months = allMonths.slice(-MAX_MONTHS);

  const rows: MonthRow[] = months.map((month) => {
    const row: MonthRow = { month, short: monthLabel(month, true), total: 0, topKey: null };
    for (const s of series) row[s.key] = 0;
    return row;
  });
  const rowOf = new Map(rows.map((r) => [r.month, r]));
  for (const e of dated) {
    const row = rowOf.get(monthKey(e.date));
    if (!row) continue; // older than the months shown
    const sk = seriesOf.get(categoryKey(e.category))!;
    row[sk] = (row[sk] as number) + e.amount;
    row.total += e.amount;
  }
  rows.forEach((row) => {
    for (const s of series) row[s.key] = round2(row[s.key] as number);
    row.total = round2(row.total);
    row.topKey = [...series].reverse().find((s) => (row[s.key] as number) > 0)?.key ?? null;
  });
  return { series, rows };
}

/** "−$512.11 (−24%) vs Nov 2026", or "No spending in Oct 2026" when there's nothing to compare against */
export function changeText(row: MonthRow, prev: MonthRow) {
  if (prev.total === 0) return `No spending in ${prev.short}`;
  const change = row.total - prev.total;
  const sign = change > 0 ? "+" : change < 0 ? "−" : "±";
  const pct = Math.abs(Math.round((change / prev.total) * 100));
  return `${sign}${money(Math.abs(change))} (${sign}${pct}%) vs ${prev.short}`;
}

type Props = {
  series: Series[];
  rows: MonthRow[];
  /** Month picked in the filter ("2026-11"), or null for all months */
  selected: string | null;
  /** categoryKey() of the highlighted category, or null */
  selectedCategory: string | null;
  /** Called when a column is clicked; undefined while selection is locked */
  onSelect?: (month: string) => void;
};

export default function MonthlyChart({ series, rows, selected, selectedCategory, onSelect }: Props) {
  return (
    <div className="chart" aria-label="Spending by month">
      <ChartLegend
        items={series.map((s) => ({ key: s.key, name: s.name, color: s.color }))}
        isSelected={
          selectedCategory === null
            ? undefined
            : (item) => series.find((s) => s.key === item.key)?.categoryKeys.has(selectedCategory) ?? false
        }
      />
      <ResponsiveContainer width="100%" height={260}>
        <BarChart
          data={rows}
          margin={{ top: 22, right: 8, bottom: 4, left: 8 }}
          // Clicking anywhere in a month's column area (not just the bar) selects it
          onClick={(state) => {
            const row = rows[Number(state.activeTooltipIndex)];
            if (row && onSelect) onSelect(row.month);
          }}
          style={{ cursor: onSelect ? "pointer" : undefined }}
        >
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="short" stroke="var(--muted)" fontSize={12} tickLine={false} />
          <YAxis tickFormatter={(v: number) => `$${v}`} stroke="var(--muted)" fontSize={12} width={56} />
          <Tooltip
            cursor={{ fill: "var(--grid)" }}
            content={({ active, payload }) => {
              const row = active ? (payload?.[0]?.payload as MonthRow | undefined) : undefined;
              if (!row) return null;
              const prev = rows[rows.indexOf(row) - 1];
              return (
                <div className="chart-tooltip">
                  <strong>{monthLabel(row.month)}</strong>
                  <div>Total {money(row.total)}</div>
                  {prev && <div className="muted">{changeText(row, prev)}</div>}
                  <ul>
                    {[...series].reverse().map((s) =>
                      (row[s.key] as number) > 0 ? (
                        <li key={s.key}>
                          <span className="swatch" aria-hidden="true" style={{ background: s.color }} />
                          <span>{s.name}</span>
                          <span>{money(row[s.key] as number)}</span>
                        </li>
                      ) : null,
                    )}
                  </ul>
                </div>
              );
            }}
          />
          {series.map((s) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              stackId="month"
              maxBarSize={56}
              isAnimationActive={false}
              shape={(props: BarShapeProps) => {
                const row = props.payload as MonthRow;
                const isTop = row.topKey === s.key;
                const dimmed = selected !== null && row.month !== selected;
                const otherCategory = selectedCategory !== null && !s.categoryKeys.has(selectedCategory);
                return (
                  <g opacity={dimmed ? 0.35 : 1}>
                    <Rectangle
                      {...props}
                      radius={isTop ? [4, 4, 0, 0] : 0}
                      // Color via style (CSS var); a 2px card-colored edge separates stacked segments
                      style={{
                        fill: s.color,
                        stroke: "var(--card)",
                        strokeWidth: 2,
                        // Fade the other categories while one is selected
                        fillOpacity: otherCategory ? 0.3 : 1,
                      }}
                    />
                    {isTop && (
                      <text
                        x={props.x + props.width / 2}
                        y={props.y - 6}
                        textAnchor="middle"
                        fontSize={12}
                        style={{ fill: "var(--fg)" }}
                      >
                        {money(row.total)}
                      </text>
                    )}
                  </g>
                );
              }}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
