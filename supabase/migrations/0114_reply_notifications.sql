-- Reply notifications (2026-12-16), WhatsApp / Instagram style: when someone swipe-replies to your message in a group
-- chat (The Pool, Pods, groups), you get "X replied to you in Y: ..." in-app and on your phone, even if the chat is
-- muted or too big for per-message pushes. DMs are skipped (every DM message already pushes), and so is a reply that
-- also @mentions you or uses an allowed @all (that notification already covers it).

create or replace function public._reply_notify() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  target text;
  conv conversations;
  author_name text;
  where_txt text;
begin
  if new.reply_to_id is null or new.sender_id in ('system', 'bot') or new.deleted_at is not null then return null; end if;
  select sender_id into target from messages where id = new.reply_to_id;
  if target is null or target = new.sender_id or target in ('system', 'bot') then return null; end if;
  select * into conv from conversations where id = new.conversation_id;
  if conv.id is null or conv.kind = 'dm' then return null; end if;
  if exists (select 1 from profiles where id = target and lower(username) = any(_mention_handles(new.body))) then return null; end if;
  if _is_all_mention(new.body) and _can_mention_all(new.conversation_id, new.sender_id) then return null; end if;
  if not exists (select 1 from conversation_members m where m.conversation_id = new.conversation_id and m.user_id = target) then return null; end if;
  if exists (select 1 from profiles p where p.id = target and coalesce(p.banned, false)) then return null; end if;
  if exists (select 1 from blocks b where (b.blocker_id = target and b.blocked_id = new.sender_id) or (b.blocker_id = new.sender_id and b.blocked_id = target)) then return null; end if;

  select coalesce(nullif(trim(name), ''), username) into author_name from profiles where id = new.sender_id;
  where_txt := case when conv.kind = 'pool' then 'in The Pool' when coalesce(conv.title, '') <> '' then 'in ' || conv.title else 'in a chat' end;
  insert into notifications (user_id, icon, text, href)
  values (target, 'reply', author_name || ' replied to you ' || where_txt || ': "' ||
          left(regexp_replace(coalesce(nullif(new.body, ''), 'a message'), '\s+', ' ', 'g'), 80) || '"',
          '/chat/' || new.conversation_id);
  return null;
end $$;

drop trigger if exists messages_reply_notify on public.messages;
create trigger messages_reply_notify after insert on public.messages for each row execute function public._reply_notify();
revoke execute on function public._reply_notify() from public, anon, authenticated;
