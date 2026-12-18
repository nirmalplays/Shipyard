-- Bots post a fixed daily total spread evenly over the day (2026-12-18): setting posts_per_day_total (default 30).
insert into public.bot_settings (key, value) values ('posts_per_day_total', '30') on conflict (key) do nothing;

create or replace function public.admin_bots_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if p_key not in ('enabled', 'pool_chatter', 'reengage', 'dm_replies', 'pool_quiet_minutes', 'reengage_per_day', 'pool_join_in', 'posts_per_day_total') then
    raise exception 'Unknown setting.' using errcode = 'P0001';
  end if;
  insert into bot_settings (key, value) values (p_key, p_value) on conflict (key) do update set value = excluded.value;
  if p_key = 'enabled' and p_value = 'false'::jsonb then
    update bot_outbox set cancelled = true where sent_at is null;
  end if;
end $$;
