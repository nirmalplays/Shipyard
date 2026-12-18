-- Community persona accounts ("bots", 2026-12-18). 14 persona members who post, chat in The Pool, answer when tagged,
-- reply to DMs, follow back and comment, driven by the "bots" Edge Function (Groq with NVIDIA fallback).
--  * bot_accounts: who is a bot and their persona. Service / admin only: clients never see which accounts are bots.
--  * bot_outbox: everything a bot will do or did (post, Pool/chat message, DM, comment, follow). Rows are queued with a
--    send_at so replies arrive with human delays; the function sends due rows. Sent rows are the admin activity log.
--  * bot_handled: which human messages / mentions / follows the bots already answered.
--  * bot_ideas: material the collector found (HN, dev.to, GitHub, Reddit RSS...) for posts.
--  * bot_style: anonymised chat-rhythm snippets used as style examples (never posted).
--  * bot_settings: global switches (on/off, Pool chatter, re-engagement tags, quiet-pool minutes).
-- Admin RPCs (admin_bots*) power the admin console's Bots page. pg_cron calls the function every 2 min (tick) and
-- every 30 min (collect).

create table if not exists public.bot_accounts (
  user_id      text primary key references public.profiles(id) on delete cascade,
  persona      jsonb not null,
  enabled      boolean not null default true,
  posts_per_day int not null default 2 check (posts_per_day between 0 and 8),
  last_post_at timestamptz,
  last_chat_at timestamptz,
  created_at   timestamptz not null default now()
);
alter table public.bot_accounts enable row level security;

create table if not exists public.bot_outbox (
  id              bigint generated always as identity primary key,
  bot_id          text not null references public.profiles(id) on delete cascade,
  kind            text not null check (kind in ('post', 'pool', 'chat', 'dm', 'comment', 'follow')),
  conversation_id text,
  post_id         text,
  target_user     text,
  body            text not null default '',
  meta            jsonb not null default '{}',
  reply_to_id     text,
  send_at         timestamptz not null default now(),
  sent_at         timestamptz,
  ref             text,          -- id of what was created (message / post / comment)
  error           text,
  cancelled       boolean not null default false,
  created_at      timestamptz not null default now()
);
create index if not exists bot_outbox_due_idx on public.bot_outbox (send_at) where sent_at is null and not cancelled;
create index if not exists bot_outbox_bot_idx on public.bot_outbox (bot_id, created_at desc);
alter table public.bot_outbox enable row level security;

create table if not exists public.bot_handled (
  kind       text not null,
  ref        text not null,
  bot_id     text,
  created_at timestamptz not null default now(),
  primary key (kind, ref)
);
alter table public.bot_handled enable row level security;

create table if not exists public.bot_ideas (
  id         bigint generated always as identity primary key,
  source     text not null,
  url        text not null unique,
  title      text not null,
  summary    text not null default '',
  lane       text not null default 'tech',
  media_url  text,
  media_kind text,
  credit     text,
  used_by    text,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists bot_ideas_fresh_idx on public.bot_ideas (lane, created_at desc) where used_at is null;
alter table public.bot_ideas enable row level security;

create table if not exists public.bot_style (
  id      bigint generated always as identity primary key,
  flavour text not null default 'english',
  snippet text not null
);
alter table public.bot_style enable row level security;

create table if not exists public.bot_settings (
  key   text primary key,
  value jsonb not null
);
alter table public.bot_settings enable row level security;
insert into public.bot_settings (key, value) values
  ('enabled', 'true'), ('pool_chatter', 'true'), ('reengage', 'true'), ('dm_replies', 'true'),
  ('pool_quiet_minutes', '40'), ('reengage_per_day', '3')
on conflict (key) do nothing;

/** Is this profile a bot? (Server-side only.) */
create or replace function public._is_bot(p_uid text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from bot_accounts where user_id = p_uid)
$$;
revoke all on function public._is_bot(text) from public, anon, authenticated;

-- ================================================================ admin console
create or replace function public.admin_bots() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'settings', (select jsonb_object_agg(key, value) from bot_settings),
    'bots', coalesce((select jsonb_agg(jsonb_build_object(
        'id', b.user_id, 'name', p.name, 'username', p.username, 'avatar_path', p.avatar_path, 'enabled', b.enabled,
        'posts_per_day', b.posts_per_day, 'persona', b.persona, 'last_post_at', b.last_post_at, 'last_chat_at', b.last_chat_at,
        'followers', (select count(*) from follows f where f.following_id = b.user_id),
        'posts_today', (select count(*) from bot_outbox o where o.bot_id = b.user_id and o.kind = 'post' and o.sent_at > now() - interval '24 hours'),
        'messages_today', (select count(*) from bot_outbox o where o.bot_id = b.user_id and o.kind in ('pool', 'chat', 'dm') and o.sent_at > now() - interval '24 hours'),
        'queued', (select count(*) from bot_outbox o where o.bot_id = b.user_id and o.sent_at is null and not o.cancelled))
      order by p.name) from bot_accounts b join profiles p on p.id = b.user_id), '[]'),
    'ideas', (select count(*) from bot_ideas where used_at is null),
    'errors', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'bot', p.name, 'kind', o.kind, 'error', o.error, 'at', o.created_at) order by o.id desc)
                        from (select * from bot_outbox where error is not null order by id desc limit 10) o join profiles p on p.id = o.bot_id), '[]'));
end $$;

create or replace function public.admin_bot_activity(p_bot text default null, p_limit int default 100) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(x order by (x->>'id')::bigint desc) from (
    select jsonb_build_object('id', o.id, 'bot_id', o.bot_id, 'bot', p.name, 'username', p.username, 'kind', o.kind, 'body', o.body,
      'meta', o.meta, 'conversation_id', o.conversation_id, 'post_id', o.post_id, 'ref', o.ref,
      'target', (select coalesce(nullif(t.name, ''), t.username) from profiles t where t.id = o.target_user),
      'send_at', o.send_at, 'sent_at', o.sent_at, 'cancelled', o.cancelled, 'error', o.error,
      'deleted', case when o.kind = 'post' and o.ref is not null then not exists (select 1 from posts x where x.id = o.ref)
                      when o.kind in ('pool', 'chat', 'dm') and o.ref is not null then coalesce((select x.deleted_at is not null from messages x where x.id = o.ref), true)
                      when o.kind = 'comment' and o.ref is not null then not exists (select 1 from comments x where x.id = o.ref)
                      else false end) x
    from bot_outbox o join profiles p on p.id = o.bot_id
    where (p_bot is null or o.bot_id = p_bot) and o.kind <> 'follow'
    order by o.id desc limit least(greatest(coalesce(p_limit, 100), 1), 500)) t), '[]');
end $$;

create or replace function public.admin_bot_set(p_bot text, p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  update bot_accounts set
    enabled = coalesce((p ->> 'enabled')::boolean, enabled),
    posts_per_day = coalesce(least(greatest((p ->> 'posts_per_day')::int, 0), 8), posts_per_day),
    persona = case when p ? 'persona' then persona || (p -> 'persona') else persona end
  where user_id = p_bot;
  if (p ->> 'enabled')::boolean is false then
    update bot_outbox set cancelled = true where bot_id = p_bot and sent_at is null;
  end if;
end $$;

create or replace function public.admin_bots_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if p_key not in ('enabled', 'pool_chatter', 'reengage', 'dm_replies', 'pool_quiet_minutes', 'reengage_per_day') then
    raise exception 'Unknown setting.' using errcode = 'P0001';
  end if;
  insert into bot_settings (key, value) values (p_key, p_value) on conflict (key) do update set value = excluded.value;
  if p_key = 'enabled' and p_value = 'false'::jsonb then
    update bot_outbox set cancelled = true where sent_at is null;
  end if;
end $$;

/** Queue something for a bot right now: a post (body optional: the bot writes one) or a Pool message. */
create or replace function public.admin_bot_queue(p_bot text, p_kind text, p_body text default '') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if p_kind not in ('post', 'pool') then raise exception 'Posts or Pool messages only.' using errcode = 'P0001'; end if;
  if not exists (select 1 from bot_accounts where user_id = p_bot) then raise exception 'Not a bot.' using errcode = 'P0001'; end if;
  insert into bot_outbox (bot_id, kind, conversation_id, body, meta, send_at)
  values (p_bot, p_kind, case when p_kind = 'pool' then 'pool' end, left(coalesce(p_body, ''), 2000),
          jsonb_build_object('by_admin', true, 'write', coalesce(trim(p_body), '') = ''), now());
end $$;

/** Take back something a bot sent (deletes the post / comment, soft-deletes the message) or cancel a queued item. */
create or replace function public.admin_bot_remove(p_id bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare o bot_outbox;
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  select * into o from bot_outbox where id = p_id;
  if o.id is null then raise exception 'Not found.' using errcode = 'P0001'; end if;
  if o.sent_at is null then update bot_outbox set cancelled = true where id = p_id; return; end if;
  if o.kind = 'post' then delete from posts where id = o.ref;
  elsif o.kind = 'comment' then delete from comments where id = o.ref;
  elsif o.kind in ('pool', 'chat', 'dm') then update messages set deleted_at = now() where id = o.ref;
  end if;
end $$;

grant execute on function public.admin_bots() to authenticated;
grant execute on function public.admin_bot_activity(text, int) to authenticated;
grant execute on function public.admin_bot_set(text, jsonb) to authenticated;
grant execute on function public.admin_bots_setting(text, jsonb) to authenticated;
grant execute on function public.admin_bot_queue(text, text, text) to authenticated;
grant execute on function public.admin_bot_remove(bigint) to authenticated;

-- ================================================================ schedule
create or replace function public._bots_call(p_action text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare secret text;
begin
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'bots_secret' limit 1;
  if secret is null then return; end if;
  perform net.http_post(
    url := 'https://kklbobgywdycxymfzkoz.supabase.co/functions/v1/bots?action=' || p_action,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bots-secret', secret),
    timeout_milliseconds := 140000);
exception when others then null;
end $$;
revoke all on function public._bots_call(text) from public, anon, authenticated;

select cron.unschedule(jobname) from cron.job where jobname in ('shipyard-bots-tick', 'shipyard-bots-collect');
select cron.schedule('shipyard-bots-tick', '*/2 * * * *', $c$select public._bots_call('tick')$c$);
select cron.schedule('shipyard-bots-collect', '7,37 * * * *', $c$select public._bots_call('collect')$c$);
