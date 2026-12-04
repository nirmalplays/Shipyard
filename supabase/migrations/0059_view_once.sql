-- 0059: View-once photos and videos in chats. Idempotent.
-- A view-once file lives at <conversation>/<sender>/once/<file>. Nobody can read it through storage except during a
-- 60-second window right after a recipient opens it once (open_view_once). The sender can't re-open it either.

create table if not exists public.view_once_opens (
  message_id text not null references public.messages(id) on delete cascade,
  user_id text not null,
  opened_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.view_once_opens enable row level security;
-- No client policies: only the security-definer functions below touch this table.

create or replace function public._view_once_window(obj text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from view_once_opens o join messages m on m.id = o.message_id
     where o.user_id = auth.uid()::text and m.media->>'path' = obj and o.opened_at > now() - interval '60 seconds')
$$;

drop policy if exists chat_media_read on storage.objects;
create policy chat_media_read on storage.objects for select to authenticated using (
  bucket_id = 'chat-media'
  and (is_member(split_part(name, '/', 1)) or is_public_group(split_part(name, '/', 1)))
  and (split_part(name, '/', 3) <> 'once' or (is_member(split_part(name, '/', 1)) and public._view_once_window(name)))
);

-- Opens a view-once message for the caller, once. Records the open on the message (media.openedBy) so the sender sees
-- "Opened". Raises if it was already opened or the caller sent it.
create or replace function public.open_view_once(p_msg text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare uid text := auth.uid()::text; m messages;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  select * into m from messages where id = p_msg;
  if m.id is null or coalesce((m.media->>'once')::boolean, false) = false then raise exception 'Not a view-once message.'; end if;
  if not is_member(m.conversation_id) then raise exception 'Not in this chat.'; end if;
  if m.sender_id = uid then raise exception 'You sent this one. View-once can''t be reopened.' using errcode = 'P0001'; end if;
  if exists (select 1 from view_once_opens where message_id = p_msg and user_id = uid) then
    raise exception 'Already opened.' using errcode = 'P0001';
  end if;
  insert into view_once_opens (message_id, user_id) values (p_msg, uid);
  update messages set media = jsonb_set(media, '{openedBy}', coalesce(media->'openedBy', '[]'::jsonb) || to_jsonb(uid)) where id = p_msg;
end $$;
grant execute on function public.open_view_once(text) to authenticated;
