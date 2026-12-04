// App state + actions. Framework-free so it can be tested directly;
// React reads it through useExpenseTracker (useSyncExternalStore).
// Saving goes through an async ExpenseStore (Supabase in the app).
import { checkBudget, parseBudget } from "./budget";
import { compareNewestFirst, createExpense, type CreateDeps, type ExpenseInput, type FieldErrors } from "./expenses";
import type { ExpenseStore } from "./storage";
import type { Expense } from "./types";

export interface TrackerState {
  status: "ready";
  expenses: readonly Expense[];
  budgetCents: number | null;
  /** Last failed save/delete, shown as a banner until dismissed. */
  actionError: string | null;
}

export type TrackerSnapshot = { status: "loading" } | { status: "error"; message: string } | TrackerState;

export type AddExpenseResult =
  | { ok: true; expense: Expense; remainingAfterCents: number | null }
  | { ok: false; fieldErrors: FieldErrors; budgetError?: undefined; saveError?: undefined }
  | { ok: false; fieldErrors?: undefined; budgetError: string; saveError?: undefined }
  | { ok: false; fieldErrors?: undefined; budgetError?: undefined; saveError: string };

export type SetBudgetResult = { ok: true; cents: number } | { ok: false; error: string };

export interface Tracker {
  subscribe(listener: () => void): () => void;
  getSnapshot(): TrackerSnapshot;
  /** Loads saved data once; later calls return the same promise. */
  load(): Promise<void>;
  addExpense(input: ExpenseInput): Promise<AddExpenseResult>;
  deleteExpense(id: string): Promise<void>;
  setBudget(input: string): Promise<SetBudgetResult>;
  dismissError(): void;
}

const LOADING: TrackerSnapshot = { status: "loading" };

function describe(err: unknown): string {
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string") return err.message;
  return String(err);
}

export function createTracker(store: ExpenseStore, deps: CreateDeps = {}): Tracker {
  let snapshot: TrackerSnapshot = LOADING;
  let loading: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  const update = (next: TrackerSnapshot) => {
    snapshot = next;
    listeners.forEach((l) => l());
  };

  const ready = (): TrackerState => {
    if (snapshot.status !== "ready") throw new Error("Expenses haven't loaded yet.");
    return snapshot;
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    getSnapshot: () => snapshot,

    load() {
      loading ??= (async () => {
        try {
          const [expenses, budget] = await Promise.all([store.loadExpenses(), store.loadBudget()]);
          update({
            status: "ready",
            expenses: expenses.sort(compareNewestFirst),
            budgetCents: budget.monthlyBudgetCents,
            actionError: null,
          });
        } catch (err) {
          update({ status: "error", message: `Couldn't load your expenses: ${describe(err)}` });
        }
      })();
      return loading;
    },

    // S1-AC1, S2-AC1, S2-AC2: check the input, then the budget, then save.
    async addExpense(input) {
      const created = createExpense(input, deps);
      if (!created.ok) return { ok: false, fieldErrors: created.errors };

      const before = ready();
      const budget = checkBudget(created.expense, before.budgetCents, before.expenses);
      if (!budget.ok) return { ok: false, budgetError: budget.message };

      let saved: Expense;
      try {
        const { id, date, amountCents, category, note } = created.expense;
        saved = await store.insertExpense({ id, date, amountCents, category, note });
      } catch (err) {
        return { ok: false, saveError: `Couldn't save the expense: ${describe(err)}` };
      }

      const s = ready(); // re-read: state may have changed while saving
      const expenses = [saved, ...s.expenses].sort(compareNewestFirst);
      update({ ...s, expenses });
      return { ok: true, expense: saved, remainingAfterCents: budget.remainingAfterCents };
    },

    async deleteExpense(id) {
      if (!ready().expenses.some((e) => e.id === id)) return;
      try {
        await store.deleteExpense(id);
      } catch (err) {
        update({ ...ready(), actionError: `Couldn't delete the expense: ${describe(err)}` });
        return;
      }
      const s = ready();
      update({ ...s, expenses: s.expenses.filter((e) => e.id !== id) });
    },

    async setBudget(input) {
      const parsed = parseBudget(input);
      if (!parsed.ok) return parsed;
      try {
        await store.saveBudget({ monthlyBudgetCents: parsed.cents });
      } catch (err) {
        return { ok: false, error: `Couldn't save the budget: ${describe(err)}` };
      }
      update({ ...ready(), budgetCents: parsed.cents });
      return parsed;
    },

    dismissError() {
      if (snapshot.status === "ready" && snapshot.actionError) update({ ...snapshot, actionError: null });
    },
  };
}
