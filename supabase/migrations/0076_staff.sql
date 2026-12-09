-- Staff accounts for the admin website. The owner creates each employee's login (work email + password) inside the
-- admin console, picks their role and is the only one who can change a staff password. Staff cannot reset or change
-- their own password anywhere (the auth trigger below refuses it); only these owner functions can.
-- Roles: owner (everything, plus the Team page), admin (everything except Team), moderator (moderation pages only).
-- Nothing here changes how members sign in to the app.

create table if not exists public.staff (
  user_id text primary key references public.profiles (id) on delete cascade,
  email text not null,
  name text not null,
  role text not null check (role in ('owner', 'admin', 'moderator')),
  created_by text,
  created_at timestamptz not null default now()
);
alter table public.staff enable row level security;
drop policy if exists staff_read_own on public.staff;
create policy staff_read_own on public.staff for select using (user_id = auth.uid()::text);
revoke insert, update, delete on public.staff from anon, authenticated;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where user_id = auth.uid()::text and role = 'owner')
$$;

-- Staff passwords can only be set from the owner functions below (they flag the transaction first).
create or replace function public.staff_password_lock() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password
     and exists (select 1 from public.staff where user_id = new.id::text)
     and coalesce(current_setting('shipyard.staff_pw', true), '') <> '1' then
    raise exception 'Staff passwords can only be changed by the Shipyard owner in the admin console.';
  end if;
  return new;
end $$;
drop trigger if exists staff_password_lock on auth.users;
create trigger staff_password_lock before update on auth.users for each row execute function public.staff_password_lock();
grant execute on function public.staff_password_lock() to supabase_auth_admin;

/** Who am I on the admin website? Null unless I'm staff AND signed in with email + password (not Google). */
create or replace function public.staff_me() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when s.user_id is null then null
    else jsonb_build_object('role', s.role, 'name', s.name, 'email', s.email,
      'password_login', coalesce((auth.jwt() -> 'amr') @> '[{"method":"password"}]'::jsonb, false)) end
  from (select 1) one left join staff s on s.user_id = auth.uid()::text
$$;

create or replace function public.staff_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_owner() then raise exception 'Only the owner can manage staff.' using errcode = 'P0001'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'email', s.email, 'name', s.name, 'role', s.role,
             'created_at', s.created_at, 'last_sign_in_at', u.last_sign_in_at, 'is_me', s.user_id = auth.uid()::text)
           order by (s.role = 'owner') desc, s.created_at)
    from staff s left join auth.users u on u.id::text = s.user_id
  ), '[]'::jsonb);
end $$;

create or replace function public.staff_create(p_email text, p_password text, p_name text, p_role text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_email text := lower(trim(p_email));
  v_uid uuid;
  v_user text;
begin
  if not is_owner() then raise exception 'Only the owner can manage staff.' using errcode = 'P0001'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email.' using errcode = 'P0001'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'The password needs at least 8 characters.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Enter their name.' using errcode = 'P0001'; end if;
  if p_role not in ('admin', 'moderator') then raise exception 'Pick Admin or Moderator.' using errcode = 'P0001'; end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'That email already has a Shipyard account. Use a separate work email for staff.' using errcode = 'P0001';
  end if;

  v_uid := gen_random_uuid();
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
    crypt(p_password, gen_salt('bf', 10)), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('staff', true), now(), now(), '', '', '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at)
  values (gen_random_uuid(), v_uid, v_uid::text,
    jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true), 'email', now(), now());

  v_user := 'staff.' || substr(md5(v_email || clock_timestamp()::text), 1, 8);
  insert into profiles (id, username, name, role, stack, experience, goal, city, college, status_tag, bio, title)
  values (v_uid::text, v_user, trim(p_name), 'Shipyard team', '{}', 'advanced', 'job', '', '', 'Shipyard team',
    'Shipyard staff.', 'Shipyard ' || initcap(p_role));
  update profiles set is_admin = true where id = v_uid::text;
  insert into staff (user_id, email, name, role, created_by) values (v_uid::text, v_email, trim(p_name), p_role, auth.uid()::text);
  return jsonb_build_object('user_id', v_uid::text);
end $$;

create or replace function public.staff_set_password(p_user text, p_password text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_owner() then raise exception 'Only the owner can manage staff.' using errcode = 'P0001'; end if;
  if not exists (select 1 from staff where user_id = p_user) then raise exception 'Not a staff account.' using errcode = 'P0001'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'The password needs at least 8 characters.' using errcode = 'P0001'; end if;
  perform set_config('shipyard.staff_pw', '1', true);
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf', 10)), updated_at = now() where id::text = p_user;
  perform set_config('shipyard.staff_pw', '', true);
  -- Sign them out everywhere, except the owner changing their own password in this session.
  if p_user <> auth.uid()::text then delete from auth.sessions where user_id::text = p_user; end if;
end $$;

create or replace function public.staff_set_role(p_user text, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then raise exception 'Only the owner can manage staff.' using errcode = 'P0001'; end if;
  if p_role not in ('admin', 'moderator') then raise exception 'Pick Admin or Moderator.' using errcode = 'P0001'; end if;
  if exists (select 1 from staff where user_id = p_user and role = 'owner') then raise exception 'The owner''s role can''t be changed here.' using errcode = 'P0001'; end if;
  update staff set role = p_role where user_id = p_user;
  update profiles set title = 'Shipyard ' || initcap(p_role) where id = p_user;
end $$;

/** Takes away all access: staff row gone, admin flag off, signed out and blocked from signing in again. */
create or replace function public.staff_remove(p_user text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then raise exception 'Only the owner can manage staff.' using errcode = 'P0001'; end if;
  if exists (select 1 from staff where user_id = p_user and role = 'owner') then raise exception 'The owner can''t be removed.' using errcode = 'P0001'; end if;
  delete from staff where user_id = p_user;
  update profiles set is_admin = false where id = p_user;
  update auth.users set banned_until = 'infinity' where id::text = p_user;
  delete from auth.sessions where user_id::text = p_user;
end $$;

revoke all on function public.staff_me(), public.staff_list(), public.staff_create(text, text, text, text),
  public.staff_set_password(text, text), public.staff_set_role(text, text), public.staff_remove(text), public.is_owner() from public, anon;
grant execute on function public.staff_me(), public.staff_list(), public.staff_create(text, text, text, text),
  public.staff_set_password(text, text), public.staff_set_role(text, text), public.staff_remove(text), public.is_owner() to authenticated;
