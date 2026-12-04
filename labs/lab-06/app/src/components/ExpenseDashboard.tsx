"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useExpenseTracker } from "@/hooks/useExpenseTracker";
import { spentInMonth } from "@/lib/budget";
import { categoryBreakdown, groupByMonth } from "@/lib/expenses";
import { daysLeftInMonth, monthKey, todayISO } from "@/lib/format";
import type { Tracker, TrackerState } from "@/lib/tracker";
import { AddExpenseForm } from "./AddExpenseForm";
import { BudgetSummary } from "./BudgetSummary";
import { CategoryBreakdown } from "./CategoryBreakdown";
import { MonthCards } from "./MonthCards";
import { RecentExpenses } from "./RecentExpenses";

interface Props {
  tracker: Tracker;
  /** Shown beside the title (signed-in email + sign out). */
  account?: ReactNode;
  /** Shown under the budget section (the PinkWallet card). */
  wallet?: ReactNode;
  /** For tests: a fixed "now". */
  now?: Date;
}

/** Main screen, laid out after design/mockups/mockup-a-budget-dashboard.html. */
export function ExpenseDashboard({ tracker, account, wallet, now }: Props) {
  const snapshot = useExpenseTracker(tracker);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pt-6 pb-12">
      <div className="mb-5 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Student Expense Tracker</h1>
        {account}
      </div>
      {snapshot.status === "ready" && (
        <LoadedDashboard data={snapshot} actions={tracker} fixedNow={now} wallet={wallet} />
      )}
      {snapshot.status === "loading" && (
        <p className="text-muted" aria-busy="true">
          Loading your expenses…
        </p>
      )}
      {snapshot.status === "error" && (
        <p role="alert" className="rounded-lg bg-err-bg px-3 py-2 text-sm text-err">
          {snapshot.message}
        </p>
      )}
    </main>
  );
}

/**
 * Only rendered in the browser, once saved data is loaded. Reading the clock here
 * (not during server prerendering) keeps "today" in the student's own time zone.
 */
function LoadedDashboard({
  data,
  actions,
  fixedNow,
  wallet,
}: {
  data: TrackerState;
  actions: Tracker;
  fixedNow?: Date;
  wallet?: ReactNode;
}) {
  const [now] = useState(() => fixedNow ?? new Date());
  const today = todayISO(now);
  const month = monthKey(today);
  const { expenses, budgetCents, actionError } = data;

  const months = useMemo(() => groupByMonth(expenses), [expenses]);
  const breakdown = useMemo(() => categoryBreakdown(expenses, month), [expenses, month]);

  return (
    <div className="space-y-5">
      {actionError && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-lg bg-err-bg px-3 py-2 text-sm text-err">
          <span>{actionError}</span>
          <button type="button" onClick={actions.dismissError} className="underline-offset-2 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      <section className="grid gap-6 rounded-2xl border border-line bg-surface p-5 md:grid-cols-[1.3fr_1fr] md:p-6">
        <BudgetSummary
          month={month}
          budgetCents={budgetCents}
          spentCents={spentInMonth(expenses, month)}
          daysLeft={daysLeftInMonth(now)}
          onSetBudget={actions.setBudget}
        />
        <div className="border-t border-line pt-5 md:border-t-0 md:border-l md:pt-0 md:pl-6">
          <AddExpenseForm today={today} onAdd={actions.addExpense} />
        </div>
      </section>

      {wallet}

      <div className="grid gap-5 md:grid-cols-[1fr_1.4fr]">
        <CategoryBreakdown rows={breakdown} />
        <RecentExpenses expenses={expenses} onDelete={actions.deleteExpense} />
      </div>

      <MonthCards months={months} budgetCents={budgetCents} />
    </div>
  );
}
