-- Roles + verified mark, personal referral links (50 sign-ups = campus ambassador), and Pod recommendations.

-- ================================================================ roles
-- Any role an admin can grant. The highest one becomes the member's verified mark (profiles.verified_kind/label).
create table if not exists public.member_roles (
  user_id text not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('team', 'ambassador', 'verified', 'mentor', 'moderator', 'creator', 'partner')),
  label text,
  granted_by text,
  granted_at timestamptz not null default now(),
  note text,
  primary key (user_id, role)
);
alter table public.member_roles enable row level security;
drop policy if exists mr_read on public.member_roles;
create policy mr_read on public.member_roles for select using (true);

alter table public.profiles add column if not exists verified_kind text, add column if not exists verified_label text,
  add column if not exists referral_code text;
create unique index if not exists profiles_referral_code_key on public.profiles (referral_code) where referral_code is not null;

-- equipped_*, verified_* and referral_code are server-owned; banner_color is free but must be a hex colour.
create or replace function public.protect_style_fields() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' then
      new.equipped_font := null; new.equipped_effect := null; new.equipped_card := null;
      new.verified_kind := null; new.verified_label := null; new.referral_code := null;
    else
      new.equipped_font := old.equipped_font; new.equipped_effect := old.equipped_effect; new.equipped_card := old.equipped_card;
      new.verified_kind := old.verified_kind; new.verified_label := old.verified_label; new.referral_code := old.referral_code;
    end if;
  end if;
  if new.banner_color is not null and new.banner_color !~ '^#[0-9A-Fa-f]{6}$' then
    raise exception 'Banner colours are hex, like #5B3DF5.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- Pick the mark: team > ambassador > partner > verified > mentor > moderator > creator.
create or replace function public._sync_verified(p_uid text) returns void
language plpgsql security definer set search_path = public as $$
declare r member_roles;
begin
  select * into r from member_roles where user_id = p_uid
    order by array_position(array['team', 'ambassador', 'partner', 'verified', 'mentor', 'moderator', 'creator'], role) limit 1;
  update profiles set
    verified_kind = r.role,
    verified_label = case r.role
      when 'team' then 'Shipyard team'
      when 'ambassador' then 'Campus Ambassador' || coalesce(' · ' || nullif(trim(r.label), ''), '')
      when 'partner' then coalesce(nullif(trim(r.label), ''), 'Partner')
      when 'verified' then coalesce(nullif(trim(r.label), ''), 'Verified')
      when 'mentor' then 'Mentor' || coalesce(' · ' || nullif(trim(r.label), ''), '')
      when 'moderator' then 'Moderator'
      when 'creator' then 'Creator' || coalesce(' · ' || nullif(trim(r.label), ''), '')
    end
  where id = p_uid;
end $$;

-- Ambassadors (approved, auto-earned or granted) always carry the ambassador role with their college.
create or replace function public.ambassadors_role_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.active then
    insert into member_roles (user_id, role, label, granted_by) values (new.user_id, 'ambassador', new.college, new.approved_by)
      on conflict (user_id, role) do update set label = excluded.label;
  else
    delete from member_roles where user_id = new.user_id and role = 'ambassador';
  end if;
  perform _sync_verified(new.user_id);
  return new;
end $$;
drop trigger if exists ambassadors_role_sync on public.ambassadors;
create trigger ambassadors_role_sync after insert or update on public.ambassadors for each row execute function public.ambassadors_role_sync();

-- Backfill existing ambassadors.
insert into public.member_roles (user_id, role, label, granted_by)
  select user_id, 'ambassador', college, approved_by from public.ambassadors where active
  on conflict (user_id, role) do nothing;
insert into public.member_roles (user_id, role, label, granted_by)
  select id, 'team', null, 'system' from public.profiles where is_admin
  on conflict (user_id, role) do nothing;
select public._sync_verified(user_id) from (select distinct user_id from public.member_roles) x;

/** Admin: grant or remove any role. label = college for ambassadors, or the text shown for verified/partner. */
create or replace function public.admin_set_role(p_user text, p_role text, p_on boolean, p_label text default null, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p profiles; lbl text := nullif(trim(coalesce(p_label, '')), '');
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  select * into p from profiles where id = p_user;
  if p.id is null then raise exception 'No such member.' using errcode = 'P0001'; end if;
  if p_role not in ('team', 'ambassador', 'verified', 'mentor', 'moderator', 'creator', 'partner') then raise exception 'Unknown role.' using errcode = 'P0001'; end if;
  if p_role = 'ambassador' then
    if p_on then
      lbl := coalesce(lbl, nullif(trim(p.college), ''));
      if lbl is null then raise exception 'Add the college name for this ambassador.' using errcode = 'P0001'; end if;
      insert into ambassadors (user_id, college, approved_by) values (p_user, lbl, auth.uid()::text)
        on conflict (user_id) do update set college = excluded.college, active = true, approved_by = excluded.approved_by, approved_at = now();
      perform _ensure_codes(p_user);
      perform _refresh_ambassador(p_user, false);
      update ambassador_applications set status = 'approved', reviewed_by = auth.uid()::text, reviewed_at = now() where user_id = p_user and status = 'pending';
      insert into notifications (user_id, icon, text, href)
        values (p_user, 'flag', 'You''re now the Shipyard Campus Ambassador for ' || lbl || '. Your verified mark and invite codes are ready.', '/ambassadors');
    else
      update ambassadors set active = false where user_id = p_user;
      perform _refresh_ambassador(p_user, false);
    end if;
  else
    if p_on then
      insert into member_roles (user_id, role, label, granted_by, note) values (p_user, p_role, lbl, auth.uid()::text, p_note)
        on conflict (user_id, role) do update set label = excluded.label, granted_by = excluded.granted_by, granted_at = now(), note = excluded.note;
      if p_role = 'moderator' then update profiles set is_pool_mod = true where id = p_user; end if;
      insert into notifications (user_id, icon, text, href)
        values (p_user, 'award', 'The Shipyard team gave you the ' || initcap(p_role) || ' role.', '/profile/' || p_user);
    else
      delete from member_roles where user_id = p_user and role = p_role;
      if p_role = 'moderator' then update profiles set is_pool_mod = false where id = p_user; end if;
    end if;
  end if;
  perform _sync_verified(p_user);
  return (select jsonb_build_object('verified_kind', verified_kind, 'verified_label', verified_label) from profiles where id = p_user);
end $$;

/** Admin: everyone holding a role, newest first. */
create or replace function public.admin_roles() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'name', p.name, 'username', p.username, 'role', r.role, 'label', r.label,
      'granted_at', r.granted_at, 'granted_by', r.granted_by, 'college', p.college,
      'referrals', (select count(*) from referrals x where x.referrer_id = r.user_id)) order by r.granted_at desc)
    from member_roles r join profiles p on p.id = r.user_id), '[]');
end $$;

-- ================================================================ referral links
/** My personal referral link code (made on first use) and progress to the auto-ambassador role. */
create or replace function public.my_referral() returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; code text; n int; amb boolean;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  select referral_code into code from profiles where id = uid;
  while code is null loop
    code := 'SY' || upper(substr(md5(random()::text || clock_timestamp()::text || uid), 1, 6));
    begin
      update profiles set referral_code = code where id = uid;
    exception when unique_violation then code := null;
    end;
  end loop;
  select count(*) into n from referrals r join profiles p on p.id = r.referred_id where r.referrer_id = uid and not coalesce(p.banned, false);
  select exists (select 1 from ambassadors where user_id = uid and active) into amb;
  return jsonb_build_object('code', code, 'count', n, 'goal', 50, 'ambassador', amb);
end $$;

/** 50 people joined with someone's link: they become the Campus Ambassador for their college, automatically. */
create or replace function public._check_auto_ambassador(p_uid text) returns void
language plpgsql security definer set search_path = public as $$
declare n int; p profiles; col text;
begin
  if exists (select 1 from ambassadors where user_id = p_uid and active) then return; end if;
  select count(*) into n from referrals r join profiles x on x.id = r.referred_id where r.referrer_id = p_uid and not coalesce(x.banned, false);
  if n < 50 then return; end if;
  select * into p from profiles where id = p_uid;
  col := coalesce(nullif(trim(p.college), ''), 'Shipyard');
  insert into ambassadors (user_id, college, approved_by) values (p_uid, col, 'auto:50-referrals')
    on conflict (user_id) do update set college = excluded.college, active = true, approved_by = excluded.approved_by, approved_at = now();
  perform _ensure_codes(p_uid);
  perform _refresh_ambassador(p_uid, false);
  insert into notifications (user_id, icon, text, href)
    values (p_uid, 'award', '50 people joined with your link. You''re now a verified Campus Ambassador' ||
      case when col = 'Shipyard' then '. Add your college to your profile so it shows on your mark.' else ' for ' || col || '.' end, '/ambassadors');
end $$;

/** A new member (first 14 days) enters an ambassador invite code or anyone's personal referral code. */
create or replace function public.redeem_invite_code(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; ic invite_codes; me profiles; owner text; owner_name text; c text := upper(trim(coalesce(p_code, '')));
begin
  select * into me from profiles where id = uid;
  if me.id is null then raise exception 'Sign in first.'; end if;
  if me.created_at < now() - interval '14 days' then raise exception 'Invite codes are for new members (first 14 days).' using errcode = 'P0001'; end if;
  if exists (select 1 from referrals where referred_id = uid) then raise exception 'You''ve already used an invite code.' using errcode = 'P0001'; end if;
  select * into ic from invite_codes where code = c for update;
  if ic.code is not null then
    if ic.used_by is not null then raise exception 'That code was already used.' using errcode = 'P0001'; end if;
    if ic.owner_id = uid then raise exception 'You can''t use your own code.' using errcode = 'P0001'; end if;
    if not exists (select 1 from ambassadors where user_id = ic.owner_id and active) then raise exception 'That code is no longer active.' using errcode = 'P0001'; end if;
    update invite_codes set used_by = uid, used_at = now() where code = ic.code;
    owner := ic.owner_id;
  else
    select id into owner from profiles where referral_code = c;
    if owner is null then raise exception 'That code doesn''t exist.' using errcode = 'P0001'; end if;
    if owner = uid then raise exception 'You can''t use your own link.' using errcode = 'P0001'; end if;
  end if;
  insert into referrals (referred_id, referrer_id, code) values (uid, owner, c);
  select name into owner_name from profiles where id = owner;
  insert into notifications (user_id, icon, text, href)
    values (owner, 'user-plus', me.name || ' (@' || me.username || ') joined with your link.', '/ambassadors');
  perform _check_auto_ambassador(owner);
  return owner_name;
end $$;

-- ================================================================ Pod recommendations
/**
 * Every public Learning Pod and every topic, scored for the signed-in member:
 * weak topic +6, stack match +3, people you follow/friends in it +2 each (max 8), same college +1.5 each (max 6),
 * class in the next 7 days +2, activity up to +2, room left. Full Pods and Pods you are in are listed but not recommended.
 */
create or replace function public.recommend_pods() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid text := auth.uid()::text; me profiles; my_stacks text[];
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  select * into me from profiles where id = uid;
  my_stacks := coalesce(me.stack, '{}') || coalesce(nullif(me.skill_stack, ''), '');
  return jsonb_build_object(
    'pods', coalesce((
      select jsonb_agg(x order by (x ->> 'mine')::boolean, (x ->> 'score')::numeric desc) from (
        select jsonb_build_object(
          'pod_id', lp.id, 'topic', lp.topic, 'topic_name', st.name, 'category', st.category, 'letter', lp.letter, 'title', lp.title,
          'mentor_id', lp.mentor_id, 'max', lp.max_learners, 'learners', m.learners, 'active', act.n,
          'mine', m.mine, 'full', act.n >= lp.max_learners,
          'friends', fr.ids, 'college_mates', cm.n,
          'members', m.sample,
          'next_class', nc.starts_at, 'next_class_title', nc.title,
          'score', round((
              case when lp.topic = any(coalesce(me.weak_topics, '{}')) then 6 else 0 end
            + case when st.stacks && my_stacks or '*' = any(st.stacks) then 3 else 0 end
            + least(coalesce(array_length(fr.ids, 1), 0) * 2, 8)
            + least(cm.n * 1.5, 6)
            + case when nc.starts_at is not null then 2 else 0 end
            + least(act.n / 10.0, 2)
            + case when lp.mentor_id is not null then 1 else 0 end
          )::numeric, 2),
          'reasons', array_remove(array[
            case when lp.topic = any(coalesce(me.weak_topics, '{}')) then 'Strengthens a weak spot from your Skill Check' end,
            case when coalesce(array_length(fr.ids, 1), 0) > 0 then array_length(fr.ids, 1) || ' ' || case when array_length(fr.ids, 1) = 1 then 'person' else 'people' end || ' you know' end,
            case when cm.n > 0 then cm.n || ' from your college' end,
            case when st.stacks && my_stacks then 'Fits your stack' end,
            case when nc.starts_at is not null then 'Live class this week' end,
            case when act.n >= 10 then 'Very active' end,
            case when lp.mentor_id is not null then 'Has a mentor' end
          ], null)
        ) x
        from learning_pods lp
        left join skill_topics st on st.id = lp.topic
        cross join lateral (
          select count(*) filter (where lm.role = 'learner')::int learners, bool_or(lm.user_id = uid) mine,
                 coalesce((array_agg(lm.user_id order by lm.joined_at desc))[1:5], '{}') sample
          from learning_members lm where lm.pod_id = lp.id) m
        cross join lateral (select _pod_active(lp.id) n) act
        cross join lateral (
          select coalesce(array_agg(lm.user_id), '{}') ids from learning_members lm
          where lm.pod_id = lp.id and lm.user_id <> uid and (
            exists (select 1 from follows f where f.follower_id = uid and f.following_id = lm.user_id)
            or exists (select 1 from friendships fs where fs.status = 'accepted' and ((fs.requester_id = uid and fs.addressee_id = lm.user_id) or (fs.addressee_id = uid and fs.requester_id = lm.user_id))))) fr
        cross join lateral (
          select count(*)::int n from learning_members lm join profiles p on p.id = lm.user_id
          where lm.pod_id = lp.id and lm.user_id <> uid and nullif(trim(me.college), '') is not null and lower(trim(p.college)) = lower(trim(me.college))) cm
        left join lateral (select c.starts_at, c.title from classes c where c.pod_id = lp.id and c.starts_at > now() and c.starts_at < now() + interval '7 days' order by c.starts_at limit 1) nc on true
        where lp.visibility = 'public' or exists (select 1 from learning_members z where z.pod_id = lp.id and z.user_id = uid)
      ) q
    ), '[]'),
    -- Topics, for starting or joining a Pod by subject.
    'topics', coalesce((
      select jsonb_agg(jsonb_build_object('topic', st.id, 'name', st.name, 'category', st.category,
          'pods', (select count(*) from learning_pods lp where lp.topic = st.id and lp.visibility = 'public'),
          'learners', (select count(*) from learning_members lm join learning_pods lp on lp.id = lm.pod_id where lp.topic = st.id and lm.role = 'learner'),
          'score', case when st.id = any(coalesce(me.weak_topics, '{}')) then 6 else 0 end + case when st.stacks && my_stacks or '*' = any(st.stacks) then 3 else 0 end,
          'weak', st.id = any(coalesce(me.weak_topics, '{}')))
        order by (case when st.id = any(coalesce(me.weak_topics, '{}')) then 6 else 0 end + case when st.stacks && my_stacks or '*' = any(st.stacks) then 3 else 0 end) desc, st.sort)
      from skill_topics st), '[]'),
    'has_college', nullif(trim(coalesce(me.college, '')), '') is not null
  );
end $$;

grant execute on function public.recommend_pods(), public.my_referral(), public.admin_set_role(text, text, boolean, text, text), public.admin_roles() to authenticated;
