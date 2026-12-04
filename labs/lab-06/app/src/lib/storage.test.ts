import { describe, expect, it } from "vitest";
import { createMemoryStore } from "./storage";
import type { Expense } from "./types";

const e: Expense = {
  id: "a",
  date: "2026-11-02",
  amountCents: 4218,
  category: "Food",
  note: "Trader Joe's",
  createdAt: "2026-11-02T20:00:00.000Z",
};

describe("createMemoryStore", () => {
  it("saves and loads expenses and the budget", async () => {
    const store = createMemoryStore({ now: () => new Date("2026-11-02T20:00:00.000Z") });
    const { createdAt: _ignored, ...input } = e;
    void _ignored;
    expect(await store.insertExpense(input)).toEqual(e);
    await store.saveBudget({ monthlyBudgetCents: 40000 });
    expect(await store.loadExpenses()).toEqual([e]);
    expect(await store.loadBudget()).toEqual({ monthlyBudgetCents: 40000 });
  });

  it("starts empty", async () => {
    const store = createMemoryStore();
    expect(await store.loadExpenses()).toEqual([]);
    expect(await store.loadBudget()).toEqual({ monthlyBudgetCents: null });
  });

  it("deletes by id", async () => {
    const store = createMemoryStore({ expenses: [e] });
    await store.deleteExpense("a");
    expect(await store.loadExpenses()).toEqual([]);
  });

  it("returns copies so callers can't change stored data by accident", async () => {
    const store = createMemoryStore({ expenses: [e] });
    (await store.loadExpenses()).pop();
    expect(await store.loadExpenses()).toHaveLength(1);
  });
});
