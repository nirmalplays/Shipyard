-- 0032: a ready-made Thread for every dev topic, owned by the founder account (@nirmalplays).
-- Members can still create their own Threads as before. New topics added to skill_topics get a Thread automatically.

alter table public.threads add column if not exists topic text references public.skill_topics(id) on delete set null;
alter table public.threads add column if not exists official boolean not null default false;
create unique index if not exists threads_topic_uidx on public.threads(topic) where topic is not null;

/** The account that owns official Threads: @nirmalplays, or the first admin if that account is gone. */
create or replace function public._official_owner() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select id from profiles where username = 'nirmalplays'),
    (select id from profiles where is_admin order by created_at limit 1)
  )
$$;
revoke all on function public._official_owner() from public, anon, authenticated;

/** Create (or adopt) an official Thread and make sure the owner holds the owner seat. Idempotent. */
create or replace function public._ensure_official_thread(p_slug text, p_name text, p_description text, p_category text, p_topic text)
returns text language plpgsql security definer set search_path = public as $$
declare v_owner text := _official_owner(); v_id text;
  v_rules text := E'1. Stay on topic and be kind. Critique code, not people.\n2. Share what you tried when you ask for help: code, errors, versions.\n3. No spam, referral codes or paid-course promotion.\n4. Credit sources, and never post secrets or API keys.';
begin
  select id into v_id from threads where (p_topic is not null and topic = p_topic) or lower(slug) = lower(p_slug) limit 1;
  if v_id is null then
    insert into threads (slug, name, description, rules, created_by, category, topic, official)
    values (p_slug, p_name, p_description, v_rules, v_owner, p_category, p_topic, true)
    returning id into v_id;
  else
    update threads set official = true, topic = coalesce(topic, p_topic) where id = v_id;
  end if;
  if v_owner is not null then
    -- Only the official owner holds 'owner'; anyone else who had it keeps moderator powers.
    update thread_members set role = 'mod' where thread_id = v_id and role = 'owner' and user_id <> v_owner;
    insert into thread_members (thread_id, user_id, role) values (v_id, v_owner, 'owner')
    on conflict (thread_id, user_id) do update set role = 'owner', banned = false;
    update threads set created_by = v_owner where id = v_id;
  end if;
  return v_id;
end $$;
revoke all on function public._ensure_official_thread(text, text, text, text, text) from public, anon, authenticated;

-- Slug and blurb for each topic. Topics not listed here get a slug derived from their id.
create temporary table _tt (topic text, slug text, blurb text) on commit drop;
insert into _tt values
  ('c_lang', 'CLang', 'Pointers, memory, structs and the bits under everything else.'),
  ('cpp', 'Cpp', 'Modern C++, STL, templates, competitive programming and performance.'),
  ('js_basics', 'JavaScript', 'The language of the web: closures, prototypes, the DOM and everything JS.'),
  ('async_js', 'AsyncJS', 'Promises, async/await, the event loop and why your callback fired twice.'),
  ('typescript', 'TypeScript', 'Types, generics, tsconfig pain and making JavaScript safer.'),
  ('python', 'Python', 'Scripts, backends, automation and data. Everything Python.'),
  ('java', 'Java', 'Core Java, collections, concurrency and the JVM.'),
  ('go', 'Golang', 'Goroutines, channels and fast, simple backends in Go.'),
  ('rust', 'Rust', 'Ownership, borrowing, lifetimes and fearless systems code.'),
  ('csharp', 'CSharp', 'C#, .NET, ASP.NET and Unity scripting.'),
  ('php', 'PHP', 'PHP and Laravel: routes, Eloquent, queues and shipping fast.'),
  ('kotlin', 'Kotlin', 'Kotlin on Android, the server and everywhere else.'),
  ('html', 'HTML', 'Semantic HTML, forms and accessibility done right.'),
  ('css', 'CSS', 'Layout, flexbox, grid, animations and Tailwind.'),
  ('react_hooks', 'React', 'Components, hooks, state, and the React ecosystem.'),
  ('nextjs', 'NextJS', 'App Router, server components, routing and deploying Next.js.'),
  ('web_perf', 'WebPerf', 'Core Web Vitals, bundles, caching and making pages fast.'),
  ('node_api', 'NodeJS', 'Node.js, Express, Nest and server-side JavaScript.'),
  ('api_design', 'APIs', 'Designing and building REST and GraphQL APIs.'),
  ('websockets', 'WebSockets', 'Real-time apps: WebSockets, Socket.IO, SSE and presence.'),
  ('django', 'Django', 'Django, DRF and Python web backends.'),
  ('spring', 'SpringBoot', 'Spring Boot, JPA and Java microservices.'),
  ('auth', 'Auth', 'Logins, sessions, JWT, OAuth and keeping accounts safe.'),
  ('sql', 'SQL', 'Queries, joins, indexes, Postgres and MySQL.'),
  ('nosql', 'NoSQL', 'MongoDB, Firestore, DynamoDB and document data.'),
  ('caching', 'Redis', 'Caching, Redis, queues and rate limits.'),
  ('react_native', 'ReactNative', 'React Native and Expo: shipping iOS and Android apps with JS.'),
  ('flutter', 'Flutter', 'Flutter and Dart: widgets, state management and cross-platform apps.'),
  ('android', 'Android', 'Native Android with Kotlin and Jetpack Compose.'),
  ('ios', 'iOS', 'Swift, SwiftUI and shipping to the App Store.'),
  ('dsa_arrays', 'DSA', 'Arrays, strings, hashing and daily problem solving.'),
  ('dsa_algo', 'Algorithms', 'Sorting, searching, complexity and algorithm design.'),
  ('dsa_graphs', 'GraphsAndDP', 'Trees, graphs and dynamic programming, explained step by step.'),
  ('oop', 'OOP', 'Object-oriented design, SOLID and design patterns.'),
  ('os', 'OperatingSystems', 'Processes, threads, memory and scheduling.'),
  ('networking', 'Networking', 'TCP/IP, DNS, HTTP and how the internet actually works.'),
  ('system_design', 'SystemDesign', 'Scaling, databases, queues and system design interviews.'),
  ('git', 'Git', 'Git, GitHub, merge conflicts and developer tooling.'),
  ('linux', 'Linux', 'The shell, scripting, servers and Linux life.'),
  ('docker', 'Docker', 'Containers, Docker Compose and Kubernetes.'),
  ('devops', 'DevOps', 'CI/CD, GitHub Actions, monitoring and deployments.'),
  ('cloud', 'Cloud', 'AWS, GCP, Azure and serverless.'),
  ('security', 'WebSecurity', 'OWASP, XSS, CSRF, pentesting basics and secure code.'),
  ('testing', 'Testing', 'Unit, integration and end-to-end tests that actually help.'),
  ('ml_basics', 'MachineLearning', 'Models, training, scikit-learn and PyTorch.'),
  ('data_science', 'DataScience', 'pandas, NumPy, notebooks and data analysis.'),
  ('genai', 'GenAI', 'LLMs, prompts, RAG, agents and building AI apps.'),
  ('web3', 'Web3', 'Smart contracts, Solidity, wallets and blockchains.'),
  ('ui_ux', 'UIUX', 'UI and UX design, Figma and design systems for devs.');

do $$
declare r record; v_slug text;
begin
  for r in select t.id, t.name, t.category, x.slug, x.blurb from skill_topics t left join _tt x on x.topic = t.id loop
    v_slug := coalesce(r.slug, left(regexp_replace(initcap(replace(r.id, '_', ' ')), '[^A-Za-z0-9]', '', 'g'), 24));
    perform _ensure_official_thread(
      v_slug,
      r.name,
      coalesce(r.blurb, 'Everything ' || r.name || ': questions, projects and resources.'),
      case when r.category = 'CS fundamentals' then 'learning' else 'stacks' end,
      r.id);
  end loop;
end $$;

-- A few dev communities that are not Skill Check topics.
select _ensure_official_thread(s, n, d, c, null) from (values
  ('VueJS', 'Vue.js', 'Vue, Nuxt and the Vue ecosystem.', 'stacks'),
  ('Angular', 'Angular', 'Angular, RxJS and enterprise frontends.', 'stacks'),
  ('Svelte', 'Svelte', 'Svelte and SvelteKit.', 'stacks'),
  ('Firebase', 'Firebase and Supabase', 'Backend-as-a-service: auth, databases, storage and functions.', 'stacks'),
  ('GameDev', 'Game development', 'Unity, Godot, Unreal and making games.', 'stacks'),
  ('OpenSource', 'Open source', 'Finding first issues, contributing and maintaining projects.', 'build'),
  ('ShowAndTell', 'Show and tell', 'Shipped something? Show it off and get feedback.', 'build'),
  ('InterviewPrep', 'Interview prep', 'Mock interviews, questions asked and offers.', 'interviews'),
  ('Careers', 'Careers', 'Internships, jobs, resumes and career moves.', 'career')
) v(s, n, d, c);

/** New Skill Check topics get their official Thread at once. */
create or replace function public._topic_thread_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform _ensure_official_thread(
      left(regexp_replace(initcap(replace(new.id, '_', ' ')), '[^A-Za-z0-9]', '', 'g'), 24),
      new.name, 'Everything ' || new.name || ': questions, projects and resources.',
      case when new.category = 'CS fundamentals' then 'learning' else 'stacks' end, new.id);
  exception when others then
    raise warning 'topic thread for % not created: %', new.id, sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists skill_topics_thread on public.skill_topics;
create trigger skill_topics_thread after insert on public.skill_topics for each row execute function public._topic_thread_trg();

/** Official Threads cannot be deleted by anyone but the official owner or an admin. */
create or replace function public._official_thread_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.official and coalesce(auth.uid()::text, '') <> coalesce(_official_owner(), '') and not is_admin()
     and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'Official Threads can only be removed by Shipyard.' using errcode = 'P0001';
  end if;
  return old;
end $$;
drop trigger if exists threads_official_guard on public.threads;
create trigger threads_official_guard before delete on public.threads for each row execute function public._official_thread_guard();
