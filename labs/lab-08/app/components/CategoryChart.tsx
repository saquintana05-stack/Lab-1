"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Rectangle,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
} from "recharts";
import ChartLegend from "@/app/components/ChartLegend";
import { OTHER_COLOR } from "@/app/lib/category-colors";
import { categoryKey, type CategoryTotal } from "@/app/lib/summarize";

const money = (n: number) => `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type Props = {
  totals: CategoryTotal[];
  /** Color for each category, keyed by categoryKey() */
  colors: Map<string, string>;
  /** categoryKey() of the highlighted category, or null */
  selected: string | null;
  /** Called with a categoryKey() when a category's row is clicked */
  onSelect: (key: string) => void;
};

export default function CategoryChart({ totals, colors, selected, onSelect }: Props) {
  if (totals.length === 0) return null;
  const height = Math.max(160, totals.length * 44);
  const data = totals.map((t) => ({
    ...t,
    key: categoryKey(t.category),
    color: colors.get(categoryKey(t.category)) ?? OTHER_COLOR,
  }));

  return (
    <div className="chart" aria-label="Spending by category">
      <ChartLegend
        items={data.map((d) => ({ key: d.key, name: d.category, color: d.color }))}
        isSelected={selected === null ? undefined : (item) => item.key === selected}
      />
      <ResponsiveContainer width="100%" height={height}>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 24, bottom: 4, left: 8 }}
          // Clicking anywhere in a category's row (not just the bar) selects it
          onClick={(state) => {
            const row = data[Number(state.activeTooltipIndex)];
            if (row) onSelect(row.key);
          }}
          style={{ cursor: "pointer" }}
        >
          <CartesianGrid horizontal={false} stroke="var(--grid)" />
          <XAxis type="number" tickFormatter={(v: number) => `$${v}`} stroke="var(--muted)" fontSize={12} />
          {/* Names come from the legend above; the axis stays only to lay out one bar per category */}
          <YAxis type="category" dataKey="category" width={1} tick={false} tickLine={false} stroke="var(--muted)" />
          <Tooltip
            cursor={{ fill: "var(--grid)" }}
            formatter={(value) => [money(Number(value)), "Total"]}
            contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", color: "var(--fg)" }}
            itemStyle={{ color: "var(--fg)" }}
          />
          <Bar
            dataKey="total"
            radius={[0, 4, 4, 0]}
            maxBarSize={32}
            // Color goes in `style`: CSS var() works there but not in the SVG fill attribute
            shape={(props: BarShapeProps) => (
              <Rectangle
                {...props}
                style={{
                  fill: props.payload?.color ?? OTHER_COLOR,
                  // Fade the other categories while one is selected
                  opacity: selected !== null && props.payload?.key !== selected ? 0.35 : 1,
                }}
              />
            )}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
