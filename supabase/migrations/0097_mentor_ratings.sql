-- Mentor ratings + ranking (2026-12-16).
--  * After a live class ends, everyone who signed up can rate whoever hosted it (mentor or sub-mentor): 1-5 stars and
--    an optional comment. After a 1:1 session ends, the learner who booked it can rate the mentor.
--  * One rating per person per class/session, for 14 days after it ends. Raters stay anonymous to the mentor.
--  * Ranking: Bayesian average (a few 5-star ratings can't beat a long record of 4.8s), then number of ratings.
--  * A cron job tells people "Rate your class" shortly after it ends.

create table if not exists public.mentor_ratings (
  id         uuid primary key default gen_random_uuid(),
  mentor_id  text not null references public.profiles(id) on delete cascade,
  rater_id   text not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('class', 'session')),
  ref_id     text not null,
  stars      int not null check (stars between 1 and 5),
  comment    text not null default '' check (length(comment) <= 500),
  created_at timestamptz not null default now(),
  unique (rater_id, kind, ref_id)
);
create index if not exists mentor_ratings_mentor_idx on public.mentor_ratings(mentor_id, created_at desc);
alter table public.mentor_ratings enable row level security;  -- RPCs only (keeps raters anonymous)

-- Which ended classes / sessions have already had their "rate it" nudge.
create table if not exists public.rating_nudges (
  kind   text not null,
  ref_id text not null,
  sent_at timestamptz not null default now(),
  primary key (kind, ref_id)
);
alter table public.rating_nudges enable row level security;

/** Can p_uid rate this class/session right now? Returns the mentor id, or null. */
create or replace function public._rateable(p_uid text, p_kind text, p_ref text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p_kind = 'class' then (
      select cl.host_id from classes cl
      where cl.id::text = p_ref and cl.host_id <> p_uid
        and cl.starts_at + make_interval(mins => cl.minutes) < now()
        and cl.starts_at + make_interval(mins => cl.minutes) > now() - interval '14 days'
        and exists (select 1 from class_rsvps r where r.class_id = cl.id and r.user_id = p_uid))
    when p_kind = 'session' then (
      select s.mentor_id from mentor_slots s
      where s.id::text = p_ref and s.booked_by = p_uid and s.status = 'booked'
        and s.starts_at + make_interval(mins => s.minutes) < now()
        and s.starts_at + make_interval(mins => s.minutes) > now() - interval '14 days')
  end
$$;

create or replace function public.rate_mentor(p_kind text, p_ref text, p_stars int, p_comment text default '') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; v_mentor text;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'Pick 1 to 5 stars.' using errcode = 'P0001'; end if;
  v_mentor := _rateable(uid, p_kind, p_ref);
  if v_mentor is null then raise exception 'You can rate a class or session you joined, after it ends (for 14 days).' using errcode = 'P0001'; end if;
  insert into mentor_ratings (mentor_id, rater_id, kind, ref_id, stars, comment)
  values (v_mentor, uid, p_kind, p_ref, p_stars, left(trim(coalesce(p_comment, '')), 500))
  on conflict (rater_id, kind, ref_id) do update set stars = excluded.stars, comment = excluded.comment, created_at = now();
end $$;

/** Ended classes and sessions I can still rate (newest first). */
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
    select jsonb_build_object('kind', 'session', 'ref_id', s.id::text, 'title', '1:1 session' || coalesce(' · ' || (select name from skill_topics where id = s.topic), ''),
      'mentor_id', s.mentor_id, 'mentor_name', (select coalesce(nullif(name, ''), username) from profiles where id = s.mentor_id),
      'role', 'Mentor', 'ended_at', s.starts_at + make_interval(mins => s.minutes))
    from mentor_slots s
    where s.booked_by = auth.uid()::text and s.status = 'booked'
      and s.starts_at + make_interval(mins => s.minutes) between now() - interval '14 days' and now()
      and not exists (select 1 from mentor_ratings m where m.rater_id = auth.uid()::text and m.kind = 'session' and m.ref_id = s.id::text)
  ) t
$$;

/** One mentor's rating summary + recent comments (raters anonymous). */
create or replace function public.mentor_rating_summary(p_mentor text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'avg', round(avg(stars)::numeric, 2), 'count', count(*),
    'dist', jsonb_build_object('5', count(*) filter (where stars = 5), '4', count(*) filter (where stars = 4), '3', count(*) filter (where stars = 3),
                               '2', count(*) filter (where stars = 2), '1', count(*) filter (where stars = 1)),
    'classes', (select count(*) from classes cl where cl.host_id = p_mentor and cl.starts_at < now()),
    'sessions', (select count(*) from mentor_slots s where s.mentor_id = p_mentor and s.status = 'booked' and s.starts_at < now()),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('stars', stars, 'comment', comment, 'kind', kind, 'at', created_at) order by created_at desc)
                        from (select * from mentor_ratings where mentor_id = p_mentor and comment <> '' order by created_at desc limit 5) z), '[]'))
  from mentor_ratings where mentor_id = p_mentor
$$;

/** Mentor ranking: everyone who has taught or can teach, ordered by Bayesian rating, then volume. */
create or replace function public.mentor_leaderboard(p_topic text default null, p_limit int default 50) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with stats as (
    select mentor_id, avg(stars)::numeric a, count(*) n from mentor_ratings group by mentor_id
  ), prior as (
    select coalesce(avg(stars)::numeric, 4.0) m from mentor_ratings
  ), people as (
    select p.id, coalesce(nullif(p.name, ''), p.username) name, p.username, p.mentor_status, p.college
    from profiles p
    where not p.banned and (p.mentor_status in ('mentor', 'submentor') or exists (select 1 from stats s where s.mentor_id = p.id)
          or exists (select 1 from skill_certs c where c.user_id = p.id and c.pct >= 70 and c.taken_at > now() - interval '365 days'))
      and (p_topic is null or exists (select 1 from skill_certs c where c.user_id = p.id and c.topic = p_topic and c.pct >= 70))
      and not exists (select 1 from blocks b where (b.blocker_id = auth.uid()::text and b.blocked_id = p.id) or (b.blocker_id = p.id and b.blocked_id = auth.uid()::text))
  )
  select coalesce(jsonb_agg(r order by (r->>'score')::numeric desc, (r->>'count')::int desc, r->>'name'), '[]') from (
    select jsonb_build_object('id', pe.id, 'name', pe.name, 'username', pe.username, 'role', pe.mentor_status, 'college', pe.college,
      'avg', round(coalesce(s.a, 0), 2), 'count', coalesce(s.n, 0),
      'score', round(((5 * (select m from prior)) + coalesce(s.a * s.n, 0)) / (5 + coalesce(s.n, 0)), 3),
      'taught', (select count(*) from classes cl where cl.host_id = pe.id and cl.starts_at < now())
              + (select count(*) from mentor_slots ms where ms.mentor_id = pe.id and ms.status = 'booked' and ms.starts_at < now()),
      'open_slots', (select count(*) from mentor_slots ms where ms.mentor_id = pe.id and ms.status = 'open' and ms.starts_at > now()),
      'certs', coalesce((select jsonb_agg(jsonb_build_object('topic', c.topic, 'name', t.name, 'pct', c.pct) order by c.pct desc)
                         from skill_certs c join skill_topics t on t.id = c.topic
                         where c.user_id = pe.id and c.pct >= 70 and c.taken_at > now() - interval '365 days'), '[]')) r
    from people pe left join stats s on s.mentor_id = pe.id
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
  ) t
$$;

/** Every 15 minutes: nudge people to rate classes and sessions that just ended. */
create or replace function public._rating_nudges() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0;
begin
  for r in
    select 'class' kind, cl.id::text ref_id, coalesce(nullif(cl.title, ''), 'your class') title, cl.host_id mentor
    from classes cl
    where cl.starts_at + make_interval(mins => cl.minutes) between now() - interval '3 hours' and now()
      and not exists (select 1 from rating_nudges x where x.kind = 'class' and x.ref_id = cl.id::text)
    union all
    select 'session', s.id::text, '1:1 session', s.mentor_id
    from mentor_slots s
    where s.status = 'booked' and s.starts_at + make_interval(mins => s.minutes) between now() - interval '3 hours' and now()
      and not exists (select 1 from rating_nudges x where x.kind = 'session' and x.ref_id = s.id::text)
  loop
    insert into rating_nudges (kind, ref_id) values (r.kind, r.ref_id) on conflict do nothing;
    if r.kind = 'class' then
      insert into notifications (user_id, icon, text, href)
      select rv.user_id, 'star', 'How was "' || left(r.title, 60) || '"? Rate ' || (select coalesce(nullif(name, ''), username) from profiles where id = r.mentor) || ' in a tap.', '/mentors?rate=1'
      from class_rsvps rv where rv.class_id::text = r.ref_id and rv.user_id <> r.mentor;
    else
      insert into notifications (user_id, icon, text, href)
      select s.booked_by, 'star', 'How was your 1:1 with ' || (select coalesce(nullif(name, ''), username) from profiles where id = r.mentor) || '? Rate it in a tap.', '/mentors?rate=1'
      from mentor_slots s where s.id::text = r.ref_id and s.booked_by is not null;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
select cron.unschedule('shipyard-rating-nudges') where exists (select 1 from cron.job where jobname = 'shipyard-rating-nudges');
select cron.schedule('shipyard-rating-nudges', '*/15 * * * *', 'select public._rating_nudges()');

revoke execute on function public._rateable(text, text, text), public._rating_nudges() from public, anon, authenticated;
revoke execute on function public.rate_mentor(text, text, int, text), public.my_pending_ratings(), public.mentor_rating_summary(text),
  public.mentor_leaderboard(text, int) from public, anon;
grant execute on function public.rate_mentor(text, text, int, text), public.my_pending_ratings(), public.mentor_rating_summary(text),
  public.mentor_leaderboard(text, int) to authenticated;
