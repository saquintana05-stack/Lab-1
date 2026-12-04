-- =============================================================================
-- Expense Tracker seed data (fake). Run after architecture/schema.sql.
--
-- Fixed UUIDs are used so foreign keys line up and the script is readable:
--   users       1111...   housing   2222...   bills   3333...
--   roommates   4444...   bill_splits 5555...
-- password_hash values are placeholders, not real hashes of real passwords.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- users (5)
-- -----------------------------------------------------------------------------
insert into public.users (user_id, email, password_hash, full_name, school, created_at) values
  ('11111111-1111-4111-8111-000000000001', 'maya.chen@example.edu',     '$2b$12$seedseedseedseedseedseOq1Wm9xY0cJ3rT6uV8wZ2aB4dE6fG8h', 'Maya Chen',     'Riverside State University', '2026-08-20 09:15:00-07'),
  ('11111111-1111-4111-8111-000000000002', 'jordan.rivera@example.edu', '$2b$12$seedseedseedseedseedseKp3Xn7vB1dF5hJ9lM2qR4tW6yA8cE0g', 'Jordan Rivera', 'Riverside State University', '2026-08-22 14:02:00-07'),
  ('11111111-1111-4111-8111-000000000003', 'priya.patel@example.edu',   '$2b$12$seedseedseedseedseedseLr5Yo9wC3eG7iK1mN4pS6uX8zB0dF2h', 'Priya Patel',   'Lakeview College',           '2026-09-01 11:40:00-07'),
  ('11111111-1111-4111-8111-000000000004', 'ethan.brooks@example.edu',  '$2b$12$seedseedseedseedseedseMs7Zp1xD5fH9jL3nO6qT8vY0aC2eG4i', 'Ethan Brooks',  'Lakeview College',           '2026-09-03 19:25:00-07'),
  ('11111111-1111-4111-8111-000000000005', 'sofia.alvarez@example.edu', '$2b$12$seedseedseedseedseedseNt9Aq3yE7gI1kM5oP8rU0wZ2bD4fH6j', 'Sofia Alvarez', null,                         '2026-10-12 08:05:00-07');

-- -----------------------------------------------------------------------------
-- housing (5)  — Sofia has no housing yet (shows the 0..N side)
-- -----------------------------------------------------------------------------
insert into public.housing (housing_id, user_id, name, street, city, state, zip, monthly_rent, lease_start, lease_end, landlord_name, landlord_phone) values
  -- Maya: current apartment + last year's dorm
  ('22222222-2222-4222-8222-000000000001', '11111111-1111-4111-8111-000000000001', 'Maple Court Apt 4B', '1420 N Maple St Apt 4B', 'Spokane', 'WA', '99201', 725.00, '2026-08-15', '2027-07-31', 'Cedar Property Mgmt', '509-555-0142'),
  ('22222222-2222-4222-8222-000000000002', '11111111-1111-4111-8111-000000000001', 'Ridgeview Hall 212',  '300 E Ridgeview Ave',    'Spokane', 'WA', '99202', 610.00, '2025-08-25', '2026-05-15', null,                  null),
  -- Jordan: same apartment as Maya, tracked separately in Jordan's own account
  ('22222222-2222-4222-8222-000000000003', '11111111-1111-4111-8111-000000000002', 'Maple Court Apt 4B', '1420 N Maple St Apt 4B', 'Spokane', 'WA', '99201', 725.00, '2026-08-15', '2027-07-31', 'Cedar Property Mgmt', '509-555-0142'),
  -- Priya
  ('22222222-2222-4222-8222-000000000004', '11111111-1111-4111-8111-000000000003', 'Sharp Ave Duplex',    '815 E Sharp Ave Unit A', 'Spokane', 'WA', '99202', 550.00, '2026-06-01', '2027-05-31', 'Dana Whitfield',      '509-555-0187'),
  -- Ethan
  ('22222222-2222-4222-8222-000000000005', '11111111-1111-4111-8111-000000000004', 'Boone St Apartments', '1102 W Boone Ave Apt 2', 'Spokane', 'WA', '99201', 680.00, '2026-09-01', null,         'Northgate Rentals',   '509-555-0123');

-- -----------------------------------------------------------------------------
-- bills (5)
-- -----------------------------------------------------------------------------
insert into public.bills (bill_id, user_id, housing_id, name, category, amount, due_day, is_recurring, start_date, end_date) values
  ('33333333-3333-4333-8333-000000000001', '11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000001', 'Rent - Maple Court', 'rent',     725.00,  1, true, '2026-09-01', '2027-07-31'),
  ('33333333-3333-4333-8333-000000000002', '11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000001', 'Electric',           'utility',   96.39, 15, true, '2026-09-01', null),
  ('33333333-3333-4333-8333-000000000003', '11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000001', 'Home Internet',      'internet',  65.00, 20, true, '2026-09-01', null),
  ('33333333-3333-4333-8333-000000000004', '11111111-1111-4111-8111-000000000001', null,                                   'Phone Plan',         'phone',     45.00,  8, true, '2026-08-08', null),
  ('33333333-3333-4333-8333-000000000005', '11111111-1111-4111-8111-000000000003', '22222222-2222-4222-8222-000000000004', 'Water & Sewer',      'utility',   58.20, 10, true, '2026-06-10', null);

-- -----------------------------------------------------------------------------
-- roommates (5)
-- -----------------------------------------------------------------------------
insert into public.roommates (roommate_id, user_id, housing_id, linked_user_id, name, email, phone, move_in_date) values
  -- Maya's roommates at Maple Court (Jordan also uses the app)
  ('44444444-4444-4444-8444-000000000001', '11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000001', '11111111-1111-4111-8111-000000000002', 'Jordan Rivera', 'jordan.rivera@example.edu', '509-555-0161', '2026-08-15'),
  ('44444444-4444-4444-8444-000000000002', '11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000001', null,                                   'Liam O''Connor', 'liam.oconnor@example.edu', '509-555-0178', '2026-08-18'),
  -- Jordan's view of the same household
  ('44444444-4444-4444-8444-000000000003', '11111111-1111-4111-8111-000000000002', '22222222-2222-4222-8222-000000000003', '11111111-1111-4111-8111-000000000001', 'Maya Chen',     'maya.chen@example.edu',     '509-555-0135', '2026-08-15'),
  -- Priya's roommate
  ('44444444-4444-4444-8444-000000000004', '11111111-1111-4111-8111-000000000003', '22222222-2222-4222-8222-000000000004', null,                                   'Ava Nguyen',    'ava.nguyen@example.edu',    '509-555-0194', '2026-06-01'),
  -- Ethan's roommate
  ('44444444-4444-4444-8444-000000000005', '11111111-1111-4111-8111-000000000004', '22222222-2222-4222-8222-000000000005', null,                                   'Noah Kim',      null,                        '509-555-0110', '2026-09-01');

-- -----------------------------------------------------------------------------
-- bill_splits (5)  — each split's user_id matches its bill's and roommate's owner
-- -----------------------------------------------------------------------------
insert into public.bill_splits (split_id, user_id, bill_id, roommate_id, share_amount, is_paid, paid_date) values
  -- Electric $96.39 split three ways (Maya keeps her own third)
  ('55555555-5555-4555-8555-000000000001', '11111111-1111-4111-8111-000000000001', '33333333-3333-4333-8333-000000000002', '44444444-4444-4444-8444-000000000001', 32.13, true,  '2026-11-14'),
  ('55555555-5555-4555-8555-000000000002', '11111111-1111-4111-8111-000000000001', '33333333-3333-4333-8333-000000000002', '44444444-4444-4444-8444-000000000002', 32.13, false, null),
  -- Internet $65.00 split three ways
  ('55555555-5555-4555-8555-000000000003', '11111111-1111-4111-8111-000000000001', '33333333-3333-4333-8333-000000000003', '44444444-4444-4444-8444-000000000001', 21.67, true,  '2026-11-19'),
  ('55555555-5555-4555-8555-000000000004', '11111111-1111-4111-8111-000000000001', '33333333-3333-4333-8333-000000000003', '44444444-4444-4444-8444-000000000002', 21.67, false, null),
  -- Priya's water bill split with Ava
  ('55555555-5555-4555-8555-000000000005', '11111111-1111-4111-8111-000000000003', '33333333-3333-4333-8333-000000000005', '44444444-4444-4444-8444-000000000004', 29.10, false, null);

commit;
