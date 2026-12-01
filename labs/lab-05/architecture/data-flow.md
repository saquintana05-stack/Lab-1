# Data flow: Student Expense Tracker (`app/`)

This document follows the data through the app. Paths are relative to `app/src/`, and line numbers
match the code as of 2026-12-01. It covers three questions:
- what happens when the app first loads,
- what happens when the user adds an expense, which is the main action,
- where the data lives, and what happens to it when the browser is cleared.

**One-sentence summary:** the server only sends the page, and every expense and the budget are read
from and saved to the student's own browser (`localStorage`).

```
 Browser                                                           Server (Next.js)
┌───────────────────────────────────────────────────────────┐    ┌──────────────────┐
│ components/*  ──onAdd──▶  lib/tracker.ts  ──▶ lib/storage.ts│    │ app/layout.tsx   │
│      ▲                     │ createExpense   │ saveExpenses │    │ app/page.tsx     │
│      │ redraw              │ checkBudget     ▼              │    │ (sends HTML +    │
│ hooks/useExpenseTracker ◀──┘ update()     localStorage      │    │  JS, no data)    │
└───────────────────────────────────────────────────────────┘    └──────────────────┘
```

---

## 1. First load, step by step

### On the server
1. **The browser asks for the page.** It sends `GET /` to the Next.js server (`npm run dev`, or Vercel once it's deployed).
2. **`app/layout.tsx` runs: `RootLayout`.** It builds the `<html>` and `<body>` shell, loads the Geist fonts, and sets the page title from `metadata`. It also brings in `app/globals.css`, which holds the colors and Tailwind styles.
3. **`app/page.tsx` runs: `Home`.** All it does is return `<ExpenseDashboard />`.
4. **`components/ExpenseDashboard.tsx` gets a first draw on the server.** It's a Client Component (`"use client"`, line 1), but Next.js still draws it once on the server to produce the starting HTML.
   - **Line 23** calls `useExpenseTracker()`.
   - **`hooks/useExpenseTracker.ts:22`**: on the server, `window` doesn't exist, so `isClient` is `false` and no tracker is created (line 23).
   - **`useSyncExternalStore`** (lines 25-29) uses `serverSnapshot` (line 15), which returns `null`.
   - **Back in `ExpenseDashboard`**, `data` is `null`, so lines 28-34 output only **"Loading your expenses…"**.
   - **No expense data is read or sent on the server.** The server has none.
5. **The server sends the response:** that HTML plus the JavaScript bundles for the Client Components and the CSS.

### In the browser
6. **The loading message appears.** The browser shows "Loading your expenses…" right away.
7. **Hydration.** React downloads the JavaScript and attaches it to the HTML, which runs `ExpenseDashboard` again, this time in the browser.
8. **`useExpenseTracker`** (`hooks/useExpenseTracker.ts:21`):
   - `isClient` is now `true`, so it calls **`getDefaultTracker()`** (line 9).
   - On the first call, line 10 runs `createTracker(createLocalStore())`. The result is kept in the module variable `defaultTracker`, so there's **one tracker per browser tab**.
9. **`createLocalStore()`** (`lib/storage.ts:56`):
   - It calls **`safeStorage()`** (line 31), which tries writing and then removing a test key, to make sure `localStorage` actually works.
   - If storage is blocked, line 57 falls back to **`createMemoryStore()`** (line 44).
   - Either way it returns an object with `loadExpenses`, `saveExpenses`, `loadBudget` and `saveBudget`.
10. **`createTracker(store)`** (`lib/tracker.ts:28`) sets up an empty `state` (line 29) and a `listeners` set (line 30). It doesn't read anything yet: loading waits until something asks for it (line 32).
11. **`useSyncExternalStore`** now calls:
    - `tracker.subscribe` (line 49), which registers React as a listener;
    - `tracker.getState`, which is the function **`current()`** (line 33).
12. **`current()` loads the saved data the first time it's called:**
    - **Line 36: `store.loadExpenses()`** (`lib/storage.ts:76`):
      - `read(EXPENSES_KEY)` runs `localStorage.getItem("expense-tracker:v1:expenses")` and `JSON.parse` (lines 61-62).
      - **`.filter(isExpense)`** (line 78) drops any saved item that doesn't have the right shape. **`isExpense`** (line 16) checks the id, the date (with `isValidISODate`), that the amount is a whole number above 0, the category, the note and `createdAt`.
      - The tracker then sorts the list newest first with **`compareNewestFirst`** (`lib/expenses.ts:81`).
    - **Line 37: `store.loadBudget()`** (`lib/storage.ts:81`) reads `"expense-tracker:v1:budget"` and keeps `monthlyBudgetCents` only if it's a whole number of 0 or more. Otherwise it uses `null`.
13. **The hook returns the data.** It returns `{ expenses, budgetCents, actions: tracker }` (`useExpenseTracker.ts:31`), and `ExpenseDashboard` now renders **`LoadedDashboard`** (line 29).
14. **`LoadedDashboard`** (`ExpenseDashboard.tsx:43`) works out everything the screen needs:
    - **Line 44: `new Date()`.** It reads the clock in the browser, so "today" uses the student's time zone.
    - **Line 45: `todayISO(now)`** turns that into a date like `2026-12-01`, and **`monthKey`** turns that into a month like `2026-12` (both in `lib/format.ts`).
    - **Line 49: `groupByMonth(expenses)`** (`lib/expenses.ts:93`) makes the per-month totals used by `MonthCards`.
    - **Line 50: `categoryBreakdown(expenses, month)`** (`lib/expenses.ts:112`) gives this month's spending by category, for `CategoryBreakdown`.
    - **Line 58: `spentInMonth(expenses, month)`** (`lib/budget.ts:6`) gives this month's total, for `BudgetSummary`.
15. **The panels draw.**
    - **`BudgetSummary`:** shows what's left, which is budget minus spent (line 35). It turns red when **`isOverBudget`** (`lib/budget.ts:23`) says nothing is left.
    - **The others:** `AddExpenseForm`, `CategoryBreakdown`, `RecentExpenses` and `MonthCards` show their parts.
    - **First visit:** with nothing saved, the lists are empty and `BudgetSummary` asks the student to set a budget.

---

## 2. Main action: adding an expense, from the click to the save and back

**Example:** the budget is $200, $150 is already spent this month, and the student enters **$30.00**, today's date, **Food**, note "Groceries".

### Click → form
1. **The student types.** Each keystroke updates React state in `components/AddExpenseForm.tsx`, through `setAmount`, `setDate`, `setCategory` and `setNote` (lines 21-24, 73, 82, 90, 110). Nothing is saved yet: the values exist only in the form.
2. **The click.** Clicking **Add expense** (line 115) submits the form, and `onSubmit={submit}` (line 62) runs **`submit`** (line 28).
3. **Line 29: `event.preventDefault()`.** This stops the browser from reloading the page. **No network request is sent at any point.**
4. **Line 30 calls `onAdd(...)`** with the raw text: `{ amount: "30.00", date: "2026-12-01", category: "Food", note: "Groceries" }`.
   - `onAdd` is **`tracker.addExpense`**. `LoadedDashboard` passed it down on `ExpenseDashboard.tsx:63` (`onAdd={actions.addExpense}`).

### Rules → save (`lib/tracker.ts`, `addExpense`, line 57)
5. **Line 58: check the input with `createExpense(input)`** (`lib/expenses.ts:45`):
   - **Line 48, date:** `isValidISODate` (line 28) checks the format and that it's a real calendar date (`2026-02-30` fails).
   - **Lines 50-55, amount:** `parseAmountToCents("30.00")` (line 36) gives `3000`. It must be more than 0 and at most `AMOUNT_MAX_CENTS`, which is $1,000,000.
   - **Line 57, category:** `isCategory` (`lib/types.ts`) must match one of the `CATEGORIES`.
   - **Lines 59-60, note:** it's trimmed and must be at most `NOTE_MAX`, which is 80 characters.
   - **If any check fails:** it returns `{ ok: false, errors }`. The tracker passes that back as `fieldErrors` (`tracker.ts:59`), and **nothing is saved**.
   - **If everything passes:** lines 67-77 build the **`Expense`**. The `id` comes from `crypto.randomUUID()` (line 64), and `createdAt` is the current time as an ISO string (line 75).
6. **Line 61: `current()`** gets the current state. That's the list already in memory, so `localStorage` isn't read again.
7. **Line 62: check the budget with `checkBudget(expense, budgetCents, expenses)`** (`lib/budget.ts:35`):
   - **What's left:** `remainingBudget` (line 13) works out $200 − `spentInMonth` = $200 − $150 = **$50 left**.
   - **Does it fit:** line 43 asks whether $30 ≤ $50. Yes, so it returns `{ ok: true, remainingAfterCents: 2000 }`.
   - **If it didn't fit** (say $60): lines 44-49 return the message *"Enter an amount under budget. You have $50.00 left for December 2026."* Then `tracker.ts:63` returns `budgetError`, and **nothing is saved**.
   - **Exactly equal is allowed** ($50 when $50 is left), and **no budget set** (`null`) always passes (line 42).
8. **Line 65:** it puts the new expense at the front of a **new** array and sorts it with `compareNewestFirst`.
9. **Line 66: `store.saveExpenses(expenses)`. This is where the data is saved.**
   - In `lib/storage.ts:80` that's `write(EXPENSES_KEY, expenses)`.
   - That calls **`localStorage.setItem("expense-tracker:v1:expenses", JSON.stringify(expenses))`** (line 69).
   - The **whole list** is rewritten each time, not just the new item.
   - If storage is full or blocked, the error is ignored (lines 70-72). The app keeps working, but this change won't survive a reload.

### Back to the screen
10. **Line 67: `update({ ...s, expenses })`** (line 43) swaps in the new state and calls every listener (line 45).
11. **React redraws.** The listener React registered through `useSyncExternalStore` fires, React calls `getState()` again, sees a new object, and redraws **`ExpenseDashboard` → `LoadedDashboard`**:
    - `spentInMonth` is now $180, so **`BudgetSummary`** shows **$20.00 left**. It would turn red at $0.
    - `categoryBreakdown` recalculates, so **`CategoryBreakdown`** grows the Food bar.
    - **`RecentExpenses`** lists the new $30 Food row at the top.
    - `groupByMonth` recalculates, so **`MonthCards`** updates December's total.
12. **Line 68:** `addExpense` returns `{ ok: true, expense, remainingAfterCents: 2000 }` to the form.
13. **Back in `AddExpenseForm.submit`:**
    - **Lines 38-45** build the success message using `formatMoney` and `formatShortDate`: *"✓ Recorded $30.00 on Dec 1 under Food. New budget: $20.00 left."* It's shown in the `role="status"` area (line 120), so screen readers announce it.
    - **Lines 46-49** clear the errors and reset the amount, category and note. The date is kept for the next entry.
14. **On failure** (lines 32-35), the field errors appear under each input (`FieldError`) or the budget error appears in the status area. **The form stays filled in** so the student can fix it.

**Other actions follow the same path:**
- **Delete:** the **Delete** button in `RecentExpenses` (line 45) calls `onDelete(e.id)`, which is **`tracker.deleteExpense`** (`tracker.ts`). That runs `filter`, then `store.saveExpenses`, then `update`.
- **Set a budget:** `BudgetForm.submit` (line 19) calls `onSave`, which is **`tracker.setBudget`**. That runs `parseBudget` (`lib/budget.ts:55`), then **`store.saveBudget`** (`storage.ts:88`), which writes the `expense-tracker:v1:budget` key, then `update`.

---

## 3. Where the data is stored today, and what clearing the browser would lose

### Where it lives
All the data is in the browser's **`localStorage`**, under **two keys**. The names are set in `lib/storage.ts:13-14`.

| Key | Contents | Written by |
|---|---|---|
| `expense-tracker:v1:expenses` | JSON array of every `Expense`: `{ id, date, amountCents, category, note, createdAt }` | `saveExpenses`, after an add or a delete |
| `expense-tracker:v1:budget` | JSON object: `{ "monthlyBudgetCents": 20000 }`, or `null` when no budget is set | `saveBudget`, after setting the budget |

Example of what's actually saved:
```json
// expense-tracker:v1:expenses
[{"id":"6f1c…","date":"2026-12-01","amountCents":3000,"category":"Food","note":"Groceries","createdAt":"2026-12-01T19:02:11.512Z"}]
// expense-tracker:v1:budget
{"monthlyBudgetCents":20000}
```

To see it yourself, open the app, press **F12**, and go to **Application → Local Storage → http://localhost:3000**.

**Never stored, always recalculated:** monthly totals, totals by category, and "left to spend." These come from `groupByMonth`, `categoryBreakdown`, `spentInMonth` and `remainingBudget`.

**Kept only in memory, gone on every refresh:** the text in a half-filled form, error and success messages, and the tracker's in-memory copy of the state. That copy is rebuilt from `localStorage` on the next load.

**There is no server copy.** No API, no database, and no account. The server never sees an expense.

### If the user clears their browser
| What the user does | What happens |
|---|---|
| Clears **"Cookies and other site data,"** clicks "Clear site data" in DevTools, or uninstalls or resets the browser | **Everything is lost for good:** every expense, all history, and the budget. The next load is a fresh, empty app. There's no backup to restore from |
| Clears only **"Cached images and files"** | Nothing is lost. The cache isn't `localStorage` |
| Opens the app in a **private/incognito window** | Starts empty. Anything entered there is erased when the window closes |
| Opens the app in a **different browser or device** | Starts empty. The data never leaves the original browser |
| Uses a **different address** (`localhost:3001`, or the Vercel URL instead of `localhost:3000`) | Starts empty. Each address (*origin*) has its own separate `localStorage` |
| Browser **blocks storage** | `safeStorage()` fails, so `createMemoryStore()` is used. The app works, but **everything is lost on refresh** |
| Has the app open in **two tabs** | Each tab keeps its own `defaultTracker`. An expense added in one tab won't show in the other until it's reloaded, and saving from the stale tab rewrites the whole list, which can **overwrite** the other tab's change |

### Why this matters for Lab 6
The spec plans a real database for Lab 6, and `lib/storage.ts` is the seam for it.
- **The rest of the app only talks to the `ExpenseStore` interface** (`storage.ts:6-11`), meaning `loadExpenses`, `saveExpenses`, `loadBudget` and `saveBudget`.
- **To move to a database:** write a new store whose functions call a server API instead of `localStorage`. The screens, the rules in `expenses.ts` and `budget.ts`, and `tracker.ts` mostly stay the same.
- **One change you'd need:** those calls become *asynchronous*, because they wait for the network. The store functions would return Promises.
- **What it fixes:** data would survive clearing the browser and follow the student across devices.
