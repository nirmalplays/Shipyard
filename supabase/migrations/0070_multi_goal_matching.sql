-- 0070: Members can pick several goals (first job, internship, freelance, learning), and Pod matching is re-weighted.
--
-- Old matcher (0008): hard filter on ONE exact goal; stack scored 25 if members shared ANY one stack (so people with many
-- stacks matched everything); new pod whenever no candidate reached 30 points, which left early members alone.
--
-- New matcher, 100 points:
--   goal     30  how many of the pod's members share at least one of my goals, plus the pod's main goal being mine
--   level    20  same level 20, one step apart 8 (two steps apart is excluded)
--   stack    20  average Jaccard similarity of my stack with members' stacks (0.5 similarity already scores full)
--   local    10  share of members in my city (7) + someone from my college (3)
--   activity 10  pod health score
--   size     10  best at 4 to 8 active members; full pods are excluded
-- Hard rules: level within one step, at least one shared goal with the pod. Join the best pod at 35+; if none, still
-- join the best one at 20+ rather than starting a pod alone; otherwise open a new pod for my main goal.

alter table public.profiles add column if not exists goals text[] not null default '{}';
alter table public.profiles drop constraint if exists profiles_goals_check;
alter table public.profiles add constraint profiles_goals_check
  check (goals <@ array['job', 'internship', 'freelance', 'learning']::text[] and cardinality(goals) <= 4);
update public.profiles set goals = array[goal] where cardinality(goals) = 0 and goal is not null;

-- goal stays the main goal (first pick) for everything that reads one goal; goals always contains it.
create or replace function public._sync_goals() returns trigger
language plpgsql as $$
begin
  if cardinality(coalesce(new.goals, '{}')) = 0 then
    new.goals := array[new.goal];
  elsif tg_op = 'INSERT' or new.goals is distinct from old.goals then
    new.goal := new.goals[1];                       -- goals were edited: the first pick is the main goal
  end if;
  -- main goal first, no duplicates, original order kept
  new.goals := array[new.goal] || array(
    select g from unnest(array_remove(new.goals, new.goal)) with ordinality t(g, i) group by g order by min(i));
  return new;
end $$;
drop trigger if exists aa_sync_goals on public.profiles;
create trigger aa_sync_goals before insert or update of goal, goals on public.profiles for each row execute function public._sync_goals();

-- Candidate pods with a 100-point weighted score. Column names match the old function so match_pod keeps working.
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
      round(7 * f.city_share + case when f.same_college then 3 else 0 end, 2) as local_pts,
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

-- match_pod: same flow as before, new thresholds (35 to join; 20 to join instead of starting a pod alone).
create or replace function public.match_pod(p_uid text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  p profiles; best record; pid text; goal_label text; n int; cap text; is_new boolean := false; total numeric; first text;
begin
  select * into p from profiles where id = p_uid;
  if p.id is null then raise exception 'create your profile first'; end if;
  first := split_part(p.name, ' ', 1);

  select c.id into pid from conversations c join conversation_members m on m.conversation_id = c.id
    where c.kind = 'pod' and m.user_id = p_uid limit 1;
  if pid is not null then return jsonb_build_object('pod_id', pid, 'existing', true); end if;

  select pc.* into best from public.pod_candidates(p_uid) pc order by pc.total desc, pc.members asc, pc.pod_id limit 1;

  goal_label := case p.goal when 'job' then 'Job hunters' when 'internship' then 'Internship hunters'
                            when 'freelance' then 'Freelancers' else 'Learners' end;

  if best.pod_id is not null and best.total >= 20 then
    pid := best.pod_id;
    total := best.total;
  else
    is_new := true;
    select count(*) + 1 into n from conversations where kind = 'pod';
    insert into conversations (kind, title, emoji, description, level, goal, max_size, streak, best_streak, last_active_date, health_score)
      values ('pod', 'Pod #' || n || ' · ' || goal_label, '',
              'Your close circle: up to 12 devs at your level with the same goals.', p.experience, p.goal, 12, 1, 1, current_date, 60)
      returning id into pid;
  end if;

  insert into conversation_members (conversation_id, user_id, last_read_at) values (pid, p_uid, now()) on conflict do nothing;
  insert into messages (conversation_id, sender_id, type, body) values (pid, 'system', 'system', p.name || ' joined');

  select user_id into cap from conversation_members where conversation_id = pid and role = 'captain' limit 1;
  if cap is null then
    select m.user_id into cap from conversation_members m join profiles pr on pr.id = m.user_id
      where m.conversation_id = pid and not pr.is_seed order by m.joined_at, m.user_id limit 1;
    update conversation_members set role = 'captain' where conversation_id = pid and user_id = cap;
  end if;

  if is_new or cap = p_uid then
    insert into messages (conversation_id, sender_id, type, body)
      values (pid, 'bot', 'text', 'Welcome to your new Pod, ' || first || '. You started it, so you are its Captain: people who match you will land here, and you''ll be the first to say hi.');
  else
    insert into messages (conversation_id, sender_id, type, body)
      values (pid, 'bot', 'text', 'Welcome, ' || first || '! Introduce yourself: name, stack, and your biggest struggle right now.');
    if cap is not null then
      perform notify_user(cap, 'users', p.name || ' just joined your Pod. Say hi so they feel at home.', '/chat/' || pid);
    end if;
  end if;

  return jsonb_build_object('pod_id', pid, 'new_pod', is_new, 'score', coalesce(total, 0),
    'breakdown', case when is_new then null else jsonb_build_object('goal', best.cohort_pts, 'level', best.level_pts,
      'stack', best.stack_pts, 'local', best.local_pts, 'activity', best.activity_pts, 'size', best.size_pts) end);
end $$;
revoke execute on function public.match_pod(text) from public, anon, authenticated;
