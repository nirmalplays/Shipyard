-- Fixes for 0099: Pod roles decide class rights before chat membership, and public learning Pod classes are announced to
-- the community (The Pool + interested members) again, like before.

create or replace function public.class_rights(p_conv text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; cv conversations; r text; lr text;
begin
  select * into cv from conversations where id = p_conv;
  if cv.id is null or uid is null then return null; end if;
  if coalesce((select is_admin from profiles where id = uid), false) then return 'direct'; end if;
  -- Learning Pods (public 'learning' and private 'study' chats) go by Pod roles.
  if exists (select 1 from learning_pods where conversation_id = p_conv) then
    select m.role into lr from learning_members m join learning_pods l on l.id = m.pod_id where l.conversation_id = p_conv and m.user_id = uid;
    if lr in ('mentor', 'submentor', 'owner') then return 'direct'; end if;
    if lr is null then return null; end if;
  elsif cv.kind in ('pod', 'open') then
    select role into r from conversation_members where conversation_id = p_conv and user_id = uid;
    if r is null then return null; end if;
    if r = 'captain' then return 'direct'; end if;
  else
    return null;
  end if;
  return case when public._chat_active(p_conv, uid) then 'propose' else null end;
end $$;

create or replace function public._class_notify(p_class uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare k classes; lp learning_pods; who text; conv text; when_txt text; tname text; tstacks text[]; label text;
begin
  select * into k from classes where id = p_class;
  select * into lp from learning_pods where id = k.pod_id;
  conv := coalesce(k.conversation_id, lp.conversation_id);
  select username into who from profiles where id = k.host_id;
  when_txt := to_char(k.starts_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM') || ' IST';
  label := case when k.peer then 'Peer class' else 'Class' end;
  insert into messages (conversation_id, sender_id, type, body)
    values (conv, 'system', 'system', label || ' scheduled: "' || k.title || '" by @' || who || ' · ' || when_txt);
  if lp.id is not null and lp.visibility = 'public' then
    -- Public learning Pod: the community hears about it (Pod, matching stacks / weak topics, followers) + The Pool.
    select name, stacks into tname, tstacks from skill_topics where id = lp.topic;
    insert into notifications (user_id, icon, text, href)
      select distinct u.id, 'video', '@' || who || ' is teaching "' || k.title || '" (' || coalesce(tname, '') || ') · ' || when_txt || '. Attend or join the Pod.', '/learning/' || lp.id
      from profiles u
      where u.id <> k.host_id and not u.banned and (
        exists (select 1 from learning_members m where m.pod_id = lp.id and m.user_id = u.id)
        or u.stack && tstacks or lp.topic = any(u.weak_topics)
        or exists (select 1 from follows f where f.follower_id = u.id and f.following_id = k.host_id));
    insert into messages (conversation_id, sender_id, type, body)
      values ('pool', 'system', 'system', 'Live class: "' || k.title || '" by @' || who || ' · ' || coalesce(tname, '') || ' · ' || when_txt || '. Open Learn to attend.');
  elsif lp.id is not null then
    -- Private Pod: only the Pod.
    insert into notifications (user_id, icon, text, href)
      select m.user_id, 'video', '@' || who || ' scheduled "' || k.title || '" · ' || when_txt || '.', '/learning/' || lp.id
      from learning_members m where m.pod_id = lp.id and m.user_id <> k.host_id;
  else
    -- Study Pod or group: its members.
    insert into notifications (user_id, icon, text, href)
      select cm.user_id, 'calendar', '@' || who || ' scheduled "' || left(k.title, 60) || '" · ' || when_txt, '/chat/' || conv
      from conversation_members cm where cm.conversation_id = conv and cm.user_id <> k.host_id;
  end if;
end $$;
revoke execute on function public._class_notify(uuid) from public, anon, authenticated;

-- Signed-in members only (Supabase grants EXECUTE to PUBLIC by default).
revoke execute on function public.class_rights(text), public.schedule_chat_class(text, text, timestamptz, int), public.propose_class(text, text, timestamptz, int),
  public.verified_skills(text), public.certified_topics(), public.pod_leaderboard(text), public.respond_mentor_offer(text, boolean),
  public.my_mentor_offers(), public.pod_mentor_state(text) from public, anon;
grant execute on function public.class_rights(text), public.schedule_chat_class(text, text, timestamptz, int), public.propose_class(text, text, timestamptz, int),
  public.verified_skills(text), public.certified_topics(), public.pod_leaderboard(text), public.respond_mentor_offer(text, boolean),
  public.my_mentor_offers(), public.pod_mentor_state(text) to authenticated;
