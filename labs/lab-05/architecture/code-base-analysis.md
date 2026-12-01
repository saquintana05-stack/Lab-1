# Code base analysis: `app/` (Student Expense Tracker v1)

The Lab 4 app is built with **Next.js 16**, **React 19**, **TypeScript** and **Tailwind CSS 4**.
Its tests use **Vitest**.
Line counts were taken on 2026-12-01.

---

## 1. Every directory and its purpose

```
app/
├── src/                 All the code a person wrote
│   ├── app/             Next.js "App Router" folder: each page.tsx here is a page/URL
│   ├── components/      The pieces of the screen (forms, cards, lists)
│   ├── hooks/           The bridge that lets React screens read the app's data
│   └── lib/             The rules and data: no screens, no React, fully tested
├── public/              Static files served as-is (images, etc.). Empty right now
├── node_modules/        Downloaded libraries (from `npm install`). Not our code
└── .next/               Built output that `next dev` / `next build` makes (211 files, ~30 MB).
                         Generated: never edit it, safe to delete
```

| Directory | Purpose | What's in it |
|---|---|---|
| `app/` | Project root. The configuration files live here | `package.json`, `tsconfig.json`, `next.config.ts`, and the others listed in section 2 |
| `src/app/` | **Routes.** In Next.js the folder structure becomes the site's URLs. `page.tsx` here is `/` | `layout.tsx` (the HTML shell around every page), `page.tsx` (the home page), `globals.css` (colors and base styles), `favicon.ico` (the tab icon) |
| `src/components/` | **The user interface.** Each file is one React component, meaning one piece of the screen | `ExpenseDashboard` (the whole screen), `BudgetSummary`, `BudgetForm`, `AddExpenseForm`, `CategoryBreakdown`, `RecentExpenses`, `MonthCards`, `ui.tsx` (shared card, chip and button styles), plus one screen-level test |
| `src/hooks/` | **Glue between the logic and React.** It holds one custom hook, `useExpenseTracker`, which hands the saved data to the screen and redraws when it changes | `useExpenseTracker.ts` |
| `src/lib/` | **The "brain."** Plain TypeScript with no React, so it can be tested without a browser | `types.ts` (data shapes), `expenses.ts` (checking and grouping expenses), `budget.ts` (budget rules), `format.ts` (money and dates), `storage.ts` (saving to `localStorage`), `tracker.ts` (app state and actions), plus a `.test.ts` for each |
| `public/` | Files served directly at `/<filename>`. The Next.js starter puts it here | Nothing yet |
| `node_modules/` | Third-party libraries installed by npm. Excluded from this analysis | — |
| `.next/` | Compiler output and cache. Listed in `.gitignore` | — |

---

## 2. Browser vs. server vs. configuration

### How to tell in Next.js
- **Server by default:** files in `src/app/` are **Server Components**. They run on the server (or once at build time) and only HTML is sent to the browser.
- **`"use client"` crosses into the browser:** a file that starts with `"use client"` becomes a **Client Component**. Its JavaScript is shipped to the browser so it can respond to clicks and typing.
- **Imports follow:** anything a client file imports is bundled for the browser too, even if that file doesn't say `"use client"` itself.
- **Client Components still get a first server render:** Next.js renders them once on the server to produce the first HTML, then the browser takes over. This is called *hydration*. Here, that server render only shows "Loading your expenses…", because the real data lives in the browser.

### Runs on the server (Server Components)
| File | Lines | Job |
|---|---:|---|
| `src/app/layout.tsx` | 26 | Builds the `<html>`/`<body>` shell, loads the Geist fonts, sets the page title |
| `src/app/page.tsx` | 5 | The `/` route. Just renders `<ExpenseDashboard />` |

### Runs in the browser
| File | Lines | Why it's in the browser |
|---|---:|---|
| `src/components/ExpenseDashboard.tsx` | 75 | `"use client"`: the main screen, holds the clock and lays out every panel |
| `src/components/AddExpenseForm.tsx` | 134 | `"use client"`: form state, typing, the submit button |
| `src/components/BudgetForm.tsx` | 54 | `"use client"`: the set-budget form |
| `src/components/BudgetSummary.tsx` | 92 | `"use client"`: shows what's left, the progress bar, red when used up |
| `src/components/RecentExpenses.tsx` | 69 | `"use client"`: the list with Delete buttons |
| `src/components/CategoryBreakdown.tsx` | 30 | Imported by `ExpenseDashboard` |
| `src/components/MonthCards.tsx` | 42 | Imported by `ExpenseDashboard` |
| `src/components/ui.tsx` | 31 | Imported by the forms and lists |
| `src/hooks/useExpenseTracker.ts` | 32 | `"use client"`: connects `tracker.ts` to React |
| `src/lib/tracker.ts` | 87 | Pulled in through the hook. Holds the state and the add/delete/set-budget actions |
| `src/lib/storage.ts` | 90 | Reads and writes **`localStorage`**, which only exists in a browser |
| `src/lib/expenses.ts` | 124 | Expense rules, used by the tracker and the screen |
| `src/lib/budget.ts` | 59 | Budget rules |
| `src/lib/format.ts` | 39 | Money and date formatting |
| `src/lib/types.ts` | 41 | Data types. Mostly removed when TypeScript compiles to JavaScript |
| `src/app/globals.css` | 62 | Tailwind compiles it at build time, and the browser applies it |

> **Key point:** none of this app's data ever reaches the server. Every expense and the budget are
> saved in the student's own browser (`localStorage`, keys `expense-tracker:v1:*`). The server's
> only job is to hand out the page. A real database is planned for Lab 6, and `storage.ts` is the
> one file built to be swapped out.

### Tests (run in Node on the developer's computer, never shipped)
| File | Lines |
|---|---:|
| `src/components/ExpenseDashboard.test.tsx` | 146 |
| `src/lib/expenses.test.ts` | 90 |
| `src/lib/tracker.test.ts` | 76 |
| `src/lib/budget.test.ts` | 73 |
| `src/lib/storage.test.ts` | 52 |
| `src/lib/format.test.ts` | 27 |

These run in Node, and Vitest uses `jsdom` to fake a browser.

### Configuration (tells the tools how to build, check and test)
| File | Lines | What it configures |
|---|---:|---|
| `package.json` | 36 | Project name, the libraries it depends on, and the `npm run` scripts (`dev`, `build`, `test`, `lint`, `typecheck`) |
| `package-lock.json` | 8,558 | Exact library versions. **Generated by npm**, so not counted as code |
| `tsconfig.json` | 34 | TypeScript rules, and the `@/` shortcut that points to `src/` |
| `next.config.ts` | 17 | Next.js options, including running Tailwind through Turbopack |
| `eslint.config.mjs` | 18 | Lint rules: Next.js, Core Web Vitals, TypeScript |
| `vitest.config.mts` | 12 | Test runner: React plugin, `jsdom`, which files count as tests |
| `vitest.setup.ts` | 8 | Runs before tests. Adds the `jest-dom` matchers and clears `localStorage` after each test |
| `next-env.d.ts` | 7 | TypeScript types for Next.js. **Generated**, don't edit |
| `.gitignore` | 41 | Files Git should skip (`node_modules`, `.next`, `.env*`, …) |
| `tsconfig.tsbuildinfo` | 0 | TypeScript's cache. Generated |

### Documentation
| File | Lines | Job |
|---|---:|---|
| `README.md` | 38 | How to run, check and deploy the app, and where things are |
| `AGENTS.md` | 9 | Notes for AI coding assistants. Next.js re-adds this file automatically |

---

## 3. Total lines of code (excluding `node_modules`)

These counts also leave out generated files (`.next/`, `package-lock.json`, `tsconfig.tsbuildinfo`)
and the binary `favicon.ico`. The small generated `next-env.d.ts` (7 lines) is counted under
configuration.

| Group | Files | Lines | Non-blank lines |
|---|---:|---:|---:|
| App code (`src/`, excluding tests) | 18 | 1,092 | 966 |
| Tests | 6 | 464 | 399 |
| Configuration | 8 | 173 | 157 |
| Documentation | 2 | 47 | 33 |
| **Total** | **34** | **1,776** | **1,555** |

- **App, tests and config only (without the docs):** 1,729 lines.
- **Where the app code sits:** about half is screens (`components/`, 527 lines). The other half is the logic and rules in `lib/` (440 lines), plus the hook (32) and the route files (93, including CSS).
- **Tests:** 464 lines of tests for 1,092 lines of app code, roughly 4 lines of test for every 10 lines of code.

---

## 4. The simple explanation, for someone learning how web apps are built

### The big picture: a restaurant
Think of a web app as a restaurant:
- **The browser is the dining room.** It's what the customer sees and touches: the menu, the table, the buttons.
- **The server is the kitchen.** It prepares things and sends them out.
- **A database is the pantry.** It's where things are kept long-term.

This expense tracker is unusual: **it keeps its pantry in the dining room.** The server (kitchen) sends the page out once. After that, everything happens in your browser, including saving your expenses into the browser's own storage (`localStorage`). That's why your data stays on one computer and disappears if you clear your browser data. Lab 6 is where a real pantry, a database on the server, gets added.

### The layers inside the app, from what you see to what's underneath
1. **Screens (`src/components/`).** Each file is a *component*, a reusable piece of the page like a LEGO brick. `ExpenseDashboard` is the big baseplate, and `AddExpenseForm`, `BudgetSummary`, `RecentExpenses` and the rest snap onto it. Components describe *what the screen should look like* for the current data.
2. **The bridge (`src/hooks/useExpenseTracker.ts`).** React needs to know when data changes so it can redraw the screen. This hook is the messenger: "the expenses changed, redraw!"
3. **The brain (`src/lib/`).** The actual rules: "an amount must be a real number," "you can't go over budget," "group expenses by month." These files know nothing about buttons or screens. That makes them easy to test, because you can check `checkBudget(...)` without opening a browser.
4. **Storage (`src/lib/storage.ts`).** The only file that knows *where* data is saved. Everything else just says "save this" or "load that." Because of this, moving to a real database later means changing one file, not the whole app.

### What happens when you add an expense
1. You type an amount and click **Add expense** in `AddExpenseForm.tsx`.
2. The form calls `addExpense` in `tracker.ts`.
3. `expenses.ts` checks the input (is it a real amount, date and category?).
4. `budget.ts` checks the budget (does it fit in what's left?).
5. If both pass, `storage.ts` saves it to `localStorage`.
6. The tracker tells the hook "something changed," and React redraws `BudgetSummary`, `RecentExpenses` and the rest with the new numbers.

### Why so many config files?
Modern web apps are put together by several tools, and each one reads its own settings file:
- **npm** downloads libraries and runs commands → `package.json`
- **TypeScript** checks for type mistakes before the code runs → `tsconfig.json`
- **Next.js** turns your components into a website → `next.config.ts`
- **ESLint** catches common bugs and style problems → `eslint.config.mjs`
- **Vitest** runs the automated tests → `vitest.config.mts`, `vitest.setup.ts`

You write the code once in `src/`. These tools check it, test it, and bundle it into what the browser actually downloads, which ends up in `.next/`.

### Things worth remembering
- **`node_modules/` and `.next/` aren't "your code."** They're downloaded or generated, and you can always recreate them with `npm install` and `npm run dev`.
- **Server vs. browser in Next.js:** files are server-side unless they say `"use client"` at the top, or are imported by a file that does.
- **Separate the rules from the screens.** Keeping `lib/` free of React is what makes this app easy to test and easy to change later.
