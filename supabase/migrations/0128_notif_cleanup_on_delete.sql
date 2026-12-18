-- When a chat message is deleted (unsend or admin), remove the in-app "X replied to you" / "X mentioned you" notifications
-- it created, so people aren't left with alerts that point at nothing. Notifications don't store the message id, so we
-- match on chat link + the few seconds after the message was sent + the message's text snippet.

create or replace function public._notif_cleanup_on_delete() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  snip text;
begin
  if old.deleted_at is not null or new.deleted_at is null then return null; end if;
  snip := left(regexp_replace(coalesce(nullif(old.body, ''), 'a message'), '\s+', ' ', 'g'), 40);
  delete from notifications n
   where n.href = '/chat/' || old.conversation_id
     and n.icon in ('reply', 'at-sign')
     and n.created_at between old.created_at - interval '2 seconds' and old.created_at + interval '30 seconds'
     and position(snip in n.text) > 0;
  return null;
end $$;

drop trigger if exists messages_notif_cleanup on public.messages;
create trigger messages_notif_cleanup after update of deleted_at on public.messages
  for each row execute function public._notif_cleanup_on_delete();
revoke execute on function public._notif_cleanup_on_delete() from public, anon, authenticated;

-- One-off: the Pool was wiped on 2026-12-18 (17:11–18:26 IST); drop the reply/mention alerts from those messages.
delete from notifications
 where href = '/chat/pool' and icon in ('reply', 'at-sign')
   and created_at >= '2026-12-18 11:41:05+00' and created_at < '2026-12-18 12:56:00+00';
