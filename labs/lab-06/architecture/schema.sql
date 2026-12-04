-- =============================================================================
-- Expense Tracker schema (Supabase Postgres)
-- Source design: architecture/erd.md
--
-- Conventions
--   * uuid primary keys default to gen_random_uuid() (built into Postgres 13+).
--   * Every table has user_id -> users(user_id): the user who owns the row.
--   * Composite foreign keys on (id, user_id) guarantee a child row is owned by
--     the same user as its parent (fix for 3NF issue #3 in erd.md).
--   * Deleting a user deletes everything they own (ON DELETE CASCADE).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- users
-- -----------------------------------------------------------------------------
create table public.users (
    user_id        uuid         primary key default gen_random_uuid(),
    email          varchar(255) not null unique,
    password_hash  text         not null,
    full_name      varchar(100) not null,
    school         varchar(150),
    created_at     timestamptz  not null default now(),

    constraint users_email_format check (email like '%_@_%._%')
);

-- -----------------------------------------------------------------------------
-- housing
-- -----------------------------------------------------------------------------
create table public.housing (
    housing_id      uuid          primary key default gen_random_uuid(),
    user_id         uuid          not null references public.users (user_id) on delete cascade,
    name            varchar(100)  not null,
    street          varchar(200)  not null,
    city            varchar(100)  not null,
    state           char(2)       not null,
    zip             varchar(10)   not null,
    monthly_rent    numeric(10,2) not null,
    lease_start     date          not null,
    lease_end       date,
    landlord_name   varchar(100),
    landlord_phone  varchar(20),
    created_at      timestamptz   not null default now(),

    constraint housing_rent_nonnegative check (monthly_rent >= 0),
    constraint housing_lease_dates      check (lease_end is null or lease_end >= lease_start),
    constraint housing_id_user_unique   unique (housing_id, user_id)   -- target for composite FKs
);

create index housing_user_id_idx on public.housing (user_id);

-- -----------------------------------------------------------------------------
-- bills (monthly obligations)
-- -----------------------------------------------------------------------------
create table public.bills (
    bill_id       uuid          primary key default gen_random_uuid(),
    user_id       uuid          not null references public.users (user_id) on delete cascade,
    housing_id    uuid,
    name          varchar(100)  not null,
    category      varchar(20)   not null,
    amount        numeric(10,2) not null,
    due_day       smallint      not null,
    is_recurring  boolean       not null default true,
    start_date    date          not null,
    end_date      date,
    created_at    timestamptz   not null default now(),

    constraint bills_category_valid   check (category in ('rent', 'utility', 'internet', 'phone', 'other')),
    constraint bills_amount_positive  check (amount >= 0),
    constraint bills_due_day_range    check (due_day between 1 and 31),
    constraint bills_dates            check (end_date is null or end_date >= start_date),
    constraint bills_id_user_unique   unique (bill_id, user_id),

    -- housing_id is optional; when set, the housing row must belong to the same user.
    -- If the housing row is deleted, unlink the bill (clearing only housing_id).
    constraint bills_housing_fk foreign key (housing_id, user_id)
        references public.housing (housing_id, user_id)
        on delete set null (housing_id)
);

create index bills_user_id_idx    on public.bills (user_id);
create index bills_housing_id_idx on public.bills (housing_id);

-- -----------------------------------------------------------------------------
-- roommates
-- -----------------------------------------------------------------------------
create table public.roommates (
    roommate_id     uuid         primary key default gen_random_uuid(),
    user_id         uuid         not null references public.users (user_id) on delete cascade,
    housing_id      uuid,
    linked_user_id  uuid         references public.users (user_id) on delete set null,
    name            varchar(100) not null,
    email           varchar(255),
    phone           varchar(20),
    move_in_date    date,
    created_at      timestamptz  not null default now(),

    constraint roommates_not_self          check (linked_user_id is null or linked_user_id <> user_id),
    constraint roommates_id_user_unique    unique (roommate_id, user_id),
    constraint roommates_housing_fk foreign key (housing_id, user_id)
        references public.housing (housing_id, user_id)
        on delete set null (housing_id)
);

create index roommates_user_id_idx        on public.roommates (user_id);
create index roommates_housing_id_idx     on public.roommates (housing_id);
create index roommates_linked_user_id_idx on public.roommates (linked_user_id);

-- -----------------------------------------------------------------------------
-- bill_splits (junction: which roommate owes what share of which bill)
-- -----------------------------------------------------------------------------
create table public.bill_splits (
    split_id      uuid          primary key default gen_random_uuid(),
    user_id       uuid          not null references public.users (user_id) on delete cascade,
    bill_id       uuid          not null,
    roommate_id   uuid          not null,
    share_amount  numeric(10,2) not null,
    is_paid       boolean       not null default false,
    paid_date     date,
    created_at    timestamptz   not null default now(),

    constraint bill_splits_share_nonnegative check (share_amount >= 0),
    constraint bill_splits_paid_consistent   check (is_paid or paid_date is null),
    constraint bill_splits_bill_roommate_uk  unique (bill_id, roommate_id),

    constraint bill_splits_bill_fk foreign key (bill_id, user_id)
        references public.bills (bill_id, user_id) on delete cascade,
    constraint bill_splits_roommate_fk foreign key (roommate_id, user_id)
        references public.roommates (roommate_id, user_id) on delete cascade
);

create index bill_splits_user_id_idx     on public.bill_splits (user_id);
create index bill_splits_roommate_id_idx on public.bill_splits (roommate_id);
-- (bill_id is covered by the leading column of bill_splits_bill_roommate_uk)

commit;
