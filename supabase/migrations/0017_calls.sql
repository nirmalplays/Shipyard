-- 0017: In-app voice and video calls (WhatsApp / Instagram style) for DMs and group chats.
-- A call row is the ringing signal: callees' apps receive it over Realtime and show the incoming-call screen.
-- Media runs on LiveKit in the room "conv_<conversation id>" (token rules in livekit_token: members only).
-- The chat gets a call log line: "Missed voice call", "Video call · 4:12", "Call declined".
-- Idempotent.

create table if not exists public.calls (
  id              uuid primary key default gen_random_uuid(),
  conversation_id text not null references public.conversations(id) on delete cascade,
  caller_id       text not null references public.profiles(id) on delete cascade,
  kind            text not null check (kind in ('audio', 'video')),
  status          text not null default 'ringing' check (status in ('ringing', 'accepted', 'declined', 'missed', 'cancelled', 'ended')),
  created_at      timestamptz not null default now(),
  answered_at     timestamptz,
  ended_at        timestamptz,
  ended_by        text
);
create index if not exists calls_conv_idx on public.calls (conversation_id, created_at desc);
create index if not exists calls_ringing_idx on public.calls (status, created_at) where status in ('ringing', 'accepted');

alter table public.calls enable row level security;
drop policy if exists calls_read on public.calls;
create policy calls_read on public.calls for select to authenticated using (public.is_member(conversation_id));
-- No write policies: start_call / answer_call / end_call only.

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'calls') then
    execute 'alter publication supabase_realtime add table public.calls';
  end if;
end $$;

create or replace function public._call_log(c calls) returns void
language plpgsql security definer set search_path = public as $$
declare label text := case when c.kind = 'video' then 'video call' else 'voice call' end; secs int; body text;
begin
  if c.status = 'missed' then body := 'Missed ' || label;
  elsif c.status = 'declined' then body := (upper(left(label, 1)) || substr(label, 2)) || ' declined';
  elsif c.status = 'cancelled' then body := 'Cancelled ' || label;
  elsif c.status = 'ended' and c.answered_at is not null then
    secs := greatest(0, extract(epoch from (coalesce(c.ended_at, now()) - c.answered_at))::int);
    body := (upper(left(label, 1)) || substr(label, 2)) || ' · ' || (secs / 60) || ':' || lpad((secs % 60)::text, 2, '0');
  else body := (upper(left(label, 1)) || substr(label, 2)) || ' ended';
  end if;
  insert into messages (conversation_id, sender_id, type, body) values (c.conversation_id, 'system', 'system', body);
end $$;

/** Starts a call in a chat you belong to. Returns the call id. Rings everyone else in the chat. */
create or replace function public.start_call(p_conversation text, p_kind text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; me profiles; cv conversations; cid uuid; n int; other text;
begin
  select * into me from profiles where id = uid;
  if me.id is null then raise exception 'Sign in first.'; end if;
  if me.banned or me.suspended_until > now() then raise exception 'Your account can''t make calls right now.' using errcode = 'P0001'; end if;
  if p_kind not in ('audio', 'video') then raise exception 'Pick voice or video.' using errcode = 'P0001'; end if;
  select * into cv from conversations where id = p_conversation;
  if cv.id is null or not exists (select 1 from conversation_members where conversation_id = cv.id and user_id = uid) then
    raise exception 'You can only call chats you''re in.' using errcode = 'P0001';
  end if;
  if cv.kind = 'pool' then raise exception 'Calls aren''t available in The Pool. Start a group or DM instead.' using errcode = 'P0001'; end if;
  -- DMs: respect blocks and pending message requests.
  if cv.kind = 'dm' then
    select user_id into other from conversation_members where conversation_id = cv.id and user_id <> uid limit 1;
    if other is null then raise exception 'Nobody to call here.' using errcode = 'P0001'; end if;
    if exists (select 1 from blocks where (blocker_id = other and blocked_id = uid) or (blocker_id = uid and blocked_id = other)) then
      raise exception 'You can''t call this person.' using errcode = 'P0001';
    end if;
    if exists (select 1 from conversation_members where conversation_id = cv.id and user_id = other and accepted = false) then
      raise exception 'They haven''t accepted your message request yet.' using errcode = 'P0001';
    end if;
  end if;
  -- Close stale calls in this chat (ringing > 60 s, or "accepted" with no end after 6 h).
  update calls set status = case when status = 'ringing' then 'missed' else 'ended' end, ended_at = now()
    where conversation_id = cv.id and ((status = 'ringing' and created_at < now() - interval '60 seconds')
      or (status = 'accepted' and created_at < now() - interval '6 hours'));
  -- Join an ongoing call instead of starting a second one.
  select id into cid from calls where conversation_id = cv.id and status in ('ringing', 'accepted') order by created_at desc limit 1;
  if cid is not null then return cid; end if;
  select count(*) into n from calls where caller_id = uid and created_at > now() - interval '1 hour';
  if n >= 30 then raise exception 'You''ve started a lot of calls. Try again in a while.' using errcode = 'P0001'; end if;
  insert into calls (conversation_id, caller_id, kind) values (cv.id, uid, p_kind) returning id into cid;
  return cid;
end $$;

/** Callee accepts or declines. Declining a 1:1 call ends it; in groups it only means "not me". */
create or replace function public.answer_call(p_call uuid, p_accept boolean) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; c calls; cv conversations;
begin
  select * into c from calls where id = p_call for update;
  if c.id is null or not public.is_member(c.conversation_id) then raise exception 'Call not found.'; end if;
  if c.status not in ('ringing', 'accepted') then return c.status; end if;
  select * into cv from conversations where id = c.conversation_id;
  if p_accept then
    update calls set status = 'accepted', answered_at = coalesce(answered_at, now()) where id = p_call;
    return 'accepted';
  end if;
  if cv.kind = 'dm' and c.status = 'ringing' then
    update calls set status = 'declined', ended_at = now(), ended_by = uid where id = p_call returning * into c;
    perform public._call_log(c);
    return 'declined';
  end if;
  return c.status;
end $$;

/** Hang up. 1:1: ends the call for both. Caller hanging up before anyone answers = cancelled (missed for them). */
create or replace function public.end_call(p_call uuid, p_reason text default 'hangup') returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; c calls; cv conversations; who text;
begin
  select * into c from calls where id = p_call for update;
  if c.id is null or not public.is_member(c.conversation_id) then raise exception 'Call not found.'; end if;
  if c.status not in ('ringing', 'accepted') then return c.status; end if;
  select * into cv from conversations where id = c.conversation_id;
  if cv.kind <> 'dm' and c.status = 'accepted' and p_reason = 'hangup' and uid <> c.caller_id then
    return c.status;   -- leaving a group call doesn't end it for everyone
  end if;
  if c.status = 'ringing' then
    update calls set status = case when p_reason = 'timeout' or uid <> c.caller_id then 'missed' else 'cancelled' end,
      ended_at = now(), ended_by = uid where id = p_call returning * into c;
    select name into who from profiles where id = c.caller_id;
    insert into notifications (user_id, icon, text, href)
      select m.user_id, 'phone-missed', 'Missed ' || case when c.kind = 'video' then 'video' else 'voice' end || ' call from ' || coalesce(who, 'someone'), '/chat/' || c.conversation_id
      from conversation_members m where m.conversation_id = c.conversation_id and m.user_id <> c.caller_id;
  else
    update calls set status = 'ended', ended_at = now(), ended_by = uid where id = p_call returning * into c;
  end if;
  perform public._call_log(c);
  return c.status;
end $$;

revoke execute on function public._call_log(calls) from public, anon, authenticated;
revoke execute on function public.start_call(text, text), public.answer_call(uuid, boolean), public.end_call(uuid, text) from public, anon;
grant execute on function public.start_call(text, text), public.answer_call(uuid, boolean), public.end_call(uuid, text) to authenticated;
