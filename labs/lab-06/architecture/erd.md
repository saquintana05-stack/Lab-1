# Expense Tracker — Entity Relationship Diagram

## Relationships

| Relationship | Cardinality |
|---|---|
| A **user** has many **housing** records (current and past leases); a housing record belongs to one user | 1 : 0..N |
| A **user** has many **bills**; a bill belongs to one user | 1 : 0..N |
| A **user** has many **roommates**; a roommate record belongs to one user | 1 : 0..N |
| A **housing** record has many **bills** (rent, utilities, internet); a bill belongs to at most one housing record (a phone bill may have none) | 0..1 : 0..N |
| A **housing** record has many **roommates**; a roommate lives in at most one housing record | 0..1 : 0..N |
| A **bill** is split among many **roommates**, and a roommate shares many bills — resolved by the **bill_splits** junction table | N : M |
| A **roommate** may also be an app **user** (optional link) | 0..1 : 0..1 |
| A **user** has many **expenses** (day-to-day spending logged in the app); an expense belongs to one user | 1 : 0..N |
| A **user** is one Supabase Auth account (`users.user_id` = `auth.users.id`) | 1 : 1 |

> Added in `migration-002-app-data.sql` for the Next.js app: the `EXPENSES` table, `users.monthly_budget_cents`, and the link from `users` to Supabase Auth. `password_hash` is now optional because Supabase Auth stores passwords.

> `bill_splits` is not one of the four original entities. It's needed because "roommates split costs" is a many-to-many relationship between bills and roommates, and a relational schema can't store that without a junction table.

## Diagram

```mermaid
erDiagram
    USERS ||--o{ HOUSING : "owns"
    USERS ||--o{ BILLS : "owns"
    USERS ||--o{ ROOMMATES : "owns"
    USERS ||--o{ BILL_SPLITS : "owns"
    HOUSING |o--o{ BILLS : "incurs"
    HOUSING |o--o{ ROOMMATES : "houses"
    BILLS ||--o{ BILL_SPLITS : "is split into"
    ROOMMATES ||--o{ BILL_SPLITS : "owes"
    USERS |o--o| ROOMMATES : "may be linked as"
    USERS ||--o{ EXPENSES : "owns"

    USERS {
        int user_id PK "= auth.users.id"
        varchar email UK "max 255"
        varchar password_hash "nullable, Supabase Auth stores passwords"
        varchar full_name "max 100"
        varchar school "max 150, nullable"
        bigint monthly_budget_cents "nullable = no budget"
        timestamp created_at
    }

    EXPENSES {
        int expense_id PK
        int user_id FK "owner -> USERS"
        date spent_on
        int amount_cents "1 to 100000000"
        varchar category "Food, Transport, Housing, School, Entertainment, Health, Other"
        varchar note "max 80"
        timestamp created_at
    }

    HOUSING {
        int housing_id PK
        int user_id FK "owner -> USERS"
        varchar name "e.g. Dorm 3B, max 100"
        varchar street "max 200"
        varchar city "max 100"
        char state "2 chars"
        varchar zip "max 10"
        decimal monthly_rent "10,2"
        date lease_start
        date lease_end "nullable"
        varchar landlord_name "max 100, nullable"
        varchar landlord_phone "max 20, nullable"
    }

    BILLS {
        int bill_id PK
        int user_id FK "owner -> USERS"
        int housing_id FK "nullable -> HOUSING"
        varchar name "e.g. Electric, max 100"
        varchar category "rent, utility, internet, phone, other"
        decimal amount "10,2"
        smallint due_day "1-31, day of month"
        boolean is_recurring "default true (monthly)"
        date start_date
        date end_date "nullable"
    }

    ROOMMATES {
        int roommate_id PK
        int user_id FK "owner -> USERS"
        int housing_id FK "nullable -> HOUSING"
        int linked_user_id FK "nullable -> USERS, if roommate also uses app"
        varchar name "max 100"
        varchar email "max 255, nullable"
        varchar phone "max 20, nullable"
        date move_in_date "nullable"
    }

    BILL_SPLITS {
        int split_id PK
        int user_id FK "owner -> USERS"
        int bill_id FK "-> BILLS, UK with roommate_id"
        int roommate_id FK "-> ROOMMATES, UK with bill_id"
        decimal share_amount "10,2"
        boolean is_paid "default false"
        date paid_date "nullable"
    }
```

## Normalization Review

### First Normal Form (1NF) — atomic values, no repeating groups
**Passes.** Each column holds one value, and each table has a primary key.
- Roommates are stored one per row instead of a comma-separated list like `roommate_names` on `housing` or `bills`. That list is the most common 1NF violation in this kind of app.
- `phone` and `email` are single-valued. If a roommate needs several phone numbers, move them into a child table instead of adding `phone2` and `phone3` columns.

### Second Normal Form (2NF) — no partial dependency on part of a composite key
**Passes.** Every table uses a single-column surrogate PK, so partial dependencies on that key can't happen.
- `bill_splits` also has a natural composite key `(bill_id, roommate_id)`. `share_amount`, `is_paid` and `paid_date` depend on the whole pair, so it's fine. Copying `roommate.name` or `bill.amount` into `bill_splits` would break 2NF, because each depends on only half of the key.

### Third Normal Form (3NF) — no transitive dependencies between non-key columns
**Has problems:**

1. **`housing`: `zip → city, state`.** City and state are determined by the zip code, not by `housing_id`. This is a textbook transitive dependency. *Fix:* add a `zip_codes(zip PK, city, state)` lookup table, or accept it as a common, deliberate denormalization for addresses.
2. **`housing`: `landlord_name → landlord_phone`.** If two housing rows share a landlord, the phone number is stored twice and can drift out of sync. *Fix:* add a `landlords(landlord_id PK, user_id FK, name, phone)` table and reference it from `housing.landlord_id`.
3. **`user_id` on child tables is transitively dependent.** In `bill_splits`, `split_id → bill_id → user_id`, so `user_id` can already be derived through the bill. The same applies to `bills.user_id` when `housing_id` is set. This comes directly from the requirement that every table has `user_id`. *Fix / mitigation:* keep it, because it makes per-user queries and row-level security simple, but enforce consistency. Either use composite foreign keys (for example, `bill_splits(bill_id, user_id) → bills(bill_id, user_id)`) or add a check that the child's `user_id` matches the parent's, so a split can never belong to a different user than its bill.
4. **`housing.monthly_rent` vs. a rent row in `bills`.** If rent is also recorded as a bill with `category = 'rent'`, the same fact is stored in two places. *Fix:* pick one. The simplest is to drop `monthly_rent` and treat rent as a bill linked to the housing record.
5. **`bill_splits.share_amount` may be derived.** For even splits it equals `bills.amount / number_of_splits`. Storing it is fine for uneven splits, but changing `bills.amount` won't update it. *Fix:* store a `share_percent` (or compute even splits at query time) and calculate the amount from it.

### Other design issues (not strictly normal-form violations)
- **Monthly bills vs. paid status.** `bills` describes a recurring obligation, but `bill_splits.is_paid` holds only one paid flag. That flag can't show that March was paid and April wasn't. *Fix:* add a `bill_occurrences(occurrence_id, user_id, bill_id, period_month, amount_due)` table, and move `is_paid` and `paid_date` to splits or payments for each occurrence.
- **Duplicate roommate data across users.** If Alice and Bob both use the app and list each other as roommates, each owns a separate `roommates` row. This is intended, since rows are user-owned, but `linked_user_id` should be used to connect them so contact info isn't maintained twice.
- **`category` is free text.** Typos like "utility" vs. "utilities" will break reports. Use a CHECK constraint or enum, or a `bill_categories` lookup table.
- **`roommates.housing_id`** allows only one current residence. If housing history matters, use a `roommate_housing` junction table with dates.
