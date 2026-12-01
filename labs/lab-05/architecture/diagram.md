# Architecture diagrams: Student Expense Tracker

These diagrams are based on [code-base-analysis.md](code-base-analysis.md) and
[data-flow.md](data-flow.md).

**How to read the arrows:**
- **Solid arrows (`──▶`)** are requests, or actions that send data.
- **Dashed arrows (`- - ▶`)** are responses.
- **Numbers** give the order things happen in.
- **"B" steps** happen once, when the app is built and deployed, not on each visit.

---

## Diagram 1: Today (Lab 4, v1). All the data lives in the browser

```mermaid
flowchart LR
    subgraph DEV["Developer's computer"]
        CODE["app/ source code<br/>src/app, components, hooks, lib"]
        CLI["npm run build / vercel CLI"]
    end

    subgraph EXT["External services, build time only"]
        NPM["npm registry<br/>libraries in node_modules"]
        GFONTS["Google Fonts<br/>Geist, via next/font/google"]
    end

    subgraph VERCEL["Vercel: hosting"]
        CDN["Vercel CDN<br/>JS bundles, CSS, fonts, favicon"]
        NEXT["Next.js server code<br/>app/layout.tsx RootLayout<br/>app/page.tsx Home"]
    end

    subgraph BROWSER["Student's browser"]
        UI["React components<br/>ExpenseDashboard, AddExpenseForm,<br/>BudgetSummary, RecentExpenses, MonthCards"]
        HOOK["hooks/useExpenseTracker.ts"]
        TRACKER["lib/tracker.ts<br/>addExpense, deleteExpense, setBudget<br/>uses lib/expenses.ts + lib/budget.ts rules"]
        STORE["lib/storage.ts<br/>createLocalStore"]
        LS[("localStorage<br/>expense-tracker:v1:expenses<br/>expense-tracker:v1:budget")]
    end

    %% Build and deploy (once)
    CODE -->|"B1 npm install"| NPM
    NPM -.->|"B2 packages"| CODE
    CLI -->|"B3 build downloads fonts"| GFONTS
    GFONTS -.->|"B4 font files, self-hosted"| CLI
    CLI -->|"B5 deploy build output"| VERCEL

    %% First page load
    UI -->|"1 GET /"| NEXT
    NEXT -.->|"2 HTML: Loading your expenses"| UI
    UI -->|"3 GET JS, CSS, fonts"| CDN
    CDN -.->|"4 bundles"| UI

    %% Reading saved data (after hydration)
    UI -->|"5 useExpenseTracker"| HOOK
    HOOK -->|"6 getState / current"| TRACKER
    TRACKER -->|"7 loadExpenses, loadBudget"| STORE
    STORE -->|"8 getItem"| LS
    LS -.->|"9 JSON"| STORE
    STORE -.->|"10 checked expenses + budget"| TRACKER
    TRACKER -.->|"11 state"| HOOK
    HOOK -.->|"12 redraw"| UI

    %% Adding an expense (main action)
    UI -->|"13 onAdd = addExpense"| TRACKER
    TRACKER -->|"14 saveExpenses"| STORE
    STORE -->|"15 setItem"| LS
    TRACKER -.->|"16 update notifies listeners"| HOOK
    TRACKER -.->|"17 ok + remainingAfterCents"| UI
```

**What to notice:**
- **The server only sends the page (steps 1-4).** `layout.tsx` and `page.tsx` produce the HTML, and the Vercel CDN serves the JavaScript, CSS and fonts. No expense data ever passes through Vercel.
- **Every read and save (steps 5-17) stays inside the browser.** That's why clearing site data, or switching to another browser or device, loses everything.
- **Google Fonts and npm are contacted only when the app is installed and built.** `next/font` copies the font files into the build, so the student's browser never calls Google.

---

## Diagram 2: After Lab 6. Supabase database added

**What this plan assumes** (Lab 6 isn't built yet):
- **`lib/storage.ts` stays the one swap point.** A new `createSupabaseStore` replaces `createLocalStore`, and the store's functions become `async`.
- **Saving goes through new Next.js server code** (Route Handlers or Server Actions), not straight from the browser to Supabase. The server checks the rules again, because a browser can be faked, the same as `server.js` did in the Lab 5 message wall.
- **Supabase Auth is added** so each student sees only their own rows. Supabase's Row Level Security enforces that. Logins were out of scope for v1, so that step is optional and drawn dashed.

```mermaid
flowchart LR
    subgraph DEV["Developer's computer"]
        CODE["app/ source code"]
        CLI["npm run build / vercel CLI"]
    end

    subgraph EXT["External services, build time"]
        NPM["npm registry<br/>adds @supabase/supabase-js"]
        GFONTS["Google Fonts"]
    end

    subgraph BROWSER["Student's browser"]
        UI["React components<br/>ExpenseDashboard, AddExpenseForm, ..."]
        HOOK["hooks/useExpenseTracker.ts"]
        TRACKER["lib/tracker.ts<br/>rules in lib/expenses.ts + lib/budget.ts<br/>for instant error messages"]
        STORE["lib/storage.ts<br/>NEW createSupabaseStore, async<br/>calls the API with fetch"]
    end

    subgraph VERCEL["Vercel: hosting + server code"]
        CDN["Vercel CDN<br/>JS, CSS, fonts"]
        NEXT["Next.js pages<br/>layout.tsx, page.tsx"]
        API["NEW Next.js API<br/>Route Handlers / Server Actions<br/>GET, POST, DELETE expenses; PUT budget<br/>re-checks createExpense + checkBudget"]
        ENV["Environment variables<br/>SUPABASE_URL, SUPABASE keys"]
    end

    subgraph SUPA["Supabase: external service"]
        AUTH["Supabase Auth<br/>student login, optional"]
        DB[("Postgres database<br/>expenses table<br/>budgets table<br/>Row Level Security per user")]
    end

    %% Build and deploy
    CODE -->|"B1 npm install"| NPM
    CLI -->|"B2 build"| GFONTS
    CLI -->|"B3 deploy"| VERCEL
    ENV -.->|"read at runtime"| API

    %% Optional login
    UI -.->|"0a sign in"| AUTH
    AUTH -.->|"0b session token"| UI

    %% First page load
    UI -->|"1 GET /"| NEXT
    NEXT -.->|"2 HTML"| UI
    UI -->|"3 GET JS, CSS, fonts"| CDN
    CDN -.->|"4 bundles"| UI

    %% Loading saved data, now over the network
    UI -->|"5 useExpenseTracker"| HOOK
    HOOK -->|"6 getState"| TRACKER
    TRACKER -->|"7 loadExpenses, loadBudget"| STORE
    STORE -->|"8 GET /api/expenses + /api/budget"| API
    API -->|"9 SQL SELECT for this user"| DB
    DB -.->|"10 rows"| API
    API -.->|"11 JSON 200"| STORE
    STORE -.->|"12 expenses + budget"| TRACKER
    TRACKER -.->|"13 state"| HOOK
    HOOK -.->|"14 redraw"| UI

    %% Adding an expense
    UI -->|"15 onAdd = addExpense"| TRACKER
    TRACKER -->|"16 saveExpense"| STORE
    STORE -->|"17 POST /api/expenses"| API
    API -->|"18 validate, then SQL INSERT"| DB
    DB -.->|"19 saved row with id"| API
    API -.->|"20 201 saved, or 400 error"| STORE
    STORE -.->|"21 result"| TRACKER
    TRACKER -.->|"22 update notifies listeners"| HOOK
    TRACKER -.->|"23 ok + remainingAfterCents"| UI
```

---

## What changes from Lab 4 to Lab 6

| | Today (Lab 4) | After Lab 6 (Supabase) |
|---|---|---|
| **Where data lives** | `localStorage` in one browser | Supabase Postgres in the cloud |
| **Server code** | Only `layout.tsx` and `page.tsx`, which send the page | Also new API routes that read and write the database |
| **Who checks the rules** | The browser only (`createExpense`, `checkBudget`) | The browser for instant feedback, **and** the server, which is the real check |
| **Clearing the browser** | Loses everything | Loses nothing; the data reloads from Supabase |
| **Other devices** | Start empty | Show the same data, once logins are added |
| **Two open tabs** | One tab can overwrite the other | Each save is a separate `INSERT`/`DELETE`, so no overwrite |
| **Files that change** | — | `lib/storage.ts` (new store), `lib/tracker.ts` (`await` the saves), new `src/app/api/...` routes, `.env.local` + Vercel env vars |
| **Files that stay the same** | — | The components, `lib/expenses.ts`, `lib/budget.ts`, `lib/format.ts`, `lib/types.ts` |
| **External services** | Vercel, plus npm and Google Fonts at build time | The same, **plus Supabase** (database and optional Auth) |

> **Another way to build Lab 6:** the browser can call Supabase directly with `supabase-js` and
> the public "anon" key, with Row Level Security doing the protection. That needs fewer files, but
> the budget rule would then only be checked in the browser, unless it's written as a database
> rule too. Going through Next.js API routes, as Diagram 2 shows, keeps the three-tier design from
> Lab 5.
