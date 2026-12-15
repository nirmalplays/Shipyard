-- @mentions (2026-12-16). Typing @username in a chat message, post or comment notifies that member (in-app + phone
-- push through the notifications trigger). Rules:
--  * Up to 10 distinct people per message/post/comment; never yourself; nobody who blocked you or whom you blocked.
--  * Chats: only members of that chat can be notified, so a mention never reveals a private chat. DMs are skipped
--    (the other person already gets the message push), and so are members of small chats (<= 60 members, the push
--    function's group limit) who haven't muted it, for the same reason. Big chats like The Pool, and muted chats,
--    do get a mention notification: that's when it matters.
--  * Posts and comments: any member, since posts are public.
-- Handles are matched case-insensitively against profiles.username (letters, digits, "_" and ".").

create or replace function public._mention_handles(p_text text) returns text[]
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct lower(m[1])), '{}')
  from (select regexp_matches(coalesce(p_text, ''), '(?:^|[^A-Za-z0-9_.@])@([A-Za-z0-9_.]{2,30}[A-Za-z0-9_])', 'g') m limit 40) x;
$$;

create or replace function public._notify_mentions(p_author text, p_text text, p_href text, p_where text, p_conv text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  handles text[] := _mention_handles(p_text);
  who text;
  conv conversations;
  n_members int;
  author_name text;
  snippet text;
begin
  if array_length(handles, 1) is null or p_author in ('system', 'bot') then return; end if;
  if p_conv is not null then
    select * into conv from conversations where id = p_conv;
    if conv.kind = 'dm' then return; end if;
    select count(*) into n_members from conversation_members where conversation_id = p_conv;
  end if;
  select coalesce(nullif(trim(name), ''), username) into author_name from profiles where id = p_author;
  snippet := left(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'), 80);
  for who in
    select p.id from profiles p
    where lower(p.username) = any(handles) and p.id <> p_author and not coalesce(p.banned, false)
      and not exists (select 1 from blocks b where (b.blocker_id = p.id and b.blocked_id = p_author) or (b.blocker_id = p_author and b.blocked_id = p.id))
    limit 10
  loop
    if p_conv is not null then
      -- Members only; small unmuted chats already push every message.
      if not exists (
        select 1 from conversation_members m where m.conversation_id = p_conv and m.user_id = who
          and (n_members > 60 or (m.muted_until is not null and m.muted_until > now()))) then
        continue;
      end if;
    end if;
    insert into notifications (user_id, icon, text, href)
    values (who, 'at-sign', author_name || ' mentioned you ' || p_where || ': "' || snippet || '"', p_href);
  end loop;
end $$;

create or replace function public._mentions_message() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare where_txt text;
begin
  if new.body is null or position('@' in new.body) = 0 then return null; end if;
  select case when c.kind = 'pool' then 'in The Pool' when coalesce(c.title, '') <> '' then 'in ' || c.title else 'in a chat' end
    into where_txt from conversations c where c.id = new.conversation_id;
  perform _notify_mentions(new.sender_id, new.body, '/chat/' || new.conversation_id, coalesce(where_txt, 'in a chat'), new.conversation_id);
  return null;
end $$;

create or replace function public._mentions_post() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if position('@' in coalesce(new.title, '') || ' ' || coalesce(new.body, '')) = 0 then return null; end if;
  perform _notify_mentions(new.author_id, coalesce(new.title || ' ', '') || coalesce(new.body, ''), '/post/' || new.id, 'in a post', null);
  return null;
end $$;

create or replace function public._mentions_comment() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.body is null or position('@' in new.body) = 0 then return null; end if;
  perform _notify_mentions(new.author_id, new.body, '/post/' || new.post_id, 'in a comment', null);
  return null;
end $$;

drop trigger if exists messages_mentions on public.messages;
create trigger messages_mentions after insert on public.messages for each row execute function public._mentions_message();
drop trigger if exists posts_mentions on public.posts;
create trigger posts_mentions after insert on public.posts for each row execute function public._mentions_post();
drop trigger if exists comments_mentions on public.comments;
create trigger comments_mentions after insert on public.comments for each row execute function public._mentions_comment();

-- Internal helpers: not callable over the API (see 0088/0089).
revoke execute on function public._mention_handles(text) from public, anon, authenticated;
revoke execute on function public._notify_mentions(text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public._mentions_message() from public, anon, authenticated;
revoke execute on function public._mentions_post() from public, anon, authenticated;
revoke execute on function public._mentions_comment() from public, anon, authenticated;
