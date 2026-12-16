-- Pod mentors that are never missing, peer classes, class polls, easier groups, first-certificate reward.
--  * Every learning Pod always has a mentor. No certified member -> a random member becomes "acting mentor".
--  * When members certify (Skill Check >= 70% in the Pod's topic) the top scorer is OFFERED the mentor seat; on accept
--    it moves to them (acting mentor steps down). A certified mentor is only challenged by someone 5+ points higher.
--  * Mentor rule: highest certified score in the Pod (>= 70%). Rep no longer gates mentor (nobody had 300).
--  * Classes by acting mentors / captains / member polls are "peer" classes: rated, but kept out of the mentor ranking.
--  * Captains of study Pods and groups schedule classes; active members propose one and the chat votes (24 h poll).
--  * Groups: 3+ days on Shipyard and a confirmed email instead of 250 Rep.
--  * First certificate: +100 Rep and the Verified badge.

-- ================================================================ schema
alter table public.learning_pods add column if not exists mentor_acting boolean not null default false;

alter table public.classes add column if not exists peer boolean not null default false;
alter table public.classes add column if not exists conversation_id text references public.conversations(id) on delete cascade;
alter table public.classes alter column topic drop not null;
create index if not exists classes_conv_idx on public.classes(conversation_id, starts_at);

alter table public.mentor_ratings add column if not exists peer boolean not null default false;

create table if not exists public.pod_mentor_offers (
  pod_id     text not null references public.learning_pods(id) on delete cascade,
  user_id    text not null references public.profiles(id) on delete cascade,
  pct        int not null,
  status     text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'expired')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  primary key (pod_id, user_id)
);
alter table public.pod_mentor_offers enable row level security;
drop policy if exists pod_mentor_offers_own on public.pod_mentor_offers;
create policy pod_mentor_offers_own on public.pod_mentor_offers for select to authenticated using (user_id = (select auth.uid())::text);

create table if not exists public.class_proposals (
  id              uuid primary key default gen_random_uuid(),
  conversation_id text not null references public.conversations(id) on delete cascade,
  proposer_id     text not null references public.profiles(id) on delete cascade,
  title           text not null,
  starts_at       timestamptz not null,
  minutes         int not null,
  message_id      text,
  status          text not null default 'open' check (status in ('open', 'passed', 'failed', 'cancelled')),
  class_id        uuid,
  closes_at       timestamptz not null default now() + interval '24 hours',
  created_at      timestamptz not null default now()
);
create index if not exists class_proposals_open_idx on public.class_proposals(closes_at) where status = 'open';
alter table public.class_proposals enable row level security;  -- read through the chat's poll message

insert into public.badges_catalog (id, name, description, category, tier, how, rarity, icon, metric, target, notify, sort)
values ('verified_skill', 'Verified', 'Certified a skill on the Skill Check.', 'learning', 'bronze',
        'Score 70%+ on a topic in the certified Skill Check.', 'common', 'badge-check', null, null, true, 25)
on conflict (id) do nothing;

-- ================================================================ mentor eligibility: certified >= 70%, best score wins
create or replace function public._mentor_eligible(p_uid text, p_topic text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from profiles p where p.id = p_uid and not p.banned and coalesce(p.suspended_until, now() - interval '1 second') < now()
    and coalesce(public._cert_pct(p_uid, p_topic), 0) >= 70)
$$;

/** Moves the mentor seat of a Pod to p_uid. The old mentor becomes sub-mentor if certified, else learner. */
create or replace function public._set_pod_mentor(p_pod text, p_uid text, p_acting boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare lp learning_pods; who text; old text; tname text;
begin
  select * into lp from learning_pods where id = p_pod for update;
  if lp.id is null then return; end if;
  select name into tname from skill_topics where id = lp.topic;
  for old in select user_id from learning_members where pod_id = p_pod and role = 'mentor' and user_id <> p_uid loop
    update learning_members set role = case when public._mentor_eligible(old, lp.topic) then 'submentor' else 'learner' end
      where pod_id = p_pod and user_id = old;
    update conversation_members set role = case when public._mentor_eligible(old, lp.topic) then 'submentor' else 'member' end
      where conversation_id = lp.conversation_id and user_id = old;
    insert into notifications (user_id, icon, text, href)
      values (old, 'award', 'Your ' || coalesce(tname, '') || ' Pod has a new mentor. Thanks for leading it!', '/learning/' || p_pod);
  end loop;
  insert into learning_members (pod_id, user_id, role) values (p_pod, p_uid, 'mentor')
    on conflict (pod_id, user_id) do update set role = 'mentor';
  insert into conversation_members (conversation_id, user_id, role, last_read_at) values (lp.conversation_id, p_uid, 'mentor', now())
    on conflict (conversation_id, user_id) do update set role = 'mentor';
  update learning_pods set mentor_id = p_uid, mentor_acting = p_acting where id = p_pod;
  if not p_acting then
    update profiles set mentor_status = 'mentor' where id = p_uid and coalesce(mentor_status, 'none') <> 'mentor';
  end if;
  select coalesce(nullif(name, ''), username) into who from profiles where id = p_uid;
  insert into messages (conversation_id, sender_id, type, body)
    values (lp.conversation_id, 'system', 'system',
            case when p_acting then who || ' is the acting mentor until someone certifies. Take the ' || coalesce(tname, '') || ' Skill Check to compete for the seat.'
                 else who || ' is now the mentor: top certified score in the Pod.' end);
  insert into notifications (user_id, icon, text, href)
    values (p_uid, 'award',
            case when p_acting then 'You''re the acting mentor of ' || coalesce(tname, 'your') || ' Pod. You can schedule peer classes. Take the Skill Check to keep the seat.'
                 else 'You''re now the mentor of ' || coalesce(tname, 'your') || ' Pod.' end,
            '/learning/' || p_pod);
end $$;

/** Best certified member of a Pod who hasn't turned the seat down at this score (or higher). */
create or replace function public._pod_candidate(p_pod text) returns table (user_id text, pct int)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.user_id, c.pct
  from learning_members m
  join learning_pods lp on lp.id = m.pod_id
  join skill_certs c on c.user_id = m.user_id and c.topic = lp.topic and c.taken_at > now() - interval '365 days'
  join profiles p on p.id = m.user_id
  where m.pod_id = p_pod and m.role <> 'mentor' and c.pct >= 70 and not p.banned
    and not exists (select 1 from pod_mentor_offers o where o.pod_id = p_pod and o.user_id = m.user_id
                    and (o.status = 'pending' or (o.status in ('declined', 'expired') and o.pct >= c.pct)))
  order by c.pct desc, p.rep desc, random()
  limit 1
$$;

/**
 * Keeps a Pod staffed: no mentor -> a random member becomes acting mentor right away; a certified candidate who beats
 * the seat (acting mentor, or 5+ points over the certified mentor) gets an offer. Safe to call any time.
 */
create or replace function public._ensure_pod_mentor(p_pod text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare lp learning_pods; cur text; cur_pct int; cand record; tname text;
begin
  select * into lp from learning_pods where id = p_pod;
  if lp.id is null or lp.visibility <> 'public' then return; end if;
  select user_id into cur from learning_members where pod_id = p_pod and role = 'mentor' limit 1;
  if cur is null then
    -- Never zero mentors: pick a random member, preferring people who have been in the chat lately.
    select m.user_id into cur from learning_members m join profiles p on p.id = m.user_id
      left join conversation_members cm on cm.conversation_id = lp.conversation_id and cm.user_id = m.user_id
      where m.pod_id = p_pod and not p.banned
      order by (cm.last_read_at > now() - interval '7 days') desc nulls last, random() limit 1;
    if cur is null then return; end if;   -- empty Pod
    perform public._set_pod_mentor(p_pod, cur, not public._mentor_eligible(cur, lp.topic));
    select * into lp from learning_pods where id = p_pod;
  end if;
  if exists (select 1 from pod_mentor_offers where pod_id = p_pod and status = 'pending') then return; end if;
  select * into cand from public._pod_candidate(p_pod);
  if cand.user_id is null then return; end if;
  cur_pct := case when lp.mentor_acting then null else public._cert_pct(cur, lp.topic) end;
  if cur_pct is not null and cand.pct < cur_pct + 5 then return; end if;
  insert into pod_mentor_offers (pod_id, user_id, pct) values (p_pod, cand.user_id, cand.pct)
    on conflict (pod_id, user_id) do update set pct = excluded.pct, status = 'pending', created_at = now(), decided_at = null;
  select name into tname from skill_topics where id = lp.topic;
  insert into notifications (user_id, icon, text, href)
    values (cand.user_id, 'trophy', 'You have the top ' || coalesce(tname, '') || ' score in your Pod (' || cand.pct || '%). Want to be its mentor?',
            '/learning/' || p_pod || '?offer=1');
end $$;

/** Accept or decline the mentor seat. Declining passes it to the next best certified member. */
create or replace function public.respond_mentor_offer(p_pod text, p_accept boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; o pod_mentor_offers; lp learning_pods;
begin
  select * into o from pod_mentor_offers where pod_id = p_pod and user_id = uid and status = 'pending' for update;
  if o.pod_id is null then raise exception 'This offer has expired.' using errcode = 'P0001'; end if;
  select * into lp from learning_pods where id = p_pod;
  if p_accept then
    if not public._mentor_eligible(uid, lp.topic) then raise exception 'Your certificate for this topic is no longer valid.' using errcode = 'P0001'; end if;
    update pod_mentor_offers set status = 'accepted', decided_at = now() where pod_id = p_pod and user_id = uid;
    perform public._set_pod_mentor(p_pod, uid, false);
  else
    update pod_mentor_offers set status = 'declined', decided_at = now() where pod_id = p_pod and user_id = uid;
  end if;
  perform public._ensure_pod_mentor(p_pod);
end $$;
grant execute on function public.respond_mentor_offer(text, boolean) to authenticated;

/** My pending mentor offers (for the Pod screen and Learn). */
create or replace function public.my_mentor_offers() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('pod_id', o.pod_id, 'pct', o.pct, 'topic', lp.topic, 'topic_name', t.name, 'title', cv.title,
                                               'acting', lp.mentor_acting, 'mentor', (select coalesce(nullif(p.name, ''), p.username) from profiles p where p.id = lp.mentor_id))
                            order by o.created_at desc), '[]')
  from pod_mentor_offers o join learning_pods lp on lp.id = o.pod_id join conversations cv on cv.id = lp.conversation_id
  left join skill_topics t on t.id = lp.topic
  where o.user_id = auth.uid()::text and o.status = 'pending'
$$;
grant execute on function public.my_mentor_offers() to authenticated;

/** Pod mentor card: who leads, acting or certified, and how many members are verified in the topic. */
create or replace function public.pod_mentor_state(p_pod text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'mentor_id', lp.mentor_id, 'acting', lp.mentor_acting,
    'mentor_pct', public._cert_pct(lp.mentor_id, lp.topic),
    'members', (select count(*) from learning_members m where m.pod_id = lp.id),
    'verified', (select count(*) from learning_members m join skill_certs c on c.user_id = m.user_id and c.topic = lp.topic
                 where m.pod_id = lp.id and c.pct >= 70 and c.taken_at > now() - interval '365 days'),
    'my_pct', public._cert_pct(auth.uid()::text, lp.topic),
    'offer', exists (select 1 from pod_mentor_offers o where o.pod_id = lp.id and o.user_id = auth.uid()::text and o.status = 'pending'))
  from learning_pods lp where lp.id = p_pod
    and (exists (select 1 from learning_members m where m.pod_id = lp.id and m.user_id = auth.uid()::text) or lp.visibility = 'public')
$$;
grant execute on function public.pod_mentor_state(text) to authenticated;

-- ================================================================ triggers: certificates and Pod membership
create or replace function public._on_cert_change() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare lp text;
begin
  if new.pct >= 70 and (tg_op = 'INSERT' or coalesce(old.pct, 0) < 70)
     and not exists (select 1 from skill_certs c where c.user_id = new.user_id and c.topic <> new.topic and c.pct >= 70) then
    -- First certificate ever: +100 Rep and the Verified badge.
    perform public.add_rep(new.user_id, 'first_cert', 100, new.topic);
    perform public._award_badge(new.user_id, 'verified_skill', 'auto', true);
  end if;
  for lp in select m.pod_id from learning_members m join learning_pods l on l.id = m.pod_id where m.user_id = new.user_id and l.topic = new.topic loop
    perform public._ensure_pod_mentor(lp);
  end loop;
  return new;
end $$;
drop trigger if exists zz_cert_mentors on public.skill_certs;
create trigger zz_cert_mentors after insert or update of pct on public.skill_certs for each row execute function public._on_cert_change();

create or replace function public._on_pod_member_change() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;   -- our own role changes
  perform public._ensure_pod_mentor(coalesce(new.pod_id, old.pod_id));
  return null;
end $$;
drop trigger if exists zz_pod_member_mentor on public.learning_members;
create trigger zz_pod_member_mentor after insert or delete on public.learning_members for each row execute function public._on_pod_member_change();

-- ================================================================ classes: who can schedule
create or replace function public._class_notify(p_class uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare k classes; who text; conv text; when_txt text;
begin
  select * into k from classes where id = p_class;
  conv := coalesce(k.conversation_id, (select conversation_id from learning_pods where id = k.pod_id));
  select coalesce(nullif(name, ''), username) into who from profiles where id = k.host_id;
  when_txt := to_char(k.starts_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM') || ' IST';
  insert into messages (conversation_id, sender_id, type, body)
    values (conv, 'system', 'system', who || ' scheduled ' || case when k.peer then 'a peer class' else 'a class' end || ': "' || k.title || '" · ' || when_txt);
  insert into notifications (user_id, icon, text, href)
    select cm.user_id, 'calendar', who || ' scheduled "' || left(k.title, 60) || '" · ' || when_txt, '/chat/' || conv
    from conversation_members cm where cm.conversation_id = conv and cm.user_id <> k.host_id;
end $$;

/** True when the member has been active in this chat: 3+ messages in the last 30 days. */
create or replace function public._chat_active(p_conv text, p_uid text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select (select count(*) from messages m where m.conversation_id = p_conv and m.sender_id = p_uid and m.created_at > now() - interval '30 days'
          and m.type not in ('system', 'welcome')) >= 3
$$;

/** Can I schedule directly in this chat? 'direct' (mentor/sub-mentor/captain/admin), 'propose' (active member), or null. */
create or replace function public.class_rights(p_conv text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; cv conversations; r text; lr text;
begin
  select * into cv from conversations where id = p_conv;
  if cv.id is null or uid is null then return null; end if;
  if coalesce((select is_admin from profiles where id = uid), false) then return 'direct'; end if;
  select role into r from conversation_members where conversation_id = p_conv and user_id = uid;
  if r is null then return null; end if;
  if cv.kind = 'learning' then
    select m.role into lr from learning_members m join learning_pods l on l.id = m.pod_id where l.conversation_id = p_conv and m.user_id = uid;
    if lr in ('mentor', 'submentor', 'owner') then return 'direct'; end if;
  elsif cv.kind in ('pod', 'open') then
    if r = 'captain' then return 'direct'; end if;
  else
    return null;
  end if;
  return case when public._chat_active(p_conv, uid) then 'propose' else null end;
end $$;
grant execute on function public.class_rights(text) to authenticated;

create or replace function public._class_checks(p_title text, p_starts_at timestamptz, p_minutes int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from profiles where id = auth.uid()::text and (banned or suspended_until > now() or muted_until > now())) then
    raise exception 'Your account can''t schedule classes right now.' using errcode = 'P0001';
  end if;
  if p_starts_at < now() + interval '10 minutes' then raise exception 'Pick a time at least 10 minutes from now.' using errcode = 'P0001'; end if;
  if p_starts_at > now() + interval '60 days' then raise exception 'Schedule classes up to 60 days ahead.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_title, ''))) < 4 then raise exception 'Give the class a clear title.' using errcode = 'P0001'; end if;
  if length(p_title) > 120 then raise exception 'Class titles are 120 characters max.' using errcode = 'P0001'; end if;
  if p_minutes is null or p_minutes < 15 or p_minutes > 180 then raise exception 'Classes are 15 to 180 minutes.' using errcode = 'P0001'; end if;
  perform check_content(p_title);
end $$;

/**
 * Schedule a class in any Pod or group chat. Mentors / sub-mentors / captains / admins schedule directly.
 * Acting mentors and captains run "peer" classes (not counted in the mentor ranking).
 */
create or replace function public.schedule_chat_class(p_conv text, p_title text, p_starts_at timestamptz, p_minutes int default 60) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; cv conversations; lp learning_pods; cid uuid; peer boolean := true; n int;
begin
  if public.class_rights(p_conv) is distinct from 'direct' then
    raise exception 'Only the mentor, sub-mentors or captain can schedule here. Propose a class instead and let the chat vote.' using errcode = 'P0001';
  end if;
  perform public._class_checks(p_title, p_starts_at, p_minutes);
  select count(*) into n from classes where host_id = uid and created_at > now() - interval '1 day';
  if n >= 3 and not coalesce((select is_admin from profiles where id = uid), false) then
    raise exception 'You can schedule 3 classes a day. Try again tomorrow.' using errcode = 'P0001';
  end if;
  select * into cv from conversations where id = p_conv;
  select * into lp from learning_pods where conversation_id = p_conv;
  if lp.id is not null then
    peer := not (exists (select 1 from learning_members where pod_id = lp.id and user_id = uid and role in ('mentor', 'submentor'))
                 and public._mentor_eligible(uid, lp.topic));
  end if;
  insert into classes (pod_id, conversation_id, topic, title, host_id, starts_at, minutes, peer)
    values (lp.id, p_conv, lp.topic, trim(p_title), uid, p_starts_at, p_minutes, peer) returning id into cid;
  insert into class_rsvps (class_id, user_id) values (cid, uid) on conflict do nothing;
  perform public._class_notify(cid);
  return cid;
end $$;
grant execute on function public.schedule_chat_class(text, text, timestamptz, int) to authenticated;

-- Old entry point (learning Pod screen) keeps working and now also allows acting mentors (as peer classes).
create or replace function public.schedule_class(p_pod text, p_title text, p_starts_at timestamptz, p_minutes int default 60) returns uuid
language sql security definer set search_path = public, pg_temp as $$
  select public.schedule_chat_class((select conversation_id from learning_pods where id = p_pod), p_title, p_starts_at, p_minutes)
$$;

/** Active members propose a class: a Yes/No poll in the chat, decided after 24 hours (more yes than no, 3+ yes). */
create or replace function public.propose_class(p_conv text, p_title text, p_starts_at timestamptz, p_minutes int default 60) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; pid uuid; mid text; who text; when_txt text;
begin
  if public.class_rights(p_conv) is null then
    raise exception 'Be active in this chat first (3 messages this month) to propose a class.' using errcode = 'P0001';
  end if;
  perform public._class_checks(p_title, p_starts_at, p_minutes);
  if p_starts_at < now() + interval '25 hours' then
    raise exception 'Proposed classes need a day of voting: pick a time at least 25 hours from now.' using errcode = 'P0001';
  end if;
  if exists (select 1 from class_proposals where conversation_id = p_conv and proposer_id = uid and status = 'open') then
    raise exception 'You already have a class proposal being voted on here.' using errcode = 'P0001';
  end if;
  select coalesce(nullif(name, ''), username) into who from profiles where id = uid;
  when_txt := to_char(p_starts_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM') || ' IST';
  mid := 'm_' || replace(gen_random_uuid()::text, '-', '');
  insert into messages (id, conversation_id, sender_id, type, body, poll)
    values (mid, p_conv, uid, 'poll', '', jsonb_build_object(
      'question', who || ' wants to run a peer class: "' || trim(p_title) || '" · ' || when_txt || ' · ' || p_minutes || ' min. Should it happen? (voting closes in 24 h)',
      'options', jsonb_build_array(jsonb_build_object('text', 'Yes, I''m in', 'votes', jsonb_build_array(uid)),
                                   jsonb_build_object('text', 'No', 'votes', '[]'::jsonb)),
      'kind', 'class_proposal'));
  insert into class_proposals (conversation_id, proposer_id, title, starts_at, minutes, message_id)
    values (p_conv, uid, trim(p_title), p_starts_at, p_minutes, mid) returning id into pid;
  return pid;
end $$;
grant execute on function public.propose_class(text, text, timestamptz, int) to authenticated;

/** Cron: close proposals whose 24 hours are up. Passed -> the proposer hosts a peer class. */
create or replace function public._close_class_proposals() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare pr class_proposals; p jsonb; yes int; no int; cid uuid; lp learning_pods; n int := 0;
begin
  for pr in select * from class_proposals where status = 'open' and closes_at <= now() for update skip locked loop
    select poll into p from messages where id = pr.message_id;
    yes := coalesce(jsonb_array_length(p->'options'->0->'votes'), 0);
    no := coalesce(jsonb_array_length(p->'options'->1->'votes'), 0);
    if yes >= 3 and yes > no and pr.starts_at > now() then
      select * into lp from learning_pods where conversation_id = pr.conversation_id;
      insert into classes (pod_id, conversation_id, topic, title, host_id, starts_at, minutes, peer)
        values (lp.id, pr.conversation_id, lp.topic, pr.title, pr.proposer_id, pr.starts_at, pr.minutes, true) returning id into cid;
      insert into class_rsvps (class_id, user_id)
        select cid, v from jsonb_array_elements_text(p->'options'->0->'votes') v on conflict do nothing;
      update class_proposals set status = 'passed', class_id = cid where id = pr.id;
      perform public._class_notify(cid);
    else
      update class_proposals set status = 'failed' where id = pr.id;
      insert into messages (conversation_id, sender_id, type, body)
        values (pr.conversation_id, 'system', 'system', 'The vote on "' || pr.title || '" closed: ' || yes || ' yes, ' || no || ' no. It needed 3+ yes and more yes than no.');
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ================================================================ ratings: peer classes stay out of the ranking
create or replace function public._rating_peer() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.kind = 'class' then new.peer := coalesce((select peer from classes where id::text = new.ref_id), false); end if;
  return new;
end $$;
drop trigger if exists a_rating_peer on public.mentor_ratings;
create trigger a_rating_peer before insert on public.mentor_ratings for each row execute function public._rating_peer();

create or replace view public.mentor_ratings_counted as select * from public.mentor_ratings where not peer;
revoke all on public.mentor_ratings_counted from public, anon, authenticated;

-- ================================================================ groups: easier to start
create or replace function public.create_group(p_title text, p_emoji text, p_description text) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; cid text; who text; joined timestamptz; confirmed timestamptz;
begin
  select name, created_at into who, joined from profiles where id = uid;
  select email_confirmed_at into confirmed from auth.users where id::text = uid;
  if who is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if joined > now() - interval '3 days' then raise exception 'You can start a group after 3 days on Shipyard.' using errcode = 'P0001'; end if;
  if confirmed is null then raise exception 'Confirm your email to start a group.' using errcode = 'P0001'; end if;
  if (select count(*) from conversations where created_by = uid and kind = 'open' and created_at > now() - interval '7 days') >= 2 then
    raise exception 'You can start 2 groups a week.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_title, ''))) < 3 then raise exception 'Give the group a name.' using errcode = 'P0001'; end if;
  perform check_content(p_title || ' ' || coalesce(p_description, ''));
  insert into conversations(kind, title, emoji, description, created_by, last_active_date)
    values ('open', trim(p_title), coalesce(nullif(p_emoji, ''), '💬'), p_description, uid, current_date) returning id into cid;
  insert into conversation_members(conversation_id, user_id, role, last_read_at) values (cid, uid, 'captain', now());
  insert into messages(conversation_id, sender_id, type, body)
    values (cid, 'system', 'system', who || ' created the group. You''re the Captain 🧭');
  return cid;
end $$;

-- ================================================================ cron: expire stale offers, keep every Pod staffed, close polls
create or replace function public._pod_mentor_sweep() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare lp text; n int := 0;
begin
  update pod_mentor_offers set status = 'expired', decided_at = now() where status = 'pending' and created_at < now() - interval '48 hours';
  for lp in select id from learning_pods where visibility = 'public' loop
    perform public._ensure_pod_mentor(lp);
    n := n + 1;
  end loop;
  perform public._close_class_proposals();
  return n;
end $$;

revoke execute on function public._set_pod_mentor(text, text, boolean), public._pod_candidate(text), public._ensure_pod_mentor(text),
  public._on_cert_change(), public._on_pod_member_change(), public._class_notify(uuid), public._chat_active(text, text),
  public._class_checks(text, timestamptz, int), public._close_class_proposals(), public._rating_peer(), public._pod_mentor_sweep()
  from public, anon, authenticated;

select cron.unschedule('shipyard-pod-mentors') where exists (select 1 from cron.job where jobname = 'shipyard-pod-mentors');
select cron.schedule('shipyard-pod-mentors', '*/15 * * * *', 'select public._pod_mentor_sweep()');




-- ================================================================ access: chat classes are for the chat; ranking ignores peer classes

drop policy if exists classes_read on public.classes;
create policy classes_read on public.classes for select to authenticated
  using ((conversation_id is not null and pod_id is null
          and (public.is_member(conversation_id) or exists (select 1 from conversations x where x.id = conversation_id and x.kind = 'open')))
      or (conversation_id is null and pod_id is null)
      or (pod_id is not null and (public.pod_is_public(pod_id) or public.is_pod_member(pod_id)))
      or public.is_admin());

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
      or (cls.conversation_id is not null and exists (select 1 from conversation_members cm where cm.conversation_id = cls.conversation_id and cm.user_id = uid and cm.role = 'captain'))
      or exists (select 1 from learning_members m where m.pod_id = cls.pod_id and m.user_id = uid and m.role in ('mentor', 'submentor', 'owner'));
    -- Public classes are open to the whole community; private Pod classes only to that Pod's members.
    -- Chat classes (study Pods, groups) are for that chat's members; group classes are open like the group itself.
    allowed := host
      or (cls.conversation_id is not null and cls.pod_id is null
          and (public.is_member(cls.conversation_id) or exists (select 1 from conversations x where x.id = cls.conversation_id and x.kind = 'open')))
      or (cls.pod_id is null and cls.conversation_id is null)
      or (cls.pod_id is not null and (public.pod_is_public(cls.pod_id) or exists (select 1 from learning_members m where m.pod_id = cls.pod_id and m.user_id = uid)));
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
    and (cl.conversation_id is null or cl.pod_id is not null
         or exists (select 1 from conversations x where x.id = cl.conversation_id and x.kind = 'open')
         or public.is_member(cl.conversation_id))
    and not h.banned and not explore_blocked(uid, cl.host_id)
  order by cl.starts_at
  limit least(greatest(coalesce(p_limit, 12), 1), 50);
end $$;

create or replace function public.mentor_rating_summary(p_mentor text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'avg', round(avg(stars)::numeric, 2), 'count', count(*),
    'dist', jsonb_build_object('5', count(*) filter (where stars = 5), '4', count(*) filter (where stars = 4), '3', count(*) filter (where stars = 3),
                               '2', count(*) filter (where stars = 2), '1', count(*) filter (where stars = 1)),
    'classes', (select count(*) from classes cl where cl.host_id = p_mentor and not cl.peer and cl.starts_at < now()),
    'sessions', (select count(*) from mentor_slots s where s.mentor_id = p_mentor and s.status = 'booked' and s.starts_at < now()),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('stars', stars, 'comment', comment, 'kind', kind, 'at', created_at) order by created_at desc)
                        from (select * from mentor_ratings_counted where mentor_id = p_mentor and comment <> '' order by created_at desc limit 5) z), '[]'))
  from mentor_ratings_counted where mentor_id = p_mentor
$$;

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
      'certs', coalesce((select jsonb_agg(jsonb_build_object('topic', c.topic, 'name', t.name, 'pct', c.pct) order by c.pct desc)
                         from skill_certs c join skill_topics t on t.id = c.topic
                         where c.user_id = pe.id and c.pct >= 70 and c.taken_at > now() - interval '365 days'), '[]')) r
    from people pe left join stats s on s.mentor_id = pe.id
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
  ) t
$$;


-- Staff every existing Pod now.
select public._pod_mentor_sweep();
