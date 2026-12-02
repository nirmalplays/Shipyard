-- 0006: Skill Check, Skill Pods, Learning Pods (mentor + sub-mentors + learners), mentor offers, live classes.
-- Source: docs/ui-motion-spec.md "Skill Check", "Mentor program", "Live classes".

-- ---------------------------------------------------------------- kinds and roles
alter table public.conversations drop constraint if exists conversations_kind_check;
alter table public.conversations add constraint conversations_kind_check
  check (kind in ('dm', 'pod', 'batch', 'stack', 'college', 'open', 'squad', 'pool', 'skill', 'learning'));
alter table public.conversation_members drop constraint if exists conversation_members_role_check;
alter table public.conversation_members add constraint conversation_members_role_check
  check (role in ('member', 'captain', 'mentor', 'submentor'));

-- Learning Pods are open to everyone: anyone can read and join them.
create or replace function public.is_public_group(conv text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversations where id = conv and kind in ('open', 'batch', 'stack', 'college', 'pool', 'learning'))
$$;
drop policy if exists conv_read on public.conversations;
create policy conv_read on public.conversations for select to authenticated
  using (kind in ('open', 'batch', 'stack', 'college', 'pool', 'learning') or public.is_member(id));

-- ---------------------------------------------------------------- profile fields
alter table public.profiles add column if not exists skill_level text;
alter table public.profiles add column if not exists skill_stack text;
alter table public.profiles add column if not exists strengths text[] not null default '{}';
alter table public.profiles add column if not exists weak_topics text[] not null default '{}';
alter table public.profiles add column if not exists last_skill_check timestamptz;
alter table public.profiles add column if not exists wants_learning boolean not null default false;
alter table public.profiles add column if not exists mentor_status text not null default 'none';
alter table public.profiles drop constraint if exists profiles_mentor_status_check;
alter table public.profiles add constraint profiles_mentor_status_check check (mentor_status in ('none', 'offered', 'submentor', 'mentor'));

-- Clients cannot set their own level, strengths or mentor status (only the RPCs below can).
create or replace function public.protect_learning_fields() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.skill_level := old.skill_level; new.skill_stack := old.skill_stack; new.strengths := old.strengths;
    new.weak_topics := old.weak_topics; new.last_skill_check := old.last_skill_check; new.mentor_status := old.mentor_status;
  end if;
  return new;
end $$;
drop trigger if exists protect_learning_fields on public.profiles;
create trigger protect_learning_fields before update on public.profiles for each row execute function public.protect_learning_fields();

-- ---------------------------------------------------------------- question bank (answers unreadable by clients)
create table if not exists public.skill_topics (id text primary key, name text not null, stacks text[] not null default '{}');
create table if not exists public.skill_questions (
  id text primary key, topic text not null references public.skill_topics(id) on delete cascade,
  prompt text not null, code text not null default '', options jsonb not null
);
create table if not exists public.skill_answers (question_id text primary key references public.skill_questions(id) on delete cascade, answer int not null);
create table if not exists public.skill_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.profiles(id) on delete cascade,
  stack text not null, question_ids text[] not null, answers jsonb, correct int, level text, topic_scores jsonb,
  started_at timestamptz not null default now(), finished_at timestamptz
);
alter table public.skill_topics enable row level security;
alter table public.skill_questions enable row level security;
alter table public.skill_answers enable row level security;
alter table public.skill_attempts enable row level security;
drop policy if exists skill_topics_read on public.skill_topics;
create policy skill_topics_read on public.skill_topics for select to authenticated using (true);
drop policy if exists skill_attempts_own on public.skill_attempts;
create policy skill_attempts_own on public.skill_attempts for select to authenticated using (user_id = auth.uid()::text);

-- ---------------------------------------------------------------- learning pods, mentors, classes
create table if not exists public.learning_pods (
  id text primary key default ('lp_' || substr(md5(random()::text), 1, 10)),
  topic text not null references public.skill_topics(id),
  letter text not null,
  conversation_id text not null references public.conversations(id) on delete cascade,
  mentor_id text references public.profiles(id) on delete set null,
  max_learners int not null default 25,
  created_at timestamptz not null default now(),
  unique (topic, letter)
);
create table if not exists public.learning_members (
  pod_id text not null references public.learning_pods(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  role text not null default 'learner' check (role in ('learner', 'submentor', 'mentor')),
  joined_at timestamptz not null default now(),
  primary key (pod_id, user_id)
);
create table if not exists public.learning_waitlist (
  topic text not null references public.skill_topics(id),
  user_id text not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (topic, user_id)
);
create table if not exists public.mentor_offers (
  user_id text not null references public.profiles(id) on delete cascade,
  topic text not null references public.skill_topics(id),
  created_at timestamptz not null default now(),
  primary key (user_id, topic)
);
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  pod_id text references public.learning_pods(id) on delete cascade,
  topic text not null references public.skill_topics(id),
  title text not null,
  host_id text not null references public.profiles(id) on delete cascade,
  starts_at timestamptz not null,
  minutes int not null default 60 check (minutes between 15 and 180),
  created_at timestamptz not null default now()
);
create table if not exists public.class_rsvps (
  class_id uuid not null references public.classes(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (class_id, user_id)
);
alter table public.learning_pods enable row level security;
alter table public.learning_members enable row level security;
alter table public.learning_waitlist enable row level security;
alter table public.mentor_offers enable row level security;
alter table public.classes enable row level security;
alter table public.class_rsvps enable row level security;
drop policy if exists lp_read on public.learning_pods;
create policy lp_read on public.learning_pods for select to authenticated using (true);
drop policy if exists lm_read on public.learning_members;
create policy lm_read on public.learning_members for select to authenticated using (true);
drop policy if exists lw_own on public.learning_waitlist;
create policy lw_own on public.learning_waitlist for select to authenticated using (user_id = auth.uid()::text);
drop policy if exists mo_read on public.mentor_offers;
create policy mo_read on public.mentor_offers for select to authenticated using (true);
drop policy if exists classes_read on public.classes;
create policy classes_read on public.classes for select to authenticated using (true);
drop policy if exists rsvp_read on public.class_rsvps;
create policy rsvp_read on public.class_rsvps for select to authenticated using (true);

-- ---------------------------------------------------------------- Skill Check
create or replace function public.start_skill_check(p_stack text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; last timestamptz; qids text[]; aid uuid; qs jsonb;
begin
  select last_skill_check into last from profiles where id = uid;
  if last is not null and last > now() - interval '14 days' then
    raise exception 'You can retake the Skill Check on %.', to_char(last + interval '14 days', 'DD Mon') using errcode = 'P0001';
  end if;
  -- Up to 4 questions per topic for this stack, plus the general topics, 10 in total.
  -- 7 questions from this stack's topics + 3 from general topics (arrays, Git...), topped up to 10 if a stack is small.
  select array_agg(id) into qids from (
    (select q.id from skill_questions q join skill_topics t on t.id = q.topic
      where p_stack = any(t.stacks) and not '*' = any(t.stacks) order by random() limit 7)
    union all
    (select q.id from skill_questions q join skill_topics t on t.id = q.topic
      where '*' = any(t.stacks) order by random() limit 3)
  ) x;
  if cardinality(coalesce(qids, '{}')) < 10 then
    qids := coalesce(qids, '{}') || array(select q.id from skill_questions q join skill_topics t on t.id = q.topic
      where '*' = any(t.stacks) and not q.id = any(coalesce(qids, '{}')) order by random() limit 10 - cardinality(coalesce(qids, '{}')));
  end if;
  if qids is null or cardinality(qids) < 5 then raise exception 'No questions for this stack yet.'; end if;
  insert into skill_attempts (user_id, stack, question_ids) values (uid, p_stack, qids) returning id into aid;
  select jsonb_agg(jsonb_build_object('id', q.id, 'topic', q.topic, 'topic_name', t.name, 'prompt', q.prompt, 'code', q.code, 'options', q.options) order by random())
    into qs from skill_questions q join skill_topics t on t.id = q.topic where q.id = any(qids);
  return jsonb_build_object('attempt_id', aid, 'seconds_per_question', 45, 'questions', qs);
end $$;

-- Joins (or opens) the Skill Pod for this stack and level: 8 to 12 people at the same level.
create or replace function public._join_skill_pod(p_uid text, p_stack text, p_level text) returns text
language plpgsql security definer set search_path = public as $$
declare cid text; n int; who text;
begin
  select name into who from profiles where id = p_uid;
  delete from conversation_members m using conversations c
    where m.conversation_id = c.id and c.kind = 'skill' and m.user_id = p_uid;   -- one Skill Pod at a time
  select c.id into cid from conversations c
    where c.kind = 'skill' and c.group_key like 'skill:' || lower(p_stack) || ':' || lower(p_level) || '%'
      and (select count(*) from conversation_members m where m.conversation_id = c.id) < 12
    order by c.created_at limit 1;
  if cid is null then
    select count(*) + 1 into n from conversations where kind = 'skill' and group_key like 'skill:' || lower(p_stack) || ':' || lower(p_level) || '%';
    insert into conversations (kind, title, emoji, description, group_key, level, max_size, streak, best_streak, last_active_date)
      values ('skill', 'Skill Pod · ' || p_stack || ' · ' || p_level || case when n > 1 then ' ' || n else '' end, '',
              'Devs at the same ' || p_stack || ' level pushing each other.', 'skill:' || lower(p_stack) || ':' || lower(p_level) || ':' || n,
              p_level, 12, 1, 1, current_date)
      returning id into cid;
  end if;
  insert into conversation_members (conversation_id, user_id, last_read_at) values (cid, p_uid, now()) on conflict do nothing;
  insert into messages (conversation_id, sender_id, type, body) values (cid, 'system', 'system', who || ' joined after the Skill Check');
  return cid;
end $$;

create or replace function public.submit_skill_check(p_attempt uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; a skill_attempts; v_total int; v_correct int; lvl text; topics jsonb;
  strong text[]; weak text[]; pod text;
begin
  select * into a from skill_attempts where id = p_attempt and user_id = uid for update;
  if a.id is null then raise exception 'Attempt not found.'; end if;
  if a.finished_at is not null then raise exception 'This Skill Check is already submitted.'; end if;

  with graded as (
    select q.topic, (sa.answer = (p_answers ->> q.id)::int) as ok
    from skill_questions q join skill_answers sa on sa.question_id = q.id
    where q.id = any(a.question_ids)
  ), per as (
    select g.topic, t.name, count(*) filter (where g.ok) as c, count(*) as n from graded g join skill_topics t on t.id = g.topic group by g.topic, t.name
  )
  select (select count(*) from graded), (select count(*) from graded where ok),
         coalesce((select jsonb_agg(jsonb_build_object('topic', topic, 'name', name, 'correct', c, 'total', n) order by c::float / n desc) from per), '[]'),
         coalesce((select array_agg(topic) from per where c::float / n >= 0.67), '{}'),
         coalesce((select array_agg(topic) from per where c::float / n < 0.5), '{}')
    into v_total, v_correct, topics, strong, weak;

  -- Levels (SPEC): Explorer, Builder, Shipper, Expert.
  lvl := case when v_correct * 10 >= v_total * 9 then 'Expert' when v_correct * 10 >= v_total * 7 then 'Shipper'
              when v_correct * 10 >= v_total * 4 then 'Builder' else 'Explorer' end;
  update skill_attempts set answers = p_answers, correct = v_correct, level = lvl, topic_scores = topics, finished_at = now() where id = a.id;
  update profiles set skill_level = lvl, skill_stack = a.stack, strengths = strong, weak_topics = weak, last_skill_check = now(),
    badges = case when 'Skill Check' = any(badges) then badges else badges || 'Skill Check'::text end
    where id = uid;
  pod := public._join_skill_pod(uid, a.stack, lvl);
  return jsonb_build_object('level', lvl, 'correct', v_correct, 'total', v_total, 'topics', topics,
    'strengths', to_jsonb(strong), 'weak', to_jsonb(weak), 'skill_pod', pod);
end $$;

-- ---------------------------------------------------------------- Learning Pods
-- Opens the next Learning Pod for a topic ("Flutter and Dart · Pod B") and staffs it from mentor offers.
create or replace function public._open_learning_pod(p_topic text) returns text
language plpgsql security definer set search_path = public as $$
declare tname text; n int; letter text; cid text; lp text; mentor text;
begin
  select name into tname from skill_topics where id = p_topic;
  select count(*) into n from learning_pods where topic = p_topic;
  letter := chr(65 + n);
  insert into conversations (kind, title, emoji, description, group_key, max_size, streak, best_streak, last_active_date)
    values ('learning', tname || ' · Pod ' || letter, '', 'Learning Pod for ' || tname || '. Weekly tasks, topic quizzes, live classes.',
            'learning:' || p_topic || ':' || letter, 28, 1, 1, current_date)
    returning id into cid;
  insert into learning_pods (topic, letter, conversation_id) values (p_topic, letter, cid) returning id into lp;
  -- Mentor: someone who offered this topic and is a mentor (or strong at it with 300+ Rep), mentoring fewer than 2 pods.
  select o.user_id into mentor from mentor_offers o join profiles p on p.id = o.user_id
    where o.topic = p_topic and (p.mentor_status = 'mentor' or (p_topic = any(p.strengths) and p.rep >= 300))
      and (select count(*) from learning_members m where m.user_id = o.user_id and m.role = 'mentor') < 2
    order by p.rep desc limit 1;
  if mentor is not null then perform public._staff(lp, mentor, 'mentor'); end if;
  -- Up to 2 sub-mentors: people strong at the topic who offered to help.
  perform public._staff(lp, x.user_id, 'submentor') from (
    select o.user_id from mentor_offers o join profiles p on p.id = o.user_id
    where o.topic = p_topic and o.user_id is distinct from mentor and p_topic = any(p.strengths)
      and not exists (select 1 from learning_members m where m.pod_id = lp and m.user_id = o.user_id)
    order by p.rep desc limit 2) x;
  insert into messages (conversation_id, sender_id, type, body)
    values (cid, 'system', 'system', tname || ' · Pod ' || letter || ' is open. ' ||
      case when mentor is null then 'A mentor joins as soon as one is available; sub-mentors and learners can start now.' else 'Your mentor is here.' end);
  return lp;
end $$;

create or replace function public._staff(p_pod text, p_uid text, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare cid text; who text;
begin
  select conversation_id into cid from learning_pods where id = p_pod;
  select name into who from profiles where id = p_uid;
  insert into learning_members (pod_id, user_id, role) values (p_pod, p_uid, p_role)
    on conflict (pod_id, user_id) do update set role = excluded.role;
  insert into conversation_members (conversation_id, user_id, role, last_read_at)
    values (cid, p_uid, case when p_role = 'learner' then 'member' else p_role end, now())
    on conflict (conversation_id, user_id) do update set role = excluded.role;
  if p_role = 'mentor' then update learning_pods set mentor_id = p_uid where id = p_pod; end if;
  insert into messages (conversation_id, sender_id, type, body)
    values (cid, 'system', 'system', who || ' joined as ' || case p_role when 'mentor' then 'mentor' when 'submentor' then 'sub-mentor' else 'learner' end);
  insert into notifications (user_id, icon, text, href)
    values (p_uid, 'graduation-cap', 'You''re now ' || case p_role when 'mentor' then 'the mentor' when 'submentor' then 'a sub-mentor' else 'a learner' end ||
      ' in ' || (select title from conversations where id = cid) || '.', '/learning/' || p_pod);
end $$;

-- Join a Learning Pod by pod id, or the first open one for a topic. Full topic: waitlist; 5 waiting opens a new Pod.
create or replace function public.join_learning(p_topic text default null, p_pod text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; lp text; t text; waiting int; learners int;
begin
  if p_pod is not null then
    select topic into t from learning_pods where id = p_pod;
    if t is null then raise exception 'Learning Pod not found.'; end if;
    select count(*) into learners from learning_members where pod_id = p_pod and role = 'learner';
    if learners >= (select max_learners from learning_pods where id = p_pod) then
      insert into learning_waitlist (topic, user_id) values (t, uid) on conflict do nothing;
      return jsonb_build_object('status', 'waitlisted', 'topic', t);
    end if;
    lp := p_pod;
  else
    t := p_topic;
    select l.id into lp from learning_pods l
      where l.topic = t and (select count(*) from learning_members m where m.pod_id = l.id and m.role = 'learner') < l.max_learners
      order by l.letter limit 1;
    if lp is null and not exists (select 1 from learning_pods where topic = t) then
      lp := public._open_learning_pod(t);      -- first Pod for a topic opens right away
    elsif lp is null then
      insert into learning_waitlist (topic, user_id) values (t, uid) on conflict do nothing;
      select count(*) into waiting from learning_waitlist where topic = t;
      if waiting >= 5 then
        lp := public._open_learning_pod(t);
        perform public._staff(lp, w.user_id, 'learner') from (select user_id from learning_waitlist where topic = t order by created_at limit 25) w;
        delete from learning_waitlist where topic = t and user_id in (select user_id from learning_members where pod_id = lp);
        return jsonb_build_object('status', 'joined', 'pod_id', lp, 'opened', true);
      end if;
      return jsonb_build_object('status', 'waitlisted', 'topic', t, 'waiting', waiting);
    end if;
  end if;
  if not exists (select 1 from learning_members where pod_id = lp and user_id = uid) then
    perform public._staff(lp, uid, 'learner');
  end if;
  delete from learning_waitlist where topic = t and user_id = uid;
  return jsonb_build_object('status', 'joined', 'pod_id', lp);
end $$;

create or replace function public.leave_learning(p_pod text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; cid text;
begin
  select conversation_id into cid from learning_pods where id = p_pod;
  delete from learning_members where pod_id = p_pod and user_id = uid;
  delete from conversation_members where conversation_id = cid and user_id = uid;
  update learning_pods set mentor_id = null where id = p_pod and mentor_id = uid;
end $$;

-- "Want a learning curve?" Yes: join Learning Pods for up to 3 areas to strengthen.
create or replace function public.set_learning_curve(p_yes boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; w text[]; t text; out jsonb := '[]';
begin
  update profiles set wants_learning = p_yes where id = uid;
  if not p_yes then return out; end if;
  select weak_topics into w from profiles where id = uid;
  foreach t in array coalesce(w[1:3], '{}') loop
    out := out || jsonb_build_array(public.join_learning(t, null) || jsonb_build_object('topic', t));
  end loop;
  return out;
end $$;

-- "Want to help others?" Records offers for strong topics and staffs Pods that need a mentor or sub-mentors.
create or replace function public.offer_mentor(p_topics text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; p profiles; t text; lp text; v_role text; out jsonb := '[]'; eligible boolean;
begin
  select * into p from profiles where id = uid;
  eligible := p.rep >= 300 and p.skill_level in ('Shipper', 'Expert');
  update profiles set mentor_status = case when eligible then 'mentor' when mentor_status = 'none' then 'offered' else mentor_status end where id = uid;
  foreach t in array p_topics loop
    insert into mentor_offers (user_id, topic) values (uid, t) on conflict do nothing;
    v_role := case when eligible and t = any(p.strengths) then 'mentor' when t = any(p.strengths) then 'submentor' else null end;
    lp := null;
    if v_role = 'mentor' then
      select id into lp from learning_pods where topic = t and mentor_id is null order by letter limit 1;
      if lp is null and not exists (select 1 from learning_pods where topic = t) then lp := public._open_learning_pod(t); end if;
    elsif v_role = 'submentor' then
      select l.id into lp from learning_pods l where l.topic = t
        and (select count(*) from learning_members m where m.pod_id = l.id and m.role = 'submentor') < 2 order by l.letter limit 1;
    end if;
    if lp is not null and v_role is not null and not exists (select 1 from learning_members where pod_id = lp and user_id = uid and role in ('mentor', 'submentor')) then
      perform public._staff(lp, uid, v_role);
    end if;
    out := out || jsonb_build_array(jsonb_build_object('topic', t, 'role', coalesce(v_role, 'offered'), 'pod_id', lp));
  end loop;
  if eligible then update profiles set title = coalesce(nullif(title, ''), 'Mentor') where id = uid; end if;
  return out;
end $$;

-- ---------------------------------------------------------------- live classes (announced to the whole community)
create or replace function public.schedule_class(p_pod text, p_title text, p_starts_at timestamptz, p_minutes int default 60) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; lp learning_pods; cid uuid; who text; tname text; tstacks text[]; when_txt text;
begin
  select * into lp from learning_pods where id = p_pod;
  if lp.id is null then raise exception 'Learning Pod not found.'; end if;
  if not exists (select 1 from learning_members where pod_id = p_pod and user_id = uid and role in ('mentor', 'submentor'))
     and not exists (select 1 from profiles where id = uid and is_admin) then
    raise exception 'Only this Pod''s mentor or sub-mentors can schedule classes.' using errcode = 'P0001';
  end if;
  if p_starts_at < now() then raise exception 'Pick a time in the future.' using errcode = 'P0001'; end if;
  if length(trim(p_title)) < 4 then raise exception 'Give the class a clear title.' using errcode = 'P0001'; end if;
  select name, stacks into tname, tstacks from skill_topics where id = lp.topic;
  select username into who from profiles where id = uid;
  when_txt := to_char(p_starts_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM') || ' IST';
  insert into classes (pod_id, topic, title, host_id, starts_at, minutes) values (p_pod, lp.topic, trim(p_title), uid, p_starts_at, p_minutes) returning id into cid;
  insert into class_rsvps (class_id, user_id) values (cid, uid) on conflict do nothing;
  -- Who hears about it: the Pod, everyone with the topic in their stack or weak areas, and the host's followers.
  insert into notifications (user_id, icon, text, href)
    select distinct u.id, 'video', '@' || who || ' is teaching "' || trim(p_title) || '" (' || tname || ') · ' || when_txt || '. Attend or join the Pod.', '/learning/' || p_pod
    from profiles u
    where u.id <> uid and (
      exists (select 1 from learning_members m where m.pod_id = p_pod and m.user_id = u.id)
      or u.stack && tstacks or lp.topic = any(u.weak_topics)
      or exists (select 1 from follows f where f.follower_id = u.id and f.following_id = uid));
  insert into messages (conversation_id, sender_id, type, body)
    values ('pool', 'system', 'system', 'Live class: "' || trim(p_title) || '" by @' || who || ' · ' || tname || ' · ' || when_txt || '. Open Learn to attend.');
  insert into messages (conversation_id, sender_id, type, body)
    values (lp.conversation_id, 'system', 'system', 'Class scheduled: "' || trim(p_title) || '" · ' || when_txt);
  update profiles set rep = rep + 30 where id = uid;   -- mentor perk: +30 Rep per class (SPEC)
  return cid;
end $$;

create or replace function public.rsvp_class(p_class uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_on then insert into class_rsvps (class_id, user_id) values (p_class, auth.uid()::text) on conflict do nothing;
  else delete from class_rsvps where class_id = p_class and user_id = auth.uid()::text; end if;
end $$;

revoke execute on function public._join_skill_pod(text, text, text), public._open_learning_pod(text), public._staff(text, text, text) from public, anon, authenticated;
grant execute on function public.start_skill_check(text), public.submit_skill_check(uuid, jsonb), public.join_learning(text, text),
  public.leave_learning(text), public.set_learning_curve(boolean), public.offer_mentor(text[]), public.schedule_class(text, text, timestamptz, int),
  public.rsvp_class(uuid, boolean) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['learning_pods', 'learning_members', 'classes', 'class_rsvps'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
