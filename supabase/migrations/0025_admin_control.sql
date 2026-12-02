-- 0025: Admin control. Everything an operator needs to run Shipyard from the admin website without touching code:
--   * app_settings: platform switches enforced by the database (sign-ups, read-only mode, stories, calls, ads) and
--     a banner shown in the app.
--   * admin_members: the whole member base as a filterable, sortable, paginated table.
--   * admin_member_profile: account facts (email, sign-in method, last sign-in) and everything the member posted.
--   * admin_content / admin_content_action: browse and act on posts, comments, stories, Pool chat, Threads, Pods and
--     opportunities (remove, restore, delete, pin, approve, close...). Every action is written to the audit log.
--   * admin_update_member: reset an offensive name, @handle, bio or photo; grant or revoke admin.
--   * admin_delete_account: permanently delete an account (same clean-up as a member deleting their own).
--   * admin_notify: send a notification to one member, everyone, a stack or a city.
-- Admins only. Idempotent.

-- ---------------------------------------------------------------- platform settings
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.app_settings enable row level security;
drop policy if exists app_settings_read on public.app_settings;
create policy app_settings_read on public.app_settings for select to anon, authenticated using (true);
grant select on public.app_settings to anon, authenticated;

insert into public.app_settings (key, value) values
  ('signups_open', 'true'), ('posting_paused', 'false'), ('stories_enabled', 'true'),
  ('calls_enabled', 'true'), ('ads_enabled', 'true'), ('banner', '{"text": "", "tone": "info"}')
on conflict (key) do nothing;

do $$ begin
  alter publication supabase_realtime add table public.app_settings;
exception when duplicate_object then null; when undefined_object then null; end $$;

create or replace function public._setting_on(p_key text, p_default boolean default true) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::boolean from app_settings where key = p_key), p_default);
$$;
revoke execute on function public._setting_on(text, boolean) from public, anon, authenticated;

create or replace function public.admin_set_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; v jsonb := p_value;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if p_key in ('signups_open', 'posting_paused', 'stories_enabled', 'calls_enabled', 'ads_enabled') then
    if jsonb_typeof(v) <> 'boolean' then raise exception 'This switch takes true or false.' using errcode = 'P0001'; end if;
  elsif p_key = 'banner' then
    v := jsonb_build_object('text', left(btrim(coalesce(v->>'text', '')), 240),
                            'tone', case when v->>'tone' in ('info', 'warning') then v->>'tone' else 'info' end);
  else
    raise exception 'Unknown setting.' using errcode = 'P0001';
  end if;
  insert into app_settings (key, value, updated_at, updated_by) values (p_key, v, now(), uid)
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = uid;
  insert into moderation_actions (actor_id, target_type, target_id, action, reason, snapshot)
    values (uid, 'setting', p_key, 'setting', p_key || ' = ' || left(v::text, 200), v);
end $$;
revoke execute on function public.admin_set_setting(text, jsonb) from public, anon;
grant execute on function public.admin_set_setting(text, jsonb) to authenticated;

/** Platform switches for member writes. Admins are never blocked. */
create or replace function public._platform_check(p_table text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if is_admin() then return; end if;
  if p_table = 'profiles' then
    if not _setting_on('signups_open') then
      raise exception 'New sign-ups are paused right now. Please try again a little later.' using errcode = 'P0001';
    end if;
    return;
  end if;
  if _setting_on('posting_paused', false) then
    raise exception 'Shipyard is read-only for a short maintenance. Posting is back soon.' using errcode = 'P0001';
  end if;
  if p_table = 'stories' and not _setting_on('stories_enabled') then
    raise exception 'Stories are turned off right now.' using errcode = 'P0001';
  end if;
end $$;
-- Called from the ip_guard trigger, which runs as the member; it only reads settings and raises, so it is safe to expose.
revoke execute on function public._platform_check(text) from public, anon;
grant execute on function public._platform_check(text) to authenticated;

create or replace function public.ip_guard() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' then
    perform public._ip_check();
    perform public._platform_check(tg_table_name);
  end if;
  return new;
end $$;

-- Calls are created inside start_call (a definer function), so this guard checks the switch for every insert.
create or replace function public.calls_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not _setting_on('calls_enabled') and not is_admin() then
    raise exception 'Calls are turned off right now.' using errcode = 'P0001';
  end if;
  if _setting_on('posting_paused', false) and not is_admin() then
    raise exception 'Shipyard is read-only for a short maintenance. Calls are back soon.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists calls_guard on public.calls;
create trigger calls_guard before insert on public.calls for each row execute function public.calls_guard();

create or replace function public.ads_for_me() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid text := auth.uid()::text; me profiles;
begin
  if not _setting_on('ads_enabled') then return '[]'; end if;
  select * into me from profiles where id = uid;
  if me.id is null then return '[]'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'advertiser', a.advertiser, 'advertiser_url', a.advertiser_url,
      'partner_id', a.partner_user_id, 'partner_username', p.username, 'partner_name', p.name, 'headline', a.headline, 'body', a.body,
      'media_path', a.media_path, 'cta_label', a.cta_label, 'cta_url', a.cta_url, 'every_n', a.every_n) order by a.created_at desc)
    from ad_campaigns a left join profiles p on p.id = a.partner_user_id
    where a.status = 'active' and a.starts_at <= now() and (a.ends_at is null or a.ends_at > now())
      and (cardinality(a.target_stacks) = 0 or a.target_stacks && me.stack)
      and (cardinality(a.target_cities) = 0 or me.city = any(a.target_cities))
      and (a.partner_user_id is null or not public.blocked_either(uid, a.partner_user_id))), '[]');
end $$;

-- ---------------------------------------------------------------- members table
create or replace function public.admin_members(p_filter text default 'all', p_sort text default 'newest', p_q text default '',
  p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare q text := lower(ltrim(btrim(coalesce(p_q, '')), '@')); lim int := least(greatest(coalesce(p_limit, 50), 1), 200);
  off int := greatest(coalesce(p_offset, 0), 0); total int; rows jsonb;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  with base as (
    select p.*, au.email, au.last_sign_in_at, coalesce(au.raw_app_meta_data->>'provider', 'email') provider,
      (select count(*) from strikes s where s.user_id = p.id and not s.reversed and s.created_at > now() - interval '180 days')::int strikes,
      (select count(*) from reports r where r.status = 'open' and (
          (r.target_type = 'user' and r.target_id = p.id)
          or (r.target_type = 'post' and r.target_id in (select id from posts where author_id = p.id))
          or (r.target_type = 'comment' and r.target_id in (select id from comments where author_id = p.id))
          or (r.target_type = 'message' and r.target_id in (select id from messages where sender_id = p.id))))::int open_reports,
      (select count(*) from posts x where x.author_id = p.id)::int posts
    from profiles p left join auth.users au on au.id::text = p.id
    where not p.is_seed
      and (q = '' or p.id = p_q or lower(p.username) like '%' || q || '%' or lower(p.name) like '%' || q || '%'
           or lower(coalesce(au.email, '')) like '%' || q || '%' or lower(coalesce(p.college, '')) like '%' || q || '%')
  ), f as (
    select * from base where case coalesce(p_filter, 'all')
      when 'new' then created_at > now() - interval '7 days'
      when 'active' then last_seen_at > now() - interval '24 hours'
      when 'reported' then open_reports > 0
      when 'sanctioned' then banned or suspended_until > now() or muted_until > now() or strikes > 0
      when 'banned' then banned
      when 'staff' then is_admin or is_pool_mod
      when 'pro' then pro_until > now()
      when 'mentors' then mentor_status is not null and mentor_status not in ('none', '')
      else true end
  )
  select (select count(*) from f),
    coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'username', username, 'email', email, 'provider', provider,
      'avatar_path', avatar_path, 'avatar_color', avatar_color, 'city', city, 'college', college, 'stack', stack, 'rep', rep,
      'created_at', created_at, 'last_seen_at', last_seen_at, 'last_sign_in_at', last_sign_in_at,
      'banned', banned, 'suspended_until', suspended_until, 'muted_until', muted_until, 'is_admin', is_admin, 'is_pool_mod', is_pool_mod,
      'pro_until', pro_until, 'strikes', strikes, 'open_reports', open_reports, 'posts', posts)) , '[]')
    into total, rows
  from (select * from f order by
      case when p_sort = 'reports' then open_reports end desc nulls last,
      case when p_sort = 'rep' then rep end desc nulls last,
      case when p_sort = 'seen' then last_seen_at end desc nulls last,
      case when p_sort = 'name' then lower(name) end asc,
      created_at desc
    limit lim offset off) page;
  return jsonb_build_object('total', total, 'rows', rows);
end $$;
revoke execute on function public.admin_members(text, text, text, int, int) from public, anon;
grant execute on function public.admin_members(text, text, text, int, int) to authenticated;

create or replace function public.admin_member_profile(p_user text) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare p profiles; au record;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  select * into p from profiles where id = p_user;
  if p.id is null then raise exception 'Member not found.' using errcode = 'P0001'; end if;
  select email, last_sign_in_at, email_confirmed_at, coalesce(raw_app_meta_data->>'provider', 'email') provider
    into au from auth.users where id::text = p_user;
  return jsonb_build_object(
    'profile', jsonb_build_object('id', p.id, 'name', p.name, 'username', p.username, 'bio', p.bio, 'avatar_path', p.avatar_path,
      'avatar_color', p.avatar_color, 'city', p.city, 'college', p.college, 'stack', p.stack, 'role', p.role, 'experience', p.experience,
      'goal', p.goal, 'rep', p.rep, 'created_at', p.created_at, 'last_seen_at', p.last_seen_at, 'is_admin', p.is_admin,
      'is_pool_mod', p.is_pool_mod, 'banned', p.banned, 'suspended_until', p.suspended_until, 'muted_until', p.muted_until,
      'pro_until', p.pro_until, 'ready_to_hire', p.ready_to_hire, 'mentor_status', p.mentor_status, 'terms_accepted_at', p.terms_accepted_at),
    'account', jsonb_build_object('email', au.email, 'provider', au.provider, 'last_sign_in_at', au.last_sign_in_at,
      'email_confirmed_at', au.email_confirmed_at),
    'counts', jsonb_build_object(
      'posts', (select count(*) from posts where author_id = p_user),
      'comments', (select count(*) from comments where author_id = p_user),
      'messages', (select count(*) from messages where sender_id = p_user),
      'followers', (select count(*) from follows where following_id = p_user),
      'following', (select count(*) from follows where follower_id = p_user),
      'stories', (select count(*) from stories where user_id = p_user and expires_at > now()),
      'opportunities', (select count(*) from opportunities where poster_id = p_user)),
    'posts', coalesce((select jsonb_agg(x order by x->>'created_at' desc) from (
        select jsonb_build_object('id', id, 'title', title, 'body', left(body, 280), 'type', type, 'media', coalesce(jsonb_array_length(media), 0),
          'created_at', created_at, 'pinned', pinned, 'score', score) x
        from posts where author_id = p_user order by created_at desc limit 30) s), '[]'),
    'comments', coalesce((select jsonb_agg(x order by x->>'created_at' desc) from (
        select jsonb_build_object('id', c.id, 'body', left(c.body, 280), 'post_id', c.post_id, 'post_title', coalesce(po.title, left(po.body, 60)),
          'created_at', c.created_at) x
        from comments c left join posts po on po.id = c.post_id where c.author_id = p_user order by c.created_at desc limit 30) s), '[]'),
    'stories', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'media_path', media_path, 'caption', caption,
          'created_at', created_at, 'expires_at', expires_at) order by created_at desc)
        from stories where user_id = p_user and expires_at > now()), '[]'),
    'opportunities', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'org_name', org_name, 'type', type,
          'status', status, 'created_at', created_at) order by created_at desc)
        from (select * from opportunities where poster_id = p_user order by created_at desc limit 20) o), '[]')
  );
end $$;
revoke execute on function public.admin_member_profile(text) from public, anon;
grant execute on function public.admin_member_profile(text) to authenticated;

-- ---------------------------------------------------------------- content browser
create or replace function public.admin_content(p_kind text, p_filter text default 'all', p_q text default '',
  p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare q text := lower(btrim(coalesce(p_q, ''))); lim int := least(greatest(coalesce(p_limit, 50), 1), 200);
  off int := greatest(coalesce(p_offset, 0), 0); flt text := coalesce(p_filter, 'all'); total int; rows jsonb;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if p_kind = 'post' then
    with f as (
      select x.*, a.name a_name, a.username a_user,
        (select count(*) from reports r where r.target_type = 'post' and r.target_id = x.id and r.status = 'open')::int reports,
        (select count(*) from comments cm where cm.post_id = x.id)::int comment_count,
        exists (select 1 from moderation_actions m where m.target_type = 'post' and m.target_id = x.id
                and m.action in ('remove', 'remove_strike', 'admin_remove') and m.reversed_at is null and m.snapshot is not null) removed
      from posts x left join profiles a on a.id = x.author_id
      where (q = '' or lower(coalesce(x.title, '') || ' ' || x.body) like '%' || q || '%' or lower(coalesce(a.username, '')) like '%' || ltrim(q, '@') || '%')
    ), g as (
      select * from f where case flt when 'reported' then reports > 0 when 'today' then created_at > now() - interval '24 hours'
        when 'pinned' then pinned when 'removed' then removed when 'media' then media is not null else true end
    )
    select (select count(*) from g), coalesce(jsonb_agg(jsonb_build_object('id', id, 'author_id', author_id, 'author_name', a_name,
        'author_username', a_user, 'title', title, 'body', left(body, 400), 'type', type, 'flair', flair, 'pinned', pinned, 'score', score,
        'media', media, 'comments', comment_count, 'reports', reports, 'removed', removed, 'created_at', created_at)), '[]')
      into total, rows from (select * from g order by created_at desc limit lim offset off) s;

  elsif p_kind = 'comment' then
    with f as (
      select x.*, a.name a_name, a.username a_user, coalesce(po.title, left(po.body, 60)) post_title,
        (select count(*) from reports r where r.target_type = 'comment' and r.target_id = x.id and r.status = 'open')::int reports,
        exists (select 1 from moderation_actions m where m.target_type = 'comment' and m.target_id = x.id
                and m.action in ('remove', 'remove_strike', 'admin_remove') and m.reversed_at is null and m.snapshot is not null) removed
      from comments x left join profiles a on a.id = x.author_id left join posts po on po.id = x.post_id
      where (q = '' or lower(x.body) like '%' || q || '%' or lower(coalesce(a.username, '')) like '%' || ltrim(q, '@') || '%')
    ), g as (
      select * from f where case flt when 'reported' then reports > 0 when 'today' then created_at > now() - interval '24 hours'
        when 'removed' then removed else true end
    )
    select (select count(*) from g), coalesce(jsonb_agg(jsonb_build_object('id', id, 'author_id', author_id, 'author_name', a_name,
        'author_username', a_user, 'body', left(body, 400), 'post_id', post_id, 'post_title', post_title, 'reports', reports,
        'removed', removed, 'created_at', created_at)), '[]')
      into total, rows from (select * from g order by created_at desc limit lim offset off) s;

  elsif p_kind = 'pool' then
    with f as (
      select x.*, a.name a_name, a.username a_user,
        (select count(*) from reports r where r.target_type = 'message' and r.target_id = x.id and r.status = 'open')::int reports,
        exists (select 1 from moderation_actions m where m.target_type = 'message' and m.target_id = x.id
                and m.action in ('remove', 'remove_strike', 'admin_remove') and m.reversed_at is null and m.snapshot is not null) removed
      from messages x left join profiles a on a.id = x.sender_id
      where x.conversation_id = 'pool' and x.sender_id not in ('system', 'bot') and x.deleted_at is null
        and (q = '' or lower(coalesce(x.body, '')) like '%' || q || '%' or lower(coalesce(a.username, '')) like '%' || ltrim(q, '@') || '%')
    ), g as (
      select * from f where case flt when 'reported' then reports > 0 when 'today' then created_at > now() - interval '24 hours'
        when 'removed' then removed else true end
    )
    select (select count(*) from g), coalesce(jsonb_agg(jsonb_build_object('id', id, 'author_id', sender_id, 'author_name', a_name,
        'author_username', a_user, 'body', left(coalesce(body, ''), 400), 'type', type, 'reports', reports, 'removed', removed,
        'created_at', created_at)), '[]')
      into total, rows from (select * from g order by created_at desc limit lim offset off) s;

  elsif p_kind = 'story' then
    with g as (
      select x.*, a.name a_name, a.username a_user, (select count(*) from story_views v where v.story_id = x.id)::int views
      from stories x left join profiles a on a.id = x.user_id
      where (flt = 'expired' or x.expires_at > now())
        and (q = '' or lower(coalesce(x.caption, '')) like '%' || q || '%' or lower(coalesce(a.username, '')) like '%' || ltrim(q, '@') || '%')
    )
    select (select count(*) from g), coalesce(jsonb_agg(jsonb_build_object('id', id, 'author_id', user_id, 'author_name', a_name,
        'author_username', a_user, 'kind', kind, 'media_path', media_path, 'caption', caption, 'views', views,
        'created_at', created_at, 'expires_at', expires_at)), '[]')
      into total, rows from (select * from g order by created_at desc limit lim offset off) s;

  elsif p_kind = 'opportunity' then
    with g as (
      select x.*, a.name a_name, a.username a_user from opportunities x left join profiles a on a.id = x.poster_id
      where (flt = 'all' or (flt = 'reported' and x.report_count > 0) or x.status = flt or (flt = 'internship' and x.type = 'internship'))
        and (q = '' or lower(x.title || ' ' || x.org_name) like '%' || q || '%' or lower(coalesce(a.username, '')) like '%' || ltrim(q, '@') || '%')
    )
    select (select count(*) from g), coalesce(jsonb_agg(jsonb_build_object('id', id, 'author_id', poster_id, 'author_name', a_name,
        'author_username', a_user, 'title', title, 'org_name', org_name, 'org_website', org_website, 'type', type, 'status', status,
        'city', city, 'work_mode', work_mode, 'risk_flags', risk_flags, 'reports', report_count, 'verified_org', verified_org,
        'apply_url', apply_url, 'description', left(description, 400), 'deadline', deadline, 'created_at', created_at)), '[]')
      into total, rows from (select * from g order by (status = 'review') desc, created_at desc limit lim offset off) s;

  elsif p_kind = 'thread' then
    with g as (
      select x.*, a.name a_name, a.username a_user, (select count(*) from posts po where po.thread_id = x.id)::int post_count,
        (select count(*) from reports r where r.target_type = 'thread' and r.target_id = x.id and r.status = 'open')::int reports
      from threads x left join profiles a on a.id = x.created_by
      where (q = '' or lower(x.slug || ' ' || x.name || ' ' || coalesce(x.description, '')) like '%' || q || '%')
    )
    select (select count(*) from g), coalesce(jsonb_agg(jsonb_build_object('id', id, 'author_id', created_by, 'author_name', a_name,
        'author_username', a_user, 'slug', slug, 'name', name, 'description', description, 'category', category,
        'members', member_count, 'posts', post_count, 'reports', reports, 'created_at', created_at)), '[]')
      into total, rows from (select * from g where flt <> 'reported' or reports > 0 order by member_count desc, created_at desc limit lim offset off) s;

  elsif p_kind = 'pod' then
    with g as (
      select x.*, cv.title conv_title, t.name topic_name, m.name m_name, m.username m_user, o.name o_name, o.username o_user,
        (select count(*) from learning_members lm where lm.pod_id = x.id)::int members
      from learning_pods x left join conversations cv on cv.id = x.conversation_id left join skill_topics t on t.id = x.topic
        left join profiles m on m.id = x.mentor_id left join profiles o on o.id = x.owner_id
      where (flt = 'all' or x.visibility = flt or (flt = 'no_mentor' and x.mentor_id is null))
        and (q = '' or lower(coalesce(x.title, '') || ' ' || coalesce(cv.title, '') || ' ' || coalesce(t.name, x.topic)) like '%' || q || '%')
    )
    select (select count(*) from g), coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', coalesce(title, conv_title), 'topic', topic,
        'topic_name', topic_name, 'visibility', visibility, 'mentor_id', mentor_id, 'mentor_name', m_name, 'mentor_username', m_user,
        'author_id', owner_id, 'author_name', o_name, 'author_username', o_user, 'members', members, 'max_learners', max_learners,
        'conversation_id', conversation_id, 'created_at', created_at)), '[]')
      into total, rows from (select * from g order by created_at desc limit lim offset off) s;
  else
    raise exception 'Unknown content type.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('total', total, 'rows', rows);
end $$;
revoke execute on function public.admin_content(text, text, text, int, int) from public, anon;
grant execute on function public.admin_content(text, text, text, int, int) to authenticated;

/** One action on one piece of content. Logged; the author is told when their content is removed. */
create or replace function public.admin_content_action(p_kind text, p_id text, p_action text, p_reason text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; v_reason text := left(btrim(coalesce(p_reason, '')), 300); author text; snap jsonb;
  ttype text := case p_kind when 'pool' then 'message' else p_kind end; label text; act record; lp learning_pods;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if p_action in ('remove', 'delete', 'close', 'remove_mentor') and length(v_reason) < 3 then
    raise exception 'Add a reason (it''s shown to the author and kept in the audit log).' using errcode = 'P0001';
  end if;
  author := case ttype
    when 'post' then (select author_id from posts where id = p_id)
    when 'comment' then (select author_id from comments where id = p_id)
    when 'message' then (select sender_id from messages where id = p_id and conversation_id = 'pool')
    when 'story' then (select user_id from stories where id::text = p_id)
    when 'opportunity' then (select poster_id from opportunities where id = p_id)
    when 'thread' then (select created_by from threads where id = p_id)
    when 'pod' then (select coalesce(owner_id, mentor_id) from learning_pods where id = p_id)
  end;
  if ttype not in ('post', 'comment', 'message', 'story', 'opportunity', 'thread', 'pod') then
    raise exception 'Unknown content type.' using errcode = 'P0001';
  end if;
  label := case ttype when 'message' then 'Pool message' when 'opportunity' then 'listing' when 'pod' then 'Learning Pod' else ttype end;

  if ttype = 'opportunity' then
    if p_action not in ('approve', 'hide', 'remove', 'remove_ban', 'verify_org', 'unverify_org') then
      raise exception 'Unknown action.' using errcode = 'P0001';
    end if;
    perform moderate_opportunity(p_id, p_action, v_reason);
    if p_action not in ('remove', 'remove_ban') then
      insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason, scope)
        values (uid, 'opportunity', p_id, author, 'opp_' || p_action, nullif(v_reason, ''), 'opportunities');
    end if;
    return jsonb_build_object('ok', true);
  end if;

  if p_action = 'remove' then
    if ttype not in ('post', 'comment', 'message', 'thread') then raise exception 'Use Delete for this.' using errcode = 'P0001'; end if;
    snap := mod_tombstone(ttype, p_id, 'Removed by Shipyard moderators: ' || v_reason || '.');
    if snap is null then raise exception 'Not found. It may have been deleted already.' using errcode = 'P0001'; end if;
    insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason, snapshot)
      values (uid, ttype, p_id, author, 'admin_remove', v_reason, snap);
    update reports set status = 'actioned', resolved_by = uid, resolved_at = now()
      where target_type = ttype and target_id = p_id and status = 'open';
    if author is not null and author not in ('system', 'bot') then
      perform notify_user(author, 'shield', 'Your ' || label || ' was removed by the moderators: ' || v_reason || '. You can appeal once.', '/appeals');
    end if;

  elsif p_action = 'restore' then
    select * into act from moderation_actions where target_type = ttype and target_id = p_id and action in ('remove', 'remove_strike', 'admin_remove')
      and reversed_at is null and snapshot is not null order by created_at desc limit 1;
    if act.id is null then raise exception 'Nothing to restore.' using errcode = 'P0001'; end if;
    perform mod_restore(ttype, p_id, act.snapshot);
    update moderation_actions set reversed_at = now(), reversed_by = uid, reverse_note = coalesce(nullif(v_reason, ''), 'Restored by an admin') where id = act.id;
    insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason)
      values (uid, ttype, p_id, author, 'admin_restore', coalesce(nullif(v_reason, ''), 'Restored'));
    if author is not null and author not in ('system', 'bot') then
      perform notify_user(author, 'check', 'Your ' || label || ' was reviewed again and restored.', '/');
    end if;

  elsif p_action = 'delete' then
    if ttype = 'post' then
      select to_jsonb(x) into snap from posts x where id = p_id; delete from posts where id = p_id;
    elsif ttype = 'comment' then
      select to_jsonb(x) into snap from comments x where id = p_id; delete from comments where id = p_id;
    elsif ttype = 'message' then
      select to_jsonb(x) into snap from messages x where id = p_id; delete from messages where id = p_id and conversation_id = 'pool';
    elsif ttype = 'story' then
      select to_jsonb(x) into snap from stories x where id::text = p_id; delete from stories where id::text = p_id;
    elsif ttype = 'thread' then
      select to_jsonb(x) into snap from threads x where id = p_id; delete from threads where id = p_id;
    else
      raise exception 'Use Close for Pods.' using errcode = 'P0001';
    end if;
    if snap is null then raise exception 'Not found. It may have been deleted already.' using errcode = 'P0001'; end if;
    insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason, snapshot)
      values (uid, ttype, p_id, author, 'admin_delete', v_reason, snap);
    update reports set status = 'actioned', resolved_by = uid, resolved_at = now()
      where target_type = ttype and target_id = p_id and status = 'open';
    if author is not null and author not in ('system', 'bot') then
      perform notify_user(author, 'shield', 'Your ' || label || ' was deleted by the moderators: ' || v_reason || '. You can appeal once.', '/appeals');
    end if;

  elsif p_action in ('pin', 'unpin') then
    if ttype <> 'post' then raise exception 'Only posts can be pinned.' using errcode = 'P0001'; end if;
    update posts set pinned = (p_action = 'pin') where id = p_id;
    insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason)
      values (uid, 'post', p_id, author, 'admin_' || p_action, coalesce(nullif(v_reason, ''), p_action));

  elsif p_action = 'remove_mentor' then
    select * into lp from learning_pods where id = p_id;
    if lp.id is null then raise exception 'Pod not found.' using errcode = 'P0001'; end if;
    if lp.mentor_id is null then raise exception 'This Pod has no mentor.' using errcode = 'P0001'; end if;
    insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason)
      values (uid, 'pod', p_id, lp.mentor_id, 'admin_remove_mentor', v_reason);
    perform notify_user(lp.mentor_id, 'graduation-cap', 'You were stepped down as mentor of ' || coalesce(lp.title, 'a Learning Pod') || ': ' || v_reason || '.', '/learn');
    perform _vacate_mentor(p_id, lp.mentor_id, 'admin');

  elsif p_action = 'close' then
    select * into lp from learning_pods where id = p_id;
    if lp.id is null then raise exception 'Pod not found.' using errcode = 'P0001'; end if;
    insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason, snapshot)
      values (uid, 'pod', p_id, author, 'admin_close', v_reason, to_jsonb(lp));
    insert into notifications (user_id, icon, text, href)
      select user_id, 'graduation-cap', 'The Learning Pod ' || coalesce(lp.title, (select title from conversations where id = lp.conversation_id), '') || ' was closed by the Shipyard team: ' || v_reason || '.', '/learn'
      from learning_members where pod_id = p_id;
    delete from conversations where id = lp.conversation_id;
    delete from learning_pods where id = p_id;
  else
    raise exception 'Unknown action.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.admin_content_action(text, text, text, text) from public, anon;
grant execute on function public.admin_content_action(text, text, text, text) to authenticated;

-- ---------------------------------------------------------------- member edits
create or replace function public.admin_update_member(p_user text, p_change text, p_reason text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; p profiles; v_reason text := left(btrim(coalesce(p_reason, '')), 300); newname text; what text;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  select * into p from profiles where id = p_user;
  if p.id is null then raise exception 'Member not found.' using errcode = 'P0001'; end if;
  if length(v_reason) < 3 then raise exception 'Add a reason (kept in the audit log).' using errcode = 'P0001'; end if;
  if p_change = 'reset_name' then
    update profiles set name = 'Shipyard member' where id = p_user; what := 'display name';
  elsif p_change = 'reset_username' then
    newname := 'member_' || substr(md5(p_user || clock_timestamp()::text), 1, 8);
    update profiles set username = newname, handle_changed_at = null where id = p_user; what := '@handle';
  elsif p_change = 'reset_bio' then
    update profiles set bio = '' where id = p_user; what := 'bio';
  elsif p_change = 'remove_photo' then
    update profiles set avatar_path = null where id = p_user; what := 'profile photo';
  elsif p_change = 'reset_style' then
    update profiles set equipped_banner = null, equipped_frame = null, equipped_cover = null, equipped_colour = null,
      equipped_title = null, equipped_font = null, equipped_effect = null, banner_color = null where id = p_user;
    what := 'profile style';
  elsif p_change = 'make_admin' then
    if p.banned then raise exception 'Unban the member first.' using errcode = 'P0001'; end if;
    update profiles set is_admin = true where id = p_user;
  elsif p_change = 'remove_admin' then
    if p_user = uid then raise exception 'You can''t remove your own admin role.' using errcode = 'P0001'; end if;
    if (select count(*) from profiles where is_admin) <= 1 then raise exception 'Shipyard needs at least one admin.' using errcode = 'P0001'; end if;
    update profiles set is_admin = false where id = p_user;
  else
    raise exception 'Unknown change.' using errcode = 'P0001';
  end if;
  insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason, snapshot)
    values (uid, 'user', p_user, p_user, 'admin_' || p_change, v_reason,
      jsonb_build_object('name', p.name, 'username', p.username, 'bio', p.bio, 'avatar_path', p.avatar_path));
  if what is not null then
    perform notify_user(p_user, 'shield', 'The moderators reset your ' || what || ': ' || v_reason || '. Please keep your profile within the Community Guidelines.', '/edit-profile');
  end if;
  return jsonb_build_object('ok', true, 'username', newname);
end $$;
revoke execute on function public.admin_update_member(text, text, text) from public, anon;
grant execute on function public.admin_update_member(text, text, text) to authenticated;

-- ---------------------------------------------------------------- account deletion (shared by members and admins)
create or replace function public._delete_account(p_uid text) returns void
language plpgsql security definer set search_path = public, auth as $$
declare sq record; heir text; cv record; th record;
begin
  for sq in select * from squads where owner_id = p_uid loop
    select m.user_id into heir from squad_members m
      left join conversation_members cm on cm.conversation_id = sq.conversation_id and cm.user_id = m.user_id
      where m.squad_id = sq.id and m.user_id <> p_uid order by cm.joined_at nulls last, m.user_id limit 1;
    if heir is null then
      delete from conversations where id = sq.conversation_id;
      delete from squads where id = sq.id;
    else
      update squads set owner_id = heir where id = sq.id;
      update conversation_members set role = 'captain' where conversation_id = sq.conversation_id and user_id = heir;
      insert into messages (conversation_id, sender_id, type, body)
        values (sq.conversation_id, 'system', 'system', coalesce((select name from profiles where id = heir), 'A member') || ' now leads the squad.');
      perform notify_user(heir, 'users', 'You now lead ' || sq.name || '.', '/squad/' || sq.id);
    end if;
  end loop;
  for cv in select m.conversation_id from conversation_members m join conversations c on c.id = m.conversation_id
            where m.user_id = p_uid and m.role = 'captain' and c.kind <> 'dm'
              and not exists (select 1 from conversation_members o where o.conversation_id = m.conversation_id and o.user_id <> p_uid and o.role = 'captain') loop
    update conversation_members set role = 'captain'
      where conversation_id = cv.conversation_id and user_id = (
        select user_id from conversation_members where conversation_id = cv.conversation_id and user_id <> p_uid and role = 'member'
        order by joined_at, user_id limit 1);
  end loop;
  for th in select thread_id from thread_members where user_id = p_uid and role = 'owner' loop
    update thread_members set role = 'owner'
      where thread_id = th.thread_id and user_id = (
        select user_id from thread_members where thread_id = th.thread_id and user_id <> p_uid and not banned
        order by (role = 'mod') desc, joined_at, user_id limit 1);
  end loop;
  update messages m set sender_id = 'system', type = 'system', body = 'Message deleted', code = null, lang = null,
    poll = null, media = null, reactions = '{}'
    where m.sender_id = p_uid and exists (select 1 from messages r where r.parent_id = m.id and r.sender_id <> p_uid);
  delete from messages where sender_id = p_uid;
  delete from profiles where id = p_uid;
  delete from projects p where not exists (select 1 from project_contributors c where c.project_id = p.id);
  delete from auth.users where id::text = p_uid;
end $$;
revoke execute on function public._delete_account(text) from public, anon, authenticated;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  perform public._delete_account(auth.uid()::text);
end $$;

create or replace function public.admin_delete_account(p_user text, p_reason text) returns void
language plpgsql security definer set search_path = public, auth as $$
declare uid text := auth.uid()::text; p profiles; v_reason text := left(btrim(coalesce(p_reason, '')), 300);
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  select * into p from profiles where id = p_user;
  if p.id is null then raise exception 'Member not found.' using errcode = 'P0001'; end if;
  if p_user = uid then raise exception 'Delete your own account from the app''s settings instead.' using errcode = 'P0001'; end if;
  if p.is_admin then raise exception 'Remove their admin role first.' using errcode = 'P0001'; end if;
  if length(v_reason) < 3 then raise exception 'Add a reason (kept in the audit log).' using errcode = 'P0001'; end if;
  insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason, snapshot)
    values (uid, 'user', p_user, p_user, 'admin_delete_account', v_reason,
      jsonb_build_object('name', p.name, 'username', p.username, 'email', (select email from auth.users where id::text = p_user)));
  perform public._delete_account(p_user);
end $$;
revoke execute on function public.admin_delete_account(text, text) from public, anon;
grant execute on function public.admin_delete_account(text, text) to authenticated;

-- ---------------------------------------------------------------- notifications to members
create or replace function public.admin_notify(p_audience text, p_value text, p_text text, p_href text default null) returns int
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; v_text text := left(btrim(coalesce(p_text, '')), 300); n int;
  v_href text := nullif(btrim(coalesce(p_href, '')), '');
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if length(v_text) < 5 then raise exception 'Write the message (at least 5 characters).' using errcode = 'P0001'; end if;
  if v_href is not null and v_href !~ '^/' and v_href !~ '^https?://' then v_href := 'https://' || v_href; end if;
  insert into notifications (user_id, icon, text, href)
    select id, 'megaphone', v_text, coalesce(v_href, '/notifications') from profiles
    where not is_seed and not banned and case p_audience
      when 'everyone' then true
      when 'user' then id = p_value or lower(username) = lower(ltrim(btrim(coalesce(p_value, '')), '@'))
      when 'stack' then p_value = any(stack)
      when 'city' then city = p_value
      when 'admins' then is_admin
      else false end;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Nobody matches that audience.' using errcode = 'P0001'; end if;
  insert into moderation_actions (actor_id, target_type, target_id, action, reason)
    values (uid, 'notification', p_audience || ':' || coalesce(p_value, ''), 'admin_notify', left(v_text, 200) || ' (' || n || ' members)');
  return n;
end $$;
revoke execute on function public.admin_notify(text, text, text, text) from public, anon;
grant execute on function public.admin_notify(text, text, text, text) to authenticated;
