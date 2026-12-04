-- 0061: Push notifications. Devices register FCM tokens; new notifications and chat messages call the `push` Edge
-- Function (via pg_net), which fans out to the right devices with Firebase Cloud Messaging. The shared secret lives in
-- Vault as 'push_secret' (set by scripts, never in a migration). Idempotent.

create extension if not exists pg_net;

create table if not exists public.push_tokens (
  token text primary key,
  user_id text not null,
  platform text not null default 'android',
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user on public.push_tokens(user_id);
alter table public.push_tokens enable row level security;
drop policy if exists push_tokens_own on public.push_tokens;
create policy push_tokens_own on public.push_tokens for all to authenticated
  using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);

-- Registers (or moves) a device token to the caller.
create or replace function public.register_push_token(p_token text, p_platform text default 'android') returns void
language sql security definer set search_path to 'public' as $$
  insert into push_tokens (token, user_id, platform, updated_at) values (p_token, auth.uid()::text, p_platform, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
$$;
grant execute on function public.register_push_token(text, text) to authenticated;
create or replace function public.unregister_push_token(p_token text) returns void
language sql security definer set search_path to 'public' as $$
  delete from push_tokens where token = p_token and user_id = auth.uid()::text;
$$;
grant execute on function public.unregister_push_token(text) to authenticated;

create or replace function public._push(payload jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
declare secret text;
begin
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'push_secret' limit 1;
  if secret is null then return; end if;
  perform net.http_post(
    url := 'https://kklbobgywdycxymfzkoz.supabase.co/functions/v1/push',
    body := payload,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret),
    timeout_milliseconds := 5000);
exception when others then
  -- Never block the insert because a push failed.
  null;
end $$;

create or replace function public._push_notification() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._push(jsonb_build_object('kind', 'notification', 'id', new.id));
  return null;
end $$;
drop trigger if exists zz_push on public.notifications;
create trigger zz_push after insert on public.notifications for each row execute function public._push_notification();

create or replace function public._push_message() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.sender_id = 'bot' or new.deleted_at is not null then return null; end if;
  perform public._push(jsonb_build_object('kind', 'message', 'id', new.id));
  return null;
end $$;
drop trigger if exists zz_push on public.messages;
create trigger zz_push after insert on public.messages for each row execute function public._push_message();
