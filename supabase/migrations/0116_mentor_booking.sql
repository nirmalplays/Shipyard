-- Mentor role + applications + Calendly-style 1:1 booking (2026-12-18).
--  * Who can teach 1:1s: anyone with a certified Skill Check >= 70% in a topic (last 12 months; certified Pod mentors
--    are covered by this), plus members an admin approved through a mentor application (per topic).
--  * Applications: topics, experience, links, why, hours a week. Admins approve (per topic), ask for more, or reject.
--    Approval grants the Mentor role. Reapply 14 days after a rejection.
--  * Mentors set weekly hours in their own time zone, session lengths, notice, how far ahead, sessions per day, a gap
--    between sessions, days off, and can pause. Free times are computed from that, minus confirmed bookings.
--  * Students book a free time: it is confirmed at once and the time locks (shown as Busy to everyone else).
--    Or they suggest up to 3 other times: the mentor accepts one or declines. Either side can propose a new time for a
--    confirmed session (the other accepts), the learner can move to another free time, and either can cancel.
--  * The session is an in-app video room only the two of them can join, from 10 minutes before to 15 after.
--  * Reminders 24 h and 15 min before. Sessions finish themselves 2 h after the end: both joined = completed, one = no-show
--    of the other. Ratings only for completed sessions. Two no-shows in 30 days pause a learner for 7 days / a mentor's bookings.
--  * The old mentor_slots system (never used) stays for old app builds but nothing new is built on it.

-- ================================================================ schema
create table if not exists public.mentor_applications (
  id             uuid primary key default gen_random_uuid(),
  user_id        text not null references public.profiles(id) on delete cascade,
  topics         text[] not null,
  experience     text not null,
  links          jsonb not null default '{}',
  why            text not null,
  hours_per_week int not null,
  status         text not null default 'pending' check (status in ('pending', 'more_info', 'approved', 'rejected', 'withdrawn')),
  approved_topics text[] not null default '{}',
  admin_note     text not null default '',
  reviewed_by    text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  decided_at     timestamptz
);
create index if not exists mentor_applications_user_idx on public.mentor_applications(user_id, created_at desc);
create index if not exists mentor_applications_status_idx on public.mentor_applications(status, created_at);
alter table public.mentor_applications enable row level security;  -- RPCs only

create table if not exists public.mentor_topics (
  user_id    text not null references public.profiles(id) on delete cascade,
  topic      text not null references public.skill_topics(id) on delete cascade,
  granted_by text,
  granted_at timestamptz not null default now(),
  primary key (user_id, topic)
);
alter table public.mentor_topics enable row level security;

create table if not exists public.mentor_settings (
  user_id      text primary key references public.profiles(id) on delete cascade,
  tz           text not null default 'Asia/Kolkata',
  lengths      int[] not null default '{30,60}',
  notice_hours int not null default 12,
  horizon_days int not null default 21,
  max_per_day  int not null default 3,
  buffer_min   int not null default 0,
  paused       boolean not null default false,
  paused_reason text not null default '',
  updated_at   timestamptz not null default now()
);
alter table public.mentor_settings enable row level security;

create table if not exists public.mentor_hours (
  id        uuid primary key default gen_random_uuid(),
  user_id   text not null references public.profiles(id) on delete cascade,
  dow       int not null check (dow between 0 and 6),
  start_min int not null check (start_min between 0 and 1410),
  end_min   int not null check (end_min between 30 and 1440),
  check (end_min > start_min)
);
create index if not exists mentor_hours_user_idx on public.mentor_hours(user_id, dow);
alter table public.mentor_hours enable row level security;

create table if not exists public.mentor_days_off (
  user_id text not null references public.profiles(id) on delete cascade,
  day     date not null,
  primary key (user_id, day)
);
alter table public.mentor_days_off enable row level security;

create table if not exists public.mentor_bookings (
  id                uuid primary key default gen_random_uuid(),
  mentor_id         text not null references public.profiles(id) on delete cascade,
  learner_id        text not null references public.profiles(id) on delete cascade,
  starts_at         timestamptz,
  minutes           int not null check (minutes in (15, 30, 45, 60, 90)),
  topic             text references public.skill_topics(id) on delete set null,
  agenda            text not null default '',
  link              text not null default '',
  learner_tz        text not null default 'Asia/Kolkata',
  status            text not null check (status in ('pending', 'confirmed', 'declined', 'expired', 'cancelled', 'completed', 'no_show', 'missed')),
  kind              text not null check (kind in ('slot', 'request')),
  proposals         timestamptz[],
  proposed_by       text,
  cancelled_by      text,
  cancel_reason     text not null default '',
  no_show_by        text check (no_show_by in ('mentor', 'learner')),
  mentor_joined_at  timestamptz,
  learner_joined_at timestamptz,
  reminded_24       boolean not null default false,
  reminded_15       boolean not null default false,
  created_at        timestamptz not null default now(),
  decided_at        timestamptz
);
create index if not exists mentor_bookings_mentor_idx on public.mentor_bookings(mentor_id, starts_at);
create index if not exists mentor_bookings_learner_idx on public.mentor_bookings(learner_id, starts_at);
create index if not exists mentor_bookings_open_idx on public.mentor_bookings(status, starts_at) where status in ('pending', 'confirmed');
alter table public.mentor_bookings enable row level security;

-- ================================================================ helpers
create or replace function public._fmt_at(p_t timestamptz, p_tz text) returns text
language sql stable set search_path = public, pg_temp as $$
  select to_char(p_t at time zone coalesce(nullif(p_tz, ''), 'Asia/Kolkata'), 'FMDy DD Mon, FMHH12:MI AM')
$$;

create or replace function public._pname(p_uid text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(nullif(name, ''), username, 'Someone') from profiles where id = p_uid
$$;

/** Topics p_uid can teach 1:1: certified (Skill Check >= 70%, last 12 months) or approved by an admin. */
create or replace function public._teach_topics(p_uid text) returns table (topic text, source text, pct int)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.topic, 'certified', max(c.pct)::int from skill_certs c
   where c.user_id = p_uid and c.pct >= 70 and c.taken_at > now() - interval '365 days'
   group by c.topic
  union all
  select m.topic, 'approved', null::int from mentor_topics m
   where m.user_id = p_uid
     and not exists (select 1 from skill_certs c where c.user_id = p_uid and c.topic = m.topic and c.pct >= 70 and c.taken_at > now() - interval '365 days')
$$;

create or replace function public._can_teach(p_uid text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from profiles p where p.id = p_uid and not p.banned and coalesce(p.suspended_until, now() - interval '1 second') < now())
     and exists (select 1 from public._teach_topics(p_uid))
$$;

create or replace function public._blocked_pair(a text, b text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;

/**
 * A mentor's bookable start times between p_from and p_to for a session of p_minutes (30-minute grid inside their
 * weekly hours, in their time zone), each marked busy when a confirmed session (plus the gap) overlaps it or that day
 * is full. Respects notice, how far ahead, days off and pause. p_ignore leaves one booking out (moving it).
 */
create or replace function public._mentor_grid(p_mentor text, p_minutes int, p_from timestamptz, p_to timestamptz, p_ignore uuid default null)
returns table (at timestamptz, busy boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  with win as (
    select st.tz, st.buffer_min, st.max_per_day,
           greatest(p_from, now() + make_interval(hours => st.notice_hours)) lo,
           least(p_to, now() + make_interval(days => st.horizon_days)) hi
    from mentor_settings st where st.user_id = p_mentor and not st.paused
  ), days as (
    select g::date d, w.* from win w,
      generate_series((w.lo at time zone w.tz)::date::timestamp, (w.hi at time zone w.tz)::date::timestamp, interval '1 day') g
    where w.lo <= w.hi
  ), cand as (
    select distinct ((dd.d + make_interval(mins => m)) at time zone dd.tz) t, dd.d, dd.tz, dd.buffer_min, dd.max_per_day, dd.lo, dd.hi
    from days dd
    join mentor_hours h on h.user_id = p_mentor and h.dow = extract(dow from dd.d)::int
    cross join lateral generate_series(h.start_min, h.end_min - p_minutes, 30) m
    where not exists (select 1 from mentor_days_off o where o.user_id = p_mentor and o.day = dd.d)
  )
  select c.t, (
      exists (select 1 from mentor_bookings b
              where b.mentor_id = p_mentor and b.status = 'confirmed' and b.id is distinct from p_ignore
                and tstzrange(b.starts_at - make_interval(mins => c.buffer_min), b.starts_at + make_interval(mins => b.minutes + c.buffer_min))
                    && tstzrange(c.t, c.t + make_interval(mins => p_minutes)))
      or (select count(*) from mentor_bookings b
          where b.mentor_id = p_mentor and b.status = 'confirmed' and b.id is distinct from p_ignore
            and (b.starts_at at time zone c.tz)::date = c.d) >= c.max_per_day)
  from cand c
  where c.t >= c.lo and c.t <= c.hi
  order by c.t
$$;

/** Does p_uid already have a confirmed session overlapping [p_at, p_at + p_minutes) (as mentor or learner)? */
create or replace function public._busy_person(p_uid text, p_at timestamptz, p_minutes int, p_ignore uuid default null) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from mentor_bookings b
    where (b.mentor_id = p_uid or b.learner_id = p_uid) and b.status = 'confirmed' and b.id is distinct from p_ignore
      and tstzrange(b.starts_at, b.starts_at + make_interval(mins => b.minutes)) && tstzrange(p_at, p_at + make_interval(mins => p_minutes)))
$$;

/** Learner booking gate: account in good standing, no no-show pause, at most 3 open bookings. */
create or replace function public._learner_gate(p_uid text, p_mentor text) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me profiles; last_ns timestamptz;
begin
  select * into me from profiles where id = p_uid;
  if me.id is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if me.banned or me.suspended_until > now() then raise exception 'Your account can''t book sessions right now.' using errcode = 'P0001'; end if;
  if p_uid = p_mentor then raise exception 'You can''t book yourself.' using errcode = 'P0001'; end if;
  if public._blocked_pair(p_uid, p_mentor) then raise exception 'You can''t book this mentor.' using errcode = 'P0001'; end if;
  if not public._can_teach(p_mentor) then raise exception 'This member isn''t taking 1:1s.' using errcode = 'P0001'; end if;
  if (select count(*) from mentor_bookings where learner_id = p_uid and no_show_by = 'learner' and starts_at > now() - interval '30 days') >= 2 then
    select max(starts_at) into last_ns from mentor_bookings where learner_id = p_uid and no_show_by = 'learner';
    if last_ns > now() - interval '7 days' then
      raise exception 'You missed 2 sessions recently, so booking is paused until %.', public._fmt_at(last_ns + interval '7 days', me_tz(p_uid)) using errcode = 'P0001';
    end if;
  end if;
  if (select count(*) from mentor_bookings where learner_id = p_uid and status in ('pending', 'confirmed') and (starts_at is null or starts_at > now())) >= 3 then
    raise exception 'You have 3 open bookings. Finish or cancel one first.' using errcode = 'P0001';
  end if;
end $$;

/** Best-known time zone of a member: their mentor settings, else their latest booking as a learner, else India. */
create or replace function public.me_tz(p_uid text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select tz from mentor_settings where user_id = p_uid),
                  (select learner_tz from mentor_bookings where learner_id = p_uid order by created_at desc limit 1),
                  'Asia/Kolkata')
$$;

create or replace function public._topic_name(p_topic text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select name from skill_topics where id = p_topic
$$;

create or replace function public._booking_note(p_uid text, p_text text, p_booking uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into notifications (user_id, icon, text, href) values (p_uid, 'calendar', p_text, '/booking/' || p_booking::text)
$$;

-- ================================================================ mentor applications
/** Apply (or resubmit after "more info") to teach 1:1s in topics you aren't certified in. */
create or replace function public.submit_mentor_application(p_topics text[], p_experience text, p_links jsonb, p_why text, p_hours int) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; me profiles; cur mentor_applications; v_id uuid; t text; k text; v text; v_links jsonb := '{}';
begin
  select * into me from profiles where id = uid;
  if me.id is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if me.banned or me.suspended_until > now() then raise exception 'Your account can''t apply right now.' using errcode = 'P0001'; end if;
  if coalesce(array_length(p_topics, 1), 0) not between 1 and 5 then raise exception 'Pick 1 to 5 topics.' using errcode = 'P0001'; end if;
  foreach t in array p_topics loop
    if not exists (select 1 from skill_topics where id = t) then raise exception 'Unknown topic.' using errcode = 'P0001'; end if;
  end loop;
  if length(trim(coalesce(p_experience, ''))) < 80 then raise exception 'Tell us a bit more about your experience (80+ characters).' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_why, ''))) < 40 then raise exception 'Say why you''d be a good mentor (40+ characters).' using errcode = 'P0001'; end if;
  if coalesce(p_hours, 0) not between 1 and 40 then raise exception 'Hours a week should be 1 to 40.' using errcode = 'P0001'; end if;
  for k in select unnest(array['github', 'linkedin', 'portfolio']) loop
    v := trim(coalesce(p_links ->> k, ''));
    if v <> '' then
      if v !~* '^https://[^\s]+$' or length(v) > 200 then raise exception 'Links must be full https:// addresses.' using errcode = 'P0001'; end if;
      v_links := v_links || jsonb_build_object(k, v);
    end if;
  end loop;
  if v_links = '{}' then raise exception 'Add at least one link: GitHub, LinkedIn or a portfolio.' using errcode = 'P0001'; end if;

  select * into cur from mentor_applications where user_id = uid order by created_at desc limit 1;
  if cur.id is not null and cur.status = 'rejected' and cur.decided_at > now() - interval '14 days' then
    raise exception 'You can apply again from %.', public._fmt_at(cur.decided_at + interval '14 days', public.me_tz(uid)) using errcode = 'P0001';
  end if;
  if cur.id is not null and cur.status in ('pending', 'more_info') then
    update mentor_applications set topics = p_topics, experience = left(trim(p_experience), 1500), links = v_links, why = left(trim(p_why), 800),
      hours_per_week = p_hours, status = 'pending', updated_at = now() where id = cur.id;
    v_id := cur.id;
  else
    insert into mentor_applications (user_id, topics, experience, links, why, hours_per_week)
    values (uid, p_topics, left(trim(p_experience), 1500), v_links, left(trim(p_why), 800), p_hours) returning id into v_id;
  end if;
  insert into notifications (user_id, icon, text, href)
  select a.id, 'calendar', public._pname(uid) || ' applied to be a mentor (' || array_to_string(array(select name from skill_topics where id = any(p_topics)), ', ') || ').', '/admin'
  from profiles a where a.is_admin and a.id <> uid;
  return v_id;
end $$;

create or replace function public.withdraw_mentor_application() returns void
language sql security definer set search_path = public, pg_temp as $$
  update mentor_applications set status = 'withdrawn', updated_at = now()
  where user_id = auth.uid()::text and status in ('pending', 'more_info')
$$;

/** Everything the Mentors screen needs about me as a (possible) mentor. */
create or replace function public.my_mentor_standing() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'can_teach', public._can_teach(auth.uid()::text),
    'topics', coalesce((select jsonb_agg(jsonb_build_object('topic', t.topic, 'name', st.name, 'source', t.source, 'pct', t.pct) order by st.name)
                        from public._teach_topics(auth.uid()::text) t join skill_topics st on st.id = t.topic), '[]'),
    'application', (select to_jsonb(a) - 'reviewed_by' from mentor_applications a where a.user_id = auth.uid()::text order by a.created_at desc limit 1),
    'settings', (select to_jsonb(s) from mentor_settings s where s.user_id = auth.uid()::text),
    'hours', coalesce((select jsonb_agg(jsonb_build_object('dow', h.dow, 'start', h.start_min, 'end', h.end_min) order by h.dow, h.start_min)
                       from mentor_hours h where h.user_id = auth.uid()::text), '[]'),
    'days_off', coalesce((select jsonb_agg(d.day order by d.day) from mentor_days_off d where d.user_id = auth.uid()::text and d.day >= current_date), '[]'),
    'requests', (select count(*) from mentor_bookings b where b.status in ('pending', 'confirmed') and b.proposals is not null
                   and b.proposed_by <> auth.uid()::text and (b.mentor_id = auth.uid()::text or b.learner_id = auth.uid()::text)),
    'completed', (select count(*) from mentor_bookings b where b.mentor_id = auth.uid()::text and b.status = 'completed'))
$$;

/** Mentor availability: time zone, lengths, rules, weekly hours [{dow,start,end}] (minutes), days off [dates]. */
create or replace function public.save_mentor_settings(p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; v_tz text := coalesce(p ->> 'tz', 'Asia/Kolkata'); v_lengths int[]; h jsonb; o jsonb; d text; n int := 0;
begin
  if not public._can_teach(uid) then raise exception 'Mentor settings open up once you''re certified (70%%+) or an approved mentor.' using errcode = 'P0001'; end if;
  if not exists (select 1 from pg_timezone_names where name = v_tz) then raise exception 'Unknown time zone.' using errcode = 'P0001'; end if;
  select coalesce(array_agg(distinct x::int order by x::int), '{}') into v_lengths from jsonb_array_elements_text(coalesce(p -> 'lengths', '[30,60]')) x;
  if v_lengths = '{}' or not v_lengths <@ array[15, 30, 45, 60, 90] then raise exception 'Session lengths are 15, 30, 45, 60 or 90 minutes.' using errcode = 'P0001'; end if;
  insert into mentor_settings (user_id, tz, lengths, notice_hours, horizon_days, max_per_day, buffer_min, paused, paused_reason, updated_at)
  values (uid, v_tz, v_lengths,
    least(greatest(coalesce((p ->> 'notice_hours')::int, 12), 1), 72),
    least(greatest(coalesce((p ->> 'horizon_days')::int, 21), 7), 60),
    least(greatest(coalesce((p ->> 'max_per_day')::int, 3), 1), 12),
    least(greatest(coalesce((p ->> 'buffer_min')::int, 0), 0), 30),
    coalesce((p ->> 'paused')::boolean, false), '', now())
  on conflict (user_id) do update set tz = excluded.tz, lengths = excluded.lengths, notice_hours = excluded.notice_hours,
    horizon_days = excluded.horizon_days, max_per_day = excluded.max_per_day, buffer_min = excluded.buffer_min,
    paused = excluded.paused, paused_reason = case when excluded.paused then mentor_settings.paused_reason else '' end, updated_at = now();

  if p ? 'hours' then
    delete from mentor_hours where user_id = uid;
    for h in select * from jsonb_array_elements(coalesce(p -> 'hours', '[]')) loop
      n := n + 1;
      if n > 21 then raise exception 'Up to 21 time blocks a week.' using errcode = 'P0001'; end if;
      if (h ->> 'dow')::int not between 0 and 6 or (h ->> 'start')::int % 30 <> 0 or (h ->> 'end')::int % 30 <> 0
         or (h ->> 'start')::int < 0 or (h ->> 'end')::int > 1440 or (h ->> 'end')::int - (h ->> 'start')::int < 30 then
        raise exception 'Each block needs a day and a start and end on the half hour, at least 30 minutes long.' using errcode = 'P0001';
      end if;
      if exists (select 1 from mentor_hours x where x.user_id = uid and x.dow = (h ->> 'dow')::int
                 and int4range(x.start_min, x.end_min) && int4range((h ->> 'start')::int, (h ->> 'end')::int)) then
        raise exception 'Two of your time blocks overlap on the same day.' using errcode = 'P0001';
      end if;
      insert into mentor_hours (user_id, dow, start_min, end_min) values (uid, (h ->> 'dow')::int, (h ->> 'start')::int, (h ->> 'end')::int);
    end loop;
  end if;
  if p ? 'days_off' then
    delete from mentor_days_off where user_id = uid;
    for d in select * from jsonb_array_elements_text(coalesce(p -> 'days_off', '[]')) limit 60 loop
      if d::date >= current_date then insert into mentor_days_off (user_id, day) values (uid, d::date) on conflict do nothing; end if;
    end loop;
  end if;
end $$;

-- ================================================================ booking
/** A mentor's booking page: profile bits, teach topics, rules, and the free / busy grid for a session length. */
create or replace function public.mentor_availability(p_mentor text, p_minutes int default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare st mentor_settings; v_len int;
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if public._blocked_pair(auth.uid()::text, p_mentor) then raise exception 'You can''t book this mentor.' using errcode = 'P0001'; end if;
  select * into st from mentor_settings where user_id = p_mentor;
  v_len := case when st.user_id is not null and p_minutes = any(st.lengths) then p_minutes else coalesce(st.lengths[1], 30) end;
  return jsonb_build_object(
    'mentor', (select jsonb_build_object('id', p.id, 'name', coalesce(nullif(p.name, ''), p.username), 'username', p.username, 'college', p.college)
               from profiles p where p.id = p_mentor),
    'can_teach', public._can_teach(p_mentor),
    'topics', coalesce((select jsonb_agg(jsonb_build_object('topic', t.topic, 'name', s.name, 'source', t.source,
                                  'pct', case when public._scores_visible(p_mentor) then t.pct end) order by s.name)
                        from public._teach_topics(p_mentor) t join skill_topics s on s.id = t.topic), '[]'),
    'tz', coalesce(st.tz, 'Asia/Kolkata'), 'lengths', to_jsonb(coalesce(st.lengths, '{30}')), 'minutes', v_len,
    'paused', coalesce(st.paused, false), 'set_up', st.user_id is not null and exists (select 1 from mentor_hours h where h.user_id = p_mentor),
    'notice_hours', coalesce(st.notice_hours, 12),
    'rating', (select jsonb_build_object('avg', round(avg(stars)::numeric, 2), 'count', count(*)) from mentor_ratings_counted where mentor_id = p_mentor),
    'completed', (select count(*) from mentor_bookings where mentor_id = p_mentor and status = 'completed'),
    'grid', coalesce((select jsonb_agg(jsonb_build_object('at', g.at, 'busy', g.busy) order by g.at)
                      from public._mentor_grid(p_mentor, v_len, now(), now() + interval '60 days') g), '[]'));
end $$;

/** Book a free time of a mentor. Confirmed at once; the time locks for everyone else. */
create or replace function public.book_mentor(p_mentor text, p_at timestamptz, p_minutes int, p_topic text, p_agenda text, p_link text default '', p_tz text default 'Asia/Kolkata') returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; v_id uuid; v_tz text := coalesce(nullif(p_tz, ''), 'Asia/Kolkata');
begin
  perform public._learner_gate(uid, p_mentor);
  if not exists (select 1 from public._teach_topics(p_mentor) t where t.topic = p_topic) then raise exception 'Pick one of this mentor''s topics.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_agenda, ''))) < 10 then raise exception 'Say what you want help with (a sentence is enough).' using errcode = 'P0001'; end if;
  if coalesce(p_link, '') <> '' and (p_link !~* '^https://[^\s]+$' or length(p_link) > 300) then raise exception 'The link must be a full https:// address.' using errcode = 'P0001'; end if;
  if not exists (select 1 from pg_timezone_names where name = v_tz) then v_tz := 'Asia/Kolkata'; end if;
  -- One booking at a time per mentor: two people can't take the same time.
  perform pg_advisory_xact_lock(hashtext('mentor-book:' || p_mentor));
  if not exists (select 1 from public._mentor_grid(p_mentor, p_minutes, p_at, p_at) g where g.at = p_at and not g.busy) then
    raise exception 'That time was just taken or isn''t open any more. Pick another.' using errcode = 'P0001';
  end if;
  if public._busy_person(uid, p_at, p_minutes) then raise exception 'You already have a session at that time.' using errcode = 'P0001'; end if;
  insert into mentor_bookings (mentor_id, learner_id, starts_at, minutes, topic, agenda, link, learner_tz, status, kind, decided_at)
  values (p_mentor, uid, p_at, p_minutes, p_topic, left(trim(p_agenda), 600), coalesce(p_link, ''), v_tz, 'confirmed', 'slot', now())
  returning id into v_id;
  perform public._booking_note(p_mentor, public._pname(uid) || ' booked a 1:1 on ' || public._fmt_at(p_at, public.me_tz(p_mentor))
    || ' · ' || coalesce(public._topic_name(p_topic), 'session') || ': "' || left(trim(p_agenda), 60) || '"', v_id);
  return v_id;
end $$;

/** None of the free times work: suggest up to 3 times. The mentor accepts one or declines. */
create or replace function public.suggest_mentor_times(p_mentor text, p_times timestamptz[], p_minutes int, p_topic text, p_agenda text, p_link text default '', p_tz text default 'Asia/Kolkata') returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; v_id uuid; t timestamptz; v_tz text := coalesce(nullif(p_tz, ''), 'Asia/Kolkata');
begin
  perform public._learner_gate(uid, p_mentor);
  if not exists (select 1 from public._teach_topics(p_mentor) x where x.topic = p_topic) then raise exception 'Pick one of this mentor''s topics.' using errcode = 'P0001'; end if;
  if p_minutes not in (15, 30, 45, 60, 90) then raise exception 'Sessions are 15, 30, 45, 60 or 90 minutes.' using errcode = 'P0001'; end if;
  if coalesce(array_length(p_times, 1), 0) not between 1 and 3 then raise exception 'Suggest 1 to 3 times.' using errcode = 'P0001'; end if;
  foreach t in array p_times loop
    if t < now() + interval '2 hours' or t > now() + interval '60 days' then raise exception 'Suggest times between 2 hours and 60 days from now.' using errcode = 'P0001'; end if;
  end loop;
  if length(trim(coalesce(p_agenda, ''))) < 10 then raise exception 'Say what you want help with (a sentence is enough).' using errcode = 'P0001'; end if;
  if coalesce(p_link, '') <> '' and (p_link !~* '^https://[^\s]+$' or length(p_link) > 300) then raise exception 'The link must be a full https:// address.' using errcode = 'P0001'; end if;
  if not exists (select 1 from pg_timezone_names where name = v_tz) then v_tz := 'Asia/Kolkata'; end if;
  insert into mentor_bookings (mentor_id, learner_id, minutes, topic, agenda, link, learner_tz, status, kind, proposals, proposed_by)
  values (p_mentor, uid, p_minutes, p_topic, left(trim(p_agenda), 600), coalesce(p_link, ''), v_tz, 'pending', 'request',
          array(select distinct x from unnest(p_times) x order by x), uid)
  returning id into v_id;
  perform public._booking_note(p_mentor, public._pname(uid) || ' asked for a 1:1 at ' || array_length(p_times, 1)
    || case when array_length(p_times, 1) = 1 then ' time' else ' possible times' end || ' · ' || coalesce(public._topic_name(p_topic), 'session') || '. Pick one or decline.', v_id);
  return v_id;
end $$;

/** Accept one of the proposed times (a new request, or a reschedule the other side proposed). */
create or replace function public.accept_booking_time(p_id uuid, p_at timestamptz) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; b mentor_bookings; other text;
begin
  select * into b from mentor_bookings where id = p_id;
  if b.id is null or uid not in (b.mentor_id, b.learner_id) then raise exception 'Booking not found.' using errcode = 'P0001'; end if;
  if b.proposals is null or b.proposed_by = uid or b.status not in ('pending', 'confirmed') then raise exception 'There''s nothing to answer here.' using errcode = 'P0001'; end if;
  if not (p_at = any(b.proposals)) or p_at < now() + interval '15 minutes' then raise exception 'Pick one of the suggested times that hasn''t passed.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('mentor-book:' || b.mentor_id));
  if public._busy_person(b.mentor_id, p_at, b.minutes, b.id) then raise exception 'The mentor already has a session at that time.' using errcode = 'P0001'; end if;
  if public._busy_person(b.learner_id, p_at, b.minutes, b.id) then raise exception 'The learner already has a session at that time.' using errcode = 'P0001'; end if;
  update mentor_bookings set starts_at = p_at, status = 'confirmed', proposals = null, proposed_by = null, decided_at = now(),
    reminded_24 = false, reminded_15 = false where id = p_id;
  other := case when uid = b.mentor_id then b.learner_id else b.mentor_id end;
  perform public._booking_note(other, public._pname(uid) || case when b.status = 'pending' then ' accepted your 1:1 for ' else ' agreed to move your 1:1 to ' end
    || public._fmt_at(p_at, public.me_tz(other)) || '.', p_id);
end $$;

/** Decline proposed times: a new request is declined; a proposed reschedule keeps the original time. */
create or replace function public.decline_booking_times(p_id uuid, p_reason text default '') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; b mentor_bookings; other text;
begin
  select * into b from mentor_bookings where id = p_id;
  if b.id is null or uid not in (b.mentor_id, b.learner_id) then raise exception 'Booking not found.' using errcode = 'P0001'; end if;
  if b.proposals is null or b.proposed_by = uid then raise exception 'There''s nothing to answer here.' using errcode = 'P0001'; end if;
  other := case when uid = b.mentor_id then b.learner_id else b.mentor_id end;
  if b.status = 'pending' then
    update mentor_bookings set status = 'declined', cancel_reason = left(trim(coalesce(p_reason, '')), 300), cancelled_by = uid, decided_at = now(), proposals = null where id = p_id;
    perform public._booking_note(other, public._pname(uid) || ' can''t do those times' || case when coalesce(trim(p_reason), '') <> '' then ': "' || left(trim(p_reason), 80) || '"' else '' end
      || '. Book one of their free times instead.', p_id);
  else
    update mentor_bookings set proposals = null, proposed_by = null where id = p_id;
    perform public._booking_note(other, public._pname(uid) || ' kept your 1:1 at the original time, ' || public._fmt_at(b.starts_at, public.me_tz(other)) || '.', p_id);
  end if;
end $$;

/** Either side of a confirmed upcoming session proposes up to 3 new times; the other accepts one or keeps the original. */
create or replace function public.propose_booking_times(p_id uuid, p_times timestamptz[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; b mentor_bookings; t timestamptz; other text;
begin
  select * into b from mentor_bookings where id = p_id;
  if b.id is null or uid not in (b.mentor_id, b.learner_id) then raise exception 'Booking not found.' using errcode = 'P0001'; end if;
  if b.status <> 'confirmed' or b.starts_at < now() then raise exception 'Only upcoming confirmed sessions can be moved.' using errcode = 'P0001'; end if;
  if coalesce(array_length(p_times, 1), 0) not between 1 and 3 then raise exception 'Suggest 1 to 3 times.' using errcode = 'P0001'; end if;
  foreach t in array p_times loop
    if t < now() + interval '2 hours' or t > now() + interval '60 days' then raise exception 'Suggest times between 2 hours and 60 days from now.' using errcode = 'P0001'; end if;
  end loop;
  update mentor_bookings set proposals = array(select distinct x from unnest(p_times) x order by x), proposed_by = uid where id = p_id;
  other := case when uid = b.mentor_id then b.learner_id else b.mentor_id end;
  perform public._booking_note(other, public._pname(uid) || ' asked to move your 1:1 (' || public._fmt_at(b.starts_at, public.me_tz(other)) || '). Pick a new time or keep it.', p_id);
end $$;

/** Learner: move a confirmed session to another free time of the mentor, instantly. */
create or replace function public.move_booking(p_id uuid, p_at timestamptz) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; b mentor_bookings;
begin
  select * into b from mentor_bookings where id = p_id;
  if b.id is null or b.learner_id <> uid then raise exception 'Booking not found.' using errcode = 'P0001'; end if;
  if b.status <> 'confirmed' or b.starts_at < now() then raise exception 'Only upcoming confirmed sessions can be moved.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('mentor-book:' || b.mentor_id));
  if not exists (select 1 from public._mentor_grid(b.mentor_id, b.minutes, p_at, p_at, b.id) g where g.at = p_at and not g.busy) then
    raise exception 'That time was just taken or isn''t open any more. Pick another.' using errcode = 'P0001';
  end if;
  if public._busy_person(uid, p_at, b.minutes, b.id) then raise exception 'You already have a session at that time.' using errcode = 'P0001'; end if;
  update mentor_bookings set starts_at = p_at, proposals = null, proposed_by = null, reminded_24 = false, reminded_15 = false where id = p_id;
  perform public._booking_note(b.mentor_id, public._pname(uid) || ' moved your 1:1 from ' || public._fmt_at(b.starts_at, public.me_tz(b.mentor_id))
    || ' to ' || public._fmt_at(p_at, public.me_tz(b.mentor_id)) || '.', p_id);
end $$;

/** Cancel (either side, or an admin). A request the learner withdraws, or a confirmed session; the time frees up. */
create or replace function public.cancel_booking(p_id uuid, p_reason text default '') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; b mentor_bookings; who text; t text;
begin
  select * into b from mentor_bookings where id = p_id;
  if b.id is null or (uid not in (b.mentor_id, b.learner_id) and not public.is_admin()) then raise exception 'Booking not found.' using errcode = 'P0001'; end if;
  if b.status not in ('pending', 'confirmed') or (b.starts_at is not null and b.starts_at + make_interval(mins => b.minutes) < now()) then
    raise exception 'This session can''t be cancelled any more.' using errcode = 'P0001';
  end if;
  if b.status = 'confirmed' and length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Add a short reason for the other person.' using errcode = 'P0001'; end if;
  update mentor_bookings set status = 'cancelled', cancelled_by = uid, cancel_reason = left(trim(coalesce(p_reason, '')), 300), proposals = null, decided_at = now() where id = p_id;
  who := case when uid = b.mentor_id then 'mentor' when uid = b.learner_id then 'learner' else 'admin' end;
  t := case when b.starts_at is not null then ' on ' || public._fmt_at(b.starts_at, 'Asia/Kolkata') else '' end;
  if who <> 'mentor' then
    perform public._booking_note(b.mentor_id, case when who = 'admin' then 'Shipyard' else public._pname(uid) end || ' cancelled the 1:1'
      || case when b.starts_at is not null then ' on ' || public._fmt_at(b.starts_at, public.me_tz(b.mentor_id)) else ' request' end
      || case when coalesce(trim(p_reason), '') <> '' then ': "' || left(trim(p_reason), 80) || '"' else '' end || '. The time is free again.', p_id);
  end if;
  if who <> 'learner' then
    perform public._booking_note(b.learner_id, case when who = 'admin' then 'Shipyard' else public._pname(uid) end || ' cancelled your 1:1'
      || case when b.starts_at is not null then ' on ' || public._fmt_at(b.starts_at, b.learner_tz) else '' end
      || case when coalesce(trim(p_reason), '') <> '' then ': "' || left(trim(p_reason), 80) || '"' else '' end || '. Book another time from their page.', p_id);
  end if;
end $$;

/** After a no-show: two in 30 days pauses a mentor's bookings (admins told) or tells the learner booking is paused. */
create or replace function public._no_show_penalty(p_uid text, p_role text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (select count(*) from mentor_bookings where no_show_by = p_role and starts_at > now() - interval '30 days'
        and ((p_role = 'mentor' and mentor_id = p_uid) or (p_role = 'learner' and learner_id = p_uid))) < 2 then return; end if;
  if p_role = 'mentor' then
    update mentor_settings set paused = true, paused_reason = 'Paused after 2 missed sessions in 30 days.' where user_id = p_uid and not paused;
    if found then
      insert into notifications (user_id, icon, text, href) values (p_uid, 'calendar', 'You missed 2 sessions in 30 days, so new bookings are paused. Turn them back on in Mentor settings when you''re ready.', '/mentor-settings');
      insert into notifications (user_id, icon, text, href)
      select a.id, 'calendar', public._pname(p_uid) || ' missed 2 mentor sessions in 30 days. Their bookings were paused.', '/admin' from profiles a where a.is_admin;
    end if;
  else
    insert into notifications (user_id, icon, text, href) values (p_uid, 'calendar', 'You missed 2 booked sessions in 30 days, so booking is paused for 7 days.', '/mentors?tab=bookings');
  end if;
end $$;

/** Close a session: completed (sends the rating nudge) or a no-show of one side. */
create or replace function public._finish_booking(p_id uuid, p_status text, p_no_show text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare b mentor_bookings;
begin
  update mentor_bookings set status = p_status, no_show_by = p_no_show, decided_at = now() where id = p_id and status = 'confirmed' returning * into b;
  if b.id is null then return; end if;
  if p_status = 'completed' then
    insert into rating_nudges (kind, ref_id) values ('session', p_id::text) on conflict do nothing;
    insert into notifications (user_id, icon, text, href)
    values (b.learner_id, 'star', 'How was your 1:1 with ' || public._pname(b.mentor_id) || '? Rate it in a tap.', '/mentors?rate=1');
  elsif p_no_show is not null then
    perform public._no_show_penalty(case when p_no_show = 'mentor' then b.mentor_id else b.learner_id end, p_no_show);
  end if;
end $$;

/** After the start: the mentor marks it completed or the learner a no-show; the learner can mark completed or report the mentor. */
create or replace function public.finish_booking(p_id uuid, p_outcome text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; b mentor_bookings;
begin
  select * into b from mentor_bookings where id = p_id;
  if b.id is null or uid not in (b.mentor_id, b.learner_id) then raise exception 'Booking not found.' using errcode = 'P0001'; end if;
  if b.status <> 'confirmed' or b.starts_at > now() then raise exception 'You can close a session once it has started.' using errcode = 'P0001'; end if;
  if p_outcome = 'completed' then perform public._finish_booking(p_id, 'completed', null);
  elsif p_outcome = 'no_show' and b.starts_at < now() - interval '10 minutes' then
    perform public._finish_booking(p_id, 'no_show', case when uid = b.mentor_id then 'learner' else 'mentor' end);
  else raise exception 'Wait 10 minutes after the start before marking a no-show.' using errcode = 'P0001';
  end if;
end $$;

/** Shape of one booking for the app, from p_uid's side. */
create or replace function public._booking_json(b mentor_bookings, p_uid text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', b.id, 'role', case when b.mentor_id = p_uid then 'mentor' else 'learner' end,
    'mentor_id', b.mentor_id, 'learner_id', b.learner_id,
    'other_id', case when b.mentor_id = p_uid then b.learner_id else b.mentor_id end,
    'other_name', public._pname(case when b.mentor_id = p_uid then b.learner_id else b.mentor_id end),
    'other_username', (select username from profiles where id = case when b.mentor_id = p_uid then b.learner_id else b.mentor_id end),
    'starts_at', b.starts_at, 'minutes', b.minutes, 'topic', b.topic, 'topic_name', public._topic_name(b.topic),
    'agenda', b.agenda, 'link', b.link, 'status', b.status, 'kind', b.kind, 'proposals', to_jsonb(b.proposals),
    'proposed_by_me', b.proposed_by = p_uid, 'cancelled_by_me', b.cancelled_by = p_uid, 'cancel_reason', b.cancel_reason,
    'no_show_by', b.no_show_by, 'created_at', b.created_at,
    'joined', case when b.mentor_id = p_uid then b.mentor_joined_at is not null else b.learner_joined_at is not null end,
    'rated', exists (select 1 from mentor_ratings r where r.rater_id = p_uid and r.kind = 'session' and r.ref_id = b.id::text))
$$;

/** My bookings, both as mentor and learner: everything open plus the last 60 days. */
create or replace function public.my_bookings() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(public._booking_json(b, auth.uid()::text) order by coalesce(b.starts_at, b.proposals[1]) nulls last), '[]')
  from mentor_bookings b
  where (b.mentor_id = auth.uid()::text or b.learner_id = auth.uid()::text)
    and (b.status in ('pending', 'confirmed') or coalesce(b.starts_at, b.created_at) > now() - interval '60 days')
$$;

create or replace function public.booking_detail(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select public._booking_json(b, auth.uid()::text) from mentor_bookings b
  where b.id = p_id and (b.mentor_id = auth.uid()::text or b.learner_id = auth.uid()::text or public.is_admin())
$$;

-- ================================================================ reminders + auto-finish (every 5 minutes)
create or replace function public._booking_sweep() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare b record; n int := 0;
begin
  -- 24 h reminder (skipped for sessions booked within the last day).
  for b in select * from mentor_bookings where status = 'confirmed' and not reminded_24
             and starts_at between now() + interval '1 hour' and now() + interval '24 hours' and coalesce(decided_at, created_at) < starts_at - interval '20 hours' loop
    update mentor_bookings set reminded_24 = true where id = b.id;
    perform public._booking_note(b.mentor_id, 'Tomorrow: 1:1 with ' || public._pname(b.learner_id) || ' at ' || public._fmt_at(b.starts_at, public.me_tz(b.mentor_id)) || '.', b.id);
    perform public._booking_note(b.learner_id, 'Tomorrow: 1:1 with ' || public._pname(b.mentor_id) || ' at ' || public._fmt_at(b.starts_at, b.learner_tz) || '.', b.id);
    n := n + 1;
  end loop;
  -- 15 min reminder.
  for b in select * from mentor_bookings where status = 'confirmed' and not reminded_15
             and starts_at between now() - interval '5 minutes' and now() + interval '15 minutes' loop
    update mentor_bookings set reminded_15 = true where id = b.id;
    perform public._booking_note(b.mentor_id, 'Your 1:1 with ' || public._pname(b.learner_id) || ' starts soon. Join from here.', b.id);
    perform public._booking_note(b.learner_id, 'Your 1:1 with ' || public._pname(b.mentor_id) || ' starts soon. Join from here.', b.id);
    n := n + 1;
  end loop;
  -- Requests nobody answered: expire after 48 h, or once every suggested time is (nearly) past.
  for b in select * from mentor_bookings where status = 'pending'
             and (created_at < now() - interval '48 hours' or (select max(x) from unnest(proposals) x) < now() + interval '30 minutes') loop
    update mentor_bookings set status = 'expired', proposals = null, decided_at = now() where id = b.id;
    perform public._booking_note(b.learner_id, public._pname(b.mentor_id) || ' didn''t answer your 1:1 request in time. Book one of their free times instead.', b.id);
    n := n + 1;
  end loop;
  -- Reschedule proposals whose times all passed: drop them (the original time stands).
  update mentor_bookings set proposals = null, proposed_by = null
   where status = 'confirmed' and proposals is not null and (select max(x) from unnest(proposals) x) < now();
  -- Finish sessions 2 h after their end: both joined = completed, one joined = no-show of the other, none = missed.
  for b in select * from mentor_bookings where status = 'confirmed' and starts_at + make_interval(mins => minutes) < now() - interval '2 hours' loop
    if b.mentor_joined_at is not null and b.learner_joined_at is not null then perform public._finish_booking(b.id, 'completed', null);
    elsif b.mentor_joined_at is not null then perform public._finish_booking(b.id, 'no_show', 'learner');
    elsif b.learner_joined_at is not null then perform public._finish_booking(b.id, 'no_show', 'mentor');
    else perform public._finish_booking(b.id, 'missed', null);
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

select cron.unschedule('shipyard-booking-sweep') where exists (select 1 from cron.job where jobname = 'shipyard-booking-sweep');
select cron.schedule('shipyard-booking-sweep', '*/5 * * * *', 'select public._booking_sweep()');

-- ================================================================ ratings: completed bookings count as sessions
create or replace function public._rateable(p_uid text, p_kind text, p_ref text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p_kind = 'class' then (
      select cl.host_id from classes cl
      where cl.id::text = p_ref and cl.host_id <> p_uid
        and cl.starts_at + make_interval(mins => cl.minutes) < now()
        and cl.starts_at + make_interval(mins => cl.minutes) > now() - interval '14 days'
        and exists (select 1 from class_rsvps r where r.class_id = cl.id and r.user_id = p_uid))
    when p_kind = 'session' then coalesce(
      (select b.mentor_id from mentor_bookings b
        where b.id::text = p_ref and b.learner_id = p_uid and b.status = 'completed'
          and b.starts_at + make_interval(mins => b.minutes) > now() - interval '14 days'),
      (select s.mentor_id from mentor_slots s
        where s.id::text = p_ref and s.booked_by = p_uid and s.status = 'booked'
          and s.starts_at + make_interval(mins => s.minutes) < now()
          and s.starts_at + make_interval(mins => s.minutes) > now() - interval '14 days'))
  end
$$;

create or replace function public.my_pending_ratings() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(x order by x->>'ended_at' desc), '[]') from (
    select jsonb_build_object('kind', 'class', 'ref_id', cl.id::text, 'title', coalesce(nullif(cl.title, ''), 'Live class'),
      'mentor_id', cl.host_id, 'mentor_name', (select coalesce(nullif(name, ''), username) from profiles where id = cl.host_id),
      'role', case when lp.mentor_id = cl.host_id then 'Mentor' else 'Sub-mentor' end,
      'ended_at', cl.starts_at + make_interval(mins => cl.minutes)) x
    from classes cl
    join class_rsvps r on r.class_id = cl.id and r.user_id = auth.uid()::text
    left join learning_pods lp on lp.id = cl.pod_id
    where cl.host_id <> auth.uid()::text
      and cl.starts_at + make_interval(mins => cl.minutes) between now() - interval '14 days' and now()
      and not exists (select 1 from mentor_ratings m where m.rater_id = auth.uid()::text and m.kind = 'class' and m.ref_id = cl.id::text)
    union all
    select jsonb_build_object('kind', 'session', 'ref_id', b.id::text, 'title', '1:1 session' || coalesce(' · ' || public._topic_name(b.topic), ''),
      'mentor_id', b.mentor_id, 'mentor_name', public._pname(b.mentor_id),
      'role', 'Mentor', 'ended_at', b.starts_at + make_interval(mins => b.minutes))
    from mentor_bookings b
    where b.learner_id = auth.uid()::text and b.status = 'completed'
      and b.starts_at + make_interval(mins => b.minutes) > now() - interval '14 days'
      and not exists (select 1 from mentor_ratings m where m.rater_id = auth.uid()::text and m.kind = 'session' and m.ref_id = b.id::text)
  ) t
$$;

create or replace function public.mentor_rating_summary(p_mentor text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'avg', round(avg(stars)::numeric, 2), 'count', count(*),
    'dist', jsonb_build_object('5', count(*) filter (where stars = 5), '4', count(*) filter (where stars = 4), '3', count(*) filter (where stars = 3),
                               '2', count(*) filter (where stars = 2), '1', count(*) filter (where stars = 1)),
    'classes', (select count(*) from classes cl where cl.host_id = p_mentor and not cl.peer and cl.starts_at < now()),
    'sessions', (select count(*) from mentor_bookings b where b.mentor_id = p_mentor and b.status = 'completed')
              + (select count(*) from mentor_slots s where s.mentor_id = p_mentor and s.status = 'booked' and s.starts_at < now()),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('stars', stars, 'comment', comment, 'kind', kind, 'at', created_at) order by created_at desc)
                        from (select * from mentor_ratings_counted where mentor_id = p_mentor and comment <> '' order by created_at desc limit 5) z), '[]'))
  from mentor_ratings_counted where mentor_id = p_mentor
$$;

-- Ranking: approved mentors too; "taught" counts completed bookings; bookable + next free time for the Book button.
create or replace function public.mentor_leaderboard(p_topic text default null, p_limit int default 50) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with stats as (
    select mentor_id, avg(stars)::numeric a, count(*) n from mentor_ratings_counted group by mentor_id
  ), prior as (
    select coalesce(avg(stars)::numeric, 4.0) m from mentor_ratings_counted
  ), people as (
    select p.id, coalesce(nullif(p.name, ''), p.username) name, p.username, p.mentor_status, p.college
    from profiles p
    where not p.banned and (p.mentor_status in ('mentor', 'submentor') or exists (select 1 from stats s where s.mentor_id = p.id)
          or exists (select 1 from public._teach_topics(p.id)))
      and (p_topic is null or exists (select 1 from public._teach_topics(p.id) t where t.topic = p_topic))
      and not exists (select 1 from blocks b where (b.blocker_id = auth.uid()::text and b.blocked_id = p.id) or (b.blocker_id = p.id and b.blocked_id = auth.uid()::text))
  )
  select coalesce(jsonb_agg(r order by (r->>'score')::numeric desc, (r->>'count')::int desc, r->>'name'), '[]') from (
    select jsonb_build_object('id', pe.id, 'name', pe.name, 'username', pe.username, 'role', pe.mentor_status, 'college', pe.college,
      'avg', round(coalesce(s.a, 0), 2), 'count', coalesce(s.n, 0),
      'score', round(((5 * (select m from prior)) + coalesce(s.a * s.n, 0)) / (5 + coalesce(s.n, 0)), 3),
      'taught', (select count(*) from classes cl where cl.host_id = pe.id and not cl.peer and cl.starts_at < now())
              + (select count(*) from mentor_slots ms where ms.mentor_id = pe.id and ms.status = 'booked' and ms.starts_at < now())
              + (select count(*) from mentor_bookings mb where mb.mentor_id = pe.id and mb.status = 'completed'),
      'open_slots', (select count(*) from mentor_slots ms where ms.mentor_id = pe.id and ms.status = 'open' and ms.starts_at > now()),
      'bookable', public._can_teach(pe.id),
      'next_free', (select min(g.at) from mentor_settings st, public._mentor_grid(pe.id, st.lengths[1], now(), now() + interval '21 days') g
                    where st.user_id = pe.id and not g.busy),
      'certs', coalesce((select jsonb_agg(jsonb_build_object('topic', c.topic, 'name', t.name, 'pct', case when public._scores_visible(pe.id) then c.pct end) order by c.pct desc)
                         from skill_certs c join skill_topics t on t.id = c.topic
                         where c.user_id = pe.id and c.pct >= 70 and c.taken_at > now() - interval '365 days'), '[]'),
      'approved', coalesce((select jsonb_agg(jsonb_build_object('topic', m.topic, 'name', t.name) order by t.name)
                            from mentor_topics m join skill_topics t on t.id = m.topic where m.user_id = pe.id), '[]')) r
    from people pe left join stats s on s.mentor_id = pe.id
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
  ) t
$$;

-- ================================================================ admin
create or replace function public.admin_mentor_applications(p_status text default 'open') returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(x order by x->>'created_at') from (
    select jsonb_build_object('id', a.id, 'user_id', a.user_id, 'name', public._pname(a.user_id), 'username', p.username, 'college', p.college,
      'rep', p.rep, 'joined', p.created_at, 'topics', to_jsonb(a.topics),
      'topic_names', to_jsonb(array(select name from skill_topics where id = any(a.topics))),
      'experience', a.experience, 'links', a.links, 'why', a.why, 'hours_per_week', a.hours_per_week, 'status', a.status,
      'approved_topics', to_jsonb(a.approved_topics), 'admin_note', a.admin_note, 'created_at', a.created_at, 'updated_at', a.updated_at,
      'certs', coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'pct', c.pct)) from skill_certs c join skill_topics t on t.id = c.topic where c.user_id = a.user_id), '[]'),
      'posts', (select count(*) from posts where author_id = a.user_id),
      'previous', (select count(*) from mentor_applications o where o.user_id = a.user_id and o.id <> a.id)) x
    from mentor_applications a join profiles p on p.id = a.user_id
    where (p_status = 'open' and a.status in ('pending', 'more_info')) or a.status = p_status
    order by a.created_at limit 200) t), '[]');
end $$;

/** Approve (some or all topics), ask for more info, or reject. Approval grants the Mentor role. */
create or replace function public.admin_review_mentor_application(p_id uuid, p_decision text, p_topics text[] default null, p_note text default '') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; a mentor_applications; v_topics text[]; v_names text;
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  select * into a from mentor_applications where id = p_id for update;
  if a.id is null then raise exception 'Application not found.' using errcode = 'P0001'; end if;
  if p_decision = 'approve' then
    v_topics := array(select t from unnest(coalesce(p_topics, a.topics)) t where t = any(a.topics));
    if coalesce(array_length(v_topics, 1), 0) = 0 then raise exception 'Pick at least one topic to approve.' using errcode = 'P0001'; end if;
    insert into mentor_topics (user_id, topic, granted_by) select a.user_id, t, uid from unnest(v_topics) t on conflict do nothing;
    update profiles set mentor_status = 'mentor' where id = a.user_id and mentor_status not in ('mentor', 'submentor');
    select string_agg(name, ', ' order by name) into v_names from skill_topics where id = any(v_topics);
    insert into member_roles (user_id, role, label, granted_by, note) values (a.user_id, 'mentor', v_names, uid, 'Mentor application')
      on conflict (user_id, role) do update set label = excluded.label, granted_by = excluded.granted_by, granted_at = now();
    update mentor_applications set status = 'approved', approved_topics = v_topics, admin_note = left(coalesce(p_note, ''), 500), reviewed_by = uid, decided_at = now(), updated_at = now() where id = p_id;
    insert into notifications (user_id, icon, text, href) values (a.user_id, 'calendar',
      'You''re a Shipyard mentor for ' || v_names || '! Set your available hours so people can book you.', '/mentor-settings');
  elsif p_decision = 'more_info' then
    if length(trim(coalesce(p_note, ''))) < 5 then raise exception 'Say what you need from them.' using errcode = 'P0001'; end if;
    update mentor_applications set status = 'more_info', admin_note = left(p_note, 500), reviewed_by = uid, updated_at = now() where id = p_id;
    insert into notifications (user_id, icon, text, href) values (a.user_id, 'calendar', 'About your mentor application: ' || left(p_note, 140), '/mentor-apply');
  elsif p_decision = 'reject' then
    update mentor_applications set status = 'rejected', admin_note = left(coalesce(p_note, ''), 500), reviewed_by = uid, decided_at = now(), updated_at = now() where id = p_id;
    insert into notifications (user_id, icon, text, href) values (a.user_id, 'calendar',
      'Your mentor application wasn''t approved this time' || case when coalesce(trim(p_note), '') <> '' then ': ' || left(p_note, 120) else '.' end
      || ' You can apply again in 14 days.', '/mentor-apply');
  else
    raise exception 'Unknown decision.' using errcode = 'P0001';
  end if;
  insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason)
  values (uid, 'mentor_application', p_id::text, a.user_id, 'mentor_' || p_decision, left(coalesce(p_note, ''), 200));
end $$;

/** Take an approved topic (or all, p_topic null) away from a mentor. Certified topics can't be removed here. */
create or replace function public.admin_revoke_mentor(p_user text, p_topic text default null, p_note text default '') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text;
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  delete from mentor_topics where user_id = p_user and (p_topic is null or topic = p_topic);
  if not exists (select 1 from mentor_topics where user_id = p_user) then
    delete from member_roles where user_id = p_user and role = 'mentor' and note = 'Mentor application';
    update profiles set mentor_status = 'none' where id = p_user and mentor_status = 'mentor'
      and not exists (select 1 from learning_pods lp where lp.mentor_id = p_user and not lp.mentor_acting);
  end if;
  insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason)
  values (uid, 'mentor', p_user || ':' || coalesce(p_topic, 'all'), p_user, 'mentor_revoke', left(coalesce(p_note, ''), 200));
end $$;

create or replace function public.admin_mentors() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(x order by x->>'name') from (
    select jsonb_build_object('id', p.id, 'name', public._pname(p.id), 'username', p.username,
      'topics', (select jsonb_agg(jsonb_build_object('topic', t.topic, 'name', s.name, 'source', t.source, 'pct', t.pct)) from public._teach_topics(p.id) t join skill_topics s on s.id = t.topic),
      'paused', coalesce((select paused from mentor_settings where user_id = p.id), false),
      'set_up', exists (select 1 from mentor_hours h where h.user_id = p.id),
      'upcoming', (select count(*) from mentor_bookings b where b.mentor_id = p.id and b.status = 'confirmed' and b.starts_at > now()),
      'completed', (select count(*) from mentor_bookings b where b.mentor_id = p.id and b.status = 'completed'),
      'no_shows', (select count(*) from mentor_bookings b where b.mentor_id = p.id and b.no_show_by = 'mentor')) x
    from profiles p where exists (select 1 from public._teach_topics(p.id))) t), '[]');
end $$;

create or replace function public.admin_bookings(p_limit int default 100) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(x order by x->>'sort' desc) from (
    select jsonb_build_object('id', b.id, 'mentor', public._pname(b.mentor_id), 'learner', public._pname(b.learner_id),
      'starts_at', b.starts_at, 'minutes', b.minutes, 'topic_name', public._topic_name(b.topic), 'status', b.status, 'kind', b.kind,
      'no_show_by', b.no_show_by, 'created_at', b.created_at, 'sort', coalesce(b.starts_at, b.created_at)) x
    from mentor_bookings b order by coalesce(b.starts_at, b.created_at) desc limit least(greatest(coalesce(p_limit, 100), 1), 500)) t), '[]');
end $$;

-- ================================================================ grants
revoke execute on function public._fmt_at(timestamptz, text), public._pname(text), public._teach_topics(text), public._can_teach(text),
  public._blocked_pair(text, text), public._mentor_grid(text, int, timestamptz, timestamptz, uuid), public._busy_person(text, timestamptz, int, uuid),
  public._learner_gate(text, text), public.me_tz(text), public._topic_name(text), public._booking_note(text, text, uuid),
  public._no_show_penalty(text, text), public._finish_booking(uuid, text, text), public._booking_json(public.mentor_bookings, text),
  public._booking_sweep(), public._rateable(text, text, text) from public, anon, authenticated;

revoke execute on function public.submit_mentor_application(text[], text, jsonb, text, int), public.withdraw_mentor_application(),
  public.my_mentor_standing(), public.save_mentor_settings(jsonb), public.mentor_availability(text, int),
  public.book_mentor(text, timestamptz, int, text, text, text, text), public.suggest_mentor_times(text, timestamptz[], int, text, text, text, text),
  public.accept_booking_time(uuid, timestamptz), public.decline_booking_times(uuid, text), public.propose_booking_times(uuid, timestamptz[]),
  public.move_booking(uuid, timestamptz), public.cancel_booking(uuid, text), public.finish_booking(uuid, text), public.my_bookings(),
  public.booking_detail(uuid), public.admin_mentor_applications(text), public.admin_review_mentor_application(uuid, text, text[], text),
  public.admin_revoke_mentor(text, text, text), public.admin_mentors(), public.admin_bookings(int) from public, anon;

grant execute on function public.submit_mentor_application(text[], text, jsonb, text, int), public.withdraw_mentor_application(),
  public.my_mentor_standing(), public.save_mentor_settings(jsonb), public.mentor_availability(text, int),
  public.book_mentor(text, timestamptz, int, text, text, text, text), public.suggest_mentor_times(text, timestamptz[], int, text, text, text, text),
  public.accept_booking_time(uuid, timestamptz), public.decline_booking_times(uuid, text), public.propose_booking_times(uuid, timestamptz[]),
  public.move_booking(uuid, timestamptz), public.cancel_booking(uuid, text), public.finish_booking(uuid, text), public.my_bookings(),
  public.booking_detail(uuid), public.admin_mentor_applications(text), public.admin_review_mentor_application(uuid, text, text[], text),
  public.admin_revoke_mentor(text, text, text), public.admin_mentors(), public.admin_bookings(int) to authenticated;

-- ================================================================ calls: booked 1:1 rooms (booking_<id>)
create or replace function public.livekit_token(p_room text) returns jsonb
language plpgsql security definer set search_path = public, private, extensions as $$
declare
  uid text := auth.uid()::text; me profiles; k text; s text; url text; allowed boolean := false; host boolean := false;
  publish boolean := false; cls classes; bk mentor_bookings; conv text; hdr text; body text; sig text; now_s bigint := extract(epoch from now())::bigint;
begin
  select * into me from profiles where id = uid;
  if me.id is null then raise exception 'Sign in first.'; end if;
  if me.banned or me.suspended_until > now() then raise exception 'Your account can''t join calls right now.' using errcode = 'P0001'; end if;
  select value into k from private.app_secrets where key = 'LIVEKIT_API_KEY';
  select value into s from private.app_secrets where key = 'LIVEKIT_API_SECRET';
  select value into url from private.app_secrets where key = 'LIVEKIT_URL';
  if k is null or s is null or url is null then raise exception 'Calls are not configured yet.' using errcode = 'P0001'; end if;

  if p_room like 'class\_%' then
    begin
      select * into cls from classes where id = substr(p_room, 7)::uuid;
    exception when invalid_text_representation then
      raise exception 'Class not found.';
    end;
    if cls.id is null then raise exception 'Class not found.'; end if;
    host := cls.host_id = uid or me.is_admin
      or (cls.conversation_id is not null and exists (select 1 from conversation_members cm where cm.conversation_id = cls.conversation_id and cm.user_id = uid and cm.role = 'captain'))
      or exists (select 1 from learning_members m where m.pod_id = cls.pod_id and m.user_id = uid and m.role in ('mentor', 'submentor', 'owner'));
    -- Public classes are open to the whole community; private Pod classes only to that Pod's members.
    -- Chat classes (study Pods, groups) are for that chat's members; group classes are open like the group itself.
    allowed := host
      or (cls.conversation_id is not null and cls.pod_id is null
          and (public.is_member(cls.conversation_id) or exists (select 1 from conversations x where x.id = cls.conversation_id and x.kind = 'open')))
      or (cls.pod_id is null and cls.conversation_id is null)
      or (cls.pod_id is not null and (public.pod_is_public(cls.pod_id) or exists (select 1 from learning_members m where m.pod_id = cls.pod_id and m.user_id = uid)));
    publish := host;           -- only hosts can use camera, mic and screen share
    if allowed then insert into class_rsvps (class_id, user_id) values (cls.id, uid) on conflict do nothing; end if;
    if now() between cls.starts_at - interval '10 minutes' and cls.starts_at + make_interval(mins => cls.minutes) then
      if cls.host_id = uid and cls.host_joined_at is null then
        update classes set host_joined_at = now() where id = cls.id;
      end if;
      perform public._award_class_rep(cls.id);
    end if;
  elsif p_room like 'booking\_%' then
    -- A booked 1:1: only the mentor and the learner, from 10 minutes before the start to 15 after the end.
    begin
      select * into bk from mentor_bookings where id = substr(p_room, 9)::uuid;
    exception when invalid_text_representation then
      raise exception 'Session not found.';
    end;
    if bk.id is null then raise exception 'Session not found.'; end if;
    if bk.status <> 'confirmed' or now() not between bk.starts_at - interval '10 minutes' and bk.starts_at + make_interval(mins => bk.minutes + 15) then
      raise exception 'The session room opens 10 minutes before the start.' using errcode = 'P0001';
    end if;
    allowed := uid in (bk.mentor_id, bk.learner_id);
    host := uid = bk.mentor_id;
    publish := true;
    if allowed then
      update mentor_bookings set mentor_joined_at = coalesce(mentor_joined_at, case when uid = bk.mentor_id then now() end),
        learner_joined_at = coalesce(learner_joined_at, case when uid = bk.learner_id then now() end) where id = bk.id;
    end if;
  elsif p_room like 'conv\_%' or p_room like 'mock\_%' then
    conv := substr(p_room, position('_' in p_room) + 1);
    allowed := public.is_member(conv) or public.is_public_group(conv);
    host := exists (select 1 from conversation_members where conversation_id = conv and user_id = uid and role in ('captain', 'mentor', 'submentor')) or me.is_admin;
    publish := true;
  end if;
  if not allowed then raise exception 'You can''t join this room.' using errcode = 'P0001'; end if;

  hdr := private.b64url(convert_to('{"alg":"HS256","typ":"JWT"}', 'utf8'));
  body := private.b64url(convert_to(jsonb_build_object(
    'iss', k, 'sub', uid, 'name', me.name, 'nbf', now_s - 10, 'exp', now_s + 4 * 3600,
    'metadata', jsonb_build_object('username', me.username, 'host', host)::text,
    'video', jsonb_build_object('room', p_room, 'roomJoin', true, 'canPublish', publish, 'canSubscribe', true,
                                'canPublishData', true, 'roomAdmin', host))::text, 'utf8'));
  sig := private.b64url(hmac(convert_to(hdr || '.' || body, 'utf8'), convert_to(s, 'utf8'), 'sha256'));
  return jsonb_build_object('url', url, 'token', hdr || '.' || body || '.' || sig, 'room', p_room, 'host', host, 'can_publish', publish);
end $$;
alter table public.mentor_settings alter column buffer_min set default 0;
