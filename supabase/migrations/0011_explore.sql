-- 0011 Explore & Social (Developer 3): Thread categories, server-side discovery and ranking RPCs
-- (people suggestions, trending posts/Threads, rising builders, live classes, open squads, pulse, unified search)
-- and social notifications (new follower, win cheered). Idempotent: safe to re-run.
-- Every number these functions return is counted from real rows. Seed profiles (is_seed), banned members and
-- members who turned off "appear in search" (searchable = false) never appear in discovery.

-- ================================================================ Thread categories
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'threads' and column_name = 'category') then
    alter table public.threads add column category text not null default 'general';
    -- One-time best guess for Threads that existed before categories (owners can change it later).
    update public.threads set category = case
      when (name || ' ' || description) ~* '(interview|dsa|leetcode|placement|resume|hr round)' then 'interviews'
      when (name || ' ' || description) ~* '(job|hiring|career|referral|internship|first ?job)' then 'career'
      when (name || ' ' || description) ~* '(freelanc|gig|client|upwork)' then 'freelance'
      when (name || ' ' || description) ~* '(side ?project|build|ship|startup|hackathon|indie)' then 'build'
      when (name || ' ' || description) ~* '(learn|course|beginner|roadmap|study)' then 'learning'
      when (name || ' ' || description) ~* '(college|campus|university|iit|nit)' then 'campus'
      when (name || ' ' || description) ~* '(react|flutter|python|java|node|rust|golang|kotlin|swift|devops|cloud|ml|ai|web|android|ios|backend|frontend|sql)' then 'stacks'
      else 'general' end;
  end if;
end $$;
alter table public.threads drop constraint if exists threads_category_check;
alter table public.threads add constraint threads_category_check
  check (category in ('career', 'interviews', 'stacks', 'learning', 'build', 'freelance', 'campus', 'city', 'offtopic', 'general'));

create index if not exists threads_category_idx on public.threads(category);
create index if not exists thread_members_joined_idx on public.thread_members(thread_id, joined_at desc);
create index if not exists rep_events_created_idx on public.rep_events(created_at desc, user_id);
create index if not exists wins_created_idx on public.wins(created_at desc);
create index if not exists comments_post_created_idx on public.comments(post_id, created_at);
create index if not exists follows_following_idx on public.follows(following_id);
create index if not exists post_saves_post_idx on public.post_saves(post_id, created_at);
create index if not exists classes_starts_idx on public.classes(starts_at);

-- ================================================================ helpers
/** True when either member blocked the other. */
create or replace function public.explore_blocked(a text, b text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;

/** Escapes LIKE wildcards in user search text. */
create or replace function public.explore_like(q text) returns text
language sql immutable set search_path = public as $$
  select '%' || replace(replace(replace(coalesce(q, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%'
$$;

-- ================================================================ people: suggestions + directory
create or replace function public.explore_people(
  p_q text default null, p_stack text default null, p_city text default null, p_college text default null,
  p_goal text default null, p_open boolean default false, p_mentors boolean default false,
  p_suggest boolean default true, p_limit int default 30, p_offset int default 0)
returns table (id text, username text, name text, role text, title text, stack text[], city text, college text,
  goal text, status_tag text, rep int, mentor_status text, skill_level text, followers bigint, mutuals bigint,
  following boolean, online boolean, active_week boolean, reason text, score numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare uid text := auth.uid()::text; me profiles; q text := nullif(trim(coalesce(p_q, '')), '');
begin
  if uid is null then raise exception 'not signed in'; end if;
  select * into me from profiles pr where pr.id = uid;
  return query
  with cand as (
    select p.*,
      (select count(*) from unnest(p.stack) s where s = any(coalesce(me.stack, '{}'))) as overlap,
      (select s from unnest(p.stack) s where s = any(coalesce(me.stack, '{}')) limit 1) as common_stack,
      (p.show_college and me.show_college and trim(p.college) <> '' and lower(trim(p.college)) = lower(trim(coalesce(me.college, '')))) as same_college,
      (trim(p.city) <> '' and lower(trim(p.city)) = lower(trim(coalesce(me.city, '')))) as same_city,
      (select count(*) from follows f1 join follows f2 on f2.follower_id = f1.following_id
         where f1.follower_id = uid and f2.following_id = p.id) as mut,
      exists (select 1 from follows f where f.follower_id = uid and f.following_id = p.id) as is_following,
      share_pod(uid, p.id) as same_pod,
      (exists (select 1 from posts po where po.author_id = p.id and po.created_at > now() - interval '7 days')
        or exists (select 1 from comments cm where cm.author_id = p.id and cm.created_at > now() - interval '7 days')
        or exists (select 1 from wins w where w.user_id = p.id and w.created_at > now() - interval '7 days')
        or (p.show_online and p.last_seen_at > now() - interval '7 days')) as active
    from profiles p
    where p.id <> uid and p.searchable and not p.banned and not p.is_seed
      and not explore_blocked(uid, p.id)
      and (not p_suggest or not exists (select 1 from follows f where f.follower_id = uid and f.following_id = p.id))
      and (q is null or p.name ilike explore_like(q) or p.username ilike explore_like(q) or p.role ilike explore_like(q)
           or p.title ilike explore_like(q) or array_to_string(p.stack, ' ') ilike explore_like(q) or p.city ilike explore_like(q)
           or (p.show_college and p.college ilike explore_like(q)))
      and (nullif(p_stack, '') is null or exists (select 1 from unnest(p.stack) s where lower(s) = lower(p_stack)))
      and (nullif(p_city, '') is null or lower(trim(p.city)) = lower(trim(p_city)))
      and (nullif(p_college, '') is null or (p.show_college and lower(trim(p.college)) = lower(trim(p_college))))
      and (nullif(p_goal, '') is null or p.goal = p_goal)
      and (not coalesce(p_open, false) or p.status_tag = 'Open to work')
      and (not coalesce(p_mentors, false) or p.mentor_status in ('mentor', 'submentor'))
  ), scored as (
    select cand.*,
      (overlap * 3 + case when same_college then 4 else 0 end + case when same_city then 2 else 0 end
        + case when goal = me.goal then 1 else 0 end + case when mentor_status in ('mentor', 'submentor') then 2 else 0 end
        + case when active then 2 else 0 end + mut * 1.5 + case when same_pod then 3 else 0 end
        + ln(1 + greatest(rep, 0)) / 3)::numeric as sc
    from cand
  )
  select s.id, s.username, s.name, s.role, s.title, s.stack, s.city,
    case when s.show_college then s.college else '' end,
    s.goal, s.status_tag, s.rep, s.mentor_status, s.skill_level,
    (select count(*) from follows f where f.following_id = s.id),
    s.mut, s.is_following,
    (s.show_online and s.last_seen_at > now() - interval '5 minutes'),
    s.active,
    case
      when s.same_pod then 'In your Pod'
      when s.mut > 0 then 'Followed by ' || s.mut || case when s.mut = 1 then ' person' else ' people' end || ' you follow'
      when s.same_college then 'Also at ' || trim(s.college)
      when s.overlap > 0 then 'Also builds with ' || s.common_stack
      when s.mentor_status = 'mentor' then 'Mentor'
      when s.mentor_status = 'submentor' then 'Sub-mentor'
      when s.same_city then 'Also in ' || trim(s.city)
      when s.created_at > now() - interval '7 days' then 'New this week'
      when s.active then 'Active this week'
      else 'Builder on Shipyard' end,
    round(s.sc, 2)
  from scored s
  order by s.sc desc, s.rep desc, s.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- ================================================================ trending posts
/** Posts from the last p_days (1-31) ranked by engagement: net votes + 2 x saves + 1.5 x comments in the window. */
create or replace function public.trending_posts(p_days int default 7, p_limit int default 20)
returns table (post_id text, trend_score numeric, votes int, saves int, comments bigint, author_id text,
  title text, body text, post_type text, thread_id text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare uid text := auth.uid()::text; since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 7), 1), 31));
begin
  if uid is null then raise exception 'not signed in'; end if;
  return query
  with w as (
    select p.*, (select count(*) from comments cm where cm.post_id = p.id and cm.created_at >= since) as cmts
    from posts p join profiles a on a.id = p.author_id
    where p.created_at >= since and not a.banned and not explore_blocked(uid, p.author_id)
  )
  select w.id, round((greatest(w.score, 0) + 2 * w.saves + 1.5 * w.cmts)::numeric, 2), w.score, w.saves, w.cmts,
    case when w.is_anonymous then null else w.author_id end, w.title, left(w.body, 280), w.type, w.thread_id, w.created_at
  from w
  order by (greatest(w.score, 0) + 2 * w.saves + 1.5 * w.cmts) desc, w.created_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100);
end $$;

-- ================================================================ trending Threads
/** Threads ranked by this week's new members (x2), posts (x3) and comments on those posts (x1). */
create or replace function public.trending_threads(p_limit int default 12, p_category text default null)
returns table (thread_id text, slug text, name text, description text, category text, member_count int,
  new_members bigint, posts_week bigint, comments_week bigint, joined boolean, my_role text, trend_score numeric, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare uid text := auth.uid()::text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  return query
  with s as (
    select t.*,
      (select count(*) from thread_members m where m.thread_id = t.id and not m.banned and m.joined_at > now() - interval '7 days') as nm,
      (select count(*) from posts p where p.thread_id = t.id and p.created_at > now() - interval '7 days') as pw,
      (select count(*) from comments cm join posts p on p.id = cm.post_id where p.thread_id = t.id and cm.created_at > now() - interval '7 days') as cw,
      (select m.role from thread_members m where m.thread_id = t.id and m.user_id = uid and not m.banned) as mine
    from threads t
    where nullif(p_category, '') is null or t.category = p_category
  )
  select s.id, s.slug, s.name, s.description, s.category, s.member_count, s.nm, s.pw, s.cw, s.mine is not null, s.mine,
    round((s.nm * 2 + s.pw * 3 + s.cw + ln(1 + s.member_count))::numeric, 2), s.created_at
  from s
  order by (s.nm * 2 + s.pw * 3 + s.cw + ln(1 + s.member_count)) desc, s.member_count desc, s.created_at desc
  limit least(greatest(coalesce(p_limit, 12), 1), 100);
end $$;

-- ================================================================ rising builders
/** Members who gained the most Rep in the last 7 days (from the Rep ledger). */
create or replace function public.rising_builders(p_limit int default 10)
returns table (user_id text, username text, name text, role text, rep int, gained bigint, following boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare uid text := auth.uid()::text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  return query
  select p.id, p.username, p.name, p.role, p.rep, g.pts,
    exists (select 1 from follows f where f.follower_id = uid and f.following_id = p.id)
  from (select e.user_id, sum(e.points)::bigint pts from rep_events e where e.created_at > now() - interval '7 days' group by e.user_id) g
  join profiles p on p.id = g.user_id
  where g.pts > 0 and p.searchable and not p.banned and not p.is_seed and not explore_blocked(uid, p.id)
  order by g.pts desc, p.rep desc
  limit least(greatest(coalesce(p_limit, 10), 1), 50);
end $$;

-- ================================================================ live and upcoming classes
/** Classes that are live now or start in the next 14 days, with real RSVP counts. Cancelled classes are skipped
 *  (read through to_jsonb so this works whether or not a status column exists). */
create or replace function public.explore_classes(p_limit int default 12)
returns table (class_id uuid, title text, topic text, topic_name text, host_id text, host_name text, host_username text,
  pod_id text, starts_at timestamptz, minutes int, going bigint, attending boolean, live boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare uid text := auth.uid()::text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  return query
  select cl.id, cl.title, cl.topic, coalesce(st.name, cl.topic), cl.host_id, h.name, h.username, cl.pod_id, cl.starts_at, cl.minutes,
    (select count(*) from class_rsvps r where r.class_id = cl.id),
    exists (select 1 from class_rsvps r where r.class_id = cl.id and r.user_id = uid),
    (cl.starts_at - interval '10 minutes' <= now() and now() <= cl.starts_at + make_interval(mins => cl.minutes))
  from classes cl
  join profiles h on h.id = cl.host_id
  left join skill_topics st on st.id = cl.topic
  where cl.starts_at + make_interval(mins => cl.minutes) > now() and cl.starts_at < now() + interval '14 days'
    and coalesce(to_jsonb(cl) ->> 'status', 'scheduled') not in ('cancelled', 'canceled', 'no_show', 'ended')
    and not h.banned and not explore_blocked(uid, cl.host_id)
  order by cl.starts_at
  limit least(greatest(coalesce(p_limit, 12), 1), 50);
end $$;

-- ================================================================ open squads
/** Squads (not shipped, real owners) with at least one open role; roles matching your stack first. */
create or replace function public.open_squads(p_limit int default 12)
returns table (squad_id text, name text, description text, idea_type text, status text, stack text[], owner_id text,
  members bigint, openings jsonb, applied boolean, is_member boolean, match bigint, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare uid text := auth.uid()::text; my_stack text[];
begin
  if uid is null then raise exception 'not signed in'; end if;
  select coalesce(pr.stack, '{}') into my_stack from profiles pr where pr.id = uid;
  return query
  select s.id, s.name, s.description, s.idea_type, s.status, s.stack, s.owner_id,
    (select count(*) from squad_members m where m.squad_id = s.id),
    (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'role', o.role_needed, 'skills', o.skills, 'commitment', o.commitment)), '[]'::jsonb)
       from squad_openings o where o.squad_id = s.id and o.status = 'open'),
    exists (select 1 from squad_applications a join squad_openings o on o.id = a.opening_id where o.squad_id = s.id and a.user_id = uid),
    exists (select 1 from squad_members m where m.squad_id = s.id and m.user_id = uid),
    (select count(*) from squad_openings o, unnest(o.skills || s.stack) k where o.squad_id = s.id and o.status = 'open' and k = any(my_stack)),
    s.created_at
  from squads s join profiles ow on ow.id = s.owner_id
  where s.status <> 'shipped' and not ow.is_seed and not ow.banned and not explore_blocked(uid, s.owner_id)
    and exists (select 1 from squad_openings o where o.squad_id = s.id and o.status = 'open')
  order by 13 desc, s.created_at desc
  limit least(greatest(coalesce(p_limit, 12), 1), 50);
end $$;

-- ================================================================ pulse (hero numbers)
create or replace function public.explore_pulse() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid text := auth.uid()::text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  return jsonb_build_object(
    'online', (select count(*) from profiles p where p.show_online and not p.is_seed and p.last_seen_at > now() - interval '5 minutes'),
    'posts_week', (select count(*) from posts p join profiles a on a.id = p.author_id where not a.is_seed and p.created_at > now() - interval '7 days'),
    'wins_week', (select count(*) from wins w join profiles a on a.id = w.user_id where not a.is_seed and w.created_at > now() - interval '7 days'),
    'hires_total', (select count(*) from wins w join profiles a on a.id = w.user_id where not a.is_seed and w.type in ('job', 'gig')),
    'members_week', (select count(*) from profiles p where not p.is_seed and p.created_at > now() - interval '7 days'),
    'members', (select count(*) from profiles p where not p.is_seed and not p.banned),
    'threads', (select count(*) from threads),
    'classes_upcoming', (select count(*) from classes cl where cl.starts_at + make_interval(mins => cl.minutes) > now()
       and coalesce(to_jsonb(cl) ->> 'status', 'scheduled') not in ('cancelled', 'canceled', 'no_show', 'ended')));
end $$;

-- ================================================================ unified search
/** People (privacy-respecting), Threads, posts and squads matching q (2+ characters). */
create or replace function public.explore_search(p_q text, p_limit int default 8) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid text := auth.uid()::text; q text := trim(coalesce(p_q, '')); lim int := least(greatest(coalesce(p_limit, 8), 1), 30); pat text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if length(q) < 2 then return jsonb_build_object('people', '[]'::jsonb, 'threads', '[]'::jsonb, 'posts', '[]'::jsonb, 'squads', '[]'::jsonb); end if;
  pat := explore_like(q);
  return jsonb_build_object(
    'people', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from explore_people(q, null, null, null, null, false, false, false, lim, 0) x),
    'threads', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'slug', t.slug, 'name', t.name, 'description', t.description,
        'category', t.category, 'member_count', t.member_count) order by t.member_count desc), '[]'::jsonb)
      from (select * from threads t where t.name ilike pat or t.slug ilike pat or t.description ilike pat order by t.member_count desc limit lim) t),
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'body', left(p.body, 200), 'score', p.score,
        'author_id', case when p.is_anonymous then null else p.author_id end, 'thread_id', p.thread_id, 'created_at', p.created_at,
        'comments', (select count(*) from comments cm where cm.post_id = p.id)) order by p.created_at desc), '[]'::jsonb)
      from (select p.* from posts p join profiles a on a.id = p.author_id
            where (p.title ilike pat or p.body ilike pat) and not a.banned and not explore_blocked(uid, p.author_id)
            order by p.created_at desc limit lim) p),
    'squads', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'idea_type', s.idea_type, 'status', s.status,
        'roles', (select coalesce(jsonb_agg(o.role_needed), '[]'::jsonb) from squad_openings o where o.squad_id = s.id and o.status = 'open'))), '[]'::jsonb)
      from (select s.* from squads s join profiles ow on ow.id = s.owner_id
            where not ow.is_seed and not explore_blocked(uid, s.owner_id)
              and (s.name ilike pat or s.description ilike pat or s.idea_type ilike pat or array_to_string(s.stack, ' ') ilike pat
                   or exists (select 1 from squad_openings o where o.squad_id = s.id and o.role_needed ilike pat))
            order by s.created_at desc limit lim) s));
end $$;

-- ================================================================ Thread category (owner / mod)
create or replace function public.set_thread_category(p_thread text, p_category text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; r text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_category not in ('career', 'interviews', 'stacks', 'learning', 'build', 'freelance', 'campus', 'city', 'offtopic', 'general') then
    raise exception 'Pick one of the listed categories.' using errcode = 'P0001';
  end if;
  select role into r from thread_members where thread_id = p_thread and user_id = uid and not banned;
  if coalesce(r, '') not in ('owner', 'mod') and not is_admin() then raise exception 'Thread owners and mods only.' using errcode = 'P0001'; end if;
  update threads set category = p_category where id = p_thread;
end $$;

-- ================================================================ social notifications
/** "X started following you" (once a day per pair; never from someone the target blocked). */
create or replace function public.explore_notify_follow() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; seed boolean;
begin
  if new.follower_id = new.following_id then return new; end if;
  if exists (select 1 from blocks where blocker_id = new.following_id and blocked_id = new.follower_id) then return new; end if;
  select username, is_seed into who, seed from profiles where id = new.follower_id;
  if who is null or seed then return new; end if;
  if exists (select 1 from notifications where user_id = new.following_id and href = '/profile/' || new.follower_id
             and icon = 'user-plus' and created_at > now() - interval '1 day') then return new; end if;
  insert into notifications (user_id, icon, text, href) values (new.following_id, 'user-plus', who || ' started following you.', '/profile/' || new.follower_id);
  return new;
end $$;
drop trigger if exists follows_explore_notify on public.follows;
create trigger follows_explore_notify after insert on public.follows for each row execute function public.explore_notify_follow();

/** "X cheered your win" for each new cheer (once per cheerer per win). */
create or replace function public.explore_notify_cheer() returns trigger
language plpgsql security definer set search_path = public as $$
declare added text; who text; txt text;
begin
  for added in select unnest(new.cheers) except select unnest(old.cheers) loop
    if added = new.user_id then continue; end if;
    if exists (select 1 from blocks where blocker_id = new.user_id and blocked_id = added) then continue; end if;
    select username into who from profiles where id = added;
    if who is null then continue; end if;
    txt := who || ' cheered your win: "' || left(new.text, 60) || case when length(new.text) > 60 then '...' else '' end || '"';
    if exists (select 1 from notifications where user_id = new.user_id and text = txt) then continue; end if;
    insert into notifications (user_id, icon, text, href) values (new.user_id, 'party-popper', txt, '/wins');
  end loop;
  return new;
end $$;
drop trigger if exists wins_explore_cheer on public.wins;
create trigger wins_explore_cheer after update of cheers on public.wins for each row execute function public.explore_notify_cheer();

-- ================================================================ grants
revoke all on function public.explore_blocked(text, text), public.explore_like(text),
  public.explore_people(text, text, text, text, text, boolean, boolean, boolean, int, int),
  public.trending_posts(int, int), public.trending_threads(int, text), public.rising_builders(int),
  public.explore_classes(int), public.open_squads(int), public.explore_pulse(), public.explore_search(text, int),
  public.set_thread_category(text, text), public.explore_notify_follow(), public.explore_notify_cheer() from public, anon;
revoke all on function public.explore_notify_follow(), public.explore_notify_cheer(), public.explore_blocked(text, text) from authenticated;
grant execute on function public.explore_like(text),
  public.explore_people(text, text, text, text, text, boolean, boolean, boolean, int, int),
  public.trending_posts(int, int), public.trending_threads(int, text), public.rising_builders(int),
  public.explore_classes(int), public.open_squads(int), public.explore_pulse(), public.explore_search(text, int),
  public.set_thread_category(text, text) to authenticated;
