-- Feed that actually moves (2026-12-18): "For you" gets a random factor (0.65x-1.35x) per request, so every refresh
-- reshuffles within the same relevance band instead of showing the identical order; the function becomes VOLATILE.
-- Also drops the parked AI-companion RPCs (0131); the companion account was removed.
drop function if exists public.companion_set(boolean, boolean);
drop function if exists public.companion_status();

CREATE OR REPLACE FUNCTION public.feed_for_you(p_limit integer DEFAULT 80)
 RETURNS TABLE(post_id text, rank_score numeric, reason text)
 LANGUAGE sql
 VOLATILE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      greatest(0, extract(epoch from now() - p.created_at) / 3600.0) as age_h,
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
      ln(1 + greatest(s.score, 0) + 3 * greatest(s.saves, 0) + 4 * s.helpful + 2 * s.n_comments) as quality,
      1.0 / power(s.age_h + 2, 1.3) as freshness,
      (1 + 0.08 * ln(1 + greatest(s.a_rep, 0) / 100.0))
        * case when s.n_reports >= 3 then 0.1 when s.n_reports >= 1 then 0.5 else 1 end
        * case when exists (select 1 from fb where fb.kind = 'less_thread' and fb.target_id = s.thread_id) then 0.3 else 1 end
        * case when exists (select 1 from fb where fb.kind = 'less_author' and fb.target_id = s.author_id) then 0.3 else 1 end
        * case when s.author_id = auth.uid()::text then 0.6 else 1 end as trust
    from scored s
  ),
  base as (
    select pr.*, (0.4 + pr.relevance) * (1 + pr.quality) * pr.freshness * pr.trust * (0.65 + random() * 0.7) as raw from parts pr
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
$function$;
