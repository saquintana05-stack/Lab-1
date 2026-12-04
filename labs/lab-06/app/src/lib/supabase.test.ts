import { describe, expect, it } from "vitest";
import { isSecretKey } from "./supabase";
import { rowToExpense } from "./supabaseStore";

const jwt = (payload: object) => `xx.${btoa(JSON.stringify(payload)).replace(/=+$/, "")}.sig`;

describe("isSecretKey", () => {
  it("rejects secret keys", () => {
    expect(isSecretKey("sb_secret_abc123")).toBe(true);
    expect(isSecretKey(jwt({ role: "service_role" }))).toBe(true);
  });

  it("accepts publishable and legacy anon keys", () => {
    expect(isSecretKey("sb_publishable_abc123")).toBe(false);
    expect(isSecretKey(jwt({ role: "anon" }))).toBe(false);
  });
});

describe("rowToExpense", () => {
  it("maps database columns to the app's Expense", () => {
    expect(
      rowToExpense({
        expense_id: "e1",
        user_id: "u1",
        spent_on: "2026-11-22",
        amount_cents: 3120,
        category: "Transport",
        note: "Gas",
        created_at: "2026-11-22T18:00:00+00:00",
      }),
    ).toEqual({
      id: "e1",
      date: "2026-11-22",
      amountCents: 3120,
      category: "Transport",
      note: "Gas",
      createdAt: "2026-11-22T18:00:00+00:00",
    });
  });

  it("refuses an unknown category", () => {
    expect(() =>
      rowToExpense({
        expense_id: "e1",
        user_id: "u1",
        spent_on: "2026-11-22",
        amount_cents: 1,
        category: "Snacks",
        note: "",
        created_at: "2026-11-22T18:00:00+00:00",
      }),
    ).toThrow(/Unknown category/);
  });
});
