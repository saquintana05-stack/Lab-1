// ExpenseStore backed by Supabase tables (architecture/migration-002-app-data.sql):
//   public.expenses               one row per expense
//   public.users.monthly_budget_cents   the user's monthly budget
// RLS limits every query to the signed-in user's rows; the explicit
// user_id filters just make that intent visible.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ExpenseStore } from "./storage";
import { isCategory, type Expense } from "./types";

export interface ExpenseRow {
  expense_id: string;
  user_id: string;
  spent_on: string;
  amount_cents: number;
  category: string;
  note: string;
  created_at: string;
}

const EXPENSE_COLUMNS = "expense_id, user_id, spent_on, amount_cents, category, note, created_at";

export function rowToExpense(row: ExpenseRow): Expense {
  if (!isCategory(row.category)) throw new Error(`Unknown category "${row.category}" in saved expense.`);
  return {
    id: row.expense_id,
    date: row.spent_on,
    amountCents: row.amount_cents,
    category: row.category,
    note: row.note,
    createdAt: row.created_at,
  };
}

export function createSupabaseStore(supabase: SupabaseClient, userId: string): ExpenseStore {
  return {
    async loadExpenses() {
      const { data, error } = await supabase
        .from("expenses")
        .select(EXPENSE_COLUMNS)
        .eq("user_id", userId)
        .order("spent_on", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data as ExpenseRow[]).map(rowToExpense);
    },

    async insertExpense(e) {
      const { data, error } = await supabase
        .from("expenses")
        .insert({
          expense_id: e.id,
          user_id: userId,
          spent_on: e.date,
          amount_cents: e.amountCents,
          category: e.category,
          note: e.note,
        })
        .select(EXPENSE_COLUMNS)
        .single();
      if (error) throw error;
      return rowToExpense(data as ExpenseRow);
    },

    async deleteExpense(id) {
      const { error } = await supabase.from("expenses").delete().eq("expense_id", id).eq("user_id", userId);
      if (error) throw error;
    },

    async loadBudget() {
      const { data, error } = await supabase
        .from("users")
        .select("monthly_budget_cents")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      const cents = data?.monthly_budget_cents;
      // bigint columns may come back as strings
      const n = cents === null || cents === undefined ? null : Number(cents);
      return { monthlyBudgetCents: n !== null && Number.isSafeInteger(n) && n >= 0 ? n : null };
    },

    async saveBudget(settings) {
      const { data, error } = await supabase
        .from("users")
        .update({ monthly_budget_cents: settings.monthlyBudgetCents })
        .eq("user_id", userId)
        .select("user_id");
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error("Your profile row is missing. Run architecture/migration-002-app-data.sql in Supabase.");
      }
    },
  };
}
