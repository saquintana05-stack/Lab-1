"use client";

import { useEffect, useMemo, useState } from "react";
import { z } from "zod";

import CategoryChart from "@/app/components/CategoryChart";
import ExpenseForm from "@/app/components/ExpenseForm";
import SuggestionPanel from "@/app/components/SuggestionPanel";
import { makeSampleExpenses } from "@/app/lib/sample-data";
import {
  CorrectionSchema,
  ExpenseSchema,
  type Correction,
  type ErrorResponse,
  type Expense,
  type Suggestion,
  type SuggestionResponse,
} from "@/app/lib/schema";
import { summarizeByCategory } from "@/app/lib/summarize";

const EXPENSES_KEY = "expense-insights:expenses";
const CORRECTIONS_KEY = "expense-insights:corrections";

/** Reads a list from localStorage, dropping anything that doesn't match the schema. */
function loadList<T>(key: string, schema: z.ZodType<T>): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = z.array(z.unknown()).safeParse(JSON.parse(raw));
    if (!parsed.success) return [];
    return parsed.data.flatMap((item) => {
      const r = schema.safeParse(item);
      return r.success ? [r.data] : [];
    });
  } catch {
    return [];
  }
}

const money = (n: number) => `$${n.toFixed(2)}`;

export default function Home() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [corrections, setCorrections] = useState<Correction[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SuggestionResponse | null>(null);

  // Load saved data after the first render (localStorage only exists in the browser)
  useEffect(() => {
    setExpenses(loadList(EXPENSES_KEY, ExpenseSchema));
    setCorrections(loadList(CORRECTIONS_KEY, CorrectionSchema));
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(EXPENSES_KEY, JSON.stringify(expenses));
  }, [expenses, loaded]);

  useEffect(() => {
    if (loaded) localStorage.setItem(CORRECTIONS_KEY, JSON.stringify(corrections));
  }, [corrections, loaded]);

  const totals = useMemo(() => summarizeByCategory(expenses), [expenses]);
  const grandTotal = totals.reduce((sum, t) => sum + t.total, 0);
  const categories = totals.map((t) => t.category);
  const sortedExpenses = useMemo(
    () => [...expenses].sort((a, b) => b.date.localeCompare(a.date)),
    [expenses],
  );

  async function getSuggestions() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expenses, corrections }),
      });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const message = (data as ErrorResponse | null)?.error?.message;
        setError(message ?? `Something went wrong (HTTP ${res.status}). Try again.`);
        return;
      }
      setResult(data as SuggestionResponse);
    } catch {
      setError("Couldn't reach the server. Check that the dev server is running, then try again.");
    } finally {
      setLoading(false);
    }
  }

  function addCorrection(suggestion: Suggestion, text: string) {
    const summary = `${suggestion.reason} Tips: ${suggestion.tips.join("; ")}`.slice(0, 2000);
    setCorrections((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        category: suggestion.category,
        suggestion: summary,
        correction: text,
        createdAt: new Date().toISOString(),
      },
    ]);
  }

  return (
    <main className="container">
      <header className="page-head">
        <h1>Expense Insights</h1>
        <p className="muted">Track your spending, see where it goes, and get suggestions for spending less.</p>
      </header>

      <section className="card">
        <h2>Add an expense</h2>
        <ExpenseForm categories={categories} onAdd={(e) => setExpenses((prev) => [...prev, e])} />
        <div className="row">
          <button type="button" className="secondary" onClick={() => setExpenses((prev) => [...prev, ...makeSampleExpenses()])}>
            Load sample data
          </button>
          {expenses.length > 0 && (
            <button
              type="button"
              className="secondary danger"
              onClick={() => {
                if (confirm("Delete all expenses?")) {
                  setExpenses([]);
                  setResult(null);
                }
              }}
            >
              Clear all expenses
            </button>
          )}
        </div>
      </section>

      <section className="card">
        <div className="section-head">
          <h2>Spending by category</h2>
          {totals.length > 0 && <span className="pill">Total {money(grandTotal)}</span>}
        </div>
        {totals.length === 0 ? <p className="muted">No expenses yet.</p> : <CategoryChart totals={totals} />}
      </section>

      <SuggestionPanel
        canRequest={expenses.length > 0}
        loading={loading}
        error={error}
        result={result}
        onRequest={getSuggestions}
        onCorrect={addCorrection}
      />

      {corrections.length > 0 && (
        <section className="card">
          <div className="section-head">
            <h2>Your saved corrections ({corrections.length})</h2>
            <button type="button" className="secondary danger" onClick={() => setCorrections([])}>
              Clear corrections
            </button>
          </div>
          <p className="muted small">These are sent with every request so the AI follows them.</p>
          <ul className="list">
            {corrections.map((c) => (
              <li key={c.id}>
                <span>
                  <strong>{c.category}:</strong> {c.correction}
                </span>
                <button
                  type="button"
                  className="link"
                  onClick={() => setCorrections((prev) => prev.filter((x) => x.id !== c.id))}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {expenses.length > 0 && (
        <section className="card">
          <h2>All expenses ({expenses.length})</h2>
          <ul className="list">
            {sortedExpenses.map((e) => (
              <li key={e.id}>
                <span>
                  <strong>{money(e.amount)}</strong> · {e.category}
                  {e.description && <> · {e.description}</>}
                  {e.date && <span className="muted"> · {e.date}</span>}
                </span>
                <button
                  type="button"
                  className="link"
                  onClick={() => setExpenses((prev) => prev.filter((x) => x.id !== e.id))}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
