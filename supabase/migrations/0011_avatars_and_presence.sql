-- Migration 0011: avatars served through the app (no bearer URLs), and real
-- online presence on a members-only Realtime channel.

-- ---------------------------------------------------------------------------
-- Avatars
-- ---------------------------------------------------------------------------
-- Until now profiles.avatar_url held a 1-year signed URL: a bearer credential
-- that outlived a dissolve. It now holds the storage path ("{user}/avatar-….png"),
-- and the app serves the image from /api/avatars/{user} with the viewer's own
-- session. For that, a Pod-mate needs read access to the object.

create or replace function public.shares_pod_with(p_user_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.pod_members mine
    join public.pod_members theirs on theirs.pod_id = mine.pod_id
    where mine.user_id = auth.uid() and theirs.user_id = p_user_id
  );
$$;

revoke all on function public.shares_pod_with(uuid) from public, anon;
grant execute on function public.shares_pod_with(uuid) to authenticated;

drop policy if exists "pod-mates can view avatars" on storage.objects;
create policy "pod-mates can view avatars"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and public.shares_pod_with(((storage.foldername(name))[1])::uuid)
  );

-- Turn existing signed URLs back into plain storage paths.
update public.profiles
set avatar_url = substring(avatar_url from '/object/sign/avatars/([^?]+)')
where avatar_url ~ '^https?://.*/object/sign/avatars/[^?]+';

-- Anything else (there shouldn't be anything) can't be served safely: drop it.
update public.profiles
set avatar_url = null
where avatar_url is not null and avatar_url not like id::text || '/%';

-- Only a path inside the owner's own folder may be stored from now on.
alter table public.profiles drop constraint if exists profiles_avatar_path_own_folder;
alter table public.profiles add constraint profiles_avatar_path_own_folder
  check (avatar_url is null or avatar_url like id::text || '/%');

-- ---------------------------------------------------------------------------
-- Presence
-- ---------------------------------------------------------------------------
-- Clients join the private channel "pod-presence:{pod_id}". Realtime checks
-- these policies on join, so only members of that Pod can see or announce
-- who is online. Nothing is stored; presence lives only in Realtime.

drop policy if exists "pod members read pod presence" on realtime.messages;
create policy "pod members read pod presence"
  on realtime.messages for select
  to authenticated
  using (
    realtime.messages.extension = 'presence'
    and exists (
      select 1 from public.pod_members
      where user_id = auth.uid()
        and 'pod-presence:' || pod_id::text = (select realtime.topic())
    )
  );

drop policy if exists "pod members announce pod presence" on realtime.messages;
create policy "pod members announce pod presence"
  on realtime.messages for insert
  to authenticated
  with check (
    realtime.messages.extension = 'presence'
    and exists (
      select 1 from public.pod_members
      where user_id = auth.uid()
        and 'pod-presence:' || pod_id::text = (select realtime.topic())
    )
  );
