// Where expenses and the budget are saved. Everything else talks to this
// interface only. The app uses the Supabase store (supabaseStore.ts); tests
// use the in-memory store below.
import type { BudgetSettings, Expense } from "./types";

/** Data to save for a new expense. The store fills in createdAt. */
export type NewExpense = Omit<Expense, "createdAt">;

export interface ExpenseStore {
  loadExpenses(): Promise<Expense[]>;
  /** Saves the expense and returns it as stored (with createdAt). */
  insertExpense(expense: NewExpense): Promise<Expense>;
  deleteExpense(id: string): Promise<void>;
  loadBudget(): Promise<BudgetSettings>;
  saveBudget(settings: BudgetSettings): Promise<void>;
}

/** In-memory store for tests. */
export function createMemoryStore(initial?: {
  expenses?: Expense[];
  budget?: BudgetSettings;
  now?: () => Date;
}): ExpenseStore {
  let expenses = [...(initial?.expenses ?? [])];
  let budget: BudgetSettings = initial?.budget ?? { monthlyBudgetCents: null };
  const now = initial?.now ?? (() => new Date());
  return {
    loadExpenses: async () => [...expenses],
    async insertExpense(e) {
      const saved: Expense = { ...e, createdAt: now().toISOString() };
      expenses = [...expenses, saved];
      return saved;
    },
    async deleteExpense(id) {
      expenses = expenses.filter((e) => e.id !== id);
    },
    loadBudget: async () => ({ ...budget }),
    async saveBudget(next) {
      budget = { ...next };
    },
  };
}
