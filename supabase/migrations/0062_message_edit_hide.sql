-- 0062: Instagram-style message actions. Idempotent.
-- * Edit your own text message within 15 minutes (shown as "Edited").
-- * Unsend your own message any time (it disappears for everyone).
-- * Delete for me: hides a message only for the caller.

alter table public.messages add column if not exists edited_at timestamptz;

create or replace function public.edit_message(p_id text, p_body text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare uid text := auth.uid()::text; m messages; b text := btrim(coalesce(p_body, ''));
begin
  select * into m from messages where id = p_id;
  if m.id is null then raise exception 'Message not found.'; end if;
  if m.sender_id <> uid then raise exception 'You can only edit your own messages.' using errcode = 'P0001'; end if;
  if m.deleted_at is not null then raise exception 'That message was unsent.' using errcode = 'P0001'; end if;
  if m.type <> 'text' or m.media is not null then raise exception 'Only text messages can be edited.' using errcode = 'P0001'; end if;
  if m.created_at < now() - interval '15 minutes' then raise exception 'Messages can be edited for 15 minutes after sending.' using errcode = 'P0001'; end if;
  if b = '' then raise exception 'A message can''t be empty.' using errcode = 'P0001'; end if;
  if length(b) > 4000 then raise exception 'That message is too long.' using errcode = 'P0001'; end if;
  perform check_content(b);
  update messages set body = b, edited_at = now() where id = p_id;
end $$;
grant execute on function public.edit_message(text, text) to authenticated;

-- Unsend: no time limit (Instagram), still sender-only.
create or replace function public.unsend_message(p_id text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare uid text := auth.uid()::text; m messages;
begin
  select * into m from messages where id = p_id;
  if m.id is null then raise exception 'Message not found.'; end if;
  if m.sender_id <> uid then raise exception 'You can only unsend your own messages.' using errcode = 'P0001'; end if;
  if m.deleted_at is not null then return; end if;
  update messages set type = 'text', body = '', code = null, lang = null, poll = null,
    media = null, media_url = null, reactions = '{}', deleted_at = now() where id = p_id;
end $$;

create table if not exists public.message_hidden (
  user_id text not null,
  message_id text not null references public.messages(id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (user_id, message_id)
);
alter table public.message_hidden enable row level security;
drop policy if exists message_hidden_own on public.message_hidden;
create policy message_hidden_own on public.message_hidden for select to authenticated using (user_id = auth.uid()::text);

create or replace function public.hide_message(p_id text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare uid text := auth.uid()::text; conv text;
begin
  select conversation_id into conv from messages where id = p_id;
  if conv is null or not (is_member(conv) or is_public_group(conv)) then raise exception 'Not allowed.'; end if;
  insert into message_hidden (user_id, message_id) values (uid, p_id) on conflict do nothing;
end $$;
grant execute on function public.hide_message(text) to authenticated;
