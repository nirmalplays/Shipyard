-- Study Buddy: 1:1 study matching with a small hand-picked set each week.
-- Members opt in with what they're studying; each week they get up to 6 picks ranked by study fit (goal, topics, level,
-- free times, college, stack, languages). "Study together" on both sides makes a match: a DM opens for both and the pair
-- tracks study sessions with a buddy streak. "Not this week" hides someone until next week.

create table if not exists public.study_prefs (
  user_id text primary key references public.profiles(id) on delete cascade,
  open boolean not null default true,
  goal text not null default 'dsa',
  topics text[] not null default '{}',
  level text not null default 'intermediate' check (level in ('beginner', 'intermediate', 'advanced')),
  slots text[] not null default '{}',
  languages text[] not null default '{}',
  same_college_only boolean not null default false,
  note text not null default '' check (char_length(note) <= 140),
  updated_at timestamptz not null default now()
);

create table if not exists public.study_swipes (
  user_id text not null references public.profiles(id) on delete cascade,
  target_id text not null references public.profiles(id) on delete cascade,
  week date not null,
  choice text not null check (choice in ('yes', 'pass')),
  created_at timestamptz not null default now(),
  primary key (user_id, target_id, week)
);
create index if not exists study_swipes_target on public.study_swipes (target_id, week);

create table if not exists public.study_matches (
  id uuid primary key default gen_random_uuid(),
  a text not null references public.profiles(id) on delete cascade,
  b text not null references public.profiles(id) on delete cascade,
  week date not null,
  conv_id text,
  sessions integer not null default 0,
  streak integer not null default 0,
  last_session date,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index if not exists study_matches_pair on public.study_matches (least(a, b), greatest(a, b)) where ended_at is null;

alter table public.study_prefs enable row level security;
alter table public.study_swipes enable row level security;
alter table public.study_matches enable row level security;
drop policy if exists study_prefs_own on public.study_prefs;
create policy study_prefs_own on public.study_prefs for select using (user_id = auth.uid()::text);
drop policy if exists study_swipes_own on public.study_swipes;
create policy study_swipes_own on public.study_swipes for select using (user_id = auth.uid()::text);
drop policy if exists study_matches_own on public.study_matches;
create policy study_matches_own on public.study_matches for select using (a = auth.uid()::text or b = auth.uid()::text);

create or replace function public._study_week() returns date language sql stable as $$ select date_trunc('week', now())::date $$;

create or replace function public.study_set_prefs(p_open boolean, p_goal text, p_topics text[], p_level text, p_slots text[], p_languages text[], p_same_college boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  insert into study_prefs (user_id, open, goal, topics, level, slots, languages, same_college_only, note, updated_at)
  values (uid, p_open, coalesce(nullif(p_goal, ''), 'dsa'), coalesce(p_topics[1:8], '{}'), coalesce(p_level, 'intermediate'), coalesce(p_slots, '{}'), coalesce(p_languages[1:5], '{}'), coalesce(p_same_college, false), left(coalesce(p_note, ''), 140), now())
  on conflict (user_id) do update set open = excluded.open, goal = excluded.goal, topics = excluded.topics, level = excluded.level, slots = excluded.slots,
    languages = excluded.languages, same_college_only = excluded.same_college_only, note = excluded.note, updated_at = now();
end $$;

-- Everything the Study Buddy screen needs: my prefs, this week's picks, my buddies.
create or replace function public.study_get() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid text := auth.uid()::text;
  wk date := _study_week();
  me profiles;
  mp study_prefs;
  picks jsonb;
  buddies jsonb;
  pool int;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select * into me from profiles where id = uid;
  select * into mp from study_prefs where user_id = uid;
  select count(*) into pool from study_prefs sp join profiles p on p.id = sp.user_id where sp.open and not coalesce(p.banned, false) and sp.user_id <> uid;

  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'buddy', o.id, 'name', o.name, 'username', o.username, 'college', o.college,
           'goal', op.goal, 'topics', coalesce(op.topics, '{}'), 'slots', coalesce(op.slots, '{}'), 'conv_id', m.conv_id, 'sessions', m.sessions,
           'streak', m.streak, 'last_session', m.last_session, 'since', m.created_at) order by m.created_at desc), '[]')
    into buddies
    from study_matches m
    join profiles o on o.id = case when m.a = uid then m.b else m.a end
    left join study_prefs op on op.user_id = o.id
   where (m.a = uid or m.b = uid) and m.ended_at is null;

  if mp.user_id is null or not mp.open then
    return jsonb_build_object('prefs', case when mp.user_id is null then null else to_jsonb(mp) end, 'picks', '[]'::jsonb, 'buddies', buddies, 'week', wk, 'pool', pool);
  end if;

  with cand as (
    select p.id, p.name, p.username, p.college, p.stack, p.skill_level, sp.goal, sp.topics, sp.level, sp.slots, sp.languages, sp.note, sp.same_college_only,
           (select count(*) from unnest(sp.topics) t where t = any(mp.topics)) as shared_topics,
           (select count(*) from unnest(sp.slots) t where t = any(mp.slots)) as shared_slots,
           (select count(*) from unnest(coalesce(p.stack, '{}')) t where t = any(coalesce(me.stack, '{}'))) as shared_stack,
           (select count(*) from unnest(sp.languages) t where t = any(mp.languages)) as shared_lang,
           exists (select 1 from study_swipes s where s.user_id = p.id and s.target_id = uid and s.choice = 'yes' and s.week >= wk - 7) as likes_me
      from study_prefs sp
      join profiles p on p.id = sp.user_id
     where sp.open and p.id <> uid and not coalesce(p.banned, false)
       and not exists (select 1 from blocks b where (b.blocker_id = uid and b.blocked_id = p.id) or (b.blocker_id = p.id and b.blocked_id = uid))
       and not exists (select 1 from study_swipes s where s.user_id = uid and s.target_id = p.id and s.week = wk)
       and not exists (select 1 from study_matches m where m.ended_at is null and ((m.a = uid and m.b = p.id) or (m.b = uid and m.a = p.id)))
       and (not mp.same_college_only or (coalesce(me.college, '') <> '' and lower(p.college) = lower(me.college)))
       and (not sp.same_college_only or (coalesce(p.college, '') <> '' and lower(p.college) = lower(me.college)))
  ), scored as (
    select *,
      (case when goal = mp.goal then 6 else 0 end) + shared_topics * 4 + shared_slots * 2 + least(shared_stack, 3) + shared_lang
      + (case when level = mp.level then 2 else 0 end)
      + (case when coalesce(college, '') <> '' and lower(college) = lower(coalesce(me.college, '')) then 3 else 0 end)
      + (case when likes_me then 2 else 0 end) as score
    from cand
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'username', username, 'college', college, 'goal', goal, 'topics', topics,
           'level', level, 'slots', slots, 'languages', languages, 'note', note, 'stack', coalesce(stack, '{}'), 'score', score,
           'shared_topics', (select coalesce(jsonb_agg(t), '[]') from unnest(topics) t where t = any(mp.topics)),
           'shared_slots', (select coalesce(jsonb_agg(t), '[]') from unnest(slots) t where t = any(mp.slots)),
           'same_college', coalesce(college, '') <> '' and lower(college) = lower(coalesce(me.college, '')),
           'same_goal', goal = mp.goal) order by score desc, md5(id || wk::text)), '[]')
    into picks
    from (select * from scored order by score desc, md5(id || wk::text) limit 6) s;

  return jsonb_build_object('prefs', case when mp.user_id is null then null else to_jsonb(mp) end, 'picks', picks, 'buddies', buddies, 'week', wk, 'pool', pool);
end $$;

-- "Study together" or "Not this week". A mutual yes makes a match and opens a DM for both.
create or replace function public.study_swipe(p_target text, p_yes boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid text := auth.uid()::text;
  wk date := _study_week();
  cid text;
  mid uuid;
  them profiles;
  me profiles;
begin
  if uid is null or p_target = uid then raise exception 'not allowed'; end if;
  if not exists (select 1 from study_prefs where user_id = uid) then raise exception 'Set up Study Buddy first.' using errcode = 'P0001'; end if;
  if (select count(*) from study_swipes where user_id = uid and week = wk) >= 30 then raise exception 'That''s all your picks for this week. New ones arrive Monday.' using errcode = 'P0001'; end if;
  if exists (select 1 from blocks where (blocker_id = uid and blocked_id = p_target) or (blocker_id = p_target and blocked_id = uid)) then
    raise exception 'not allowed';
  end if;
  insert into study_swipes (user_id, target_id, week, choice) values (uid, p_target, wk, case when p_yes then 'yes' else 'pass' end)
    on conflict (user_id, target_id, week) do update set choice = excluded.choice, created_at = now();
  if not p_yes then return jsonb_build_object('matched', false); end if;
  if not exists (select 1 from study_swipes where user_id = p_target and target_id = uid and choice = 'yes' and week >= wk - 7) then
    return jsonb_build_object('matched', false);
  end if;
  if exists (select 1 from study_matches where ended_at is null and least(a, b) = least(uid, p_target) and greatest(a, b) = greatest(uid, p_target)) then
    select id, conv_id into mid, cid from study_matches where ended_at is null and least(a, b) = least(uid, p_target) and greatest(a, b) = greatest(uid, p_target);
    return jsonb_build_object('matched', true, 'match_id', mid, 'conv_id', cid);
  end if;

  -- Reuse an existing DM, otherwise open one that is already accepted on both sides.
  select c.id into cid from conversations c
   where c.kind = 'dm'
     and exists (select 1 from conversation_members where conversation_id = c.id and user_id = uid)
     and exists (select 1 from conversation_members where conversation_id = c.id and user_id = p_target)
   limit 1;
  if cid is null then
    insert into conversations (kind, title, emoji, created_by) values ('dm', 'DM', '', uid) returning id into cid;
    insert into conversation_members (conversation_id, user_id, accepted) values (cid, uid, true), (cid, p_target, true);
  else
    update conversation_members set accepted = true where conversation_id = cid;
  end if;

  insert into study_matches (a, b, week, conv_id) values (uid, p_target, wk, cid) returning id into mid;
  select * into them from profiles where id = p_target;
  select * into me from profiles where id = uid;
  insert into notifications (user_id, icon, text, href)
  values (p_target, 'users', me.name || ' is your new study buddy. Plan your first session.', '/study-buddy');
  return jsonb_build_object('matched', true, 'match_id', mid, 'conv_id', cid);
end $$;

-- Log a study session together: counts sessions and keeps a weekly buddy streak.
create or replace function public.study_log_session(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; m study_matches; today date := (now() at time zone 'utc')::date;
begin
  select * into m from study_matches where id = p_match and (a = uid or b = uid) and ended_at is null;
  if m.id is null then raise exception 'not found'; end if;
  if m.last_session = today then return jsonb_build_object('sessions', m.sessions, 'streak', m.streak); end if;
  update study_matches set
    sessions = sessions + 1,
    streak = case when last_session is not null and last_session >= today - 7 then streak + 1 else 1 end,
    last_session = today
   where id = p_match returning * into m;
  insert into notifications (user_id, icon, text, href)
  select case when m.a = uid then m.b else m.a end, 'flame', (select name from profiles where id = uid) || ' logged a study session with you. Buddy streak ' || m.streak || '.', '/study-buddy';
  return jsonb_build_object('sessions', m.sessions, 'streak', m.streak);
end $$;

-- End a pair without blame. Both get new picks from next week.
create or replace function public.study_end(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text;
begin
  update study_matches set ended_at = now() where id = p_match and (a = uid or b = uid) and ended_at is null;
end $$;

grant execute on function public.study_set_prefs(boolean, text, text[], text, text[], text[], boolean, text) to authenticated;
grant execute on function public.study_get() to authenticated;
grant execute on function public.study_swipe(text, boolean) to authenticated;
grant execute on function public.study_log_session(uuid) to authenticated;
grant execute on function public.study_end(uuid) to authenticated;
