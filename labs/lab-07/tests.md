# Lab 7: Automated acceptance tests

The tests are for the expense tracker app in Lab 4, because that app has `specs/user-stories.md`
and an `app/` folder with Vitest set up.

- Stories: [`labs/lab-04/specs/user-stories.md`](../lab-04/specs/user-stories.md)
- Tests: [`labs/lab-04/app/src/components/AddExpenseForm.test.tsx`](../lab-04/app/src/components/AddExpenseForm.test.tsx),
  next to the code they test ([`AddExpenseForm.tsx`](../lab-04/app/src/components/AddExpenseForm.tsx))

## Acceptance criteria tested

`user-stories.md` has one story, S1, with this criterion:

> WHEN the student clicks "Add expense" on the Add Expense button THE SYSTEM SHALL record the
> date and amount and show the category it falls under.

I split it into its three parts, and added three tests for things going wrong:

| Test | Checks |
|---|---|
| S1: records the date the student picked | the date is saved and shown |
| S1: records the amount exactly, in cents | `31.20` is saved as 3120 cents and shown as $31.20 |
| S1: shows the category the expense falls under | the category is saved and shown in the message |
| S1: rejects an empty amount | **goes wrong:** nothing is saved, the amount field shows an error |
| S1: rejects an expense with no category chosen, and keeps what was typed | **goes wrong:** nothing is saved, the typed amount stays |
| S1: rejects an expense with no date | **goes wrong:** nothing is saved, "Enter a valid date." is shown |

Each test fills in the real form, clicks "Add expense", and checks what was saved.

## Running them

```
cd labs/lab-04/app
npm ci
npm test
```

## Output

```
 RUN  v5.1.1 labs/lab-04/app

 ✓ src/components/AddExpenseForm.test.tsx > S1: record an expense > S1: records the date the student picked 446ms
 ✓ src/components/AddExpenseForm.test.tsx > S1: record an expense > S1: records the amount exactly, in cents 179ms
 ✓ src/components/AddExpenseForm.test.tsx > S1: record an expense > S1: shows the category the expense falls under 149ms
 ✓ src/components/AddExpenseForm.test.tsx > S1: record an expense > S1: rejects an empty amount 112ms
 ✓ src/components/AddExpenseForm.test.tsx > S1: record an expense > S1: rejects an expense with no category chosen, and keeps what was typed 167ms
 ✓ src/components/AddExpenseForm.test.tsx > S1: record an expense > S1: rejects an expense with no date 152ms

 Test Files  1 passed (1)
      Tests  6 passed (6)
```

The full suite (`npm test`) also passes: 50 tests in 7 files.
