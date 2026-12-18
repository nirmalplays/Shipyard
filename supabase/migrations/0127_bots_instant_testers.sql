-- Testers get instant bot replies (2026-12-18): messages from these accounts (nirmal, Shipyard Support) are answered
-- within ~5-15 s in DMs, groups and the Pool, any time of day. Setting bot_settings.instant_users (array of user ids).
insert into public.bot_settings (key, value) values
  ('instant_users', '["6a848324-1862-48b5-a097-895e39fb1883", "bda79b17-962a-4449-b3e7-79a1e9c1a677"]')
on conflict (key) do update set value = excluded.value;

create or replace function public._bots_ping() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare k text; instant boolean;
begin
  if new.sender_id in ('system', 'bot') or new.type in ('system', 'welcome') or new.deleted_at is not null then return null; end if;
  if exists (select 1 from bot_accounts where user_id = new.sender_id) then return null; end if;
  if (select value from bot_settings where key = 'enabled') = 'false'::jsonb then return null; end if;
  instant := coalesce((select value ? new.sender_id from bot_settings where key = 'instant_users'), false);
  select kind into k from conversations where id = new.conversation_id;
  if k = 'dm' then
    -- DMs keep human cooldowns (cron), except for testers talking to a bot.
    if not instant or not exists (select 1 from conversation_members m join bot_accounts b on b.user_id = m.user_id where m.conversation_id = new.conversation_id) then
      return null;
    end if;
  elsif k <> 'pool' and coalesce(new.body, '') not like '%@%' and new.reply_to_id is null and new.parent_id is null then
    return null;
  end if;
  if instant then
    perform public._bots_call('pool');   -- testers: always start a watcher right away
    return null;
  end if;
  update bot_settings set value = to_jsonb(now() + interval '90 seconds')
    where key = 'watch_until' and (value #>> '{}')::timestamptz < now();
  if found then perform public._bots_call('pool'); end if;
  return null;
exception when others then return null;
end $$;
