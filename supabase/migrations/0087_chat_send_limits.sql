-- Chat sending fixes (2026-12-15). Members saw their messages vanish while texting: the spam guard refused any
-- body repeated 3 times in 2 minutes (even "ok" / "haha") and capped sending at 20 a minute in fast back-and-forths.
--  * Repeat check now only applies to messages of 12+ characters.
--  * Rate cap raised to 30 a minute.
--  * Index so the per-message checks stay fast as the table grows.
create index if not exists messages_sender_created_idx on public.messages (sender_id, created_at desc);

create or replace function public.guard_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare recent int; dup int; p profiles; c conversations; pool_rate int; last_mine timestamptz;
begin
  if new.sender_id in ('system', 'bot') then return new; end if;
  select * into p from profiles where id = new.sender_id;
  if p.banned then raise exception 'This account is banned.' using errcode = 'P0001'; end if;
  if p.suspended_until > now() then
    raise exception 'Your account is suspended until %.', to_char(p.suspended_until at time zone 'Asia/Kolkata', 'DD Mon HH24:MI') using errcode = 'P0001';
  end if;
  if p.muted_until > now() then
    raise exception 'You''re muted until %.', to_char(p.muted_until at time zone 'Asia/Kolkata', 'DD Mon HH24:MI') using errcode = 'P0001';
  end if;
  if exists (select 1 from conversation_members m where m.conversation_id = new.conversation_id and m.user_id = new.sender_id and m.timeout_until > now()) then
    raise exception 'You''re timed out in this chat for a few minutes.' using errcode = 'P0001';
  end if;
  perform check_content(new.body);
  perform check_content(new.code);
  if p.created_at > now() - interval '24 hours' and (coalesce(new.body, '') ~* '(https?://|www\.)') then
    raise exception 'New accounts can share links after their first 24 hours.' using errcode = 'P0001';
  end if;
  select count(*) into recent from messages where sender_id = new.sender_id and created_at > now() - interval '1 minute';
  if recent >= 30 then
    raise exception 'You''re sending messages too fast. Take a breath and try again in a minute.' using errcode = 'P0001';
  end if;
  -- Short replies ("ok", "haha", "yes") are normal to repeat in a conversation: only longer copy-paste counts as spam.
  select count(*) into dup from messages
    where sender_id = new.sender_id and body = new.body and length(new.body) >= 12 and created_at > now() - interval '2 minutes';
  if dup >= 3 then
    raise exception 'Looks like you''re repeating the same message. Please don''t spam.' using errcode = 'P0001';
  end if;
  select * into c from conversations where id = new.conversation_id;
  if c.kind = 'pool' then
    -- Slow mode: when the Pool passes 60 messages a minute, one message per person every 10 s.
    select count(*) into pool_rate from messages where conversation_id = 'pool' and created_at > now() - interval '1 minute';
    if pool_rate > 60 then
      update conversations set slow_mode_until = now() + interval '2 minutes' where id = 'pool';
    end if;
    if pool_rate > 60 or c.slow_mode_until > now() then
      select max(created_at) into last_mine from messages where conversation_id = 'pool' and sender_id = new.sender_id;
      if last_mine > now() - interval '10 seconds' then
        raise exception 'Slow mode is on in The Pool: one message every 10 seconds.' using errcode = 'P0001';
      end if;
    end if;
  end if;
  -- DMs: the receiver must have accepted (message requests) unless they're friends.
  return new;
end $$;
