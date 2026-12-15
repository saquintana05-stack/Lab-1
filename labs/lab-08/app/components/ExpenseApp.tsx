"use client";

import { use, useEffect, useMemo, useState } from "react";
import { browser } from "react-dom";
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
import MonthlyChart, { buildMonthly, changeText } from "@/app/components/MonthlyChart";
import { categoryColors, OTHER_COLOR } from "@/app/lib/category-colors";
import { ALL_MONTHS, monthKey, monthLabel } from "@/app/lib/months";
import { categoryKey, summarizeByCategory } from "@/app/lib/summarize";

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


export default function ExpenseApp() {
  // Render only in the browser: saved data lives in localStorage, which the server can't read
  use(browser("Expenses and corrections are stored in localStorage."));

  const [expenses, setExpenses] = useState<Expense[]>(() => loadList(EXPENSES_KEY, ExpenseSchema));
  const [corrections, setCorrections] = useState<Correction[]>(() =>
    loadList(CORRECTIONS_KEY, CorrectionSchema),
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SuggestionResponse | null>(null);

  useEffect(() => {
    localStorage.setItem(EXPENSES_KEY, JSON.stringify(expenses));
  }, [expenses]);

  useEffect(() => {
    localStorage.setItem(CORRECTIONS_KEY, JSON.stringify(corrections));
  }, [corrections]);

  // Colors and form suggestions come from every expense, so they don't change with the month filter
  const colors = useMemo(() => categoryColors(expenses), [expenses]);
  const allCategories = useMemo(() => summarizeByCategory(expenses), [expenses]);
  const categories = allCategories.map((t) => t.category);

  // Category filter (a categoryKey), set by clicking the category chart or the dropdown.
  // Filters the expense list and highlights the category in both charts; falls back to all if it disappears.
  const [category, setCategory] = useState<string | null>(null);
  const activeCategory =
    category !== null && allCategories.some((t) => categoryKey(t.category) === category) ? category : null;
  const categoryName = allCategories.find((t) => categoryKey(t.category) === activeCategory)?.category ?? null;

  // Month filter for the chart and the list; falls back to all months if the chosen month no longer has expenses
  const [month, setMonth] = useState(ALL_MONTHS);
  const months = useMemo(
    () => [...new Set(expenses.map((e) => monthKey(e.date)))].sort((a, b) => b.localeCompare(a)),
    [expenses],
  );
  const activeMonth = months.includes(month) ? month : ALL_MONTHS;
  const monthExpenses = useMemo(
    () => (activeMonth === ALL_MONTHS ? expenses : expenses.filter((e) => monthKey(e.date) === activeMonth)),
    [expenses, activeMonth],
  );
  const monthName = activeMonth === ALL_MONTHS ? null : monthLabel(activeMonth);

  // Month-over-month chart always covers every month; it only highlights the selected one
  const monthly = useMemo(() => buildMonthly(expenses, colors), [expenses, colors]);
  const selectedIndex = monthly.rows.findIndex((r) => r.month === activeMonth);
  const selectedChange =
    selectedIndex > 0 ? changeText(monthly.rows[selectedIndex], monthly.rows[selectedIndex - 1]) : null;

  function selectMonth(m: string) {
    setMonth(m);
    // Suggestions were for the previous month; drop them
    setResult(null);
    setError(null);
  }

  const totals = useMemo(() => summarizeByCategory(monthExpenses), [monthExpenses]);
  const monthTotal = totals.reduce((sum, t) => sum + t.total, 0);

  // Expenses grouped by category (same order as the chart), newest first within each group
  const groupedExpenses = useMemo(() => {
    const newestFirst = [...monthExpenses].sort((a, b) => b.date.localeCompare(a.date));
    return totals
      .filter((t) => activeCategory === null || categoryKey(t.category) === activeCategory)
      .map((t) => ({
        ...t,
        items: newestFirst.filter((e) => categoryKey(e.category) === categoryKey(t.category)),
      }));
  }, [monthExpenses, totals, activeCategory]);
  const listCount = groupedExpenses.reduce((sum, g) => sum + g.count, 0);
  const listTotal = groupedExpenses.reduce((sum, g) => sum + g.total, 0);
  const listTitle = categoryName
    ? `${categoryName} · ${monthName ?? "All months"}`
    : monthName
      ? `Expenses in ${monthName}`
      : "All expenses";

  // Click a category again to clear it
  const toggleCategory = (key: string) => setCategory(key === activeCategory ? null : key);

  async function getSuggestions() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expenses: monthExpenses, corrections }),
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
    <>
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

      {months.length > 0 && (
        <div className="filter-bar">
          <label className="inline-label">
            Month
            <select
              value={activeMonth}
              // Locked while suggestions load, so an answer can't arrive for a month you've left
              disabled={loading}
              onChange={(e) => selectMonth(e.target.value)}
            >
              <option value={ALL_MONTHS}>All months</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
          </label>
          <label className="inline-label">
            Category
            <select value={activeCategory ?? ""} onChange={(e) => setCategory(e.target.value || null)}>
              <option value="">All categories</option>
              {allCategories.map((t) => (
                <option key={categoryKey(t.category)} value={categoryKey(t.category)}>
                  {t.category}
                </option>
              ))}
            </select>
          </label>
          <span className="muted small">Or click a bar in the charts</span>
        </div>
      )}

      {/* Both charts side by side on wide screens; stacked on narrow ones */}
      <div className="chart-row">
        <section className="card">
          <div className="section-head">
            <h2>Spending by category{monthName && ` · ${monthName}`}</h2>
            {totals.length > 0 && <span className="pill">Total {money(monthTotal)}</span>}
          </div>
          {totals.length === 0 ? (
            <p className="muted">No expenses yet.</p>
          ) : (
            <>
              <CategoryChart totals={totals} colors={colors} selected={activeCategory} onSelect={toggleCategory} />
              <p className="muted small">Click a category to filter the expense list to it.</p>
            </>
          )}
        </section>

        {monthly.rows.length > 0 && (
          <section className="card">
            <div className="section-head">
              <h2>Spending by month</h2>
              {selectedChange && <span className="pill">{selectedChange}</span>}
            </div>
            {monthly.rows.length < 2 ? (
              <p className="muted">Add expenses from another month to compare months.</p>
            ) : (
              <>
                <MonthlyChart
                  series={monthly.series}
                  rows={monthly.rows}
                  selected={activeMonth === ALL_MONTHS ? null : activeMonth}
                  selectedCategory={activeCategory}
                  // Click a column to pick that month; click it again to go back to all months
                  onSelect={loading ? undefined : (m) => selectMonth(m === activeMonth ? ALL_MONTHS : m)}
                />
                <p className="muted small">Click a month to filter the page to it.</p>
              </>
            )}
          </section>
        )}
      </div>

      <SuggestionPanel
        monthName={monthName}
        canRequest={monthExpenses.length > 0}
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
          <div className="section-head">
            <h2>
              {listTitle} ({listCount})
            </h2>
            <div className="row-tight">
              {activeCategory !== null && (
                <button type="button" className="link" onClick={() => setCategory(null)}>
                  Show all categories
                </button>
              )}
              <span className="pill">Total {money(listTotal)}</span>
            </div>
          </div>
          {groupedExpenses.length === 0 && (
            <p className="muted">
              No {categoryName} expenses in {monthName ?? "any month"}.
            </p>
          )}
          {groupedExpenses.map((group) => (
            <div key={categoryKey(group.category)} className="expense-group">
              <div className="group-head">
                <h3>
                  <span
                    className="swatch"
                    aria-hidden="true"
                    style={{ background: colors.get(categoryKey(group.category)) ?? OTHER_COLOR }}
                  />
                  {group.category} <span className="muted small">({group.count})</span>
                </h3>
                <span className="pill">{money(group.total)}</span>
              </div>
              <ul className="list">
                {group.items.map((e) => (
                  <li key={e.id}>
                    <span>
                      <strong>{money(e.amount)}</strong>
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
            </div>
          ))}
        </section>
      )}
    </>
  );
}
