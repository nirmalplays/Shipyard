-- Growth batch (2026-12-16): opportunity fit score, hashtags, drafts + scheduled posts, Project of the Week,
-- bookable mentor sessions. (Verified skill badges, LeetCode/GitHub cards, link previews and typing indicators are
-- client-side on top of existing tables and Realtime.)

-- ================================================================ 1. Opportunity fit score
-- Per required skill: the best of your certified Skill Check %, your practice mastery %, or 60 if it's in your stack.
-- Overall fit = the average. Topics are matched by id, name, or a stack they belong to (exact name match wins).
create or replace function public._opp_fit_detail(p_uid text, p_skills text[]) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select coalesce(stack, '{}') stack from profiles where id = p_uid),
  sk as (select distinct trim(s) s from unnest(coalesce(p_skills, '{}')) s where trim(s) <> ''),
  per as (
    select sk.s,
      exists (select 1 from me, unnest(me.stack) x where lower(x) = lower(sk.s)) in_stack,
      t.topic, t.cert, t.mastery
    from sk
    left join lateral (
      select tp.id topic, c.pct cert, m.pct mastery
      from skill_topics tp
      left join skill_certs c on c.user_id = p_uid and c.topic = tp.id and c.taken_at > now() - interval '365 days'
      left join topic_mastery m on m.user_id = p_uid and m.topic = tp.id
      where lower(tp.name) = lower(sk.s) or lower(tp.id) = lower(sk.s) or lower(tp.name) like lower(sk.s) || ' %'
         or exists (select 1 from unnest(tp.stacks) st where lower(st) = lower(sk.s))
      order by (lower(tp.name) = lower(sk.s) or lower(tp.id) = lower(sk.s)) desc, coalesce(c.pct, -1) desc, coalesce(m.pct, -1) desc, tp.sort
      limit 1) t on true
  ),
  scored as (
    select *, greatest(coalesce(cert, 0), coalesce(mastery, 0), case when in_stack then 60 else 0 end) score from per
  )
  select case when p_uid is null or not exists (select 1 from sk) then null else jsonb_build_object(
    'score', (select round(avg(score))::int from scored),
    'skills', (select jsonb_agg(jsonb_build_object(
        'skill', s, 'score', score, 'topic', topic,
        'source', case when coalesce(cert, -1) >= greatest(coalesce(mastery, 0), case when in_stack then 60 else 0 end) and cert is not null then 'cert'
                       when coalesce(mastery, -1) >= case when in_stack then 60 else 0 end and mastery is not null then 'practice'
                       when in_stack then 'stack' end) order by score, s) from scored)) end
$$;

/** Your fit for one opportunity, with the per-skill breakdown (what to practise next). */
create or replace function public.opportunity_fit(p_id text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_skills text[];
begin
  if auth.uid() is null or not can_see_opportunity(p_id) then return null; end if;
  select skills into v_skills from opportunities where id = p_id;
  return _opp_fit_detail(auth.uid()::text, v_skills);
end $$;
grant execute on function public.opportunity_fit(text) to authenticated;

-- Feed: "match" is now the fit score (skills + certs + practice), not just stack overlap.
-- ================================================================ feed
create or replace function public.opportunity_feed(
  p_scope text default 'all', p_types text[] default null, p_mode text default null, p_city text default null,
  p_paid boolean default null, p_closing_soon boolean default false, p_match_only boolean default false,
  p_sort text default 'new', p_query text default null, p_id text default null, p_limit int default 50, p_offset int default 0
) returns table (
  id text, type text, title text, org_name text, org_website text, description text, skills text[], city text, work_mode text,
  comp_min int, comp_max int, currency text, comp_unit text, is_paid boolean, experience text, apply_url text, apply_email text,
  deadline timestamptz, starts_at timestamptz, ends_at timestamptz, team_min int, team_max int, poster_id text, status text,
  risk_flags text[], report_count int, verified_org boolean, created_at timestamptz, expires_at timestamptz,
  applicants int, comments int, teams int, saved boolean, my_apply text, match int,
  poster_name text, poster_username text, poster_rep int, poster_days int, poster_posts int, poster_removed int
)
language sql stable security definer set search_path = public as $$
  with me as (
    select p.id, p.stack, p.is_admin from profiles p where p.id = auth.uid()::text
  ), base as (
    select o.*, (public._opp_fit_detail((select id from me), o.skills)->>'score')::int as m
    from opportunities o
    where exists (select 1 from me)
      and (case
        when p_id is not null then o.id = p_id and (o.status in ('open', 'closed') or o.poster_id = (select id from me) or (select is_admin from me))
        when p_scope = 'mine' then o.poster_id = (select id from me)
        when p_scope = 'saved' then exists (select 1 from opportunity_saves s where s.opportunity_id = o.id and s.user_id = (select id from me))
             and (o.status in ('open', 'closed') or o.poster_id = (select id from me))
        when p_scope = 'applied' then exists (select 1 from opportunity_applies a where a.opportunity_id = o.id and a.user_id = (select id from me))
             and (o.status in ('open', 'closed') or o.poster_id = (select id from me))
        when p_scope = 'review' then (select is_admin from me) and o.status in ('review', 'hidden')
        else o.status = 'open' and o.expires_at > now()
          and not exists (select 1 from blocks b where b.blocker_id = (select id from me) and b.blocked_id = o.poster_id)
      end)
      and (p_types is null or cardinality(p_types) = 0 or o.type = any (p_types))
      and (p_mode is null or o.work_mode = p_mode)
      and (p_city is null or p_city = '' or o.city ilike '%' || p_city || '%')
      and (p_paid is null or o.is_paid = p_paid)
      and (not coalesce(p_closing_soon, false) or coalesce(o.deadline, o.expires_at) < now() + interval '7 days')
      and (p_query is null or p_query = '' or o.title ilike '%' || p_query || '%' or o.org_name ilike '%' || p_query || '%'
           or exists (select 1 from unnest(o.skills) k where k ilike '%' || p_query || '%'))
  )
  select o.id, o.type, o.title, o.org_name, o.org_website, o.description, o.skills, o.city, o.work_mode,
    o.comp_min, o.comp_max, o.currency, o.comp_unit, o.is_paid, o.experience, o.apply_url, o.apply_email,
    o.deadline, o.starts_at, o.ends_at, o.team_min, o.team_max, o.poster_id, o.status,
    case when o.poster_id = (select id from me) or (select is_admin from me) then o.risk_flags else '{}'::text[] end,
    case when o.poster_id = (select id from me) or (select is_admin from me) then o.report_count else 0 end,
    o.verified_org, o.created_at, o.expires_at,
    (select count(*)::int from opportunity_applies a where a.opportunity_id = o.id and a.status <> 'withdrawn'),
    (select count(*)::int from opportunity_comments c where c.opportunity_id = o.id),
    (select count(*)::int from opportunity_teams t where t.opportunity_id = o.id),
    exists (select 1 from opportunity_saves s where s.opportunity_id = o.id and s.user_id = (select id from me)),
    (select a.status from opportunity_applies a where a.opportunity_id = o.id and a.user_id = (select id from me)),
    o.m,
    p.name, p.username, p.rep, greatest(0, extract(day from now() - p.created_at))::int,
    (select count(*)::int from opportunities x where x.poster_id = o.poster_id and x.status in ('open', 'closed')),
    (select count(*)::int from opportunities x where x.poster_id = o.poster_id and x.status = 'removed' and x.reviewed_by is not null)
  from base o
  join profiles p on p.id = o.poster_id
  where (not coalesce(p_match_only, false) or coalesce(o.m, 0) > 0)
  order by
    case when p_sort = 'closing' then coalesce(o.deadline, o.expires_at) end asc nulls last,
    case when p_sort = 'match' then coalesce(o.m, -1) end desc nulls last,
    o.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100) offset greatest(coalesce(p_offset, 0), 0)
$$;


-- ================================================================ 2. Hashtags
/** Most used #tags in public posts over the last p_days days. */
create or replace function public.trending_hashtags(p_days int default 7, p_limit int default 12) returns table (tag text, posts int)
language sql stable security definer set search_path = public, pg_temp as $$
  select lower(m[1]) tag, count(distinct p.id)::int posts
  from posts p, regexp_matches(coalesce(p.title, '') || ' ' || coalesce(p.body, ''), '(?:^|[^A-Za-z0-9_&#])#([A-Za-z][A-Za-z0-9_]{1,29})', 'g') m
  where p.created_at > now() - make_interval(days => least(greatest(coalesce(p_days, 7), 1), 90)) and not coalesce(p.is_anonymous, false)
  group by 1
  order by 2 desc, 1
  limit least(greatest(coalesce(p_limit, 12), 1), 50)
$$;
grant execute on function public.trending_hashtags(int, int) to authenticated;

-- ================================================================ 3. Drafts + scheduled posts
create table if not exists public.post_drafts (
  id          uuid primary key default gen_random_uuid(),
  author_id   text not null references public.profiles(id) on delete cascade,
  payload     jsonb not null,                 -- { type, title, body, code, lang, link, media }
  publish_at  timestamptz,                    -- null = draft; set = scheduled
  status      text not null default 'draft' check (status in ('draft', 'scheduled', 'published', 'failed')),
  post_id     text,
  error       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists post_drafts_author_idx on public.post_drafts(author_id, updated_at desc);
create index if not exists post_drafts_due_idx on public.post_drafts(publish_at) where status = 'scheduled';
alter table public.post_drafts enable row level security;
drop policy if exists post_drafts_own on public.post_drafts;
create policy post_drafts_own on public.post_drafts for select to authenticated using (author_id = (select auth.uid())::text);

/** Save (or update) a draft; with p_publish_at it becomes a scheduled post (5 min to 30 days ahead). */
create or replace function public.save_post_draft(p_payload jsonb, p_publish_at timestamptz default null, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; v_id uuid;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_payload) <> 'object' or length(p_payload::text) > 40000 then raise exception 'That draft is too big.' using errcode = 'P0001'; end if;
  if coalesce(trim(p_payload->>'body'), '') = '' and coalesce(trim(p_payload->>'title'), '') = '' and coalesce(trim(p_payload->>'code'), '') = ''
     and coalesce(jsonb_array_length(case when jsonb_typeof(p_payload->'media') = 'array' then p_payload->'media' end), 0) = 0 then
    raise exception 'Write something first.' using errcode = 'P0001';
  end if;
  if p_publish_at is not null and (p_publish_at < now() + interval '4 minutes' or p_publish_at > now() + interval '30 days') then
    raise exception 'Pick a time between 5 minutes and 30 days from now.' using errcode = 'P0001';
  end if;
  if p_id is null then
    if (select count(*) from post_drafts where author_id = uid and status in ('draft', 'scheduled')) >= 30 then
      raise exception 'You have 30 drafts. Post or delete some first.' using errcode = 'P0001';
    end if;
    insert into post_drafts (author_id, payload, publish_at, status)
    values (uid, p_payload, p_publish_at, case when p_publish_at is null then 'draft' else 'scheduled' end) returning id into v_id;
  else
    update post_drafts set payload = p_payload, publish_at = p_publish_at, error = null, updated_at = now(),
      status = case when p_publish_at is null then 'draft' else 'scheduled' end
    where id = p_id and author_id = uid and status in ('draft', 'scheduled', 'failed') returning id into v_id;
    if v_id is null then raise exception 'Draft not found.' using errcode = 'P0001'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.delete_post_draft(p_id uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  delete from post_drafts where id = p_id and author_id = auth.uid()::text and status <> 'published';
$$;
grant execute on function public.save_post_draft(jsonb, timestamptz, uuid), public.delete_post_draft(uuid) to authenticated;

/** Every 5 minutes: publish scheduled posts that are due. Each runs through the normal post rules (moderation triggers). */
create or replace function public._publish_due_posts() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare d post_drafts; v_post text; n int := 0;
begin
  for d in select * from post_drafts where status = 'scheduled' and publish_at <= now() order by publish_at limit 50 for update skip locked loop
    begin
      if exists (select 1 from profiles where id = d.author_id and (banned or coalesce(suspended_until, now() - interval '1 second') > now())) then
        raise exception 'Your account can''t post right now.';
      end if;
      insert into posts (author_id, type, title, body, code, lang, link, media)
      values (d.author_id, coalesce(nullif(d.payload->>'type', ''), 'text'), nullif(d.payload->>'title', ''), coalesce(d.payload->>'body', ''),
              nullif(d.payload->>'code', ''), nullif(d.payload->>'lang', ''), nullif(d.payload->>'link', ''),
              case when jsonb_typeof(d.payload->'media') = 'array' and jsonb_array_length(d.payload->'media') > 0 then d.payload->'media' end)
      returning id into v_post;
      update post_drafts set status = 'published', post_id = v_post, updated_at = now() where id = d.id;
      insert into notifications (user_id, icon, text, href) values (d.author_id, 'send', 'Your scheduled post is live.', '/post/' || v_post);
      n := n + 1;
    exception when others then
      update post_drafts set status = 'failed', error = left(sqlerrm, 200), updated_at = now() where id = d.id;
      insert into notifications (user_id, icon, text, href) values (d.author_id, 'alert-triangle', 'Your scheduled post couldn''t go out: ' || left(sqlerrm, 120), '/compose');
    end;
  end loop;
  return n;
end $$;
revoke execute on function public._publish_due_posts() from public, anon, authenticated;
select cron.unschedule('shipyard-scheduled-posts') where exists (select 1 from cron.job where jobname = 'shipyard-scheduled-posts');
select cron.schedule('shipyard-scheduled-posts', '*/5 * * * *', 'select public._publish_due_posts()');

-- ================================================================ 4. Project of the Week
create table if not exists public.spotlights (
  week_start date primary key,               -- Monday (IST)
  post_id    text not null references public.posts(id) on delete cascade,
  note       text not null default '',
  picked_by  text references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.spotlights enable row level security;  -- read through spotlight_current()

create or replace function public._week_start() returns date
language sql stable set search_path = public, pg_temp as $$ select date_trunc('week', now() at time zone 'Asia/Kolkata')::date $$;

/** This week's Project of the Week: the admin's pick, else the best-scored post with a link, code or media from the last 7 days. */
create or replace function public.spotlight_current() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select jsonb_build_object('post_id', s.post_id, 'note', s.note, 'picked', true) from spotlights s
      join posts p on p.id = s.post_id where s.week_start = _week_start()),
    (select jsonb_build_object('post_id', p.id, 'note', '', 'picked', false) from posts p
      join profiles a on a.id = p.author_id
      where p.created_at > now() - interval '7 days' and not coalesce(p.is_anonymous, false) and not a.banned
        and (p.link is not null or p.code is not null or p.project_id is not null or p.media is not null)
      order by p.score desc, p.created_at desc limit 1))
$$;
grant execute on function public.spotlight_current() to authenticated;

create or replace function public.admin_set_spotlight(p_post text, p_note text default '') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_author text;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if p_post is null then delete from spotlights where week_start = _week_start(); return; end if;
  select author_id into v_author from posts where id = p_post;
  if v_author is null then raise exception 'Post not found.' using errcode = 'P0001'; end if;
  insert into spotlights (week_start, post_id, note, picked_by) values (_week_start(), p_post, left(coalesce(p_note, ''), 200), auth.uid()::text)
    on conflict (week_start) do update set post_id = excluded.post_id, note = excluded.note, picked_by = excluded.picked_by, created_at = now();
  insert into notifications (user_id, icon, text, href) values (v_author, 'trophy', 'Your post is Project of the Week. Everyone on Shipyard sees it this week.', '/post/' || p_post);
end $$;
grant execute on function public.admin_set_spotlight(text, text) to authenticated;

-- ================================================================ 5. Bookable mentor sessions
create table if not exists public.mentor_slots (
  id           uuid primary key default gen_random_uuid(),
  mentor_id    text not null references public.profiles(id) on delete cascade,
  starts_at    timestamptz not null,
  minutes      int not null check (minutes between 15 and 90),
  topic        text references public.skill_topics(id) on delete set null,
  note         text not null default '',
  booked_by    text references public.profiles(id) on delete set null,
  booking_note text not null default '',
  booked_at    timestamptz,
  status       text not null default 'open' check (status in ('open', 'booked', 'cancelled')),
  created_at   timestamptz not null default now()
);
create index if not exists mentor_slots_mentor_idx on public.mentor_slots(mentor_id, starts_at);
create index if not exists mentor_slots_booker_idx on public.mentor_slots(booked_by, starts_at);
alter table public.mentor_slots enable row level security;  -- RPCs only

/** Who can offer sessions: mentors, sub-mentors, or anyone with a valid certified score of 70%+. */
create or replace function public._can_mentor(p_uid text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from profiles p where p.id = p_uid and not p.banned
    and (p.mentor_status in ('mentor', 'submentor')
         or exists (select 1 from skill_certs c where c.user_id = p_uid and c.pct >= 70 and c.taken_at > now() - interval '365 days')))
$$;

create or replace function public._slot_json(s mentor_slots) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', s.id, 'mentor_id', s.mentor_id, 'starts_at', s.starts_at, 'minutes', s.minutes, 'topic', s.topic,
    'topic_name', (select name from skill_topics where id = s.topic), 'note', s.note, 'status', s.status,
    'mine', s.mentor_id = auth.uid()::text, 'booked_by_me', s.booked_by = auth.uid()::text,
    'booked_by', case when s.mentor_id = auth.uid()::text then s.booked_by end,
    'booking_note', case when s.mentor_id = auth.uid()::text or s.booked_by = auth.uid()::text then s.booking_note end)
$$;

create or replace function public.add_mentor_slot(p_at timestamptz, p_minutes int, p_topic text default null, p_note text default '') returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; v_id uuid;
begin
  if not _can_mentor(uid) then raise exception 'Mentor sessions open up once you''re a mentor or have a certified Skill Check score of 70%%+.' using errcode = 'P0001'; end if;
  if p_at < now() + interval '30 minutes' or p_at > now() + interval '60 days' then raise exception 'Pick a time between 30 minutes and 60 days from now.' using errcode = 'P0001'; end if;
  if p_minutes not in (15, 30, 45, 60, 90) then raise exception 'Sessions are 15, 30, 45, 60 or 90 minutes.' using errcode = 'P0001'; end if;
  if (select count(*) from mentor_slots where mentor_id = uid and status <> 'cancelled' and starts_at > now()) >= 20 then
    raise exception 'You have 20 upcoming slots. That''s the limit.' using errcode = 'P0001';
  end if;
  if exists (select 1 from mentor_slots where mentor_id = uid and status <> 'cancelled'
             and tstzrange(starts_at, starts_at + make_interval(mins => minutes)) && tstzrange(p_at, p_at + make_interval(mins => p_minutes))) then
    raise exception 'That overlaps another slot of yours.' using errcode = 'P0001';
  end if;
  insert into mentor_slots (mentor_id, starts_at, minutes, topic, note)
  values (uid, p_at, p_minutes, nullif(p_topic, ''), left(coalesce(p_note, ''), 200)) returning id into v_id;
  return v_id;
end $$;

/** Open upcoming slots of one mentor (plus any you booked or own). */
create or replace function public.mentor_slots_for(p_mentor text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(_slot_json(s) order by s.starts_at), '[]') from mentor_slots s
  where s.mentor_id = p_mentor and s.starts_at > now() - make_interval(mins => s.minutes)
    and (s.status = 'open' or s.mentor_id = auth.uid()::text or s.booked_by = auth.uid()::text)
    and s.status <> 'cancelled'
    and not exists (select 1 from blocks b where (b.blocker_id = p_mentor and b.blocked_id = auth.uid()::text) or (b.blocker_id = auth.uid()::text and b.blocked_id = p_mentor))
$$;

/** Sessions you teach or booked, upcoming first. */
create or replace function public.my_mentor_sessions() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(_slot_json(s) || jsonb_build_object(
      'mentor_name', (select coalesce(nullif(name, ''), username) from profiles where id = s.mentor_id),
      'booker_name', (select coalesce(nullif(name, ''), username) from profiles where id = s.booked_by)) order by s.starts_at), '[]')
  from mentor_slots s
  where (s.mentor_id = auth.uid()::text or s.booked_by = auth.uid()::text) and s.status <> 'cancelled'
    and s.starts_at > now() - interval '1 day'
$$;

/** Mentors open to sessions right now: who has open upcoming slots. */
create or replace function public.mentors_with_slots(p_topic text default null) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(x order by x->>'next'), '[]') from (
    select jsonb_build_object('mentor_id', s.mentor_id, 'name', coalesce(nullif(p.name, ''), p.username), 'username', p.username,
      'next', min(s.starts_at), 'open', count(*), 'topics', array_remove(array_agg(distinct s.topic), null)) x
    from mentor_slots s join profiles p on p.id = s.mentor_id
    where s.status = 'open' and s.starts_at > now() and not p.banned and (p_topic is null or s.topic = p_topic)
      and s.mentor_id <> auth.uid()::text
      and not exists (select 1 from blocks b where (b.blocker_id = s.mentor_id and b.blocked_id = auth.uid()::text) or (b.blocker_id = auth.uid()::text and b.blocked_id = s.mentor_id))
    group by s.mentor_id, p.name, p.username) t
$$;

create or replace function public.book_mentor_slot(p_slot uuid, p_note text default '') returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; s mentor_slots; me profiles; cid text;
begin
  select * into s from mentor_slots where id = p_slot for update;
  if s.id is null or s.status <> 'open' or s.starts_at < now() + interval '10 minutes' then raise exception 'That slot isn''t available any more.' using errcode = 'P0001'; end if;
  if s.mentor_id = uid then raise exception 'That''s your own slot.' using errcode = 'P0001'; end if;
  if exists (select 1 from blocks where (blocker_id = uid and blocked_id = s.mentor_id) or (blocker_id = s.mentor_id and blocked_id = uid)) then raise exception 'not allowed'; end if;
  if (select count(*) from mentor_slots where booked_by = uid and status = 'booked' and starts_at > now()) >= 3 then
    raise exception 'You have 3 upcoming sessions booked. Finish one first.' using errcode = 'P0001';
  end if;
  select * into me from profiles where id = uid;
  update mentor_slots set status = 'booked', booked_by = uid, booked_at = now(), booking_note = left(coalesce(p_note, ''), 300) where id = p_slot;
  -- A DM between the two, so they can share the call link and notes.
  select c.id into cid from conversations c
   where c.kind = 'dm' and exists (select 1 from conversation_members where conversation_id = c.id and user_id = uid)
     and exists (select 1 from conversation_members where conversation_id = c.id and user_id = s.mentor_id) limit 1;
  if cid is null then
    insert into conversations (kind, title, emoji, created_by) values ('dm', 'DM', '', uid) returning id into cid;
    insert into conversation_members (conversation_id, user_id, accepted) values (cid, uid, true), (cid, s.mentor_id, true);
  else
    update conversation_members set accepted = true where conversation_id = cid;
  end if;
  insert into notifications (user_id, icon, text, href)
  values (s.mentor_id, 'calendar', coalesce(nullif(me.name, ''), me.username) || ' booked your session on ' ||
          to_char(s.starts_at at time zone 'Asia/Kolkata', 'FMDy DD Mon, HH12:MI AM') || '.', '/mentor-sessions');
  return jsonb_build_object('conv_id', cid);
end $$;

/** Mentor: cancel the slot (the learner is told). Learner: drop the booking (slot reopens, mentor is told). */
create or replace function public.cancel_mentor_slot(p_slot uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; s mentor_slots; who text;
begin
  select * into s from mentor_slots where id = p_slot for update;
  if s.id is null then raise exception 'Session not found.' using errcode = 'P0001'; end if;
  select coalesce(nullif(name, ''), username) into who from profiles where id = uid;
  if s.mentor_id = uid then
    update mentor_slots set status = 'cancelled' where id = p_slot;
    if s.booked_by is not null and s.status = 'booked' then
      insert into notifications (user_id, icon, text, href) values (s.booked_by, 'calendar', who || ' cancelled your session on ' ||
        to_char(s.starts_at at time zone 'Asia/Kolkata', 'FMDy DD Mon, HH12:MI AM') || '. Book another time from their profile.', '/profile/' || s.mentor_id);
    end if;
  elsif s.booked_by = uid and s.status = 'booked' then
    update mentor_slots set status = 'open', booked_by = null, booked_at = null, booking_note = '' where id = p_slot;
    insert into notifications (user_id, icon, text, href) values (s.mentor_id, 'calendar', who || ' can''t make your session on ' ||
      to_char(s.starts_at at time zone 'Asia/Kolkata', 'FMDy DD Mon, HH12:MI AM') || '. The slot is open again.', '/mentor-sessions');
  else
    raise exception 'not allowed';
  end if;
end $$;

grant execute on function public.add_mentor_slot(timestamptz, int, text, text), public.mentor_slots_for(text), public.my_mentor_sessions(),
  public.mentors_with_slots(text), public.book_mentor_slot(uuid, text), public.cancel_mentor_slot(uuid) to authenticated;

-- Internal helpers: not callable over the API.
revoke execute on function public._opp_fit_detail(text, text[]), public._week_start(), public._can_mentor(text), public._slot_json(public.mentor_slots)
  from public, anon, authenticated;
revoke execute on function public.opportunity_fit(text), public.trending_hashtags(int, int), public.save_post_draft(jsonb, timestamptz, uuid),
  public.delete_post_draft(uuid), public.spotlight_current(), public.admin_set_spotlight(text, text), public.add_mentor_slot(timestamptz, int, text, text),
  public.mentor_slots_for(text), public.my_mentor_sessions(), public.mentors_with_slots(text), public.book_mentor_slot(uuid, text),
  public.cancel_mentor_slot(uuid) from public, anon;
