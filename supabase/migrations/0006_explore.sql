-- Explore: Micro-Expeditions, daily assignment, and the generic shared-session
-- mechanic (Phase 2). Rules: /docs/decisions.md, "Phase 2 design".
--
-- Every expedition type uses the same primitive: exactly ONE contribution per
-- member per session. A member's contribution is also their streak key for
-- that local day (public._record_completion from 0005). Contribution bodies
-- are E2EE ciphertext produced client-side; Postgres never sees plaintext.

-- ---------------------------------------------------------------------------
-- Settings (configurable, not hardcoded)
-- ---------------------------------------------------------------------------

create table public.app_settings (
  key text primary key,
  value jsonb not null
);
alter table public.app_settings enable row level security;
-- No policies: read only by SECURITY DEFINER functions.

insert into public.app_settings (key, value) values
  ('expedition_repeat_window_days', '21'::jsonb);

create or replace function public._setting_int(p_key text, p_default int)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select (value #>> '{}')::int from public.app_settings where key = p_key), p_default);
$$;

-- ---------------------------------------------------------------------------
-- Content (seeded, versioned -- never user-generated)
-- ---------------------------------------------------------------------------

create table public.micro_expeditions (
  id text primary key,                 -- stable slug
  pillar text not null check (pillar in ('skillsets','sensory_swaps','perspective_games','playful_debates')),
  type text not null check (type in ('prompt','quiz','debate','skill_challenge')),
  title text not null,
  summary text not null,
  content jsonb not null,              -- shape depends on `type`, see lib/schemas/explore.ts
  version int not null default 1,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.micro_expeditions enable row level security;

create policy "signed-in users can browse active expeditions"
  on public.micro_expeditions for select
  to authenticated
  using (active);

-- ---------------------------------------------------------------------------
-- Sessions and contributions
-- ---------------------------------------------------------------------------

create table public.pod_expedition_sessions (
  id uuid primary key default gen_random_uuid(),
  pod_id uuid not null references public.pods(id) on delete cascade,
  expedition_id text not null references public.micro_expeditions(id),
  assigned_for date not null,          -- the local calendar day this session belongs to
  state text not null default 'pending' check (state in ('pending','in_progress','completed')),
  -- Quiz: who answers about themselves. Debate: who writes first. Rotates daily.
  lead_user_id uuid references public.profiles(id) on delete set null,
  reveal_mode text not null check (reveal_mode in ('on_complete','live')),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (pod_id, assigned_for)
);

alter table public.pod_expedition_sessions enable row level security;

create policy "members can read their pod's sessions"
  on public.pod_expedition_sessions for select
  using (public.is_pod_member(pod_id));

create table public.pod_expedition_contributions (
  id uuid primary key,                 -- client-generated: bound into the ciphertext's AD
  session_id uuid not null references public.pod_expedition_sessions(id) on delete cascade,
  pod_id uuid not null references public.pods(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('response','answer','guess','turn','confirm')),
  seq int not null,                    -- order of arrival within the session (0-based)
  ciphertext text check (ciphertext is null or length(ciphertext) <= 12000),
  created_at timestamptz not null default now(),
  unique (session_id, user_id)
);

alter table public.pod_expedition_contributions enable row level security;

-- Your own contribution is always visible. Everyone else's only once the
-- session is complete -- except live (turn-based) sessions, where you build
-- on the previous turn. Enforced here, not just hidden in the UI.
create or replace function public._can_see_contribution(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.pod_expedition_sessions s
    where s.id = p_session_id
      and public.is_pod_member(s.pod_id)
      and (s.state = 'completed' or s.reveal_mode = 'live')
  );
$$;

create policy "members see own contributions, others' once revealed"
  on public.pod_expedition_contributions for select
  using (user_id = auth.uid() or public._can_see_contribution(session_id));

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public._caller_pod_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select pod_id from public.pod_members where user_id = auth.uid() order by joined_at limit 1;
$$;

-- Members in stable join order, rotated so the day's lead comes first.
create or replace function public._rotated_members(p_pod_id uuid, p_day date)
returns uuid[]
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_members uuid[];
  v_n int;
  v_start int;
begin
  select array_agg(user_id order by joined_at, user_id) into v_members
  from public.pod_members where pod_id = p_pod_id;
  v_n := coalesce(array_length(v_members, 1), 0);
  if v_n = 0 then
    return v_members;
  end if;
  v_start := ((p_day - date '2000-01-01') % v_n + v_n) % v_n;   -- 0-based
  return v_members[v_start + 1 : v_n] || v_members[1 : v_start];
end;
$$;

-- Pillar rotates by day; within it, a random expedition this Pod hasn't had
-- within the repeat window, else the least recently used one.
create or replace function public._pick_expedition(p_pod_id uuid, p_day date)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_pillars text[] := array['skillsets','sensory_swaps','perspective_games','playful_debates'];
  v_pillar text;
  v_window int := public._setting_int('expedition_repeat_window_days', 21);
  v_pick text;
begin
  v_pillar := v_pillars[((p_day - date '2000-01-01') % 4 + 4) % 4 + 1];

  select e.id into v_pick
  from public.micro_expeditions e
  where e.active and e.pillar = v_pillar
    and not exists (
      select 1 from public.pod_expedition_sessions s
      where s.pod_id = p_pod_id and s.expedition_id = e.id
        and s.assigned_for > p_day - v_window
    )
  order by random()
  limit 1;

  if v_pick is null then
    select e.id into v_pick
    from public.micro_expeditions e
    left join lateral (
      select max(s.assigned_for) as last_used
      from public.pod_expedition_sessions s
      where s.pod_id = p_pod_id and s.expedition_id = e.id
    ) u on true
    where e.active and e.pillar = v_pillar
    order by u.last_used nulls first, random()
    limit 1;
  end if;

  return v_pick;
end;
$$;

create or replace function public._reveal_mode_for(p_expedition_id text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case when type = 'debate' then 'live' else 'on_complete' end
  from public.micro_expeditions where id = p_expedition_id;
$$;

-- ---------------------------------------------------------------------------
-- Public API (called through route handlers with the user's own session)
-- ---------------------------------------------------------------------------

create or replace function public.get_today_session()
returns public.pod_expedition_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pod uuid := public._caller_pod_id();
  v_day date;
  v_session public.pod_expedition_sessions%rowtype;
  v_pick text;
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  if v_pod is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if (select count(*) from public.pod_members where pod_id = v_pod) < 2 then
    raise exception 'pod_incomplete' using errcode = 'P0001';
  end if;

  v_day := public._member_local_date(auth.uid(), now());

  select * into v_session from public.pod_expedition_sessions
  where pod_id = v_pod and assigned_for = v_day;
  if found then
    return v_session;
  end if;

  v_pick := public._pick_expedition(v_pod, v_day);
  insert into public.pod_expedition_sessions (pod_id, expedition_id, assigned_for, lead_user_id, reveal_mode)
  values (v_pod, v_pick, v_day, (public._rotated_members(v_pod, v_day))[1], public._reveal_mode_for(v_pick))
  on conflict (pod_id, assigned_for) do nothing;

  -- Another member may have created it a moment ago; either way, read it back.
  select * into v_session from public.pod_expedition_sessions
  where pod_id = v_pod and assigned_for = v_day;
  return v_session;
end;
$$;

grant execute on function public.get_today_session() to authenticated;

-- Swap today's expedition (library pick or Randomize Dice) -- only before
-- anyone has contributed, so nobody's answer is orphaned.
create or replace function public.swap_today_expedition(p_session_id uuid, p_expedition_id text)
returns public.pod_expedition_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.pod_expedition_sessions%rowtype;
begin
  select * into v_session from public.pod_expedition_sessions where id = p_session_id for update;
  if not found or not public.is_pod_member(v_session.pod_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_session.assigned_for <> public._member_local_date(auth.uid(), now()) then
    raise exception 'session_not_today' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.pod_expedition_contributions where session_id = p_session_id) then
    raise exception 'session_started' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.micro_expeditions where id = p_expedition_id and active) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  update public.pod_expedition_sessions
  set expedition_id = p_expedition_id,
      reveal_mode = public._reveal_mode_for(p_expedition_id)
  where id = p_session_id
  returning * into v_session;
  return v_session;
end;
$$;

grant execute on function public.swap_today_expedition(uuid, text) to authenticated;

create or replace function public.submit_expedition_contribution(
  p_session_id uuid,
  p_contribution_id uuid,
  p_ciphertext text
)
returns public.pod_expedition_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.pod_expedition_sessions%rowtype;
  v_type text;
  v_kind text;
  v_seq int;
  v_order uuid[];
  v_member_count int;
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  -- Lock the session so concurrent submissions get distinct seq numbers and
  -- exactly one of them flips it to completed.
  select * into v_session from public.pod_expedition_sessions where id = p_session_id for update;
  if not found or not public.is_pod_member(v_session.pod_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_session.state = 'completed' then
    raise exception 'session_completed' using errcode = 'P0001';
  end if;
  -- Your key only counts for your own today.
  if v_session.assigned_for <> public._member_local_date(auth.uid(), now()) then
    raise exception 'session_not_today' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.pod_expedition_contributions
    where session_id = p_session_id and user_id = auth.uid()
  ) then
    raise exception 'already_contributed' using errcode = 'P0001';
  end if;

  select type into v_type from public.micro_expeditions where id = v_session.expedition_id;
  select count(*) into v_seq from public.pod_expedition_contributions where session_id = p_session_id;

  v_kind := case v_type
    when 'prompt' then 'response'
    when 'quiz' then case when v_session.lead_user_id = auth.uid() then 'answer' else 'guess' end
    when 'debate' then 'turn'
    when 'skill_challenge' then 'confirm'
  end;

  if v_kind = 'confirm' then
    p_ciphertext := null;           -- "we did this" carries no content
  elsif p_ciphertext is null or length(p_ciphertext) = 0 then
    raise exception 'content_required' using errcode = '22023';
  end if;

  if v_type = 'debate' then
    -- Turn-based: the next writer in today's rotated order.
    v_order := public._rotated_members(v_session.pod_id, v_session.assigned_for);
    if v_order[v_seq + 1] is distinct from auth.uid() then
      raise exception 'not_your_turn' using errcode = 'P0001';
    end if;
  end if;

  insert into public.pod_expedition_contributions (id, session_id, pod_id, user_id, kind, seq, ciphertext)
  values (p_contribution_id, p_session_id, v_session.pod_id, auth.uid(), v_kind, v_seq, p_ciphertext);

  -- This member's key for today.
  perform public._record_completion(
    v_session.pod_id, auth.uid(), v_session.assigned_for, 'expedition', p_session_id
  );

  select count(*) into v_member_count from public.pod_members where pod_id = v_session.pod_id;

  if v_seq + 1 >= v_member_count then
    update public.pod_expedition_sessions
    set state = 'completed', completed_at = now()
    where id = p_session_id
    returning * into v_session;

    -- Auto-post a read-only activity card into the Pod's chat (0007).
    insert into public.chat_messages (id, pod_id, sender_id, kind, session_id)
    values (gen_random_uuid(), v_session.pod_id, null, 'activity', p_session_id);
  else
    update public.pod_expedition_sessions
    set state = 'in_progress'
    where id = p_session_id
    returning * into v_session;
  end if;

  return v_session;
end;
$$;

grant execute on function public.submit_expedition_contribution(uuid, uuid, text) to authenticated;

revoke execute on function public._setting_int(text, int) from public, anon, authenticated;
revoke execute on function public._caller_pod_id() from public, anon, authenticated;
revoke execute on function public._rotated_members(uuid, date) from public, anon, authenticated;
revoke execute on function public._pick_expedition(uuid, date) from public, anon, authenticated;
revoke execute on function public._reveal_mode_for(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Seed content: 20 expeditions, 5 per pillar. Content shapes:
--   prompt          { question, hint? }
--   quiz            { question, options[] }  -- answerer picks the truth, others guess
--   debate          { opening, format: 'arena' | 'story', turnHint }
--   skill_challenge { steps[{ title, body }], doneLabel }
-- ---------------------------------------------------------------------------

insert into public.micro_expeditions (id, pillar, type, title, summary, content) values

-- Skillsets ----------------------------------------------------------------
('skill-paper-crane', 'skillsets', 'skill_challenge', 'Fold a paper crane',
 'Fold the same origami crane at the same time, then compare wings.',
 '{"steps":[
   {"title":"Start square","body":"Take a square sheet (cut an A4 sheet down if needed). Fold it in half diagonally both ways, then in half edge-to-edge both ways. Unfold each time."},
   {"title":"Square base","body":"Using the creases, collapse the paper into a small square with the open end pointing toward you."},
   {"title":"Kite folds","body":"Fold the lower edges of the top layer to the centre line, fold the top triangle down over them, then unfold all three."},
   {"title":"Petal fold","body":"Lift the bottom corner of the top layer up along the creases so the sides fold inward into a long diamond. Flip and repeat."},
   {"title":"Narrow and shape","body":"Fold the lower edges to the centre on both sides. Inside-reverse fold the two bottom points up to make the neck and tail, then fold down a small head."},
   {"title":"Open the wings","body":"Fold the wings down and gently pull them apart. Hold your crane up to the camera."}
 ],"doneLabel":"We folded our cranes"}'),

('skill-asl-names', 'skillsets', 'skill_challenge', 'Fingerspell each other''s names',
 'Learn the ASL manual alphabet letters in your partner''s name.',
 '{"steps":[
   {"title":"Find the letters","body":"Look up an ASL fingerspelling chart and find each letter of your partner''s first name."},
   {"title":"Practise slowly","body":"Hold each handshape for a second, palm facing outward, at shoulder height. Keep your hand steady and let only the fingers move."},
   {"title":"Smooth it out","body":"Spell the whole name three times, a little faster each time, without bouncing your hand between letters."},
   {"title":"Show and tell","body":"On a video call, fingerspell their name to them. Bonus: try to read theirs without them saying it out loud."}
 ],"doneLabel":"We spelled each other''s names"}'),

('skill-one-minute-portrait', 'skillsets', 'skill_challenge', 'One-minute portraits',
 'Sketch each other from memory in sixty seconds, then reveal.',
 '{"steps":[
   {"title":"Get set","body":"Grab any paper and pen. Set a 60-second timer, but don''t start it yet."},
   {"title":"Draw from memory","body":"Start the timer and draw your partner''s face from memory. No photos. Focus on one thing you love about how they look."},
   {"title":"Add a detail","body":"Take 30 more seconds to add one detail only you would know: a freckle, a favourite earring, the way their hair falls."},
   {"title":"Reveal","body":"Hold your portraits up to the camera at the same time. Explain the detail you chose."}
 ],"doneLabel":"We swapped portraits"}'),

('skill-breath-box', 'skillsets', 'skill_challenge', 'Box breathing together',
 'A four-minute calming technique, synced across the distance.',
 '{"steps":[
   {"title":"Sit comfortably","body":"Sit upright with your feet on the floor. Get on a call, or agree on a start time to the minute."},
   {"title":"The box","body":"Breathe in for 4 counts, hold for 4, breathe out for 4, hold for 4. That''s one box."},
   {"title":"Eight boxes","body":"Count out loud together for the first two boxes, then silently for six more."},
   {"title":"Check in","body":"Tell each other one word for how your body feels now compared to before."}
 ],"doneLabel":"We breathed together"}'),

('skill-phrase-swap', 'skillsets', 'skill_challenge', 'Teach one phrase',
 'Each of you teaches the other a phrase from a language, dialect or slang you know.',
 '{"steps":[
   {"title":"Pick a phrase","body":"Choose a short phrase you love from a language, dialect or family saying. It doesn''t have to be romantic, just yours."},
   {"title":"Teach it","body":"Say it slowly, then break it into syllables. Explain when you''d actually use it."},
   {"title":"Repeat back","body":"Your partner repeats it three times until you''re satisfied with the pronunciation."},
   {"title":"Use it today","body":"Each of you uses the other''s phrase in a message before the day ends."}
 ],"doneLabel":"We each learned a phrase"}'),

-- Sensory Swaps --------------------------------------------------------------
('sense-window-sounds', 'sensory_swaps', 'prompt', 'What does your window sound like?',
 'Close your eyes for 30 seconds and describe what you hear.',
 '{"question":"Close your eyes for 30 seconds. Describe every sound you can hear right now, from loudest to quietest.","hint":"Traffic, birds, a fridge hum, a neighbour''s TV. Nothing is too small."}'),

('sense-last-taste', 'sensory_swaps', 'prompt', 'A surprising taste',
 'The last thing you ate that surprised you.',
 '{"question":"What''s the last thing you tasted that surprised you, good or bad? Describe the taste without naming the food.","hint":"Your partner can guess what it was."}'),

('sense-light-now', 'sensory_swaps', 'prompt', 'Paint the light',
 'Describe the light in your room right now, no photos allowed.',
 '{"question":"No photos: describe the light in the room you''re in right now. Where is it coming from, what colour is it, what does it touch?","hint":"Think like a painter: warm or cool, sharp or soft?"}'),

('sense-smell-home', 'sensory_swaps', 'prompt', 'The smell of home',
 'A smell that instantly takes you back somewhere.',
 '{"question":"What smell instantly takes you back to a specific place or moment? Where are you, and how old are you?","hint":"Rain on hot pavement, a grandparent''s kitchen, a school corridor."}'),

('sense-texture-hunt', 'sensory_swaps', 'prompt', 'Texture hunt',
 'Find the most interesting texture within arm''s reach.',
 '{"question":"Without getting up, find the most interesting texture within arm''s reach. Describe how it feels so well your partner could picture it.","hint":"Rough, cold, ridged, soft, sticky. Use at least three words."}'),

-- Perspective Games (quiz: the day''s answerer picks the truth, others guess) --
('persona-free-saturday', 'perspective_games', 'quiz', 'A free Saturday',
 'Guess how they''d spend a whole Saturday alone.',
 '{"question":"If I had a whole Saturday alone with no obligations, I would…","options":["Sleep in and not leave the house","Go somewhere new on my own","Finally tackle a project I''ve been putting off","See friends from morning to night"]}'),

('persona-stress-mode', 'perspective_games', 'quiz', 'Stress mode',
 'What do they actually do when they''re stressed?',
 '{"question":"When I''m really stressed, the first thing I usually do is…","options":["Go quiet and handle it alone","Talk it through with someone","Clean or organise something","Distract myself with a show or game"]}'),

('persona-superpower', 'perspective_games', 'quiz', 'Pick a superpower',
 'Which power would they really choose?',
 '{"question":"If I could have one superpower, I''d honestly pick…","options":["Teleportation","Reading minds","Pausing time","Talking to animals"]}'),

('persona-ideal-trip', 'perspective_games', 'quiz', 'The ideal trip',
 'Beach, city, mountains, or a surprise?',
 '{"question":"My ideal trip, if money and time didn''t matter, would be…","options":["A slow beach somewhere warm","A big city full of food and museums","A remote cabin or mountain hike","A surprise: someone else plans everything"]}'),

('persona-comfort-food', 'perspective_games', 'quiz', 'Comfort food',
 'What do they reach for on a bad day?',
 '{"question":"On a bad day, the food I actually reach for is…","options":["Something sweet","Something salty and crunchy","A proper home-cooked meal","Whatever is fastest to order"]}'),

-- Playful Debates (turn-based: one turn each, building on the last) -----------
('debate-pineapple-pizza', 'playful_debates', 'debate', 'The pineapple arena',
 'Unpopular opinions arena: does pineapple belong on pizza?',
 '{"opening":"The arena is open: does pineapple belong on pizza?","format":"arena","turnHint":"Make your case in a few sentences. If someone went before you, respond to their best point first."}'),

('debate-hotdog-sandwich', 'playful_debates', 'debate', 'Is a hot dog a sandwich?',
 'Settle it once and for all, with arguments.',
 '{"opening":"Is a hot dog a sandwich? Defend your position like your reputation depends on it.","format":"arena","turnHint":"Give your verdict and one argument. Responding? Concede one thing before you counter."}'),

('debate-best-season', 'playful_debates', 'debate', 'Best season, make your case',
 'Pitch your favourite season like it''s a product launch.',
 '{"opening":"Which season is the best one? Pitch yours like it''s a product launch.","format":"arena","turnHint":"Name your season and sell it in three short lines. Then take one gentle shot at the previous pick."}'),

('story-lighthouse-letter', 'playful_debates', 'debate', 'The lighthouse letter',
 'Collaborative story: each of you writes the next part.',
 '{"opening":"The lighthouse keeper found a letter wedged in the stairs, addressed to her, dated forty years before she was born…","format":"story","turnHint":"Write the next two or three sentences. Leave a hook for whoever comes next."}'),

('story-postcard-future', 'playful_debates', 'debate', 'Postcard from the future',
 'Collaborative story: your future selves send a postcard.',
 '{"opening":"A postcard arrives, written in your own handwriting, postmarked ten years from today. It begins: \"You won''t believe where we are…\"","format":"story","turnHint":"Add the next part of the postcard. Keep it hopeful, and specific."}')
;
