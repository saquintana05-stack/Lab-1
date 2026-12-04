-- =============================================================================
-- Row Level Security policies (Supabase)
-- Run after architecture/schema.sql.
--
-- Rule for every table: a signed-in user can SELECT, INSERT, UPDATE and DELETE
-- only the rows where user_id = auth.uid().
--
-- Notes
--   * "to authenticated" means signed-out (anon) requests get no rows at all.
--   * auth.uid() is wrapped in (select ...) so Postgres evaluates it once per
--     query instead of once per row (Supabase's recommended pattern).
--   * UPDATE has both USING (which rows you may change) and WITH CHECK (what
--     the row must look like afterward), so a user can't hand a row to
--     someone else by changing its user_id.
--   * The SQL editor runs as the postgres role, which bypasses RLS, so you
--     will still see every row there. Test policies from the app or the API.
--   * Re-runnable: each policy is dropped first if it already exists.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- users
-- -----------------------------------------------------------------------------
alter table public.users enable row level security;

drop policy if exists "users_select_own" on public.users;
drop policy if exists "users_insert_own" on public.users;
drop policy if exists "users_update_own" on public.users;
drop policy if exists "users_delete_own" on public.users;

create policy "users_select_own" on public.users
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "users_insert_own" on public.users
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "users_update_own" on public.users
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "users_delete_own" on public.users
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- housing
-- -----------------------------------------------------------------------------
alter table public.housing enable row level security;

drop policy if exists "housing_select_own" on public.housing;
drop policy if exists "housing_insert_own" on public.housing;
drop policy if exists "housing_update_own" on public.housing;
drop policy if exists "housing_delete_own" on public.housing;

create policy "housing_select_own" on public.housing
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "housing_insert_own" on public.housing
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "housing_update_own" on public.housing
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "housing_delete_own" on public.housing
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- bills
-- -----------------------------------------------------------------------------
alter table public.bills enable row level security;

drop policy if exists "bills_select_own" on public.bills;
drop policy if exists "bills_insert_own" on public.bills;
drop policy if exists "bills_update_own" on public.bills;
drop policy if exists "bills_delete_own" on public.bills;

create policy "bills_select_own" on public.bills
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "bills_insert_own" on public.bills
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "bills_update_own" on public.bills
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "bills_delete_own" on public.bills
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- roommates
-- -----------------------------------------------------------------------------
alter table public.roommates enable row level security;

drop policy if exists "roommates_select_own" on public.roommates;
drop policy if exists "roommates_insert_own" on public.roommates;
drop policy if exists "roommates_update_own" on public.roommates;
drop policy if exists "roommates_delete_own" on public.roommates;

create policy "roommates_select_own" on public.roommates
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "roommates_insert_own" on public.roommates
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "roommates_update_own" on public.roommates
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "roommates_delete_own" on public.roommates
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- bill_splits
-- -----------------------------------------------------------------------------
alter table public.bill_splits enable row level security;

drop policy if exists "bill_splits_select_own" on public.bill_splits;
drop policy if exists "bill_splits_insert_own" on public.bill_splits;
drop policy if exists "bill_splits_update_own" on public.bill_splits;
drop policy if exists "bill_splits_delete_own" on public.bill_splits;

create policy "bill_splits_select_own" on public.bill_splits
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "bill_splits_insert_own" on public.bill_splits
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "bill_splits_update_own" on public.bill_splits
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "bill_splits_delete_own" on public.bill_splits
  for delete to authenticated
  using (user_id = (select auth.uid()));

commit;
