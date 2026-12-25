-- Run with: supabase test db
-- Verifies that every Pod-scoped table has RLS enabled with at least one
-- policy, and that a fresh table with RLS enabled and NO policy denies all
-- access (the safe-failure assumption every other policy in this repo
-- relies on). See /docs/decisions.md.

begin;
select plan(3);

-- 1. EVERY table in the public schema has row level security enabled --
-- including ones added later, so a new table that forgets RLS fails here.
select is(
  (
    select coalesce(string_agg(relname, ', '), '')
    from pg_class
    where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity
  ),
  '',
  'every public table has RLS enabled (lists any that do not)'
);

-- 2. Every one of those tables has at least one policy attached.
select is(
  (
    select count(distinct tablename)
    from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles','pods','pod_members','pod_invites','pod_streaks','pod_keys',
                        'pod_streak_completions','pod_expedition_sessions',
                        'pod_expedition_contributions','chat_messages','chat_reads')
  ),
  11::bigint,
  'all Pod-scoped tables have at least one RLS policy'
);

-- 3. RLS + zero policies = zero rows returned, proven on a scratch table.
create table rls_default_deny_scratch (id int);
insert into rls_default_deny_scratch values (1), (2);
alter table rls_default_deny_scratch enable row level security;

set role authenticated;
select is(
  (select count(*) from rls_default_deny_scratch),
  0::bigint,
  'a table with RLS enabled and no policy denies all reads by default'
);
reset role;

select * from finish();
rollback;
