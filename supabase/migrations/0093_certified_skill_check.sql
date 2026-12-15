-- Certified Skill Check + role practice foundations (2026-12-16).
-- Skill Check used to be written by the AI for every attempt (and partly AI-graded), so two members could get tests of
-- very different difficulty, and mentor seats depended on it. Now:
--  * skill_bank: a fixed, verified multiple-choice bank per topic (easy / medium / hard), generated once offline and
--    double-checked (scripts/gen-skill-bank.mjs). Never readable by clients.
--  * A Skill Check draws 20 questions with the same difficulty mix every time (30% easy, 40% medium, 30% hard), unseen
--    questions first, shuffled. Graded exactly (no AI); harder questions are worth more (1/2/3 points).
--  * The result is stored per topic in skill_certs. Roles come from certificates:
--      sub-mentor: certified 70%+ on the topic;  mentor: certified 85%+ on the topic and 300+ Rep.
--    (Certificates count for 12 months. Existing mentors and sub-mentors keep their seats.)
--  * Questions answered correctly by almost everyone (over 92% after 30 attempts) are retired automatically: they've
--    probably been shared.
--  * topic_mastery: a running per-topic score from every test (Skill Check, practice, role check) for the role
--    roadmap and skill tree; role_paths: the role a member is training for.
--  * 6 new topics for role tracks (customer engineering, product sense, statistics, data analytics, SRE, MLOps).

insert into public.skill_topics (id, name, stacks, category, sort) values
  ('customer_eng',   'Customer-facing engineering',        '{Node.js,Python}',            'Roles', 100),
  ('product_sense',  'Product sense and metrics',          '{}',                          'Roles', 101),
  ('statistics',     'Statistics and A/B testing',         '{ML / AI,Python,Data Science}', 'Roles', 102),
  ('data_analytics', 'Data analysis and BI',               '{Data Science,Python}',       'Roles', 103),
  ('sre',            'Reliability and incident response',  '{DevOps}',                    'Roles', 104),
  ('mlops',          'MLOps and model deployment',         '{ML / AI,Python,DevOps}',     'Roles', 105)
on conflict (id) do update set name = excluded.name, stacks = excluded.stacks, category = excluded.category, sort = excluded.sort;

alter table public.assess_sessions drop constraint if exists assess_sessions_mode_check;
alter table public.assess_sessions add constraint assess_sessions_mode_check check (mode in ('skill', 'practice', 'role'));
alter table public.assess_sessions drop constraint if exists assess_sessions_source_check;
alter table public.assess_sessions add constraint assess_sessions_source_check check (source in ('ai', 'bank', 'mixed', 'cert'));

create table if not exists public.skill_bank (
  id          text primary key,                 -- md5 of prompt + code
  topic       text not null references public.skill_topics(id) on delete cascade,
  difficulty  text not null check (difficulty in ('easy', 'medium', 'hard')),
  subtopic    text not null default '',
  prompt      text not null,
  code        text not null default '',
  options     jsonb not null,
  answer      int not null check (answer between 0 and 3),
  explanation text not null default '',
  status      text not null default 'active' check (status in ('active', 'retired')),
  shown       int not null default 0,
  correct     int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists skill_bank_draw_idx on public.skill_bank (topic, difficulty) where status = 'active';
alter table public.skill_bank enable row level security;   -- no policies: service and SECURITY DEFINER code only

create table if not exists public.skill_certs (
  user_id    text not null references public.profiles(id) on delete cascade,
  topic      text not null references public.skill_topics(id) on delete cascade,
  pct        int not null,
  best_pct   int not null,
  session_id uuid,
  taken_at   timestamptz not null default now(),
  primary key (user_id, topic)
);
alter table public.skill_certs enable row level security;
drop policy if exists skill_certs_read on public.skill_certs;
create policy skill_certs_read on public.skill_certs for select to authenticated using (true);  -- shown on profiles, like badges

create table if not exists public.topic_mastery (
  user_id    text not null references public.profiles(id) on delete cascade,
  topic      text not null references public.skill_topics(id) on delete cascade,
  pct        int not null,
  last_pct   int not null,
  attempts   int not null default 1,
  updated_at timestamptz not null default now(),
  primary key (user_id, topic)
);
alter table public.topic_mastery enable row level security;
drop policy if exists topic_mastery_own on public.topic_mastery;
create policy topic_mastery_own on public.topic_mastery for select to authenticated using (user_id = (select auth.uid())::text);

create table if not exists public.role_paths (
  user_id    text primary key references public.profiles(id) on delete cascade,
  role_id    text not null check (length(role_id) between 2 and 40),
  started_at timestamptz not null default now()
);
alter table public.role_paths enable row level security;
drop policy if exists role_paths_own on public.role_paths;
create policy role_paths_own on public.role_paths for select to authenticated using (user_id = (select auth.uid())::text);

/** Pick (or switch) the role you're training for. */
create or replace function public.set_role_path(p_role text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_role is null or p_role !~ '^[a-z0-9_]{2,40}$' then raise exception 'Unknown role.' using errcode = 'P0001'; end if;
  insert into role_paths (user_id, role_id) values (uid, p_role)
    on conflict (user_id) do update set role_id = excluded.role_id, started_at = case when role_paths.role_id = excluded.role_id then role_paths.started_at else now() end;
end $$;
revoke execute on function public.set_role_path(text) from public, anon;
grant execute on function public.set_role_path(text) to authenticated;

create or replace function public._cert_pct(p_uid text, p_topic text) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select pct from skill_certs where user_id = p_uid and topic = p_topic and taken_at > now() - interval '365 days'
$$;

create or replace function public._mentor_eligible(p_uid text, p_topic text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from profiles p where p.id = p_uid and not p.banned and coalesce(p.suspended_until, now() - interval '1 second') < now()
    and p.rep >= 300 and coalesce(public._cert_pct(p_uid, p_topic), 0) >= 85)
$$;

create or replace function public._submentor_eligible(p_uid text, p_topic text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from profiles p where p.id = p_uid and not p.banned and coalesce(p.suspended_until, now() - interval '1 second') < now()
    and coalesce(public._cert_pct(p_uid, p_topic), 0) >= 70)
$$;

/**
 * Service only: draws a certified test. p_per_topic questions per topic with a 30/40/30 easy/medium/hard mix, questions
 * this member hasn't seen first, then random. Falls back across difficulties when one runs short.
 */
create or replace function public.skill_bank_draw(p_user text, p_topics text[], p_per_topic int[]) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare out jsonb := '[]'; i int; t text; n int; ne int; nh int; nm int; picked text[] := '{}'; got jsonb; seen text[];
begin
  select coalesce(array_agg(distinct q->>'bank_id'), '{}') into seen
    from assess_sessions a, jsonb_array_elements(a.questions) q where a.user_id = p_user and q ? 'bank_id';
  for i in 1 .. cardinality(p_topics) loop
    t := p_topics[i]; n := p_per_topic[i];
    ne := round(n * 0.3); nh := round(n * 0.3); nm := n - ne - nh;
    with want(d, k) as (values ('easy', ne), ('medium', nm), ('hard', nh)),
    ranked as (
      select b.*, row_number() over (partition by b.difficulty order by (b.id = any(seen)), random()) rn
      from skill_bank b where b.topic = t and b.status = 'active'
    )
    select coalesce(jsonb_agg(to_jsonb(r) - 'rn'), '[]'), coalesce(array_agg(r.id), '{}') into got, picked
      from ranked r join want w on w.d = r.difficulty where r.rn <= w.k;
    -- Top up from any difficulty when a level ran short.
    if jsonb_array_length(got) < n then
      got := got || coalesce((select jsonb_agg(to_jsonb(b)) from (
        select * from skill_bank b where b.topic = t and b.status = 'active' and not (b.id = any(picked))
        order by (b.id = any(seen)), random() limit n - jsonb_array_length(got)) b), '[]');
    end if;
    out := out || got;
  end loop;
  return out;
end $$;

/** Service only: how many active certified questions each topic has (the function falls back to AI when too few). */
create or replace function public.skill_bank_sizes(p_topics text[]) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_object_agg(t, (select count(*) from skill_bank b where b.topic = t and b.status = 'active')), '{}')
  from unnest(p_topics) t
$$;

create or replace function public.assess_begin(p_user text, p_mode text, p_topics text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me profiles; s assess_sessions; n int; recent jsonb;
begin
  select * into me from profiles where id = p_user;
  if me.id is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if me.banned or me.suspended_until > now() then raise exception 'Your account can''t take tests right now.' using errcode = 'P0001'; end if;
  if p_mode not in ('skill', 'practice', 'role') then raise exception 'Unknown test type.' using errcode = 'P0001'; end if;
  if p_mode = 'role' then
    if cardinality(coalesce(p_topics, '{}')) not between 2 and 8 then raise exception 'A role check covers two to eight topics.' using errcode = 'P0001'; end if;
  elsif cardinality(coalesce(p_topics, '{}')) not between 1 and 3 then
    raise exception 'Pick one to three topics.' using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(p_topics) t where not exists (select 1 from skill_topics where id = t)) then
    raise exception 'Unknown topic.' using errcode = 'P0001';
  end if;
  update assess_sessions set finished_at = now(), result = jsonb_build_object('expired', true)
    where user_id = p_user and finished_at is null and started_at + make_interval(secs => time_limit_s + 120) < now();
  select * into s from assess_sessions where user_id = p_user and finished_at is null and mode = p_mode order by started_at desc limit 1;
  if s.id is not null then return jsonb_build_object('resume', public._assess_payload(s)); end if;
  if p_mode = 'skill' and not me.is_admin and me.last_skill_check is not null and me.last_skill_check > now() - interval '14 days' then
    raise exception 'You can retake the Skill Check on %. Practice tests are open any time.', to_char(me.last_skill_check + interval '14 days', 'DD Mon')
      using errcode = 'P0001';
  end if;
  select count(*) into n from assess_sessions where user_id = p_user and started_at > now() - interval '1 day';
  if n >= 8 and not me.is_admin then raise exception 'That''s 8 tests today. Come back tomorrow.' using errcode = 'P0001'; end if;
  select coalesce(jsonb_agg(left(q->>'prompt', 140)), '[]') into recent from (
    select q from assess_sessions a, jsonb_array_elements(a.questions) q
    where a.user_id = p_user and a.topics && p_topics order by a.started_at desc limit 80) x;
  return jsonb_build_object('topics', (select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by sort) from skill_topics where id = any(p_topics)),
    'avoid', recent, 'level', me.skill_level, 'experience', me.experience);
end $$;

/**
 * Service only: records the graded result.
 *  - Every test updates topic_mastery (running average) and the bank's per-question stats.
 *  - A Skill Check also sets level, strengths and weak topics, seats the member in a Pod per topic, and, when it came
 *    from the certified bank, writes a certificate per topic.
 */
create or replace function public.assess_finish(p_user text, p_session uuid, p_answers jsonb, p_result jsonb, p_score numeric, p_level text,
  p_strong text[], p_weak text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s assess_sessions; pods jsonb := '[]'; t text; lp text; tp jsonb; q jsonb; it jsonb;
begin
  select * into s from assess_sessions where id = p_session and user_id = p_user for update;
  if s.id is null or s.finished_at is not null then raise exception 'This test is already submitted.' using errcode = 'P0001'; end if;
  update assess_sessions set finished_at = now(), answers = p_answers, result = p_result, score = p_score, level = p_level where id = s.id;

  for tp in select * from jsonb_array_elements(coalesce(p_result->'topics', '[]')) loop
    insert into topic_mastery (user_id, topic, pct, last_pct)
      values (p_user, tp->>'topic', (tp->>'pct')::int, (tp->>'pct')::int)
      on conflict (user_id, topic) do update set pct = round((topic_mastery.pct + excluded.pct) / 2.0)::int,
        last_pct = excluded.last_pct, attempts = topic_mastery.attempts + 1, updated_at = now();
  end loop;

  -- Bank stats + automatic retirement of questions that almost everyone gets right.
  for q in select * from jsonb_array_elements(s.questions) where value ? 'bank_id' loop
    select x into it from jsonb_array_elements(coalesce(p_result->'items', '[]')) x where x->>'id' = q->>'id' limit 1;
    update skill_bank set shown = shown + 1, correct = correct + case when coalesce((it->>'correct')::boolean, false) then 1 else 0 end
      where id = q->>'bank_id';
  end loop;
  update skill_bank set status = 'retired' where status = 'active' and shown >= 30 and correct::numeric / shown > 0.92
    and id in (select qq->>'bank_id' from jsonb_array_elements(s.questions) qq where qq ? 'bank_id');

  if s.mode = 'skill' then
    update profiles set skill_level = p_level,
      skill_stack = (select name from skill_topics where id = s.topics[1]),
      strengths = (select array(select distinct x from unnest(coalesce(strengths, '{}') || p_strong) x where not x = any(p_weak))),
      weak_topics = (select array(select distinct x from unnest(coalesce(weak_topics, '{}') || p_weak) x where not x = any(p_strong))),
      last_skill_check = now(),
      badges = case when 'Skill Check' = any(badges) then badges else badges || 'Skill Check'::text end
    where id = p_user;
    if s.source = 'cert' then
      for tp in select * from jsonb_array_elements(coalesce(p_result->'topics', '[]')) loop
        insert into skill_certs (user_id, topic, pct, best_pct, session_id)
          values (p_user, tp->>'topic', (tp->>'pct')::int, (tp->>'pct')::int, s.id)
          on conflict (user_id, topic) do update set pct = excluded.pct, best_pct = greatest(skill_certs.best_pct, excluded.pct),
            session_id = excluded.session_id, taken_at = now();
      end loop;
    end if;
    foreach t in array s.topics loop
      lp := public._assign_topic_pod(p_user, t);
      pods := pods || jsonb_build_object('topic', t, 'pod_id', lp);
    end loop;
  end if;
  return jsonb_build_object('pods', pods, 'mode', s.mode);
end $$;

CREATE OR REPLACE FUNCTION public.offer_mentor(p_topics text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid text := auth.uid()::text; p profiles; t text; lp text; v_role text; out jsonb := '[]'; eligible boolean;
begin
  select * into p from profiles where id = uid;
  if p.id is null then raise exception 'Sign in first.'; end if;
  -- Mentor standing: 300+ Rep and at least one certified topic at 85%+ (certified Skill Check, 0093).
  eligible := p.rep >= 300 and exists (select 1 from skill_certs c where c.user_id = uid and c.pct >= 85 and c.taken_at > now() - interval '365 days');
  update profiles set mentor_status = case when eligible then 'mentor' when mentor_status = 'none' then 'offered' else mentor_status end where id = uid;
  foreach t in array coalesce(p_topics, '{}') loop
    if not exists (select 1 from skill_topics where id = t) then continue; end if;
    insert into mentor_offers (user_id, topic) values (uid, t) on conflict do nothing;
    v_role := case when public._mentor_eligible(uid, t) then 'mentor' when public._submentor_eligible(uid, t) then 'submentor' else null end;
    lp := null;
    if v_role = 'mentor' then
      select id into lp from learning_pods where topic = t and visibility = 'public' and mentor_id is null order by letter limit 1;
      if lp is null and not exists (select 1 from learning_pods where topic = t and visibility = 'public') then lp := public._open_learning_pod(t); end if;
    elsif v_role = 'submentor' then
      select l.id into lp from learning_pods l where l.topic = t and l.visibility = 'public'
        and (select count(*) from learning_members m where m.pod_id = l.id and m.role = 'submentor') < 2 order by l.letter limit 1;
    end if;
    if lp is not null and v_role is not null and not exists (select 1 from learning_members where pod_id = lp and user_id = uid and role in ('mentor', 'submentor')) then
      perform public._staff(lp, uid, v_role);
    end if;
    out := out || jsonb_build_array(jsonb_build_object('topic', t, 'role', coalesce(v_role, 'offered'), 'pod_id', lp));
  end loop;
  if eligible then update profiles set title = coalesce(nullif(title, ''), 'Mentor') where id = uid; end if;
  return out;
end $function$;

CREATE OR REPLACE FUNCTION public._open_learning_pod(p_topic text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare tname text; n int := 0; v_letter text; cid text; lp text;
begin
  select name into tname from skill_topics where id = p_topic;
  if tname is null then raise exception 'Unknown topic.' using errcode = 'P0001'; end if;
  loop   -- first free letter: A..Z, then A2, B2...
    v_letter := chr(65 + (n % 26)) || case when n >= 26 then (n / 26 + 1)::text else '' end;
    exit when not exists (select 1 from learning_pods l where l.topic = p_topic and l.letter = v_letter);
    n := n + 1;
  end loop;
  insert into conversations (kind, title, emoji, description, group_key, max_size, streak, best_streak, last_active_date)
    values ('learning', tname || ' · Pod ' || v_letter, '', 'Learning Pod for ' || tname || '. A class of up to 50 active learners: weekly tasks, quizzes, live classes.',
            'learning:' || p_topic || ':' || v_letter, 200, 1, 1, current_date)
    returning id into cid;
  insert into learning_pods (topic, letter, conversation_id, max_learners) values (p_topic, v_letter, cid, 150) returning id into lp;
  insert into messages (conversation_id, sender_id, type, body)
    values (cid, 'system', 'system', tname || ' · Pod ' || v_letter || ' is open.');
  perform public._fill_mentor(lp);
  perform public._staff(lp, x.user_id, 'submentor') from (
    select o.user_id from mentor_offers o join profiles p on p.id = o.user_id
    where o.topic = p_topic and public._submentor_eligible(o.user_id, p_topic) and not p.banned
      and not exists (select 1 from learning_members m where m.pod_id = lp and m.user_id = o.user_id)
    order by p.rep desc limit 4) x;
  return lp;
end $function$;

-- Service-only / internal helpers (see 0088/0089).
revoke execute on function public.skill_bank_draw(text, text[], int[]) from public, anon, authenticated;
revoke execute on function public.skill_bank_sizes(text[]) from public, anon, authenticated;
revoke execute on function public._cert_pct(text, text) from public, anon, authenticated;
revoke execute on function public._mentor_eligible(text, text) from public, anon, authenticated;
revoke execute on function public._submentor_eligible(text, text) from public, anon, authenticated;
revoke execute on function public.assess_begin(text, text, text[]) from public, anon, authenticated;
revoke execute on function public.assess_finish(text, uuid, jsonb, jsonb, numeric, text, text[], text[]) from public, anon, authenticated;
grant execute on function public.skill_bank_draw(text, text[], int[]), public.skill_bank_sizes(text[]),
  public.assess_begin(text, text, text[]), public.assess_finish(text, uuid, jsonb, jsonb, numeric, text, text[], text[]) to service_role;
