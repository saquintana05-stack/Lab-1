import type { Expense } from "./schema";
import { categoryKey } from "./summarize";

/** Number of distinct category colors (CSS vars --series-1 … --series-8 in globals.css). */
export const SERIES_COUNT = 8;

/** Shared gray used for any category past the 8th, so no color is ever made up. */
export const OTHER_COLOR = "var(--series-other)";

/**
 * Gives each category a fixed color, in the order the category first appears in the expenses.
 * Colors follow the category, not its rank, so a bar keeps its color when the totals reorder.
 * Returns a map from categoryKey() to a CSS color.
 */
export function categoryColors(expenses: Expense[]): Map<string, string> {
  const colors = new Map<string, string>();
  for (const e of expenses) {
    const key = categoryKey(e.category);
    if (colors.has(key)) continue;
    colors.set(key, colors.size < SERIES_COUNT ? `var(--series-${colors.size + 1})` : OTHER_COLOR);
  }
  return colors;
}
