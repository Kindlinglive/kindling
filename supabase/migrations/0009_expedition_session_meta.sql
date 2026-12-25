-- Phase 2: progress metadata for an Expedition session.
--
-- RLS hides other members' contribution rows until the reveal (that's the
-- point: no peeking at answers). But the UI still needs to show who has
-- already taken their turn, and debates need the turn order. This returns
-- only ids, never content, and only to members of the session's Pod. The
-- turn order comes from the same _rotated_members() the submit RPC
-- enforces, so client and server can't drift.

create or replace function public.expedition_session_meta(p_session_id uuid)
returns table (turn_order uuid[], contributed uuid[])
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_session public.pod_expedition_sessions%rowtype;
begin
  select * into v_session from public.pod_expedition_sessions where id = p_session_id;
  if not found or not public.is_pod_member(v_session.pod_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select
    public._rotated_members(v_session.pod_id, v_session.assigned_for),
    coalesce(
      (select array_agg(c.user_id order by c.seq)
       from public.pod_expedition_contributions c
       where c.session_id = p_session_id),
      '{}'::uuid[]
    );
end;
$$;

revoke execute on function public.expedition_session_meta(uuid) from public, anon;
grant execute on function public.expedition_session_meta(uuid) to authenticated;
