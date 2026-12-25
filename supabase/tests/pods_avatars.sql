-- Run with: supabase test db   (hosted: scripts/pgtap-remote.sh <staging-ref>)
-- Custom Pods hold up to 6 members; avatars are readable by Pod-mates only
-- and stored as paths in the owner's own folder (migration 0011).

begin;
select plan(8);

insert into auth.users (id, email, aud, role)
select ('00000000-0000-0000-0000-0000000000c' || n)::uuid, 'custom-' || n || '@test.local', 'authenticated', 'authenticated'
from generate_series(1, 8) n;
insert into public.profiles (id, display_name)
select ('00000000-0000-0000-0000-0000000000c' || n)::uuid, 'Member ' || n
from generate_series(1, 8) n;

insert into public.pods (id, structure) values ('00000000-0000-0000-0000-000000000cc1', 'custom');
insert into public.pod_members (pod_id, user_id)
select '00000000-0000-0000-0000-000000000cc1', ('00000000-0000-0000-0000-0000000000c' || n)::uuid
from generate_series(1, 6) n;
insert into public.pod_invites (token, pod_id, created_by, expires_at)
values ('00000000-0000-0000-0000-00000000c1e7', '00000000-0000-0000-0000-000000000cc1',
        '00000000-0000-0000-0000-0000000000c1', now() + interval '1 day');

insert into storage.objects (bucket_id, name, owner)
values ('avatars', '00000000-0000-0000-0000-0000000000c1/avatar-1.png', '00000000-0000-0000-0000-0000000000c1');

select is(public.pod_max_members('custom'), 6, 'a Custom Pod holds 6 members');

set local role authenticated;

-- Member 7 tries to join a full Custom Pod.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c7","role":"authenticated"}', true);
select throws_ok(
  $$select public.accept_pod_invite('00000000-0000-0000-0000-00000000c1e7')$$,
  'P0001', 'pod_full', 'a seventh member is refused');

-- A Pod-mate can read member 1's avatar file.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
select ok(public.shares_pod_with('00000000-0000-0000-0000-0000000000c1'), 'members share a Pod');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'avatars'
     and name = '00000000-0000-0000-0000-0000000000c1/avatar-1.png'),
  1, 'a Pod-mate can read the avatar');

-- An outsider can't.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c8","role":"authenticated"}', true);
select ok(not public.shares_pod_with('00000000-0000-0000-0000-0000000000c1'), 'an outsider shares no Pod');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'avatars'
     and name = '00000000-0000-0000-0000-0000000000c1/avatar-1.png'),
  0, 'an outsider cannot read the avatar');

-- Stored avatar paths must sit in the owner's own folder.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select lives_ok(
  $$update public.profiles set avatar_url = '00000000-0000-0000-0000-0000000000c1/avatar-2.png'
    where id = '00000000-0000-0000-0000-0000000000c1'$$,
  'an avatar path in your own folder is accepted');
select throws_ok(
  $$update public.profiles set avatar_url = '00000000-0000-0000-0000-0000000000c2/avatar-1.png'
    where id = '00000000-0000-0000-0000-0000000000c1'$$,
  '23514', null, 'a path in someone else''s folder is refused');

select * from finish();
rollback;
