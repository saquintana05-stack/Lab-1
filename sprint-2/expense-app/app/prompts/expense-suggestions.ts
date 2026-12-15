// Prompt for the expense-reduction feature (see specs/ai-feature.md).
// Bump PROMPT_VERSION whenever the wording below changes, so results can be
// traced back to the prompt that produced them.

import type { Correction, Expense } from "@/app/lib/schema";
import type { CategoryTotal } from "@/app/lib/summarize";

export const PROMPT_VERSION = "expense-suggestions/v1";

/** How many of the most expensive categories to ask for advice on. */
export const TOP_CATEGORY_COUNT = 3;

/** How many saved corrections to include (newest first). */
export const MAX_CORRECTIONS_IN_PROMPT = 20;

export const SYSTEM_PROMPT = `You help a person spend less money. You are given their spending totals per category, already calculated, and the largest individual expenses in their most expensive categories.

For each of the focus categories you are given, write a short reason the category is worth looking at and 2 to 4 practical, specific tips for spending less in it. Base the tips on the actual expenses listed, not on generic advice. Keep the tone encouraging and non-judgmental.

Rules:
- Use only the category names exactly as given in the input. Write one suggestion per focus category, and never give advice for a category that is not in the input.
- Do not recalculate or change the totals; they are correct.
- estimatedMonthlySavings is a rough, conservative estimate in dollars. Use null if the data is not enough to estimate.
- If the user has left corrections on earlier advice, follow them. They take priority over your own judgment.`;

export function buildUserPrompt(args: {
  totals: CategoryTotal[];
  focus: { category: string; total: number; largest: Expense[] }[];
  corrections: Correction[];
}): string {
  const { totals, focus, corrections } = args;

  const totalsText = totals
    .map((t) => `- ${t.category}: $${t.total.toFixed(2)} across ${t.count} expense(s)`)
    .join("\n");

  const focusText = focus
    .map((f) => {
      const items = f.largest
        .map(
          (e) =>
            `  - $${e.amount.toFixed(2)}${e.description ? ` — ${e.description}` : ""}${e.date ? ` (${e.date})` : ""}`,
        )
        .join("\n");
      return `Category: ${f.category} (total $${f.total.toFixed(2)})\nLargest expenses:\n${items}`;
    })
    .join("\n\n");

  const recent = [...corrections]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_CORRECTIONS_IN_PROMPT);

  const correctionsText =
    recent.length === 0
      ? "None yet."
      : recent
          .map(
            (c) =>
              `- On advice for "${c.category}": the user said: "${c.correction}"\n  (The advice they corrected: "${c.suggestion}")`,
          )
          .join("\n");

  return `<spending_totals>
${totalsText}
</spending_totals>

<focus_categories>
${focusText}
</focus_categories>

<past_corrections_from_this_user>
${correctionsText}
</past_corrections_from_this_user>

Write one suggestion for each focus category: ${focus.map((f) => `"${f.category}"`).join(", ")}.`;
}
