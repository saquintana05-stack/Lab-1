// Acceptance tests for S1 (specs/user-stories.md):
//   WHEN the student clicks "Add expense" THE SYSTEM SHALL record the date and
//   amount and show the category it falls under.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createMemoryStore } from "@/lib/storage";
import { createTracker } from "@/lib/tracker";
import { AddExpenseForm } from "./AddExpenseForm";

const TODAY = "2026-11-23";

function renderForm() {
  const store = createMemoryStore();
  const tracker = createTracker(store, { id: () => "id1", now: () => new Date("2026-11-23T18:00:00Z") });
  const user = userEvent.setup();
  render(<AddExpenseForm today={TODAY} onAdd={tracker.addExpense} />);
  return { user, store };
}

async function fillAndSubmit(
  user: ReturnType<typeof userEvent.setup>,
  { amount, category, date }: { amount?: string; category?: string; date?: string | null },
) {
  if (amount !== undefined) await user.type(screen.getByLabelText("Amount ($)"), amount);
  if (date !== undefined) {
    await user.clear(screen.getByLabelText("Date"));
    if (date !== null) await user.type(screen.getByLabelText("Date"), date);
  }
  if (category !== undefined) await user.selectOptions(screen.getByLabelText("Category"), category);
  await user.click(screen.getByRole("button", { name: "Add expense" }));
}

describe("S1: record an expense", () => {
  it("S1: records the date the student picked", async () => {
    const { user, store } = renderForm();

    await fillAndSubmit(user, { amount: "9.99", category: "Food", date: "2026-11-05" });

    expect(store.loadExpenses()).toHaveLength(1);
    expect(store.loadExpenses()[0].date).toBe("2026-11-05");
    expect(screen.getByRole("status")).toHaveTextContent("on Nov 5");
  });

  it("S1: records the amount exactly, in cents", async () => {
    const { user, store } = renderForm();

    await fillAndSubmit(user, { amount: "31.20", category: "Transport" });

    expect(store.loadExpenses()[0].amountCents).toBe(3120);
    expect(screen.getByRole("status")).toHaveTextContent("Recorded $31.20");
  });

  it("S1: shows the category the expense falls under", async () => {
    const { user, store } = renderForm();

    await fillAndSubmit(user, { amount: "45", category: "School" });

    expect(store.loadExpenses()[0].category).toBe("School");
    expect(screen.getByRole("status")).toHaveTextContent("Recorded $45.00 on Nov 23 under School.");
  });

  it("S1: rejects an empty amount", async () => {
    const { user, store } = renderForm();

    await fillAndSubmit(user, { category: "Food" });

    expect(store.loadExpenses()).toEqual([]);
    expect(screen.getByLabelText("Amount ($)")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Enter an amount greater than $0, like 12.50.")).toBeInTheDocument();
    expect(screen.getByRole("status")).not.toHaveTextContent("Recorded");
  });

  it("S1: rejects an expense with no category chosen, and keeps what was typed", async () => {
    const { user, store } = renderForm();

    await fillAndSubmit(user, { amount: "12.50" });

    expect(store.loadExpenses()).toEqual([]);
    expect(screen.getByLabelText("Category")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Choose a category.")).toBeInTheDocument();
    expect(screen.getByLabelText("Amount ($)")).toHaveValue("12.50");
  });

  it("S1: rejects an expense with no date", async () => {
    const { user, store } = renderForm();

    await fillAndSubmit(user, { amount: "5", category: "Food", date: null });

    expect(store.loadExpenses()).toEqual([]);
    expect(screen.getByText("Enter a valid date.")).toBeInTheDocument();
  });
});
