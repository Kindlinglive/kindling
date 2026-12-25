-- Real dual-key streak (Phase 2). Design and rules: /docs/decisions.md,
-- "Phase 2 design: streak, Explore, Chat, Trio".
--
-- Internal helpers are prefixed `_` and are NOT granted to `authenticated`:
-- only other SECURITY DEFINER functions (and pgTAP, as postgres) call them.
-- Time is a parameter (`p_at`) on everything date-sensitive, so tests can
-- pin the clock; the public wrappers pass now().

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------

create table public.pod_streak_completions (
  pod_id uuid not null references public.pods(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  -- The member's own local calendar date when they completed (their timezone,
  -- not UTC, not the server's).
  local_date date not null,
  -- What earned it. A CHECK list so a new trigger is a one-line change.
  source text not null check (source in ('expedition')),
  source_id uuid,
  completed_at timestamptz not null default now(),
  primary key (pod_id, user_id, local_date)
);

alter table public.pod_streak_completions enable row level security;

create policy "members can read their pod's completions"
  on public.pod_streak_completions for select
  using (public.is_pod_member(pod_id));
-- No write policies: completions are only recorded by SECURITY DEFINER code.

alter table public.pod_streaks
  add column grace_granted_month date,   -- first day of the month a shield was last granted
  add column grace_used_on date,         -- the missed day the last shield absorbed
  add column longest_streak int not null default 0;

-- ---------------------------------------------------------------------------
-- Time helpers
-- ---------------------------------------------------------------------------

create or replace function public._safe_timezone(p_tz text)
returns text
language sql
stable
set search_path = public
as $$
  select case
    when p_tz is not null and exists (select 1 from pg_timezone_names where name = p_tz) then p_tz
    else 'UTC'
  end;
$$;

-- A member's local calendar date at instant p_at, in their profile timezone.
create or replace function public._member_local_date(p_user uuid, p_at timestamptz)
returns date
language sql
stable
security definer
set search_path = public
as $$
  select (p_at at time zone public._safe_timezone(
    (select timezone from public.profiles where id = p_user)
  ))::date;
$$;

-- ---------------------------------------------------------------------------
-- Core: evaluate whether Pod day D is now complete, and move the streak.
-- ---------------------------------------------------------------------------

create or replace function public._evaluate_pod_day(p_pod_id uuid, p_day date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_streak public.pod_streaks%rowtype;
  v_member_count int;
  v_done_count int;
  v_new int;
  v_grace int;
  v_used date;
  v_month date := date_trunc('month', p_day)::date;
begin
  -- Serialize concurrent completions for this Pod.
  select * into v_streak from public.pod_streaks where pod_id = p_pod_id for update;
  if not found then
    return;
  end if;

  select count(*) into v_member_count from public.pod_members where pod_id = p_pod_id;
  -- A Pod nobody has joined yet has no one to keep a streak with.
  if v_member_count < 2 then
    return;
  end if;

  -- Every CURRENT member must hold a key for day D (all-members rule, incl. Trio).
  select count(*) into v_done_count
  from public.pod_members m
  join public.pod_streak_completions c
    on c.pod_id = m.pod_id and c.user_id = m.user_id and c.local_date = p_day
  where m.pod_id = p_pod_id;

  if v_done_count < v_member_count then
    return;
  end if;

  -- Already counted (or an older day completing late): never double count.
  if v_streak.last_incremented_at is not null and p_day <= v_streak.last_incremented_at then
    return;
  end if;

  v_grace := v_streak.grace_days_available;
  v_used := v_streak.grace_used_on;

  if v_streak.last_incremented_at = p_day - 1 then
    v_new := v_streak.current_streak + 1;
  elsif v_streak.last_incremented_at = p_day - 2 and v_grace > 0 then
    -- Flame Shield silently absorbs the single missed day.
    v_new := v_streak.current_streak + 1;
    v_grace := v_grace - 1;
    v_used := p_day - 1;
  else
    -- First day, or a gap the shield can't cover: restart, unused shield lost.
    v_new := 1;
    v_grace := 0;
  end if;

  -- Earn a shield: 7+ consecutive days, none held, none granted this month yet.
  if v_new >= 7 and v_grace = 0
     and (v_streak.grace_granted_month is null or v_streak.grace_granted_month < v_month) then
    v_grace := 1;
    v_streak.grace_granted_month := v_month;
  end if;

  update public.pod_streaks
  set current_streak = v_new,
      longest_streak = greatest(longest_streak, v_new),
      last_incremented_at = p_day,
      grace_days_available = v_grace,
      grace_used_on = v_used,
      grace_granted_month = v_streak.grace_granted_month
  where pod_id = p_pod_id;
end;
$$;

-- Record one member's key for one local day, then re-evaluate that day.
-- Idempotent: a second completion for the same member/day is ignored.
create or replace function public._record_completion(
  p_pod_id uuid,
  p_user uuid,
  p_local_date date,
  p_source text,
  p_source_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.pod_streak_completions (pod_id, user_id, local_date, source, source_id)
  values (p_pod_id, p_user, p_local_date, p_source, p_source_id)
  on conflict (pod_id, user_id, local_date) do nothing;

  perform public._evaluate_pod_day(p_pod_id, p_local_date);
end;
$$;

-- ---------------------------------------------------------------------------
-- Read side: never trust the stored counter alone.
-- ---------------------------------------------------------------------------

create or replace function public._pod_streak_status_at(p_pod_id uuid, p_at timestamptz)
returns table (
  current_streak int,
  longest_streak int,
  grace_days_available int,
  grace_used_on date,
  last_incremented_at date,
  is_at_risk boolean,      -- alive only because a shield can still absorb yesterday
  pod_today date           -- earliest member's local date
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_streak public.pod_streaks%rowtype;
  v_today date;
  v_alive boolean;
  v_risk boolean := false;
begin
  select * into v_streak from public.pod_streaks where pod_id = p_pod_id;
  if not found then
    return;
  end if;

  -- A day isn't over until it's over for everyone: use the earliest local date.
  select min(public._member_local_date(m.user_id, p_at)) into v_today
  from public.pod_members m where m.pod_id = p_pod_id;

  if v_streak.last_incremented_at is null or v_today is null then
    v_alive := false;
  elsif v_streak.last_incremented_at >= v_today - 1 then
    v_alive := true;
  elsif v_streak.last_incremented_at = v_today - 2 and v_streak.grace_days_available > 0 then
    v_alive := true;
    v_risk := true;
  else
    v_alive := false;
  end if;

  return query select
    case when v_alive then v_streak.current_streak else 0 end,
    v_streak.longest_streak,
    case when v_alive then v_streak.grace_days_available else 0 end,
    v_streak.grace_used_on,
    v_streak.last_incremented_at,
    v_risk,
    v_today;
end;
$$;

create or replace function public.pod_streak_status(p_pod_id uuid)
returns table (
  current_streak int,
  longest_streak int,
  grace_days_available int,
  grace_used_on date,
  last_incremented_at date,
  is_at_risk boolean,
  pod_today date
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_pod_member(p_pod_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query select * from public._pod_streak_status_at(p_pod_id, now());
end;
$$;

grant execute on function public.pod_streak_status(uuid) to authenticated;

-- Which members already hold their key for *their own* today.
create or replace function public.pod_today_keys(p_pod_id uuid)
returns table (user_id uuid, local_date date, completed boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_pod_member(p_pod_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select m.user_id,
           public._member_local_date(m.user_id, now()),
           exists (
             select 1 from public.pod_streak_completions c
             where c.pod_id = p_pod_id and c.user_id = m.user_id
               and c.local_date = public._member_local_date(m.user_id, now())
           )
    from public.pod_members m
    where m.pod_id = p_pod_id;
end;
$$;

grant execute on function public.pod_today_keys(uuid) to authenticated;

-- Keep internals private (Supabase grants EXECUTE to PUBLIC by default).
revoke execute on function public._member_local_date(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public._evaluate_pod_day(uuid, date) from public, anon, authenticated;
revoke execute on function public._record_completion(uuid, uuid, date, text, uuid) from public, anon, authenticated;
revoke execute on function public._pod_streak_status_at(uuid, timestamptz) from public, anon, authenticated;
