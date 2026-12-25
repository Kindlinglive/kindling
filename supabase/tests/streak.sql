-- Run with: supabase test db   (hosted: see /docs/setup.md, "RLS/pgTAP suite")
-- Dual-key streak rules from migration 0005, with the clock pinned.
-- The cross-midnight case is the one most likely to hide a silent bug.

begin;
select plan(20);

-- Fixtures: a Couple Pod (A in London, B in New York) and a Trio Pod.
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'streak-a@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b1', 'streak-b@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c1', 'streak-c@test.local', 'authenticated', 'authenticated');

insert into public.profiles (id, display_name, timezone) values
  ('00000000-0000-0000-0000-0000000000a1', 'A', 'Europe/London'),
  ('00000000-0000-0000-0000-0000000000b1', 'B', 'America/New_York'),
  ('00000000-0000-0000-0000-0000000000c1', 'C', 'Asia/Tokyo');

insert into public.pods (id, structure) values
  ('00000000-0000-0000-0000-00000000cafe', 'couple'),
  ('00000000-0000-0000-0000-00000000beef', 'trio');
insert into public.pod_members (pod_id, user_id) values
  ('00000000-0000-0000-0000-00000000cafe', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-00000000cafe', '00000000-0000-0000-0000-0000000000b1'),
  ('00000000-0000-0000-0000-00000000beef', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-00000000beef', '00000000-0000-0000-0000-0000000000b1'),
  ('00000000-0000-0000-0000-00000000beef', '00000000-0000-0000-0000-0000000000c1');
insert into public.pod_streaks (pod_id) values
  ('00000000-0000-0000-0000-00000000cafe'),
  ('00000000-0000-0000-0000-00000000beef');

-- ---------------------------------------------------------------------------
-- 1. Cross-midnight: A at 23:00 London Mon, B at 01:00 UTC Tue (= 20:00 Mon NY).
-- ---------------------------------------------------------------------------
select is(public._member_local_date('00000000-0000-0000-0000-0000000000a1', '2026-01-05 23:00Z'),
          date '2026-01-05', 'A (London) at 23:00Z Mon is still Monday');
select is(public._member_local_date('00000000-0000-0000-0000-0000000000b1', '2026-01-06 01:00Z'),
          date '2026-01-05', 'B (New York) at 01:00Z Tue is still Monday locally');
select is(public._member_local_date('00000000-0000-0000-0000-0000000000b1', '2026-01-06 06:00Z'),
          date '2026-01-06', 'B at 06:00Z Tue (01:00 NY) is Tuesday locally');

select public._record_completion('00000000-0000-0000-0000-00000000cafe', '00000000-0000-0000-0000-0000000000a1',
  public._member_local_date('00000000-0000-0000-0000-0000000000a1', '2026-01-05 23:00Z'), 'expedition', null);
select is((select current_streak from public.pod_streaks where pod_id = '00000000-0000-0000-0000-00000000cafe'),
          0, 'one key is not enough: no increment');

select public._record_completion('00000000-0000-0000-0000-00000000cafe', '00000000-0000-0000-0000-0000000000b1',
  public._member_local_date('00000000-0000-0000-0000-0000000000b1', '2026-01-06 01:00Z'), 'expedition', null);
select is((select current_streak from public.pod_streaks where pod_id = '00000000-0000-0000-0000-00000000cafe'),
          1, 'cross-midnight: both keys for local Monday -> streak 1');
select is((select last_incremented_at from public.pod_streaks where pod_id = '00000000-0000-0000-0000-00000000cafe'),
          date '2026-01-05', 'the counted day is the local Monday, not UTC Tuesday');

-- Idempotent: the same key again changes nothing.
select public._record_completion('00000000-0000-0000-0000-00000000cafe', '00000000-0000-0000-0000-0000000000b1',
  date '2026-01-05', 'expedition', null);
select is((select current_streak from public.pod_streaks where pod_id = '00000000-0000-0000-0000-00000000cafe'),
          1, 'repeat completion does not double count');

-- Tuesday: A completes Tue, B completes at 06:00Z (01:00 NY Tue) -> day 2.
select public._record_completion('00000000-0000-0000-0000-00000000cafe', '00000000-0000-0000-0000-0000000000a1',
  date '2026-01-06', 'expedition', null);
select public._record_completion('00000000-0000-0000-0000-00000000cafe', '00000000-0000-0000-0000-0000000000b1',
  public._member_local_date('00000000-0000-0000-0000-0000000000b1', '2026-01-06 06:00Z'), 'expedition', null);
select is((select current_streak from public.pod_streaks where pod_id = '00000000-0000-0000-0000-00000000cafe'),
          2, 'consecutive day -> 2');

-- Mismatched days never pair up: A Wed + B Thu is not a complete day.
select public._record_completion('00000000-0000-0000-0000-00000000cafe', '00000000-0000-0000-0000-0000000000a1',
  date '2026-01-07', 'expedition', null);
select public._record_completion('00000000-0000-0000-0000-00000000cafe', '00000000-0000-0000-0000-0000000000b1',
  date '2026-01-08', 'expedition', null);
select is((select current_streak from public.pod_streaks where pod_id = '00000000-0000-0000-0000-00000000cafe'),
          2, 'keys on different local days do not combine');

-- ---------------------------------------------------------------------------
-- 2. Flame Shield: earned at 7, absorbs exactly one missed day.
-- ---------------------------------------------------------------------------
update public.pod_streaks
set current_streak = 6, last_incremented_at = date '2026-02-09', grace_days_available = 0,
    grace_granted_month = null, grace_used_on = null
where pod_id = '00000000-0000-0000-0000-00000000cafe';

select public._record_completion('00000000-0000-0000-0000-00000000cafe', '00000000-0000-0000-0000-0000000000a1', date '2026-02-10', 'expedition', null);
select public._record_completion('00000000-0000-0000-0000-00000000cafe', '00000000-0000-0000-0000-0000000000b1', date '2026-02-10', 'expedition', null);
select is((select current_streak from public.pod_streaks where pod_id = '00000000-0000-0000-0000-00000000cafe'),
          7, 'reaches 7');
select is((select grace_days_available from public.pod_streaks where pod_id = '00000000-0000-0000-0000-00000000cafe'),
          1, '7 consecutive days earns a Flame Shield');

-- Miss Feb 11, complete Feb 12: shield absorbs it.
select public._record_completion('00000000-0000-0000-0000-00000000cafe', '00000000-0000-0000-0000-0000000000a1', date '2026-02-12', 'expedition', null);
select public._record_completion('00000000-0000-0000-0000-00000000cafe', '00000000-0000-0000-0000-0000000000b1', date '2026-02-12', 'expedition', null);
select is((select current_streak from public.pod_streaks where pod_id = '00000000-0000-0000-0000-00000000cafe'),
          8, 'one missed day with a shield: streak continues');
select is((select grace_used_on from public.pod_streaks where pod_id = '00000000-0000-0000-0000-00000000cafe'),
          date '2026-02-11', 'the shield records the day it absorbed');
select is((select grace_days_available from public.pod_streaks where pod_id = '00000000-0000-0000-0000-00000000cafe'),
          0, 'shield consumed, and not re-granted in the same month');

-- Miss again (Feb 13), no shield left: restart at 1.
select public._record_completion('00000000-0000-0000-0000-00000000cafe', '00000000-0000-0000-0000-0000000000a1', date '2026-02-14', 'expedition', null);
select public._record_completion('00000000-0000-0000-0000-00000000cafe', '00000000-0000-0000-0000-0000000000b1', date '2026-02-14', 'expedition', null);
select is((select current_streak from public.pod_streaks where pod_id = '00000000-0000-0000-0000-00000000cafe'),
          1, 'missed day without a shield restarts the streak');
select is((select longest_streak from public.pod_streaks where pod_id = '00000000-0000-0000-0000-00000000cafe'),
          8, 'longest streak is remembered');

-- ---------------------------------------------------------------------------
-- 3. Read side: a stale counter reads as 0.
-- ---------------------------------------------------------------------------
select is((select current_streak from public._pod_streak_status_at('00000000-0000-0000-0000-00000000cafe', '2026-02-15 12:00Z')),
          1, 'status: day after last counted day -> still alive');
select is((select current_streak from public._pod_streak_status_at('00000000-0000-0000-0000-00000000cafe', '2026-02-20 12:00Z')),
          0, 'status: several missed days -> reads as 0');

-- ---------------------------------------------------------------------------
-- 4. Trio: all three keys required.
-- ---------------------------------------------------------------------------
select public._record_completion('00000000-0000-0000-0000-00000000beef', '00000000-0000-0000-0000-0000000000a1', date '2026-03-01', 'expedition', null);
select public._record_completion('00000000-0000-0000-0000-00000000beef', '00000000-0000-0000-0000-0000000000b1', date '2026-03-01', 'expedition', null);
select is((select current_streak from public.pod_streaks where pod_id = '00000000-0000-0000-0000-00000000beef'),
          0, 'trio: 2 of 3 keys does not increment');
select public._record_completion('00000000-0000-0000-0000-00000000beef', '00000000-0000-0000-0000-0000000000c1', date '2026-03-01', 'expedition', null);
select is((select current_streak from public.pod_streaks where pod_id = '00000000-0000-0000-0000-00000000beef'),
          1, 'trio: all 3 keys -> streak 1');

select * from finish();
rollback;
