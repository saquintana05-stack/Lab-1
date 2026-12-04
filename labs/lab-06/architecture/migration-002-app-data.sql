-- =============================================================================
-- Migration 002: tables the Next.js app (app/) needs
-- Run after schema.sql (and policies.sql). Safe on a database that already has
-- seed.sql loaded.
--
--   1. Link public.users to Supabase Auth: users.user_id = auth.users.id,
--      created automatically by a trigger when someone signs in the first time.
--      Supabase Auth stores the password, so users.password_hash becomes optional.
--   2. users.monthly_budget_cents: the app's one monthly budget per user.
--   3. public.expenses: the app's expense log (replaces v1's localStorage),
--      with the same RLS rule as every other table: user_id = auth.uid().
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. users <-> auth.users
-- -----------------------------------------------------------------------------
alter table public.users alter column user_id drop default;
alter table public.users alter column password_hash drop not null;

-- NOT VALID: enforced for every new row, but the fake seed.sql users (which
-- have no Supabase Auth account) are not checked and stay in place.
alter table public.users
  add constraint users_auth_fk foreign key (user_id)
  references auth.users (id) on delete cascade not valid;

-- Create the public.users row the first time someone signs in.
-- security definer: runs as the function owner so it can write past RLS.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (user_id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1))
  )
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Anyone who signed up before this migration also gets a users row.
insert into public.users (user_id, email, full_name)
select id, email, split_part(email, '@', 1)
from auth.users
where email is not null
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- 2. monthly budget (null = no budget set)
-- -----------------------------------------------------------------------------
alter table public.users
  add column if not exists monthly_budget_cents bigint
  constraint users_budget_nonnegative check (monthly_budget_cents >= 0);

-- -----------------------------------------------------------------------------
-- 3. expenses
-- -----------------------------------------------------------------------------
create table if not exists public.expenses (
    expense_id    uuid         primary key default gen_random_uuid(),
    user_id       uuid         not null default auth.uid()
                               references public.users (user_id) on delete cascade,
    spent_on      date         not null,
    amount_cents  integer      not null,
    category      varchar(20)  not null,
    note          varchar(80)  not null default '',
    created_at    timestamptz  not null default now(),

    constraint expenses_amount_range  check (amount_cents > 0 and amount_cents <= 100000000),
    constraint expenses_category_valid check (category in
      ('Food', 'Transport', 'Housing', 'School', 'Entertainment', 'Health', 'Other'))
);

create index if not exists expenses_user_spent_idx
  on public.expenses (user_id, spent_on desc, created_at desc);

alter table public.expenses enable row level security;

drop policy if exists "expenses_select_own" on public.expenses;
drop policy if exists "expenses_insert_own" on public.expenses;
drop policy if exists "expenses_update_own" on public.expenses;
drop policy if exists "expenses_delete_own" on public.expenses;

create policy "expenses_select_own" on public.expenses
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "expenses_insert_own" on public.expenses
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "expenses_update_own" on public.expenses
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "expenses_delete_own" on public.expenses
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- 4. table privileges
-- RLS policies only filter rows; the role also needs permission on the table.
-- Some projects don't grant this by default. Signed-in users only — signed-out
-- (anon) requests get nothing.
-- -----------------------------------------------------------------------------
grant select, insert, update, delete
  on public.users, public.housing, public.bills, public.roommates, public.bill_splits, public.expenses
  to authenticated;

commit;
