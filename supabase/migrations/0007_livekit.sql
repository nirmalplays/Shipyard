-- 0007: LiveKit room tokens, signed inside Postgres so the API secret never reaches the app.
-- Secrets live in private.app_secrets (no client access) and are written by scripts/migrate.mjs from .env.local.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.app_secrets (key text primary key, value text not null);
revoke all on private.app_secrets from public, anon, authenticated;

create or replace function private.b64url(b bytea) returns text language sql immutable as $$
  select replace(replace(replace(replace(encode(b, 'base64'), E'\n', ''), '+', '-'), '/', '_'), '=', '')
$$;

-- Room names: "class_<uuid>" for live classes, "conv_<conversation id>" for voice/video in a chat.
create or replace function public.livekit_token(p_room text) returns jsonb
language plpgsql security definer set search_path = public, private, extensions as $$
declare
  uid text := auth.uid()::text; me profiles; k text; s text; url text; allowed boolean := false; host boolean := false;
  cls classes; conv text; hdr text; body text; sig text; now_s bigint := extract(epoch from now())::bigint;
begin
  select * into me from profiles where id = uid;
  if me.id is null then raise exception 'Sign in first.'; end if;
  if me.banned or me.suspended_until > now() then raise exception 'Your account can''t join calls right now.' using errcode = 'P0001'; end if;
  select value into k from private.app_secrets where key = 'LIVEKIT_API_KEY';
  select value into s from private.app_secrets where key = 'LIVEKIT_API_SECRET';
  select value into url from private.app_secrets where key = 'LIVEKIT_URL';
  if k is null or s is null or url is null then raise exception 'Calls are not configured yet.' using errcode = 'P0001'; end if;

  if p_room like 'class\_%' then
    select * into cls from classes where id = substr(p_room, 7)::uuid;
    if cls.id is null then raise exception 'Class not found.'; end if;
    host := cls.host_id = uid or exists (select 1 from learning_members m where m.pod_id = cls.pod_id and m.user_id = uid and m.role in ('mentor', 'submentor'));
    -- Classes are open to the whole community: anyone signed in can attend (RSVP is added automatically).
    allowed := true;
    insert into class_rsvps (class_id, user_id) values (cls.id, uid) on conflict do nothing;
  elsif p_room like 'conv\_%' then
    conv := substr(p_room, 6);
    allowed := public.is_member(conv) or public.is_public_group(conv);
    host := exists (select 1 from conversation_members where conversation_id = conv and user_id = uid and role in ('captain', 'mentor', 'submentor')) or me.is_admin;
  end if;
  if not allowed then raise exception 'You can''t join this room.' using errcode = 'P0001'; end if;

  hdr := private.b64url(convert_to('{"alg":"HS256","typ":"JWT"}', 'utf8'));
  body := private.b64url(convert_to(jsonb_build_object(
    'iss', k, 'sub', uid, 'name', me.name, 'nbf', now_s - 10, 'exp', now_s + 4 * 3600,
    'metadata', jsonb_build_object('username', me.username, 'host', host)::text,
    'video', jsonb_build_object('room', p_room, 'roomJoin', true, 'canPublish', true, 'canSubscribe', true,
                                'canPublishData', true, 'roomAdmin', host))::text, 'utf8'));
  sig := private.b64url(hmac(convert_to(hdr || '.' || body, 'utf8'), convert_to(s, 'utf8'), 'sha256'));
  return jsonb_build_object('url', url, 'token', hdr || '.' || body || '.' || sig, 'room', p_room, 'host', host);
end $$;
revoke execute on function public.livekit_token(text) from public, anon;
grant execute on function public.livekit_token(text) to authenticated;
