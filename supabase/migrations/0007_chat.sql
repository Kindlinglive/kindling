-- Chat: E2EE text, voice notes, doodles, and expedition activity cards (Phase 2).
-- Limits and rationale: /docs/decisions.md, "Phase 2 design".
-- Postgres only ever stores ciphertext for message bodies; voice audio lives
-- in Storage (pod-media/{pod_id}/voice/{message_id}.bin) as ciphertext too.

create table public.chat_messages (
  id uuid primary key,                       -- client-generated: bound into the ciphertext's AD
  pod_id uuid not null references public.pods(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete set null,  -- null = system (activity)
  kind text not null check (kind in ('text','voice','doodle','activity')),
  ciphertext text,
  media_path text,
  media_bytes int,
  session_id uuid references public.pod_expedition_sessions(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint chat_kind_shape check (
    (kind = 'text'     and ciphertext is not null and media_path is null and session_id is null) or
    (kind = 'doodle'   and ciphertext is not null and media_path is null and session_id is null) or
    (kind = 'voice'    and ciphertext is not null and media_path is not null and media_bytes is not null) or
    (kind = 'activity' and ciphertext is null and session_id is not null and sender_id is null)
  ),
  -- ~4,000 characters of text encrypt to well under 8 KB; doodles up to 150 KB.
  constraint chat_ciphertext_size check (
    ciphertext is null
    or (kind = 'text'   and length(ciphertext) <= 8000)
    or (kind = 'voice'  and length(ciphertext) <= 4000)      -- encrypted meta: duration + peaks
    or (kind = 'doodle' and length(ciphertext) <= 150000)
  )
);

create index chat_messages_pod_created on public.chat_messages (pod_id, created_at desc);

alter table public.chat_messages enable row level security;

create policy "members can read their pod's messages"
  on public.chat_messages for select
  using (public.is_pod_member(pod_id));
-- No write policies: sending goes through send_chat_message (rate/size limits).

create table public.chat_reads (
  pod_id uuid not null references public.pods(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (pod_id, user_id)
);

alter table public.chat_reads enable row level security;

create policy "users read their own read marker"
  on public.chat_reads for select
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Limits
-- ---------------------------------------------------------------------------

insert into public.app_settings (key, value) values
  ('chat_messages_per_minute', '60'::jsonb),
  ('voice_notes_per_hour', '30'::jsonb),
  ('voice_note_max_bytes', '1572864'::jsonb),        -- 1.5 MB
  ('pod_media_max_bytes', '209715200'::jsonb);       -- 200 MB per Pod

create or replace function public._pod_media_bytes(p_pod_id uuid)
returns bigint
language sql
stable
security definer
set search_path = public, storage
as $$
  select coalesce(sum((o.metadata->>'size')::bigint), 0)
  from storage.objects o
  where o.bucket_id = 'pod-media' and (storage.foldername(o.name))[1] = p_pod_id::text;
$$;

-- Called from the Storage insert policy, so a client uploading directly to
-- Storage can't bypass the per-member rate or the per-Pod quota.
create or replace function public.pod_media_upload_allowed(p_pod_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, storage
as $$
  select public.is_pod_member(p_pod_id)
    and public._pod_media_bytes(p_pod_id) < public._setting_int('pod_media_max_bytes', 209715200)
    and (
      select count(*) from storage.objects o
      where o.bucket_id = 'pod-media'
        and o.owner_id = auth.uid()::text
        and o.created_at > now() - interval '1 hour'
    ) < public._setting_int('voice_notes_per_hour', 30);
$$;

grant execute on function public.pod_media_upload_allowed(uuid) to authenticated;

-- pod-media: private, ciphertext only, 2 MB hard cap per object.
update storage.buckets
set file_size_limit = 2097152,
    allowed_mime_types = array['application/octet-stream']
where id = 'pod-media';

drop policy if exists "pod members manage their pod's media" on storage.objects;

create policy "pod members read their pod's media"
  on storage.objects for select
  using (bucket_id = 'pod-media' and public.is_pod_member(((storage.foldername(name))[1])::uuid));

create policy "pod members upload within limits"
  on storage.objects for insert
  with check (
    bucket_id = 'pod-media'
    and public.pod_media_upload_allowed(((storage.foldername(name))[1])::uuid)
  );

-- Members may delete their Pod's media (used by Dissolve to empty the prefix).
create policy "pod members delete their pod's media"
  on storage.objects for delete
  using (bucket_id = 'pod-media' and public.is_pod_member(((storage.foldername(name))[1])::uuid));

-- ---------------------------------------------------------------------------
-- Sending
-- ---------------------------------------------------------------------------

create or replace function public.send_chat_message(
  p_id uuid,
  p_kind text,
  p_ciphertext text,
  p_media_path text default null
)
returns public.chat_messages
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_pod uuid := public._caller_pod_id();
  v_msg public.chat_messages%rowtype;
  v_bytes bigint;
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  if v_pod is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_kind not in ('text','voice','doodle') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;

  if (
    select count(*) from public.chat_messages
    where pod_id = v_pod and sender_id = auth.uid() and created_at > now() - interval '1 minute'
  ) >= public._setting_int('chat_messages_per_minute', 60) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  if p_kind = 'voice' then
    -- The blob must already be uploaded, inside this Pod's prefix, named for this message.
    if p_media_path is distinct from (v_pod::text || '/voice/' || p_id::text || '.bin') then
      raise exception 'invalid_media_path' using errcode = '22023';
    end if;
    select (metadata->>'size')::bigint into v_bytes
    from storage.objects where bucket_id = 'pod-media' and name = p_media_path;
    if v_bytes is null then
      raise exception 'media_missing' using errcode = 'P0001';
    end if;
    if v_bytes > public._setting_int('voice_note_max_bytes', 1572864) then
      raise exception 'media_too_large' using errcode = 'P0001';
    end if;
  else
    p_media_path := null;
  end if;

  insert into public.chat_messages (id, pod_id, sender_id, kind, ciphertext, media_path, media_bytes)
  values (p_id, v_pod, auth.uid(), p_kind, p_ciphertext, p_media_path, v_bytes)
  returning * into v_msg;

  return v_msg;
end;
$$;

grant execute on function public.send_chat_message(uuid, text, text, text) to authenticated;

create or replace function public.mark_chat_read()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pod uuid := public._caller_pod_id();
begin
  if v_pod is null then
    return;
  end if;
  insert into public.chat_reads (pod_id, user_id, last_read_at)
  values (v_pod, auth.uid(), now())
  on conflict (pod_id, user_id) do update set last_read_at = excluded.last_read_at;
end;
$$;

grant execute on function public.mark_chat_read() to authenticated;

revoke execute on function public._pod_media_bytes(uuid) from public, anon, authenticated;

-- Live delivery: Realtime postgres_changes (RLS-checked per subscriber).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
end;
$$;
