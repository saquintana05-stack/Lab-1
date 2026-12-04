-- =============================================================================
-- RLS test: can a signed-in user touch only their own rows?
--
-- Paste the whole file into Supabase → SQL Editor and click Run.
-- It acts as two different users from public.users (user A and user B) by
-- switching to the `authenticated` role with a fake JWT, exactly like a
-- signed-in browser request. Every change it makes is rolled back at the end,
-- so it leaves no data behind. It needs at least two users (seed.sql has 5).
--
-- Output: one row per check with PASS or FAIL.
-- =============================================================================

create or replace function pg_temp.rls_test()
returns table (n int, test text, expected text, actual text, result text)
language plpgsql
as $$
declare
  a uuid;
  b uuid;
  t text;
  tables text[] := array['users', 'housing', 'bills', 'roommates', 'bill_splits', 'expenses'];
  true_own int; true_other int; vis_own int; vis_other int;
  cnt int;
  new_id uuid;
  new_owner uuid;
  tests text[] := '{}';
  exps  text[] := '{}';
  acts  text[] := '{}';
  oks   boolean[] := '{}';
  i int;
begin
  -- A = the user with the most housing rows (Maya in seed.sql), B = another user.
  select u.user_id into a from public.users u
    order by (select count(*) from public.housing h where h.user_id = u.user_id) desc, u.created_at
    limit 1;
  select u.user_id into b from public.users u where u.user_id <> a order by u.created_at limit 1;
  if a is null or b is null then
    raise exception 'Need at least two rows in public.users (run seed.sql) to run this test.';
  end if;

  begin  -- everything in this block is rolled back at the end
    -- 1-6. SELECT: A sees all of A's rows and none of anyone else's -----------
    foreach t in array tables loop
      execute format('select count(*) filter (where user_id = $1), count(*) filter (where user_id <> $1) from public.%I', t)
        using a into true_own, true_other;                                -- real counts (admin, bypasses RLS)

      perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      execute format('select count(*) filter (where user_id = $1), count(*) filter (where user_id <> $1) from public.%I', t)
        using a into vis_own, vis_other;                                  -- what A can see
      execute 'reset role';

      tests := tests || format('A selects from %s', t);
      exps  := exps  || format('sees own %s, others 0 (of %s)', true_own, true_other);
      acts  := acts  || format('sees own %s, others %s', vis_own, vis_other);
      oks   := oks   || (vis_own = true_own and vis_other = 0);
    end loop;

    -- From here on, act as user A.
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';

    -- 7. INSERT own expense (user_id filled in by default auth.uid()) ---------
    begin
      insert into public.expenses (spent_on, amount_cents, category, note)
        values (current_date, 1234, 'Food', 'rls-test')
        returning expense_id, user_id into new_id, new_owner;
      tests := tests || 'A inserts own expense'::text;
      exps  := exps  || 'allowed, owned by A'::text;
      acts  := acts  || case when new_owner = a then 'allowed, owned by A' else 'allowed, owned by someone else' end;
      oks   := oks   || (new_owner = a);
    exception when others then
      tests := tests || 'A inserts own expense'::text;
      exps  := exps  || 'allowed, owned by A'::text;
      acts  := acts  || ('error: ' || sqlerrm);
      oks   := oks   || false;
    end;

    -- 8. INSERT an expense for B ---------------------------------------------
    begin
      insert into public.expenses (user_id, spent_on, amount_cents, category, note)
        values (b, current_date, 500, 'Food', 'rls-test');
      tests := tests || 'A inserts expense with B''s user_id'::text;
      exps  := exps  || 'rejected'::text;
      acts  := acts  || 'inserted'::text;
      oks   := oks   || false;
    exception when insufficient_privilege then
      tests := tests || 'A inserts expense with B''s user_id'::text;
      exps  := exps  || 'rejected'::text;
      acts  := acts  || ('rejected: ' || sqlerrm);
      oks   := oks   || true;
    end;

    -- 9. UPDATE own expense --------------------------------------------------
    update public.expenses set note = 'rls-test edited' where expense_id = new_id;
    get diagnostics cnt = row_count;
    tests := tests || 'A updates own expense'::text;
    exps  := exps  || '1 row updated'::text;
    acts  := acts  || format('%s row(s) updated', cnt);
    oks   := oks   || (cnt = 1);

    -- 10. UPDATE own expense to belong to B ----------------------------------
    begin
      update public.expenses set user_id = b where expense_id = new_id;
      get diagnostics cnt = row_count;
      tests := tests || 'A gives own expense to B (user_id = B)'::text;
      exps  := exps  || 'rejected'::text;
      acts  := acts  || format('%s row(s) updated', cnt);
      oks   := oks   || (new_id is not null and cnt = 0);
    exception when insufficient_privilege then
      tests := tests || 'A gives own expense to B (user_id = B)'::text;
      exps  := exps  || 'rejected'::text;
      acts  := acts  || ('rejected: ' || sqlerrm);
      oks   := oks   || true;
    end;

    -- 11. UPDATE B's profile -------------------------------------------------
    update public.users set full_name = 'hacked' where user_id = b;
    get diagnostics cnt = row_count;
    tests := tests || 'A updates B''s users row'::text;
    exps  := exps  || '0 rows updated'::text;
    acts  := acts  || format('%s row(s) updated', cnt);
    oks   := oks   || (cnt = 0);

    -- 12. DELETE B's housing -------------------------------------------------
    delete from public.housing where user_id = b;
    get diagnostics cnt = row_count;
    tests := tests || 'A deletes B''s housing'::text;
    exps  := exps  || '0 rows deleted'::text;
    acts  := acts  || format('%s row(s) deleted', cnt);
    oks   := oks   || (cnt = 0);

    -- 13. DELETE B's profile -------------------------------------------------
    delete from public.users where user_id = b;
    get diagnostics cnt = row_count;
    tests := tests || 'A deletes B''s users row'::text;
    exps  := exps  || '0 rows deleted'::text;
    acts  := acts  || format('%s row(s) deleted', cnt);
    oks   := oks   || (cnt = 0);

    -- 14. B can't see the expense A just added -------------------------------
    perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
    select count(*) into cnt from public.expenses where expense_id = new_id;
    tests := tests || 'B selects A''s new expense'::text;
    exps  := exps  || '0 rows'::text;
    acts  := acts  || format('%s row(s)', cnt);
    oks   := oks   || (new_id is not null and cnt = 0);

    -- 15. B can't delete A's expense -----------------------------------------
    delete from public.expenses where expense_id = new_id;
    get diagnostics cnt = row_count;
    tests := tests || 'B deletes A''s new expense'::text;
    exps  := exps  || '0 rows deleted'::text;
    acts  := acts  || format('%s row(s) deleted', cnt);
    oks   := oks   || (new_id is not null and cnt = 0);

    -- 16. Signed-out (anon) can't read -----------------------------------------
    execute 'reset role';
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    begin
      select count(*) into cnt from public.expenses;
      tests := tests || 'signed-out selects expenses'::text;
      exps  := exps  || 'permission denied'::text;
      acts  := acts  || format('allowed, %s row(s)', cnt);
      oks   := oks   || false;
    exception when insufficient_privilege then
      tests := tests || 'signed-out selects expenses'::text;
      exps  := exps  || 'permission denied'::text;
      acts  := acts  || ('denied: ' || sqlerrm);
      oks   := oks   || true;
    end;
    execute 'reset role';

    raise exception using errcode = 'P0001', message = 'rls_test_rollback';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'rls_test_rollback' then raise; end if;  -- undo every change above
  end;

  for i in 1 .. coalesce(array_length(tests, 1), 0) loop
    n := i; test := tests[i]; expected := exps[i]; actual := acts[i];
    result := case when oks[i] then 'PASS' else 'FAIL' end;
    return next;
  end loop;
end;
$$;

select * from pg_temp.rls_test();
