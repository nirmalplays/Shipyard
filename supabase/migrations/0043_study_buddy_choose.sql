-- Study Buddy, v2: no swiping. Each day you get a short list of suggested people (5), ranked by what you study.
-- You "choose" someone; they get an alert ("X chose you as their study buddy"). If they choose you back, you're a pair.
-- Rules:
--   * 5 suggestions a day, up to 3 choices a day. A choice that isn't returned expires after 7 days.
--   * Suggestions come from every member, not only people who filled in Study Buddy, so nobody sees an empty page.
--     People who chose you are always shown first.
--   * Once paired you can't find another buddy for 7 days, unless the pair ends first.
--   * People who are paired (inside their 7 days) are not suggested and can't be chosen.
-- The v1 swipe functions stay for older app builds.

create table if not exists public.study_choices (
  user_id text not null references public.profiles(id) on delete cascade,
  target_id text not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'matched', 'declined', 'expired')),
  created_at timestamptz not null default now(),
  primary key (user_id, target_id)
);
create index if not exists study_choices_target on public.study_choices (target_id, status);
alter table public.study_choices enable row level security;
drop policy if exists study_choices_own on public.study_choices;
create policy study_choices_own on public.study_choices for select using (user_id = auth.uid()::text or target_id = auth.uid()::text);

-- When a member is locked to their current buddy (paired less than 7 days ago), else null.
create or replace function public._study_locked_until(p_user text) returns timestamptz
language sql stable security definer set search_path = public as $$
  select max(created_at) + interval '7 days' from study_matches
   where (a = p_user or b = p_user) and ended_at is null and created_at > now() - interval '7 days'
$$;

-- One suggested or incoming person, in the shape the app's card expects.
create or replace function public._study_person(p_me text, p_them text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me profiles; mp study_prefs; o profiles; op study_prefs;
  my_topics text[]; their_topics text[]; my_slots text[]; their_slots text[];
  shared_t text[]; shared_s text[]; score int; same_col boolean; chose_me boolean; i_chose boolean;
begin
  select * into me from profiles where id = p_me;
  select * into mp from study_prefs where user_id = p_me;
  select * into o from profiles where id = p_them;
  select * into op from study_prefs where user_id = p_them;
  my_topics := coalesce(nullif(mp.topics, '{}'), coalesce(me.weak_topics, '{}') || coalesce(me.strengths, '{}') || coalesce(me.stack, '{}'));
  their_topics := coalesce(nullif(op.topics, '{}'), coalesce(o.weak_topics, '{}') || coalesce(o.strengths, '{}') || coalesce(o.stack, '{}'));
  my_slots := coalesce(mp.slots, '{}');
  their_slots := coalesce(op.slots, '{}');
  select coalesce(array_agg(distinct t), '{}') into shared_t from unnest(their_topics) t where lower(t) = any (select lower(x) from unnest(my_topics) x);
  select coalesce(array_agg(distinct t), '{}') into shared_s from unnest(their_slots) t where t = any(my_slots);
  same_col := coalesce(o.college, '') <> '' and lower(o.college) = lower(coalesce(me.college, ''));
  chose_me := exists (select 1 from study_choices where user_id = p_them and target_id = p_me and status = 'pending' and created_at > now() - interval '7 days');
  i_chose := exists (select 1 from study_choices where user_id = p_me and target_id = p_them and status = 'pending' and created_at > now() - interval '7 days');
  score := coalesce(array_length(shared_t, 1), 0) * 4 + coalesce(array_length(shared_s, 1), 0) * 2
    + (case when op.goal is not null and op.goal = mp.goal then 6 when coalesce(o.goal, '') <> '' and o.goal = me.goal then 3 else 0 end)
    + (select least(count(*), 3)::int from unnest(coalesce(o.stack, '{}')) t where t = any(coalesce(me.stack, '{}')))
    + (case when op.level is not null and op.level = mp.level then 2 when o.skill_level is not null and o.skill_level = me.skill_level then 1 else 0 end)
    + (case when same_col then 3 else 0 end)
    + (case when op.user_id is not null then 2 else 0 end)
    + (case when chose_me then 20 else 0 end);
  return jsonb_build_object(
    'id', o.id, 'name', o.name, 'username', o.username, 'college', case when coalesce(o.show_college, true) then o.college else null end,
    'goal', coalesce(op.goal, mp.goal, 'dsa'), 'topics', to_jsonb(their_topics[1:6]), 'level', coalesce(op.level, 'intermediate'),
    'slots', to_jsonb(their_slots), 'languages', to_jsonb(coalesce(op.languages, '{}')), 'note', coalesce(nullif(op.note, ''), left(coalesce(o.bio, ''), 140)),
    'stack', to_jsonb(coalesce(o.stack, '{}')), 'score', score, 'shared_topics', to_jsonb(shared_t), 'shared_slots', to_jsonb(shared_s),
    'same_college', same_col, 'same_goal', op.goal is not null and op.goal = mp.goal, 'chose_me', chose_me, 'i_chose', i_chose,
    'has_prefs', op.user_id is not null);
end $$;

-- Everything the Study Buddy screen needs today.
create or replace function public.study_today() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid text := auth.uid()::text;
  me profiles;
  mp study_prefs;
  day date := (now() at time zone 'Asia/Kolkata')::date;
  locked timestamptz;
  sugg jsonb := '[]';
  incoming jsonb;
  buddies jsonb;
  used int;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select * into me from profiles where id = uid;
  select * into mp from study_prefs where user_id = uid;
  update study_choices set status = 'expired' where status = 'pending' and created_at <= now() - interval '7 days' and (user_id = uid or target_id = uid);
  locked := _study_locked_until(uid);
  select count(*) into used from study_choices where user_id = uid and created_at >= (day::timestamp at time zone 'Asia/Kolkata');

  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'buddy', o.id, 'name', o.name, 'username', o.username, 'college', o.college,
           'goal', op.goal, 'topics', coalesce(op.topics, '{}'), 'slots', coalesce(op.slots, '{}'), 'conv_id', m.conv_id, 'sessions', m.sessions,
           'streak', m.streak, 'last_session', m.last_session, 'since', m.created_at) order by m.created_at desc), '[]')
    into buddies
    from study_matches m
    join profiles o on o.id = case when m.a = uid then m.b else m.a end
    left join study_prefs op on op.user_id = o.id
   where (m.a = uid or m.b = uid) and m.ended_at is null;

  select coalesce(jsonb_agg(_study_person(uid, c.user_id) order by c.created_at desc), '[]') into incoming
    from study_choices c join profiles p on p.id = c.user_id
   where c.target_id = uid and c.status = 'pending' and not coalesce(p.banned, false)
     and not exists (select 1 from study_choices mine where mine.user_id = uid and mine.target_id = c.user_id and mine.status in ('pending', 'matched'))
     and not exists (select 1 from blocks b where (b.blocker_id = uid and b.blocked_id = c.user_id) or (b.blocker_id = c.user_id and b.blocked_id = uid));

  if locked is null and coalesce(mp.open, true) then
    select coalesce(jsonb_agg(x.j order by (x.j->>'score')::int desc, x.seed), '[]') into sugg from (
      select _study_person(uid, p.id) as j, md5(p.id || day::text) as seed
        from profiles p
       where p.id <> uid and not coalesce(p.banned, false) and coalesce(p.searchable, true)
         and not exists (select 1 from study_prefs sp where sp.user_id = p.id and not sp.open)
         and not exists (select 1 from blocks b where (b.blocker_id = uid and b.blocked_id = p.id) or (b.blocker_id = p.id and b.blocked_id = uid))
         and not exists (select 1 from study_matches m where m.ended_at is null and ((m.a = uid and m.b = p.id) or (m.b = uid and m.a = p.id)))
         and not exists (select 1 from study_choices c where c.user_id = uid and c.target_id = p.id and c.status in ('declined', 'matched'))
         and not exists (select 1 from study_choices c where c.user_id = p.id and c.target_id = uid and c.status = 'pending')
         and _study_locked_until(p.id) is null
         and (mp.user_id is null or not mp.same_college_only or (coalesce(me.college, '') <> '' and lower(p.college) = lower(me.college)))
       order by (_study_person(uid, p.id)->>'score')::int desc, md5(p.id || day::text)
       limit 5
    ) x;
  end if;

  return jsonb_build_object(
    'prefs', case when mp.user_id is null then null else to_jsonb(mp) end,
    'suggestions', sugg, 'incoming', incoming, 'buddies', buddies,
    'locked_until', locked, 'choices_left', greatest(0, 3 - used), 'day', day);
end $$;

-- Choose someone as your study buddy. If they already chose you, you're paired.
create or replace function public.study_choose(p_target text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid text := auth.uid()::text;
  day date := (now() at time zone 'Asia/Kolkata')::date;
  me profiles;
  cid text;
  mid uuid;
begin
  if uid is null or p_target is null or p_target = uid then raise exception 'not allowed'; end if;
  if exists (select 1 from blocks where (blocker_id = uid and blocked_id = p_target) or (blocker_id = p_target and blocked_id = uid)) then raise exception 'not allowed'; end if;
  if _study_locked_until(uid) is not null then
    raise exception 'You have a study buddy this week. You can find another on %.', to_char(_study_locked_until(uid) at time zone 'Asia/Kolkata', 'FMDay DD Mon') using errcode = 'P0001';
  end if;
  if _study_locked_until(p_target) is not null then raise exception 'They just paired up with someone. Try someone else.' using errcode = 'P0001'; end if;
  select * into me from profiles where id = uid;

  -- They chose you already: pair up.
  if exists (select 1 from study_choices where user_id = p_target and target_id = uid and status = 'pending' and created_at > now() - interval '7 days') then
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
    insert into study_matches (a, b, week, conv_id) values (uid, p_target, _study_week(), cid) returning id into mid;
    insert into study_choices (user_id, target_id, status) values (uid, p_target, 'matched')
      on conflict (user_id, target_id) do update set status = 'matched', created_at = now();
    update study_choices set status = 'matched' where user_id = p_target and target_id = uid;
    -- Both are paired now: any other open choices to or from them lapse.
    update study_choices set status = 'expired'
     where status = 'pending' and (user_id in (uid, p_target) or target_id in (uid, p_target));
    insert into notifications (user_id, icon, text, href)
    values (p_target, 'users', me.name || ' chose you back. You two are study buddies.', '/study-buddy');
    return jsonb_build_object('matched', true, 'match_id', mid, 'conv_id', cid);
  end if;

  if (select count(*) from study_choices where user_id = uid and created_at >= (day::timestamp at time zone 'Asia/Kolkata')) >= 3 then
    raise exception 'You''ve chosen 3 people today. Wait for them to answer, or come back tomorrow.' using errcode = 'P0001';
  end if;
  if exists (select 1 from study_choices where user_id = uid and target_id = p_target and status = 'pending' and created_at > now() - interval '7 days') then
    return jsonb_build_object('matched', false, 'already', true);
  end if;
  insert into study_choices (user_id, target_id, status) values (uid, p_target, 'pending')
    on conflict (user_id, target_id) do update set status = 'pending', created_at = now();
  insert into notifications (user_id, icon, text, href)
  values (p_target, 'users', me.name || ' chose you as their study buddy. Choose them back to pair up.', '/study-buddy');
  return jsonb_build_object('matched', false);
end $$;

-- Say no to someone who chose you. They are not told.
create or replace function public.study_decline(p_from text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text;
begin
  update study_choices set status = 'declined' where user_id = p_from and target_id = uid and status = 'pending';
  insert into study_choices (user_id, target_id, status) values (uid, p_from, 'declined')
    on conflict (user_id, target_id) do update set status = 'declined';
end $$;

grant execute on function public.study_today() to authenticated;
grant execute on function public.study_choose(text) to authenticated;
grant execute on function public.study_decline(text) to authenticated;
