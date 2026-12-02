-- 0030: (1) photos / videos on admin announcements and notifications, (2) a full topic catalogue, (3) topic Pods sized
-- like a class (50 ACTIVE learners, room for inactive ones), random seat assignment, inactivity clean-up and merging,
-- (4) the assessment engine: AI-generated Skill Checks and practice tests with written / coding answers.
-- Questions are generated and graded by the "assess" Edge Function (Grok); the answers never reach a client before submit.
-- Idempotent.

-- ================================================================ 1. media on announcements and notifications
alter table public.notifications add column if not exists media jsonb;

/** Validates admin media: up to 4 photos or 1 video, uploaded from the admin's own folder. Returns null for none. */
create or replace function public._admin_media(p jsonb, p_uid text) returns jsonb
language plpgsql immutable as $$
declare el jsonb; n int; videos int := 0;
begin
  if p is null or p = 'null'::jsonb or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) = 0 then return null; end if;
  n := jsonb_array_length(p);
  if n > 4 then raise exception 'Up to 4 photos.' using errcode = 'P0001'; end if;
  for el in select * from jsonb_array_elements(p) loop
    if (el->>'kind') not in ('image', 'video') then raise exception 'Photos and videos only.' using errcode = 'P0001'; end if;
    if split_part(coalesce(el->>'path', ''), '/', 1) <> p_uid then raise exception 'Upload the media from your own account.' using errcode = 'P0001'; end if;
    if el->>'kind' = 'video' then videos := videos + 1; end if;
  end loop;
  if videos > 0 and n > 1 then raise exception 'One video, or up to 4 photos.' using errcode = 'P0001'; end if;
  return p;
end $$;

drop function if exists public.admin_announce(text, text, text, text, boolean);
create or replace function public.admin_announce(p_kind text, p_title text, p_body text, p_link text default null, p_notify boolean default true,
  p_media jsonb default null)
returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; pid text; label text; t text := trim(coalesce(p_title, '')); b text := trim(coalesce(p_body, ''));
  l text := nullif(trim(coalesce(p_link, '')), ''); m jsonb;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  label := case p_kind when 'hiring' then 'Hiring' when 'hackathon' then 'Hackathon' when 'sponsored' then 'Sponsored' else 'Announcement' end;
  if length(t) < 4 or length(t) > 200 then raise exception 'Titles are 4 to 200 characters.' using errcode = 'P0001'; end if;
  if length(b) > 5000 then raise exception 'Announcements are 5,000 characters max.' using errcode = 'P0001'; end if;
  if l is not null and l !~* '^https?://' then l := 'https://' || l; end if;
  m := public._admin_media(p_media, uid);
  pid := 'ann_' || substr(md5(random()::text || clock_timestamp()::text), 1, 12);
  insert into posts (id, author_id, type, title, body, link, flair, pinned, media)
    values (pid, uid, case when l is null then 'text' else 'link' end, t, b, l, label, true, m);
  if p_notify then
    insert into notifications (user_id, icon, text, href, media)
      select p.id, case p_kind when 'hiring' then 'briefcase' when 'hackathon' then 'trophy' else 'bell' end,
             label || ': ' || t, '/post/' || pid, m
      from profiles p where p.id <> uid and not p.banned and not p.is_seed;
  end if;
  return pid;
end $$;
revoke execute on function public.admin_announce(text, text, text, text, boolean, jsonb) from public, anon;
grant execute on function public.admin_announce(text, text, text, text, boolean, jsonb) to authenticated;

drop function if exists public.admin_notify(text, text, text, text);
create or replace function public.admin_notify(p_audience text, p_value text, p_text text, p_href text default null, p_media jsonb default null)
returns int
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; v_text text := left(btrim(coalesce(p_text, '')), 300); n int;
  v_href text := nullif(btrim(coalesce(p_href, '')), ''); m jsonb;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if length(v_text) < 5 then raise exception 'Write the message (at least 5 characters).' using errcode = 'P0001'; end if;
  if v_href is not null and v_href !~ '^/' and v_href !~ '^https?://' then v_href := 'https://' || v_href; end if;
  m := public._admin_media(p_media, uid);
  insert into notifications (user_id, icon, text, href, media)
    select id, 'megaphone', v_text, coalesce(v_href, '/notifications'), m from profiles
    where not is_seed and not banned and case p_audience
      when 'everyone' then true
      when 'user' then id = p_value or lower(username) = lower(ltrim(btrim(coalesce(p_value, '')), '@'))
      when 'stack' then p_value = any(stack)
      when 'city' then city = p_value
      when 'admins' then is_admin
      else false end;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Nobody matches that audience.' using errcode = 'P0001'; end if;
  insert into moderation_actions (actor_id, target_type, target_id, action, reason)
    values (uid, 'notification', p_audience || ':' || coalesce(p_value, ''), 'admin_notify',
            left(v_text, 200) || case when m is null then '' else ' [+' || jsonb_array_length(m) || ' media]' end || ' (' || n || ' members)');
  return n;
end $$;
revoke execute on function public.admin_notify(text, text, text, text, jsonb) from public, anon;
grant execute on function public.admin_notify(text, text, text, text, jsonb) to authenticated;

-- ================================================================ 2. topic catalogue
alter table public.skill_topics add column if not exists category text not null default 'Other';
alter table public.skill_topics add column if not exists sort int not null default 100;
insert into public.skill_topics (id, name, stacks, category, sort) values
  -- languages
  ('c_lang',       'C',                              '{C,DSA}',                                   'Languages', 1),
  ('cpp',          'C++',                            '{C++,DSA}',                                 'Languages', 2),
  ('js_basics',    'JavaScript',                     '{JavaScript,React,React Native,Node.js,Next.js}', 'Languages', 3),
  ('async_js',     'Async JavaScript',               '{JavaScript,React,React Native,Node.js,Next.js}', 'Languages', 4),
  ('typescript',   'TypeScript',                     '{TypeScript,React,Node.js,Next.js}',        'Languages', 5),
  ('python',       'Python',                         '{Python,Django,ML / AI}',                   'Languages', 6),
  ('java',         'Java',                           '{Java}',                                    'Languages', 7),
  ('go',           'Go',                             '{Go}',                                      'Languages', 8),
  ('rust',         'Rust',                           '{Rust}',                                    'Languages', 9),
  ('csharp',       'C# and .NET',                    '{C#}',                                      'Languages', 10),
  ('php',          'PHP and Laravel',                '{PHP}',                                     'Languages', 11),
  ('kotlin',       'Kotlin',                         '{Kotlin,Android}',                          'Languages', 12),
  -- web frontend
  ('html',         'HTML and accessibility',         '{HTML/CSS,React,Next.js,UI/UX}',            'Web frontend', 20),
  ('css',          'CSS and layout',                 '{HTML/CSS,React,Next.js,UI/UX}',            'Web frontend', 21),
  ('react_hooks',  'React',                          '{React,React Native,Next.js}',              'Web frontend', 22),
  ('nextjs',       'Next.js',                        '{Next.js}',                                 'Web frontend', 23),
  ('web_perf',     'Browser and web performance',    '{React,Next.js,JavaScript}',                'Web frontend', 24),
  -- backend
  ('node_api',     'Node.js',                        '{Node.js,Next.js}',                         'Backend', 30),
  ('api_design',   'Building APIs (REST and GraphQL)', '{Node.js,Django,Java,Go,Python}',         'Backend', 31),
  ('websockets',   'WebSockets and real-time',       '{Node.js,Go}',                              'Backend', 32),
  ('django',       'Django',                         '{Django}',                                  'Backend', 33),
  ('spring',       'Spring Boot',                    '{Java}',                                    'Backend', 34),
  ('auth',         'Auth and sessions (JWT, OAuth)', '{Node.js,Django,Java,Go}',                  'Backend', 35),
  ('sql',          'SQL and databases',              '{Node.js,Django,Python,Java,Go}',           'Backend', 36),
  ('nosql',        'MongoDB and NoSQL',              '{Node.js}',                                 'Backend', 37),
  ('caching',      'Caching and Redis',              '{Node.js,Go,Java}',                         'Backend', 38),
  -- mobile
  ('react_native', 'React Native',                   '{React Native}',                            'Mobile', 40),
  ('flutter',      'Flutter and Dart',               '{Flutter}',                                 'Mobile', 41),
  ('android',      'Android (Kotlin, Jetpack)',      '{Android,Kotlin}',                          'Mobile', 42),
  ('ios',          'iOS and Swift',                  '{Swift,iOS}',                               'Mobile', 43),
  -- CS fundamentals
  ('dsa_arrays',   'Arrays, strings and hashing',    '{DSA,*}',                                   'CS fundamentals', 50),
  ('dsa_algo',     'Algorithms and complexity',      '{DSA,Java,Go,C++}',                         'CS fundamentals', 51),
  ('dsa_graphs',   'Trees, graphs and DP',           '{DSA,C++,Java}',                            'CS fundamentals', 52),
  ('oop',          'OOP and design patterns',        '{Java,C++,C#,Python}',                      'CS fundamentals', 53),
  ('os',           'Operating systems',              '{C,C++,DSA}',                               'CS fundamentals', 54),
  ('networking',   'Computer networks and HTTP',     '{Node.js,DevOps,Go}',                       'CS fundamentals', 55),
  ('system_design','System design',                  '{Node.js,Java,Go,DevOps}',                  'CS fundamentals', 56),
  -- infra and tools
  ('git',          'Git and tooling',                '{*}',                                       'Infra and tools', 60),
  ('linux',        'Linux and the shell',            '{DevOps,C,Go}',                             'Infra and tools', 61),
  ('docker',       'Docker and Kubernetes',          '{DevOps,Go,Node.js}',                       'Infra and tools', 62),
  ('devops',       'CI/CD and DevOps',               '{DevOps}',                                  'Infra and tools', 63),
  ('cloud',        'Cloud (AWS, GCP, Azure)',        '{DevOps,Cloud}',                            'Infra and tools', 64),
  ('security',     'Web security',                   '{Cybersecurity,Node.js,Django}',            'Infra and tools', 65),
  ('testing',      'Testing',                        '{React,Node.js,Java,Python}',               'Infra and tools', 66),
  -- data and AI
  ('ml_basics',    'Machine learning',               '{ML / AI,Python}',                          'Data and AI', 70),
  ('data_science', 'Data science (pandas, NumPy)',   '{ML / AI,Python,Data Science}',             'Data and AI', 71),
  ('genai',        'LLMs and AI apps',               '{ML / AI,Python,Node.js}',                  'Data and AI', 72),
  -- web3 and design
  ('web3',         'Web3 and smart contracts',       '{Web3}',                                    'Web3', 80),
  ('ui_ux',        'UI and UX',                      '{UI/UX}',                                   'Design', 90)
on conflict (id) do update set name = excluded.name, stacks = excluded.stacks, category = excluded.category, sort = excluded.sort;

-- ================================================================ 3. topic Pods: class-sized, random seats
-- A public topic Pod seats up to 50 ACTIVE learners (seen in the last 14 days). Inactive members keep their seat but
-- don't count, so a Pod stays lively even when part of the class goes quiet. Hard cap 150 members per Pod.
alter table public.learning_pods alter column max_learners set default 150;
update public.learning_pods set max_learners = 150 where visibility = 'public' and max_learners < 150;
update public.conversations c set max_size = 200 from public.learning_pods l where l.conversation_id = c.id and l.visibility = 'public';

create or replace function public._pod_active(p_pod text) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from learning_members m join presence pr on pr.user_id = m.user_id
  where m.pod_id = p_pod and m.role = 'learner' and pr.last_seen_at > now() - interval '14 days'
$$;

create or replace function public._open_learning_pod(p_topic text) returns text
language plpgsql security definer set search_path = public as $$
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
    where o.topic = p_topic and p_topic = any(p.strengths) and not p.banned
      and not exists (select 1 from learning_members m where m.pod_id = lp and m.user_id = o.user_id)
    order by p.rep desc limit 4) x;
  return lp;
end $$;

/**
 * Seats a member in a public Pod for the topic: their existing one if they have it, otherwise a RANDOM Pod that still has
 * room (fewer than 50 active learners and under the hard cap). Opens a new Pod when every Pod is full.
 */
create or replace function public._assign_topic_pod(p_uid text, p_topic text, p_exclude text default null) returns text
language plpgsql security definer set search_path = public as $$
declare lp text;
begin
  select l.id into lp from learning_pods l join learning_members m on m.pod_id = l.id
    where l.topic = p_topic and l.visibility = 'public' and m.user_id = p_uid and l.id is distinct from p_exclude limit 1;
  if lp is not null then return lp; end if;
  select l.id into lp from learning_pods l
    where l.topic = p_topic and l.visibility = 'public' and l.id is distinct from p_exclude
      and public._pod_active(l.id) < 50
      and (select count(*) from learning_members m where m.pod_id = l.id and m.role = 'learner') < l.max_learners
    order by random() limit 1;
  if lp is null then lp := public._open_learning_pod(p_topic); end if;
  perform public._staff(lp, p_uid, 'learner');
  delete from learning_waitlist where topic = p_topic and user_id = p_uid;
  return lp;
end $$;

create or replace function public.join_learning(p_topic text default null, p_pod text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; lp text; t text; learners int; vis text; cap int;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if p_pod is not null then
    select topic, visibility, max_learners into t, vis, cap from learning_pods where id = p_pod;
    if t is null then raise exception 'Learning Pod not found.'; end if;
    if vis = 'private' and not exists (select 1 from learning_members where pod_id = p_pod and user_id = uid) then
      raise exception 'This is a private Pod. Ask its owner for the invite code.' using errcode = 'P0001';
    end if;
    if not exists (select 1 from learning_members where pod_id = p_pod and user_id = uid) then
      select count(*) into learners from learning_members where pod_id = p_pod and role = 'learner';
      if learners >= cap or (vis = 'public' and public._pod_active(p_pod) >= 50) then
        if vis = 'private' then raise exception 'This Pod is full.' using errcode = 'P0001'; end if;
        lp := public._assign_topic_pod(uid, t);   -- full: seat them in another Pod of the same topic
        return jsonb_build_object('status', 'joined', 'pod_id', lp, 'moved', true);
      end if;
      perform public._staff(p_pod, uid, 'learner');
    end if;
    return jsonb_build_object('status', 'joined', 'pod_id', p_pod);
  end if;
  if not exists (select 1 from skill_topics where id = p_topic) then raise exception 'Pick a topic.' using errcode = 'P0001'; end if;
  lp := public._assign_topic_pod(uid, p_topic);
  return jsonb_build_object('status', 'joined', 'pod_id', lp);
end $$;

-- Anyone left on the old waitlist gets a seat now.
do $$ declare w record; begin
  for w in select topic, user_id from public.learning_waitlist loop perform public._assign_topic_pod(w.user_id, w.topic); end loop;
end $$;

/**
 * Nightly. (1) Learners not seen for 45 days give their seat back (they can rejoin any time; history stays).
 * (2) A Pod older than 3 weeks with fewer than 10 active learners merges into the topic's other Pods: each member is
 * re-seated at random, then the empty Pod closes.
 */
create or replace function public.topic_pods_job() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; m record; freed int := 0; merged int := 0;
begin
  for r in
    select lm.pod_id, lm.user_id, l.conversation_id, c.title from learning_members lm
      join learning_pods l on l.id = lm.pod_id join conversations c on c.id = l.conversation_id
      left join presence pr on pr.user_id = lm.user_id
      join profiles p on p.id = lm.user_id
    where l.visibility = 'public' and lm.role = 'learner'
      and coalesce(pr.last_seen_at, p.created_at) < now() - interval '45 days'
  loop
    delete from learning_members where pod_id = r.pod_id and user_id = r.user_id;
    delete from conversation_members where conversation_id = r.conversation_id and user_id = r.user_id;
    insert into notifications (user_id, icon, text, href)
      values (r.user_id, 'graduation-cap', 'You were inactive for 45 days, so your seat in ' || r.title || ' went to someone new. Rejoin any time from Learn.', '/learning');
    freed := freed + 1;
  end loop;
  for r in
    select l.* from learning_pods l
    where l.visibility = 'public' and l.created_at < now() - interval '21 days' and public._pod_active(l.id) < 10
      and exists (select 1 from learning_pods o where o.topic = l.topic and o.visibility = 'public' and o.id <> l.id and public._pod_active(o.id) < 40)
  loop
    for m in select user_id, role from learning_members where pod_id = r.id loop
      perform public._assign_topic_pod(m.user_id, r.topic, r.id);
      insert into notifications (user_id, icon, text, href)
        values (m.user_id, 'users', 'Your ' || (select name from skill_topics where id = r.topic) || ' Pod was quiet, so you moved to a livelier one.', '/learning');
    end loop;
    delete from conversations where id = r.conversation_id;   -- cascades the Pod row, members and classes
    merged := merged + 1;
  end loop;
  return jsonb_build_object('freed', freed, 'merged', merged);
end $$;
revoke execute on function public.topic_pods_job(), public._assign_topic_pod(text, text, text), public._pod_active(text), public._open_learning_pod(text)
  from public, anon, authenticated;

do $$ begin
  perform cron.unschedule('shipyard-topic-pods') where exists (select 1 from cron.job where jobname = 'shipyard-topic-pods');
  perform cron.schedule('shipyard-topic-pods', '45 21 * * *', 'select public.topic_pods_job()');
exception when others then raise notice 'pg_cron not available: %', sqlerrm;
end $$;

-- ================================================================ 4. assessment engine
-- questions: [{id, type: mcq|short|code, topic, difficulty, prompt, code, options?, answer?, explanation, rubric?,
--              model_answer?, language?, starter?, points}]. Full copies (with answers) live only here.
create table if not exists public.assess_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      text not null references public.profiles(id) on delete cascade,
  mode         text not null check (mode in ('skill', 'practice')),
  topics       text[] not null,
  questions    jsonb not null,
  source       text not null default 'ai' check (source in ('ai', 'bank', 'mixed')),
  time_limit_s int not null,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  answers      jsonb,
  result       jsonb,
  score        numeric,
  level        text
);
create index if not exists assess_sessions_user_idx on public.assess_sessions (user_id, started_at desc);
alter table public.assess_sessions enable row level security;   -- no policies: clients go through the RPCs below

-- Every AI-written multiple-choice question is kept, so the fallback bank grows with use.
create table if not exists public.assess_pool (
  id         text primary key,
  topic      text not null,
  difficulty text not null,
  item       jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists assess_pool_topic_idx on public.assess_pool (topic, difficulty);
alter table public.assess_pool enable row level security;

/** The client copy: no answers, explanations, rubrics or model answers. */
create or replace function public._assess_public(q jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(x - 'answer' - 'explanation' - 'rubric' - 'model_answer' order by ord), '[]'::jsonb)
  from jsonb_array_elements(q) with ordinality as t(x, ord)
$$;

create or replace function public._assess_payload(s public.assess_sessions) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object('session_id', s.id, 'mode', s.mode, 'topics', to_jsonb(s.topics),
    'topic_names', (select jsonb_object_agg(id, name) from skill_topics where id = any(s.topics)),
    'source', s.source, 'questions', public._assess_public(s.questions), 'time_limit_seconds', s.time_limit_s,
    'seconds_left', greatest(0, s.time_limit_s - extract(epoch from now() - s.started_at)::int))
$$;

/**
 * Service only (Edge Function). Checks the member may start, closes expired attempts, resumes an open one, and returns
 * what the generator needs: topic names, recent prompts to avoid, and the member's level.
 */
create or replace function public.assess_begin(p_user text, p_mode text, p_topics text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me profiles; s assess_sessions; n int; recent jsonb;
begin
  select * into me from profiles where id = p_user;
  if me.id is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if me.banned or me.suspended_until > now() then raise exception 'Your account can''t take tests right now.' using errcode = 'P0001'; end if;
  if p_mode not in ('skill', 'practice') then raise exception 'Unknown test type.' using errcode = 'P0001'; end if;
  if cardinality(coalesce(p_topics, '{}')) not between 1 and 3 then raise exception 'Pick one to three topics.' using errcode = 'P0001'; end if;
  if exists (select 1 from unnest(p_topics) t where not exists (select 1 from skill_topics where id = t)) then
    raise exception 'Unknown topic.' using errcode = 'P0001';
  end if;
  -- Close attempts whose time ran out (plus 2 minutes of grace for slow networks).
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

/** Service only: saves a generated test and returns the client copy. */
create or replace function public.assess_store(p_user text, p_mode text, p_topics text[], p_questions jsonb, p_source text, p_seconds int)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare s assess_sessions; q jsonb;
begin
  if jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) < 5 then raise exception 'Not enough questions.' using errcode = 'P0001'; end if;
  insert into assess_sessions (user_id, mode, topics, questions, source, time_limit_s)
    values (p_user, p_mode, p_topics, p_questions, p_source, greatest(300, least(p_seconds, 5400)))
    returning * into s;
  if p_source <> 'bank' then
    for q in select * from jsonb_array_elements(p_questions) where value->>'type' = 'mcq' and coalesce(value->>'origin', 'ai') = 'ai' loop
      insert into assess_pool (id, topic, difficulty, item)
        values (md5(lower(coalesce(q->>'prompt', '') || coalesce(q->>'code', ''))), q->>'topic', coalesce(q->>'difficulty', 'hard'), q - 'id' - 'origin')
        on conflict (id) do nothing;
    end loop;
  end if;
  return public._assess_payload(s);
end $$;

/** Service only: multiple-choice questions from the bank (AI pool first, then the hand-written set), unseen first. */
create or replace function public.assess_bank(p_user text, p_topics text[], p_n int) returns jsonb
language sql stable security definer set search_path = public as $$
  with seen as (
    select distinct md5(lower(coalesce(q->>'prompt', '') || coalesce(q->>'code', ''))) h
    from assess_sessions a, jsonb_array_elements(a.questions) q where a.user_id = p_user
  ), cand as (
    select p.item || jsonb_build_object('topic', p.topic, 'origin', 'bank') item, (p.id in (select h from seen)) seen_before, 1 src
      from assess_pool p where p.topic = any(p_topics)
    union all
    select jsonb_build_object('type', 'mcq', 'topic', q.topic, 'difficulty', 'medium', 'prompt', q.prompt, 'code', coalesce(q.code, ''),
             'options', q.options, 'answer', a.answer, 'explanation', '', 'points', 1, 'origin', 'bank'),
           md5(lower(coalesce(q.prompt, '') || coalesce(q.code, ''))) in (select h from seen), 2
      from skill_questions q join skill_answers a on a.question_id = q.id where q.topic = any(p_topics)
  )
  select coalesce(jsonb_agg(item), '[]') from (select item from cand order by seen_before, src, random() limit p_n) x
$$;

/** Service only: the full attempt (with answers) for grading. */
create or replace function public.assess_load(p_user text, p_session uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s assess_sessions;
begin
  select * into s from assess_sessions where id = p_session and user_id = p_user;
  if s.id is null then raise exception 'Test not found.' using errcode = 'P0001'; end if;
  if s.finished_at is not null then raise exception 'This test is already submitted.' using errcode = 'P0001'; end if;
  if s.started_at + make_interval(secs => s.time_limit_s + 180) < now() then
    update assess_sessions set finished_at = now(), result = jsonb_build_object('expired', true) where id = s.id;
    raise exception 'Time ran out for this test. Start a new one.' using errcode = 'P0001';
  end if;
  return to_jsonb(s);
end $$;

/**
 * Service only: records the graded result. A Skill Check also sets the member's level, strengths and weak topics and
 * seats them in a Pod for every topic they took.
 */
create or replace function public.assess_finish(p_user text, p_session uuid, p_answers jsonb, p_result jsonb, p_score numeric, p_level text,
  p_strong text[], p_weak text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s assess_sessions; pods jsonb := '[]'; t text; lp text;
begin
  select * into s from assess_sessions where id = p_session and user_id = p_user for update;
  if s.id is null or s.finished_at is not null then raise exception 'This test is already submitted.' using errcode = 'P0001'; end if;
  update assess_sessions set finished_at = now(), answers = p_answers, result = p_result, score = p_score, level = p_level where id = s.id;
  if s.mode = 'skill' then
    update profiles set skill_level = p_level,
      skill_stack = (select name from skill_topics where id = s.topics[1]),
      strengths = (select array(select distinct x from unnest(coalesce(strengths, '{}') || p_strong) x where not x = any(p_weak))),
      weak_topics = (select array(select distinct x from unnest(coalesce(weak_topics, '{}') || p_weak) x where not x = any(p_strong))),
      last_skill_check = now(),
      badges = case when 'Skill Check' = any(badges) then badges else badges || 'Skill Check'::text end
    where id = p_user;
    foreach t in array s.topics loop
      lp := public._assign_topic_pod(p_user, t);
      pods := pods || jsonb_build_object('topic', t, 'pod_id', lp);
    end loop;
  end if;
  return jsonb_build_object('pods', pods, 'mode', s.mode);
end $$;

revoke execute on function public.assess_begin(text, text, text[]), public.assess_store(text, text, text[], jsonb, text, int),
  public.assess_bank(text, text[], int), public.assess_load(text, uuid),
  public.assess_finish(text, uuid, jsonb, jsonb, numeric, text, text[], text[]) from public, anon, authenticated;
grant execute on function public.assess_begin(text, text, text[]), public.assess_store(text, text, text[], jsonb, text, int),
  public.assess_bank(text, text[], int), public.assess_load(text, uuid),
  public.assess_finish(text, uuid, jsonb, jsonb, numeric, text, text[], text[]) to service_role;

/** Members: their past tests (newest first). */
create or replace function public.my_assessments(p_limit int default 30) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'mode', a.mode, 'topics', to_jsonb(a.topics),
    'topic_names', (select jsonb_agg(name) from skill_topics where id = any(a.topics)),
    'score', a.score, 'level', a.level, 'started_at', a.started_at, 'finished_at', a.finished_at,
    'expired', coalesce((a.result->>'expired')::boolean, false)) order by a.started_at desc), '[]')
  from (select * from assess_sessions where user_id = auth.uid()::text order by started_at desc limit least(p_limit, 100)) a
$$;

/** Members: one of their tests. Answers and feedback only after it is submitted. */
create or replace function public.my_assessment(p_session uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s assess_sessions;
begin
  select * into s from assess_sessions where id = p_session and user_id = auth.uid()::text;
  if s.id is null then raise exception 'Test not found.' using errcode = 'P0001'; end if;
  if s.finished_at is null then return public._assess_payload(s); end if;
  return public._assess_payload(s) || jsonb_build_object('questions', s.questions, 'answers', s.answers, 'result', s.result,
    'score', s.score, 'level', s.level, 'finished', true);
end $$;
revoke execute on function public.my_assessments(int), public.my_assessment(uuid) from public, anon;
grant execute on function public.my_assessments(int), public.my_assessment(uuid) to authenticated;

/** Topics with their category, for the topic picker. */
drop policy if exists skill_topics_read on public.skill_topics;
create policy skill_topics_read on public.skill_topics for select to authenticated using (true);
