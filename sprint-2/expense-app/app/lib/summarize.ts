import type { Expense } from "./schema";

export type CategoryTotal = {
  category: string;
  total: number;
  count: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Normalizes a category name so "Food", "food " and "FOOD" are grouped together. */
export const categoryKey = (category: string) => category.trim().toLowerCase();

/** Totals spending per category, most expensive first. Computed in code, never by the model. */
export function summarizeByCategory(expenses: Expense[]): CategoryTotal[] {
  const groups = new Map<string, CategoryTotal>();
  for (const e of expenses) {
    const key = categoryKey(e.category);
    const existing = groups.get(key);
    if (existing) {
      existing.total += e.amount;
      existing.count += 1;
    } else {
      groups.set(key, { category: e.category.trim(), total: e.amount, count: 1 });
    }
  }
  return [...groups.values()]
    .map((g) => ({ ...g, total: round2(g.total) }))
    .sort((a, b) => b.total - a.total);
}

/** The largest individual expenses in a category, for context in the prompt. */
export function largestInCategory(expenses: Expense[], category: string, limit = 5): Expense[] {
  const key = categoryKey(category);
  return expenses
    .filter((e) => categoryKey(e.category) === key)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, limit);
}
