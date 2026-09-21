-- Supports the "passcode" half of the secure Pod handshake (§4.2 step 3):
-- the shareable link carries the full invite token, but a partner can also
-- be read an 8-character passcode (the token's first 8 hex characters) to
-- type in by hand. This resolves that passcode back to a full token.

create or replace function public.find_invite_token_by_prefix(p_prefix text)
returns uuid
language sql
security definer
set search_path = public
stable
as $$
  select token from public.pod_invites
  where replace(token::text, '-', '') ilike (replace(p_prefix, '-', '') || '%')
    and expires_at > now()
    and accepted_by is null
  order by created_at desc
  limit 1;
$$;

grant execute on function public.find_invite_token_by_prefix(text) to anon, authenticated;
