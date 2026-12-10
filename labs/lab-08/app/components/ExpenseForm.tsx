"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Expense } from "@/app/lib/schema";

type Props = {
  categories: string[];
  onAdd: (expense: Expense) => void;
};

const today = () => new Date().toISOString().slice(0, 10);

export default function ExpenseForm({ categories, onAdd }: Props) {
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  // Filled in after mount so the server prerender doesn't bake in a fixed date
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDate(today());
  }, []);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      setError("Enter an amount greater than 0.");
      return;
    }
    if (!category.trim()) {
      setError("Enter a category.");
      return;
    }
    onAdd({
      id: crypto.randomUUID(),
      amount: Math.round(value * 100) / 100,
      category: category.trim(),
      description: description.trim(),
      date,
    });
    setAmount("");
    setDescription("");
    setError(null);
  }

  return (
    <form className="expense-form" onSubmit={handleSubmit}>
      <label>
        Amount ($)
        <input
          type="number"
          step="0.01"
          min="0"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
      </label>
      <label>
        Category
        <input
          list="category-options"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="e.g. Dining out"
          maxLength={50}
          required
        />
        <datalist id="category-options">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </label>
      <label>
        Description
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="optional"
          maxLength={200}
        />
      </label>
      <label>
        Date
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <button type="submit">Add expense</button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  );
}
