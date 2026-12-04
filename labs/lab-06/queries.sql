-- =============================================================================
-- Lab 6: five practice queries (Supabase SQL Editor)
-- Tables from architecture/schema.sql, data from architecture/seed.sql.
-- Each query is read-only. Run them one at a time.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. User names grouped under their landlord's name
--
-- Original ask: "Fetch all names from full_name and place them under a header
-- that displays their landlord name."
-- Fix: SQL results have no headers, so this returns one row per landlord with
-- that landlord's tenants listed beside it. full_name is in users and
-- landlord_name is in housing, so the tables are joined on user_id.
-- LEFT JOIN keeps users with no housing; they appear under 'No landlord'.
-- -----------------------------------------------------------------------------
select
  coalesce(h.landlord_name, 'No landlord') as landlord_name,
  string_agg(distinct u.full_name, ', ' order by u.full_name) as tenants
from public.users u
left join public.housing h on h.user_id = u.user_id
group by coalesce(h.landlord_name, 'No landlord')
order by landlord_name;

-- Alternative: one row per person instead of one row per landlord.
-- select h.landlord_name, u.full_name
-- from public.users u
-- join public.housing h on h.user_id = u.user_id
-- order by h.landlord_name, u.full_name;


-- -----------------------------------------------------------------------------
-- 2. Combine amount with due_day from bills
-- Example result: "$725.00 due on day 1 of each month"
-- -----------------------------------------------------------------------------
select
  name,
  '$' || amount || ' due on day ' || due_day || ' of each month' as payment_info
from public.bills
order by due_day;


-- -----------------------------------------------------------------------------
-- 3. Users in alphabetical order by full_name
-- -----------------------------------------------------------------------------
select full_name
from public.users
order by full_name asc;


-- -----------------------------------------------------------------------------
-- 4. Unpaid bill splits, shown as hasnt_paid
--
-- Original ask: "From bill_splits, take any FALSE statements from is_paid to
-- hasnt_paid."
-- Fix: hasnt_paid isn't a column, and values can't be moved into a column that
-- doesn't exist. This finds the rows where is_paid is false and shows them in
-- a column renamed hasnt_paid. Nothing is changed. Roommate and bill names are
-- joined in so you can see who owes what.
-- NOT s.is_paid flips the value, so every returned row shows hasnt_paid = true.
-- -----------------------------------------------------------------------------
select
  r.name          as roommate,
  b.name          as bill,
  s.share_amount,
  not s.is_paid   as hasnt_paid
from public.bill_splits s
join public.roommates r on r.roommate_id = s.roommate_id
join public.bills b     on b.bill_id = s.bill_id
where s.is_paid = false
order by r.name;


-- -----------------------------------------------------------------------------
-- 5. Combine name and category from bills
-- Example result: "Electric (utility)"
-- Tip: || returns NULL if any piece is NULL; concat(...) treats NULL as empty
-- text instead.
-- -----------------------------------------------------------------------------
select name || ' (' || category || ')' as bill_label
from public.bills
order by name;
