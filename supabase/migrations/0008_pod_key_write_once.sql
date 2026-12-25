-- Phase 2: the Pod public key becomes write-once.
--
-- Before Phase 2 nothing was encrypted against it, so set_pod_public_key
-- upserted freely. Now every chat message, voice note, doodle and
-- Expedition contribution is sealed with a key derived from the Pod's
-- private key, and members verify a restored recovery code against this
-- public key. Overwriting it would (a) make every restored key look wrong
-- and (b) let any one member silently swap the Pod onto a key the others
-- never received. So: setting the same key again is a no-op (idempotent
-- retries from onboarding), setting a different one is refused.

create or replace function public.set_pod_public_key(p_pod_id uuid, p_public_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing text;
begin
  if not exists (
    select 1 from public.pod_members where pod_id = p_pod_id and user_id = auth.uid()
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_public_key is null or length(p_public_key) < 40 or length(p_public_key) > 64 then
    raise exception 'invalid_public_key' using errcode = '22023';
  end if;

  select public_key into v_existing from public.pod_keys where pod_id = p_pod_id for update;

  if v_existing is null then
    insert into public.pod_keys (pod_id, public_key) values (p_pod_id, p_public_key)
      on conflict (pod_id) do nothing;
  elsif v_existing <> p_public_key then
    raise exception 'key_already_set' using errcode = '23505';
  end if;
end;
$$;

grant execute on function public.set_pod_public_key(uuid, text) to authenticated;
