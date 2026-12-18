-- Bots may DM a member first (2026-12-18): rarely, with a reason (a recent follow or a Pool chat), once per pair.
-- Settings: dm_openers (on/off), dm_openers_per_day (app-wide cap, default 4). Non-friends get it as a message request.
insert into public.bot_settings (key, value) values ('dm_openers', 'true'), ('dm_openers_per_day', '4') on conflict (key) do nothing;

create or replace function public._bots_open_dm(p_bot text, p_user text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare cid text;
begin
  if not exists (select 1 from bot_accounts where user_id = p_bot) then raise exception 'not a bot'; end if;
  select c.id into cid from conversations c where c.kind = 'dm'
    and exists (select 1 from conversation_members where conversation_id = c.id and user_id = p_bot)
    and exists (select 1 from conversation_members where conversation_id = c.id and user_id = p_user) limit 1;
  if cid is null then
    insert into conversations (kind, title, emoji, created_by) values ('dm', 'DM', '', p_bot) returning id into cid;
    insert into conversation_members (conversation_id, user_id, accepted) values (cid, p_bot, true), (cid, p_user, are_friends(p_bot, p_user));
  end if;
  return cid;
end $$;
revoke execute on function public._bots_open_dm(text, text) from public, anon, authenticated;
grant execute on function public._bots_open_dm(text, text) to service_role;

create or replace function public.admin_bots_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if p_key not in ('enabled', 'pool_chatter', 'reengage', 'dm_replies', 'pool_quiet_minutes', 'reengage_per_day', 'pool_join_in', 'posts_per_day_total', 'dm_openers', 'dm_openers_per_day') then
    raise exception 'Unknown setting.' using errcode = 'P0001';
  end if;
  insert into bot_settings (key, value) values (p_key, p_value) on conflict (key) do update set value = excluded.value;
  if p_key = 'enabled' and p_value = 'false'::jsonb then
    update bot_outbox set cancelled = true where sent_at is null;
  end if;
end $$;
