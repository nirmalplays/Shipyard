-- Invite codes that work (2026-12-16).
--  * Every member gets a personal referral code now (before, it was only made when they opened the Ambassadors page,
--    so friends were often given codes that didn't exist yet), and new members get one when their profile is created.
--  * check_invite_code(): checks a code while it's typed in onboarding and says whose it is, or what's wrong.

-- Backfill: a code for everyone who doesn't have one (runs as owner, so the style guard trigger doesn't reset it).
do $$
declare r record; code text;
begin
  for r in select id from profiles where referral_code is null loop
    loop
      code := 'SY' || upper(substr(md5(random()::text || clock_timestamp()::text || r.id), 1, 6));
      begin
        update profiles set referral_code = code where id = r.id;
        exit;
      exception when unique_violation then null;
      end;
    end loop;
  end loop;
end $$;

-- New members: give the code right after the profile row exists.
create or replace function public._give_referral_code() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare code text;
begin
  if new.referral_code is not null then return null; end if;
  loop
    code := 'SY' || upper(substr(md5(random()::text || clock_timestamp()::text || new.id), 1, 6));
    begin
      update profiles set referral_code = code where id = new.id and referral_code is null;
      exit;
    exception when unique_violation then null;
    end;
  end loop;
  return null;
end $$;
drop trigger if exists zz_give_referral_code on public.profiles;
create trigger zz_give_referral_code after insert on public.profiles for each row execute function public._give_referral_code();
revoke execute on function public._give_referral_code() from public, anon, authenticated;

/** Is this invite code usable by me? { ok, name } or { ok: false, error }. Never reveals more than the owner's name. */
create or replace function public.check_invite_code(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare uid text := auth.uid()::text; c text := upper(trim(coalesce(p_code, ''))); ic invite_codes; owner text; nm text; me profiles;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'Sign in first.'); end if;
  if length(c) < 5 then return jsonb_build_object('ok', false, 'error', 'Codes look like SY4F2A9C.'); end if;
  select * into me from profiles where id = uid;
  if me.id is not null and exists (select 1 from referrals where referred_id = uid) then
    return jsonb_build_object('ok', false, 'error', 'You''ve already used an invite code.');
  end if;
  if me.id is not null and me.created_at < now() - interval '14 days' then
    return jsonb_build_object('ok', false, 'error', 'Invite codes are for new members (first 14 days).');
  end if;
  select * into ic from invite_codes where code = c;
  if ic.code is not null then
    if ic.used_by is not null then return jsonb_build_object('ok', false, 'error', 'That code was already used.'); end if;
    if not exists (select 1 from ambassadors where user_id = ic.owner_id and active) then return jsonb_build_object('ok', false, 'error', 'That code is no longer active.'); end if;
    owner := ic.owner_id;
  else
    select id into owner from profiles where referral_code = c and not banned;
    if owner is null then return jsonb_build_object('ok', false, 'error', 'That code doesn''t exist. Check the letters and numbers.'); end if;
  end if;
  if owner = uid then return jsonb_build_object('ok', false, 'error', 'That''s your own code.'); end if;
  select coalesce(nullif(name, ''), username) into nm from profiles where id = owner;
  return jsonb_build_object('ok', true, 'name', nm);
end $$;
revoke execute on function public.check_invite_code(text) from public, anon;
grant execute on function public.check_invite_code(text) to authenticated;
