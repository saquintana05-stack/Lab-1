import { describe, expect, it, vi } from "vitest";
import { createMemoryStore, type ExpenseStore } from "./storage";
import { createTracker, type TrackerState } from "./tracker";

const NOW = () => new Date("2026-11-23T18:00:00Z");

async function setup(budgetCents: number | null = null, storeOverride?: Partial<ExpenseStore>) {
  let n = 0;
  const store = { ...createMemoryStore({ budget: { monthlyBudgetCents: budgetCents }, now: NOW }), ...storeOverride };
  const tracker = createTracker(store, { id: () => `id${++n}`, now: NOW });
  await tracker.load();
  const state = () => tracker.getSnapshot() as TrackerState;
  return { store, tracker, state };
}

describe("tracker.load", () => {
  it("starts loading, then becomes ready with saved data", async () => {
    const store = createMemoryStore({ budget: { monthlyBudgetCents: 500 } });
    const tracker = createTracker(store);
    expect(tracker.getSnapshot()).toEqual({ status: "loading" });
    await tracker.load();
    expect(tracker.getSnapshot()).toMatchObject({ status: "ready", expenses: [], budgetCents: 500 });
  });

  it("reports a load failure instead of showing empty data", async () => {
    const store = { ...createMemoryStore(), loadExpenses: () => Promise.reject(new Error("network down")) };
    const tracker = createTracker(store);
    await tracker.load();
    expect(tracker.getSnapshot()).toEqual({ status: "error", message: "Couldn't load your expenses: network down" });
  });
});

describe("tracker.addExpense", () => {
  it("S1-AC1: saves a valid expense with its category", async () => {
    const { store, tracker, state } = await setup();
    const r = await tracker.addExpense({ date: "2026-11-22", amount: "31.20", category: "Transport", note: "Gas" });
    expect(r.ok).toBe(true);
    expect(await store.loadExpenses()).toMatchObject([{ date: "2026-11-22", amountCents: 3120, category: "Transport" }]);
    expect(state().expenses).toHaveLength(1);
  });

  it("returns field errors and saves nothing for bad input", async () => {
    const { store, tracker } = await setup();
    const r = await tracker.addExpense({ date: "2026-11-22", amount: "", category: "" });
    expect(r).toMatchObject({ ok: false, fieldErrors: { amount: expect.any(String), category: expect.any(String) } });
    expect(await store.loadExpenses()).toEqual([]);
  });

  it("S2-AC1 / S2-AC2: $200 budget allows $200, then rejects anything more", async () => {
    const { store, tracker } = await setup(20000);
    expect(await tracker.addExpense({ date: "2026-11-01", amount: "201", category: "Food" })).toMatchObject({
      ok: false,
      budgetError: expect.stringContaining("Enter an amount under budget"),
    });
    expect(await tracker.addExpense({ date: "2026-11-01", amount: "200", category: "Food" })).toMatchObject({
      ok: true,
      remainingAfterCents: 0,
    });
    expect((await tracker.addExpense({ date: "2026-11-02", amount: "0.01", category: "Food" })).ok).toBe(false);
    expect(await store.loadExpenses()).toHaveLength(1);
  });

  it("returns a save error and keeps state unchanged when the database rejects it", async () => {
    const { tracker, state } = await setup(null, {
      insertExpense: () => Promise.reject({ message: "new row violates row-level security policy" }),
    });
    const r = await tracker.addExpense({ date: "2026-11-01", amount: "5", category: "Food" });
    expect(r).toEqual({
      ok: false,
      saveError: "Couldn't save the expense: new row violates row-level security policy",
    });
    expect(state().expenses).toEqual([]);
  });

  it("keeps expenses newest first and notifies subscribers", async () => {
    const { tracker, state } = await setup();
    const listener = vi.fn();
    tracker.subscribe(listener);
    await tracker.addExpense({ date: "2026-11-01", amount: "1", category: "Food" });
    await tracker.addExpense({ date: "2026-11-20", amount: "2", category: "Food" });
    await tracker.addExpense({ date: "2026-11-10", amount: "3", category: "Food" });
    expect(state().expenses.map((e) => e.date)).toEqual(["2026-11-20", "2026-11-10", "2026-11-01"]);
    expect(listener).toHaveBeenCalledTimes(3);
  });
});

describe("tracker.deleteExpense / setBudget", () => {
  it("deletes an expense, freeing up budget", async () => {
    const { tracker, state } = await setup(1000);
    const r = await tracker.addExpense({ date: "2026-11-01", amount: "10", category: "Food" });
    if (!r.ok) throw new Error("expected ok");
    await tracker.deleteExpense(r.expense.id);
    expect(state().expenses).toEqual([]);
    expect((await tracker.addExpense({ date: "2026-11-01", amount: "10", category: "Food" })).ok).toBe(true);
  });

  it("keeps the expense and shows an error when delete fails", async () => {
    const { tracker, state } = await setup(null, { deleteExpense: () => Promise.reject(new Error("offline")) });
    const r = await tracker.addExpense({ date: "2026-11-01", amount: "10", category: "Food" });
    if (!r.ok) throw new Error("expected ok");
    await tracker.deleteExpense(r.expense.id);
    expect(state().expenses).toHaveLength(1);
    expect(state().actionError).toBe("Couldn't delete the expense: offline");
    tracker.dismissError();
    expect(state().actionError).toBeNull();
  });

  it("sets the budget and rejects bad input", async () => {
    const { store, tracker, state } = await setup();
    expect(await tracker.setBudget("400")).toEqual({ ok: true, cents: 40000 });
    expect(await store.loadBudget()).toEqual({ monthlyBudgetCents: 40000 });
    expect((await tracker.setBudget("lots")).ok).toBe(false);
    expect(state().budgetCents).toBe(40000);
  });

  it("keeps the same snapshot object when nothing changed (needed by useSyncExternalStore)", async () => {
    const { tracker } = await setup();
    expect(tracker.getSnapshot()).toBe(tracker.getSnapshot());
  });
});
