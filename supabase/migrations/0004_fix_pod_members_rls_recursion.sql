-- Fixes "infinite recursion detected in policy for relation pod_members",
-- hit while testing against a real Supabase project for the first time
-- (0001_init.sql was only ever verified via pgTAP against a schema-only
-- scratch check, not exercised with a live SELECT until now -- see
-- /docs/decisions.md).
--
-- The original "members can see their pod's roster" policy filtered
-- pod_members by querying pod_members again in its own USING clause. RLS
-- policies apply to every query against the table, including a policy's own
-- subquery -- so evaluating this policy re-triggers itself, forever.
--
-- Fix: route the membership check through a SECURITY DEFINER function,
-- which runs with RLS bypassed internally, breaking the recursion. This
-- also fixes every OTHER policy that subqueries pod_members (pods,
-- pod_invites, pod_streaks, pod_keys) -- they were all tripping over the
-- same recursive pod_members policy being applied to their subquery, not a
-- separate bug in each of them.

create or replace function public.is_pod_member(p_pod_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.pod_members
    where pod_id = p_pod_id and user_id = auth.uid()
  );
$$;

drop policy "members can see their pod's roster" on public.pod_members;

create policy "members can see their pod's roster"
  on public.pod_members for select
  using (public.is_pod_member(pod_id));
