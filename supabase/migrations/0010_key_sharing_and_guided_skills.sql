-- Phase 2.1: getting the Pod key onto a device without typing a code, and
-- guided (timed) skill challenges.
--
-- 1. Device key requests. A device without the Pod key creates a throwaway
--    X25519 keypair and posts only its PUBLIC half here. Any member whose
--    device has the key approves by sealing the Pod private key to that
--    public key (crypto_box_seal) and storing the sealed blob. Only the
--    requesting device can open it. The server never sees the Pod key, so
--    this stays end-to-end encrypted. Both screens show a short code derived
--    from the device public key, so the approver can check they're sealing
--    to the right device.
--
-- 2. Starting over with a new key. If no device has the key at all, the Pod
--    can switch to a new one, but only while nothing encrypted exists yet
--    (so nothing becomes unreadable). With content, use a request instead.
--
-- 3. Optional per-step timers / a guided box-breathing visual for skills.

create table public.pod_key_requests (
  id uuid primary key default gen_random_uuid(),
  pod_id uuid not null references public.pods (id) on delete cascade,
  requester_id uuid not null references public.profiles (id) on delete cascade,
  device_public_key text not null check (length(device_public_key) between 40 and 64),
  sealed_key text check (sealed_key is null or length(sealed_key) <= 200),
  approved_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  unique (pod_id, device_public_key)
);

create index pod_key_requests_pod_idx on public.pod_key_requests (pod_id, created_at desc);

alter table public.pod_key_requests enable row level security;

-- Members see their Pod's requests (the sealed blob is useless to anyone but
-- the requesting device). All writes go through the functions below.
create policy "members see their pod's key requests"
  on public.pod_key_requests for select
  using (public.is_pod_member(pod_id) and created_at > now() - interval '24 hours');

create or replace function public.request_pod_key(p_device_public_key text)
returns public.pod_key_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pod uuid := public._caller_pod_id();
  v_row public.pod_key_requests%rowtype;
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  if v_pod is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_device_public_key is null or length(p_device_public_key) not between 40 and 64 then
    raise exception 'invalid_public_key' using errcode = '22023';
  end if;
  if (
    select count(*) from public.pod_key_requests
    where requester_id = auth.uid() and created_at > now() - interval '1 hour'
  ) >= 10 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  insert into public.pod_key_requests (pod_id, requester_id, device_public_key)
  values (v_pod, auth.uid(), p_device_public_key)
  on conflict (pod_id, device_public_key) do update set created_at = now()
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.approve_pod_key_request(p_request_id uuid, p_sealed_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.pod_key_requests%rowtype;
begin
  select * into v_req from public.pod_key_requests where id = p_request_id for update;
  if not found or not public.is_pod_member(v_req.pod_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_req.sealed_key is not null then
    return; -- already approved (two members tapped at once): idempotent
  end if;
  if p_sealed_key is null or length(p_sealed_key) < 40 or length(p_sealed_key) > 200 then
    raise exception 'invalid_sealed_key' using errcode = '22023';
  end if;
  update public.pod_key_requests
  set sealed_key = p_sealed_key, approved_by = auth.uid(), approved_at = now()
  where id = p_request_id;
end;
$$;

create or replace function public.delete_pod_key_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- The requester cancels/consumes their own; any member may decline.
  delete from public.pod_key_requests r
  where r.id = p_request_id and public.is_pod_member(r.pod_id);
end;
$$;

create or replace function public.pod_has_encrypted_content(p_pod_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.chat_messages where pod_id = p_pod_id and ciphertext is not null)
      or exists (select 1 from public.pod_expedition_contributions where pod_id = p_pod_id and ciphertext is not null);
$$;

create or replace function public.reset_pod_key(p_public_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pod uuid := public._caller_pod_id();
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  if v_pod is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_public_key is null or length(p_public_key) < 40 or length(p_public_key) > 64 then
    raise exception 'invalid_public_key' using errcode = '22023';
  end if;
  perform 1 from public.pods where id = v_pod for update;
  if public.pod_has_encrypted_content(v_pod) then
    raise exception 'key_in_use' using errcode = 'P0001';
  end if;

  insert into public.pod_keys (pod_id, public_key) values (v_pod, p_public_key)
  on conflict (pod_id) do update set public_key = excluded.public_key;
  -- Old requests were for the old key's approvers; start clean.
  delete from public.pod_key_requests where pod_id = v_pod;
end;
$$;

revoke execute on function public.pod_has_encrypted_content(uuid) from public, anon, authenticated;
grant execute on function public.request_pod_key(text) to authenticated;
grant execute on function public.approve_pod_key_request(uuid, text) to authenticated;
grant execute on function public.delete_pod_key_request(uuid) to authenticated;
grant execute on function public.reset_pod_key(text) to authenticated;

-- Callers can ask whether starting over is possible for their own Pod.
create or replace function public.can_reset_pod_key()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public._caller_pod_id() is not null
     and not public.pod_has_encrypted_content(public._caller_pod_id());
$$;
grant execute on function public.can_reset_pod_key() to authenticated;

-- ---------------------------------------------------------------------------
-- Guided skills: optional "seconds" per step (shows a timer) and a "guide"
-- ("box-breath" draws an animated breathing square).
-- ---------------------------------------------------------------------------

update public.micro_expeditions set content = '{"steps":[
   {"title":"Sit comfortably","body":"Sit upright with your feet on the floor. Get on a call, or agree on a start time to the minute."},
   {"title":"Learn the box","body":"Breathe in for 4, hold for 4, breathe out for 4, hold for 4. That''s one box. Follow the square on the next step."},
   {"title":"Eight boxes","body":"Press start at the same moment and follow the square together. Count out loud for the first two boxes, then silently.","seconds":128,"guide":"box-breath"},
   {"title":"Check in","body":"Tell each other one word for how your body feels now compared to before."}
 ],"doneLabel":"We breathed together"}'::jsonb, version = version + 1
where id = 'skill-breath-box';

update public.micro_expeditions set content = jsonb_set(
  jsonb_set(content, '{steps,1,seconds}', '60'::jsonb),
  '{steps,2,seconds}', '30'::jsonb), version = version + 1
where id = 'skill-one-minute-portrait';
