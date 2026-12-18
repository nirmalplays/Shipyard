-- Bots answer in the Pool within ~2 minutes (2026-12-18). A member's Pool message (or a tag / reply in a group)
-- wakes the bots function right away ("pool" watcher: polls ~95 s, replies 10-70 s after a tag). Calls are
-- debounced through bot_settings.watch_until so a busy Pool starts at most one watcher at a time.
-- _bots_mark now returns what it newly marked, so concurrent runs never answer the same message twice.

drop function if exists public._bots_mark(jsonb);
create function public._bots_mark(p_items jsonb) returns setof text
language sql security definer set search_path = public, pg_temp as $$
  insert into bot_handled (kind, ref, bot_id)
  select i ->> 'kind', i ->> 'ref', i ->> 'bot' from jsonb_array_elements(p_items) i
  on conflict do nothing
  returning kind || '|' || ref
$$;
revoke all on function public._bots_mark(jsonb) from public, anon, authenticated;

insert into public.bot_settings (key, value) values ('watch_until', to_jsonb(now())) on conflict (key) do nothing;

create or replace function public._bots_ping() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare k text;
begin
  if new.sender_id in ('system', 'bot') or new.type in ('system', 'welcome') or new.deleted_at is not null then return null; end if;
  if exists (select 1 from bot_accounts where user_id = new.sender_id) then return null; end if;
  if (select value from bot_settings where key = 'enabled') = 'false'::jsonb then return null; end if;
  select kind into k from conversations where id = new.conversation_id;
  if k = 'dm' then return null; end if;   -- DMs keep their human cooldowns (cron)
  if k <> 'pool' and coalesce(new.body, '') not like '%@%' and new.reply_to_id is null and new.parent_id is null then return null; end if;
  update bot_settings set value = to_jsonb(now() + interval '90 seconds')
    where key = 'watch_until' and (value #>> '{}')::timestamptz < now();
  if found then perform public._bots_call('pool'); end if;
  return null;
exception when others then return null;
end $$;

drop trigger if exists zz_bots_ping on public.messages;
create trigger zz_bots_ping after insert on public.messages for each row execute function public._bots_ping();
