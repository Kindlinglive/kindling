-- Run with: supabase test db   (hosted: scripts/pgtap-remote.sh <staging-ref>)
-- Explore visibility (0006) and session metadata (0009): nobody sees another
-- member's answer before the reveal, but everyone can see who has gone.

begin;
select plan(6);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000e1', 'explore-a@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e2', 'explore-b@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e3', 'explore-x@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-0000000000e1', 'A'),
  ('00000000-0000-0000-0000-0000000000e2', 'B'),
  ('00000000-0000-0000-0000-0000000000e3', 'Outsider');
insert into public.pods (id, structure) values ('00000000-0000-0000-0000-00000000e00d', 'couple');
insert into public.pod_members (pod_id, user_id, joined_at) values
  ('00000000-0000-0000-0000-00000000e00d', '00000000-0000-0000-0000-0000000000e1', '2026-01-01'),
  ('00000000-0000-0000-0000-00000000e00d', '00000000-0000-0000-0000-0000000000e2', '2026-01-02');

insert into public.pod_expedition_sessions (id, pod_id, expedition_id, assigned_for, state, lead_user_id, reveal_mode)
values ('00000000-0000-0000-0000-0000000005e5', '00000000-0000-0000-0000-00000000e00d',
        'sense-window-sounds', '2026-01-10', 'in_progress', '00000000-0000-0000-0000-0000000000e1', 'on_complete');
insert into public.pod_expedition_contributions (id, session_id, pod_id, user_id, kind, seq, ciphertext)
values ('00000000-0000-0000-0000-00000000c0a1', '00000000-0000-0000-0000-0000000005e5',
        '00000000-0000-0000-0000-00000000e00d', '00000000-0000-0000-0000-0000000000e1', 'response', 0, 'v1.sealed');

set local role authenticated;

-- B, before answering: A's row is invisible, but A shows up as "done".
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}', true);
select is((select count(*) from public.pod_expedition_contributions)::int, 0,
  'before the reveal, B cannot read A''s contribution');
select is((select contributed from public.expedition_session_meta('00000000-0000-0000-0000-0000000005e5')),
  array['00000000-0000-0000-0000-0000000000e1']::uuid[], 'but B can see that A has contributed');
select is(array_length((select turn_order from public.expedition_session_meta('00000000-0000-0000-0000-0000000005e5')), 1),
  2, 'turn order lists both members');

-- A sees their own row.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}', true);
select is((select count(*) from public.pod_expedition_contributions)::int, 1, 'A sees their own contribution');

-- Outsiders get nothing at all.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated"}', true);
select throws_ok($$select * from public.expedition_session_meta('00000000-0000-0000-0000-0000000005e5')$$,
  '42501', 'forbidden', 'a non-member cannot read session metadata');

-- After completion B can read it.
reset role;
update public.pod_expedition_sessions set state = 'completed', completed_at = now()
  where id = '00000000-0000-0000-0000-0000000005e5';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}', true);
select is((select count(*) from public.pod_expedition_contributions)::int, 1,
  'once completed, B can read A''s contribution');

reset role;
select * from finish();
rollback;
