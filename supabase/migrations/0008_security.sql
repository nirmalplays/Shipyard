-- 0008: Security & trust hotfix (docs/audit/bugs.md B-01..B-03, B-05..B-09, B-11, B-12, B-16..B-20, B-26,
-- product-gaps findings 1, 4, 5, 6, 7, 8, 9). Idempotent: safe to re-run with every other migration.
-- Owner: Developer 1 (Security & Trust). Functions from 0001-0007 re-defined here are owned by this file now.
--
-- Rule used everywhere below: a write is "from a client" when current_user is 'authenticated' or 'anon'
-- (PostgREST). SECURITY DEFINER RPCs run as the owner, so server-side writes are trusted.

-- ================================================================ B-06: server-set timestamps
/** Before insert: the listed timestamp columns get now(). Before update: they keep their old value. Clients only. */
create or replace function public.force_server_time() returns trigger
language plpgsql set search_path = public as $$
declare col text; patch jsonb := '{}';
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  foreach col in array tg_argv loop
    if tg_op = 'INSERT' then
      patch := patch || jsonb_build_object(col, now());
    else
      patch := patch || jsonb_build_object(col, to_jsonb(old) -> col);
    end if;
  end loop;
  new := jsonb_populate_record(new, patch);
  return new;
end $$;

do $$
declare spec text; tbl text; cols text;
begin
  foreach spec in array array[
    'follows:created_at', 'conversations:created_at', 'conversation_members:joined_at', 'messages:created_at',
    'posts:created_at', 'comments:created_at', 'wins:created_at', 'squads:created_at', 'squad_applications:created_at',
    'tasks:created_at', 'projects:launched_at', 'endorsements:created_at', 'reports:created_at', 'blocks:created_at',
    'notifications:created_at', 'waitlist:created_at', 'thread_members:joined_at', 'post_saves:created_at',
    'feed_feedback:created_at', 'threads:created_at', 'friendships:created_at', 'class_rsvps:created_at',
    'classes:created_at', 'skill_attempts:started_at', 'game_plays:started_at', 'learning_members:joined_at',
    'learning_waitlist:created_at', 'mentor_offers:created_at', 'rep_events:created_at', 'moderation_actions:created_at',
    'strikes:created_at', 'appeals:created_at'
  ] loop
    tbl := split_part(spec, ':', 1);
    cols := split_part(spec, ':', 2);
    if to_regclass('public.' || tbl) is null then continue; end if;
    execute format('drop trigger if exists zz_server_time on public.%I', tbl);
    execute format('create trigger zz_server_time before insert or update on public.%I for each row execute function public.force_server_time(%s)',
                   tbl, (select string_agg(quote_literal(x), ', ') from unnest(string_to_array(cols, ',')) x));
  end loop;
end $$;

-- Rows forged before this fix: nothing may be dated in the future (B-07).
update public.posts set created_at = now() where created_at > now() + interval '1 minute';
update public.messages set created_at = now() where created_at > now() + interval '1 minute';
update public.comments set created_at = now() where created_at > now() + interval '1 minute';

-- ================================================================ B-01 + audit #7: profile columns are server-owned
create or replace function public.protect_profile_fields() returns trigger
language plpgsql as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    new.rep := 0; new.is_admin := false; new.is_pool_mod := false; new.is_captain := false; new.is_seed := false;
    new.game_points := 0; new.game_streak := 0; new.last_game_date := null;
    new.login_streak := 0; new.best_login_streak := 0; new.last_active_date := null; new.streak_freezes := 1;
    new.muted_until := null; new.suspended_until := null; new.banned := false; new.badges := '{}'; new.streak := 1;
    new.title := '';
    new.skill_level := null; new.skill_stack := null; new.strengths := '{}'; new.weak_topics := '{}';
    new.last_skill_check := null; new.mentor_status := 'none';
    new.last_seen_at := null; new.handle_changed_at := null; new.created_at := now();
  else
    new.id := old.id;
    new.rep := old.rep; new.is_admin := old.is_admin; new.is_pool_mod := old.is_pool_mod; new.is_captain := old.is_captain;
    new.is_seed := old.is_seed;
    new.game_points := old.game_points; new.game_streak := old.game_streak; new.last_game_date := old.last_game_date;
    new.login_streak := old.login_streak; new.best_login_streak := old.best_login_streak; new.last_active_date := old.last_active_date;
    new.streak_freezes := old.streak_freezes; new.muted_until := old.muted_until; new.suspended_until := old.suspended_until;
    new.banned := old.banned; new.badges := old.badges; new.streak := old.streak;
    new.title := old.title;
    new.skill_level := old.skill_level; new.skill_stack := old.skill_stack; new.strengths := old.strengths;
    new.weak_topics := old.weak_topics; new.last_skill_check := old.last_skill_check; new.mentor_status := old.mentor_status;
    new.last_seen_at := old.last_seen_at; new.created_at := old.created_at;
    -- guard_handle (runs earlier) stamps handle_changed_at when the username changes; nothing else may touch it.
    if new.username is not distinct from old.username then new.handle_changed_at := old.handle_changed_at; end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_protect_fields on public.profiles;
create trigger profiles_protect_fields before insert or update on public.profiles
  for each row execute function public.protect_profile_fields();

-- guard_handle is SECURITY DEFINER, so inside it current_user is the owner and its "client only" rules (reserved
-- handles, once-per-30-days) never fired. The caller's role is read from the session setting instead.
create or replace function public.guard_handle() returns trigger
language plpgsql security definer set search_path = public as $$
declare client boolean := coalesce(current_setting('role', true), '') in ('authenticated', 'anon');
begin
  if tg_op = 'UPDATE' and new.username is not distinct from old.username then return new; end if;
  if new.username !~ '^[a-z0-9_.]{3,20}$' then
    raise exception 'Usernames are 3-20 characters: lowercase letters, numbers, underscore and dot.' using errcode = 'P0001';
  end if;
  if client and exists (select 1 from reserved_handles where handle = new.username) then
    raise exception 'That username is reserved.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and client then
    if old.handle_changed_at is not null and old.handle_changed_at > now() - interval '30 days' then
      raise exception 'You can change your username once every 30 days.' using errcode = 'P0001';
    end if;
    new.handle_changed_at := now();
  end if;
  return new;
end $$;

drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles for insert to authenticated with check (id = auth.uid()::text);
-- Deleting and re-inserting your own row was a way around the guards; deletion goes through delete_my_account().
drop policy if exists profiles_delete on public.profiles;

-- ================================================================ B-16: privacy enforced on the server
-- The real college lives in profile_private (readable by its owner only). profiles.college is the public value:
-- '' when show_college is off. last_seen_at is null unless show_online is on. Realtime payloads carry only public values.
create table if not exists public.profile_private (
  id text primary key references public.profiles(id) on delete cascade deferrable initially deferred,
  college text not null default ''
);
alter table public.profile_private enable row level security;
drop policy if exists profile_private_own on public.profile_private;
create policy profile_private_own on public.profile_private for select to authenticated
  using (id = auth.uid()::text or public.is_admin());

create or replace function public.profile_privacy() returns trigger
language plpgsql security definer set search_path = public as $$
declare real text;
begin
  if tg_op = 'INSERT' then
    real := new.college;
  else
    select college into real from profile_private where id = new.id;
    real := coalesce(real, old.college);
    -- '' while hidden is just the masked value coming back from the client: keep the stored college.
    if new.college is distinct from old.college and (coalesce(new.college, '') <> '' or new.show_college) then
      real := new.college;
    end if;
  end if;
  insert into profile_private (id, college) values (new.id, coalesce(real, ''))
    on conflict (id) do update set college = excluded.college where profile_private.college is distinct from excluded.college;
  new.college := case when new.show_college then coalesce(real, '') else '' end;
  if not new.show_online then new.last_seen_at := null; end if;
  return new;
end $$;
drop trigger if exists profiles_zz_privacy on public.profiles;
create trigger profiles_zz_privacy before insert or update on public.profiles
  for each row execute function public.profile_privacy();

insert into public.profile_private (id, college) select id, college from public.profiles on conflict (id) do nothing;
update public.profiles set college = '' where not show_college and college <> '';
update public.profiles set last_seen_at = null where not show_online and last_seen_at is not null;

/** The real college (for matching and placement only; never returned to other users). */
create or replace function public._college(p_uid text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(college, '') from profile_private where id = p_uid), (select college from profiles where id = p_uid), '')
$$;

-- ================================================================ B-26: presence off the realtime publication
create table if not exists public.presence (
  user_id text primary key references public.profiles(id) on delete cascade,
  last_seen_at timestamptz not null default now()
);
alter table public.presence enable row level security; -- no policies: read through online_count / online_people / last_seen
insert into public.presence (user_id, last_seen_at)
  select id, last_seen_at from public.profiles where last_seen_at is not null on conflict (user_id) do nothing;

/** When someone was last seen, or null if they hide their online status. */
create or replace function public.last_seen(p_uid text) returns timestamptz
language sql stable security definer set search_path = public as $$
  select pr.last_seen_at from presence pr join profiles p on p.id = pr.user_id where pr.user_id = p_uid and p.show_online
$$;

/**
 * Every minute while the app is open: presence + daily login streak. Presence goes to `presence` (not published to
 * realtime). profiles.last_seen_at is a coarse public mirror (written at most every 3 minutes, only for people who
 * show their online status) kept for older queries; new code should use last_seen() / online_people().
 */
create or replace function public.heartbeat() returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; p profiles; today date := (now() at time zone 'Asia/Kolkata')::date; milestone text;
begin
  select * into p from profiles where id = uid;
  if p.id is null then return null; end if;
  insert into presence (user_id, last_seen_at) values (uid, now())
    on conflict (user_id) do update set last_seen_at = excluded.last_seen_at;
  if p.show_online and (p.last_seen_at is null or p.last_seen_at < now() - interval '3 minutes') then
    update profiles set last_seen_at = now() where id = uid;
  end if;
  if p.last_active_date is distinct from today then
    if p.last_active_date = today - 1 then
      update profiles set login_streak = login_streak + 1, last_active_date = today where id = uid returning * into p;
    elsif p.last_active_date = today - 2 and p.streak_freezes > 0 then
      update profiles set login_streak = login_streak + 1, streak_freezes = streak_freezes - 1, last_active_date = today where id = uid returning * into p;
    else
      update profiles set login_streak = 1, last_active_date = today where id = uid returning * into p;
    end if;
    update profiles set best_login_streak = greatest(best_login_streak, login_streak), streak = login_streak where id = uid;
    if extract(isodow from today) = 1 then update profiles set streak_freezes = 1 where id = uid; end if;
    milestone := case p.login_streak when 7 then '7-day streak' when 30 then '30-day streak' when 100 then '100-Day Grinder' when 365 then '365-day streak' end;
    if milestone is not null and not milestone = any(p.badges) then
      update profiles set badges = badges || milestone where id = uid;
      insert into notifications(user_id, icon, text, href) values (uid, 'flame', 'Streak milestone: ' || milestone || '. New badge unlocked.', '/profile/' || uid);
    end if;
  end if;
  return jsonb_build_object('login_streak', p.login_streak, 'milestone', milestone);
end $$;

/** Online members (last 3 minutes, showing their status). With a chat id: only if you can see that chat (B-37). */
create or replace function public.online_count(p_conv text default null) returns int
language sql stable security definer set search_path = public as $$
  select case when p_conv is not null and not (public.is_member(p_conv) or public.is_public_group(p_conv)) then 0 else (
    select count(*)::int from presence pr join profiles p on p.id = pr.user_id
    where pr.last_seen_at > now() - interval '3 minutes' and p.show_online and not p.banned
      and (p_conv is null or exists (select 1 from conversation_members m where m.conversation_id = p_conv and m.user_id = p.id))
  ) end
$$;

/** Ids of people online in the last 5 minutes who show their status (never blocked people, never yourself). */
create or replace function public.online_people() returns table (user_id text)
language sql stable security definer set search_path = public as $$
  select pr.user_id from presence pr join profiles p on p.id = pr.user_id
  where pr.last_seen_at > now() - interval '5 minutes' and p.show_online and not p.banned and p.id <> auth.uid()::text
    and not exists (select 1 from blocks b where (b.blocker_id = auth.uid()::text and b.blocked_id = p.id)
                                            or (b.blocker_id = p.id and b.blocked_id = auth.uid()::text))
  order by pr.last_seen_at desc limit 300
$$;

/** People search that honours "Appear in search" and "Show my college", and skips blocked/banned members. */
create or replace function public.search_people(p_q text, p_limit int default 30)
returns table (id text, username text, name text)
language sql stable security definer set search_path = public as $$
  with q as (select '%' || replace(replace(replace(lower(trim(coalesce(p_q, ''))), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pat)
  select p.id, p.username, p.name from profiles p, q
  where length(trim(coalesce(p_q, ''))) >= 1 and p.searchable and not p.banned and not p.is_seed and p.id <> auth.uid()::text
    and not exists (select 1 from blocks b where (b.blocker_id = auth.uid()::text and b.blocked_id = p.id)
                                            or (b.blocker_id = p.id and b.blocked_id = auth.uid()::text))
    and (lower(p.name) like q.pat or lower(p.username) like q.pat or lower(p.role) like q.pat or lower(p.city) like q.pat
         or (p.show_college and lower(p.college) like q.pat)
         or exists (select 1 from unnest(p.stack) s where lower(s) like q.pat))
  order by (lower(p.username) like q.pat) desc, p.rep desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100)
$$;

-- ================================================================ B-02: members may only touch their own read/mute state
revoke update on public.conversation_members from authenticated, anon;
grant update (last_read_at, muted_until) on public.conversation_members to authenticated;
drop policy if exists members_update_self on public.conversation_members;
create policy members_update_self on public.conversation_members for update to authenticated
  using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);

-- B-09: you can add only yourself, as a member, to a public group. Everything else goes through RPCs.
drop policy if exists members_join on public.conversation_members;
create policy members_join on public.conversation_members for insert to authenticated
  with check (
    user_id = auth.uid()::text and role = 'member' and timeout_until is null
    and exists (select 1 from conversations c where c.id = conversation_id and c.kind in ('open', 'batch', 'stack', 'college', 'pool'))
  );

-- B-09: no direct conversation inserts (open_dm, create_group, create_squad... create them).
drop policy if exists conv_insert on public.conversations;

-- ================================================================ B-03: captains edit only safe fields
revoke update on public.conversations from authenticated, anon;
grant update (title, description, emoji, slow_mode_until) on public.conversations to authenticated;
drop policy if exists conv_update on public.conversations;
create policy conv_update on public.conversations for update to authenticated
  using (kind in ('open', 'pod', 'squad') and exists (select 1 from conversation_members m
         where m.conversation_id = conversations.id and m.user_id = auth.uid()::text and m.role = 'captain'))
  with check (kind in ('open', 'pod', 'squad') and exists (select 1 from conversation_members m
         where m.conversation_id = conversations.id and m.user_id = auth.uid()::text and m.role = 'captain'));

create or replace function public.guard_conversation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.title is distinct from old.title then
    if length(trim(new.title)) < 2 or length(new.title) > 60 then
      raise exception 'Group names are 2 to 60 characters.' using errcode = 'P0001';
    end if;
    perform check_content(new.title);
  end if;
  if new.description is distinct from old.description then
    if length(new.description) > 300 then raise exception 'Descriptions are 300 characters max.' using errcode = 'P0001'; end if;
    perform check_content(new.description);
  end if;
  if new.slow_mode_until is distinct from old.slow_mode_until and new.slow_mode_until > now() + interval '2 hours' then
    new.slow_mode_until := now() + interval '2 hours';
  end if;
  return new;
end $$;
drop trigger if exists conversations_guard on public.conversations;
create trigger conversations_guard before update of title, description, slow_mode_until on public.conversations
  for each row when (current_user in ('authenticated', 'anon')) execute function public.guard_conversation();

-- ================================================================ B-08 / B-34 / B-33: messages
drop policy if exists messages_send on public.messages;
create policy messages_send on public.messages for insert to authenticated
  with check (sender_id = auth.uid()::text and public.is_member(conversation_id)
              and type in ('text', 'code', 'poll', 'win', 'voice', 'image', 'video', 'file'));

create or replace function public.messages_server_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.reactions := '{}';
  new.reply_count := 0;
  if new.poll is not null and jsonb_typeof(new.poll -> 'options') = 'array' then
    new.poll := jsonb_set(new.poll, '{options}', coalesce((
      select jsonb_agg(case when jsonb_typeof(o) = 'object' then o || '{"votes": []}'::jsonb else o end order by i)
      from jsonb_array_elements(new.poll -> 'options') with ordinality as x(o, i)), '[]'));
  end if;
  if new.parent_id is not null and not exists (select 1 from messages p where p.id = new.parent_id and p.conversation_id = new.conversation_id) then
    raise exception 'You can only reply to a message in the same chat.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists messages_server_fields on public.messages;
create trigger messages_server_fields before insert on public.messages
  for each row when (current_user in ('authenticated', 'anon')) execute function public.messages_server_fields();

-- ================================================================ B-08: posts
create or replace function public.posts_server_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.score := 0; new.pinned := false; new.saves := 0; new.is_anonymous := false;
  new.reactions := '{"fire":[],"ship":[],"mind":[],"helpful":[]}';
  new.created_at := now();
  if new.thread_id is not null and not exists (
    select 1 from thread_members m where m.thread_id = new.thread_id and m.user_id = new.author_id and not m.banned) then
    raise exception 'Join this Thread to post in it.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists posts_server_fields on public.posts;
create trigger posts_server_fields before insert on public.posts
  for each row when (current_user in ('authenticated', 'anon')) execute function public.posts_server_fields();

-- ================================================================ B-05: game plays are private; leaderboards via RPC
drop policy if exists game_plays_read on public.game_plays;
create policy game_plays_read on public.game_plays for select to authenticated using (user_id = auth.uid()::text);

-- B-17: "today" starts at 00:00 IST, not 00:00 UTC of the IST date. College scope uses the real college; the
-- returned college respects "Show my college".
create or replace function public.game_leaderboard(p_period text, p_scope text) returns table (user_id text, name text, college text, points bigint, rank bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare uid text := auth.uid()::text; since date; since_ts timestamptz; my_college text;
begin
  since := case p_period when 'today' then today_ist() when 'week' then today_ist() - 6 else date_trunc('quarter', today_ist())::date end;
  since_ts := since::timestamp at time zone 'Asia/Kolkata';
  my_college := lower(trim(public._college(uid)));
  return query
  with scores as (
    select gp.user_id, sum(gp.points)::bigint pts from game_plays gp join games g on g.id = gp.game_id
    where not gp.flagged and gp.points > 0 and gp.finished_at >= since_ts
    group by gp.user_id
  )
  select s.user_id, pr.name, pr.college, s.pts, rank() over (order by s.pts desc)
  from scores s join profiles pr on pr.id = s.user_id
  where not pr.banned and case p_scope
    when 'pod' then share_pod(uid, s.user_id) or s.user_id = uid
    when 'college' then my_college <> '' and lower(trim(public._college(s.user_id))) = my_college
    when 'friends' then are_friends(uid, s.user_id) or s.user_id = uid
    else true end
  order by s.pts desc limit 50;
end $$;

-- ================================================================ B-07: For you never crashes on odd timestamps
create or replace function public.feed_for_you(p_limit int default 80)
returns table (post_id text, rank_score numeric, reason text)
language sql stable security definer set search_path = public as $$
  with me as (select * from profiles where id = auth.uid()::text),
  my_threads as (select thread_id from thread_members where user_id = auth.uid()::text and not banned),
  my_follows as (select following_id from follows where follower_id = auth.uid()::text),
  my_pod as (
    select m2.user_id from conversation_members m1
    join conversations c on c.id = m1.conversation_id and c.kind = 'pod'
    join conversation_members m2 on m2.conversation_id = c.id
    where m1.user_id = auth.uid()::text
  ),
  fb as (select kind, target_id from feed_feedback where user_id = auth.uid()::text),
  cand as (
    select p.id, p.author_id, p.thread_id, p.title, p.body, p.score, p.saves, p.created_at,
      a.rep as a_rep, a.stack as a_stack, a.city as a_city, t.name as t_name,
      greatest(0, extract(epoch from now() - p.created_at) / 3600.0) as age_h,
      coalesce(jsonb_array_length(p.reactions -> 'helpful'), 0) as helpful,
      (select count(*) from comments cm where cm.post_id = p.id) as n_comments,
      (select count(*) from reports r where r.target_type = 'post' and r.target_id = p.id and r.status = 'open') as n_reports
    from posts p
    join profiles a on a.id = p.author_id
    left join threads t on t.id = p.thread_id
    where p.created_at > now() - interval '30 days'
      and not exists (select 1 from blocks b where b.blocker_id = auth.uid()::text and b.blocked_id = p.author_id)
      and not exists (select 1 from fb where fb.kind = 'hide_post' and fb.target_id = p.id)
  ),
  scored as (
    select c.*,
      (c.thread_id in (select thread_id from my_threads)) as in_thread,
      (c.author_id in (select following_id from my_follows)) as followed,
      (c.author_id in (select user_id from my_pod) and c.author_id <> auth.uid()::text) as pod_mate,
      coalesce((select count(*) from unnest(c.a_stack) s where s = any((select stack from me)::text[])), 0)::numeric
        / greatest(1, coalesce(cardinality((select stack from me)), 0)) as stack_overlap,
      exists (select 1 from unnest(coalesce((select stack from me), '{}')) s
              where position(lower(split_part(s, ' ', 1)) in lower(coalesce(c.t_name, '') || ' ' || coalesce(c.title, '') || ' ' || c.body)) > 0) as topic_hit
    from cand c
  ),
  parts as (
    select s.*,
      least(1.0, case when s.in_thread then 0.35 else 0 end + case when s.followed then 0.30 else 0 end
        + case when s.pod_mate then 0.20 else 0 end + 0.25 * s.stack_overlap + case when s.topic_hit then 0.15 else 0 end
        + case when s.a_city = (select city from me) then 0.05 else 0 end) as relevance,
      ln(1 + greatest(s.score, 0) + 3 * greatest(s.saves, 0) + 4 * s.helpful + 2 * s.n_comments) as quality,
      1.0 / power(s.age_h + 2, 1.3) as freshness,
      (1 + 0.08 * ln(1 + greatest(s.a_rep, 0) / 100.0))
        * case when s.n_reports >= 3 then 0.1 when s.n_reports >= 1 then 0.5 else 1 end
        * case when exists (select 1 from fb where fb.kind = 'less_thread' and fb.target_id = s.thread_id) then 0.3 else 1 end
        * case when exists (select 1 from fb where fb.kind = 'less_author' and fb.target_id = s.author_id) then 0.3 else 1 end
        * case when s.author_id = auth.uid()::text then 0.6 else 1 end as trust
    from scored s
  ),
  base as (
    select pr.*, (0.4 + pr.relevance) * (1 + pr.quality) * pr.freshness * pr.trust as raw from parts pr
  ),
  diverse as (
    select b.*,
      row_number() over (partition by b.author_id order by b.raw desc) as nth_author,
      row_number() over (partition by coalesce(b.thread_id, 'none:' || b.id) order by b.raw desc) as nth_thread
    from base b
  )
  select d.id,
    round((d.raw * power(0.7, greatest(0, d.nth_author - 1)) * power(0.85, greatest(0, d.nth_thread - 2)) * 1000)::numeric, 4),
    case when d.pod_mate then 'From your Pod'
         when d.followed then 'From someone you follow'
         when d.in_thread then 'From t/' || d.t_name
         when d.stack_overlap > 0 or d.topic_hit then 'Matches your stack'
         else 'Popular on Shipyard' end
  from diverse d
  order by 2 desc
  limit p_limit
$$;

-- ================================================================ B-18: endorsements, squad members, project upvotes
drop policy if exists endorsements_insert on public.endorsements;   -- endorse() is the only path
drop policy if exists squad_members_owner on public.squad_members;
drop policy if exists squad_members_owner_update on public.squad_members;
create policy squad_members_owner_update on public.squad_members for update to authenticated
  using (exists (select 1 from squads s where s.id = squad_id and s.owner_id = auth.uid()::text))
  with check (exists (select 1 from squads s where s.id = squad_id and s.owner_id = auth.uid()::text));
drop policy if exists squad_members_owner_delete on public.squad_members;
create policy squad_members_owner_delete on public.squad_members for delete to authenticated
  using (user_id <> auth.uid()::text and exists (select 1 from squads s where s.id = squad_id and s.owner_id = auth.uid()::text));
drop policy if exists projects_insert on public.projects;
create policy projects_insert on public.projects for insert to authenticated
  with check (created_by = auth.uid()::text and cardinality(upvotes) = 0);

-- ================================================================ B-11: class Rep only when a class really happens
alter table public.classes add column if not exists host_joined_at timestamptz;
alter table public.classes add column if not exists rep_awarded_at timestamptz;

/**
 * +30 Rep to the host once per class, only after the host joined the room during the class and at least 2 other
 * people RSVPed/attended. Capped at +30 per IST day, logged in rep_events.
 */
create or replace function public._award_class_rep(p_class uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare cls classes; n int; earned int; pts int;
begin
  select * into cls from classes where id = p_class for update;
  if cls.id is null or cls.rep_awarded_at is not null or cls.host_joined_at is null then return false; end if;
  select count(*) into n from class_rsvps where class_id = p_class and user_id <> cls.host_id;
  if n < 2 then return false; end if;
  update classes set rep_awarded_at = now() where id = p_class;
  select coalesce(sum(points), 0) into earned from rep_events
    where user_id = cls.host_id and action = 'Taught a live class'
      and created_at >= (today_ist()::timestamp at time zone 'Asia/Kolkata');
  pts := least(30, 30 - earned);
  if pts > 0 then
    perform add_rep(cls.host_id, 'Taught a live class', pts, p_class::text);
    perform notify_user(cls.host_id, 'graduation-cap', 'You taught "' || cls.title || '" (+' || pts || ' Rep).', '/learning/' || coalesce(cls.pod_id, ''));
  end if;
  return true;
end $$;

create or replace function public.schedule_class(p_pod text, p_title text, p_starts_at timestamptz, p_minutes int default 60) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; lp learning_pods; cid uuid; who text; tname text; tstacks text[]; when_txt text; n int; admin boolean;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  select * into lp from learning_pods where id = p_pod;
  if lp.id is null then raise exception 'Learning Pod not found.'; end if;
  admin := coalesce((select is_admin from profiles where id = uid), false);
  if not exists (select 1 from learning_members where pod_id = p_pod and user_id = uid and role in ('mentor', 'submentor')) and not admin then
    raise exception 'Only this Pod''s mentor or sub-mentors can schedule classes.' using errcode = 'P0001';
  end if;
  if exists (select 1 from profiles where id = uid and (banned or suspended_until > now() or muted_until > now())) then
    raise exception 'Your account can''t schedule classes right now.' using errcode = 'P0001';
  end if;
  if p_starts_at < now() then raise exception 'Pick a time in the future.' using errcode = 'P0001'; end if;
  if p_starts_at > now() + interval '60 days' then raise exception 'Schedule classes up to 60 days ahead.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_title, ''))) < 4 then raise exception 'Give the class a clear title.' using errcode = 'P0001'; end if;
  if length(p_title) > 120 then raise exception 'Class titles are 120 characters max.' using errcode = 'P0001'; end if;
  perform check_content(p_title);
  select count(*) into n from classes where host_id = uid and created_at > now() - interval '1 day';
  if n >= 3 and not admin then raise exception 'You can schedule 3 classes a day. Try again tomorrow.' using errcode = 'P0001'; end if;
  select name, stacks into tname, tstacks from skill_topics where id = lp.topic;
  select username into who from profiles where id = uid;
  when_txt := to_char(p_starts_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM') || ' IST';
  insert into classes (pod_id, topic, title, host_id, starts_at, minutes) values (p_pod, lp.topic, trim(p_title), uid, p_starts_at, p_minutes) returning id into cid;
  insert into class_rsvps (class_id, user_id) values (cid, uid) on conflict do nothing;
  insert into notifications (user_id, icon, text, href)
    select distinct u.id, 'video', '@' || who || ' is teaching "' || trim(p_title) || '" (' || tname || ') · ' || when_txt || '. Attend or join the Pod.', '/learning/' || p_pod
    from profiles u
    where u.id <> uid and not u.banned and (
      exists (select 1 from learning_members m where m.pod_id = p_pod and m.user_id = u.id)
      or u.stack && tstacks or lp.topic = any(u.weak_topics)
      or exists (select 1 from follows f where f.follower_id = u.id and f.following_id = uid));
  insert into messages (conversation_id, sender_id, type, body)
    values ('pool', 'system', 'system', 'Live class: "' || trim(p_title) || '" by @' || who || ' · ' || tname || ' · ' || when_txt || '. Open Learn to attend.');
  insert into messages (conversation_id, sender_id, type, body)
    values (lp.conversation_id, 'system', 'system', 'Class scheduled: "' || trim(p_title) || '" · ' || when_txt);
  -- No Rep here: _award_class_rep() pays the host once the class actually happens.
  return cid;
end $$;

-- ================================================================ audit #8: live class safety (LiveKit grants)
-- Rooms: "class_<uuid>" (hosts publish, attendees watch + chat), "conv_<conversation id>" and "mock_<conversation id>"
-- (every allowed member publishes; captains/mentors/admins are room admins).
create or replace function public.livekit_token(p_room text) returns jsonb
language plpgsql security definer set search_path = public, private, extensions as $$
declare
  uid text := auth.uid()::text; me profiles; k text; s text; url text; allowed boolean := false; host boolean := false;
  publish boolean := false; cls classes; conv text; hdr text; body text; sig text; now_s bigint := extract(epoch from now())::bigint;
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
      or exists (select 1 from learning_members m where m.pod_id = cls.pod_id and m.user_id = uid and m.role in ('mentor', 'submentor'));
    allowed := true;           -- classes are open to the whole community
    publish := host;           -- only hosts can use camera, mic and screen share
    insert into class_rsvps (class_id, user_id) values (cls.id, uid) on conflict do nothing;
    if now() between cls.starts_at - interval '10 minutes' and cls.starts_at + make_interval(mins => cls.minutes) then
      if cls.host_id = uid and cls.host_joined_at is null then
        update classes set host_joined_at = now() where id = cls.id;
      end if;
      perform public._award_class_rep(cls.id);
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

-- ================================================================ B-12: Skill Check, one open attempt, time limit, 14-day rule
create or replace function public.start_skill_check(p_stack text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; last timestamptz; qids text[]; aid uuid; qs jsonb; a skill_attempts; limit_s int;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  select last_skill_check into last from profiles where id = uid;
  if last is not null and last > now() - interval '14 days' then
    raise exception 'You can retake the Skill Check on %.', to_char(last + interval '14 days', 'DD Mon') using errcode = 'P0001';
  end if;
  -- Attempts past their time limit are closed (unscored).
  update skill_attempts set finished_at = now()
    where user_id = uid and finished_at is null
      and started_at < now() - make_interval(secs => cardinality(question_ids) * 45 + 60);
  -- One open attempt at a time: resume it with the same questions and the time that is left.
  select * into a from skill_attempts where user_id = uid and finished_at is null order by started_at desc limit 1;
  if a.id is not null then
    limit_s := cardinality(a.question_ids) * 45 + 60;
    select jsonb_agg(jsonb_build_object('id', q.id, 'topic', q.topic, 'topic_name', t.name, 'prompt', q.prompt, 'code', q.code, 'options', q.options)
                     order by array_position(a.question_ids, q.id))
      into qs from skill_questions q join skill_topics t on t.id = q.topic where q.id = any(a.question_ids);
    return jsonb_build_object('attempt_id', a.id, 'seconds_per_question', 45, 'questions', qs, 'resumed', true,
      'time_limit_seconds', limit_s, 'seconds_left', greatest(0, limit_s - extract(epoch from now() - a.started_at)::int));
  end if;
  select array_agg(id) into qids from (
    (select q.id from skill_questions q join skill_topics t on t.id = q.topic
      where p_stack = any(t.stacks) and not '*' = any(t.stacks) order by random() limit 7)
    union all
    (select q.id from skill_questions q join skill_topics t on t.id = q.topic
      where '*' = any(t.stacks) order by random() limit 3)
  ) x;
  if cardinality(coalesce(qids, '{}')) < 10 then
    qids := coalesce(qids, '{}') || array(select q.id from skill_questions q join skill_topics t on t.id = q.topic
      where '*' = any(t.stacks) and not q.id = any(coalesce(qids, '{}')) order by random() limit 10 - cardinality(coalesce(qids, '{}')));
  end if;
  if qids is null or cardinality(qids) < 5 then raise exception 'No questions for this stack yet.'; end if;
  select array_agg(x order by random()) into qids from unnest(qids) x;
  insert into skill_attempts (user_id, stack, question_ids) values (uid, p_stack, qids) returning id into aid;
  limit_s := cardinality(qids) * 45 + 60;
  select jsonb_agg(jsonb_build_object('id', q.id, 'topic', q.topic, 'topic_name', t.name, 'prompt', q.prompt, 'code', q.code, 'options', q.options)
                   order by array_position(qids, q.id))
    into qs from skill_questions q join skill_topics t on t.id = q.topic where q.id = any(qids);
  return jsonb_build_object('attempt_id', aid, 'seconds_per_question', 45, 'questions', qs, 'resumed', false,
    'time_limit_seconds', limit_s, 'seconds_left', limit_s);
end $$;

create or replace function public.submit_skill_check(p_attempt uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; a skill_attempts; v_total int; v_correct int; lvl text; topics jsonb;
  strong text[]; weak text[]; pod text; last timestamptz;
begin
  select * into a from skill_attempts where id = p_attempt and user_id = uid for update;
  if a.id is null then raise exception 'Attempt not found.'; end if;
  if a.finished_at is not null then raise exception 'This Skill Check is already submitted.'; end if;
  select last_skill_check into last from profiles where id = uid for update;
  if last is not null and last > now() - interval '14 days' then
    raise exception 'You can retake the Skill Check on %.', to_char(last + interval '14 days', 'DD Mon') using errcode = 'P0001';
  end if;
  if now() > a.started_at + make_interval(secs => cardinality(a.question_ids) * 45 + 60) then
    raise exception 'Time is up for this Skill Check. Start a new one.' using errcode = 'P0001';
  end if;

  with graded as (
    select q.topic, (sa.answer = case when (p_answers ->> q.id) ~ '^-?[0-9]+$' then (p_answers ->> q.id)::int end) as ok
    from skill_questions q join skill_answers sa on sa.question_id = q.id
    where q.id = any(a.question_ids)
  ), per as (
    select g.topic, t.name, count(*) filter (where g.ok) as c, count(*) as n from graded g join skill_topics t on t.id = g.topic group by g.topic, t.name
  )
  select (select count(*) from graded), (select count(*) from graded where ok),
         coalesce((select jsonb_agg(jsonb_build_object('topic', topic, 'name', name, 'correct', c, 'total', n) order by c::float / n desc) from per), '[]'),
         coalesce((select array_agg(topic) from per where c::float / n >= 0.67), '{}'),
         coalesce((select array_agg(topic) from per where c::float / n < 0.5), '{}')
    into v_total, v_correct, topics, strong, weak;

  lvl := case when v_correct * 10 >= v_total * 9 then 'Expert' when v_correct * 10 >= v_total * 7 then 'Shipper'
              when v_correct * 10 >= v_total * 4 then 'Builder' else 'Explorer' end;
  update skill_attempts set answers = p_answers, correct = v_correct, level = lvl, topic_scores = topics, finished_at = now() where id = a.id;
  -- Any other open attempt is closed: one scored Skill Check per 14 days.
  update skill_attempts set finished_at = now() where user_id = uid and finished_at is null and id <> a.id;
  update profiles set skill_level = lvl, skill_stack = a.stack, strengths = strong, weak_topics = weak, last_skill_check = now(),
    badges = case when 'Skill Check' = any(badges) then badges else badges || 'Skill Check'::text end
    where id = uid;
  pod := public._join_skill_pod(uid, a.stack, lvl);
  return jsonb_build_object('level', lvl, 'correct', v_correct, 'total', v_total, 'topics', topics,
    'strengths', to_jsonb(strong), 'weak', to_jsonb(weak), 'skill_pod', pod);
end $$;

-- ================================================================ fake people out of matching (product-gaps #1)
create or replace function public.is_active_member(uid text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select not p.is_seed and not p.banned
                     and (coalesce(pr.last_seen_at, p.last_seen_at) > now() - interval '14 days' or p.created_at > now() - interval '14 days')
                   from profiles p left join presence pr on pr.user_id = p.id where p.id = uid), false)
$$;

create or replace function public.pod_candidates(p_uid text)
returns table (pod_id text, score numeric, members int, level_pts numeric, stack_pts numeric, local_pts numeric,
               activity_pts numeric, size_pts numeric, cohort_pts numeric)
language sql stable security definer set search_path = public as $$
  with me as (select p.*, lower(trim(public._college(p.id))) as real_college from profiles p where p.id = p_uid),
  pods as (
    select c.id, c.level, c.health_score, c.created_at, c.max_size,
           count(m.user_id)::int as n,
           count(m.user_id) filter (where public.is_active_member(m.user_id))::int as n_active
    from conversations c join conversation_members m on m.conversation_id = c.id
    where c.kind = 'pod' and c.goal = (select goal from me)
      and abs(public.level_rank(c.level) - public.level_rank((select experience from me))) <= 1
      and not exists (select 1 from conversation_members x where x.conversation_id = c.id and x.user_id = p_uid)
    group by c.id
    having count(m.user_id) < coalesce(c.max_size, 12)
  ),
  feats as (
    select p.*,
      (select count(*) from conversation_members m join profiles pr on pr.id = m.user_id
        where m.conversation_id = p.id and pr.stack && (select stack from me))::numeric / greatest(1, p.n) as stack_share,
      (select count(*) from conversation_members m join profiles pr on pr.id = m.user_id
        where m.conversation_id = p.id and pr.city = (select city from me))::numeric / greatest(1, p.n) as city_share,
      exists (select 1 from conversation_members m
        where m.conversation_id = p.id and (select real_college from me) <> ''
          and lower(trim(public._college(m.user_id))) = (select real_college from me)) as same_college
    from pods p
  )
  select f.id, 0::numeric, f.n,
    case when f.level = (select experience from me) then 25 else 10 end::numeric,
    round(25 * f.stack_share, 2),
    round(10 * f.city_share + case when f.same_college then 5 else 0 end, 2),
    round(15 * least(coalesce(f.health_score, 60), 100) / 100.0, 2),
    greatest(0, 10 - 1.5 * abs(8 - f.n_active))::numeric,
    case when f.created_at > now() - interval '21 days' then 5 else 0 end::numeric
  from feats f
$$;

/**
 * Pod matching with real people only. A new Pod starts with just this person and a welcome from the Shipyard bot;
 * the first real member is the Captain. Joining an existing Pod: the bot welcomes them and the Captain is notified.
 */
create or replace function public.match_pod(p_uid text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  p profiles; best record; pid text; goal_label text; n int; cap text; is_new boolean := false; total numeric; first text;
begin
  select * into p from profiles where id = p_uid;
  if p.id is null then raise exception 'create your profile first'; end if;
  first := split_part(p.name, ' ', 1);

  select c.id into pid from conversations c join conversation_members m on m.conversation_id = c.id
    where c.kind = 'pod' and m.user_id = p_uid limit 1;
  if pid is not null then return jsonb_build_object('pod_id', pid, 'existing', true); end if;

  select pc.*, (pc.level_pts + pc.stack_pts + pc.local_pts + pc.activity_pts + pc.size_pts + pc.cohort_pts) as total
    into best
    from public.pod_candidates(p_uid) pc
    order by (pc.level_pts + pc.stack_pts + pc.local_pts + pc.activity_pts + pc.size_pts + pc.cohort_pts) desc, pc.members asc, pc.pod_id
    limit 1;

  goal_label := case p.goal when 'job' then 'Job hunters' when 'internship' then 'Internship hunters'
                            when 'freelance' then 'Freelancers' else 'Learners' end;

  if best.pod_id is not null and best.total >= 30 then
    pid := best.pod_id;
    total := best.total;
  else
    is_new := true;
    select count(*) + 1 into n from conversations where kind = 'pod';
    insert into conversations (kind, title, emoji, description, level, goal, max_size, streak, best_streak, last_active_date, health_score)
      values ('pod', 'Pod #' || n || ' · ' || goal_label, '',
              'Your close circle: up to 12 devs at your level with the same goal.', p.experience, p.goal, 12, 1, 1, current_date, 60)
      returning id into pid;
  end if;

  insert into conversation_members (conversation_id, user_id, last_read_at) values (pid, p_uid, now()) on conflict do nothing;
  insert into messages (conversation_id, sender_id, type, body) values (pid, 'system', 'system', p.name || ' joined');

  select user_id into cap from conversation_members where conversation_id = pid and role = 'captain' limit 1;
  if cap is null then
    select m.user_id into cap from conversation_members m join profiles pr on pr.id = m.user_id
      where m.conversation_id = pid and not pr.is_seed order by m.joined_at, m.user_id limit 1;
    update conversation_members set role = 'captain' where conversation_id = pid and user_id = cap;
  end if;

  if is_new or cap = p_uid then
    insert into messages (conversation_id, sender_id, type, body)
      values (pid, 'bot', 'text', 'Welcome to your new Pod, ' || first || '. You started it, so you are its Captain: people who match you will land here, and you''ll be the first to say hi.');
  else
    insert into messages (conversation_id, sender_id, type, body)
      values (pid, 'bot', 'text', 'Welcome, ' || first || '! Introduce yourself: name, stack, and your biggest struggle right now.');
    if cap is not null then
      perform notify_user(cap, 'users', p.name || ' just joined your Pod. Say hi so they feel at home.', '/chat/' || pid);
    end if;
  end if;

  return jsonb_build_object('pod_id', pid, 'new_pod', is_new, 'score', coalesce(total, 0),
    'breakdown', case when is_new then null else jsonb_build_object('level', best.level_pts, 'stack', best.stack_pts,
      'local', best.local_pts, 'activity', best.activity_pts, 'size', best.size_pts, 'cohort', best.cohort_pts) end);
end $$;

/** Find or create an auto-placed group and add the member. Real people only; no seed members, no fake greetings. */
create or replace function public._place_in(uid text, p_key text, p_kind text, p_title text, p_emoji text, p_desc text,
                                           seed_filter text[], p_level text default null, p_goal text default null)
returns text language plpgsql security definer set search_path = public as $$
declare cid text; who text;
begin
  select name into who from profiles where id = uid;
  if p_kind = 'pod' then
    return public.match_pod(uid) ->> 'pod_id';
  end if;
  select id into cid from conversations where group_key = p_key;
  if cid is null then
    insert into conversations(kind, title, emoji, description, group_key, level, goal, streak, best_streak, last_active_date)
      values (p_kind, p_title, p_emoji, p_desc, p_key, p_level, p_goal, 1, 1, current_date)
      returning id into cid;
    insert into messages(conversation_id, sender_id, type, body)
      select cid, 'bot', 'prompt', text from prompts order by random() limit 1;
  end if;
  insert into conversation_members(conversation_id, user_id, last_read_at) values (cid, uid, now()) on conflict do nothing;
  if found then
    insert into messages(conversation_id, sender_id, type, body) values (cid, 'system', 'system', who || ' joined');
  end if;
  return cid;
end $$;

-- Placement uses the real college (even when it's hidden from others).
create or replace function public.place_new_member() returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; p profiles; pod text; first_stack text; col text;
begin
  select * into p from profiles where id = uid;
  if p.id is null then raise exception 'create your profile first'; end if;
  first_stack := coalesce(p.stack[1], 'React');
  col := trim(public._college(uid));
  pod := public.match_pod(uid) ->> 'pod_id';
  perform _place_in(uid, 'batch:' || lower(p.city), 'batch', '2026 Grads – ' || p.city, '',
                    'Everyone graduating around 2026 in ' || p.city || '.', array[p.city]);
  perform _place_in(uid, 'stack:' || lower(first_stack), 'stack', first_stack || ' Gang', '',
                    'All things ' || first_stack || '. Doubts, wins, memes.', array[first_stack]);
  if length(col) > 0 then
    perform _place_in(uid, 'college:' || lower(col), 'college', col || ' Devs', '', 'Devs from ' || col || '.', array[p.city]);
  end if;
  if not exists (select 1 from notifications where user_id = uid and href = '/chat/' || pod) then
    insert into notifications (user_id, icon, text, href)
      values (uid, 'users', 'You''ve been placed in your Pod and groups for your city, stack and college.', '/chat/' || pod);
  end if;
  return pod;
end $$;

-- ================================================================ B-20: account deletion keeps other people's history
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
declare uid text := auth.uid()::text; who text; sq record; heir text; cv record; th record;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select name into who from profiles where id = uid;

  -- Squads: hand over to another member; a squad with nobody else is removed with its chat.
  for sq in select * from squads where owner_id = uid loop
    select m.user_id into heir from squad_members m
      left join conversation_members cm on cm.conversation_id = sq.conversation_id and cm.user_id = m.user_id
      where m.squad_id = sq.id and m.user_id <> uid order by cm.joined_at nulls last, m.user_id limit 1;
    if heir is null then
      delete from conversations where id = sq.conversation_id;
      delete from squads where id = sq.id;
    else
      update squads set owner_id = heir where id = sq.id;
      update conversation_members set role = 'captain' where conversation_id = sq.conversation_id and user_id = heir;
      insert into messages (conversation_id, sender_id, type, body)
        values (sq.conversation_id, 'system', 'system', coalesce((select name from profiles where id = heir), 'A member') || ' now leads the squad.');
      perform notify_user(heir, 'users', 'You now lead ' || sq.name || '.', '/squad/' || sq.id);
    end if;
  end loop;

  -- Chats where I was the only Captain: the longest-standing member takes over.
  for cv in select m.conversation_id from conversation_members m join conversations c on c.id = m.conversation_id
            where m.user_id = uid and m.role = 'captain' and c.kind <> 'dm'
              and not exists (select 1 from conversation_members o where o.conversation_id = m.conversation_id and o.user_id <> uid and o.role = 'captain') loop
    update conversation_members set role = 'captain'
      where conversation_id = cv.conversation_id and user_id = (
        select user_id from conversation_members where conversation_id = cv.conversation_id and user_id <> uid and role = 'member'
        order by joined_at, user_id limit 1);
  end loop;

  -- Threads I own: a mod (or the longest-standing member) becomes the owner.
  for th in select thread_id from thread_members where user_id = uid and role = 'owner' loop
    update thread_members set role = 'owner'
      where thread_id = th.thread_id and user_id = (
        select user_id from thread_members where thread_id = th.thread_id and user_id <> uid and not banned
        order by (role = 'mod') desc, joined_at, user_id limit 1);
  end loop;

  -- My messages: removed. Ones other people replied to stay as a "Message deleted" line so their replies survive.
  update messages m set sender_id = 'system', type = 'system', body = 'Message deleted', code = null, lang = null,
    poll = null, media = null, reactions = '{}'
    where m.sender_id = uid and exists (select 1 from messages r where r.parent_id = m.id and r.sender_id <> uid);
  delete from messages where sender_id = uid;

  -- DMs and groups stay for everyone else; my memberships go with the profile (cascade).
  delete from profiles where id = uid;
  delete from projects p where not exists (select 1 from project_contributors c where c.project_id = p.id);
  delete from auth.users where id = auth.uid();
end $$;

-- ================================================================ live data: no seed people, honest counts (idempotent)
do $$
declare seeds text[];
begin
  if coalesce(current_setting('shipyard.keep_seed', true), '') <> 'on' then
    select coalesce(array_agg(id), '{}') into seeds from profiles where is_seed;
    if cardinality(seeds) > 0 then
      delete from conversations where id in (select conversation_id from squads where owner_id = any(seeds));
      delete from conversations c where c.kind = 'dm'
        and exists (select 1 from conversation_members m where m.conversation_id = c.id and m.user_id = any(seeds));
      delete from conversations c where c.kind in ('pod', 'open', 'squad')
        and exists (select 1 from conversation_members m where m.conversation_id = c.id and m.user_id = any(seeds))
        and not exists (select 1 from conversation_members m where m.conversation_id = c.id and not (m.user_id = any(seeds)));
      update messages m set sender_id = 'system', type = 'system', body = 'Message removed', code = null, lang = null,
        poll = null, media = null, reactions = '{}'
        where m.sender_id = any(seeds) and exists (select 1 from messages r where r.parent_id = m.id and not (r.sender_id = any(seeds)));
      delete from messages where sender_id = any(seeds);
      delete from posts where author_id = any(seeds);
      delete from wins where user_id = any(seeds);
      delete from projects where created_by = any(seeds);
      delete from squads where owner_id = any(seeds);
      delete from notifications where href = any(array(select '/profile/' || x from unnest(seeds) x));
      delete from profiles where id = any(seeds);
      update posts set reactions = (select coalesce(jsonb_object_agg(k, (select coalesce(jsonb_agg(v), '[]') from jsonb_array_elements_text(val) v
                                    where not v = any(seeds))), '{}') from jsonb_each(reactions) e(k, val) where jsonb_typeof(val) = 'array')
        where reactions::text ~ ('"(' || array_to_string(seeds, '|') || ')"');
      update messages set reactions = (select coalesce(jsonb_object_agg(k, (select coalesce(jsonb_agg(v), '[]') from jsonb_array_elements_text(val) v
                                    where not v = any(seeds))), '{}') from jsonb_each(reactions) e(k, val) where jsonb_typeof(val) = 'array')
        where reactions::text ~ ('"(' || array_to_string(seeds, '|') || ')"');
      update wins set cheers = array(select x from unnest(cheers) x where not x = any(seeds)) where cheers && seeds;
      update projects set upvotes = array(select x from unnest(upvotes) x where not x = any(seeds)) where upvotes && seeds;
    end if;
  end if;
  -- Always: nothing seeded is "verified", counts are real, every Pod with people has a real Captain.
  update wins set verified = false where id like 'seed\_w\_%' and verified;
  update threads t set member_count = x.n
    from (select t2.id, (select count(*) from thread_members m where m.thread_id = t2.id and not m.banned)::int n from threads t2) x
    where x.id = t.id and t.member_count is distinct from x.n;
  update posts p set score = x.s
    from (select post_id, sum(value)::int s from post_votes group by post_id) x
    where x.post_id = p.id and p.score is distinct from x.s;
  update conversation_members cm set role = 'captain'
    from (select distinct on (m.conversation_id) m.conversation_id, m.user_id
          from conversation_members m join conversations c on c.id = m.conversation_id
          where c.kind = 'pod'
            and not exists (select 1 from conversation_members o where o.conversation_id = m.conversation_id and o.role = 'captain')
          order by m.conversation_id, m.joined_at, m.user_id) f
    where cm.conversation_id = f.conversation_id and cm.user_id = f.user_id;
end $$;

-- ================================================================ B-19: EXECUTE only for signed-in users
-- Internal helpers: never callable from the API.
revoke execute on function public._college(text), public._award_class_rep(uuid), public.force_server_time(),
  public.profile_privacy(), public.messages_server_fields(), public.posts_server_fields(), public.guard_conversation(),
  public.match_pod(text), public.pod_candidates(text), public._place_in(text, text, text, text, text, text, text[], text, text)
  from public, anon, authenticated;

-- Every SECURITY DEFINER function in public: revoke from PUBLIC and anon (the signed-out app calls none); keep or
-- grant authenticated only where it already had access (internal helpers stay closed).
do $$
declare f record; keep boolean;
begin
  for f in select p.oid, p.oid::regprocedure::text as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosecdef loop
    keep := has_function_privilege('authenticated', f.oid, 'EXECUTE');
    execute format('revoke execute on function %s from public, anon', f.sig);
    if keep then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant execute on function public.heartbeat(), public.online_count(text), public.online_people(), public.search_people(text, int),
  public.last_seen(text), public.livekit_token(text), public.schedule_class(text, text, timestamptz, int),
  public.start_skill_check(text), public.submit_skill_check(uuid, jsonb), public.game_leaderboard(text, text),
  public.feed_for_you(int), public.place_new_member(), public.delete_my_account() to authenticated;

-- New functions stop getting EXECUTE for PUBLIC/anon by default.
do $$
begin
  alter default privileges in schema public revoke execute on functions from public;
  alter default privileges in schema public revoke execute on functions from anon;
exception when others then
  raise notice 'default privileges not changed: %', sqlerrm;
end $$;
