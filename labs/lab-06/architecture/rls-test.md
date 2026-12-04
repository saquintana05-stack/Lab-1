# RLS Test Log

**Project:** Student Expense Tracker on Supabase (`vultzsxcfooqwraqtcqe`)
**Rule under test:** a signed-in user can select, insert, update and delete only rows where `user_id = auth.uid()`, on every table (`policies.sql`, `migration-002-app-data.sql`).

| Part | What it checks | Status |
|---|---|---|
| 1. Migration check | `migration-002-app-data.sql` was applied | **PASS** (2026-12-04) |
| 2. Signed-out access | The public API refuses requests without a sign-in | **PASS** (2026-12-04) |
| 3. Signed-in isolation | User A can't read or change user B's rows | **Not run yet:** run `rls-test.sql` |
| 4. App check | Two real accounts in the app see only their own data | **Not run yet** |

---

## 1. Migration check: PASS

**Run:** 2026-12-04 04:51 UTC, read-only `GET` requests to the Supabase REST API using the publishable key.

The REST API returns **404** for a table that doesn't exist, **400** for a column that doesn't exist, and **401 / 42501 "permission denied"** for one that exists but the caller may not read. Before the migration, `expenses` returned 404 and `users.monthly_budget_cents` returned 400 "column does not exist".

| Request | Before migration | After migration | Meaning |
|---|---|---|---|
| `GET /expenses?select=expense_id,user_id,spent_on,amount_cents,category,note,created_at` | 404 "Could not find the table" | 401 "permission denied for table expenses" | Table exists with all 7 columns |
| `GET /users?select=monthly_budget_cents` | 400 "column does not exist" | 401 "permission denied for table users" | Budget column exists |
| `GET /expenses?select=does_not_exist` (control) | — | 400 "column expenses.does_not_exist does not exist" | Confirms the API really checks column names, so the 401 above isn't a false pass |

## 2. Signed-out access: PASS

**Run:** 2026-12-04 04:51 UTC, `GET /<table>?select=*&limit=1` with only the publishable key (no sign-in).

| Table | HTTP | Response |
|---|---|---|
| users | 401 | `42501` permission denied for table users |
| housing | 401 | `42501` permission denied for table housing |
| bills | 401 | `42501` permission denied for table bills |
| roommates | 401 | `42501` permission denied for table roommates |
| bill_splits | 401 | `42501` permission denied for table bill_splits |
| expenses | 401 | `42501` permission denied for table expenses |

Signed-out visitors get no data from any table, including the seed data.

**Not tested:** signed-out insert, update and delete requests. They were left out on purpose to avoid writing to the live database. They're covered by check 16 in part 3 and by the missing table permissions shown above.

## 3. Signed-in isolation: not run yet

These checks need a signed-in session. They can't be run with only the publishable key, so they're in **`architecture/rls-test.sql`**.

**How to run:** Supabase → SQL Editor → New query → paste all of `rls-test.sql` → Run.

**How it works:** the test picks two users from `public.users`. With the seed data, A is Maya Chen and B is Jordan Rivera. It then switches to the `authenticated` role with a fake JWT for A, and later for B, the same way a signed-in browser request is handled. Every change it makes is rolled back, so no test data is left behind.

| # | Test | Expected | Actual | Result |
|---|---|---|---|---|
| 1 | A selects from users | sees own 1, others 0 | | |
| 2 | A selects from housing | sees all own, others 0 | | |
| 3 | A selects from bills | sees all own, others 0 | | |
| 4 | A selects from roommates | sees all own, others 0 | | |
| 5 | A selects from bill_splits | sees all own, others 0 | | |
| 6 | A selects from expenses | sees all own, others 0 | | |
| 7 | A inserts own expense (no user_id given) | allowed, owned by A | | |
| 8 | A inserts expense with B's user_id | rejected | | |
| 9 | A updates own expense | 1 row updated | | |
| 10 | A changes own expense's user_id to B | rejected | | |
| 11 | A updates B's users row | 0 rows updated | | |
| 12 | A deletes B's housing | 0 rows deleted | | |
| 13 | A deletes B's users row | 0 rows deleted | | |
| 14 | B selects A's new expense | 0 rows | | |
| 15 | B deletes A's new expense | 0 rows deleted | | |
| 16 | Signed-out selects expenses | permission denied | | |

*Fill in "Actual" and "Result" from the SQL Editor output.*

## 4. App check: not run yet

1. Open http://localhost:3000 in a normal window and sign in as account 1. Set a budget and add an expense.
2. Open a private/incognito window and sign in as account 2, using a different email.
3. **Expected:** account 2 sees no expenses and no budget from account 1. Adding an expense in account 2 doesn't show up in account 1 after a refresh.
4. **Expected:** after signing out, the page shows the sign-in form and no data.

| Step | Expected | Actual | Result |
|---|---|---|---|
| Account 2 sees account 1's expenses? | No | | |
| Account 2 sees account 1's budget? | No | | |
| Account 2's expense appears for account 1? | No | | |
| After sign-out, data is hidden? | Yes | | |
