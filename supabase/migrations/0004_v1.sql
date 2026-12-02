-- v1 launch scope from docs/prd.md + docs/ui-motion-spec.md:
-- The Pool (Mega Pod), usernames, friends + message requests + privacy, Threads (communities) with votes,
-- daily games with server-checked answers, login streak, strikes/audit/appeals, media storage, Pod health job.

-- ================================================================ profiles: handles, privacy, streaks, sanctions
alter table public.profiles
  add column if not exists handle_changed_at timestamptz,
  add column if not exists title text not null default '',
  add column if not exists login_streak int not null default 0,
  add column if not exists best_login_streak int not null default 0,
  add column if not exists last_active_date date,
  add column if not exists streak_freezes int not null default 1,
  add column if not exists game_points int not null default 0,
  add column if not exists game_streak int not null default 0,
  add column if not exists last_game_date date,
  add column if not exists last_seen_at timestamptz,
  add column if not exists who_can_dm text not null default 'everyone' check (who_can_dm in ('everyone', 'friends_pod', 'friends')),
  add column if not exists who_can_friend text not null default 'everyone' check (who_can_friend in ('everyone', 'nobody')),
  add column if not exists show_online boolean not null default true,
  add column if not exists searchable boolean not null default true,
  add column if not exists show_college boolean not null default true,
  add column if not exists is_pool_mod boolean not null default false,
  add column if not exists muted_until timestamptz,
  add column if not exists suspended_until timestamptz,
  add column if not exists banned boolean not null default false;

-- Handles: 3-20 chars, lowercase letters, numbers, underscore, dot; reserved names; change once per 30 days.
create table if not exists public.reserved_handles (handle text primary key);
insert into public.reserved_handles values ('admin'), ('shipyard'), ('mentor'), ('support'), ('help'), ('mod'), ('moderator'),
  ('root'), ('system'), ('bot'), ('official'), ('team'), ('security'), ('everyone'), ('here') on conflict do nothing;
alter table public.reserved_handles enable row level security;

create or replace function public.guard_handle() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.username is not distinct from old.username then return new; end if;
  if new.username !~ '^[a-z0-9_.]{3,20}$' then
    raise exception 'Usernames are 3-20 characters: lowercase letters, numbers, underscore and dot.' using errcode = 'P0001';
  end if;
  if exists (select 1 from reserved_handles where handle = new.username) and coalesce(current_user, '') = 'authenticated' then
    raise exception 'That username is reserved.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and current_user = 'authenticated' then
    if old.handle_changed_at is not null and old.handle_changed_at > now() - interval '30 days' then
      raise exception 'You can change your username once every 30 days.' using errcode = 'P0001';
    end if;
    new.handle_changed_at := now();
  end if;
  return new;
end $$;
drop trigger if exists profiles_handle on public.profiles;
create trigger profiles_handle before insert or update of username on public.profiles for each row execute function public.guard_handle();

-- Members can't edit their own Rep, points, streaks, roles or sanctions directly.
create or replace function public.protect_profile_fields() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' then
    new.rep := old.rep; new.is_admin := old.is_admin; new.is_pool_mod := old.is_pool_mod; new.is_captain := old.is_captain;
    new.game_points := old.game_points; new.game_streak := old.game_streak; new.last_game_date := old.last_game_date;
    new.login_streak := old.login_streak; new.best_login_streak := old.best_login_streak; new.last_active_date := old.last_active_date;
    new.streak_freezes := old.streak_freezes; new.muted_until := old.muted_until; new.suspended_until := old.suspended_until;
    new.banned := old.banned; new.badges := old.badges; new.streak := old.streak; new.is_seed := old.is_seed;
  end if;
  return new;
end $$;
drop trigger if exists profiles_protect_fields on public.profiles;
create trigger profiles_protect_fields before update on public.profiles for each row execute function public.protect_profile_fields();

-- ================================================================ presence + login streak
/** Called by the app every minute while open and on launch: online status + daily login streak. */
create or replace function public.heartbeat() returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; p profiles; today date := (now() at time zone 'Asia/Kolkata')::date; milestone text;
begin
  select * into p from profiles where id = uid;
  if p.id is null then return null; end if;
  update profiles set last_seen_at = now() where id = uid;
  if p.last_active_date is distinct from today then
    if p.last_active_date = today - 1 then
      update profiles set login_streak = login_streak + 1, last_active_date = today where id = uid returning * into p;
    elsif p.last_active_date = today - 2 and p.streak_freezes > 0 then
      -- one free freeze a week covers a single missed day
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

create or replace function public.online_count(p_conv text default null) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from profiles p
  where p.last_seen_at > now() - interval '3 minutes' and p.show_online
    and (p_conv is null or exists (select 1 from conversation_members m where m.conversation_id = p_conv and m.user_id = p.id))
$$;

-- ================================================================ The Pool (Mega Pod)
alter table public.conversations drop constraint if exists conversations_kind_check;
alter table public.conversations add constraint conversations_kind_check
  check (kind in ('dm', 'pod', 'batch', 'stack', 'college', 'open', 'squad', 'pool'));
alter table public.conversations add column if not exists slow_mode_until timestamptz;
alter table public.conversations add column if not exists health_score int;
alter table public.conversations add column if not exists quiet_since date;

alter table public.messages add column if not exists tag text check (tag in ('help', 'win', 'meme', 'job', 'collab'));
alter table public.messages add column if not exists parent_id text references public.messages(id) on delete cascade;
alter table public.messages add column if not exists reply_count int not null default 0;
alter table public.messages add column if not exists media jsonb;
create index if not exists messages_parent_idx on public.messages(parent_id);
create index if not exists messages_conv_desc_idx on public.messages(conversation_id, created_at desc);
alter table public.messages drop constraint if exists messages_type_check;
alter table public.messages add constraint messages_type_check
  check (type in ('text', 'code', 'poll', 'win', 'prompt', 'system', 'voice', 'image', 'video', 'file', 'welcome'));

insert into public.conversations (id, kind, title, emoji, description, streak, best_streak, last_active_date)
values ('pool', 'pool', 'The Pool', '', 'Everyone, one chat. Help, wins, memes, jobs and collabs.', 1, 1, current_date)
on conflict (id) do nothing;

-- The Pool is public to every signed-in member.
create or replace function public.is_public_group(conv text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversations where id = conv and kind in ('open', 'batch', 'stack', 'college', 'pool'))
$$;
drop policy if exists conv_read on public.conversations;
create policy conv_read on public.conversations for select to authenticated
  using (kind in ('open', 'batch', 'stack', 'college', 'pool') or public.is_member(id));

-- Every member joins The Pool; new members get a welcome line.
create or replace function public.join_pool_on_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into conversation_members (conversation_id, user_id, last_read_at) values ('pool', new.id, now()) on conflict do nothing;
  if not new.is_seed then
    insert into messages (conversation_id, sender_id, type, body)
      values ('pool', 'system', 'welcome', 'Say hi to ' || new.name || ', who just joined' || case when new.city <> '' then ' from ' || new.city else '' end || '.');
  end if;
  return new;
end $$;
drop trigger if exists profiles_join_pool on public.profiles;
create trigger profiles_join_pool after insert on public.profiles for each row execute function public.join_pool_on_profile();
insert into conversation_members (conversation_id, user_id, last_read_at) select 'pool', id, now() from profiles on conflict do nothing;

-- Thread replies counter.
create or replace function public.count_reply() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.parent_id is not null then update messages set reply_count = reply_count + 1 where id = new.parent_id; end if;
  return new;
end $$;
drop trigger if exists messages_reply_count on public.messages;
create trigger messages_reply_count after insert on public.messages for each row execute function public.count_reply();

-- Sanctions, slow mode and new-account link rule in every chat (extends the guard from 0003).
create or replace function public.guard_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare recent int; dup int; p profiles; c conversations; pool_rate int; last_mine timestamptz;
begin
  if new.sender_id in ('system', 'bot') then return new; end if;
  select * into p from profiles where id = new.sender_id;
  if p.banned then raise exception 'This account is banned.' using errcode = 'P0001'; end if;
  if p.suspended_until > now() then
    raise exception 'Your account is suspended until %.', to_char(p.suspended_until at time zone 'Asia/Kolkata', 'DD Mon HH24:MI') using errcode = 'P0001';
  end if;
  if p.muted_until > now() then
    raise exception 'You''re muted until %.', to_char(p.muted_until at time zone 'Asia/Kolkata', 'DD Mon HH24:MI') using errcode = 'P0001';
  end if;
  if exists (select 1 from conversation_members m where m.conversation_id = new.conversation_id and m.user_id = new.sender_id and m.timeout_until > now()) then
    raise exception 'You''re timed out in this chat for a few minutes.' using errcode = 'P0001';
  end if;
  perform check_content(new.body);
  perform check_content(new.code);
  if p.created_at > now() - interval '24 hours' and (coalesce(new.body, '') ~* '(https?://|www\.)') then
    raise exception 'New accounts can share links after their first 24 hours.' using errcode = 'P0001';
  end if;
  select count(*) into recent from messages where sender_id = new.sender_id and created_at > now() - interval '1 minute';
  if recent >= 20 then
    raise exception 'You''re sending messages too fast. Take a breath and try again in a minute.' using errcode = 'P0001';
  end if;
  select count(*) into dup from messages
    where sender_id = new.sender_id and body = new.body and length(new.body) > 0 and created_at > now() - interval '2 minutes';
  if dup >= 3 then
    raise exception 'Looks like you''re repeating the same message. Please don''t spam.' using errcode = 'P0001';
  end if;
  select * into c from conversations where id = new.conversation_id;
  if c.kind = 'pool' then
    -- Slow mode: when the Pool passes 60 messages a minute, one message per person every 10 s.
    select count(*) into pool_rate from messages where conversation_id = 'pool' and created_at > now() - interval '1 minute';
    if pool_rate > 60 then
      update conversations set slow_mode_until = now() + interval '2 minutes' where id = 'pool';
    end if;
    if pool_rate > 60 or c.slow_mode_until > now() then
      select max(created_at) into last_mine from messages where conversation_id = 'pool' and sender_id = new.sender_id;
      if last_mine > now() - interval '10 seconds' then
        raise exception 'Slow mode is on in The Pool: one message every 10 seconds.' using errcode = 'P0001';
      end if;
    end if;
  end if;
  -- DMs: the receiver must have accepted (message requests) unless they're friends.
  return new;
end $$;

-- ================================================================ friends, message requests, privacy
create table if not exists public.friendships (
  requester_id text not null references public.profiles(id) on delete cascade,
  addressee_id text not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  declines int not null default 0,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  primary key (requester_id, addressee_id)
);
alter table public.friendships enable row level security;
drop policy if exists friendships_read on public.friendships;
create policy friendships_read on public.friendships for select to authenticated
  using (requester_id = auth.uid()::text or addressee_id = auth.uid()::text or status = 'accepted');

create or replace function public.are_friends(a text, b text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from friendships where status = 'accepted'
    and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a)))
$$;

create or replace function public.share_pod(a text, b text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversation_members m1 join conversation_members m2 on m1.conversation_id = m2.conversation_id
    join conversations c on c.id = m1.conversation_id
    where c.kind = 'pod' and m1.user_id = a and m2.user_id = b)
$$;

create or replace function public.send_friend_request(p_to text) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; target profiles; existing friendships; today_count int; who text;
begin
  if p_to = uid then raise exception 'That''s you.'; end if;
  select * into target from profiles where id = p_to;
  if target.id is null then raise exception 'Member not found.'; end if;
  if exists (select 1 from blocks where (blocker_id = p_to and blocked_id = uid) or (blocker_id = uid and blocked_id = p_to)) then
    raise exception 'You can''t send a request to this member.' using errcode = 'P0001';
  end if;
  if target.who_can_friend = 'nobody' then raise exception '% isn''t accepting friend requests.', target.name using errcode = 'P0001'; end if;
  select count(*) into today_count from friendships where requester_id = uid and created_at > now() - interval '1 day';
  if today_count >= 50 then raise exception 'You''ve sent 50 friend requests today. Try again tomorrow.' using errcode = 'P0001'; end if;
  -- If they already asked me, this accepts it.
  select * into existing from friendships where requester_id = p_to and addressee_id = uid;
  if existing.requester_id is not null and existing.status = 'pending' then
    update friendships set status = 'accepted', responded_at = now() where requester_id = p_to and addressee_id = uid;
    select name into who from profiles where id = uid;
    insert into notifications(user_id, icon, text, href) values (p_to, 'user-check', who || ' accepted your friend request.', '/profile/' || uid);
    return 'accepted';
  end if;
  select * into existing from friendships where requester_id = uid and addressee_id = p_to;
  if existing.requester_id is not null then
    if existing.status = 'accepted' then return 'accepted'; end if;
    if existing.status = 'pending' then return 'pending'; end if;
    if existing.declines >= 2 then raise exception 'They declined twice, so you can''t send another request.' using errcode = 'P0001'; end if;
    update friendships set status = 'pending', created_at = now() where requester_id = uid and addressee_id = p_to;
  else
    insert into friendships (requester_id, addressee_id) values (uid, p_to);
  end if;
  select name into who from profiles where id = uid;
  insert into notifications(user_id, icon, text, href) values (p_to, 'user-plus', who || ' sent you a friend request.', '/friends');
  return 'pending';
end $$;

create or replace function public.respond_friend_request(p_from text, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; who text;
begin
  update friendships set status = case when p_accept then 'accepted' else 'declined' end,
    declines = declines + case when p_accept then 0 else 1 end, responded_at = now()
    where requester_id = p_from and addressee_id = uid and status = 'pending';
  if not found then raise exception 'No pending request.'; end if;
  if p_accept then
    select name into who from profiles where id = uid;
    insert into notifications(user_id, icon, text, href) values (p_from, 'user-check', who || ' accepted your friend request.', '/profile/' || uid);
  end if;
end $$;

create or replace function public.remove_friend(p_other text) returns void
language sql security definer set search_path = public as $$
  delete from friendships where (requester_id = auth.uid()::text and addressee_id = p_other)
                             or (requester_id = p_other and addressee_id = auth.uid()::text)
$$;

-- Message requests: DMs from non-friends start unaccepted for the receiver.
alter table public.conversation_members add column if not exists accepted boolean not null default true;
alter table public.conversation_members add column if not exists muted_until timestamptz;
alter table public.conversation_members add column if not exists timeout_until timestamptz;

create or replace function public.open_dm(other text) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; cid text; target profiles; friends boolean;
begin
  if uid is null or other = uid then raise exception 'not allowed'; end if;
  if exists (select 1 from blocks where blocker_id = other and blocked_id = uid) then raise exception 'You can''t message this member.' using errcode = 'P0001'; end if;
  select c.id into cid from conversations c
    where c.kind = 'dm'
      and exists (select 1 from conversation_members where conversation_id = c.id and user_id = uid)
      and exists (select 1 from conversation_members where conversation_id = c.id and user_id = other)
    limit 1;
  if cid is not null then return cid; end if;
  select * into target from profiles where id = other;
  friends := are_friends(uid, other);
  if target.who_can_dm = 'friends' and not friends then
    raise exception '% only accepts messages from friends. Send a friend request first.', target.name using errcode = 'P0001';
  end if;
  if target.who_can_dm = 'friends_pod' and not friends and not share_pod(uid, other) then
    raise exception '% only accepts messages from friends and Pod members.', target.name using errcode = 'P0001';
  end if;
  insert into conversations(kind, title, emoji, created_by) values ('dm', 'DM', '', uid) returning id into cid;
  insert into conversation_members(conversation_id, user_id, accepted) values (cid, uid, true), (cid, other, friends or share_pod(uid, other));
  return cid;
end $$;

create or replace function public.respond_message_request(p_conv text, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_accept then
    update conversation_members set accepted = true where conversation_id = p_conv and user_id = auth.uid()::text;
  else
    delete from conversation_members where conversation_id = p_conv and user_id = auth.uid()::text;
  end if;
end $$;

-- ================================================================ Threads (open topic communities)
create table if not exists public.threads (
  id text primary key default gen_random_uuid()::text,
  slug text unique not null check (slug ~ '^[A-Za-z0-9_]{2,24}$'),
  name text not null,
  description text not null default '',
  rules text not null default '',
  created_by text references public.profiles(id) on delete set null,
  member_count int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.thread_members (
  thread_id text not null references public.threads(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'mod', 'owner')),
  banned boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);
alter table public.threads enable row level security;
alter table public.thread_members enable row level security;
drop policy if exists threads_read on public.threads;
create policy threads_read on public.threads for select to authenticated using (true);
drop policy if exists thread_members_read on public.thread_members;
create policy thread_members_read on public.thread_members for select to authenticated using (true);
drop policy if exists thread_members_join on public.thread_members;
create policy thread_members_join on public.thread_members for insert to authenticated
  with check (user_id = auth.uid()::text and role = 'member' and banned = false);
drop policy if exists thread_members_leave on public.thread_members;
create policy thread_members_leave on public.thread_members for delete to authenticated using (user_id = auth.uid()::text);

create or replace function public.thread_member_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update threads set member_count = (select count(*) from thread_members where thread_id = coalesce(new.thread_id, old.thread_id) and not banned)
    where id = coalesce(new.thread_id, old.thread_id);
  return null;
end $$;
drop trigger if exists thread_members_count on public.thread_members;
create trigger thread_members_count after insert or delete on public.thread_members for each row execute function public.thread_member_count();

create or replace function public.create_thread(p_slug text, p_name text, p_description text, p_rules text) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; p profiles; tid text; n int;
begin
  select * into p from profiles where id = uid;
  if p.created_at > now() - interval '24 hours' then raise exception 'Accounts can create Threads after their first 24 hours.' using errcode = 'P0001'; end if;
  select count(*) into n from threads where created_by = uid and created_at > now() - interval '1 day';
  if n >= 3 then raise exception 'You can create 3 Threads a day.' using errcode = 'P0001'; end if;
  perform check_content(p_name); perform check_content(p_description); perform check_content(p_rules);
  insert into threads (slug, name, description, rules, created_by) values (p_slug, p_name, p_description, p_rules, uid) returning id into tid;
  insert into thread_members (thread_id, user_id, role) values (tid, uid, 'owner');
  return tid;
exception when unique_violation then
  raise exception 't/% already exists.', p_slug using errcode = 'P0001';
end $$;

alter table public.posts add column if not exists thread_id text references public.threads(id) on delete cascade;
alter table public.posts add column if not exists title text;
alter table public.posts add column if not exists score int not null default 0;
alter table public.posts add column if not exists flair text;
alter table public.posts add column if not exists pinned boolean not null default false;
alter table public.posts add column if not exists saves int not null default 0;
alter table public.posts add column if not exists media jsonb;
alter table public.posts drop constraint if exists posts_type_check;
alter table public.posts add constraint posts_type_check check (type in ('text', 'code', 'link', 'shiplog', 'poll', 'question', 'win', 'image'));
create index if not exists posts_thread_idx on public.posts(thread_id, created_at desc);

create table if not exists public.post_votes (
  post_id text not null references public.posts(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  value int not null check (value in (-1, 1)),
  primary key (post_id, user_id)
);
alter table public.post_votes enable row level security;
drop policy if exists post_votes_own on public.post_votes;
create policy post_votes_own on public.post_votes for select to authenticated using (user_id = auth.uid()::text);

create table if not exists public.post_saves (
  post_id text not null references public.posts(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_saves enable row level security;
drop policy if exists post_saves_own on public.post_saves;
create policy post_saves_own on public.post_saves for all to authenticated using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);

/** Up/down vote (value 1, -1, or 0 to clear). +1 Rep per upvote to the author, capped 20/day, never for self. */
create or replace function public.vote_post(p_post text, p_value int) returns int
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; author text; prev int; earned int; s int;
begin
  select author_id into author from posts where id = p_post;
  if author is null then raise exception 'not found'; end if;
  select value into prev from post_votes where post_id = p_post and user_id = uid;
  if p_value = 0 then
    delete from post_votes where post_id = p_post and user_id = uid;
  else
    insert into post_votes (post_id, user_id, value) values (p_post, uid, p_value)
      on conflict (post_id, user_id) do update set value = excluded.value;
  end if;
  update posts set score = (select coalesce(sum(value), 0) from post_votes where post_id = p_post) where id = p_post returning score into s;
  if p_value = 1 and coalesce(prev, 0) <> 1 and author <> uid then
    select coalesce(sum(points), 0) into earned from rep_events where user_id = author and action = 'Post upvoted' and created_at >= date_trunc('day', now());
    if earned < 20 then perform add_rep(author, 'Post upvoted', 1, p_post); end if;
  end if;
  return s;
end $$;

create or replace function public.save_post(p_post text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_on then insert into post_saves (post_id, user_id) values (p_post, auth.uid()::text) on conflict do nothing;
  else delete from post_saves where post_id = p_post and user_id = auth.uid()::text; end if;
  update posts set saves = (select count(*) from post_saves where post_id = p_post) where id = p_post;
end $$;

-- Posting into a Thread you're banned from is refused.
create or replace function public.guard_post_thread() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.thread_id is not null and exists (select 1 from thread_members where thread_id = new.thread_id and user_id = new.author_id and banned) then
    raise exception 'You''re banned from this Thread.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists posts_guard_thread on public.posts;
create trigger posts_guard_thread before insert on public.posts for each row execute function public.guard_post_thread();

-- Thread creator and mods can remove posts in their Thread and ban members from it.
create or replace function public.thread_mod_action(p_thread text, p_action text, p_target text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; myrole text;
begin
  select role into myrole from thread_members where thread_id = p_thread and user_id = uid;
  if myrole not in ('mod', 'owner') and not is_admin() then raise exception 'Thread mods only.'; end if;
  if p_action = 'remove_post' then
    delete from posts where id = p_target and thread_id = p_thread;
  elsif p_action = 'pin_post' then
    update posts set pinned = not pinned where id = p_target and thread_id = p_thread;
  elsif p_action = 'ban' then
    insert into thread_members (thread_id, user_id, banned) values (p_thread, p_target, true)
      on conflict (thread_id, user_id) do update set banned = true;
  elsif p_action = 'make_mod' and myrole = 'owner' then
    update thread_members set role = 'mod' where thread_id = p_thread and user_id = p_target;
  else
    raise exception 'unknown action';
  end if;
  insert into moderation_actions (actor_id, target_type, target_id, action, reason, scope)
    values (uid, case when p_action = 'ban' or p_action = 'make_mod' then 'user' else 'post' end, p_target, p_action, '', 'thread:' || p_thread);
end $$;

-- ================================================================ moderation: audit log, strikes, appeals, role powers
create table if not exists public.moderation_actions (
  id text primary key default gen_random_uuid()::text,
  actor_id text,
  target_type text not null,
  target_id text not null,
  target_user text,
  action text not null,
  reason text not null default '',
  scope text not null default 'platform',
  created_at timestamptz not null default now()
);
create table if not exists public.strikes (
  id text primary key default gen_random_uuid()::text,
  user_id text not null references public.profiles(id) on delete cascade,
  level int not null,
  action_id text references public.moderation_actions(id) on delete set null,
  reason text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.appeals (
  id text primary key default gen_random_uuid()::text,
  action_id text not null references public.moderation_actions(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  text text not null,
  status text not null default 'open' check (status in ('open', 'upheld', 'overturned')),
  created_at timestamptz not null default now(),
  unique (action_id, user_id)
);
alter table public.moderation_actions enable row level security;
alter table public.strikes enable row level security;
alter table public.appeals enable row level security;
drop policy if exists modactions_read on public.moderation_actions;
create policy modactions_read on public.moderation_actions for select to authenticated using (public.is_admin() or target_user = auth.uid()::text);
drop policy if exists strikes_read on public.strikes;
create policy strikes_read on public.strikes for select to authenticated using (user_id = auth.uid()::text or public.is_admin());
drop policy if exists appeals_read on public.appeals;
create policy appeals_read on public.appeals for select to authenticated using (user_id = auth.uid()::text or public.is_admin());

/** Strike ladder: warning → 24 h mute → 7-day suspension → ban. Severe harm skips straight to ban. */
create or replace function public.apply_strike(p_user text, p_reason text, p_action text, p_severe boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select count(*) + 1 into n from strikes where user_id = p_user and created_at > now() - interval '180 days';
  if p_severe then n := 4; end if;
  insert into strikes (user_id, level, action_id, reason) values (p_user, n, p_action, p_reason);
  if n = 2 then update profiles set muted_until = now() + interval '24 hours' where id = p_user;
  elsif n = 3 then update profiles set suspended_until = now() + interval '7 days' where id = p_user;
  elsif n >= 4 then update profiles set banned = true where id = p_user;
  end if;
  insert into notifications(user_id, icon, text, href) values (p_user, 'shield',
    case n when 1 then 'Warning: ' when 2 then 'Muted for 24 hours: ' when 3 then 'Suspended for 7 days: ' else 'Account banned: ' end
    || p_reason || '. You can appeal once from Settings.', '/settings');
  return n;
end $$;
revoke execute on function public.apply_strike(text, text, text, boolean) from public, anon, authenticated;

/** Admin: remove reported content (+ strike + -50 Rep) or dismiss. Every action is written to the audit log. */
create or replace function public.moderate(p_report text, p_action text) returns void
language plpgsql security definer set search_path = public as $$
declare r reports; author text; aid text; severe boolean;
begin
  if not is_admin() then raise exception 'admins only'; end if;
  select * into r from reports where id = p_report;
  if r.id is null then raise exception 'report not found'; end if;
  if p_action = 'remove' then
    if r.target_type = 'message' then delete from messages where id = r.target_id returning sender_id into author;
    elsif r.target_type = 'post' then delete from posts where id = r.target_id returning author_id into author;
    elsif r.target_type = 'comment' then delete from comments where id = r.target_id returning author_id into author;
    elsif r.target_type = 'user' then update profiles set bio = '' where id = r.target_id returning id into author;
    end if;
    insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason)
      values (auth.uid()::text, r.target_type, r.target_id, author, 'remove', r.reason) returning id into aid;
    if author is not null and author not in ('system', 'bot') then
      perform add_rep(author, 'Content removed for spam or abuse', -50, r.target_id);
      severe := r.reason ~* '(harassment|hate|scam|threat|sexual|private)';
      perform apply_strike(author, r.reason, aid, severe and r.reason ~* '(threat|sexual|private|scam)');
    end if;
    update reports set status = 'actioned', resolved_by = auth.uid()::text, resolved_at = now() where target_id = r.target_id and status = 'open';
  elsif p_action = 'dismiss' then
    insert into moderation_actions (actor_id, target_type, target_id, action, reason)
      values (auth.uid()::text, r.target_type, r.target_id, 'dismiss', r.reason);
    update reports set status = 'dismissed', resolved_by = auth.uid()::text, resolved_at = now() where id = p_report;
  else
    raise exception 'unknown action';
  end if;
end $$;

/** Role powers in chats: Captains (own Pod), Pool mods (The Pool), admins (everywhere). */
create or replace function public.chat_mod_action(p_conv text, p_action text, p_target text, p_minutes int default 10) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; c conversations; allowed boolean := false; max_minutes int := 0; target_user text;
begin
  select * into c from conversations where id = p_conv;
  if is_admin() then allowed := true; max_minutes := 60 * 24 * 7;
  elsif c.kind = 'pool' and (select is_pool_mod from profiles where id = uid) then allowed := true; max_minutes := 60 * 24;
  elsif exists (select 1 from conversation_members where conversation_id = p_conv and user_id = uid and role = 'captain') then
    allowed := true; max_minutes := 10;
  end if;
  if not allowed then raise exception 'You don''t have mod powers here.'; end if;
  if p_action = 'delete' then
    delete from messages where id = p_target and conversation_id = p_conv returning sender_id into target_user;
  elsif p_action = 'timeout' then
    target_user := p_target;
    update conversation_members set timeout_until = now() + make_interval(mins => least(p_minutes, max_minutes))
      where conversation_id = p_conv and user_id = p_target;
  elsif p_action = 'slow_mode' then
    update conversations set slow_mode_until = now() + make_interval(mins => least(p_minutes, 120)) where id = p_conv;
  else
    raise exception 'unknown action';
  end if;
  insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason, scope)
    values (uid, case when p_action = 'delete' then 'message' else 'user' end, p_target, target_user, p_action, '', 'chat:' || p_conv);
end $$;

create or replace function public.appeal(p_action text, p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from moderation_actions where id = p_action and target_user = auth.uid()::text) then
    raise exception 'You can only appeal actions taken on your own account.';
  end if;
  insert into appeals (action_id, user_id, text) values (p_action, auth.uid()::text, p_text);
exception when unique_violation then
  raise exception 'You''ve already appealed this action (one appeal per action).' using errcode = 'P0001';
end $$;

-- ================================================================ daily games (answers never leave the server)
create table if not exists public.games (
  id text primary key,
  type text not null check (type in ('output', 'bug', 'stackle')),
  play_date date not null,
  puzzle jsonb not null,
  unique (type, play_date)
);
create table if not exists public.game_answers (
  game_id text primary key references public.games(id) on delete cascade,
  answer text not null
);
create table if not exists public.game_plays (
  game_id text not null references public.games(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  guesses jsonb not null default '[]',
  solved boolean not null default false,
  finished boolean not null default false,
  seconds int,
  points int not null default 0,
  flagged boolean not null default false,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  primary key (game_id, user_id)
);
alter table public.games enable row level security;
alter table public.game_answers enable row level security; -- no policies: unreadable by clients
alter table public.game_plays enable row level security;
drop policy if exists games_read on public.games;
create policy games_read on public.games for select to authenticated using (play_date <= (now() at time zone 'Asia/Kolkata')::date);
drop policy if exists game_plays_read on public.game_plays;
create policy game_plays_read on public.game_plays for select to authenticated using (true);

create or replace function public.today_ist() returns date language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

/** Starts (or resumes) today's play; returns the puzzle without the answer. */
create or replace function public.start_game(p_type text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; g games; gp game_plays;
begin
  select * into g from games where type = p_type and play_date = today_ist();
  if g.id is null then
    -- Rotate deterministically through the puzzle bank so every member gets the same puzzle today.
    select * into g from games where type = p_type
      order by id offset (today_ist() - date '2026-01-01') % greatest(1, (select count(*) from games where type = p_type)) limit 1;
  end if;
  if g.id is null then raise exception 'No puzzle today.'; end if;
  insert into game_plays (game_id, user_id) values (g.id, uid) on conflict do nothing;
  select * into gp from game_plays where game_id = g.id and user_id = uid;
  return jsonb_build_object('game_id', g.id, 'type', g.type, 'puzzle', g.puzzle, 'guesses', gp.guesses,
    'solved', gp.solved, 'finished', gp.finished, 'points', gp.points, 'seconds', gp.seconds);
end $$;

create or replace function public.finish_game(p_game text, p_solved boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; gp game_plays; secs int; pts int := 0; beat numeric; total int; faster int; v_flag boolean := false; p profiles; ans text;
begin
  select * into gp from game_plays where game_id = p_game and user_id = uid for update;
  secs := greatest(1, extract(epoch from now() - gp.started_at)::int);
  if p_solved then
    pts := 10 + greatest(0, 10 - secs / 15);
    if secs < 3 then v_flag := true; pts := 0; end if; -- impossible solve times are flagged
  end if;
  update game_plays set solved = p_solved, finished = true, seconds = secs, points = pts, flagged = v_flag, finished_at = now()
    where game_id = p_game and user_id = uid;
  if pts > 0 then
    select * into p from profiles where id = uid;
    update profiles set game_points = game_points + pts,
      game_streak = case when last_game_date = today_ist() then game_streak when last_game_date = today_ist() - 1 then game_streak + 1 else 1 end,
      last_game_date = today_ist() where id = uid;
  end if;
  select count(*), count(*) filter (where seconds > secs) into total, faster from game_plays where game_id = p_game and solved and not flagged;
  beat := case when total > 1 and p_solved then round(100.0 * faster / (total - 1)) else null end;
  select answer into ans from game_answers where game_id = p_game;
  return jsonb_build_object('solved', p_solved, 'seconds', secs, 'points', pts, 'beat_pct', beat, 'players', total, 'answer', ans);
end $$;

/** Output / Spot the Bug: one attempt, checked on the server. */
create or replace function public.answer_game(p_game text, p_answer text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; gp game_plays; correct boolean;
begin
  select * into gp from game_plays where game_id = p_game and user_id = uid;
  if gp.game_id is null then raise exception 'Start the game first.'; end if;
  if gp.finished then raise exception 'One attempt per game per day. Come back tomorrow.' using errcode = 'P0001'; end if;
  correct := (select answer from game_answers where game_id = p_game) = p_answer;
  update game_plays set guesses = guesses || to_jsonb(p_answer) where game_id = p_game and user_id = uid;
  return finish_game(p_game, correct) || jsonb_build_object('correct', correct);
end $$;

/** Stackle: score one 5-letter guess (g = correct spot, y = in word, x = not in word). Answer stays on the server. */
create or replace function public.stackle_guess(p_game text, p_guess text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; gp game_plays; ans text; guess text := upper(p_guess); res text[] := array['x','x','x','x','x'];
  pool text; i int; done boolean; n int;
begin
  select * into gp from game_plays where game_id = p_game and user_id = uid;
  if gp.game_id is null then raise exception 'Start the game first.'; end if;
  if gp.finished then raise exception 'You''ve finished today''s Stackle.' using errcode = 'P0001'; end if;
  if guess !~ '^[A-Z]{5}$' then raise exception 'Guesses are 5 letters.' using errcode = 'P0001'; end if;
  ans := upper((select answer from game_answers where game_id = p_game));
  pool := '';
  for i in 1..5 loop
    if substr(guess, i, 1) = substr(ans, i, 1) then res[i] := 'g'; else pool := pool || substr(ans, i, 1); end if;
  end loop;
  for i in 1..5 loop
    if res[i] <> 'g' and position(substr(guess, i, 1) in pool) > 0 then
      res[i] := 'y';
      pool := overlay(pool placing '_' from position(substr(guess, i, 1) in pool) for 1);
    end if;
  end loop;
  update game_plays set guesses = guesses || jsonb_build_array(jsonb_build_object('word', guess, 'marks', array_to_string(res, '')))
    where game_id = p_game and user_id = uid returning jsonb_array_length(guesses) into n;
  done := guess = ans or n >= 6;
  if done then
    return jsonb_build_object('marks', array_to_string(res, ''), 'done', true) || finish_game(p_game, guess = ans);
  end if;
  return jsonb_build_object('marks', array_to_string(res, ''), 'done', false);
end $$;

/** Leaderboards: period today|week|season, scope everyone|pod|college|friends. */
create or replace function public.game_leaderboard(p_period text, p_scope text) returns table (user_id text, name text, college text, points bigint, rank bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare uid text := auth.uid()::text; since date; my_college text;
begin
  since := case p_period when 'today' then today_ist() when 'week' then today_ist() - 6 else date_trunc('quarter', today_ist())::date end;
  select p.college into my_college from profiles p where p.id = uid;
  return query
  with scores as (
    select gp.user_id, sum(gp.points)::bigint pts from game_plays gp join games g on g.id = gp.game_id
    where not gp.flagged and gp.points > 0 and gp.finished_at >= since
    group by gp.user_id
  )
  select s.user_id, pr.name, pr.college, s.pts, rank() over (order by s.pts desc)
  from scores s join profiles pr on pr.id = s.user_id
  where case p_scope
    when 'pod' then share_pod(uid, s.user_id) or s.user_id = uid
    when 'college' then pr.college = my_college and my_college <> ''
    when 'friends' then are_friends(uid, s.user_id) or s.user_id = uid
    else true end
  order by s.pts desc limit 50;
end $$;

-- ================================================================ media in chat (Supabase Storage, private bucket)
insert into storage.buckets (id, name, public, file_size_limit)
values ('chat-media', 'chat-media', false, 104857600)
on conflict (id) do update set file_size_limit = excluded.file_size_limit;

drop policy if exists chat_media_read on storage.objects;
create policy chat_media_read on storage.objects for select to authenticated
  using (bucket_id = 'chat-media' and (public.is_member(split_part(name, '/', 1)) or public.is_public_group(split_part(name, '/', 1))));
drop policy if exists chat_media_write on storage.objects;
create policy chat_media_write on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-media' and public.is_member(split_part(name, '/', 1)) and split_part(name, '/', 2) = auth.uid()::text);

-- ================================================================ Pod health + merge, daily prompts (nightly jobs)
/** Scores every Pod; quiet Pods get 7 days of nudges, then merge with a similar quiet/small Pod (cap 12). */
create or replace function public.pod_health_job() returns jsonb
language plpgsql security definer set search_path = public as $$
declare p record; active int; days int; score int; partner text; merged int := 0; quiet int := 0; moved int;
begin
  for p in select * from conversations where kind = 'pod' loop
    select count(distinct sender_id) into active from messages where conversation_id = p.id and created_at > now() - interval '7 days' and sender_id not in ('system', 'bot');
    select count(distinct date_trunc('day', created_at)) into days from messages where conversation_id = p.id and created_at > now() - interval '7 days' and sender_id not in ('system', 'bot');
    -- 0 to 100: half from how many people talked (6+ = full), half from how many days had activity (7 = full).
    score := least(100, round(50 * least(active, 6) / 6.0 + 50 * least(days, 7) / 7.0));
    if score >= 40 then
      update conversations set health_score = score, quiet_since = null where id = p.id;
    else
      quiet := quiet + 1;
      update conversations set health_score = score, quiet_since = coalesce(quiet_since, current_date) where id = p.id;
      if coalesce(p.quiet_since, current_date) = current_date then
        insert into messages (conversation_id, sender_id, type, body) values (p.id, 'bot', 'prompt', 'Your Pod has been quiet this week. What''s one thing you''re stuck on right now?');
      elsif p.quiet_since <= current_date - 7 then
        select c2.id into partner from conversations c2
          where c2.kind = 'pod' and c2.id <> p.id and c2.level = p.level and c2.goal = p.goal
            and (c2.quiet_since is not null or (select count(*) from conversation_members where conversation_id = c2.id) < 8)
            and (select count(*) from conversation_members where conversation_id = c2.id)
              + (select count(*) from conversation_members where conversation_id = p.id) <= 12
          order by c2.health_score desc nulls last, c2.created_at limit 1;
        if partner is not null then
          insert into conversation_members (conversation_id, user_id, role, last_read_at)
            select partner, user_id, 'member', to_timestamp(0) from conversation_members where conversation_id = p.id on conflict do nothing;
          get diagnostics moved = row_count;
          insert into messages (conversation_id, sender_id, type, body)
            values (partner, 'system', 'system', moved || ' members from ' || p.title || ' joined. Welcome to your new Pod.');
          insert into notifications (user_id, icon, text, href)
            select user_id, 'users', 'Your Pod merged with ' || (select title from conversations where id = partner) || ' so it stays active.', '/chat/' || partner
            from conversation_members where conversation_id = p.id;
          update conversations set quiet_since = null where id = partner;
          delete from conversation_members where conversation_id = p.id; -- history stays readable to admins; members move on
          merged := merged + 1;
        end if;
      end if;
    end if;
  end loop;
  return jsonb_build_object('quiet', quiet, 'merged', merged);
end $$;
revoke execute on function public.pod_health_job() from public, anon, authenticated;

create or replace function public.daily_prompts_job() returns int
language plpgsql security definer set search_path = public as $$
declare t text; n int;
begin
  select text into t from prompts order by md5(text || current_date::text) limit 1;
  insert into messages (conversation_id, sender_id, type, body)
    select id, 'bot', 'prompt', t from conversations where kind in ('pod', 'batch', 'stack', 'college', 'pool');
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.daily_prompts_job() from public, anon, authenticated;

do $$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron not available: %', sqlerrm;
  end;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('shipyard-pod-health', 'shipyard-daily-prompts');
    -- 03:30 IST = 22:00 UTC; prompts at 08:00 IST = 02:30 UTC
    perform cron.schedule('shipyard-pod-health', '0 22 * * *', 'select public.pod_health_job()');
    perform cron.schedule('shipyard-daily-prompts', '30 2 * * *', 'select public.daily_prompts_job()');
  end if;
end $$;

-- ================================================================ grants + realtime
grant execute on function public.heartbeat(), public.online_count(text), public.send_friend_request(text), public.respond_friend_request(text, boolean),
  public.remove_friend(text), public.respond_message_request(text, boolean), public.create_thread(text, text, text, text),
  public.vote_post(text, int), public.save_post(text, boolean), public.thread_mod_action(text, text, text),
  public.chat_mod_action(text, text, text, int), public.appeal(text, text), public.start_game(text), public.answer_game(text, text),
  public.stackle_guess(text, text), public.game_leaderboard(text, text), public.are_friends(text, text) to authenticated;
revoke execute on function public.finish_game(text, boolean) from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['friendships', 'threads', 'thread_members'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
