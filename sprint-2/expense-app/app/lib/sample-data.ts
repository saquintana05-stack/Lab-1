import type { Expense } from "./schema";

const raw: [number, string, string, string][] = [
  [1450, "Rent", "Monthly rent", "2026-11-01"],
  [62.4, "Groceries", "Weekly groceries", "2026-11-03"],
  [48.15, "Groceries", "Weekly groceries", "2026-11-10"],
  [71.9, "Groceries", "Weekly groceries + snacks", "2026-11-17"],
  [38.5, "Dining out", "Dinner with friends", "2026-11-04"],
  [14.25, "Dining out", "Lunch near campus", "2026-11-06"],
  [27.8, "Dining out", "Food delivery", "2026-11-08"],
  [31.6, "Dining out", "Food delivery", "2026-11-12"],
  [56.0, "Dining out", "Birthday dinner", "2026-11-15"],
  [6.75, "Coffee", "Latte", "2026-11-05"],
  [6.75, "Coffee", "Latte", "2026-11-07"],
  [7.25, "Coffee", "Latte + pastry", "2026-11-11"],
  [6.75, "Coffee", "Latte", "2026-11-14"],
  [15.99, "Subscriptions", "Streaming service", "2026-11-02"],
  [11.99, "Subscriptions", "Music streaming", "2026-11-02"],
  [9.99, "Subscriptions", "Cloud storage", "2026-11-09"],
  [14.99, "Subscriptions", "Second streaming service", "2026-11-20"],
  [45.0, "Transportation", "Gas", "2026-11-06"],
  [22.5, "Transportation", "Rideshare home", "2026-11-15"],
  [18.75, "Transportation", "Rideshare to airport", "2026-11-21"],
  [89.99, "Shopping", "New sneakers", "2026-11-13"],
  [34.5, "Shopping", "Online order — phone case and cables", "2026-11-18"],
];

export function makeSampleExpenses(): Expense[] {
  return raw.map(([amount, category, description, date]) => ({
    id: crypto.randomUUID(),
    amount,
    category,
    description,
    date,
  }));
}
