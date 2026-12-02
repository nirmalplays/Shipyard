-- Shipyard v1 schema (PRD: "Data model: core tables").
-- IDs are text so seeded community content (u1, g_dsa, ...) and auth uuids share one key space.
-- Every table has RLS on. Writes that touch other people's rows (reactions, votes, placement)
-- go through SECURITY DEFINER functions that check membership.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id            text primary key,
  username      text unique not null,
  name          text not null,
  avatar_color  text not null default '#7C5CFF',
  bio           text not null default '',
  role          text not null default '',
  stack         text[] not null default '{}',
  experience    text not null default 'beginner' check (experience in ('beginner','intermediate','advanced')),
  goal          text not null default 'job' check (goal in ('job','internship','freelance','learning')),
  city          text not null default '',
  college       text not null default '',
  status_tag    text not null default 'Open to work',
  rep           int  not null default 0,
  streak        int  not null default 1,
  links         jsonb not null default '{}',
  badges        text[] not null default '{}',
  is_captain    boolean not null default false,
  is_seed       boolean not null default false,
  created_at    timestamptz not null default now()
);

create table if not exists public.follows (
  follower_id  text not null references public.profiles(id) on delete cascade,
  following_id text not null references public.profiles(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, following_id)
);

-- ---------------------------------------------------------------- groups, pods, chat
create table if not exists public.conversations (
  id               text primary key default gen_random_uuid()::text,
  kind             text not null check (kind in ('dm','pod','batch','stack','college','open','squad')),
  title            text not null,
  emoji            text not null default '💬',
  description      text not null default '',
  group_key        text unique,           -- auto-placement key, e.g. 'batch:chennai', 'stack:react'
  level            text,                  -- pods: experience level
  goal             text,                  -- pods: goal
  max_size         int,                   -- pods: 8-12
  theme            text,
  streak           int not null default 0,
  best_streak      int not null default 0,
  last_active_date date,
  squad_id         text,
  created_by       text,
  created_at       timestamptz not null default now()
);

create table if not exists public.conversation_members (
  conversation_id text not null references public.conversations(id) on delete cascade,
  user_id         text not null references public.profiles(id) on delete cascade,
  role            text not null default 'member' check (role in ('member','captain')),
  last_read_at    timestamptz not null default to_timestamp(0),
  joined_at       timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists conversation_members_user_idx on public.conversation_members(user_id);

create table if not exists public.messages (
  id              text primary key default gen_random_uuid()::text,
  conversation_id text not null references public.conversations(id) on delete cascade,
  sender_id       text not null,           -- profile id, or 'bot' / 'system'
  type            text not null default 'text' check (type in ('text','code','poll','win','prompt','system','voice')),
  body            text not null default '',
  code            text,
  lang            text,
  poll            jsonb,
  reply_to_id     text,
  reactions       jsonb not null default '{}',
  media_url       text,
  created_at      timestamptz not null default now()
);
create index if not exists messages_conv_idx on public.messages(conversation_id, created_at);

create table if not exists public.prompts (
  id       text primary key default gen_random_uuid()::text,
  text     text not null,
  category text not null default 'daily'
);

-- ---------------------------------------------------------------- feed
create table if not exists public.posts (
  id          text primary key default gen_random_uuid()::text,
  author_id   text not null references public.profiles(id) on delete cascade,
  hub_id      text,
  type        text not null default 'text' check (type in ('text','code','link','shiplog','poll')),
  body        text not null default '',
  code        text,
  lang        text,
  link        text,
  project_id  text,
  squad_id    text,
  is_anonymous boolean not null default false,
  reactions   jsonb not null default '{"fire":[],"ship":[],"mind":[],"helpful":[]}',
  created_at  timestamptz not null default now()
);
create index if not exists posts_created_idx on public.posts(created_at desc);

create table if not exists public.comments (
  id         text primary key default gen_random_uuid()::text,
  post_id    text not null references public.posts(id) on delete cascade,
  author_id  text not null references public.profiles(id) on delete cascade,
  parent_id  text,
  body       text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.wins (
  id         text primary key default gen_random_uuid()::text,
  user_id    text not null references public.profiles(id) on delete cascade,
  type       text not null check (type in ('interview','gig','job','shipped')),
  text       text not null,
  cheers     text[] not null default '{}',
  verified   boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- build (squads, projects)
create table if not exists public.squads (
  id              text primary key default gen_random_uuid()::text,
  name            text not null,
  emoji           text not null default '🚀',
  description     text not null default '',
  idea_type       text not null default 'Web app',
  owner_id        text not null references public.profiles(id) on delete cascade,
  status          text not null default 'forming' check (status in ('forming','building','shipped')),
  conversation_id text references public.conversations(id) on delete set null,
  stack           text[] not null default '{}',
  links           jsonb not null default '[]',
  created_at      timestamptz not null default now()
);
create table if not exists public.squad_members (
  squad_id   text not null references public.squads(id) on delete cascade,
  user_id    text not null references public.profiles(id) on delete cascade,
  role_title text not null default '',
  primary key (squad_id, user_id)
);
create table if not exists public.squad_openings (
  id          text primary key default gen_random_uuid()::text,
  squad_id    text not null references public.squads(id) on delete cascade,
  role_needed text not null,
  skills      text[] not null default '{}',
  commitment  text not null default '',
  status      text not null default 'open' check (status in ('open','filled'))
);
create table if not exists public.squad_applications (
  opening_id text not null references public.squad_openings(id) on delete cascade,
  user_id    text not null references public.profiles(id) on delete cascade,
  message    text not null default '',
  status     text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  primary key (opening_id, user_id)
);
create table if not exists public.tasks (
  id          text primary key default gen_random_uuid()::text,
  squad_id    text not null references public.squads(id) on delete cascade,
  title       text not null,
  assignee_id text references public.profiles(id) on delete set null,
  status      text not null default 'todo' check (status in ('todo','doing','done')),
  due_date    date,
  created_at  timestamptz not null default now()
);
create table if not exists public.projects (
  id          text primary key default gen_random_uuid()::text,
  squad_id    text references public.squads(id) on delete set null,
  title       text not null,
  tagline     text not null default '',
  description text not null default '',
  emoji       text not null default '🚀',
  live_url    text,
  repo_url    text,
  stack       text[] not null default '{}',
  upvotes     text[] not null default '{}',
  created_by  text references public.profiles(id) on delete set null,
  launched_at timestamptz not null default now()
);
create table if not exists public.project_contributors (
  project_id text not null references public.projects(id) on delete cascade,
  user_id    text not null references public.profiles(id) on delete cascade,
  role       text not null default '',
  primary key (project_id, user_id)
);
create table if not exists public.endorsements (
  id           text primary key default gen_random_uuid()::text,
  from_user_id text not null references public.profiles(id) on delete cascade,
  to_user_id   text not null references public.profiles(id) on delete cascade,
  squad_id     text references public.squads(id) on delete cascade,
  text         text not null,
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------- rep, safety, misc
create table if not exists public.rep_events (
  id         text primary key default gen_random_uuid()::text,
  user_id    text not null references public.profiles(id) on delete cascade,
  action     text not null,
  points     int not null,
  ref_id     text,
  created_at timestamptz not null default now()
);
create table if not exists public.reports (
  id          text primary key default gen_random_uuid()::text,
  reporter_id text not null references public.profiles(id) on delete cascade,
  target_type text not null,
  target_id   text not null,
  reason      text not null,
  status      text not null default 'open' check (status in ('open','actioned','dismissed')),
  created_at  timestamptz not null default now()
);
create table if not exists public.blocks (
  blocker_id text not null references public.profiles(id) on delete cascade,
  blocked_id text not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);
create table if not exists public.notifications (
  id         text primary key default gen_random_uuid()::text,
  user_id    text not null references public.profiles(id) on delete cascade,
  icon       text not null default '🔔',
  text       text not null,
  href       text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.waitlist (
  id            text primary key default gen_random_uuid()::text,
  user_id       text references public.profiles(id) on delete cascade,
  email         text,
  feature       text not null default 'launch',  -- 'launch' | 'live' | 'hubs'
  referral_code text,
  referred_by   text,
  created_at    timestamptz not null default now(),
  unique (user_id, feature)
);

-- ---------------------------------------------------------------- helpers
create or replace function public.me() returns text
language sql stable as $$ select auth.uid()::text $$;

create or replace function public.is_public_group(conv text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversations where id = conv and kind in ('open','batch','stack','college'))
$$;

create or replace function public.is_member(conv text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversation_members where conversation_id = conv and user_id = auth.uid()::text)
$$;

-- ---------------------------------------------------------------- RLS
alter table public.profiles             enable row level security;
alter table public.follows              enable row level security;
alter table public.conversations        enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages             enable row level security;
alter table public.prompts              enable row level security;
alter table public.posts                enable row level security;
alter table public.comments             enable row level security;
alter table public.wins                 enable row level security;
alter table public.squads               enable row level security;
alter table public.squad_members        enable row level security;
alter table public.squad_openings       enable row level security;
alter table public.squad_applications   enable row level security;
alter table public.tasks                enable row level security;
alter table public.projects             enable row level security;
alter table public.project_contributors enable row level security;
alter table public.endorsements         enable row level security;
alter table public.rep_events           enable row level security;
alter table public.reports              enable row level security;
alter table public.blocks               enable row level security;
alter table public.notifications        enable row level security;
alter table public.waitlist             enable row level security;

do $$
declare p record;
begin
  -- drop existing policies so the migration can be re-run
  for p in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- profiles: readable by signed-in users; you write only your own row (rep is changed by functions only)
create policy profiles_read   on public.profiles for select to authenticated using (true);
create policy profiles_insert on public.profiles for insert to authenticated with check (id = auth.uid()::text and rep = 0);
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()::text)
  with check (id = auth.uid()::text);
create policy profiles_delete on public.profiles for delete to authenticated using (id = auth.uid()::text);

create policy follows_read   on public.follows for select to authenticated using (true);
create policy follows_write  on public.follows for insert to authenticated with check (follower_id = auth.uid()::text);
create policy follows_delete on public.follows for delete to authenticated using (follower_id = auth.uid()::text);

-- conversations: public groups are browsable; private ones (dm, pod, squad) only by members
create policy conv_read on public.conversations for select to authenticated
  using (kind in ('open','batch','stack','college') or public.is_member(id));
create policy conv_insert on public.conversations for insert to authenticated
  with check (created_by = auth.uid()::text and kind in ('open','squad','dm'));
create policy conv_update on public.conversations for update to authenticated
  using (exists (select 1 from conversation_members m where m.conversation_id = id
                 and m.user_id = auth.uid()::text and m.role = 'captain'));

create policy members_read on public.conversation_members for select to authenticated
  using (public.is_public_group(conversation_id) or public.is_member(conversation_id));
create policy members_join on public.conversation_members for insert to authenticated
  with check (
    (user_id = auth.uid()::text and role = 'member' and public.is_public_group(conversation_id))
    or exists (select 1 from conversations c where c.id = conversation_id and c.created_by = auth.uid()::text)
  );
create policy members_update_self on public.conversation_members for update to authenticated
  using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);
create policy members_leave on public.conversation_members for delete to authenticated
  using (user_id = auth.uid()::text);

create policy messages_read on public.messages for select to authenticated
  using (public.is_member(conversation_id) or public.is_public_group(conversation_id));
create policy messages_send on public.messages for insert to authenticated
  with check (sender_id = auth.uid()::text and public.is_member(conversation_id) and type <> 'system' and type <> 'prompt');
create policy messages_delete_own on public.messages for delete to authenticated
  using (sender_id = auth.uid()::text);

create policy prompts_read on public.prompts for select to authenticated using (true);

create policy posts_read   on public.posts for select to authenticated using (true);
create policy posts_insert on public.posts for insert to authenticated with check (author_id = auth.uid()::text);
create policy posts_delete on public.posts for delete to authenticated using (author_id = auth.uid()::text);

create policy comments_read   on public.comments for select to authenticated using (true);
create policy comments_insert on public.comments for insert to authenticated with check (author_id = auth.uid()::text);
create policy comments_delete on public.comments for delete to authenticated using (author_id = auth.uid()::text);

create policy wins_read   on public.wins for select to authenticated using (true);
create policy wins_insert on public.wins for insert to authenticated
  with check (user_id = auth.uid()::text and cardinality(cheers) = 0 and verified = false);

-- build: readable by all signed-in users; owners manage their squads
create policy squads_read   on public.squads for select to authenticated using (true);
create policy squads_insert on public.squads for insert to authenticated with check (owner_id = auth.uid()::text);
create policy squads_update on public.squads for update to authenticated using (owner_id = auth.uid()::text);
create policy squad_members_read on public.squad_members for select to authenticated using (true);
create policy squad_members_owner on public.squad_members for all to authenticated
  using (exists (select 1 from squads s where s.id = squad_id and s.owner_id = auth.uid()::text))
  with check (exists (select 1 from squads s where s.id = squad_id and s.owner_id = auth.uid()::text));
create policy openings_read on public.squad_openings for select to authenticated using (true);
create policy openings_owner on public.squad_openings for all to authenticated
  using (exists (select 1 from squads s where s.id = squad_id and s.owner_id = auth.uid()::text))
  with check (exists (select 1 from squads s where s.id = squad_id and s.owner_id = auth.uid()::text));
create policy applications_read on public.squad_applications for select to authenticated using (true);
create policy applications_apply on public.squad_applications for insert to authenticated
  with check (user_id = auth.uid()::text and status = 'pending');
create policy tasks_read on public.tasks for select to authenticated using (true);
create policy tasks_members on public.tasks for all to authenticated
  using (exists (select 1 from squad_members m where m.squad_id = tasks.squad_id and m.user_id = auth.uid()::text))
  with check (exists (select 1 from squad_members m where m.squad_id = tasks.squad_id and m.user_id = auth.uid()::text));
create policy projects_read on public.projects for select to authenticated using (true);
create policy projects_insert on public.projects for insert to authenticated with check (created_by = auth.uid()::text);
create policy contributors_read on public.project_contributors for select to authenticated using (true);
create policy endorsements_read on public.endorsements for select to authenticated using (true);
create policy endorsements_insert on public.endorsements for insert to authenticated
  with check (from_user_id = auth.uid()::text and to_user_id <> from_user_id);

create policy rep_read on public.rep_events for select to authenticated using (user_id = auth.uid()::text);
create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid()::text);
create policy reports_read_own on public.reports for select to authenticated using (reporter_id = auth.uid()::text);
create policy blocks_own on public.blocks for all to authenticated
  using (blocker_id = auth.uid()::text) with check (blocker_id = auth.uid()::text);
create policy notifications_own on public.notifications for all to authenticated
  using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);
create policy waitlist_own on public.waitlist for all to authenticated
  using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);

-- ---------------------------------------------------------------- functions (RPC)

-- Group streak: the first message of the day keeps the streak going.
create or replace function public.bump_group_streak() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update conversations c set
    streak = case when c.last_active_date = current_date then c.streak
                  when c.last_active_date = current_date - 1 then c.streak + 1
                  else 1 end,
    best_streak = greatest(c.best_streak,
                  case when c.last_active_date = current_date then c.streak
                       when c.last_active_date = current_date - 1 then c.streak + 1 else 1 end),
    last_active_date = current_date
  where c.id = new.conversation_id and c.kind <> 'dm';
  return new;
end $$;
drop trigger if exists messages_streak on public.messages;
create trigger messages_streak after insert on public.messages
  for each row when (new.type not in ('system','prompt')) execute function public.bump_group_streak();

create or replace function public.add_rep(uid text, act text, pts int, ref text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  update profiles set rep = greatest(0, rep + pts) where id = uid;
  insert into rep_events(user_id, action, points, ref_id) values (uid, act, pts, ref);
end $$;
revoke execute on function public.add_rep(text, text, int, text) from public, anon, authenticated;

create or replace function public.toggle_message_reaction(msg text, emoji text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; conv text; cur jsonb;
begin
  select conversation_id, reactions into conv, cur from messages where id = msg for update;
  if conv is null or not (is_member(conv) or is_public_group(conv)) then raise exception 'not allowed'; end if;
  if coalesce(cur -> emoji, '[]'::jsonb) ? uid then
    cur := jsonb_set(cur, array[emoji], (select coalesce(jsonb_agg(v), '[]') from jsonb_array_elements_text(cur -> emoji) v where v <> uid));
  else
    cur := jsonb_set(cur, array[emoji], coalesce(cur -> emoji, '[]'::jsonb) || to_jsonb(uid));
  end if;
  update messages set reactions = cur where id = msg;
end $$;

create or replace function public.vote_poll(msg text, option_index int) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; conv text; p jsonb; opts jsonb := '[]'; o jsonb; i int := 0; votes jsonb; had boolean;
begin
  select conversation_id, poll into conv, p from messages where id = msg for update;
  if conv is null or p is null or not (is_member(conv) or is_public_group(conv)) then raise exception 'not allowed'; end if;
  for o in select * from jsonb_array_elements(p -> 'options') loop
    had := (o -> 'votes') ? uid;
    votes := (select coalesce(jsonb_agg(v), '[]') from jsonb_array_elements_text(o -> 'votes') v where v <> uid);
    if i = option_index and not had then votes := votes || to_jsonb(uid); end if;
    opts := opts || jsonb_build_object('text', o -> 'text', 'votes', votes);
    i := i + 1;
  end loop;
  update messages set poll = jsonb_set(p, '{options}', opts) where id = msg;
end $$;

-- Post reactions; +1 Rep per reaction for the author, capped at +20 a day, never for self-votes.
create or replace function public.toggle_post_reaction(post text, r text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; cur jsonb; author text; earned int;
begin
  if r not in ('fire','ship','mind','helpful') then raise exception 'bad reaction'; end if;
  select reactions, author_id into cur, author from posts where id = post for update;
  if author is null then raise exception 'not found'; end if;
  if (cur -> r) ? uid then
    cur := jsonb_set(cur, array[r], (select coalesce(jsonb_agg(v), '[]') from jsonb_array_elements_text(cur -> r) v where v <> uid));
  else
    cur := jsonb_set(cur, array[r], coalesce(cur -> r, '[]'::jsonb) || to_jsonb(uid));
    if author <> uid then
      select coalesce(sum(points), 0) into earned from rep_events
        where user_id = author and action = 'Post upvoted' and created_at >= date_trunc('day', now());
      if earned < 20 then perform add_rep(author, 'Post upvoted', 1, post); end if;
    end if;
  end if;
  update posts set reactions = cur where id = post;
end $$;

create or replace function public.toggle_win_cheer(win text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text;
begin
  update wins set cheers = case when uid = any(cheers) then array_remove(cheers, uid) else cheers || uid end where id = win;
end $$;

create or replace function public.mark_read(conv text) returns void
language sql security definer set search_path = public as $$
  update conversation_members set last_read_at = now() where conversation_id = conv and user_id = auth.uid()::text
$$;

create or replace function public.open_dm(other text) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; cid text;
begin
  if uid is null or other = uid then raise exception 'not allowed'; end if;
  if exists (select 1 from blocks where blocker_id = other and blocked_id = uid) then raise exception 'blocked'; end if;
  select c.id into cid from conversations c
    where c.kind = 'dm'
      and exists (select 1 from conversation_members where conversation_id = c.id and user_id = uid)
      and exists (select 1 from conversation_members where conversation_id = c.id and user_id = other)
    limit 1;
  if cid is not null then return cid; end if;
  insert into conversations(kind, title, emoji, created_by) values ('dm', 'DM', '', uid) returning id into cid;
  insert into conversation_members(conversation_id, user_id) values (cid, uid), (cid, other);
  return cid;
end $$;

create or replace function public.create_group(p_title text, p_emoji text, p_description text) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; cid text; my_rep int; who text;
begin
  select rep, name into my_rep, who from profiles where id = uid;
  if my_rep is null or my_rep < 250 then raise exception 'Reach Builder level (250 Rep) to create a group'; end if;
  insert into conversations(kind, title, emoji, description, created_by, last_active_date)
    values ('open', p_title, coalesce(nullif(p_emoji, ''), '💬'), p_description, uid, current_date) returning id into cid;
  insert into conversation_members(conversation_id, user_id, role, last_read_at) values (cid, uid, 'captain', now());
  insert into messages(conversation_id, sender_id, type, body)
    values (cid, 'system', 'system', who || ' created the group. You’re the Captain 🧭');
  return cid;
end $$;

create or replace function public.join_group(conv text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; who text;
begin
  if not is_public_group(conv) then raise exception 'not allowed'; end if;
  select name into who from profiles where id = uid;
  insert into conversation_members(conversation_id, user_id, last_read_at) values (conv, uid, now()) on conflict do nothing;
  if found then insert into messages(conversation_id, sender_id, type, body) values (conv, 'system', 'system', who || ' joined'); end if;
end $$;

-- Find or create an auto-placed group and add the member. Seeds new groups with matching community members.
create or replace function public._place_in(uid text, p_key text, p_kind text, p_title text, p_emoji text, p_desc text,
                                           seed_filter text[], p_level text default null, p_goal text default null)
returns text language plpgsql security definer set search_path = public as $$
declare cid text; who text; cap text;
begin
  select name into who from profiles where id = uid;
  if p_kind = 'pod' then
    select c.id into cid from conversations c
      where c.kind = 'pod' and c.level = p_level and c.goal = p_goal
        and (select count(*) from conversation_members m where m.conversation_id = c.id) < coalesce(c.max_size, 12)
      order by c.created_at limit 1;
  else
    select id into cid from conversations where group_key = p_key;
  end if;

  if cid is null then
    insert into conversations(kind, title, emoji, description, group_key, level, goal, max_size, streak, best_streak, last_active_date)
      values (p_kind, p_title, p_emoji, p_desc, case when p_kind = 'pod' then null else p_key end,
              p_level, p_goal, case when p_kind = 'pod' then 12 end, 1, 1, current_date)
      returning id into cid;
    -- Seed with community members whose stack/city overlaps, so the group is never empty.
    insert into conversation_members(conversation_id, user_id, role)
      select cid, p.id, case when p.is_captain then 'captain' else 'member' end
      from profiles p
      where p.is_seed and p.id <> uid
      order by (select count(*) from unnest(p.stack) s where s = any(seed_filter))
               + case when p.city = any(seed_filter) then 3 else 0 end
               + case when p.is_captain then 1 else 0 end desc, p.id
      limit case when p_kind = 'pod' then 7 else 6 end;
    insert into messages(conversation_id, sender_id, type, body, created_at)
      select cid, 'bot', 'prompt', text, now() - interval '3 hours' from prompts order by random() limit 1;
  end if;

  insert into conversation_members(conversation_id, user_id) values (cid, uid) on conflict do nothing;
  if found then
    insert into messages(conversation_id, sender_id, type, body) values (cid, 'system', 'system', who || ' joined');
    if p_kind = 'pod' then
      select user_id into cap from conversation_members where conversation_id = cid and role = 'captain' limit 1;
      if cap is null then select id into cap from profiles where is_captain and is_seed order by id limit 1; end if;
      -- Welcome guarantee: a Captain greets every new Pod member by name.
      insert into messages(conversation_id, sender_id, type, body, created_at)
        values (cid, coalesce(cap, 'bot'), 'text',
                'Hey ' || split_part(who, ' ', 1) || '! 👋 Welcome to the Pod. Introduce yourself: name, stack, and your biggest struggle right now. No pressure, everyone here is in the same boat.',
                now() + interval '1 second');
    end if;
  end if;
  return cid;
end $$;
revoke execute on function public._place_in(text, text, text, text, text, text, text[], text, text) from public, anon, authenticated;

-- Auto-placement on signup (PRD module 2): Pod + batch + stack + college groups. Idempotent.
create or replace function public.place_new_member() returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; p profiles; pod text; first_stack text; goal_label text;
begin
  select * into p from profiles where id = uid;
  if p.id is null then raise exception 'create your profile first'; end if;
  first_stack := coalesce(p.stack[1], 'React');
  goal_label := case p.goal when 'job' then 'Job hunters' when 'internship' then 'Internship hunters'
                            when 'freelance' then 'Freelancers' else 'Learners' end;

  pod := _place_in(uid, null, 'pod', 'Pod · ' || goal_label || ' (' || initcap(p.experience) || ')', '🫂',
                   'Your close circle: up to 12 devs at your level with the same goal.',
                   p.stack || p.city, p.experience, p.goal);
  perform _place_in(uid, 'batch:' || lower(p.city), 'batch', '2026 Grads – ' || p.city, '🎓',
                    'Everyone graduating around 2026 in ' || p.city || '.', array[p.city]);
  perform _place_in(uid, 'stack:' || lower(first_stack), 'stack', first_stack || ' Gang', public.stack_emoji(first_stack),
                    'All things ' || first_stack || '. Doubts, wins, memes.', array[first_stack]);
  if length(trim(p.college)) > 0 then
    perform _place_in(uid, 'college:' || lower(trim(p.college)), 'college', trim(p.college) || ' Devs', '🏫',
                      'Devs from ' || trim(p.college) || '.', array[p.city]);
  end if;
  insert into notifications(user_id, icon, text, href)
    values (uid, '🫂', 'You’ve been placed in your Pod and groups for your city, stack and college.', '/chat/' || pod);
  return pod;
end $$;

-- In-app account deletion (Apple requirement + DPDP). Deletes the profile (cascades) and the auth user.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
declare uid text := auth.uid()::text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  delete from public.messages where sender_id = uid;
  delete from public.profiles where id = uid;
  delete from auth.users where id = auth.uid();
end $$;

grant execute on function public.toggle_message_reaction(text, text), public.vote_poll(text, int),
  public.toggle_post_reaction(text, text), public.toggle_win_cheer(text), public.mark_read(text),
  public.open_dm(text), public.create_group(text, text, text), public.join_group(text),
  public.place_new_member(), public.delete_my_account() to authenticated;
revoke execute on function public.toggle_message_reaction(text, text), public.vote_poll(text, int),
  public.toggle_post_reaction(text, text), public.toggle_win_cheer(text), public.mark_read(text),
  public.open_dm(text), public.create_group(text, text, text), public.join_group(text),
  public.place_new_member(), public.delete_my_account() from anon;

-- ---------------------------------------------------------------- realtime
do $$
declare t text;
begin
  foreach t in array array['messages','conversations','conversation_members','posts','comments','wins','notifications','profiles'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
alter table public.messages replica identity full;
alter table public.posts replica identity full;
alter table public.wins replica identity full;
