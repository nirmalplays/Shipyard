-- AI Companion (2026-12-18): an opt-in, clearly labelled AI character members can chat with privately.
--  * profiles.is_ai: the app shows an "AI" tag next to this account everywhere.
--  * companion_optin: a member switches it on in Settings after confirming they're 18+; off hides the chat again.
--  * The companion is a bot_accounts row with persona.kind = 'companion' (see supabase/functions/bots); it only
--    answers members who have it switched on, never posts, never joins the Pool, and nobody else can DM it.

alter table public.profiles add column if not exists is_ai boolean not null default false;

-- Members can't label themselves AI (or remove the label from the companion).
create or replace function public._guard_is_ai() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.is_ai is distinct from old.is_ai and coalesce(auth.role(), '') <> 'service_role' and current_user not in ('postgres', 'supabase_admin') then
    new.is_ai := old.is_ai;
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard_is_ai on public.profiles;
create trigger profiles_guard_is_ai before update of is_ai on public.profiles for each row execute function public._guard_is_ai();

create table if not exists public.companion_optin (
  user_id            text primary key references public.profiles(id) on delete cascade,
  enabled            boolean not null default false,
  confirmed_adult_at timestamptz,
  updated_at         timestamptz not null default now()
);
alter table public.companion_optin enable row level security;
drop policy if exists "companion optin own" on public.companion_optin;
create policy "companion optin own" on public.companion_optin for select using (user_id = auth.uid()::text);

create or replace function public._companion_id() returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select user_id from bot_accounts where persona->>'kind' = 'companion' order by created_at limit 1
$$;

/** {enabled, adult, conv, companion:{id,name,username}} for the Settings row and the chat shortcut. */
create or replace function public.companion_status() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; cid text := public._companion_id(); o companion_optin; conv text;
begin
  if uid is null or cid is null then return jsonb_build_object('available', false); end if;
  select * into o from companion_optin where user_id = uid;
  select c.id into conv from conversations c where c.kind = 'dm'
    and exists (select 1 from conversation_members where conversation_id = c.id and user_id = cid)
    and exists (select 1 from conversation_members where conversation_id = c.id and user_id = uid) limit 1;
  return jsonb_build_object(
    'available', true,
    'enabled', coalesce(o.enabled, false),
    'adult', o.confirmed_adult_at is not null,
    'conv', conv,
    'companion', (select jsonb_build_object('id', id, 'name', name, 'username', username) from profiles where id = cid));
end $$;

/** Switch the companion on (needs the 18+ confirmation once) or off. On opens / restores the private chat; off hides it
 *  (the history stays and comes back if switched on again). Returns the chat id when on. */
create or replace function public.companion_set(p_on boolean, p_adult boolean default false) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; cid text := public._companion_id(); conv text; o companion_optin;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if cid is null then raise exception 'The AI companion isn''t available yet.' using errcode = 'P0001'; end if;
  select * into o from companion_optin where user_id = uid;
  if p_on and o.confirmed_adult_at is null and not coalesce(p_adult, false) then
    raise exception 'Confirm you are 18 or older to turn this on.' using errcode = 'P0001';
  end if;
  insert into companion_optin (user_id, enabled, confirmed_adult_at, updated_at)
  values (uid, p_on, case when p_on then now() end, now())
  on conflict (user_id) do update set enabled = excluded.enabled, updated_at = now(),
    confirmed_adult_at = coalesce(companion_optin.confirmed_adult_at, excluded.confirmed_adult_at);

  select c.id into conv from conversations c where c.kind = 'dm' and c.created_by = cid
    and exists (select 1 from conversation_members where conversation_id = c.id and user_id = cid)
    and (exists (select 1 from conversation_members where conversation_id = c.id and user_id = uid)
         or exists (select 1 from messages where conversation_id = c.id and sender_id = uid)) limit 1;

  if p_on then
    if conv is null then
      insert into conversations (kind, title, emoji, created_by) values ('dm', 'DM', '', cid) returning id into conv;
      insert into conversation_members (conversation_id, user_id, accepted) values (conv, cid, true);
    end if;
    insert into conversation_members (conversation_id, user_id, accepted) values (conv, uid, true)
      on conflict do nothing;
    update conversation_members set accepted = true where conversation_id = conv and user_id = uid;
    return conv;
  end if;
  if conv is not null then delete from conversation_members where conversation_id = conv and user_id = uid; end if;
  return null;
end $$;

revoke execute on function public.companion_set(boolean, boolean) from public, anon;
grant execute on function public.companion_set(boolean, boolean) to authenticated;
revoke execute on function public.companion_status() from public, anon;
grant execute on function public.companion_status() to authenticated;
revoke execute on function public._companion_id() from public, anon, authenticated;
