-- 0071: Graduation year. Asked at sign-up; batch groups use the real year ("2027 Grads – Chennai") instead of a fixed
-- 2026, and Pod matching counts classmates within a year of each other.
-- Local score (10) is now: same city 5, graduation year within one year 3, same college 2.

alter table public.profiles add column if not exists grad_year int;
alter table public.profiles drop constraint if exists profiles_grad_year_check;
alter table public.profiles add constraint profiles_grad_year_check check (grad_year is null or grad_year between 1990 and 2040);

drop function if exists public.pod_candidates(text);
create function public.pod_candidates(p_uid text)
returns table (pod_id text, total numeric, members int, level_pts numeric, stack_pts numeric, local_pts numeric,
               activity_pts numeric, size_pts numeric, cohort_pts numeric)
language sql stable security definer set search_path = public as $$
  with me as (
    select p.*, coalesce(nullif(p.goals, '{}'), array[p.goal]) as my_goals, lower(trim(public._college(p.id))) as real_college
    from profiles p where p.id = p_uid
  ),
  pods as (
    select c.id, c.level, c.goal, c.health_score, c.max_size,
           count(m.user_id)::int as n,
           count(m.user_id) filter (where public.is_active_member(m.user_id))::int as n_active
    from conversations c join conversation_members m on m.conversation_id = c.id
    where c.kind = 'pod'
      and abs(public.level_rank(c.level) - public.level_rank((select experience from me))) <= 1
      and not exists (select 1 from conversation_members x where x.conversation_id = c.id and x.user_id = p_uid)
    group by c.id
    having count(m.user_id) < coalesce(c.max_size, 12)
  ),
  feats as (
    select p.*,
      -- share of members who share at least one goal with me
      (select count(*) from conversation_members m join profiles pr on pr.id = m.user_id
        where m.conversation_id = p.id
          and coalesce(nullif(pr.goals, '{}'), array[pr.goal]) && (select my_goals from me))::numeric / greatest(1, p.n) as goal_share,
      p.goal = any ((select my_goals from me)::text[]) as main_goal_ok,
      p.goal = (select goal from me) as main_goal_same,
      -- average Jaccard similarity of stacks
      coalesce((select avg(
          case when cardinality(pr.stack) + cardinality((select stack from me)) = 0 then 0
               else (select count(*) from unnest(pr.stack) s where s = any ((select stack from me)::text[]))::numeric
                    / greatest(1, (select count(distinct s) from unnest(pr.stack || (select stack from me)) s)) end)
        from conversation_members m join profiles pr on pr.id = m.user_id where m.conversation_id = p.id), 0) as stack_sim,
      (select count(*) from conversation_members m join profiles pr on pr.id = m.user_id
        where m.conversation_id = p.id and pr.city = (select city from me))::numeric / greatest(1, p.n) as city_share,
      (select count(*) from conversation_members m join profiles pr on pr.id = m.user_id
        where m.conversation_id = p.id and (select grad_year from me) is not null and pr.grad_year is not null
          and abs(pr.grad_year - (select grad_year from me)) <= 1)::numeric / greatest(1, p.n) as grad_share,
      exists (select 1 from conversation_members m
        where m.conversation_id = p.id and (select real_college from me) <> ''
          and lower(trim(public._college(m.user_id))) = (select real_college from me)) as same_college
    from pods p
  ),
  scored as (
    select f.id, f.n,
      -- goal (30): 22 for members sharing a goal, 8 if the pod's main goal is one of mine (+ nothing extra if identical)
      round(22 * f.goal_share + case when f.main_goal_same then 8 when f.main_goal_ok then 5 else 0 end, 2) as goal_pts,
      case when f.level = (select experience from me) then 20 else 8 end::numeric as level_pts,
      round(20 * least(1, f.stack_sim / 0.5), 2) as stack_pts,
      round(5 * f.city_share + 3 * f.grad_share + case when f.same_college then 2 else 0 end, 2) as local_pts,
      round(10 * least(coalesce(f.health_score, 60), 100) / 100.0, 2) as activity_pts,
      (case when f.n_active between 4 and 8 then 10
            when f.n_active < 4 then 6 + f.n_active
            else greatest(0, 10 - 2 * (f.n_active - 8)) end)::numeric as size_pts,
      f.goal_share > 0 or f.main_goal_ok as goal_ok
    from feats f
  )
  select s.id, s.goal_pts + s.level_pts + s.stack_pts + s.local_pts + s.activity_pts + s.size_pts, s.n,
         s.level_pts, s.stack_pts, s.local_pts, s.activity_pts, s.size_pts, s.goal_pts
  from scored s where s.goal_ok;
$$;
revoke execute on function public.pod_candidates(text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.place_new_member()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid text := auth.uid()::text; p profiles; pod text; first_stack text; col text;
begin
  select * into p from profiles where id = uid;
  if p.id is null then raise exception 'create your profile first'; end if;
  first_stack := coalesce(p.stack[1], 'React');
  col := trim(public._college(uid));
  pod := public.match_pod(uid) ->> 'pod_id';
  if p.grad_year is not null then
    perform _place_in(uid, 'batch:' || p.grad_year || ':' || lower(p.city), 'batch', p.grad_year || ' Grads – ' || p.city, '',
                      'Everyone graduating in ' || p.grad_year || ' in ' || p.city || '.', array[p.city]);
  else
    perform _place_in(uid, 'batch:' || lower(p.city), 'batch', '2026 Grads – ' || p.city, '',
                      'Everyone graduating around 2026 in ' || p.city || '.', array[p.city]);
  end if;
  perform _place_in(uid, 'stack:' || lower(first_stack), 'stack', first_stack || ' Gang', '',
                    'All things ' || first_stack || '. Doubts, wins, memes.', array[first_stack]);
  if length(col) > 0 then
    perform _place_in(uid, 'college:' || lower(col), 'college', col || ' Devs', '', 'Devs from ' || col || '.', array[p.city]);
  end if;
  if not exists (select 1 from notifications where user_id = uid and href = '/chat/' || pod) then
    insert into notifications (user_id, icon, text, href)
      values (uid, 'users', 'You''ve been placed in your Pod and groups for your city, stack and college.', '/chat/' || pod);
  end if;
  return pod;
end $function$;
