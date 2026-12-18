-- 1:1 booking chat is opened by the mentor (2026-12-18). The student's request carries the agenda; the scheduling chat
-- stays closed until the mentor opens it (a button, or simply sending the first message). Then both can write.

alter table public.mentor_bookings add column if not exists chat_open boolean not null default false;
-- Requests made before this change: their first chat line was the learner's agenda (it's on the booking already).
delete from public.booking_messages m using public.mentor_bookings b
 where b.id = m.booking_id and m.sender_id = b.learner_id and m.body = b.agenda and not b.chat_open
   and m.id = (select min(x.id) from public.booking_messages x where x.booking_id = b.id);

create or replace function public._booking_json(b mentor_bookings, p_uid text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', b.id, 'role', case when b.mentor_id = p_uid then 'mentor' else 'learner' end,
    'mentor_id', b.mentor_id, 'learner_id', b.learner_id,
    'other_id', case when b.mentor_id = p_uid then b.learner_id else b.mentor_id end,
    'other_name', public._pname(case when b.mentor_id = p_uid then b.learner_id else b.mentor_id end),
    'other_username', (select username from profiles where id = case when b.mentor_id = p_uid then b.learner_id else b.mentor_id end),
    'starts_at', b.starts_at, 'minutes', b.minutes, 'topic', b.topic, 'topic_name', public._topic_name(b.topic),
    'agenda', b.agenda, 'link', b.link, 'status', b.status, 'kind', b.kind, 'proposals', to_jsonb(b.proposals),
    'proposed_by_me', b.proposed_by = p_uid, 'cancelled_by_me', b.cancelled_by = p_uid, 'cancel_reason', b.cancel_reason,
    'no_show_by', b.no_show_by, 'created_at', b.created_at,
    'joined', case when b.mentor_id = p_uid then b.mentor_joined_at is not null else b.learner_joined_at is not null end,
    'chat_open', b.chat_open,
    'rated', exists (select 1 from mentor_ratings r where r.rater_id = p_uid and r.kind = 'session' and r.ref_id = b.id::text))
$$;

/** Mentor: open the scheduling chat so the student can write too. */
create or replace function public.open_booking_chat(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; b mentor_bookings;
begin
  select * into b from mentor_bookings where id = p_id;
  if b.id is null or b.mentor_id <> uid then raise exception 'Only the mentor can open this chat.' using errcode = 'P0001'; end if;
  if b.chat_open then return; end if;
  update mentor_bookings set chat_open = true where id = p_id;
  perform public._booking_sys(p_id, public._pname(uid) || ' opened the chat.');
  perform public._booking_note(b.learner_id, public._pname(uid) || ' opened a chat about your 1:1. Talk it through there.', p_id);
end $$;
grant execute on function public.open_booking_chat(uuid) to authenticated;

create or replace function public.book_mentor(p_mentor text, p_at timestamptz, p_minutes int, p_topic text, p_agenda text, p_link text default '', p_tz text default 'Asia/Kolkata') returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; v_id uuid; v_tz text := coalesce(nullif(p_tz, ''), 'Asia/Kolkata');
begin
  perform public._learner_gate(uid, p_mentor);
  if not exists (select 1 from public._teach_topics(p_mentor) t where t.topic = p_topic) then raise exception 'Pick one of this mentor''s topics.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_agenda, ''))) < 10 then raise exception 'Say what you want help with (a sentence is enough).' using errcode = 'P0001'; end if;
  if coalesce(p_link, '') <> '' and (p_link !~* '^https://[^\s]+$' or length(p_link) > 300) then raise exception 'The link must be a full https:// address.' using errcode = 'P0001'; end if;
  if not exists (select 1 from pg_timezone_names where name = v_tz) then v_tz := 'Asia/Kolkata'; end if;
  perform pg_advisory_xact_lock(hashtext('mentor-book:' || p_mentor));
  if not exists (select 1 from public._mentor_grid(p_mentor, p_minutes, p_at, p_at) g where g.at = p_at and not g.busy) then
    raise exception 'That time was just requested by someone else or isn''t open any more. Pick another.' using errcode = 'P0001';
  end if;
  if public._busy_person(uid, p_at, p_minutes) then raise exception 'You already have a session at that time.' using errcode = 'P0001'; end if;
  insert into mentor_bookings (mentor_id, learner_id, minutes, topic, agenda, link, learner_tz, status, kind, proposals, proposed_by, proposed_at)
  values (p_mentor, uid, p_minutes, p_topic, left(trim(p_agenda), 600), coalesce(p_link, ''), v_tz, 'pending', 'slot', array[p_at], uid, now())
  returning id into v_id;
  perform public._booking_sys(v_id, public._pname(uid) || ' requested ' || public._fmt_at(p_at, public.me_tz(p_mentor)) || ' (' || p_minutes || ' min). Waiting for the mentor.');
  perform public._booking_note(p_mentor, public._pname(uid) || ' requested a 1:1 on ' || public._fmt_at(p_at, public.me_tz(p_mentor))
    || ' · ' || coalesce(public._topic_name(p_topic), 'session') || '. Accept it or suggest another time.', v_id);
  return v_id;
end $$;

create or replace function public.suggest_mentor_times(p_mentor text, p_times timestamptz[], p_minutes int, p_topic text, p_agenda text, p_link text default '', p_tz text default 'Asia/Kolkata') returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; v_id uuid; t timestamptz; v_tz text := coalesce(nullif(p_tz, ''), 'Asia/Kolkata');
begin
  perform public._learner_gate(uid, p_mentor);
  if not exists (select 1 from public._teach_topics(p_mentor) x where x.topic = p_topic) then raise exception 'Pick one of this mentor''s topics.' using errcode = 'P0001'; end if;
  if p_minutes not in (15, 30, 45, 60, 90) then raise exception 'Sessions are 15, 30, 45, 60 or 90 minutes.' using errcode = 'P0001'; end if;
  if coalesce(array_length(p_times, 1), 0) not between 1 and 3 then raise exception 'Suggest 1 to 3 times.' using errcode = 'P0001'; end if;
  foreach t in array p_times loop
    if t < now() + interval '2 hours' or t > now() + interval '60 days' then raise exception 'Suggest times between 2 hours and 60 days from now.' using errcode = 'P0001'; end if;
  end loop;
  if length(trim(coalesce(p_agenda, ''))) < 10 then raise exception 'Say what you want help with (a sentence is enough).' using errcode = 'P0001'; end if;
  if coalesce(p_link, '') <> '' and (p_link !~* '^https://[^\s]+$' or length(p_link) > 300) then raise exception 'The link must be a full https:// address.' using errcode = 'P0001'; end if;
  if not exists (select 1 from pg_timezone_names where name = v_tz) then v_tz := 'Asia/Kolkata'; end if;
  insert into mentor_bookings (mentor_id, learner_id, minutes, topic, agenda, link, learner_tz, status, kind, proposals, proposed_by, proposed_at)
  values (p_mentor, uid, p_minutes, p_topic, left(trim(p_agenda), 600), coalesce(p_link, ''), v_tz, 'pending', 'request',
          array(select distinct x from unnest(p_times) x order by x), uid, now())
  returning id into v_id;
  perform public._booking_sys(v_id, public._pname(uid) || ' suggested ' || array_to_string(array(select public._fmt_at(x, public.me_tz(p_mentor)) from unnest(p_times) x order by x), ', ') || '.');
  perform public._booking_note(p_mentor, public._pname(uid) || ' asked for a 1:1 at ' || array_length(p_times, 1)
    || case when array_length(p_times, 1) = 1 then ' time' else ' possible times' end || ' · ' || coalesce(public._topic_name(p_topic), 'session') || '. Pick one or suggest another.', v_id);
  return v_id;
end $$;

create or replace function public.send_booking_message(p_id uuid, p_body text) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; b mentor_bookings; other text; v_id bigint; v_body text := trim(coalesce(p_body, ''));
begin
  select * into b from mentor_bookings where id = p_id;
  if b.id is null or uid not in (b.mentor_id, b.learner_id) then raise exception 'Booking not found.' using errcode = 'P0001'; end if;
  if b.status not in ('pending', 'confirmed') and coalesce(b.decided_at, b.created_at) < now() - interval '7 days' then
    raise exception 'This chat is closed.' using errcode = 'P0001';
  end if;
  if v_body = '' then raise exception 'Write a message first.' using errcode = 'P0001'; end if;
  if uid = b.learner_id and not b.chat_open then
    raise exception 'The mentor opens this chat when they want to talk it through.' using errcode = 'P0001';
  end if;
  if uid = b.mentor_id and not b.chat_open then
    update mentor_bookings set chat_open = true where id = p_id;
  end if;
  if length(v_body) > 1000 then raise exception 'Keep messages under 1000 characters.' using errcode = 'P0001'; end if;
  if (select count(*) from booking_messages where booking_id = p_id and sender_id = uid and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Slow down a little.' using errcode = 'P0001';
  end if;
  insert into booking_messages (booking_id, sender_id, body) values (p_id, uid, v_body) returning id into v_id;
  other := case when uid = b.mentor_id then b.learner_id else b.mentor_id end;
  -- One notification per burst: skip if the other already has an unread chat note for this booking from the last 10 min.
  if not exists (select 1 from notifications n where n.user_id = other and n.href = '/booking/' || p_id::text and n.icon = 'message-circle'
                 and n.created_at > now() - interval '10 minutes') then
    insert into notifications (user_id, icon, text, href)
    values (other, 'message-circle', public._pname(uid) || ' (1:1 scheduling): ' || left(v_body, 80), '/booking/' || p_id::text);
  end if;
  return v_id;
end $$;
