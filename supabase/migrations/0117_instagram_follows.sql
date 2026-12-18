-- Follows replace friend requests: Follow is instant, following back is optional (no private accounts, no requests).
-- "Friends" everywhere (DM permission, leaderboard scope) now means mutual follows.
-- Existing friendships become mutual follows; pending friend requests become follows.

-- Undo the private-account draft of this migration if it ran.
drop trigger if exists profiles_private_off on profiles;
drop function if exists _private_off();
drop function if exists respond_follow_request(text, boolean);
drop function if exists remove_follower(text);
drop table if exists follow_requests;
drop policy if exists posts_read on posts;
create policy posts_read on posts for select using (true);
drop function if exists can_see_author(text, text);
drop policy if exists follows_write on follows;
create policy follows_write on follows for insert with check (follower_id = (select auth.uid())::text);
alter table profiles drop column if exists is_private;


-- ---- carry friendships over (no notification spam) ----
alter table follows disable trigger follows_explore_notify;
insert into follows (follower_id, following_id)
  select requester_id, addressee_id from friendships where status in ('accepted', 'pending')
  on conflict do nothing;
insert into follows (follower_id, following_id)
  select addressee_id, requester_id from friendships where status = 'accepted'
  on conflict do nothing;
alter table follows enable trigger follows_explore_notify;

-- "Friends" = follow each other.
create or replace function are_friends(a text, b text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from follows where follower_id = a and following_id = b)
     and exists (select 1 from follows where follower_id = b and following_id = a)
$$;

create or replace function follow_user(p_to text) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if p_to = uid then raise exception 'That''s you.'; end if;
  if not exists (select 1 from profiles where id = p_to) then raise exception 'Member not found.'; end if;
  if exists (select 1 from blocks where (blocker_id = p_to and blocked_id = uid) or (blocker_id = uid and blocked_id = p_to)) then
    raise exception 'You can''t follow this member.' using errcode = 'P0001';
  end if;
  insert into follows (follower_id, following_id) values (uid, p_to) on conflict do nothing;
  return 'following';
end $$;

create or replace function unfollow_user(p_to text) returns void
language sql security definer set search_path = public as $$
  delete from follows where follower_id = auth.uid()::text and following_id = p_to;
$$;

-- Old app builds still call these; route them to follows.
create or replace function send_friend_request(p_to text) returns text
language plpgsql security definer set search_path = public as $$
begin return follow_user(p_to); end $$;
create or replace function remove_friend(p_other text) returns void
language sql security definer set search_path = public as $$
  delete from follows where follower_id = auth.uid()::text and following_id = p_other;
$$;

-- DM rule texts talk about following.
CREATE OR REPLACE FUNCTION public.open_dm(other text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    raise exception '% only accepts messages from mutual follows. Follow them and ask them to follow back.', target.name using errcode = 'P0001';
  end if;
  if target.who_can_dm = 'friends_pod' and not friends and not share_pod(uid, other) then
    raise exception '% only accepts messages from mutual follows and Pod members.', target.name using errcode = 'P0001';
  end if;
  insert into conversations(kind, title, emoji, created_by) values ('dm', 'DM', '', uid) returning id into cid;
  insert into conversation_members(conversation_id, user_id, accepted) values (cid, uid, true), (cid, other, friends or share_pod(uid, other));
  return cid;
end $function$;
