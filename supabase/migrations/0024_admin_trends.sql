-- 0024: Daily trends for the admin Overview (last N IST days). Admins only. Idempotent.
create or replace function public.admin_timeseries(p_days int default 14) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare n int := least(greatest(coalesce(p_days, 14), 7), 90);
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return (
    with days as (
      select generate_series(((now() at time zone 'Asia/Kolkata')::date - (n - 1)), (now() at time zone 'Asia/Kolkata')::date, interval '1 day')::date d
    )
    select jsonb_agg(jsonb_build_object(
      'day', d,
      'members', (select count(*) from profiles p where not p.is_seed and (p.created_at at time zone 'Asia/Kolkata')::date = d),
      'posts', (select count(*) from posts x where (x.created_at at time zone 'Asia/Kolkata')::date = d),
      'messages', (select count(*) from messages m where m.sender_id not in ('system', 'bot') and (m.created_at at time zone 'Asia/Kolkata')::date = d),
      'reports', (select count(*) from reports r where (r.created_at at time zone 'Asia/Kolkata')::date = d)
    ) order by d) from days
  );
end $$;
revoke execute on function public.admin_timeseries(int) from public, anon;
grant execute on function public.admin_timeseries(int) to authenticated;
