-- Project of the Week stopped being a week-long pin (2026-12-19): one post sat on top of everyone's Home for days.
-- An admin's pick still holds for the week. Without one, the auto pick rotates every 3 hours through the 6 best
-- project/link/code/media posts of the last 4 days, so the top of the feed keeps changing.
create or replace function public.spotlight_current() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with picked as (
    select jsonb_build_object('post_id', s.post_id, 'note', s.note, 'picked', true) j from spotlights s
      join posts p on p.id = s.post_id where s.week_start = _week_start()
  ),
  pool as (
    select p.id, row_number() over (order by p.score desc, p.created_at desc) - 1 as rn
    from posts p join profiles a on a.id = p.author_id
    where p.created_at > now() - interval '4 days' and not coalesce(p.is_anonymous, false) and not a.banned
      and (p.link is not null or p.code is not null or p.project_id is not null or p.media is not null)
    order by p.score desc, p.created_at desc limit 6
  ),
  slot as (select (floor(extract(epoch from now()) / 10800))::bigint % greatest(1, (select count(*) from pool)) as k)
  select coalesce(
    (select j from picked),
    (select jsonb_build_object('post_id', pool.id, 'note', '', 'picked', false) from pool, slot where pool.rn = slot.k))
$$;
grant execute on function public.spotlight_current() to authenticated;
