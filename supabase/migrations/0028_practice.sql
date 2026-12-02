-- 0028: Practice hub. Topic-wise focused tests (10 questions, 15 minutes) scored on the server.
-- Questions (with their answers) are never readable by clients: members only get them through start_test, without answers,
-- and see the correct answers + explanations only after submit_test. 'pending' is for future AI-generated questions that
-- an admin has to approve ('live') before members ever see them. Idempotent.

-- ---------------------------------------------------------------- question bank
create table if not exists public.practice_questions (
  id          text primary key,
  topic       text not null,
  difficulty  text not null check (difficulty in ('easy', 'medium', 'hard')),
  prompt      text not null,
  code        text not null default '',
  options     jsonb not null,
  answer      int  not null,
  explanation text not null default '',
  source      text not null default 'Shipyard',
  source_url  text,
  license     text,
  status      text not null default 'live' check (status in ('live', 'pending', 'retired')),
  created_by  text references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 8 and answer >= 0 and answer < jsonb_array_length(options))
);
create index if not exists practice_questions_topic_idx on public.practice_questions (topic, status, difficulty);
alter table public.practice_questions enable row level security;
-- Admins manage the bank (approve pending questions). Members have no policy: they read nothing directly.
drop policy if exists practice_q_admin on public.practice_questions;
create policy practice_q_admin on public.practice_questions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.practice_questions from anon;

-- ---------------------------------------------------------------- tests
create table if not exists public.practice_tests (
  id           uuid primary key default gen_random_uuid(),
  user_id      text not null references public.profiles(id) on delete cascade,
  topic        text not null,
  difficulty   text not null default 'any' check (difficulty in ('any', 'easy', 'medium', 'hard')),
  question_ids text[] not null,
  seconds      int not null default 900,
  started_at   timestamptz not null default now(),
  deadline     timestamptz not null,
  finished_at  timestamptz,
  answers      jsonb,
  correct      int,
  total        int,
  rep_awarded  int not null default 0
);
create index if not exists practice_tests_user_idx on public.practice_tests (user_id, finished_at desc);
create index if not exists practice_tests_topic_idx on public.practice_tests (topic) where finished_at is not null;
alter table public.practice_tests enable row level security;
drop policy if exists practice_tests_own on public.practice_tests;
create policy practice_tests_own on public.practice_tests for select to authenticated using (user_id = auth.uid()::text);
revoke all on public.practice_tests from anon;
revoke insert, update, delete on public.practice_tests from authenticated;

-- ---------------------------------------------------------------- helpers
-- The questions of a test as the client sees them: no answers, no explanations, no source.
create or replace function public._practice_payload(p_test uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t practice_tests; qs jsonb;
begin
  select * into t from practice_tests where id = p_test;
  select jsonb_agg(jsonb_build_object('id', q.id, 'topic', q.topic, 'difficulty', q.difficulty, 'prompt', q.prompt, 'code', q.code, 'options', q.options) order by u.ord)
    into qs from unnest(t.question_ids) with ordinality u(id, ord) join practice_questions q on q.id = u.id;
  return jsonb_build_object('test_id', t.id, 'topic', t.topic, 'difficulty', t.difficulty, 'seconds', t.seconds,
    'started_at', t.started_at, 'deadline', t.deadline, 'questions', coalesce(qs, '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------- start
-- 10 live questions you have not seen in a finished test, from the topic (and difficulty, topped up from other levels if
-- the topic is thin). An unfinished, unexpired test for the same topic and difficulty is resumed instead of restarted.
create or replace function public.start_test(p_topic text, p_difficulty text default 'any') returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; diff text := lower(coalesce(nullif(p_difficulty, ''), 'any')); qids text[]; tid uuid;
begin
  if uid is null then raise exception 'Sign in to take a practice test.' using errcode = 'P0001'; end if;
  if diff not in ('any', 'easy', 'medium', 'hard') then raise exception 'Pick easy, medium, hard or any difficulty.' using errcode = 'P0001'; end if;
  select id into tid from practice_tests
    where user_id = uid and topic = p_topic and difficulty = diff and finished_at is null and deadline > now()
    order by started_at desc limit 1;
  if tid is not null then return public._practice_payload(tid); end if;

  select array_agg(id order by random()) into qids from (
    select q.id from practice_questions q
    where q.topic = p_topic and q.status = 'live'
    order by (diff <> 'any' and q.difficulty = diff) desc,
             exists (select 1 from practice_tests t where t.user_id = uid and t.finished_at is not null and q.id = any(t.question_ids)) asc,
             random()
    limit 10
  ) x;
  if qids is null or cardinality(qids) < 5 then raise exception 'Not enough questions for this topic yet.' using errcode = 'P0001'; end if;
  insert into practice_tests (user_id, topic, difficulty, question_ids, seconds, deadline)
    values (uid, p_topic, diff, qids, 900, now() + interval '900 seconds') returning id into tid;
  return public._practice_payload(tid);
end $$;

-- ---------------------------------------------------------------- submit
create or replace function public.submit_test(p_test uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; t practice_tests; ans jsonb := coalesce(p_answers, '{}'::jsonb);
  v_correct int; v_total int; res jsonb; pts int := 0; used int; secs int;
begin
  if jsonb_typeof(ans) <> 'object' then raise exception 'Answers must be an object of question id to option index.' using errcode = 'P0001'; end if;
  select * into t from practice_tests where id = p_test and user_id = uid for update;
  if t.id is null then raise exception 'Test not found.' using errcode = 'P0001'; end if;
  if t.finished_at is not null then raise exception 'This test is already submitted.' using errcode = 'P0001'; end if;
  if now() > t.deadline + interval '30 seconds' then raise exception 'Time is up. This test can no longer be submitted.' using errcode = 'P0001'; end if;

  with g as (
    select u.ord, q.id, q.answer, q.explanation, q.source, q.source_url, q.license,
           case when jsonb_typeof(ans -> q.id) = 'number' then (ans ->> q.id)::numeric::int end as chosen
    from unnest(t.question_ids) with ordinality u(id, ord) join practice_questions q on q.id = u.id
  )
  select count(*)::int, (count(*) filter (where chosen = answer))::int,
         jsonb_agg(jsonb_build_object('id', id, 'chosen', chosen, 'answer', answer, 'ok', chosen is not distinct from answer and chosen is not null,
           'explanation', explanation, 'source', source, 'source_url', source_url, 'license', license) order by ord)
    into v_total, v_correct, res from g;

  select coalesce(sum(points), 0) into used from rep_events where user_id = uid and action = 'Practice test' and created_at > now() - interval '1 day';
  pts := greatest(0, least(30 - used, v_correct + case when v_total > 0 and v_correct * 10 >= v_total * 9 then 5 else 0 end));
  update practice_tests set answers = ans, correct = v_correct, total = v_total, finished_at = now(), rep_awarded = pts where id = t.id;
  if pts > 0 and to_regprocedure('public.add_rep(text,text,integer,text)') is not null then
    perform public.add_rep(uid, 'Practice test', pts, t.id::text);
  end if;
  secs := greatest(0, extract(epoch from now() - t.started_at)::int);
  return jsonb_build_object('test_id', t.id, 'topic', t.topic, 'difficulty', t.difficulty, 'score', v_correct, 'total', v_total,
    'percent', case when v_total > 0 then round(v_correct * 100.0 / v_total) else 0 end, 'rep', pts, 'seconds_taken', secs, 'results', coalesce(res, '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------- stats, leaderboard, history
-- One row per topic with live questions: counts by difficulty plus my own record in it.
create or replace function public.practice_topics() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(row_to_json(x) order by x.total desc, x.topic), '[]'::jsonb) from (
    select q.topic,
      count(*)::int as total,
      (count(*) filter (where q.difficulty = 'easy'))::int as easy,
      (count(*) filter (where q.difficulty = 'medium'))::int as medium,
      (count(*) filter (where q.difficulty = 'hard'))::int as hard,
      coalesce(m.tests, 0)::int as my_tests,
      m.best_pct as my_best,
      m.avg_pct as my_avg
    from practice_questions q
    left join lateral (
      select count(*) as tests, max(round(t.correct * 100.0 / nullif(t.total, 0)))::int as best_pct, round(avg(t.correct * 100.0 / nullif(t.total, 0)))::int as avg_pct
      from practice_tests t where t.user_id = auth.uid()::text and t.topic = q.topic and t.finished_at is not null
    ) m on true
    where q.status = 'live'
    group by q.topic, m.tests, m.best_pct, m.avg_pct
  ) x
$$;

-- Top members in a topic: ranked by best score, then average, then number of tests.
create or replace function public.practice_leaderboard(p_topic text, p_limit int default 20) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(row_to_json(x) order by x.best_pct desc, x.avg_pct desc, x.tests desc, x.username), '[]'::jsonb) from (
    select p.id as user_id, p.username, p.name, count(*)::int as tests,
      max(round(t.correct * 100.0 / nullif(t.total, 0)))::int as best_pct,
      round(avg(t.correct * 100.0 / nullif(t.total, 0)))::int as avg_pct
    from practice_tests t join profiles p on p.id = t.user_id
    where t.topic = p_topic and t.finished_at is not null and t.total > 0
    group by p.id, p.username, p.name
    order by max(round(t.correct * 100.0 / nullif(t.total, 0))) desc, avg(t.correct * 100.0 / nullif(t.total, 0)) desc, count(*) desc, p.username
    limit greatest(1, least(coalesce(p_limit, 20), 100))
  ) x
$$;

create or replace function public.practice_history(p_limit int default 30) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(row_to_json(x) order by x.finished_at desc), '[]'::jsonb) from (
    select t.id as test_id, t.topic, t.difficulty, t.correct as score, t.total, t.rep_awarded as rep, t.finished_at,
      round(t.correct * 100.0 / nullif(t.total, 0))::int as percent
    from practice_tests t
    where t.user_id = auth.uid()::text and t.finished_at is not null
    order by t.finished_at desc limit greatest(1, least(coalesce(p_limit, 30), 100))
  ) x
$$;

-- ---------------------------------------------------------------- grants
revoke execute on function public._practice_payload(uuid) from public, anon, authenticated;
revoke execute on function public.start_test(text, text), public.submit_test(uuid, jsonb), public.practice_topics(),
  public.practice_leaderboard(text, int), public.practice_history(int) from public, anon;
grant execute on function public.start_test(text, text), public.submit_test(uuid, jsonb), public.practice_topics(),
  public.practice_leaderboard(text, int), public.practice_history(int) to authenticated;
