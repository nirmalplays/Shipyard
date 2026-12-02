-- 0027: Career tracks. Topic-wise growth paths (learn, task, project steps) built on free official resources that we link out to.
--   * Learn steps are marked done by the member. Task and project steps are SUBMITTED (a link) and reviewed.
--   * Reviewer routing: the mentor of the member's public Learning Pod for that topic, else an eligible mentor with the fewest
--     open reviews (reuses _mentor_eligible from 0016), else an admin. Nobody can review their own work.
--   * Approved task/project steps award Rep through add_rep (once per step); finishing a track awards a bonus once.
-- Idempotent. Curriculum rows are structural content (official docs and free courses), not user content.

-- ---------------------------------------------------------------- tables
create table if not exists public.career_tracks (
  id text primary key,
  topic text not null,                              -- skill_topics id where one exists, else a free-form slug
  related_topics text[] not null default '{}',      -- other skill_topics ids that count for mentor matching
  title text not null,
  summary text not null default '',
  level int not null default 1,                     -- order in the list (1 = start here)
  hours int not null default 0,                     -- rough effort estimate
  published boolean not null default true
);

create table if not exists public.track_steps (
  id uuid primary key default gen_random_uuid(),
  track_id text not null references public.career_tracks(id) on delete cascade,
  position int not null,
  title text not null,
  body text not null default '',
  kind text not null default 'learn' check (kind in ('learn', 'task', 'project')),
  resource_url text,
  resource_source text,                             -- credit shown next to the link, e.g. "react.dev"
  unique (track_id, position)
);

create table if not exists public.track_enrollments (
  user_id text not null references public.profiles(id) on delete cascade,
  track_id text not null references public.career_tracks(id) on delete cascade,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (user_id, track_id)
);

create table if not exists public.step_progress (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.profiles(id) on delete cascade,
  step_id uuid not null references public.track_steps(id) on delete cascade,
  status text not null check (status in ('done', 'submitted', 'approved', 'changes_requested')),
  submission_url text,
  submitted_at timestamptz,
  reviewer_id text references public.profiles(id) on delete set null,   -- who was asked to review
  reviewed_by text references public.profiles(id) on delete set null,   -- who actually decided
  reviewed_at timestamptz,
  feedback text,
  rep_awarded boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (user_id, step_id)
);
create index if not exists step_progress_reviewer on public.step_progress (reviewer_id, status);
create index if not exists track_steps_track on public.track_steps (track_id, position);

-- ---------------------------------------------------------------- RLS: read-only from the client, writes go through the RPCs
alter table public.career_tracks enable row level security;
alter table public.track_steps enable row level security;
alter table public.track_enrollments enable row level security;
alter table public.step_progress enable row level security;

drop policy if exists ct_read on public.career_tracks;
create policy ct_read on public.career_tracks for select to authenticated using (published);
drop policy if exists ts_read on public.track_steps;
create policy ts_read on public.track_steps for select to authenticated
  using (exists (select 1 from public.career_tracks t where t.id = track_id and t.published));
drop policy if exists te_read on public.track_enrollments;
create policy te_read on public.track_enrollments for select to authenticated using (user_id = auth.uid()::text);
drop policy if exists sp_read on public.step_progress;
create policy sp_read on public.step_progress for select to authenticated
  using (user_id = auth.uid()::text or reviewer_id = auth.uid()::text or public.is_admin());

revoke all on public.career_tracks, public.track_steps, public.track_enrollments, public.step_progress from anon;
revoke insert, update, delete, truncate on public.career_tracks, public.track_steps, public.track_enrollments, public.step_progress from authenticated;

-- ---------------------------------------------------------------- helpers
/** Picks and returns a reviewer for a submission (never the submitter), or null if nobody is available. */
create or replace function public._pick_reviewer(p_user text, p_track text) returns text
language plpgsql security definer set search_path = public as $$
declare t career_tracks; topics text[]; who text;
begin
  select * into t from career_tracks where id = p_track;
  if t.id is null then return null; end if;
  topics := array[t.topic] || t.related_topics;
  -- 1. the mentor of a public Pod the member learns this topic in
  select lp.mentor_id into who
    from learning_members m
    join learning_pods lp on lp.id = m.pod_id
    join profiles mp on mp.id = lp.mentor_id
    where m.user_id = p_user and lp.visibility = 'public' and lp.topic = any(topics)
      and lp.mentor_id is not null and lp.mentor_id <> p_user and not mp.banned
    order by (lp.topic = t.topic) desc, lp.letter
    limit 1;
  if who is not null then return who; end if;
  -- 2. an eligible mentor with the fewest open reviews
  select p.id into who from profiles p
    where p.id <> p_user and exists (select 1 from unnest(topics) x where public._mentor_eligible(p.id, x))
    order by (select count(*) from step_progress sp where sp.reviewer_id = p.id and sp.status = 'submitted'), p.rep desc
    limit 1;
  if who is not null then return who; end if;
  -- 3. an admin, so a submission is never stranded
  select p.id into who from profiles p
    where p.id <> p_user and p.is_admin and not p.banned
    order by (select count(*) from step_progress sp where sp.reviewer_id = p.id and sp.status = 'submitted'), p.created_at
    limit 1;
  return who;
end $$;

/** Marks the track finished (and pays the bonus once) when every step is done or approved. */
create or replace function public._check_track_done(p_user text, p_track text) returns void
language plpgsql security definer set search_path = public as $$
declare total int; got int; ttl text;
begin
  select count(*) into total from track_steps where track_id = p_track;
  select count(*) into got from step_progress sp join track_steps s on s.id = sp.step_id
    where sp.user_id = p_user and s.track_id = p_track and sp.status in ('done', 'approved');
  if total = 0 or got < total then return; end if;
  update track_enrollments set completed_at = now() where user_id = p_user and track_id = p_track and completed_at is null;
  if found then
    select title into ttl from career_tracks where id = p_track;
    perform public.add_rep(p_user, 'Finished a career track', 50, p_track);
    perform public.notify_user(p_user, 'graduation-cap', 'You finished the ' || ttl || ' track (+50 Rep). Nice work.', '/tracks/' || p_track);
  end if;
end $$;

-- ---------------------------------------------------------------- RPCs
create or replace function public.enroll_track(p_track text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from career_tracks where id = p_track and published) then raise exception 'Track not found.' using errcode = 'P0001'; end if;
  insert into track_enrollments (user_id, track_id) values (uid, p_track) on conflict do nothing;
  return jsonb_build_object('ok', true, 'track', p_track);
end $$;

create or replace function public.complete_step(p_step uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; s track_steps; cur text;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  select * into s from track_steps where id = p_step;
  if s.id is null then raise exception 'Step not found.' using errcode = 'P0001'; end if;
  if s.kind <> 'learn' then raise exception 'Submit your work for this step so a mentor can review it.' using errcode = 'P0001'; end if;
  if not exists (select 1 from track_enrollments where user_id = uid and track_id = s.track_id) then
    raise exception 'Start the track first.' using errcode = 'P0001';
  end if;
  select status into cur from step_progress where user_id = uid and step_id = p_step;
  if cur is null then
    insert into step_progress (user_id, step_id, status) values (uid, p_step, 'done');
  end if;
  perform public._check_track_done(uid, s.track_id);
  return jsonb_build_object('ok', true, 'status', coalesce(cur, 'done'));
end $$;

create or replace function public.submit_step(p_step uuid, p_url text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; s track_steps; url text := trim(coalesce(p_url, '')); cur text; who text; me profiles; pid uuid; ttl text;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  select * into me from profiles where id = uid;
  if me.banned or me.suspended_until > now() then raise exception 'Your account can''t submit work right now.' using errcode = 'P0001'; end if;
  select * into s from track_steps where id = p_step;
  if s.id is null then raise exception 'Step not found.' using errcode = 'P0001'; end if;
  if s.kind = 'learn' then raise exception 'This step is marked done, not submitted.' using errcode = 'P0001'; end if;
  if not exists (select 1 from track_enrollments where user_id = uid and track_id = s.track_id) then
    raise exception 'Start the track first.' using errcode = 'P0001';
  end if;
  if url !~* '^https?://[^\s]+\.[^\s]+$' or length(url) > 500 then
    raise exception 'Paste a link to your work (GitHub, a deployed site, a gist).' using errcode = 'P0001';
  end if;
  select status into cur from step_progress where user_id = uid and step_id = p_step;
  if cur in ('submitted', 'approved') then
    if cur = 'approved' then raise exception 'This step is already approved.' using errcode = 'P0001'; end if;
    raise exception 'Already submitted. A mentor is reviewing it.' using errcode = 'P0001';
  end if;
  who := public._pick_reviewer(uid, s.track_id);
  insert into step_progress (user_id, step_id, status, submission_url, submitted_at, reviewer_id, reviewed_by, reviewed_at, feedback, updated_at)
    values (uid, p_step, 'submitted', url, now(), who, null, null, null, now())
    on conflict (user_id, step_id) do update
      set status = 'submitted', submission_url = excluded.submission_url, submitted_at = now(), reviewer_id = excluded.reviewer_id,
          reviewed_by = null, reviewed_at = null, feedback = null, updated_at = now()
    returning id into pid;
  if who is not null then
    select title into ttl from career_tracks where id = s.track_id;
    perform public.notify_user(who, 'graduation-cap', me.name || ' submitted "' || s.title || '" (' || ttl || ') for your review.', '/tracks');
  end if;
  return jsonb_build_object('ok', true, 'progress_id', pid, 'reviewer_assigned', who is not null);
end $$;

create or replace function public.my_tracks() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid text := auth.uid()::text;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', t.id, 'topic', t.topic, 'title', t.title, 'summary', t.summary, 'level', t.level, 'hours', t.hours,
      'steps', (select count(*) from track_steps s where s.track_id = t.id),
      'done', (select count(*) from step_progress sp join track_steps s on s.id = sp.step_id
               where sp.user_id = uid and s.track_id = t.id and sp.status in ('done', 'approved')),
      'pending', (select count(*) from step_progress sp join track_steps s on s.id = sp.step_id
                  where sp.user_id = uid and s.track_id = t.id and sp.status = 'submitted'),
      'enrolled', e.user_id is not null,
      'completed', e.completed_at is not null) order by t.level, t.title)
    from career_tracks t left join track_enrollments e on e.track_id = t.id and e.user_id = uid
    where t.published), '[]'::jsonb);
end $$;

create or replace function public.track_detail(p_track text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid text := auth.uid()::text; t career_tracks;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  select * into t from career_tracks where id = p_track and published;
  if t.id is null then raise exception 'Track not found.' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'track', jsonb_build_object('id', t.id, 'topic', t.topic, 'title', t.title, 'summary', t.summary, 'level', t.level, 'hours', t.hours),
    'enrolled', exists (select 1 from track_enrollments where user_id = uid and track_id = p_track),
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'position', s.position, 'title', s.title, 'body', s.body, 'kind', s.kind,
        'resource_url', s.resource_url, 'resource_source', s.resource_source,
        'status', sp.status, 'submission_url', sp.submission_url, 'feedback', sp.feedback,
        'reviewer', case when sp.reviewer_id is null then null
                    else jsonb_build_object('id', r.id, 'name', r.name, 'username', r.username) end) order by s.position)
      from track_steps s
      left join step_progress sp on sp.step_id = s.id and sp.user_id = uid
      left join profiles r on r.id = coalesce(sp.reviewed_by, sp.reviewer_id)
      where s.track_id = p_track), '[]'::jsonb));
end $$;

create or replace function public.mentor_review_queue() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid text := auth.uid()::text; adm boolean;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  adm := coalesce(public.is_admin(), false);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'progress_id', sp.id, 'step_title', s.title, 'kind', s.kind, 'track_id', t.id, 'track_title', t.title,
      'submission_url', sp.submission_url, 'submitted_at', sp.submitted_at,
      'member', jsonb_build_object('id', u.id, 'name', u.name, 'username', u.username)) order by sp.submitted_at)
    from step_progress sp
    join track_steps s on s.id = sp.step_id
    join career_tracks t on t.id = s.track_id
    join profiles u on u.id = sp.user_id
    where sp.status = 'submitted' and sp.user_id <> uid
      and (sp.reviewer_id = uid or (adm and sp.reviewer_id is null))), '[]'::jsonb);
end $$;

create or replace function public.review_step(p_progress uuid, p_approve boolean, p_feedback text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; sp step_progress; s track_steps; fb text := nullif(trim(coalesce(p_feedback, '')), ''); pts int; ttl text;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  select * into sp from step_progress where id = p_progress for update;
  if sp.id is null then raise exception 'Submission not found.' using errcode = 'P0001'; end if;
  if sp.user_id = uid then raise exception 'You can''t review your own work.' using errcode = 'P0001'; end if;
  if sp.reviewer_id is distinct from uid and not (public.is_admin() and sp.reviewer_id is null) then
    raise exception 'This submission isn''t assigned to you.' using errcode = 'P0001';
  end if;
  if sp.status <> 'submitted' then raise exception 'This submission was already reviewed.' using errcode = 'P0001'; end if;
  if fb is not null and length(fb) > 1000 then raise exception 'Keep feedback under 1000 characters.' using errcode = 'P0001'; end if;
  if not p_approve and (fb is null or length(fb) < 5) then raise exception 'Tell them what to change (a sentence is enough).' using errcode = 'P0001'; end if;
  select * into s from track_steps where id = sp.step_id;
  select title into ttl from career_tracks where id = s.track_id;
  update step_progress set status = case when p_approve then 'approved' else 'changes_requested' end,
    reviewed_by = uid, reviewed_at = now(), feedback = fb, updated_at = now() where id = p_progress;
  if p_approve then
    if not sp.rep_awarded then
      pts := case s.kind when 'project' then 25 else 10 end;
      update step_progress set rep_awarded = true where id = p_progress;
      perform public.add_rep(sp.user_id, 'Career track step approved', pts, p_progress::text);
    end if;
    perform public.notify_user(sp.user_id, 'check', 'Approved: "' || s.title || '" in ' || ttl || '.' || coalesce(' "' || fb || '"', ''), '/tracks/' || s.track_id);
    perform public._check_track_done(sp.user_id, s.track_id);
  else
    perform public.notify_user(sp.user_id, 'graduation-cap', 'Changes requested on "' || s.title || '": ' || fb, '/tracks/' || s.track_id);
  end if;
  return jsonb_build_object('ok', true, 'approved', p_approve);
end $$;

-- ---------------------------------------------------------------- grants
revoke execute on function public._pick_reviewer(text, text), public._check_track_done(text, text) from public, anon, authenticated;
revoke execute on function public.enroll_track(text), public.complete_step(uuid), public.submit_step(uuid, text), public.my_tracks(),
  public.track_detail(text), public.mentor_review_queue(), public.review_step(uuid, boolean, text) from public, anon;
grant execute on function public.enroll_track(text), public.complete_step(uuid), public.submit_step(uuid, text), public.my_tracks(),
  public.track_detail(text), public.mentor_review_queue(), public.review_step(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------- curriculum (free official resources; we link out and credit the source)
insert into public.career_tracks (id, topic, related_topics, title, summary, level, hours) values
  ('js_react',  'react_hooks',   '{js_basics}',            'React',            'Components, state, effects and custom hooks, ending with a small app you ship. Follows the official react.dev curriculum.', 1, 40),
  ('python',    'python',        '{}',                     'Python',           'The official Python tutorial from syntax to classes and the standard library, with practice tasks and a CLI project.', 2, 35),
  ('java',      'java',          '{}',                     'Java',             'Core Java with Oracle''s official tutorials: OOP, collections, generics, lambdas and concurrency, ending in a CLI app.', 3, 50),
  ('cpp',       'cpp',           '{dsa_algo,dsa_arrays}',  'C++',              'Modern C++ from basics to the STL, RAII and templates, using learncpp.com and cppreference.', 4, 55),
  ('dsa',       'dsa_algo',      '{dsa_arrays}',           'Data Structures and Algorithms', 'Complexity, core data structures and the algorithm patterns interviews test, with free problem sets.', 5, 60),
  ('node',      'node_api',      '{async_js,js_basics}',   'Node.js and APIs', 'Node fundamentals, the event loop, building a REST API with Express and testing it.', 6, 35),
  ('sysdesign', 'system_design', '{node_api,sql,devops}',  'System Design',    'Scalability, storage, caching and reliability building blocks, then design a real system on paper.', 7, 40)
on conflict (id) do update set topic = excluded.topic, related_topics = excluded.related_topics, title = excluded.title,
  summary = excluded.summary, level = excluded.level, hours = excluded.hours;

insert into public.track_steps (track_id, position, title, body, kind, resource_url, resource_source) values
-- React
('js_react', 1,  'Quick start', 'Read the official Quick Start: components, JSX, props, state and events in one tour.', 'learn', 'https://react.dev/learn', 'react.dev'),
('js_react', 2,  'Tutorial: Tic-Tac-Toe', 'Build the official tic-tac-toe game. It teaches lifting state up and immutability.', 'learn', 'https://react.dev/learn/tutorial-tic-tac-toe', 'react.dev'),
('js_react', 3,  'Describing the UI', 'Components, JSX rules, passing props, conditional rendering and rendering lists.', 'learn', 'https://react.dev/learn/describing-the-ui', 'react.dev'),
('js_react', 4,  'Adding interactivity', 'Event handlers, the state hook, how state updates are queued and why you never mutate state.', 'learn', 'https://react.dev/learn/adding-interactivity', 'react.dev'),
('js_react', 5,  'Managing state', 'Reacting to input with state, choosing the state structure, sharing state, reducers and context.', 'learn', 'https://react.dev/learn/managing-state', 'react.dev'),
('js_react', 6,  'Thinking in React', 'Break a mockup into components, build a static version, then add state. Follow the five steps on a real design.', 'learn', 'https://react.dev/learn/thinking-in-react', 'react.dev'),
('js_react', 7,  'Task: filterable product list', 'Build a searchable, filterable list (products, notes or jobs) with a text input and a checkbox filter. Push it to GitHub and submit the repo link.', 'task', 'https://react.dev/learn/thinking-in-react', 'react.dev'),
('js_react', 8,  'Escape hatches: refs and effects', 'When to use refs, how effects synchronise with outside systems and how to clean them up.', 'learn', 'https://react.dev/learn/escape-hatches', 'react.dev'),
('js_react', 9,  'You might not need an effect', 'Learn which effects are unnecessary: derived state, resetting state, event logic and data fetching pitfalls.', 'learn', 'https://react.dev/learn/you-might-not-need-an-effect', 'react.dev'),
('js_react', 10, 'Reusing logic with custom hooks', 'Extract repeated logic into your own hooks and follow the naming rules.', 'learn', 'https://react.dev/learn/reusing-logic-with-custom-hooks', 'react.dev'),
('js_react', 11, 'Task: write two custom hooks', 'Write a useLocalStorage hook and a useDebouncedValue hook, use both in a small demo and submit the repo or a CodeSandbox link.', 'task', 'https://react.dev/reference/react/hooks', 'react.dev'),
('js_react', 12, 'Project: ship a small React app', 'Build and deploy an app of your choice (notes, expense tracker, quiz) with state, an effect that fetches data, and a custom hook. Submit the live URL or repo.', 'project', 'https://react.dev/learn/start-a-new-react-project', 'react.dev'),
-- Python
('python', 1,  'Using the Python interpreter', 'Install Python, run the interpreter and run a script.', 'learn', 'https://docs.python.org/3/tutorial/interpreter.html', 'docs.python.org'),
('python', 2,  'An informal introduction', 'Numbers, strings and lists used as a calculator.', 'learn', 'https://docs.python.org/3/tutorial/introduction.html', 'docs.python.org'),
('python', 3,  'More control flow tools', 'if, for, range, match, functions, default arguments and docstrings.', 'learn', 'https://docs.python.org/3/tutorial/controlflow.html', 'docs.python.org'),
('python', 4,  'Data structures', 'Lists, tuples, sets, dictionaries and comprehensions, and how to loop over them.', 'learn', 'https://docs.python.org/3/tutorial/datastructures.html', 'docs.python.org'),
('python', 5,  'Task: text statistics script', 'Write a script that reads a text file and prints the 10 most common words using a dict and sorting. Put it on GitHub or a gist and submit the link.', 'task', 'https://docs.python.org/3/tutorial/datastructures.html', 'docs.python.org'),
('python', 6,  'Modules', 'Importing, packages and the module search path.', 'learn', 'https://docs.python.org/3/tutorial/modules.html', 'docs.python.org'),
('python', 7,  'Input and output', 'Formatted strings, reading and writing files and the json module.', 'learn', 'https://docs.python.org/3/tutorial/inputoutput.html', 'docs.python.org'),
('python', 8,  'Errors and exceptions', 'try/except/finally, raising exceptions and defining your own.', 'learn', 'https://docs.python.org/3/tutorial/errors.html', 'docs.python.org'),
('python', 9,  'Classes', 'Classes, instances, inheritance and iterators.', 'learn', 'https://docs.python.org/3/tutorial/classes.html', 'docs.python.org'),
('python', 10, 'Virtual environments and packages', 'Create a venv and install packages with pip.', 'learn', 'https://docs.python.org/3/tutorial/venv.html', 'docs.python.org'),
('python', 11, 'Task: object-oriented expense tracker', 'Model an expense tracker with classes, save it to JSON, handle bad input with exceptions and add a README. Submit the repo.', 'task', 'https://docs.python.org/3/tutorial/classes.html', 'docs.python.org'),
('python', 12, 'Brief tour of the standard library', 'datetime, collections, pathlib, argparse, logging and unittest at a glance.', 'learn', 'https://docs.python.org/3/tutorial/stdlib.html', 'docs.python.org'),
('python', 13, 'Project: command-line tool', 'Build a CLI (argparse) such as a notes manager or log analyser, with tests using unittest and a README. Submit the repo.', 'project', 'https://docs.python.org/3/library/argparse.html', 'docs.python.org'),
-- Java
('java', 1,  'Getting started', 'Install the JDK and write, compile and run Hello World.', 'learn', 'https://docs.oracle.com/javase/tutorial/getStarted/index.html', 'docs.oracle.com'),
('java', 2,  'Language basics', 'Variables, operators, expressions, control flow and arrays.', 'learn', 'https://docs.oracle.com/javase/tutorial/java/nutsandbolts/index.html', 'docs.oracle.com'),
('java', 3,  'Classes and objects', 'Defining classes, constructors, methods, access control and static members.', 'learn', 'https://docs.oracle.com/javase/tutorial/java/javaOO/index.html', 'docs.oracle.com'),
('java', 4,  'Task: library system model', 'Model books, members and loans with classes and encapsulation. Include a main that exercises it. Submit the repo.', 'task', 'https://docs.oracle.com/javase/tutorial/java/javaOO/index.html', 'docs.oracle.com'),
('java', 5,  'Interfaces and inheritance', 'Interfaces, subclasses, overriding, abstract classes and polymorphism.', 'learn', 'https://docs.oracle.com/javase/tutorial/java/IandI/index.html', 'docs.oracle.com'),
('java', 6,  'Numbers and strings', 'Wrapper classes, String, StringBuilder and formatting.', 'learn', 'https://docs.oracle.com/javase/tutorial/java/data/index.html', 'docs.oracle.com'),
('java', 7,  'Exceptions', 'Checked and unchecked exceptions, try-with-resources and designing your own.', 'learn', 'https://docs.oracle.com/javase/tutorial/essential/exceptions/index.html', 'docs.oracle.com'),
('java', 8,  'Generics', 'Generic types and methods, bounded types and wildcards.', 'learn', 'https://docs.oracle.com/javase/tutorial/java/generics/index.html', 'docs.oracle.com'),
('java', 9,  'Collections', 'List, Set, Map, Queue and when to pick each, plus sorting with Comparator.', 'learn', 'https://docs.oracle.com/javase/tutorial/collections/index.html', 'docs.oracle.com'),
('java', 10, 'Task: word frequency counter', 'Read a text file, count word frequency with a HashMap and print the top 10 sorted. Submit the repo.', 'task', 'https://docs.oracle.com/javase/tutorial/collections/index.html', 'docs.oracle.com'),
('java', 11, 'Lambda expressions and streams', 'Lambdas, method references and aggregate operations on collections.', 'learn', 'https://docs.oracle.com/javase/tutorial/java/javaOO/lambdaexpressions.html', 'docs.oracle.com'),
('java', 12, 'Concurrency', 'Threads, synchronisation, executors and the concurrent collections.', 'learn', 'https://docs.oracle.com/javase/tutorial/essential/concurrency/index.html', 'docs.oracle.com'),
('java', 13, 'Project: console banking or inventory app', 'Build a menu-driven app with classes, interfaces, collections, exception handling and file persistence (java.nio). Submit the repo with a README.', 'project', 'https://docs.oracle.com/javase/tutorial/essential/io/index.html', 'docs.oracle.com'),
-- C++
('cpp', 1,  'Getting set up and C++ basics', 'Install a compiler and cover statements, variables, I/O, operators and functions in the first chapters.', 'learn', 'https://www.learncpp.com/', 'learncpp.com'),
('cpp', 2,  'Types, scope and control flow', 'Fundamental types, constants, scope, if/switch and loops. Read the matching chapters.', 'learn', 'https://www.learncpp.com/', 'learncpp.com'),
('cpp', 3,  'Task: number-guessing and calculator programs', 'Write a guessing game and a small calculator using functions and loops. Submit the repo or gist.', 'task', 'https://www.learncpp.com/', 'learncpp.com'),
('cpp', 4,  'Pointers, references and memory', 'Stack and heap, pointers, references and const correctness.', 'learn', 'https://www.learncpp.com/', 'learncpp.com'),
('cpp', 5,  'Classes and object lifetime', 'Constructors, destructors, member functions and RAII.', 'learn', 'https://en.cppreference.com/w/cpp/language/classes', 'cppreference.com'),
('cpp', 6,  'Smart pointers', 'unique_ptr, shared_ptr and weak_ptr, and why raw owning pointers are avoided.', 'learn', 'https://en.cppreference.com/w/cpp/memory', 'cppreference.com'),
('cpp', 7,  'Task: resource-owning class', 'Write a class that owns a dynamic array or file handle using RAII (rule of five or smart pointers). Submit the repo.', 'task', 'https://en.cppreference.com/w/cpp/language/raii', 'cppreference.com'),
('cpp', 8,  'Strings and I/O streams', 'std::string, string_view and file streams.', 'learn', 'https://en.cppreference.com/w/cpp/string', 'cppreference.com'),
('cpp', 9,  'The STL containers', 'vector, map, unordered_map, set and the complexity of each operation.', 'learn', 'https://en.cppreference.com/w/cpp/container', 'cppreference.com'),
('cpp', 10, 'STL algorithms and lambdas', 'sort, find, transform, accumulate and writing lambdas for them.', 'learn', 'https://en.cppreference.com/w/cpp/algorithm', 'cppreference.com'),
('cpp', 11, 'Templates', 'Function and class templates and the basics of type deduction.', 'learn', 'https://en.cppreference.com/w/cpp/language/templates', 'cppreference.com'),
('cpp', 12, 'C++ Core Guidelines', 'Skim the Core Guidelines philosophy and interface sections so your code follows modern practice.', 'learn', 'https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines', 'isocpp.github.io'),
('cpp', 13, 'Project: inventory or text-adventure engine', 'Build a multi-file program with classes, STL containers, file save/load and a CMake or Makefile build. Submit the repo.', 'project', 'https://isocpp.org/get-started', 'isocpp.org'),
-- DSA
('dsa', 1,  'The roadmap', 'Skim the Data Structures and Algorithms roadmap to see the whole map before you dig in.', 'learn', 'https://roadmap.sh/datastructures-and-algorithms', 'roadmap.sh'),
('dsa', 2,  'Big-O and complexity', 'Time and space complexity, best, average and worst cases, with the standard growth rates.', 'learn', 'https://www.bigocheatsheet.com/', 'bigocheatsheet.com'),
('dsa', 3,  'Arrays, strings and hashing', 'Two pointers, sliding window, prefix sums and hash maps. Visualise the structures first.', 'learn', 'https://visualgo.net/en', 'visualgo.net'),
('dsa', 4,  'Task: 10 array and string problems', 'Solve 10 array/string problems from the CSES problem set or any free judge and submit a repo or gist with your solutions.', 'task', 'https://cses.fi/problemset/', 'cses.fi'),
('dsa', 5,  'Linked lists, stacks and queues', 'Implement each from scratch and know the cost of every operation.', 'learn', 'https://visualgo.net/en/list', 'visualgo.net'),
('dsa', 6,  'Recursion and sorting', 'Recursion, merge sort, quicksort and binary search.', 'learn', 'https://visualgo.net/en/sorting', 'visualgo.net'),
('dsa', 7,  'Trees and heaps', 'Binary trees, BSTs, traversals, heaps and priority queues.', 'learn', 'https://visualgo.net/en/bst', 'visualgo.net'),
('dsa', 8,  'Task: implement BST and heap', 'Implement a BST (insert, search, delete, traversals) and a binary heap in your language with tests. Submit the repo.', 'task', 'https://visualgo.net/en/heap', 'visualgo.net'),
('dsa', 9,  'Graphs: BFS, DFS and shortest paths', 'Representations, BFS, DFS, topological sort and Dijkstra.', 'learn', 'https://visualgo.net/en/graphds', 'visualgo.net'),
('dsa', 10, 'Dynamic programming', 'Memoisation versus tabulation, with classic knapsack, LIS and edit distance.', 'learn', 'https://cp-algorithms.com/', 'cp-algorithms.com'),
('dsa', 11, 'Lectures: MIT Introduction to Algorithms', 'Use MIT OpenCourseWare 6.006 lecture videos and notes to fill gaps in any topic above.', 'learn', 'https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/', 'MIT OpenCourseWare'),
('dsa', 12, 'Project: 30-problem interview log', 'Solve 30 mixed problems (arrays, trees, graphs, DP) from the NeetCode roadmap or CSES and write a short note on the pattern behind each. Submit the repo.', 'project', 'https://neetcode.io/roadmap', 'neetcode.io'),
-- Node.js
('node', 1,  'Introduction to Node.js', 'What Node is, how it runs JavaScript outside the browser and how it differs from browser JS.', 'learn', 'https://nodejs.org/en/learn/getting-started/introduction-to-nodejs', 'nodejs.org'),
('node', 2,  'How much JavaScript you need', 'Check you are comfortable with the JavaScript features Node code relies on.', 'learn', 'https://nodejs.org/en/learn/getting-started/how-much-javascript-do-you-need-to-know-to-use-nodejs', 'nodejs.org'),
('node', 3,  'The event loop', 'Timers, I/O callbacks, nextTick and why blocking the loop hurts.', 'learn', 'https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick', 'nodejs.org'),
('node', 4,  'File system and HTTP modules', 'Read and write files with fs and serve requests with the http module.', 'learn', 'https://nodejs.org/api/fs.html', 'nodejs.org'),
('node', 5,  'Task: file-based notes CLI', 'Build a CLI that adds, lists and deletes notes stored in a JSON file using fs/promises. Submit the repo.', 'task', 'https://nodejs.org/api/fs.html', 'nodejs.org'),
('node', 6,  'Express: routing', 'Install Express and define routes, params and middleware.', 'learn', 'https://expressjs.com/en/guide/routing.html', 'expressjs.com'),
('node', 7,  'Express: error handling', 'Write error-handling middleware and handle async errors.', 'learn', 'https://expressjs.com/en/guide/error-handling.html', 'expressjs.com'),
('node', 8,  'Task: REST API with validation', 'Build a CRUD REST API (e.g. tasks) with Express, input validation and proper status codes. Submit the repo.', 'task', 'https://expressjs.com/en/starter/installing.html', 'expressjs.com'),
('node', 9,  'Testing with the built-in runner', 'Write tests with node:test and node:assert.', 'learn', 'https://nodejs.org/api/test.html', 'nodejs.org'),
('node', 10, 'Security best practices', 'Dependencies, injection, rate limiting and safe handling of secrets.', 'learn', 'https://nodejs.org/en/learn/getting-started/security-best-practices', 'nodejs.org'),
('node', 11, 'Roadmap check', 'Compare what you know with the Node.js roadmap and pick the next area (databases, auth, queues).', 'learn', 'https://roadmap.sh/nodejs', 'roadmap.sh'),
('node', 12, 'Project: deployed API with a database and tests', 'Build and deploy an API with a database, authentication, tests and a README documenting every endpoint. Submit the repo and the live URL.', 'project', 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Server-side/Express_Nodejs', 'MDN Web Docs'),
-- System design
('sysdesign', 1,  'The roadmap', 'See the topics a system design skill covers before you start.', 'learn', 'https://roadmap.sh/system-design', 'roadmap.sh'),
('sysdesign', 2,  'System Design Primer', 'Work through the open-source primer: performance versus scalability, latency versus throughput, CAP and consistency patterns.', 'learn', 'https://github.com/donnemartin/system-design-primer', 'System Design Primer (GitHub)'),
('sysdesign', 3,  'Databases and indexes', 'How indexes speed reads and cost writes, in the PostgreSQL docs.', 'learn', 'https://www.postgresql.org/docs/current/indexes.html', 'postgresql.org'),
('sysdesign', 4,  'Caching', 'Cache-aside, write-through, TTLs and invalidation. Skim the Redis docs.', 'learn', 'https://redis.io/docs/latest/', 'redis.io'),
('sysdesign', 5,  'Task: design a URL shortener', 'Write a 1-2 page design: requirements, API, data model, ID generation, caching and scale estimates. Submit a link to a gist or doc.', 'task', 'https://github.com/donnemartin/system-design-primer', 'System Design Primer (GitHub)'),
('sysdesign', 6,  'Microservices', 'Martin Fowler''s article on benefits, costs and when not to split a monolith.', 'learn', 'https://martinfowler.com/articles/microservices.html', 'martinfowler.com'),
('sysdesign', 7,  'The twelve-factor app', 'Config, statelessness, logs and disposability for services you can run at scale.', 'learn', 'https://12factor.net/', '12factor.net'),
('sysdesign', 8,  'Reliability and SRE', 'SLIs, SLOs, error budgets and handling load, from Google''s SRE book.', 'learn', 'https://sre.google/sre-book/table-of-contents/', 'sre.google'),
('sysdesign', 9,  'Well-Architected principles', 'Reliability, performance, security and cost pillars as a review checklist.', 'learn', 'https://aws.amazon.com/architecture/well-architected/', 'aws.amazon.com'),
('sysdesign', 10, 'Task: design a chat or feed system', 'Design a chat or news-feed system: fan-out strategy, storage, real-time delivery and failure handling. Submit your write-up link.', 'task', 'https://github.com/donnemartin/system-design-primer', 'System Design Primer (GitHub)'),
('sysdesign', 11, 'Project: design and prototype a system', 'Pick a system (ride booking, ticketing), write the design doc, then build a minimal prototype of the hardest component and load test it. Submit the repo with the doc.', 'project', 'https://roadmap.sh/system-design', 'roadmap.sh')
on conflict (track_id, position) do update set title = excluded.title, body = excluded.body, kind = excluded.kind,
  resource_url = excluded.resource_url, resource_source = excluded.resource_source;
