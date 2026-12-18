-- Bots v2 (2026-12-18): memory of the stories / facts each persona makes up (kept consistent across chats),
-- "busy" spells (after "gtg, mom's calling" the bot goes quiet for a while), livelier Pool defaults.

create table if not exists public.bot_memory (
  id         bigint generated always as identity primary key,
  bot_id     text not null references public.profiles(id) on delete cascade,
  fact       text not null,
  about_user text,            -- set when the fact is about / shared with one person (DMs)
  created_at timestamptz not null default now()
);
create index if not exists bot_memory_bot_idx on public.bot_memory (bot_id, created_at desc);
alter table public.bot_memory enable row level security;

alter table public.bot_accounts add column if not exists busy_until timestamptz;

update public.bot_settings set value = '25' where key = 'pool_quiet_minutes' and value = '40';
update public.bot_settings set value = '5' where key = 'reengage_per_day' and value = '3';
insert into public.bot_settings (key, value) values ('pool_join_in', 'true') on conflict (key) do nothing;

create or replace function public.admin_bots_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if p_key not in ('enabled', 'pool_chatter', 'reengage', 'dm_replies', 'pool_quiet_minutes', 'reengage_per_day', 'pool_join_in') then
    raise exception 'Unknown setting.' using errcode = 'P0001';
  end if;
  insert into bot_settings (key, value) values (p_key, p_value) on conflict (key) do update set value = excluded.value;
  if p_key = 'enabled' and p_value = 'false'::jsonb then
    update bot_outbox set cancelled = true where sent_at is null;
  end if;
end $$;

/** Admin: a bot's memory (what it has said about itself), newest first. */
create or replace function public.admin_bot_memory(p_bot text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'fact', m.fact, 'at', m.created_at,
      'about', (select coalesce(nullif(p.name, ''), p.username) from profiles p where p.id = m.about_user)) order by m.id desc)
    from (select * from bot_memory where bot_id = p_bot order by id desc limit 200) m), '[]');
end $$;
create or replace function public.admin_bot_forget(p_id bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  delete from bot_memory where id = p_id;
end $$;
grant execute on function public.admin_bot_memory(text) to authenticated;
grant execute on function public.admin_bot_forget(bigint) to authenticated;
