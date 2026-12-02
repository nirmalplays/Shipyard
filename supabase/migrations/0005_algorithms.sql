-- 0005: Pod matching and the "For you" feed ranking, both server-side.
-- Full write-up: docs/algorithms/Pod-matching-and-Feed-algorithms.docx (and .md next to it).

-- ================================================================ helpers
create or replace function public.level_rank(l text) returns int language sql immutable as $$
  select case l when 'beginner' then 0 when 'intermediate' then 1 when 'advanced' then 2 else 1 end
$$;

-- A member is "active" if seen in the last 14 days (resting members don't count toward Pod health or size fit).
create or replace function public.is_active_member(uid text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_seed or last_seen_at > now() - interval '14 days' or created_at > now() - interval '14 days' from profiles where id = uid), false)
$$;

-- ================================================================ Pod matching
-- Scores every open Pod for one person (0 to 100). Hard rules: same goal, level at most one step away,
-- fewer than 12 members. Soft signals: level, stack overlap, city and college, Pod activity, size fit, cohort age.
create or replace function public.pod_candidates(p_uid text)
returns table (pod_id text, score numeric, members int, level_pts numeric, stack_pts numeric, local_pts numeric,
               activity_pts numeric, size_pts numeric, cohort_pts numeric)
language sql stable security definer set search_path = public as $$
  with me as (select * from profiles where id = p_uid),
  pods as (
    select c.id, c.level, c.health_score, c.created_at, c.max_size,
           count(m.user_id)::int as n,
           count(m.user_id) filter (where public.is_active_member(m.user_id))::int as n_active
    from conversations c join conversation_members m on m.conversation_id = c.id
    where c.kind = 'pod' and c.goal = (select goal from me)
      and abs(public.level_rank(c.level) - public.level_rank((select experience from me))) <= 1
      and not exists (select 1 from conversation_members x where x.conversation_id = c.id and x.user_id = p_uid)
    group by c.id
    having count(m.user_id) < coalesce(c.max_size, 12)
  ),
  feats as (
    select p.*,
      -- share of members who share at least one stack item with me
      (select count(*) from conversation_members m join profiles pr on pr.id = m.user_id
        where m.conversation_id = p.id and pr.stack && (select stack from me))::numeric / greatest(1, p.n) as stack_share,
      (select count(*) from conversation_members m join profiles pr on pr.id = m.user_id
        where m.conversation_id = p.id and pr.city = (select city from me))::numeric / greatest(1, p.n) as city_share,
      exists (select 1 from conversation_members m join profiles pr on pr.id = m.user_id
        where m.conversation_id = p.id and length(trim((select college from me))) > 0
          and lower(trim(pr.college)) = lower(trim((select college from me)))) as same_college
    from pods p
  )
  select f.id, 0::numeric, f.n,
    case when f.level = (select experience from me) then 25 else 10 end::numeric,
    round(25 * f.stack_share, 2),
    round(10 * f.city_share + case when f.same_college then 5 else 0 end, 2),
    round(15 * least(coalesce(f.health_score, 60), 100) / 100.0, 2),
    greatest(0, 10 - 1.5 * abs(8 - f.n_active))::numeric,
    case when f.created_at > now() - interval '21 days' then 5 else 0 end::numeric
  from feats f
$$;

create or replace function public.match_pod(p_uid text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  p profiles; best record; pid text; goal_label text; n int; cap text; is_new boolean := false; total numeric;
begin
  select * into p from profiles where id = p_uid;
  if p.id is null then raise exception 'create your profile first'; end if;

  -- Already in a Pod? Keep it (matching runs once; the nightly job handles merges).
  select c.id into pid from conversations c join conversation_members m on m.conversation_id = c.id
    where c.kind = 'pod' and m.user_id = p_uid limit 1;
  if pid is not null then return jsonb_build_object('pod_id', pid, 'existing', true); end if;

  select pc.*, (pc.level_pts + pc.stack_pts + pc.local_pts + pc.activity_pts + pc.size_pts + pc.cohort_pts) as total
    into best
    from public.pod_candidates(p_uid) pc
    order by (pc.level_pts + pc.stack_pts + pc.local_pts + pc.activity_pts + pc.size_pts + pc.cohort_pts) desc, pc.members asc, pc.pod_id
    limit 1;

  goal_label := case p.goal when 'job' then 'Job hunters' when 'internship' then 'Internship hunters'
                            when 'freelance' then 'Freelancers' else 'Learners' end;

  -- Join the best Pod if it is a reasonable fit (30+ of 100); otherwise start a new one.
  if best.pod_id is not null and best.total >= 30 then
    pid := best.pod_id;
    total := best.total;
  else
    is_new := true;
    select count(*) + 1 into n from conversations where kind = 'pod';
    insert into conversations (kind, title, emoji, description, level, goal, max_size, streak, best_streak, last_active_date, health_score)
      values ('pod', 'Pod #' || n || ' · ' || goal_label, '',
              'Your close circle: up to 12 devs at your level with the same goal.', p.experience, p.goal, 12, 1, 1, current_date, 60)
      returning id into pid;
    -- Demo/seed environments: give a brand-new Pod a few matching community members so it is never empty.
    insert into conversation_members (conversation_id, user_id, role)
      select pid, s.id, case when s.is_captain then 'captain' else 'member' end
      from profiles s
      where s.is_seed and s.id <> p_uid
      order by (select count(*) from unnest(s.stack) x where x = any(p.stack))
             + case when s.city = p.city then 3 else 0 end + case when s.is_captain then 1 else 0 end desc, s.id
      limit 7;
    insert into messages (conversation_id, sender_id, type, body, created_at)
      select pid, 'bot', 'prompt', text, now() - interval '3 hours' from prompts order by random() limit 1;
  end if;

  insert into conversation_members (conversation_id, user_id, last_read_at) values (pid, p_uid, now()) on conflict do nothing;
  insert into messages (conversation_id, sender_id, type, body) values (pid, 'system', 'system', p.name || ' joined');

  -- Captain: keep the existing one; a Pod without one gets its highest-Rep active member.
  select user_id into cap from conversation_members where conversation_id = pid and role = 'captain' limit 1;
  if cap is null then
    select m.user_id into cap from conversation_members m join profiles pr on pr.id = m.user_id
      where m.conversation_id = pid and public.is_active_member(m.user_id) order by pr.rep desc, m.joined_at limit 1;
    update conversation_members set role = 'captain' where conversation_id = pid and user_id = cap;
  end if;
  insert into messages (conversation_id, sender_id, type, body, created_at)
    values (pid, coalesce(cap, 'bot'), 'text',
            case when cap = p_uid
              then 'You started this Pod, so you are its Captain. New members matched to you will land here.'
              else 'Hey ' || split_part(p.name, ' ', 1) || '! Welcome to the Pod. Introduce yourself: name, stack, and your biggest struggle right now.' end,
            now() + interval '1 second');

  return jsonb_build_object('pod_id', pid, 'new_pod', is_new, 'score', coalesce(total, 0),
    'breakdown', case when is_new then null else jsonb_build_object('level', best.level_pts, 'stack', best.stack_pts,
      'local', best.local_pts, 'activity', best.activity_pts, 'size', best.size_pts, 'cohort', best.cohort_pts) end);
end $$;

-- place_new_member now uses match_pod for the Pod; groups (batch, stack, college) work as before.
create or replace function public.place_new_member() returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; p profiles; pod text; first_stack text;
begin
  select * into p from profiles where id = uid;
  if p.id is null then raise exception 'create your profile first'; end if;
  first_stack := coalesce(p.stack[1], 'React');
  pod := public.match_pod(uid) ->> 'pod_id';
  perform _place_in(uid, 'batch:' || lower(p.city), 'batch', '2026 Grads – ' || p.city, '',
                    'Everyone graduating around 2026 in ' || p.city || '.', array[p.city]);
  perform _place_in(uid, 'stack:' || lower(first_stack), 'stack', first_stack || ' Gang', '',
                    'All things ' || first_stack || '. Doubts, wins, memes.', array[first_stack]);
  if length(trim(p.college)) > 0 then
    perform _place_in(uid, 'college:' || lower(trim(p.college)), 'college', trim(p.college) || ' Devs', '',
                      'Devs from ' || trim(p.college) || '.', array[p.city]);
  end if;
  insert into notifications (user_id, icon, text, href)
    values (uid, 'users', 'You''ve been placed in your Pod and groups for your city, stack and college.', '/chat/' || pod);
  return pod;
end $$;

revoke execute on function public.match_pod(text), public.pod_candidates(text) from public, anon, authenticated;
grant execute on function public.place_new_member() to authenticated;

-- ================================================================ For you feed
create table if not exists public.feed_feedback (
  user_id text not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('hide_post', 'less_thread', 'less_author')),
  target_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, target_id)
);
alter table public.feed_feedback enable row level security;
drop policy if exists feed_feedback_own on public.feed_feedback;
create policy feed_feedback_own on public.feed_feedback for all to authenticated
  using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);

-- score = (0.4 + relevance) x (1 + quality) x freshness x trust x diversity
create or replace function public.feed_for_you(p_limit int default 80)
returns table (post_id text, rank_score numeric, reason text)
language sql stable security definer set search_path = public as $$
  with me as (select * from profiles where id = auth.uid()::text),
  my_threads as (select thread_id from thread_members where user_id = auth.uid()::text and not banned),
  my_follows as (select following_id from follows where follower_id = auth.uid()::text),
  my_pod as (
    select m2.user_id from conversation_members m1
    join conversations c on c.id = m1.conversation_id and c.kind = 'pod'
    join conversation_members m2 on m2.conversation_id = c.id
    where m1.user_id = auth.uid()::text
  ),
  fb as (select kind, target_id from feed_feedback where user_id = auth.uid()::text),
  cand as (
    select p.id, p.author_id, p.thread_id, p.title, p.body, p.score, p.saves, p.created_at,
      a.rep as a_rep, a.stack as a_stack, a.city as a_city, t.name as t_name,
      extract(epoch from now() - p.created_at) / 3600.0 as age_h,
      coalesce(jsonb_array_length(p.reactions -> 'helpful'), 0) as helpful,
      (select count(*) from comments cm where cm.post_id = p.id) as n_comments,
      (select count(*) from reports r where r.target_type = 'post' and r.target_id = p.id and r.status = 'open') as n_reports
    from posts p
    join profiles a on a.id = p.author_id
    left join threads t on t.id = p.thread_id
    where p.created_at > now() - interval '30 days'
      and not exists (select 1 from blocks b where b.blocker_id = auth.uid()::text and b.blocked_id = p.author_id)
      and not exists (select 1 from fb where fb.kind = 'hide_post' and fb.target_id = p.id)
  ),
  scored as (
    select c.*,
      (c.thread_id in (select thread_id from my_threads)) as in_thread,
      (c.author_id in (select following_id from my_follows)) as followed,
      (c.author_id in (select user_id from my_pod) and c.author_id <> auth.uid()::text) as pod_mate,
      coalesce((select count(*) from unnest(c.a_stack) s where s = any((select stack from me)::text[])), 0)::numeric
        / greatest(1, coalesce(cardinality((select stack from me)), 0)) as stack_overlap,
      exists (select 1 from unnest(coalesce((select stack from me), '{}')) s
              where position(lower(split_part(s, ' ', 1)) in lower(coalesce(c.t_name, '') || ' ' || coalesce(c.title, '') || ' ' || c.body)) > 0) as topic_hit
    from cand c
  ),
  parts as (
    select s.*,
      least(1.0, case when s.in_thread then 0.35 else 0 end + case when s.followed then 0.30 else 0 end
        + case when s.pod_mate then 0.20 else 0 end + 0.25 * s.stack_overlap + case when s.topic_hit then 0.15 else 0 end
        + case when s.a_city = (select city from me) then 0.05 else 0 end) as relevance,
      ln(1 + greatest(s.score, 0) + 3 * s.saves + 4 * s.helpful + 2 * s.n_comments) as quality,
      1.0 / power(s.age_h + 2, 1.3) as freshness,
      (1 + 0.08 * ln(1 + greatest(s.a_rep, 0) / 100.0))
        * case when s.n_reports >= 3 then 0.1 when s.n_reports >= 1 then 0.5 else 1 end
        * case when exists (select 1 from fb where fb.kind = 'less_thread' and fb.target_id = s.thread_id) then 0.3 else 1 end
        * case when exists (select 1 from fb where fb.kind = 'less_author' and fb.target_id = s.author_id) then 0.3 else 1 end
        * case when s.author_id = auth.uid()::text then 0.6 else 1 end as trust
    from scored s
  ),
  base as (
    select pr.*, (0.4 + pr.relevance) * (1 + pr.quality) * pr.freshness * pr.trust as raw from parts pr
  ),
  diverse as (
    select b.*,
      row_number() over (partition by b.author_id order by b.raw desc) as nth_author,
      row_number() over (partition by coalesce(b.thread_id, 'none:' || b.id) order by b.raw desc) as nth_thread
    from base b
  )
  select d.id,
    round((d.raw * power(0.7, greatest(0, d.nth_author - 1)) * power(0.85, greatest(0, d.nth_thread - 2)) * 1000)::numeric, 4),
    case when d.pod_mate then 'From your Pod'
         when d.followed then 'From someone you follow'
         when d.in_thread then 'From t/' || d.t_name
         when d.stack_overlap > 0 or d.topic_hit then 'Matches your stack'
         else 'Popular on Shipyard' end
  from diverse d
  order by 2 desc
  limit p_limit
$$;

create or replace function public.feed_feedback_add(p_kind text, p_target text) returns void
language sql security definer set search_path = public as $$
  insert into feed_feedback (user_id, kind, target_id) values (auth.uid()::text, p_kind, p_target) on conflict do nothing
$$;

grant execute on function public.feed_for_you(int), public.feed_feedback_add(text, text) to authenticated;
revoke execute on function public.feed_for_you(int), public.feed_feedback_add(text, text) from anon;
