-- Quieter Pods, louder mentions (2026-12-16).
--  1. "X joined" system lines and bot welcome messages stay in the chat but never push to phones.
--  2. No more "X just joined your Pod" / "X joined <private Pod>" notifications: joins are visible in the chat itself.
--  3. @mentions in any group chat (Pods included) always notify the person, like WhatsApp. Before, chats with
--     60 or fewer members skipped it because members already got the message push; but a mention should stand out.

-- 1. Message pushes: skip system / welcome / bot lines.
create or replace function public._push_message() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.sender_id in ('bot', 'system') or new.type in ('system', 'welcome') or new.deleted_at is not null then return null; end if;
  perform public._push(jsonb_build_object('kind', 'message', 'id', new.id));
  return null;
end $$;

-- 2. Drop join notices before they're stored (covers every version of the Pod join functions).
create or replace function public._drop_join_notices() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.icon = 'users' and (
       new.text like '% just joined your Pod.%'
    or (new.href like '/learning/%' and new.text ~ ' joined .*\.$' and new.text not ilike '%study%')
  ) then
    return null;
  end if;
  return new;
end $$;
drop trigger if exists a_drop_join_notices on public.notifications;
create trigger a_drop_join_notices before insert on public.notifications for each row execute function public._drop_join_notices();

-- 3. Mentions: every member of a group chat who is mentioned gets notified (DMs still skipped).
create or replace function public._notify_mentions(p_author text, p_text text, p_href text, p_where text, p_conv text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  handles text[] := _mention_handles(p_text);
  who text;
  conv conversations;
  author_name text;
  snippet text;
begin
  if array_length(handles, 1) is null or p_author in ('system', 'bot') then return; end if;
  if p_conv is not null then
    select * into conv from conversations where id = p_conv;
    if conv.kind = 'dm' then return; end if;
  end if;
  select coalesce(nullif(trim(name), ''), username) into author_name from profiles where id = p_author;
  snippet := left(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'), 80);
  for who in
    select p.id from profiles p
    where lower(p.username) = any(handles) and p.id <> p_author and not coalesce(p.banned, false)
      and not exists (select 1 from blocks b where (b.blocker_id = p.id and b.blocked_id = p_author) or (b.blocker_id = p_author and b.blocked_id = p.id))
    limit 10
  loop
    -- Chats: members only, so a mention never reveals a private chat. The Pool counts everyone as a member.
    if p_conv is not null and conv.kind <> 'pool'
       and not exists (select 1 from conversation_members m where m.conversation_id = p_conv and m.user_id = who) then
      continue;
    end if;
    insert into notifications (user_id, icon, text, href)
    values (who, 'at-sign', author_name || ' mentioned you ' || p_where || ': "' || snippet || '"', p_href);
  end loop;
end $$;

revoke execute on function public._notify_mentions(text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public._drop_join_notices() from public, anon, authenticated;
revoke execute on function public._push_message() from public, anon, authenticated;
