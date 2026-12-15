import { Suspense } from "react";

import ExpenseApp from "@/app/components/ExpenseApp";

export default function Home() {
  return (
    <main className="container">
      <header className="page-head">
        <h1>Expense Insights</h1>
        <p className="muted">Track your spending, see where it goes, and get suggestions for spending less.</p>
      </header>

      <Suspense fallback={<p className="muted">Loading your expenses…</p>}>
        <ExpenseApp />
      </Suspense>
    </main>
  );
}
