-- 0016: Who runs a Learning Pod.
--
-- Public topic Pods (e.g. "Python · Pod A") are open to everyone and are run by a MENTOR, helped by up to 2 SUB-MENTORS.
--   * A mentor must have passed the Skill Check at Shipper/Expert, be strong in that topic and have 300+ Rep, and must have
--     offered to mentor it. Nobody is appointed by hand and nobody can make themselves mentor.
--   * Until a mentor exists the Pod is moderated by the Shipyard team (admins / Pool mods) and says so.
--   * If the mentor leaves, is banned, or is inactive for 14 days, the role passes automatically: first to an eligible
--     sub-mentor of that Pod, else to the next eligible person who offered the topic. Checked when they leave and nightly.
-- Private Pods are invite-only study groups any member can start for a topic: the creator is the OWNER (moderates,
--   invites with a code, can schedule classes for the Pod only). They earn no mentor perks or Rep and never appear in
--   public lists, Explore or community-wide announcements.
-- Idempotent.

-- ---------------------------------------------------------------- schema
alter table public.conversations drop constraint if exists conversations_kind_check;
alter table public.conversations add constraint conversations_kind_check
  check (kind in ('dm', 'pod', 'batch', 'stack', 'college', 'open', 'squad', 'pool', 'skill', 'learning', 'study'));

alter table public.learning_pods add column if not exists visibility text not null default 'public';
alter table public.learning_pods drop constraint if exists learning_pods_visibility_check;
alter table public.learning_pods add constraint learning_pods_visibility_check check (visibility in ('public', 'private'));
alter table public.learning_pods add column if not exists owner_id text references public.profiles(id) on delete set null;
alter table public.learning_pods add column if not exists title text;
alter table public.learning_pods add column if not exists invite_code text;
create unique index if not exists learning_pods_invite_code on public.learning_pods (invite_code) where invite_code is not null;

alter table public.learning_members drop constraint if exists learning_members_role_check;
alter table public.learning_members add constraint learning_members_role_check check (role in ('learner', 'submentor', 'mentor', 'owner'));

-- Membership check that does not recurse through learning_members' own policy.
create or replace function public.is_pod_member(p_pod text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from learning_members where pod_id = p_pod and user_id = auth.uid()::text)
$$;
create or replace function public.pod_is_public(p_pod text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select visibility = 'public' from learning_pods where id = p_pod), true)
$$;

-- ---------------------------------------------------------------- visibility (private Pods are members-only)
drop policy if exists lp_read on public.learning_pods;
create policy lp_read on public.learning_pods for select to authenticated
  using (visibility = 'public' or public.is_pod_member(id) or public.is_admin());
drop policy if exists lm_read on public.learning_members;
create policy lm_read on public.learning_members for select to authenticated
  using (public.pod_is_public(pod_id) or public.is_pod_member(pod_id) or public.is_admin());
drop policy if exists classes_read on public.classes;
create policy classes_read on public.classes for select to authenticated
  using (pod_id is null or public.pod_is_public(pod_id) or public.is_pod_member(pod_id) or public.is_admin());

-- Explore's live-class list skips private Pods.
create or replace function public.explore_classes(p_limit int default 12)
returns table (class_id uuid, title text, topic text, topic_name text, host_id text, host_name text, host_username text,
  pod_id text, starts_at timestamptz, minutes int, going bigint, attending boolean, live boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare uid text := auth.uid()::text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  return query
  select cl.id, cl.title, cl.topic, coalesce(st.name, cl.topic), cl.host_id, h.name, h.username, cl.pod_id, cl.starts_at, cl.minutes,
    (select count(*) from class_rsvps r where r.class_id = cl.id),
    exists (select 1 from class_rsvps r where r.class_id = cl.id and r.user_id = uid),
    (cl.starts_at - interval '10 minutes' <= now() and now() <= cl.starts_at + make_interval(mins => cl.minutes))
  from classes cl
  join profiles h on h.id = cl.host_id
  left join skill_topics st on st.id = cl.topic
  where cl.starts_at + make_interval(mins => cl.minutes) > now() and cl.starts_at < now() + interval '14 days'
    and coalesce(to_jsonb(cl) ->> 'status', 'scheduled') not in ('cancelled', 'canceled', 'no_show', 'ended')
    and (cl.pod_id is null or public.pod_is_public(cl.pod_id))
    and not h.banned and not explore_blocked(uid, cl.host_id)
  order by cl.starts_at
  limit least(greatest(coalesce(p_limit, 12), 1), 50);
end $$;

-- ---------------------------------------------------------------- mentor eligibility and hand-over
create or replace function public._mentor_eligible(p_uid text, p_topic text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.id = p_uid and not p.banned and coalesce(p.suspended_until, now() - interval '1 second') < now()
    and p.rep >= 300 and p.skill_level in ('Shipper', 'Expert') and p_topic = any(p.strengths))
$$;

/** Fills a public Pod's empty mentor seat: an eligible sub-mentor of the Pod first, then the next eligible offer. */
create or replace function public._fill_mentor(p_pod text) returns text
language plpgsql security definer set search_path = public as $$
declare lp learning_pods; who text;
begin
  select * into lp from learning_pods where id = p_pod;
  if lp.id is null or lp.visibility <> 'public' or lp.mentor_id is not null then return lp.mentor_id; end if;
  select m.user_id into who from learning_members m join profiles p on p.id = m.user_id
    where m.pod_id = p_pod and m.role = 'submentor' and public._mentor_eligible(m.user_id, lp.topic)
    order by p.rep desc limit 1;
  if who is null then
    select o.user_id into who from mentor_offers o join profiles p on p.id = o.user_id
      where o.topic = lp.topic and public._mentor_eligible(o.user_id, lp.topic)
        and not exists (select 1 from learning_members x where x.pod_id = p_pod and x.user_id = o.user_id and x.role = 'mentor')
        and (select count(*) from learning_members m join learning_pods l on l.id = m.pod_id
             where m.user_id = o.user_id and m.role = 'mentor' and l.visibility = 'public') < 2
        and exists (select 1 from presence pr where pr.user_id = o.user_id and pr.last_seen_at > now() - interval '14 days')
      order by p.rep desc limit 1;
  end if;
  if who is not null then
    perform public._staff(p_pod, who, 'mentor');
  else
    insert into messages (conversation_id, sender_id, type, body)
      select lp.conversation_id, 'system', 'system',
        'This Pod is looking for a mentor. Until one joins, the Shipyard team moderates it and sub-mentors can run classes. '
        || 'Strong in this topic? Take the Skill Check and offer to mentor from Learn.'
      where not exists (select 1 from messages where conversation_id = lp.conversation_id and sender_id = 'system'
                        and body like 'This Pod is looking for a mentor.%' and created_at > now() - interval '7 days');
  end if;
  return who;
end $$;

/** Removes someone from a Pod's mentor seat (left, banned or inactive) and fills it. */
create or replace function public._vacate_mentor(p_pod text, p_uid text, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare lp learning_pods;
begin
  select * into lp from learning_pods where id = p_pod;
  if lp.id is null then return; end if;
  update learning_pods set mentor_id = null where id = p_pod and mentor_id = p_uid;
  delete from mentor_offers where user_id = p_uid and topic = lp.topic;   -- they can offer again when back
  update learning_members set role = 'learner' where pod_id = p_pod and user_id = p_uid and role = 'mentor';
  update conversation_members set role = 'member' where conversation_id = lp.conversation_id and user_id = p_uid and role = 'mentor';
  if p_reason = 'inactive' then
    insert into notifications (user_id, icon, text, href)
      values (p_uid, 'graduation-cap', 'You were away for 14 days, so ' || (select title from conversations where id = lp.conversation_id)
        || ' has a new mentor. Offer again from Learn whenever you''re back.', '/learn');
  end if;
  insert into messages (conversation_id, sender_id, type, body)
    values (lp.conversation_id, 'system', 'system', 'The mentor seat is open.');
  perform public._fill_mentor(p_pod);
end $$;

-- Leaving: mentors hand over; private owners hand over to the longest-standing member, or the Pod closes if empty.
create or replace function public.leave_learning(p_pod text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; lp learning_pods; next_owner text;
begin
  select * into lp from learning_pods where id = p_pod;
  if lp.id is null then raise exception 'Learning Pod not found.'; end if;
  if lp.visibility = 'private' and lp.owner_id = uid then
    select user_id into next_owner from learning_members where pod_id = p_pod and user_id <> uid order by joined_at limit 1;
    if next_owner is null then
      delete from conversations where id = lp.conversation_id;   -- cascades the Pod, members and classes
      return;
    end if;
    update learning_pods set owner_id = next_owner where id = p_pod;
    update learning_members set role = 'owner' where pod_id = p_pod and user_id = next_owner;
    update conversation_members set role = 'captain' where conversation_id = lp.conversation_id and user_id = next_owner;
    perform notify_user(next_owner, 'graduation-cap', 'You''re now the owner of ' || coalesce(lp.title, 'your private Pod') || '.', '/learning/' || p_pod);
  end if;
  delete from learning_members where pod_id = p_pod and user_id = uid;
  delete from conversation_members where conversation_id = lp.conversation_id and user_id = uid;
  if lp.visibility = 'public' and lp.mentor_id = uid then
    delete from mentor_offers where user_id = uid and topic = lp.topic;   -- leaving withdraws the offer for this topic
    update learning_pods set mentor_id = null where id = p_pod;
    perform public._fill_mentor(p_pod);
  end if;
end $$;

-- Nightly: inactive (14 days) or banned mentors step down; empty mentor seats are filled when someone qualifies.
create or replace function public.learning_governance_job() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    select l.id, l.mentor_id, case when p.banned then 'banned' else 'inactive' end as reason
    from learning_pods l join profiles p on p.id = l.mentor_id
    left join presence pr on pr.user_id = l.mentor_id
    where l.visibility = 'public'
      and (p.banned or coalesce(pr.last_seen_at, p.created_at) < now() - interval '14 days')
  loop
    perform public._vacate_mentor(r.id, r.mentor_id, r.reason);
  end loop;
  for r in select id from learning_pods where visibility = 'public' and mentor_id is null loop
    perform public._fill_mentor(r.id);
  end loop;
end $$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'shipyard-learning-governance';
    perform cron.schedule('shipyard-learning-governance', '15 21 * * *', 'select public.learning_governance_job()');
  end if;
end $$;

-- ---------------------------------------------------------------- public Pods: opening, joining, offering (public only)
create or replace function public._open_learning_pod(p_topic text) returns text
language plpgsql security definer set search_path = public as $$
declare tname text; n int; letter text; cid text; lp text;
begin
  select name into tname from skill_topics where id = p_topic;
  select count(*) into n from learning_pods where topic = p_topic and visibility = 'public';
  letter := chr(65 + n);
  insert into conversations (kind, title, emoji, description, group_key, max_size, streak, best_streak, last_active_date)
    values ('learning', tname || ' · Pod ' || letter, '', 'Learning Pod for ' || tname || '. Weekly tasks, topic quizzes, live classes.',
            'learning:' || p_topic || ':' || letter, 28, 1, 1, current_date)
    returning id into cid;
  insert into learning_pods (topic, letter, conversation_id) values (p_topic, letter, cid) returning id into lp;
  insert into messages (conversation_id, sender_id, type, body)
    values (cid, 'system', 'system', tname || ' · Pod ' || letter || ' is open.');
  perform public._fill_mentor(lp);
  -- Up to 2 sub-mentors: people strong at the topic who offered to help.
  perform public._staff(lp, x.user_id, 'submentor') from (
    select o.user_id from mentor_offers o join profiles p on p.id = o.user_id
    where o.topic = p_topic and p_topic = any(p.strengths) and not p.banned
      and not exists (select 1 from learning_members m where m.pod_id = lp and m.user_id = o.user_id)
    order by p.rep desc limit 2) x;
  return lp;
end $$;

create or replace function public.join_learning(p_topic text default null, p_pod text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; lp text; t text; waiting int; learners int; vis text;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if p_pod is not null then
    select topic, visibility into t, vis from learning_pods where id = p_pod;
    if t is null then raise exception 'Learning Pod not found.'; end if;
    if vis = 'private' and not exists (select 1 from learning_members where pod_id = p_pod and user_id = uid) then
      raise exception 'This is a private Pod. Ask its owner for the invite code.' using errcode = 'P0001';
    end if;
    select count(*) into learners from learning_members where pod_id = p_pod and role = 'learner';
    if learners >= (select max_learners from learning_pods where id = p_pod) then
      if vis = 'private' then raise exception 'This Pod is full.' using errcode = 'P0001'; end if;
      insert into learning_waitlist (topic, user_id) values (t, uid) on conflict do nothing;
      return jsonb_build_object('status', 'waitlisted', 'topic', t);
    end if;
    lp := p_pod;
  else
    t := p_topic;
    select l.id into lp from learning_pods l
      where l.topic = t and l.visibility = 'public'
        and (select count(*) from learning_members m where m.pod_id = l.id and m.role = 'learner') < l.max_learners
      order by l.letter limit 1;
    if lp is null and not exists (select 1 from learning_pods where topic = t and visibility = 'public') then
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

create or replace function public.offer_mentor(p_topics text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; p profiles; t text; lp text; v_role text; out jsonb := '[]'; eligible boolean;
begin
  select * into p from profiles where id = uid;
  if p.id is null then raise exception 'Sign in first.'; end if;
  eligible := p.rep >= 300 and p.skill_level in ('Shipper', 'Expert');
  update profiles set mentor_status = case when eligible then 'mentor' when mentor_status = 'none' then 'offered' else mentor_status end where id = uid;
  foreach t in array coalesce(p_topics, '{}') loop
    if not exists (select 1 from skill_topics where id = t) then continue; end if;
    insert into mentor_offers (user_id, topic) values (uid, t) on conflict do nothing;
    v_role := case when public._mentor_eligible(uid, t) then 'mentor' when t = any(p.strengths) then 'submentor' else null end;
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
end $$;

-- ---------------------------------------------------------------- private Pods
create or replace function public.create_private_pod(p_topic text, p_title text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; me profiles; code text; cid text; lp text; tname text; ttl text := trim(coalesce(p_title, ''));
begin
  select * into me from profiles where id = uid;
  if me.id is null then raise exception 'Sign in first.'; end if;
  if me.banned or me.suspended_until > now() or me.muted_until > now() then raise exception 'Your account can''t start Pods right now.' using errcode = 'P0001'; end if;
  if me.created_at > now() - interval '24 hours' then raise exception 'New accounts can start a private Pod after 24 hours.' using errcode = 'P0001'; end if;
  select name into tname from skill_topics where id = p_topic;
  if tname is null then raise exception 'Pick a topic.' using errcode = 'P0001'; end if;
  if length(ttl) < 3 or length(ttl) > 40 then raise exception 'Pod names are 3 to 40 characters.' using errcode = 'P0001'; end if;
  perform check_content(ttl);
  if (select count(*) from learning_pods where owner_id = uid and visibility = 'private') >= 3 then
    raise exception 'You can own 3 private Pods. Close one first.' using errcode = 'P0001';
  end if;
  loop
    code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    exit when not exists (select 1 from learning_pods where invite_code = code);
  end loop;
  insert into conversations (kind, title, emoji, description, max_size, streak, best_streak, last_active_date)
    values ('study', ttl, '', 'Private study Pod for ' || tname || '. Invite only.', 26, 0, 0, current_date)
    returning id into cid;
  insert into learning_pods (topic, letter, conversation_id, visibility, owner_id, title, invite_code)
    values (p_topic, 'P' || code, cid, 'private', uid, ttl, code) returning id into lp;
  insert into learning_members (pod_id, user_id, role) values (lp, uid, 'owner');
  insert into conversation_members (conversation_id, user_id, role, last_read_at) values (cid, uid, 'captain', now());
  insert into messages (conversation_id, sender_id, type, body)
    values (cid, 'system', 'system', me.name || ' started this private Pod. Share the invite code ' || code || ' with people you want to study with.');
  return jsonb_build_object('pod_id', lp, 'code', code, 'conversation_id', cid);
end $$;

create or replace function public.join_private_pod(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; me profiles; lp learning_pods; n int;
begin
  select * into me from profiles where id = uid;
  if me.id is null then raise exception 'Sign in first.'; end if;
  if me.banned or me.suspended_until > now() then raise exception 'Your account can''t join Pods right now.' using errcode = 'P0001'; end if;
  -- Brute-force guard: 15 code attempts an hour (logged as rep_events with 0 points would pollute Rep, so use notifications-free table).
  insert into private_pod_attempts (user_id) values (uid);
  select count(*) into n from private_pod_attempts where user_id = uid and created_at > now() - interval '1 hour';
  if n > 15 then raise exception 'Too many tries. Wait an hour and check the code with the Pod owner.' using errcode = 'P0001'; end if;
  select * into lp from learning_pods where invite_code = upper(trim(coalesce(p_code, ''))) and visibility = 'private';
  if lp.id is null then raise exception 'That invite code doesn''t match any Pod.' using errcode = 'P0001'; end if;
  if exists (select 1 from learning_members where pod_id = lp.id and user_id = uid) then
    return jsonb_build_object('status', 'joined', 'pod_id', lp.id);
  end if;
  if exists (select 1 from blocks b where (b.blocker_id = lp.owner_id and b.blocked_id = uid) or (b.blocker_id = uid and b.blocked_id = lp.owner_id)) then
    raise exception 'You can''t join this Pod.' using errcode = 'P0001';
  end if;
  if (select count(*) from learning_members where pod_id = lp.id and role = 'learner') >= lp.max_learners then
    raise exception 'This Pod is full.' using errcode = 'P0001';
  end if;
  insert into learning_members (pod_id, user_id, role) values (lp.id, uid, 'learner');
  insert into conversation_members (conversation_id, user_id, role, last_read_at) values (lp.conversation_id, uid, 'member', now())
    on conflict (conversation_id, user_id) do nothing;
  insert into messages (conversation_id, sender_id, type, body) values (lp.conversation_id, 'system', 'system', me.name || ' joined');
  if lp.owner_id is not null then
    perform notify_user(lp.owner_id, 'users', me.name || ' joined ' || coalesce(lp.title, 'your private Pod') || '.', '/learning/' || lp.id);
  end if;
  return jsonb_build_object('status', 'joined', 'pod_id', lp.id);
end $$;

create table if not exists public.private_pod_attempts (
  id bigserial primary key,
  user_id text not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists private_pod_attempts_user on public.private_pod_attempts (user_id, created_at);
alter table public.private_pod_attempts enable row level security;   -- no policies: server functions only

/** Owner (or admin) tools for a private Pod: 'remove' a member, 'new_code', 'make_owner', 'close'. */
create or replace function public.manage_private_pod(p_pod text, p_action text, p_user text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; lp learning_pods; code text;
begin
  select * into lp from learning_pods where id = p_pod;
  if lp.id is null or lp.visibility <> 'private' then raise exception 'Private Pod not found.'; end if;
  if lp.owner_id is distinct from uid and not public.is_admin() then raise exception 'Only the Pod owner can do that.' using errcode = 'P0001'; end if;
  if p_action = 'remove' then
    if p_user is null or p_user = lp.owner_id then raise exception 'Pick a member to remove.' using errcode = 'P0001'; end if;
    delete from learning_members where pod_id = p_pod and user_id = p_user;
    delete from conversation_members where conversation_id = lp.conversation_id and user_id = p_user;
    insert into messages (conversation_id, sender_id, type, body)
      values (lp.conversation_id, 'system', 'system', coalesce((select name from profiles where id = p_user), 'A member') || ' was removed by the owner.');
    return jsonb_build_object('ok', true);
  elsif p_action = 'new_code' then
    loop
      code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
      exit when not exists (select 1 from learning_pods where invite_code = code);
    end loop;
    update learning_pods set invite_code = code where id = p_pod;
    return jsonb_build_object('code', code);
  elsif p_action = 'make_owner' then
    if not exists (select 1 from learning_members where pod_id = p_pod and user_id = p_user) then raise exception 'They need to be in the Pod.' using errcode = 'P0001'; end if;
    update learning_members set role = 'learner' where pod_id = p_pod and user_id = lp.owner_id;
    update conversation_members set role = 'member' where conversation_id = lp.conversation_id and user_id = lp.owner_id;
    update learning_pods set owner_id = p_user where id = p_pod;
    update learning_members set role = 'owner' where pod_id = p_pod and user_id = p_user;
    update conversation_members set role = 'captain' where conversation_id = lp.conversation_id and user_id = p_user;
    perform notify_user(p_user, 'graduation-cap', 'You''re now the owner of ' || coalesce(lp.title, 'a private Pod') || '.', '/learning/' || p_pod);
    return jsonb_build_object('ok', true);
  elsif p_action = 'close' then
    delete from conversations where id = lp.conversation_id;
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'Unknown action.';
end $$;

-- ---------------------------------------------------------------- classes: owners of private Pods teach their own Pod
create or replace function public.schedule_class(p_pod text, p_title text, p_starts_at timestamptz, p_minutes int default 60) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; lp learning_pods; cid uuid; who text; tname text; tstacks text[]; when_txt text; n int; admin boolean;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  select * into lp from learning_pods where id = p_pod;
  if lp.id is null then raise exception 'Learning Pod not found.'; end if;
  admin := coalesce((select is_admin from profiles where id = uid), false);
  if not exists (select 1 from learning_members where pod_id = p_pod and user_id = uid
                 and (role in ('mentor', 'submentor') or (role = 'owner' and lp.visibility = 'private'))) and not admin then
    raise exception 'Only this Pod''s mentor, sub-mentors or owner can schedule classes.' using errcode = 'P0001';
  end if;
  if exists (select 1 from profiles where id = uid and (banned or suspended_until > now() or muted_until > now())) then
    raise exception 'Your account can''t schedule classes right now.' using errcode = 'P0001';
  end if;
  if p_starts_at < now() then raise exception 'Pick a time in the future.' using errcode = 'P0001'; end if;
  if p_starts_at > now() + interval '60 days' then raise exception 'Schedule classes up to 60 days ahead.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_title, ''))) < 4 then raise exception 'Give the class a clear title.' using errcode = 'P0001'; end if;
  if length(p_title) > 120 then raise exception 'Class titles are 120 characters max.' using errcode = 'P0001'; end if;
  if p_minutes is null or p_minutes < 15 or p_minutes > 180 then raise exception 'Classes are 15 to 180 minutes.' using errcode = 'P0001'; end if;
  perform check_content(p_title);
  select count(*) into n from classes where host_id = uid and created_at > now() - interval '1 day';
  if n >= 3 and not admin then raise exception 'You can schedule 3 classes a day. Try again tomorrow.' using errcode = 'P0001'; end if;
  select name, stacks into tname, tstacks from skill_topics where id = lp.topic;
  select username into who from profiles where id = uid;
  when_txt := to_char(p_starts_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM') || ' IST';
  insert into classes (pod_id, topic, title, host_id, starts_at, minutes) values (p_pod, lp.topic, trim(p_title), uid, p_starts_at, p_minutes) returning id into cid;
  insert into class_rsvps (class_id, user_id) values (cid, uid) on conflict do nothing;
  if lp.visibility = 'private' then
    -- Private Pods: only the Pod hears about it. No community announcement.
    insert into notifications (user_id, icon, text, href)
      select m.user_id, 'video', '@' || who || ' scheduled "' || trim(p_title) || '" in ' || coalesce(lp.title, 'your Pod') || ' · ' || when_txt || '.', '/learning/' || p_pod
      from learning_members m where m.pod_id = p_pod and m.user_id <> uid;
  else
    insert into notifications (user_id, icon, text, href)
      select distinct u.id, 'video', '@' || who || ' is teaching "' || trim(p_title) || '" (' || tname || ') · ' || when_txt || '. Attend or join the Pod.', '/learning/' || p_pod
      from profiles u
      where u.id <> uid and not u.banned and (
        exists (select 1 from learning_members m where m.pod_id = p_pod and m.user_id = u.id)
        or u.stack && tstacks or lp.topic = any(u.weak_topics)
        or exists (select 1 from follows f where f.follower_id = u.id and f.following_id = uid));
    insert into messages (conversation_id, sender_id, type, body)
      values ('pool', 'system', 'system', 'Live class: "' || trim(p_title) || '" by @' || who || ' · ' || tname || ' · ' || when_txt || '. Open Learn to attend.');
  end if;
  insert into messages (conversation_id, sender_id, type, body)
    values (lp.conversation_id, 'system', 'system', 'Class scheduled: "' || trim(p_title) || '" · ' || when_txt);
  return cid;
end $$;

-- Rep for teaching is a public-mentor perk only: private Pod classes never pay out.
create or replace function public._award_class_rep(p_class uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare cls classes; n int; earned int; pts int;
begin
  select * into cls from classes where id = p_class for update;
  if cls.id is null or cls.rep_awarded_at is not null or cls.host_joined_at is null then return false; end if;
  if cls.pod_id is not null and not public.pod_is_public(cls.pod_id) then return false; end if;
  select count(*) into n from class_rsvps where class_id = p_class and user_id <> cls.host_id;
  if n < 2 then return false; end if;
  update classes set rep_awarded_at = now() where id = p_class;
  select coalesce(sum(points), 0) into earned from rep_events
    where user_id = cls.host_id and action = 'Taught a live class'
      and created_at >= (today_ist()::timestamp at time zone 'Asia/Kolkata');
  pts := least(30, 30 - earned);
  if pts > 0 then
    perform add_rep(cls.host_id, 'Taught a live class', pts, p_class::text);
    perform notify_user(cls.host_id, 'graduation-cap', 'You taught "' || cls.title || '" (+' || pts || ' Rep).', '/learning/' || coalesce(cls.pod_id, ''));
  end if;
  return true;
end $$;

-- ---------------------------------------------------------------- grants
revoke execute on function public._mentor_eligible(text, text), public._fill_mentor(text), public._vacate_mentor(text, text, text),
  public.learning_governance_job(), public._open_learning_pod(text), public._award_class_rep(uuid) from public, anon, authenticated;
revoke execute on function public.is_pod_member(text), public.pod_is_public(text), public.leave_learning(text),
  public.join_learning(text, text), public.offer_mentor(text[]), public.create_private_pod(text, text), public.join_private_pod(text),
  public.manage_private_pod(text, text, text), public.schedule_class(text, text, timestamptz, int), public.explore_classes(int) from public, anon;
grant execute on function public.is_pod_member(text), public.pod_is_public(text), public.leave_learning(text),
  public.join_learning(text, text), public.offer_mentor(text[]), public.create_private_pod(text, text), public.join_private_pod(text),
  public.manage_private_pod(text, text, text), public.schedule_class(text, text, timestamptz, int), public.explore_classes(int) to authenticated;

-- ---------------------------------------------------------------- calls: private Pod classes are members-only; owners host
create or replace function public.livekit_token(p_room text) returns jsonb
language plpgsql security definer set search_path = public, private, extensions as $$
declare
  uid text := auth.uid()::text; me profiles; k text; s text; url text; allowed boolean := false; host boolean := false;
  publish boolean := false; cls classes; conv text; hdr text; body text; sig text; now_s bigint := extract(epoch from now())::bigint;
begin
  select * into me from profiles where id = uid;
  if me.id is null then raise exception 'Sign in first.'; end if;
  if me.banned or me.suspended_until > now() then raise exception 'Your account can''t join calls right now.' using errcode = 'P0001'; end if;
  select value into k from private.app_secrets where key = 'LIVEKIT_API_KEY';
  select value into s from private.app_secrets where key = 'LIVEKIT_API_SECRET';
  select value into url from private.app_secrets where key = 'LIVEKIT_URL';
  if k is null or s is null or url is null then raise exception 'Calls are not configured yet.' using errcode = 'P0001'; end if;

  if p_room like 'class\_%' then
    begin
      select * into cls from classes where id = substr(p_room, 7)::uuid;
    exception when invalid_text_representation then
      raise exception 'Class not found.';
    end;
    if cls.id is null then raise exception 'Class not found.'; end if;
    host := cls.host_id = uid or me.is_admin
      or exists (select 1 from learning_members m where m.pod_id = cls.pod_id and m.user_id = uid and m.role in ('mentor', 'submentor', 'owner'));
    -- Public classes are open to the whole community; private Pod classes only to that Pod's members.
    allowed := cls.pod_id is null or public.pod_is_public(cls.pod_id) or host
      or exists (select 1 from learning_members m where m.pod_id = cls.pod_id and m.user_id = uid);
    publish := host;           -- only hosts can use camera, mic and screen share
    if allowed then insert into class_rsvps (class_id, user_id) values (cls.id, uid) on conflict do nothing; end if;
    if now() between cls.starts_at - interval '10 minutes' and cls.starts_at + make_interval(mins => cls.minutes) then
      if cls.host_id = uid and cls.host_joined_at is null then
        update classes set host_joined_at = now() where id = cls.id;
      end if;
      perform public._award_class_rep(cls.id);
    end if;
  elsif p_room like 'conv\_%' or p_room like 'mock\_%' then
    conv := substr(p_room, position('_' in p_room) + 1);
    allowed := public.is_member(conv) or public.is_public_group(conv);
    host := exists (select 1 from conversation_members where conversation_id = conv and user_id = uid and role in ('captain', 'mentor', 'submentor')) or me.is_admin;
    publish := true;
  end if;
  if not allowed then raise exception 'You can''t join this room.' using errcode = 'P0001'; end if;

  hdr := private.b64url(convert_to('{"alg":"HS256","typ":"JWT"}', 'utf8'));
  body := private.b64url(convert_to(jsonb_build_object(
    'iss', k, 'sub', uid, 'name', me.name, 'nbf', now_s - 10, 'exp', now_s + 4 * 3600,
    'metadata', jsonb_build_object('username', me.username, 'host', host)::text,
    'video', jsonb_build_object('room', p_room, 'roomJoin', true, 'canPublish', publish, 'canSubscribe', true,
                                'canPublishData', true, 'roomAdmin', host))::text, 'utf8'));
  sig := private.b64url(hmac(convert_to(hdr || '.' || body, 'utf8'), convert_to(s, 'utf8'), 'sha256'));
  return jsonb_build_object('url', url, 'token', hdr || '.' || body || '.' || sig, 'room', p_room, 'host', host, 'can_publish', publish);
end $$;
revoke execute on function public.livekit_token(text) from public, anon;
grant execute on function public.livekit_token(text) to authenticated;

