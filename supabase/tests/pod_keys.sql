-- Run with: supabase test db   (hosted: scripts/pgtap-remote.sh <staging-ref>)
-- Migration 0008: the Pod public key is write-once.

begin;
select plan(5);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000d1', 'keys-a@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d2', 'keys-b@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d3', 'keys-x@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-0000000000d1', 'A'),
  ('00000000-0000-0000-0000-0000000000d2', 'B'),
  ('00000000-0000-0000-0000-0000000000d3', 'Outsider');
insert into public.pods (id, structure) values ('00000000-0000-0000-0000-0000000d00d1', 'couple');
insert into public.pod_members (pod_id, user_id) values
  ('00000000-0000-0000-0000-0000000d00d1', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000d00d1', '00000000-0000-0000-0000-0000000000d2');

set local role authenticated;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
select lives_ok(
  $$select public.set_pod_public_key('00000000-0000-0000-0000-0000000d00d1', 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')$$,
  'a member sets the key the first time');
select lives_ok(
  $$select public.set_pod_public_key('00000000-0000-0000-0000-0000000d00d1', 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')$$,
  'setting the same key again is an idempotent no-op');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d2","role":"authenticated"}', true);
select throws_ok(
  $$select public.set_pod_public_key('00000000-0000-0000-0000-0000000d00d1', 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB')$$,
  '23505', 'key_already_set', 'another member cannot swap the Pod onto a different key');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d3","role":"authenticated"}', true);
select throws_ok(
  $$select public.set_pod_public_key('00000000-0000-0000-0000-0000000d00d1', 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')$$,
  '42501', 'forbidden', 'a non-member cannot touch the key');

reset role;
select is((select public_key from public.pod_keys where pod_id = '00000000-0000-0000-0000-0000000d00d1'),
          'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'the original key is still in place');

select * from finish();
rollback;
