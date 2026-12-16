-- Skill Check follow-ups: one-topic certified check (10 MCQ + 2 coding, edge function), score privacy (members choose),
-- fit score only from verified skills, Pod leaderboard + "Verified Pod" at half verified, feed shout-outs,
-- streak freeze on the first certificate, verified members rank higher in Study Buddy.

alter table public.profiles add column if not exists show_cert_scores boolean not null default false;
alter table public.learning_pods add column if not exists verified_at timestamptz;

/** Others may see this member's Skill Check percentages (they chose to show them), or it's me / an admin. */
create or replace function public._scores_visible(p_uid text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p_uid = auth.uid()::text or coalesce((select show_cert_scores from profiles where id = p_uid), false) or public.is_admin()
$$;

-- Raw certificate rows: only your own, or members who show their scores. Everyone else goes through verified_skills().
drop policy if exists skill_certs_read on public.skill_certs;
create policy skill_certs_read on public.skill_certs for select to authenticated
  using (user_id = (select auth.uid())::text or exists (select 1 from profiles p where p.id = skill_certs.user_id and p.show_cert_scores));

/** Verified skills (70%+) for a profile. pct is null unless the member shows their scores (or it's you). */
create or replace function public.verified_skills(p_uid text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('topic', c.topic, 'name', t.name, 'pct', case when public._scores_visible(p_uid) then c.pct end)
                            order by c.pct desc), '[]')
  from skill_certs c join skill_topics t on t.id = c.topic
  where c.user_id = p_uid and c.pct >= 70 and c.taken_at > now() - interval '365 days'
$$;
grant execute on function public.verified_skills(text) to authenticated;

/** Topics with a certified question bank big enough for a Skill Check (12+ questions, twice over). */
create or replace function public.certified_topics() returns text[]
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(topic order by topic), '{}') from (select topic from skill_bank where status = 'active' group by topic having count(*) >= 24) t
$$;
grant execute on function public.certified_topics() to authenticated;

/** A Pod's leaderboard: verified members by certified score. Hidden scores show as rank only. */
create or replace function public.pod_leaderboard(p_pod text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', coalesce(nullif(p.name, ''), p.username), 'role', m.role,
                                               'pct', case when public._scores_visible(p.id) then c.pct end)
                            order by c.pct desc, p.rep desc), '[]')
  from learning_pods lp
  join learning_members m on m.pod_id = lp.id
  join profiles p on p.id = m.user_id and not p.banned
  join skill_certs c on c.user_id = m.user_id and c.topic = lp.topic and c.pct >= 70 and c.taken_at > now() - interval '365 days'
  where lp.id = p_pod
    and (lp.visibility = 'public' or exists (select 1 from learning_members x where x.pod_id = lp.id and x.user_id = auth.uid()::text))
$$;
grant execute on function public.pod_leaderboard(text) to authenticated;

/** Half the Pod (2+ members) verified -> it becomes a Verified Pod once, and everyone hears about it. */
create or replace function public._check_verified_pod(p_pod text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare lp learning_pods; total int; ok int; tname text;
begin
  select * into lp from learning_pods where id = p_pod;
  if lp.id is null or lp.verified_at is not null then return; end if;
  select count(*) into total from learning_members where pod_id = p_pod;
  select count(*) into ok from learning_members m join skill_certs c on c.user_id = m.user_id and c.topic = lp.topic
    where m.pod_id = p_pod and c.pct >= 70 and c.taken_at > now() - interval '365 days';
  if total < 2 or ok * 2 < total then return; end if;
  update learning_pods set verified_at = now() where id = p_pod;
  select name into tname from skill_topics where id = lp.topic;
  insert into messages (conversation_id, sender_id, type, body)
    values (lp.conversation_id, 'system', 'system', 'Half this Pod is verified: it''s now a Verified ' || coalesce(tname, '') || ' Pod.');
  insert into notifications (user_id, icon, text, href)
    select m.user_id, 'award', 'Your ' || coalesce(tname, '') || ' Pod is now a Verified Pod: half its members certified.', '/learning/' || p_pod
    from learning_members m where m.pod_id = p_pod;
end $$;

/** "Ana got verified in DSA": a win in the feed (no score unless they show scores) + a note to friends. Once per topic. */
create or replace function public._verified_shoutout(p_uid text, p_topic text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare who text; tname text; pct int; txt text;
begin
  select coalesce(nullif(name, ''), username) into who from profiles where id = p_uid;
  select name into tname from skill_topics where id = p_topic;
  if exists (select 1 from wins where user_id = p_uid and text like 'Got verified in ' || tname || '%') then return; end if;
  pct := case when coalesce((select show_cert_scores from profiles where id = p_uid), false) then public._cert_pct(p_uid, p_topic) end;
  txt := 'Got verified in ' || tname || case when pct is not null then ' (' || pct || '%)' else '' end || ' on the Skill Check.';
  insert into wins (user_id, type, text, verified) values (p_uid, 'shipped', txt, true);
  insert into notifications (user_id, icon, text, href)
    select f.friend, 'award', who || ' got verified in ' || tname || '. Take the Skill Check too?', '/skill-check'
    from (select case when a.requester_id = p_uid then a.addressee_id else a.requester_id end friend from friendships a
          where (a.requester_id = p_uid or a.addressee_id = p_uid) and a.status = 'accepted') f;
exception when others then
  null;  -- a shout-out must never block a certificate
end $$;

create or replace function public._on_cert_change() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare lp text;
begin
  if new.pct >= 70 and (tg_op = 'INSERT' or coalesce(old.pct, 0) < 70)
     and not exists (select 1 from skill_certs c where c.user_id = new.user_id and c.topic <> new.topic and c.pct >= 70) then
    -- First certificate ever: +100 Rep and the Verified badge.
    perform public.add_rep(new.user_id, 'first_cert', 100, new.topic);
    perform public._award_badge(new.user_id, 'verified_skill', 'auto', true);
    update profiles set streak_freezes = streak_freezes + 1 where id = new.user_id;
  end if;
  if new.pct >= 70 and (tg_op = 'INSERT' or coalesce(old.pct, 0) < 70) then
    perform public._verified_shoutout(new.user_id, new.topic);
  end if;
  for lp in select m.pod_id from learning_members m join learning_pods l on l.id = m.pod_id where m.user_id = new.user_id and l.topic = new.topic loop
    perform public._ensure_pod_mentor(lp);
    perform public._check_verified_pod(lp);
  end loop;
  return new;
end $$;

create or replace function public._opp_fit_detail(p_uid text, p_skills text[]) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select coalesce(stack, '{}') stack from profiles where id = p_uid),
  sk as (select distinct trim(s) s from unnest(coalesce(p_skills, '{}')) s where trim(s) <> ''),
  per as (
    select sk.s,
      exists (select 1 from me, unnest(me.stack) x where lower(x) = lower(sk.s)) in_stack,
      t.topic, t.cert, t.mastery
    from sk
    left join lateral (
      select tp.id topic, c.pct cert, m.pct mastery
      from skill_topics tp
      left join skill_certs c on c.user_id = p_uid and c.topic = tp.id and c.taken_at > now() - interval '365 days'
      left join topic_mastery m on m.user_id = p_uid and m.topic = tp.id
      where lower(tp.name) = lower(sk.s) or lower(tp.id) = lower(sk.s) or lower(tp.name) like lower(sk.s) || ' %'
         or exists (select 1 from unnest(tp.stacks) st where lower(st) = lower(sk.s))
      order by (lower(tp.name) = lower(sk.s) or lower(tp.id) = lower(sk.s)) desc, coalesce(c.pct, -1) desc, coalesce(m.pct, -1) desc, tp.sort
      limit 1) t on true
  ),
  scored as (
    select *, greatest(coalesce(cert, 0), coalesce(mastery, 0), case when in_stack then 60 else 0 end) score from per
  )
  select case when p_uid is null or not exists (select 1 from sk) then null else jsonb_build_object(
    -- A real fit score needs at least one certified skill; otherwise it's "unknown" (estimate kept for the breakdown).
    'score', case when exists (select 1 from scored where cert is not null and cert >= 70) then (select round(avg(score))::int from scored) end,
    'estimate', (select round(avg(score))::int from scored),
    'verified', exists (select 1 from scored where cert is not null and cert >= 70),
    'skills', (select jsonb_agg(jsonb_build_object(
        'skill', s, 'score', score, 'topic', topic,
        'source', case when coalesce(cert, -1) >= greatest(coalesce(mastery, 0), case when in_stack then 60 else 0 end) and cert is not null then 'cert'
                       when coalesce(mastery, -1) >= case when in_stack then 60 else 0 end and mastery is not null then 'practice'
                       when in_stack then 'stack' end) order by score, s) from scored)) end
$$;

create or replace function public._study_person(p_me text, p_them text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me profiles; mp study_prefs; o profiles; op study_prefs;
  my_topics text[]; their_topics text[]; my_slots text[]; their_slots text[];
  shared_t text[]; shared_s text[]; score int; same_col boolean; chose_me boolean; i_chose boolean;
begin
  select * into me from profiles where id = p_me;
  select * into mp from study_prefs where user_id = p_me;
  select * into o from profiles where id = p_them;
  select * into op from study_prefs where user_id = p_them;
  my_topics := coalesce(nullif(mp.topics, '{}'), coalesce(me.weak_topics, '{}') || coalesce(me.strengths, '{}') || coalesce(me.stack, '{}'));
  their_topics := coalesce(nullif(op.topics, '{}'), coalesce(o.weak_topics, '{}') || coalesce(o.strengths, '{}') || coalesce(o.stack, '{}'));
  my_slots := coalesce(mp.slots, '{}');
  their_slots := coalesce(op.slots, '{}');
  select coalesce(array_agg(distinct t), '{}') into shared_t from unnest(their_topics) t where lower(t) = any (select lower(x) from unnest(my_topics) x);
  select coalesce(array_agg(distinct t), '{}') into shared_s from unnest(their_slots) t where t = any(my_slots);
  same_col := coalesce(o.college, '') <> '' and lower(o.college) = lower(coalesce(me.college, ''));
  chose_me := exists (select 1 from study_choices where user_id = p_them and target_id = p_me and status = 'pending' and created_at > now() - interval '7 days');
  i_chose := exists (select 1 from study_choices where user_id = p_me and target_id = p_them and status = 'pending' and created_at > now() - interval '7 days');
  score := coalesce(array_length(shared_t, 1), 0) * 4 + coalesce(array_length(shared_s, 1), 0) * 2
    + (case when op.goal is not null and op.goal = mp.goal then 6 when coalesce(o.goal, '') <> '' and o.goal = me.goal then 3 else 0 end)
    + (select least(count(*), 3)::int from unnest(coalesce(o.stack, '{}')) t where t = any(coalesce(me.stack, '{}')))
    + (case when op.level is not null and op.level = mp.level then 2 when o.skill_level is not null and o.skill_level = me.skill_level then 1 else 0 end)
    + (case when same_col then 3 else 0 end)
    + (case when op.user_id is not null then 2 else 0 end)
    + (case when chose_me then 20 else 0 end)
    -- Verified (certified Skill Check) members rank higher, more so when certified in a topic you share.
    + (case when exists (select 1 from skill_certs c where c.user_id = p_them and c.pct >= 70 and c.taken_at > now() - interval '365 days') then 4 else 0 end)
    + (select least(count(*), 2)::int * 3 from skill_certs c join skill_topics tp on tp.id = c.topic
        where c.user_id = p_them and c.pct >= 70 and (lower(tp.name) = any (select lower(x) from unnest(my_topics) x) or lower(tp.id) = any (select lower(x) from unnest(my_topics) x)));
  return jsonb_build_object(
    'id', o.id, 'name', o.name, 'username', o.username, 'college', case when coalesce(o.show_college, true) then o.college else null end,
    'goal', coalesce(op.goal, mp.goal, 'dsa'), 'topics', to_jsonb(their_topics[1:6]), 'level', coalesce(op.level, 'intermediate'),
    'slots', to_jsonb(their_slots), 'languages', to_jsonb(coalesce(op.languages, '{}')), 'note', coalesce(nullif(op.note, ''), left(coalesce(o.bio, ''), 140)),
    'stack', to_jsonb(coalesce(o.stack, '{}')), 'score', score, 'shared_topics', to_jsonb(shared_t), 'shared_slots', to_jsonb(shared_s),
    'same_college', same_col, 'same_goal', op.goal is not null and op.goal = mp.goal, 'chose_me', chose_me, 'i_chose', i_chose,
    'has_prefs', op.user_id is not null,
    'verified', exists (select 1 from skill_certs c where c.user_id = p_them and c.pct >= 70 and c.taken_at > now() - interval '365 days'));
end $$;

create or replace function public.mentor_leaderboard(p_topic text default null, p_limit int default 50) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with stats as (
    select mentor_id, avg(stars)::numeric a, count(*) n from mentor_ratings_counted group by mentor_id
  ), prior as (
    select coalesce(avg(stars)::numeric, 4.0) m from mentor_ratings_counted
  ), people as (
    select p.id, coalesce(nullif(p.name, ''), p.username) name, p.username, p.mentor_status, p.college
    from profiles p
    where not p.banned and (p.mentor_status in ('mentor', 'submentor') or exists (select 1 from stats s where s.mentor_id = p.id)
          or exists (select 1 from skill_certs c where c.user_id = p.id and c.pct >= 70 and c.taken_at > now() - interval '365 days'))
      and (p_topic is null or exists (select 1 from skill_certs c where c.user_id = p.id and c.topic = p_topic and c.pct >= 70))
      and not exists (select 1 from blocks b where (b.blocker_id = auth.uid()::text and b.blocked_id = p.id) or (b.blocker_id = p.id and b.blocked_id = auth.uid()::text))
  )
  select coalesce(jsonb_agg(r order by (r->>'score')::numeric desc, (r->>'count')::int desc, r->>'name'), '[]') from (
    select jsonb_build_object('id', pe.id, 'name', pe.name, 'username', pe.username, 'role', pe.mentor_status, 'college', pe.college,
      'avg', round(coalesce(s.a, 0), 2), 'count', coalesce(s.n, 0),
      'score', round(((5 * (select m from prior)) + coalesce(s.a * s.n, 0)) / (5 + coalesce(s.n, 0)), 3),
      'taught', (select count(*) from classes cl where cl.host_id = pe.id and not cl.peer and cl.starts_at < now())
              + (select count(*) from mentor_slots ms where ms.mentor_id = pe.id and ms.status = 'booked' and ms.starts_at < now()),
      'open_slots', (select count(*) from mentor_slots ms where ms.mentor_id = pe.id and ms.status = 'open' and ms.starts_at > now()),
      'certs', coalesce((select jsonb_agg(jsonb_build_object('topic', c.topic, 'name', t.name, 'pct', case when public._scores_visible(pe.id) then c.pct end) order by c.pct desc)
                         from skill_certs c join skill_topics t on t.id = c.topic
                         where c.user_id = pe.id and c.pct >= 70 and c.taken_at > now() - interval '365 days'), '[]')) r
    from people pe left join stats s on s.mentor_id = pe.id
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
  ) t
$$;

create or replace function public.pod_mentor_state(p_pod text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'mentor_id', lp.mentor_id, 'acting', lp.mentor_acting,
    'mentor_pct', case when public._scores_visible(lp.mentor_id) then public._cert_pct(lp.mentor_id, lp.topic) end,
    'verified_pod', lp.verified_at is not null,
    'members', (select count(*) from learning_members m where m.pod_id = lp.id),
    'verified', (select count(*) from learning_members m join skill_certs c on c.user_id = m.user_id and c.topic = lp.topic
                 where m.pod_id = lp.id and c.pct >= 70 and c.taken_at > now() - interval '365 days'),
    'my_pct', public._cert_pct(auth.uid()::text, lp.topic),
    'offer', exists (select 1 from pod_mentor_offers o where o.pod_id = lp.id and o.user_id = auth.uid()::text and o.status = 'pending'))
  from learning_pods lp where lp.id = p_pod
    and (exists (select 1 from learning_members m where m.pod_id = lp.id and m.user_id = auth.uid()::text) or lp.visibility = 'public')
$$;

revoke execute on function public._scores_visible(text), public._check_verified_pod(text), public._verified_shoutout(text, text) from public, anon, authenticated;
