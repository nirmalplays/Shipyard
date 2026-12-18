-- 1:1 booking v2 (2026-12-18): the mentor approves every booking, requested times are held, an open-calendar mode,
-- specific dates, and a scheduling chat per booking.
--  * Two ways for a mentor to share time:
--      'hours' = only the weekly hours they set (e.g. Sat + Sun, 7-10 PM) plus any specific dates they add;
--      'open'  = an open calendar: any time inside a daily window (default 8 AM-11 PM) every day, plus specific dates.
--    Days off, notice, how far ahead, sessions a day, the gap between sessions and pause apply to both.
--  * A student picks a free time -> a request (pending). That time is HELD: nobody else can request it until the mentor
--    answers. The mentor accepts, suggests other times (the student accepts one), or declines. Only an accepted time
--    is confirmed and locks for good. Moving a confirmed session works the same way (the other side accepts).
--  * Every booking has its own chat between the two (plus system lines for each step), so they can talk it through;
--    the time only counts once it's picked in the app.
--  * Requests waiting more than 48 h since the last proposal expire.

alter table public.mentor_settings add column if not exists mode text not null default 'hours';
alter table public.mentor_settings drop constraint if exists mentor_settings_mode_check;
alter table public.mentor_settings add constraint mentor_settings_mode_check check (mode in ('hours', 'open'));
alter table public.mentor_settings add column if not exists open_start int not null default 480;
alter table public.mentor_settings add column if not exists open_end int not null default 1380;

alter table public.mentor_bookings add column if not exists proposed_at timestamptz;
update public.mentor_bookings set proposed_at = created_at where proposals is not null and proposed_at is null;

create table if not exists public.mentor_dates (
  id        uuid primary key default gen_random_uuid(),
  user_id   text not null references public.profiles(id) on delete cascade,
  day       date not null,
  start_min int not null check (start_min between 0 and 1410),
  end_min   int not null check (end_min between 30 and 1440),
  check (end_min > start_min)
);
create index if not exists mentor_dates_user_idx on public.mentor_dates(user_id, day);
alter table public.mentor_dates enable row level security;

create table if not exists public.booking_messages (
  id         bigint generated always as identity primary key,
  booking_id uuid not null references public.mentor_bookings(id) on delete cascade,
  sender_id  text references public.profiles(id) on delete cascade,   -- null = a system line
  body       text not null,
  created_at timestamptz not null default now()
);
create index if not exists booking_messages_booking_idx on public.booking_messages(booking_id, id);
alter table public.booking_messages enable row level security;
drop policy if exists booking_messages_read on public.booking_messages;
-- mentor_bookings has no client policies (RPC only), so membership is checked by a definer function.
create or replace function public._booking_member(p_id uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from mentor_bookings b where b.id = p_id
                 and (b.mentor_id = auth.uid()::text or b.learner_id = auth.uid()::text or public.is_admin()))
$$;
create policy booking_messages_read on public.booking_messages for select to authenticated using (public._booking_member(booking_id));
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'booking_messages') then
    execute 'alter publication supabase_realtime add table public.booking_messages';
  end if;
end $$;

create or replace function public._booking_sys(p_id uuid, p_text text) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into booking_messages (booking_id, sender_id, body) values (p_id, null, p_text)
$$;

/** Is p_at..+p_minutes held by an open proposal (a pending request or a proposed move) of this mentor? */
create or replace function public._held(p_mentor text, p_at timestamptz, p_minutes int, p_buffer int, p_ignore uuid default null) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from mentor_bookings b, unnest(b.proposals) x
    where b.mentor_id = p_mentor and b.status in ('pending', 'confirmed') and b.proposals is not null and b.id is distinct from p_ignore
      and tstzrange(x - make_interval(mins => p_buffer), x + make_interval(mins => b.minutes + p_buffer))
          && tstzrange(p_at, p_at + make_interval(mins => p_minutes)))
$$;

/**
 * A mentor's bookable start times between p_from and p_to for a session of p_minutes, on a 30-minute grid inside their
 * weekly hours (or the open-calendar window) and any specific dates, in their time zone. busy = a confirmed session or
 * a held request overlaps (with the gap), or the day is full. Respects notice, how far ahead, days off and pause.
 */
create or replace function public._mentor_grid(p_mentor text, p_minutes int, p_from timestamptz, p_to timestamptz, p_ignore uuid default null)
returns table (at timestamptz, busy boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  with win as (
    select st.tz, st.buffer_min, st.max_per_day, st.mode, st.open_start, st.open_end,
           greatest(p_from, now() + make_interval(hours => st.notice_hours)) lo,
           least(p_to, now() + make_interval(days => st.horizon_days)) hi
    from mentor_settings st where st.user_id = p_mentor and not st.paused
  ), days as (
    select g::date d, w.* from win w,
      generate_series((w.lo at time zone w.tz)::date::timestamp, (w.hi at time zone w.tz)::date::timestamp, interval '1 day') g
    where w.lo <= w.hi
  ), blocks as (
    select dd.*, h.start_min s, h.end_min e from days dd
      join mentor_hours h on h.user_id = p_mentor and h.dow = extract(dow from dd.d)::int where dd.mode = 'hours'
    union all
    select dd.*, dd.open_start, dd.open_end from days dd where dd.mode = 'open'
    union all
    select dd.*, x.start_min, x.end_min from days dd join mentor_dates x on x.user_id = p_mentor and x.day = dd.d
  ), cand as (
    select distinct ((b.d + make_interval(mins => m)) at time zone b.tz) t, b.d, b.tz, b.buffer_min, b.max_per_day, b.lo, b.hi
    from blocks b cross join lateral generate_series(b.s, b.e - p_minutes, 30) m
    where not exists (select 1 from mentor_days_off o where o.user_id = p_mentor and o.day = b.d)
  )
  select c.t, (
      exists (select 1 from mentor_bookings b
              where b.mentor_id = p_mentor and b.status = 'confirmed' and b.id is distinct from p_ignore
                and tstzrange(b.starts_at - make_interval(mins => c.buffer_min), b.starts_at + make_interval(mins => b.minutes + c.buffer_min))
                    && tstzrange(c.t, c.t + make_interval(mins => p_minutes)))
      or public._held(p_mentor, c.t, p_minutes, c.buffer_min, p_ignore)
      or (select count(*) from mentor_bookings b
          where b.mentor_id = p_mentor and b.status = 'confirmed' and b.id is distinct from p_ignore
            and (b.starts_at at time zone c.tz)::date = c.d) >= c.max_per_day)
  from cand c
  where c.t >= c.lo and c.t <= c.hi
  order by c.t
$$;

-- ================================================================ settings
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
    'dates', coalesce((select jsonb_agg(jsonb_build_object('day', x.day, 'start', x.start_min, 'end', x.end_min) order by x.day, x.start_min)
                       from mentor_dates x where x.user_id = auth.uid()::text and x.day >= current_date), '[]'),
    'days_off', coalesce((select jsonb_agg(d.day order by d.day) from mentor_days_off d where d.user_id = auth.uid()::text and d.day >= current_date), '[]'),
    'requests', (select count(*) from mentor_bookings b where b.status in ('pending', 'confirmed') and b.proposals is not null
                   and b.proposed_by <> auth.uid()::text and (b.mentor_id = auth.uid()::text or b.learner_id = auth.uid()::text)),
    'completed', (select count(*) from mentor_bookings b where b.mentor_id = auth.uid()::text and b.status = 'completed'))
$$;

/** Mentor availability: mode, open window, time zone, lengths, rules, weekly hours, specific dates, days off. */
create or replace function public.save_mentor_settings(p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; v_tz text := coalesce(p ->> 'tz', 'Asia/Kolkata'); v_lengths int[]; h jsonb; d text; n int := 0;
        v_mode text := coalesce(p ->> 'mode', 'hours'); v_os int := coalesce((p ->> 'open_start')::int, 480); v_oe int := coalesce((p ->> 'open_end')::int, 1380);
begin
  if not public._can_teach(uid) then raise exception 'Mentor settings open up once you''re certified (70%%+) or an approved mentor.' using errcode = 'P0001'; end if;
  if not exists (select 1 from pg_timezone_names where name = v_tz) then raise exception 'Unknown time zone.' using errcode = 'P0001'; end if;
  if v_mode not in ('hours', 'open') then raise exception 'Pick set hours or an open calendar.' using errcode = 'P0001'; end if;
  if v_os % 30 <> 0 or v_oe % 30 <> 0 or v_os < 0 or v_oe > 1440 or v_oe - v_os < 60 then
    raise exception 'The open calendar window needs a start and end on the half hour, at least an hour apart.' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(distinct x::int order by x::int), '{}') into v_lengths from jsonb_array_elements_text(coalesce(p -> 'lengths', '[30,60]')) x;
  if v_lengths = '{}' or not v_lengths <@ array[15, 30, 45, 60, 90] then raise exception 'Session lengths are 15, 30, 45, 60 or 90 minutes.' using errcode = 'P0001'; end if;
  insert into mentor_settings (user_id, tz, lengths, notice_hours, horizon_days, max_per_day, buffer_min, paused, paused_reason, mode, open_start, open_end, updated_at)
  values (uid, v_tz, v_lengths,
    least(greatest(coalesce((p ->> 'notice_hours')::int, 12), 1), 72),
    least(greatest(coalesce((p ->> 'horizon_days')::int, 21), 7), 60),
    least(greatest(coalesce((p ->> 'max_per_day')::int, 3), 1), 12),
    least(greatest(coalesce((p ->> 'buffer_min')::int, 0), 0), 30),
    coalesce((p ->> 'paused')::boolean, false), '', v_mode, v_os, v_oe, now())
  on conflict (user_id) do update set tz = excluded.tz, lengths = excluded.lengths, notice_hours = excluded.notice_hours,
    horizon_days = excluded.horizon_days, max_per_day = excluded.max_per_day, buffer_min = excluded.buffer_min,
    paused = excluded.paused, paused_reason = case when excluded.paused then mentor_settings.paused_reason else '' end,
    mode = excluded.mode, open_start = excluded.open_start, open_end = excluded.open_end, updated_at = now();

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
  if p ? 'dates' then
    delete from mentor_dates where user_id = uid;
    n := 0;
    for h in select * from jsonb_array_elements(coalesce(p -> 'dates', '[]')) loop
      n := n + 1;
      if n > 60 then raise exception 'Up to 60 specific date blocks.' using errcode = 'P0001'; end if;
      if (h ->> 'day')::date < current_date then continue; end if;
      if (h ->> 'start')::int % 30 <> 0 or (h ->> 'end')::int % 30 <> 0 or (h ->> 'start')::int < 0 or (h ->> 'end')::int > 1440
         or (h ->> 'end')::int - (h ->> 'start')::int < 30 then
        raise exception 'Each date block needs a start and end on the half hour, at least 30 minutes long.' using errcode = 'P0001';
      end if;
      if exists (select 1 from mentor_dates x where x.user_id = uid and x.day = (h ->> 'day')::date
                 and int4range(x.start_min, x.end_min) && int4range((h ->> 'start')::int, (h ->> 'end')::int)) then
        raise exception 'Two of your blocks on the same date overlap.' using errcode = 'P0001';
      end if;
      insert into mentor_dates (user_id, day, start_min, end_min) values (uid, (h ->> 'day')::date, (h ->> 'start')::int, (h ->> 'end')::int);
    end loop;
  end if;
  if p ? 'days_off' then
    delete from mentor_days_off where user_id = uid;
    for d in select * from jsonb_array_elements_text(coalesce(p -> 'days_off', '[]')) limit 60 loop
      if d::date >= current_date then insert into mentor_days_off (user_id, day) values (uid, d::date) on conflict do nothing; end if;
    end loop;
  end if;
end $$;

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
    'mode', coalesce(st.mode, 'hours'),
    'paused', coalesce(st.paused, false),
    'set_up', st.user_id is not null and (st.mode = 'open' or exists (select 1 from mentor_hours h where h.user_id = p_mentor)
                                          or exists (select 1 from mentor_dates x where x.user_id = p_mentor and x.day >= current_date)),
    'notice_hours', coalesce(st.notice_hours, 12),
    'rating', (select jsonb_build_object('avg', round(avg(stars)::numeric, 2), 'count', count(*)) from mentor_ratings_counted where mentor_id = p_mentor),
    'completed', (select count(*) from mentor_bookings where mentor_id = p_mentor and status = 'completed'),
    'grid', coalesce((select jsonb_agg(jsonb_build_object('at', g.at, 'busy', g.busy) order by g.at)
                      from public._mentor_grid(p_mentor, v_len, now(), now() + interval '60 days') g), '[]'));
end $$;

-- ================================================================ booking flow
/** Request a free time of a mentor. The time is held until the mentor accepts, suggests another time, or declines. */
create or replace function public.book_mentor(p_mentor text, p_at timestamptz, p_minutes int, p_topic text, p_agenda text, p_link text default '', p_tz text default 'Asia/Kolkata') returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; v_id uuid; v_tz text := coalesce(nullif(p_tz, ''), 'Asia/Kolkata');
begin
  perform public._learner_gate(uid, p_mentor);
  if not exists (select 1 from public._teach_topics(p_mentor) t where t.topic = p_topic) then raise exception 'Pick one of this mentor''s topics.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_agenda, ''))) < 10 then raise exception 'Say what you want help with (a sentence is enough).' using errcode = 'P0001'; end if;
  if coalesce(p_link, '') <> '' and (p_link !~* '^https://[^\s]+$' or length(p_link) > 300) then raise exception 'The link must be a full https:// address.' using errcode = 'P0001'; end if;
  if not exists (select 1 from pg_timezone_names where name = v_tz) then v_tz := 'Asia/Kolkata'; end if;
  perform pg_advisory_xact_lock(hashtext('mentor-book:' || p_mentor));
  if not exists (select 1 from public._mentor_grid(p_mentor, p_minutes, p_at, p_at) g where g.at = p_at and not g.busy) then
    raise exception 'That time was just requested by someone else or isn''t open any more. Pick another.' using errcode = 'P0001';
  end if;
  if public._busy_person(uid, p_at, p_minutes) then raise exception 'You already have a session at that time.' using errcode = 'P0001'; end if;
  insert into mentor_bookings (mentor_id, learner_id, minutes, topic, agenda, link, learner_tz, status, kind, proposals, proposed_by, proposed_at)
  values (p_mentor, uid, p_minutes, p_topic, left(trim(p_agenda), 600), coalesce(p_link, ''), v_tz, 'pending', 'slot', array[p_at], uid, now())
  returning id into v_id;
  insert into booking_messages (booking_id, sender_id, body) values (v_id, uid, left(trim(p_agenda), 600));
  perform public._booking_sys(v_id, public._pname(uid) || ' requested ' || public._fmt_at(p_at, public.me_tz(p_mentor)) || ' (' || p_minutes || ' min). Waiting for the mentor.');
  perform public._booking_note(p_mentor, public._pname(uid) || ' requested a 1:1 on ' || public._fmt_at(p_at, public.me_tz(p_mentor))
    || ' · ' || coalesce(public._topic_name(p_topic), 'session') || '. Accept it or suggest another time.', v_id);
  return v_id;
end $$;

/** None of the free times work: suggest up to 3 times (held too). The mentor accepts one, suggests others, or declines. */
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
  insert into mentor_bookings (mentor_id, learner_id, minutes, topic, agenda, link, learner_tz, status, kind, proposals, proposed_by, proposed_at)
  values (p_mentor, uid, p_minutes, p_topic, left(trim(p_agenda), 600), coalesce(p_link, ''), v_tz, 'pending', 'request',
          array(select distinct x from unnest(p_times) x order by x), uid, now())
  returning id into v_id;
  insert into booking_messages (booking_id, sender_id, body) values (v_id, uid, left(trim(p_agenda), 600));
  perform public._booking_sys(v_id, public._pname(uid) || ' suggested ' || array_to_string(array(select public._fmt_at(x, public.me_tz(p_mentor)) from unnest(p_times) x order by x), ', ') || '.');
  perform public._booking_note(p_mentor, public._pname(uid) || ' asked for a 1:1 at ' || array_length(p_times, 1)
    || case when array_length(p_times, 1) = 1 then ' time' else ' possible times' end || ' · ' || coalesce(public._topic_name(p_topic), 'session') || '. Pick one or suggest another.', v_id);
  return v_id;
end $$;

/** Accept one of the times the other side proposed. Confirms (or moves) the session; overlapping requests are released. */
create or replace function public.accept_booking_time(p_id uuid, p_at timestamptz) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; b mentor_bookings; other text; o mentor_bookings;
begin
  select * into b from mentor_bookings where id = p_id;
  if b.id is null or uid not in (b.mentor_id, b.learner_id) then raise exception 'Booking not found.' using errcode = 'P0001'; end if;
  if b.proposals is null or b.proposed_by = uid or b.status not in ('pending', 'confirmed') then raise exception 'There''s nothing to answer here.' using errcode = 'P0001'; end if;
  if not (p_at = any(b.proposals)) or p_at < now() + interval '15 minutes' then raise exception 'Pick one of the suggested times that hasn''t passed.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('mentor-book:' || b.mentor_id));
  if public._busy_person(b.mentor_id, p_at, b.minutes, b.id) then raise exception 'The mentor already has a session at that time.' using errcode = 'P0001'; end if;
  if public._busy_person(b.learner_id, p_at, b.minutes, b.id) then raise exception 'The learner already has a session at that time.' using errcode = 'P0001'; end if;
  update mentor_bookings set starts_at = p_at, status = 'confirmed', proposals = null, proposed_by = null, proposed_at = null, decided_at = now(),
    reminded_24 = false, reminded_15 = false where id = p_id;
  other := case when uid = b.mentor_id then b.learner_id else b.mentor_id end;
  perform public._booking_sys(p_id, public._pname(uid) || ' confirmed ' || public._fmt_at(p_at, public.me_tz(b.mentor_id)) || '. It''s booked.');
  perform public._booking_note(other, public._pname(uid) || case when b.status = 'pending' then ' confirmed your 1:1 for ' else ' agreed to move your 1:1 to ' end
    || public._fmt_at(p_at, public.me_tz(other)) || '.', p_id);
  -- Other requests to this mentor that only asked for overlapping times can't happen now: release them.
  for o in select * from mentor_bookings x where x.mentor_id = b.mentor_id and x.id <> b.id and x.status = 'pending' and x.proposals is not null
             and not exists (select 1 from unnest(x.proposals) t
                             where not tstzrange(t, t + make_interval(mins => x.minutes)) && tstzrange(p_at, p_at + make_interval(mins => b.minutes))) loop
    update mentor_bookings set status = 'declined', cancel_reason = 'That time was booked by someone else.', proposals = null, decided_at = now() where id = o.id;
    perform public._booking_sys(o.id, 'That time was just booked by someone else. Pick another free time.');
    perform public._booking_note(o.learner_id, 'The time you asked ' || public._pname(o.mentor_id) || ' for was booked by someone else. Pick another free time.', o.id);
  end loop;
end $$;

/** Decline: a request is declined; a proposed move keeps the original time. */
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
    perform public._booking_sys(p_id, public._pname(uid) || ' declined' || case when coalesce(trim(p_reason), '') <> '' then ': "' || left(trim(p_reason), 200) || '"' else '.' end);
    perform public._booking_note(other, public._pname(uid) || ' can''t do that' || case when coalesce(trim(p_reason), '') <> '' then ': "' || left(trim(p_reason), 80) || '"' else '' end
      || '. Try another free time.', p_id);
  else
    update mentor_bookings set proposals = null, proposed_by = null, proposed_at = null where id = p_id;
    perform public._booking_sys(p_id, public._pname(uid) || ' kept the original time, ' || public._fmt_at(b.starts_at, public.me_tz(b.mentor_id)) || '.');
    perform public._booking_note(other, public._pname(uid) || ' kept your 1:1 at the original time, ' || public._fmt_at(b.starts_at, public.me_tz(other)) || '.', p_id);
  end if;
end $$;

/**
 * Suggest other times (1 to 3): on a request (the mentor's "not this time, how about...", or the learner's counter) or
 * to move a confirmed session. The other side accepts one. The suggested times are held.
 */
create or replace function public.propose_booking_times(p_id uuid, p_times timestamptz[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; b mentor_bookings; t timestamptz; other text; v_buf int;
begin
  select * into b from mentor_bookings where id = p_id;
  if b.id is null or uid not in (b.mentor_id, b.learner_id) then raise exception 'Booking not found.' using errcode = 'P0001'; end if;
  if not (b.status = 'pending' or (b.status = 'confirmed' and b.starts_at > now())) then raise exception 'This booking can''t be rescheduled any more.' using errcode = 'P0001'; end if;
  if coalesce(array_length(p_times, 1), 0) not between 1 and 3 then raise exception 'Suggest 1 to 3 times.' using errcode = 'P0001'; end if;
  select coalesce(buffer_min, 0) into v_buf from mentor_settings where user_id = b.mentor_id;
  perform pg_advisory_xact_lock(hashtext('mentor-book:' || b.mentor_id));
  foreach t in array p_times loop
    if t < now() + interval '2 hours' or t > now() + interval '60 days' then raise exception 'Suggest times between 2 hours and 60 days from now.' using errcode = 'P0001'; end if;
    if public._busy_person(b.mentor_id, t, b.minutes, b.id) or public._held(b.mentor_id, t, b.minutes, coalesce(v_buf, 0), b.id) then
      raise exception '% is already taken on the mentor''s calendar.', public._fmt_at(t, public.me_tz(uid)) using errcode = 'P0001';
    end if;
  end loop;
  update mentor_bookings set proposals = array(select distinct x from unnest(p_times) x order by x), proposed_by = uid, proposed_at = now() where id = p_id;
  other := case when uid = b.mentor_id then b.learner_id else b.mentor_id end;
  perform public._booking_sys(p_id, public._pname(uid) || ' suggested ' || array_to_string(array(select public._fmt_at(x, public.me_tz(b.mentor_id)) from unnest(p_times) x order by x), ', ') || '.');
  perform public._booking_note(other, public._pname(uid) || case when b.status = 'pending' then ' suggested another time for your 1:1' else ' asked to move your 1:1' end
    || '. Pick one in the app.', p_id);
end $$;

/** Learner: ask to move a confirmed session to another free time of the mentor (the mentor confirms). */
create or replace function public.move_booking(p_id uuid, p_at timestamptz) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; b mentor_bookings;
begin
  select * into b from mentor_bookings where id = p_id;
  if b.id is null or b.learner_id <> uid then raise exception 'Booking not found.' using errcode = 'P0001'; end if;
  if b.status not in ('pending', 'confirmed') or (b.status = 'confirmed' and b.starts_at < now()) then raise exception 'This booking can''t be moved any more.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('mentor-book:' || b.mentor_id));
  if not exists (select 1 from public._mentor_grid(b.mentor_id, b.minutes, p_at, p_at, b.id) g where g.at = p_at and not g.busy) then
    raise exception 'That time was just taken or isn''t open any more. Pick another.' using errcode = 'P0001';
  end if;
  if public._busy_person(uid, p_at, b.minutes, b.id) then raise exception 'You already have a session at that time.' using errcode = 'P0001'; end if;
  update mentor_bookings set proposals = array[p_at], proposed_by = uid, proposed_at = now() where id = p_id;
  perform public._booking_sys(p_id, public._pname(uid) || ' asked for ' || public._fmt_at(p_at, public.me_tz(b.mentor_id)) || ' instead.');
  perform public._booking_note(b.mentor_id, public._pname(uid) || ' asked to move your 1:1 to ' || public._fmt_at(p_at, public.me_tz(b.mentor_id)) || '. Confirm it or suggest another.', p_id);
end $$;

-- cancel_booking: same as 0116 plus a chat line.
create or replace function public.cancel_booking(p_id uuid, p_reason text default '') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; b mentor_bookings; who text;
begin
  select * into b from mentor_bookings where id = p_id;
  if b.id is null or (uid not in (b.mentor_id, b.learner_id) and not public.is_admin()) then raise exception 'Booking not found.' using errcode = 'P0001'; end if;
  if b.status not in ('pending', 'confirmed') or (b.starts_at is not null and b.starts_at + make_interval(mins => b.minutes) < now()) then
    raise exception 'This session can''t be cancelled any more.' using errcode = 'P0001';
  end if;
  if b.status = 'confirmed' and length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Add a short reason for the other person.' using errcode = 'P0001'; end if;
  update mentor_bookings set status = 'cancelled', cancelled_by = uid, cancel_reason = left(trim(coalesce(p_reason, '')), 300), proposals = null, decided_at = now() where id = p_id;
  who := case when uid = b.mentor_id then 'mentor' when uid = b.learner_id then 'learner' else 'admin' end;
  perform public._booking_sys(p_id, case when who = 'admin' then 'Shipyard' else public._pname(uid) end || ' cancelled'
    || case when coalesce(trim(p_reason), '') <> '' then ': "' || left(trim(p_reason), 200) || '"' else '.' end);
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

-- ================================================================ scheduling chat
/** Send a message in a booking's scheduling chat. Open while the booking is pending/confirmed and for 7 days after. */
create or replace function public.send_booking_message(p_id uuid, p_body text) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; b mentor_bookings; other text; v_id bigint; v_body text := trim(coalesce(p_body, ''));
begin
  select * into b from mentor_bookings where id = p_id;
  if b.id is null or uid not in (b.mentor_id, b.learner_id) then raise exception 'Booking not found.' using errcode = 'P0001'; end if;
  if b.status not in ('pending', 'confirmed') and coalesce(b.decided_at, b.created_at) < now() - interval '7 days' then
    raise exception 'This chat is closed.' using errcode = 'P0001';
  end if;
  if v_body = '' then raise exception 'Write a message first.' using errcode = 'P0001'; end if;
  if length(v_body) > 1000 then raise exception 'Keep messages under 1000 characters.' using errcode = 'P0001'; end if;
  if (select count(*) from booking_messages where booking_id = p_id and sender_id = uid and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Slow down a little.' using errcode = 'P0001';
  end if;
  insert into booking_messages (booking_id, sender_id, body) values (p_id, uid, v_body) returning id into v_id;
  other := case when uid = b.mentor_id then b.learner_id else b.mentor_id end;
  -- One notification per burst: skip if the other already has an unread chat note for this booking from the last 10 min.
  if not exists (select 1 from notifications n where n.user_id = other and n.href = '/booking/' || p_id::text and n.icon = 'message-circle'
                 and n.created_at > now() - interval '10 minutes') then
    insert into notifications (user_id, icon, text, href)
    values (other, 'message-circle', public._pname(uid) || ' (1:1 scheduling): ' || left(v_body, 80), '/booking/' || p_id::text);
  end if;
  return v_id;
end $$;

create or replace function public.booking_messages_list(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'sender_id', m.sender_id, 'body', m.body, 'at', m.created_at) order by m.id), '[]')
  from booking_messages m join mentor_bookings b on b.id = m.booking_id
  where m.booking_id = p_id and (b.mentor_id = auth.uid()::text or b.learner_id = auth.uid()::text or public.is_admin())
$$;

-- ================================================================ sweep: expiry counts from the last proposal
create or replace function public._booking_sweep() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare b record; n int := 0;
begin
  for b in select * from mentor_bookings where status = 'confirmed' and not reminded_24
             and starts_at between now() + interval '1 hour' and now() + interval '24 hours' and coalesce(decided_at, created_at) < starts_at - interval '20 hours' loop
    update mentor_bookings set reminded_24 = true where id = b.id;
    perform public._booking_note(b.mentor_id, 'Tomorrow: 1:1 with ' || public._pname(b.learner_id) || ' at ' || public._fmt_at(b.starts_at, public.me_tz(b.mentor_id)) || '.', b.id);
    perform public._booking_note(b.learner_id, 'Tomorrow: 1:1 with ' || public._pname(b.mentor_id) || ' at ' || public._fmt_at(b.starts_at, b.learner_tz) || '.', b.id);
    n := n + 1;
  end loop;
  for b in select * from mentor_bookings where status = 'confirmed' and not reminded_15
             and starts_at between now() - interval '5 minutes' and now() + interval '15 minutes' loop
    update mentor_bookings set reminded_15 = true where id = b.id;
    perform public._booking_note(b.mentor_id, 'Your 1:1 with ' || public._pname(b.learner_id) || ' starts soon. Join from here.', b.id);
    perform public._booking_note(b.learner_id, 'Your 1:1 with ' || public._pname(b.mentor_id) || ' starts soon. Join from here.', b.id);
    n := n + 1;
  end loop;
  -- Requests nobody answered within 48 h of the last suggestion, or whose suggested times are all (nearly) past.
  for b in select * from mentor_bookings where status = 'pending'
             and (coalesce(proposed_at, created_at) < now() - interval '48 hours' or (select max(x) from unnest(proposals) x) < now() + interval '30 minutes') loop
    update mentor_bookings set status = 'expired', proposals = null, decided_at = now() where id = b.id;
    perform public._booking_sys(b.id, 'This request expired without an answer.');
    perform public._booking_note(b.learner_id, 'Your 1:1 request to ' || public._pname(b.mentor_id) || ' expired without an answer. Try another time.', b.id);
    perform public._booking_note(b.mentor_id, 'A 1:1 request from ' || public._pname(b.learner_id) || ' expired because nobody answered.', b.id);
    n := n + 1;
  end loop;
  -- Moves proposed on confirmed sessions: drop them after 48 h or once their times passed (the original time stands).
  update mentor_bookings set proposals = null, proposed_by = null, proposed_at = null
   where status = 'confirmed' and proposals is not null
     and ((select max(x) from unnest(proposals) x) < now() or coalesce(proposed_at, created_at) < now() - interval '48 hours');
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

revoke all on function public._booking_sys(uuid, text) from public, anon, authenticated;
revoke all on function public._held(text, timestamptz, int, int, uuid) from public, anon, authenticated;
grant execute on function public.send_booking_message(uuid, text) to authenticated;
grant execute on function public.booking_messages_list(uuid) to authenticated;
