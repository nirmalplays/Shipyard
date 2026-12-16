-- @all / @everyone (2026-12-16), WhatsApp-group style.
--  * Typing @all (or @everyone) in a group chat notifies every member (in-app + phone push), muted members included.
--  * Who may use it is a per-chat setting, conversations.all_mention:
--      'leaders'  (default) only the chat's leaders;
--      'everyone' any member.
--    Leaders = captains (Pods), mentors and submentors (learning groups), Pool moderators (The Pool) and app admins.
--    Only leaders can change the setting (set_all_mention).
--  * An @all message doesn't also send the normal message push, so nobody gets two banners for one message.
--  * nirmalplays becomes a Pool moderator (owner's request), so they can @all The Pool.

alter table public.conversations add column if not exists all_mention text not null default 'leaders';
do $$ begin
  alter table public.conversations add constraint conversations_all_mention_chk check (all_mention in ('leaders', 'everyone'));
exception when duplicate_object then null; end $$;

update public.profiles set is_pool_mod = true where username = 'nirmalplays';

create or replace function public._is_chat_leader(p_conv text, p_user text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
      select 1 from profiles p
      where p.id = p_user and not coalesce(p.banned, false)
        and (coalesce(p.is_admin, false)
             or (coalesce(p.is_pool_mod, false) and exists (select 1 from conversations c where c.id = p_conv and c.kind = 'pool'))))
    or exists (
      select 1 from conversation_members m
      where m.conversation_id = p_conv and m.user_id = p_user and m.role in ('captain', 'mentor', 'submentor', 'admin'));
$$;

create or replace function public._can_mention_all(p_conv text, p_user text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from conversations c where c.id = p_conv and c.kind <> 'dm')
    and (
      _is_chat_leader(p_conv, p_user)
      or (exists (select 1 from conversations c where c.id = p_conv and c.all_mention = 'everyone')
          and exists (select 1 from conversation_members m where m.conversation_id = p_conv and m.user_id = p_user))
    );
$$;

/** For the app: may I @all in this chat, and may I change who can? */
create or replace function public.chat_all_mention(p_conv text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'mode', (select all_mention from conversations where id = p_conv),
    'can_use', _can_mention_all(p_conv, auth.uid()::text),
    'can_edit', _is_chat_leader(p_conv, auth.uid()::text));
$$;

create or replace function public.set_all_mention(p_conv text, p_mode text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_mode not in ('leaders', 'everyone') then raise exception 'Unknown setting'; end if;
  if not _is_chat_leader(p_conv, auth.uid()::text) then
    raise exception 'Only captains, mentors and admins can change who can use @all.';
  end if;
  update conversations set all_mention = p_mode where id = p_conv and kind <> 'dm';
end $$;

create or replace function public._is_all_mention(p_body text) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(p_body, '') ~* '(^|[^A-Za-z0-9_.@])@(all|everyone)([^A-Za-z0-9_.]|$)';
$$;

-- Mentions trigger: @all first, then the usual @username mentions.
create or replace function public._mentions_message() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  where_txt text;
  author_name text;
  snippet text;
begin
  if new.body is null or position('@' in new.body) = 0 then return null; end if;
  select case when c.kind = 'pool' then 'in The Pool' when coalesce(c.title, '') <> '' then 'in ' || c.title else 'in a chat' end
    into where_txt from conversations c where c.id = new.conversation_id;
  where_txt := coalesce(where_txt, 'in a chat');

  if new.sender_id not in ('system', 'bot') and _is_all_mention(new.body) and _can_mention_all(new.conversation_id, new.sender_id) then
    select coalesce(nullif(trim(name), ''), username) into author_name from profiles where id = new.sender_id;
    snippet := left(regexp_replace(new.body, '\s+', ' ', 'g'), 80);
    insert into notifications (user_id, icon, text, href)
    select m.user_id, 'at-sign', author_name || ' mentioned everyone ' || where_txt || ': "' || snippet || '"', '/chat/' || new.conversation_id
    from conversation_members m join profiles p on p.id = m.user_id
    where m.conversation_id = new.conversation_id and m.user_id <> new.sender_id and not coalesce(p.banned, false)
      and not exists (select 1 from blocks b where (b.blocker_id = m.user_id and b.blocked_id = new.sender_id) or (b.blocker_id = new.sender_id and b.blocked_id = m.user_id));
  end if;

  perform _notify_mentions(new.sender_id, new.body, '/chat/' || new.conversation_id, where_txt, new.conversation_id);
  return null;
end $$;

-- Message push: an allowed @all already pushes everyone through its notification.
create or replace function public._push_message() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.sender_id in ('bot', 'system') or new.type in ('system', 'welcome') or new.deleted_at is not null then return null; end if;
  if _is_all_mention(new.body) and _can_mention_all(new.conversation_id, new.sender_id) then return null; end if;
  perform public._push(jsonb_build_object('kind', 'message', 'id', new.id));
  return null;
end $$;

revoke execute on function public._is_chat_leader(text, text) from public, anon, authenticated;
revoke execute on function public._can_mention_all(text, text) from public, anon, authenticated;
revoke execute on function public._is_all_mention(text) from public, anon, authenticated;
revoke execute on function public.chat_all_mention(text) from public, anon;
revoke execute on function public.set_all_mention(text, text) from public, anon;
grant execute on function public.chat_all_mention(text) to authenticated;
grant execute on function public.set_all_mention(text, text) to authenticated;
