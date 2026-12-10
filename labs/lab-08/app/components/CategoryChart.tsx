"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { CategoryTotal } from "@/app/lib/summarize";

const money = (n: number) => `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function CategoryChart({ totals }: { totals: CategoryTotal[] }) {
  if (totals.length === 0) return null;
  const height = Math.max(160, totals.length * 44);

  return (
    <div className="chart" aria-label="Spending by category">
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={totals} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }}>
          <CartesianGrid horizontal={false} stroke="var(--grid)" />
          <XAxis type="number" tickFormatter={(v: number) => `$${v}`} stroke="var(--muted)" fontSize={12} />
          <YAxis type="category" dataKey="category" width={110} stroke="var(--muted)" fontSize={12} />
          <Tooltip
            formatter={(value) => [money(Number(value)), "Total"]}
            contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", color: "var(--fg)" }}
          />
          <Bar dataKey="total" fill="var(--accent)" radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
