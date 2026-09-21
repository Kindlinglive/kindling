-- Kindling foundation schema.
-- Every Pod-scoped table ships its RLS policy in this same migration.
-- RLS with no policy defaults to fully locked (verified in
-- supabase/tests/rls_default_deny.sql) -- that is the safe failure mode
-- we rely on for every table added later.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_url text,
  pronouns text,
  timezone text not null default 'UTC',
  theme_preference text not null default 'system' check (theme_preference in ('light','dark','system')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- The "read a podmate's profile" policy is created further down, once
-- pod_members exists -- see the note near pod_members below.

create policy "users can insert their own profile"
  on public.profiles for insert
  with check (id = auth.uid());

create policy "users can update their own profile"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- pods
-- ---------------------------------------------------------------------------

create table public.pods (
  id uuid primary key default gen_random_uuid(),
  structure text not null check (structure in ('couple','trio','custom')),
  anniversary_date date,
  created_at timestamptz not null default now(),
  dissolved_at timestamptz
);

alter table public.pods enable row level security;

-- The "pod members can read their pod" policy is created further down, once
-- pod_members exists -- see the note near pod_members below.

-- No insert/update/delete policies: mutating a pod always goes through the
-- SECURITY DEFINER functions below, which apply the actual authorization
-- checks (e.g. "is a member", "pod isn't already full") atomically.

-- ---------------------------------------------------------------------------
-- pod_members
-- ---------------------------------------------------------------------------

create table public.pod_members (
  pod_id uuid not null references public.pods(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (pod_id, user_id)
);

alter table public.pod_members enable row level security;

create policy "members can see their pod's roster"
  on public.pod_members for select
  using (pod_id in (select pod_id from public.pod_members where user_id = auth.uid()));

-- Deferred from the profiles/pods sections above: both policies reference
-- pod_members, so they have to be created after it exists -- a migration
-- runs its statements in file order against a fresh database, and Postgres
-- has no forward references for policies the way it does for FKs.

create policy "users can read own profile or a podmate's profile"
  on public.profiles for select
  using (
    id = auth.uid()
    or id in (
      select pm2.user_id
      from public.pod_members pm1
      join public.pod_members pm2 on pm2.pod_id = pm1.pod_id
      where pm1.user_id = auth.uid()
    )
  );

create policy "pod members can read their pod"
  on public.pods for select
  using (id in (select pod_id from public.pod_members where user_id = auth.uid()));

-- ---------------------------------------------------------------------------
-- pod_invites
-- ---------------------------------------------------------------------------

create table public.pod_invites (
  token uuid primary key default gen_random_uuid(),
  pod_id uuid not null references public.pods(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  expires_at timestamptz not null,
  accepted_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

alter table public.pod_invites enable row level security;

create policy "members can see their pod's invites"
  on public.pod_invites for select
  using (pod_id in (select pod_id from public.pod_members where user_id = auth.uid()));

-- ---------------------------------------------------------------------------
-- pod_streaks (placeholder for the future dual-key streak, §5.1)
-- ---------------------------------------------------------------------------

create table public.pod_streaks (
  pod_id uuid primary key references public.pods(id) on delete cascade,
  current_streak int not null default 0,
  grace_days_available int not null default 0,
  last_incremented_at date
);

alter table public.pod_streaks enable row level security;

create policy "members can read their pod's streak"
  on public.pod_streaks for select
  using (pod_id in (select pod_id from public.pod_members where user_id = auth.uid()));

-- ---------------------------------------------------------------------------
-- pod_keys -- E2EE foundation (§7). Only the PUBLIC half of each Pod's
-- keypair ever reaches Postgres. The private half is generated client-side
-- and handed to joining members through the invite link's URL fragment,
-- which browsers never send to any server. See /docs/decisions.md.
-- ---------------------------------------------------------------------------

create table public.pod_keys (
  pod_id uuid primary key references public.pods(id) on delete cascade,
  public_key text not null,
  created_at timestamptz not null default now()
);

alter table public.pod_keys enable row level security;

create policy "members can read their pod's public key"
  on public.pod_keys for select
  using (pod_id in (select pod_id from public.pod_members where user_id = auth.uid()));

-- ---------------------------------------------------------------------------
-- Trusted, atomic mutations (SECURITY DEFINER).
--
-- These functions run as their owner (bypassing RLS internally) but each one
-- re-implements the authorization check it replaces an RLS policy for, so
-- there is still exactly one gate per operation -- it just lives in the
-- function body instead of a policy. Application code (API routes) calls
-- these via supabase.rpc(...) using the requesting user's own session; it
-- never uses the service role key.
-- ---------------------------------------------------------------------------

create or replace function public.pod_max_members(p_structure text)
returns int
language sql
immutable
as $$
  select case p_structure
    when 'couple' then 2
    when 'trio' then 3
    else 6
  end;
$$;

create or replace function public.create_pod(p_structure text, p_anniversary_date date default null)
returns public.pods
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pod public.pods%rowtype;
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  if p_structure not in ('couple','trio','custom') then
    raise exception 'invalid_structure' using errcode = '22023';
  end if;

  insert into public.pods (structure, anniversary_date)
    values (p_structure, p_anniversary_date)
    returning * into v_pod;

  insert into public.pod_members (pod_id, user_id) values (v_pod.id, auth.uid());
  insert into public.pod_streaks (pod_id) values (v_pod.id);

  return v_pod;
end;
$$;

grant execute on function public.create_pod(text, date) to authenticated;

create or replace function public.create_pod_invite(p_pod_id uuid)
returns public.pod_invites
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.pod_invites%rowtype;
  v_pod public.pods%rowtype;
  v_member_count int;
begin
  if not exists (
    select 1 from public.pod_members where pod_id = p_pod_id and user_id = auth.uid()
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_pod from public.pods where id = p_pod_id;

  select count(*) into v_member_count from public.pod_members where pod_id = p_pod_id;
  if v_member_count >= public.pod_max_members(v_pod.structure) then
    raise exception 'pod_full' using errcode = 'P0001';
  end if;

  insert into public.pod_invites (pod_id, created_by, expires_at)
    values (p_pod_id, auth.uid(), now() + interval '7 days')
    returning * into v_invite;

  return v_invite;
end;
$$;

grant execute on function public.create_pod_invite(uuid) to authenticated;

-- Callable by anon too: the invite link may be opened before sign-up.
create or replace function public.get_invite_preview(p_token uuid)
returns table (
  pod_structure text,
  inviter_display_name text,
  expires_at timestamptz,
  is_expired boolean,
  is_accepted boolean
)
language sql
security definer
set search_path = public
as $$
  select p.structure, pr.display_name, i.expires_at, i.expires_at < now(), i.accepted_by is not null
  from public.pod_invites i
  join public.pods p on p.id = i.pod_id
  join public.profiles pr on pr.id = i.created_by
  where i.token = p_token;
$$;

grant execute on function public.get_invite_preview(uuid) to authenticated, anon;

create or replace function public.accept_pod_invite(p_token uuid)
returns public.pods
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.pod_invites%rowtype;
  v_pod public.pods%rowtype;
  v_member_count int;
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  select * into v_invite from public.pod_invites where token = p_token for update;
  if not found then
    raise exception 'invite_not_found' using errcode = 'P0002';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'invite_expired' using errcode = 'P0001';
  end if;
  if v_invite.accepted_by is not null then
    raise exception 'invite_already_used' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.pod_members
    where pod_id = v_invite.pod_id and user_id = auth.uid()
  ) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  select * into v_pod from public.pods where id = v_invite.pod_id;

  select count(*) into v_member_count from public.pod_members where pod_id = v_pod.id;
  if v_member_count >= public.pod_max_members(v_pod.structure) then
    raise exception 'pod_full' using errcode = 'P0001';
  end if;

  insert into public.pod_members (pod_id, user_id) values (v_invite.pod_id, auth.uid());
  update public.pod_invites set accepted_by = auth.uid() where token = p_token;

  return v_pod;
end;
$$;

grant execute on function public.accept_pod_invite(uuid) to authenticated;

create or replace function public.set_pod_public_key(p_pod_id uuid, p_public_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.pod_members where pod_id = p_pod_id and user_id = auth.uid()
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  insert into public.pod_keys (pod_id, public_key)
    values (p_pod_id, p_public_key)
    on conflict (pod_id) do update set public_key = excluded.public_key;
end;
$$;

grant execute on function public.set_pod_public_key(uuid, text) to authenticated;

create or replace function public.update_pod(p_pod_id uuid, p_anniversary_date date)
returns public.pods
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pod public.pods%rowtype;
begin
  if not exists (
    select 1 from public.pod_members where pod_id = p_pod_id and user_id = auth.uid()
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.pods set anniversary_date = p_anniversary_date
    where id = p_pod_id
    returning * into v_pod;

  return v_pod;
end;
$$;

grant execute on function public.update_pod(uuid, date) to authenticated;

-- Hard delete, cascading (§7). Backup-retention conflict documented in
-- /docs/decisions.md -- this function guarantees the live database has no
-- trace of the Pod the moment it returns, which is the part within our
-- control at the application layer.
create or replace function public.dissolve_pod(p_pod_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.pod_members where pod_id = p_pod_id and user_id = auth.uid()
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  delete from public.pods where id = p_pod_id;
end;
$$;

grant execute on function public.dissolve_pod(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: bucket-per-content-type, private, signed URLs only (§3, §7).
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
  values ('avatars', 'avatars', false)
  on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
  values ('pod-media', 'pod-media', false)
  on conflict (id) do nothing;

-- avatars/{user_id}/...
create policy "users manage their own avatar files"
  on storage.objects for all
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- pod-media/{pod_id}/... -- prefixed by pod_id so a dissolve can delete the
-- whole prefix in one operation (§7).
create policy "pod members manage their pod's media"
  on storage.objects for all
  using (
    bucket_id = 'pod-media'
    and (storage.foldername(name))[1]::uuid in (
      select pod_id from public.pod_members where user_id = auth.uid()
    )
  )
  with check (
    bucket_id = 'pod-media'
    and (storage.foldername(name))[1]::uuid in (
      select pod_id from public.pod_members where user_id = auth.uid()
    )
  );
