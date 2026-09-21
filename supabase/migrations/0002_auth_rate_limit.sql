-- Application-level rate limiting for auth endpoints (§6), on top of
-- Supabase Auth's own basic protections. Keyed by "action:identifier"
-- (e.g. "sign-in:someone@example.com" or "sign-in:203.0.113.4") so both a
-- targeted account and a single source IP get capped independently.

create table public.auth_rate_limits (
  key text primary key,
  attempt_count int not null default 0,
  window_started_at timestamptz not null default now()
);

alter table public.auth_rate_limits enable row level security;
-- No policies: this table is only ever touched through the SECURITY DEFINER
-- function below, never read or written directly by a client.

create or replace function public.check_and_increment_rate_limit(
  p_key text,
  p_max_attempts int,
  p_window_seconds int
)
returns boolean -- true = allowed, false = rate-limited
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.auth_rate_limits%rowtype;
begin
  select * into v_row from public.auth_rate_limits where key = p_key for update;

  if not found then
    insert into public.auth_rate_limits (key, attempt_count, window_started_at)
      values (p_key, 1, now());
    return true;
  end if;

  if now() - v_row.window_started_at > make_interval(secs => p_window_seconds) then
    update public.auth_rate_limits
      set attempt_count = 1, window_started_at = now()
      where key = p_key;
    return true;
  end if;

  if v_row.attempt_count >= p_max_attempts then
    return false;
  end if;

  update public.auth_rate_limits set attempt_count = attempt_count + 1 where key = p_key;
  return true;
end;
$$;

-- Granted to anon: sign-in/sign-up/forgot-password all happen before a session exists.
grant execute on function public.check_and_increment_rate_limit(text, int, int) to anon, authenticated;
